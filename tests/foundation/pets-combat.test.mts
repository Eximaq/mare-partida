import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRequire} from 'node:module';
import {deriveOriginalFighter} from '../../apps/game-server/src/gameplay/character.js';
const require=createRequire(import.meta.url),F=require('../../tools/class-balance/fixtures.cjs'),E=require('../../world-battle.cjs');
const state:any={characterId:'00000000-0000-4000-8000-000000000001',version:1,level:70,experience:'0',gold:'0'};
const source=F.fighter('sword','pet-fixture',{level:70});
const stock:any={characterId:state.characterId,inventory:[],warehouse:[],equipment:source.equipment,materials:0,potions:0,manaPotions:0,forgeSeq:0,forgeHistory:[]};
const fighter=(petId:string|null,pvp=false):any=>(deriveOriginalFighter as any)('sword','pirate',state,source.allocated,stock,undefined,undefined,undefined,undefined,undefined,false,0,{},1,{petId,pvp});
test('server applies fixed pet modifiers after global stat derivation without multiplying percentage points',()=>{
 const base=fighter(null),hattori=fighter('hattori'),salome=fighter('salome'),hp=fighter('komachiyo');
 assert.ok(Math.abs(hattori.stats.crit-base.stats.crit-.03)<1e-9);
 assert.ok(Math.abs(salome.stats.critMultiplier-base.stats.critMultiplier-.1)<1e-9);
 assert.ok(Math.abs(hp.maxHp-base.maxHp*1.16)<1e-8);
 assert.equal(hattori.equippedPetId,'hattori');
});
test('the real combat engine derives a fresh passive each tick; repeating a tick cannot compound it',()=>{
 for(const id of ['suu','gonbe','hattori','karoo','kung_fu_dugong','salome','komachiyo','onimaru']){
  const f=fighter(id),battle=E.create(null,f.stats,0,()=>.5),context={...f,hero:{x:0,y:0},stats:f.stats,baseStats:f.baseStats,combatMode:'pve'};
  const a=E.combatStats(battle,context),b=E.combatStats(battle,context);
  for(const key of ['maxHP','defense','crit','evasion','critMultiplier','moveSpeed','huntSpeed'])assert.ok(Math.abs(a[key]-f.stats[key])<1e-8,id+':'+key);
  assert.deepEqual(a,b);
 }
});
test('each server PvP context derives the same stats regardless of pet while retaining equipped appearance',()=>{
 const base=fighter(null);
 for(const id of require('../../pet-rules.js').catalog.map((p:any)=>p.id)){
  const f=fighter(id,true);assert.deepEqual(f.stats,base.stats,id);assert.equal(f.equippedPetId,id);
 }
});
test('existing encounter resource and pending-impact state survive the exact predecessor rules hash',()=>{
 const battle:any={rulesHash:'53803e0fdfffe17cc64522ff6765fb8ceac5593dc341bc91e3f4e56d6a6511f4',hp:23,energy:11,auto:false,mobs:[{id:'existing',hp:30,alive:true}],pending:{id:'pending'},cooldowns:[3,8],hunts:{}};
 const expected=structuredClone(battle);E.upgradeBalance(battle);assert.equal(battle.rulesHash,E.rulesHash);delete battle.rulesHash;delete expected.rulesHash;assert.deepEqual(battle,expected);
});
