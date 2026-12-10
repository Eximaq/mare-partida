'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const battle=require('../world-battle.cjs');
const predecessors=[
  ['original main','53803e0fdfffe17cc64522ff6765fb8ceac5593dc341bc91e3f4e56d6a6511f4'],
  ['main with daily Impel and gunner talents','b7a0ce17bf68a888e4aef65b5bedde4b14d2c37ccc4a6c6085d4f8945ff6205b'],
  ['Akuma fixes before reconciliation','d5a7673dee8f2c3db821e78741df2779dabee6dc5b5fb6a7bf77ac85601084b6'],
];

for(const [label,deployed] of predecessors)test(label+' resumes without resetting the active encounter, fruit cooldown or pending critical',()=>{
  const state=battle.create('beach',{maxHP:200,maxEnergy:100},1000,()=>.5);
  Object.assign(state,{rulesHash:deployed,hp:42,energy:13,auto:true,targetId:state.mobs[0].id,
    pending:{id:state.mobs[0].id,startedAt:1000,impactAt:1500},
    fruit:{id:'akuma_jiki_jiki',cooldowns:{'akuma_jiki_jiki:1':23000},effects:{jobs:[],jikiCharge:{started:1250,until:7250}}},
    potionReadyAt:9000,talentCooldowns:{skill:6000}});
  state.projectiles.push(require('../combat-vfx.js').projectile('gunner',{x:100,y:100},state.mobs[0].id,
    {damage:57,contact:{focusDamage:93,basic:true,magic:false,critical:false,visual:{attackSeq:3,source:'basic'}}}));
  const saved=JSON.parse(JSON.stringify(state)),before=structuredClone(saved);
  battle.upgradeBalance(saved);
  assert.equal(saved.rulesHash,battle.rulesHash);
  assert.deepEqual(saved,{...before,rulesHash:battle.rulesHash});
  battle.upgradeBalance(saved);assert.deepEqual(saved,{...before,rulesHash:battle.rulesHash});
});

test('an unknown persisted ruleset is not silently accepted by this release',()=>{
  const state=battle.create('beach',{maxHP:200,maxEnergy:100},1000,()=>.5);state.rulesHash='unrecognized-build';
  battle.upgradeBalance(state);assert.equal(state.rulesHash,'unrecognized-build');
});
