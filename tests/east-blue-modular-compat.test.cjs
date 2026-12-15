'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const E=require('../world-battle.cjs'),B=require('../monster-behavior.js'),W=require('../world-catalog.cjs').load();
const previous='0c6eed19d6c5218066779d482f7027c8a39a5b2be664faeca1c369c044969f5d';
const cases=[['beach','dawn','dawn-village'],['swamp','conchas','conchas-marine'],['orange','orange','orange-town'],['rare','rare','rare-animals']];
const now=1796200000000;

function saved(area,layout){
 const state=E.create(area,{maxHP:100,maxEnergy:100},now,()=>.5);
 if(area==='beach'){state.hunts.areas.beach.kills=20;E.populate(state,now,()=>.5,B.slots(area).find(s=>s.boss));}
 state.mobs=state.mobs.filter(m=>!m.spawnId.endsWith('-patrol')); // pre-expansion save
 const old=require('../'+layout+'-map-data.js').source.slots;
 state.rulesHash=previous;state.hp=43;state.energy=37;state.cooldowns=[7,3];state.auto=true;
 state.pending={targetId:state.mobs[0].id,remaining:.4};state.targetId=state.mobs[0].id;state.projectiles=[{x:10,y:20}];
 state.hunts.areas[area].respawns[state.mobs[1].spawnId]=now+60000;
 state.hunts.areas[area].firstRewardClaimed=true;
 for(const [i,m]of state.mobs.entries()){
  const point=old[m.spawnId];assert(point);
  Object.assign(m,{x:point.x+8,y:point.y+8,anchorX:point.x,anchorY:point.y,
    hp:i===1?0:11,alive:i!==1,attackClock:2.25,engaged:true,telegraph:{fixture:true},corpseUntil:now+2000});
 }
 return state;
}

test('the promoted scene changes the battle signature to require a recognized geometry upgrade',()=>{
 assert.notEqual(E.rulesHash,previous);
});

for(const [area,id,layout]of cases)test(id+' migrates an existing battle once without resetting progress or dead enemies',()=>{
 const state=saved(area,layout),before=structuredClone(state),nav=W.navigation(id);
 E.upgradeBalance(state);
 assert.equal(state.rulesHash,E.rulesHash);
 for(const key of ['hp','energy','cooldowns','hunts'])assert.deepEqual(state[key],before[key],key);
 for(const old of before.mobs){
  const mob=state.mobs.find(m=>m.id===old.id),slot=B.slots(area).find(s=>s.id===old.spawnId);
  for(const key of ['id','spawnId','type','level','hp','maxHP','alive','corpseUntil','attackClock','attack','defense'])assert.deepEqual(mob[key],old[key],key);
  assert.deepEqual([mob.x,mob.y,mob.anchorX,mob.anchorY],[slot.x,slot.y,slot.x,slot.y]);
  assert(nav.walkable(mob.x,mob.y));assert(nav.path(W.maps[id].spawn,mob).length);
 }
 assert.equal(state.pending,null);assert.equal(state.targetId,null);assert.deepEqual(state.projectiles,[]);
 const once=structuredClone(state);E.upgradeBalance(state);assert.deepEqual(state,once);
});

test('the modular upgrade keeps unrelated fights and rejects unknown signatures',()=>{
 const other=E.create('syrup',{maxHP:100,maxEnergy:100},now,()=>.5);other.rulesHash=previous;
 other.pending={targetId:other.mobs[0].id,remaining:.4};
 const expected={...structuredClone(other),rulesHash:E.rulesHash};E.upgradeBalance(other);assert.deepEqual(other,expected);
 const unknown=saved('orange','orange-town');unknown.rulesHash='f'.repeat(64);
 const before=structuredClone(unknown);E.upgradeBalance(unknown);assert.deepEqual(unknown,before);
});
