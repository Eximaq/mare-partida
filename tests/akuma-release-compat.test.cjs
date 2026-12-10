'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const battle=require('../world-battle.cjs');
const deployed='53803e0fdfffe17cc64522ff6765fb8ceac5593dc341bc91e3f4e56d6a6511f4';

test('the verified deployed predecessor resumes without resetting an active encounter or its fruit cooldown',()=>{
  const state=battle.create('beach',{maxHP:200,maxEnergy:100},1000,()=>.5);
  Object.assign(state,{rulesHash:deployed,hp:42,energy:13,auto:true,targetId:state.mobs[0].id,
    pending:{id:state.mobs[0].id,startedAt:1000,impactAt:1500},
    fruit:{id:'akuma_jiki_jiki',cooldowns:{'akuma_jiki_jiki:1':23000},effects:{jobs:[],jikiCharge:{started:1250,until:7250}}},
    potionReadyAt:9000,talentCooldowns:{skill:6000}});
  const before=structuredClone(state);
  battle.upgradeBalance(state);
  assert.equal(state.rulesHash,battle.rulesHash);
  assert.deepEqual(state,{...before,rulesHash:battle.rulesHash});
  battle.upgradeBalance(state);assert.deepEqual(state,{...before,rulesHash:battle.rulesHash});
});

test('an unknown persisted ruleset is not silently accepted by this release',()=>{
  const state=battle.create('beach',{maxHP:200,maxEnergy:100},1000,()=>.5);state.rulesHash='unrecognized-build';
  battle.upgradeBalance(state);assert.equal(state.rulesHash,'unrecognized-build');
});
