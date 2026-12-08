import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRequire} from 'node:module';
import {originalInventorySchema,type OriginalInventory} from '@mare/shared';
import {getGameCatalog} from '../../apps/game-server/src/gameplay/catalog.js';
import {deriveOriginalFighter} from '../../apps/game-server/src/gameplay/character.js';

const require=createRequire(import.meta.url),forge=require('../../forge-system.js');
const engine=require('../../world-battle.cjs'),characters=require('../../character-system.js');
const defs=getGameCatalog().items;
const state={characterId:'11111111-1111-4111-8111-111111111111',version:7,level:40,experience:'0',gold:'0'};
const allocated={strength:0,dexterity:0,vitality:0,intelligence:0,spirit:0};
function item(def:number){
  return {...forge.normalizeItem({id:'set-piece-'+def,def,level:5,plus:0,rarity:defs[def]!.rarity,
    potential:50,locked:false,obtainedAt:1},defs,()=>0),extras:[],sockets:[]};
}
function inventory(ids:number[],stock:number[]=[]):OriginalInventory {
  const equipment=Object.fromEntries(getGameCatalog().slots.map(slot=>[slot,null]));
  for(const id of ids)equipment[defs[id]!.slot]=item(id);
  return originalInventorySchema.parse({catalogId:'original-game-v1',inventory:stock.map(item),equipment,
    potions:0,manaPotions:0,materials:0,forgeVersion:5,forgeSeq:0,forgeHistory:[]});
}
function fighter(stock:OriginalInventory,classId='sword'){
  const result=deriveOriginalFighter(classId,'pirate',state,allocated,stock);
  assert.equal(result.rulesetId,'original-character-v1');
  if(result.rulesetId!=='original-character-v1')throw new Error('Unexpected fighter rules');
  return result;
}
const near=(a:number,b:number)=>assert(Math.abs(a-b)<1e-8,`${a} != ${b}`);

test('server-owned equipped pieces activate attack bonuses for physical and elemental fighters, never inventory stock',()=>{
  for(const classId of ['sword','strategist','healer']){
    const one=inventory([129],[130]),two=inventory([129,130]),before=structuredClone(two);
    const inactive=fighter(one,classId),active=fighter(two,classId);
    // These two armor definitions add no attack or base attributes. Their 2% set
    // bonus is therefore independently observable through the server fighter.
    near(active.stats.physical,inactive.stats.physical*1.02);
    near(active.stats.elemental,inactive.stats.elemental*1.02);
    near(active.stats.attack,inactive.stats.attack*1.02);
    assert.equal(active.damageType,classId==='sword'?'physical':'elemental');
    assert(active.stats.power>inactive.stats.power);
    assert.equal(active.attackMin,characters.damage(active.stats,0,{type:active.damageType,variance:.9}));
    assert.deepEqual(two,before,'deriving server stats never writes bonuses back to persisted inventory');
    assert.deepEqual(fighter(structuredClone(one),classId).stats,inactive.stats,'unequipping and reloading loses the threshold');
  }
});

test('changing set health or energy changes caps without filling the live battle resources',()=>{
  const before=fighter(inventory([178])),after=fighter(inventory([178,179]));
  assert(after.maxHp>before.maxHp);
  const battle=engine.create(null,before.stats,1000,()=>.5);
  battle.hp=before.maxHp*.4;battle.energy=1;
  const hp=battle.hp;
  const step=(f:ReturnType<typeof fighter>)=>engine.step(battle,{hero:{x:0,y:0,direction:'front'},
    nav:{map:{spawn:{x:0,y:0}},projectileClear:()=>true},stats:f.stats,baseStats:f.baseStats,
    classId:'sword',factionId:'pirate',now:1000,dt:0,rng:()=>.5});
  step(after);
  near(battle.hp,hp);assert.equal(battle.energy,1);
  battle.hp=after.maxHp;battle.energy=after.stats.maxEnergy;
  step(before);
  near(battle.hp,before.maxHp);near(battle.energy,Math.min(after.stats.maxEnergy,before.stats.maxEnergy));
});

test('the exact pre-set deployment resumes without changing health, cooldowns, targets or reward progress',()=>{
  const f=fighter(inventory([129,130])),battle=engine.create('beach',f.stats,1000,()=>.5);
  battle.rulesHash='528ad64b7ed71f975ecd4805ccece680f1b828dbe3eedaf5e37045ba397ef95e';
  battle.hp=72.25;battle.energy=15.5;battle.auto=true;battle.cooldowns=[2.5,3.75];
  battle.targetId=battle.mobs[0].id;battle.mobs[0].hp=13;
  battle.hunts.areas.beach.kills=4;battle.hunts.areas.beach.respawns.fixture=25000;
  const before=structuredClone(battle);
  engine.upgradeBalance(battle);
  assert.equal(battle.rulesHash,engine.rulesHash);
  assert.deepEqual(battle,{...before,rulesHash:engine.rulesHash});
  engine.upgradeBalance(battle);
  assert.deepEqual(battle,{...before,rulesHash:engine.rulesHash},'compatibility is idempotent');
  const unknown={...before,rulesHash:'f'.repeat(64)};
  engine.upgradeBalance(unknown);
  assert.equal(unknown.rulesHash,'f'.repeat(64),'unknown simulations still fail closed');
  assert.throws(()=>engine.step(unknown,{dt:0}),/battle_rules_changed/);
});

test('the warehouse capacity release resumes the deployed hunt without changing any combat state',()=>{
  const f=fighter(inventory([129,130])),battle=engine.create('beach',f.stats,1000,()=>.5);
  battle.rulesHash='bb95eb82d119e7e836007932c8aee691a0d26f1fb46faee590dd1013be5cfedd';
  battle.hp=72.25;battle.energy=15.5;battle.auto=true;battle.cooldowns=[2.5,3.75];
  battle.targetId=battle.mobs[0].id;battle.mobs[0].hp=13;
  battle.hunts.areas.beach.kills=4;battle.hunts.areas.beach.respawns.fixture=25000;
  const before=structuredClone(battle);
  engine.upgradeBalance(battle);
  assert.deepEqual(battle,{...before,rulesHash:engine.rulesHash});
  engine.upgradeBalance(battle);
  assert.deepEqual(battle,{...before,rulesHash:engine.rulesHash});
});
