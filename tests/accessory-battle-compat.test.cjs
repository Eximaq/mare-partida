'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const engine=require('../world-battle.cjs');

test('accessory catalog release resumes the exact preceding simulation without replaying its state',()=>{
  const battle=engine.create('beach',{maxHP:100,maxEnergy:50},1000,()=>.5);
  // Calculated from all 108 unchanged sources at main ada5b32b5190017be9e6cdc4fd8285aef6dfd710.
  battle.rulesHash='65dc4cc0d736f39f0fcb3ff555535fb78883f3ea52ff012ab71b19938e5252ca';
  battle.hp=42.25;battle.energy=12.5;battle.auto=true;battle.cooldowns=[1.75,3.25];
  battle.targetId=battle.mobs[0].id;battle.mobs[0].hp=7;battle.mobs[0].attackClock=.25;
  battle.pending={kind:'skill',index:1,phase:'windup',time:.2,targetId:battle.targetId};
  battle.projectiles=[{id:'in-flight-hit',targetId:battle.targetId,remaining:.3}];
  battle.potionReadyAt=15000;battle.talentCooldowns={focus:2.25};
  battle.hunts.areas.beach.kills=4;battle.hunts.areas.beach.respawns.fixture=25000;
  const before=structuredClone(battle);
  engine.upgradeBalance(battle);
  assert.deepEqual(battle,{...before,rulesHash:engine.rulesHash});
  engine.upgradeBalance(battle);
  assert.deepEqual(battle,{...before,rulesHash:engine.rulesHash},'reload is idempotent');
  const unknown={...before,rulesHash:'f'.repeat(64)};
  engine.upgradeBalance(unknown);
  assert.equal(unknown.rulesHash,'f'.repeat(64));
  assert.throws(()=>engine.step(unknown,{dt:0}),/battle_rules_changed/);
});
