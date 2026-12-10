'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const B=require('../combat-balance.js'),F=require('../tools/class-balance/fixtures.cjs');
const offense=Object.freeze({attack:1000,physical:1000,elemental:1000});
const multiplier=(classId,level,extra={})=>B.classAttackStats(offense,{classId,level,combatMode:'pvp',...extra},{}).attack/1000;

test('PvP progression compensates the early Rogue cadence cap and late caster growth',()=>{
 assert(multiplier('rogue',20)<multiplier('rogue',40)*.95);
 assert(multiplier('rogue',120)>multiplier('rogue',40)*1.05);
 for(const classId of ['strategist','healer']){
  assert(multiplier(classId,20)>multiplier(classId,40));
  assert(multiplier(classId,40)>multiplier(classId,120));
 }
});

test('contextual progression is continuous, bounded to its measured domain, and excludes PvE and transformed Zoans',()=>{
 for(const classId of F.classIds){
  for(const level of [20,40,80,120])assert(Math.abs(multiplier(classId,level-.00001)-multiplier(classId,level+.00001))<.00001);
  assert.equal(multiplier(classId,1),multiplier(classId,20));
  assert.equal(multiplier(classId,200),multiplier(classId,120));
  assert.equal(B.classAttackStats(offense,{classId,level:80,combatMode:'pve'},{}),offense);
  assert.equal(B.classAttackStats(offense,{classId,level:80,combatMode:'pvp'},{fruit:{transformed:true}}),offense);
 }
});

test('intermediate character levels and better equipment retain positive offensive progression',()=>{
 for(const classId of F.classIds){
  let previous=0;
  for(const level of [20,21,30,39,40,41,60,79,80,81,100,119,120,121]){
   const f=F.fighter(classId,classId,{level}),stats=B.classAttackStats(f.stats,{...f,combatMode:'pvp'},{});
   assert(stats.attack>previous,`${classId} level ${level} must keep gaining attack`);previous=stats.attack;
  }
  const low=F.fighter(classId,classId,{level:80,equipmentLevel:40}),high=F.fighter(classId,classId,{level:80,equipmentLevel:80});
  const before=structuredClone(high);
  assert(B.classAttackStats(high.stats,{...high,combatMode:'pvp'},{}).attack>B.classAttackStats(low.stats,{...low,combatMode:'pvp'},{}).attack);
  assert.deepEqual(high,before,'calibration must not rewrite player equipment or attributes');
 }
});

test('Cyborg PvP trades part of its repeated protection and HP for offensive pressure, without changing its canonical pool',()=>{
 const base=Object.freeze({maxHP:1000,protection:.8,speed:1,healthRegen:20,vitalityHealthRegen:20,vitalityRegenRate:.02});
 const stats=B.combatStats(base,{classId:'cyborg',combatMode:'pvp'},{});
 assert.equal(stats.maxHP,750);assert.equal(stats.protection,.2);
 assert.equal(base.maxHP,1000);assert.equal(base.protection,.8);
 assert.equal(B.combatStats(base,{classId:'cyborg',combatMode:'pve'},{}).maxHP,1000);
});
