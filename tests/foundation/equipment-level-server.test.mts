import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRequire} from 'node:module';
import {originalInventorySchema} from '@mare/shared';
import {getGameCatalog} from '../../apps/game-server/src/gameplay/catalog.js';
import {deriveOriginalFighter} from '../../apps/game-server/src/gameplay/character.js';
const require=createRequire(import.meta.url),forge=require('../../forge-system.js');
const defs=getGameCatalog().items;
const state={characterId:'11111111-1111-4111-8111-111111111111',version:1,level:10,experience:'0',gold:'0'};
const allocated={strength:0,dexterity:0,vitality:0,intelligence:0,spirit:0};
const piece=(def:number,level:number)=>forge.normalizeItem({id:'server-level-'+def,def,level,plus:0,rarity:defs[def]!.rarity,extras:[],sockets:[],locked:false,obtainedAt:1},defs,()=>0);

test('authoritative fighter ignores over-level persisted equipment, pearls and sets even with a full bag',()=>{
  const equipment=Object.fromEntries(getGameCatalog().slots.map(slot=>[slot,null]));
  const inventory=originalInventorySchema.parse({catalogId:'original-game-v1',inventory:Array.from({length:250},(_,i)=>({...piece(8,1),id:'bag-'+i})),equipment,
    potions:0,materials:0,forgeVersion:5,forgeSeq:0,forgeHistory:[]});
  const bare=deriveOriginalFighter('sword','pirate',state,allocated,inventory);
  inventory.equipment.weapon=piece(0,11);
  inventory.equipment.head=piece(129,11);
  inventory.equipment.coat={...piece(130,11),sockets:['pearl_for_5']};
  const before=structuredClone(inventory);
  const inactive=deriveOriginalFighter('sword','pirate',state,allocated,inventory);
  assert.deepEqual(inactive,bare,'all combat and power fields must match an unequipped character');
  assert.deepEqual(inventory,before,'owned items stay intact even when there is no room to unequip');
  const active=deriveOriginalFighter('sword','pirate',{...state,level:11},allocated,inventory);
  const nextBare=deriveOriginalFighter('sword','pirate',{...state,level:11},allocated,originalInventorySchema.parse({...inventory,equipment}));
  assert.ok(active.attackMin>nextBare.attackMin);
  assert.ok(active.maxHp>nextBare.maxHp);
});

test('the inventory and equipment-level release resumes the exact deployed hunt without resetting combat',()=>{
  const engine=require('../../world-battle.cjs');
  const battle=engine.create('beach',{maxHP:100,maxEnergy:50},1000,()=>.5);
  // Exact main fcb3973a before this release; do not accept arbitrary signatures.
  battle.rulesHash='018214cd6b065b8c5f1a03111b3ed7ee18821c441ea8a53e6734d7affc1795aa';
  battle.hp=42.25;battle.energy=12.5;battle.auto=true;battle.cooldowns=[1.75,3.25];
  battle.targetId=battle.mobs[0].id;battle.mobs[0].hp=7;
  battle.hunts.areas.beach.kills=4;battle.hunts.areas.beach.respawns.fixture=25000;
  const before=structuredClone(battle);
  engine.upgradeBalance(battle);
  assert.deepEqual(battle,{...before,rulesHash:engine.rulesHash});
  engine.upgradeBalance(battle);
  assert.deepEqual(battle,{...before,rulesHash:engine.rulesHash},'the upgrade is idempotent');
  const unknown={...before,rulesHash:'f'.repeat(64)};
  engine.upgradeBalance(unknown);
  assert.equal(unknown.rulesHash,'f'.repeat(64));
  assert.throws(()=>engine.step(unknown,{dt:0}),/battle_rules_changed/);
});
