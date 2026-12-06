'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const E=require('../world-battle.cjs');
const C=require('../character-system.js');
const D=require('../daily-sword-battle.cjs');
const A=require('../akainu-combat.js');
const Admirals=require('../weekly-admirals.js');
const S=require('../weekly-boss-battle.cjs');
const nav={
 map:{width:1200,height:1200,spawn:{x:600,y:600}},
 walkable:()=>true,projectileClear:()=>true,path:(_,p)=>[{...p}],follow(){},
};
function fixture(count,daily=true){
 const stats=C.derive({classId:'sword',level:10,attributes:C.empty()},E.catalog.classes.sword,E.catalog.factions.pirate,{attack:0,defense:0,hp:0});
 const boss=D.create({id:'boss',boss:'daily-shanks',x:300,y:300,now:1000});
 if(!daily)delete boss.dailySwordBossId;
 boss.nextPunchAt=boss.nextAoeAt=1e9;
 const room={id:'event',config:{profile:boss.profile},contributions:{},mobs:[boss]};
 const actors=Array.from({length:count},(_,i)=>{
  const b=E.create(null,stats,1000,()=>.5);b.weeklyBossInstanceId=room.id;
  b.area='arena-espadachins';b.mobs=room.mobs;b.autoSkills=false;
  return {id:'actor-'+i,connected:true,hero:{x:320,y:300,direction:'left'},b,stats,baseStats:stats,classId:'sword',factionId:'pirate',level:10};
 });
 return {room,actors};
}
function step(f){return S.step(f.room,f.actors,{nav,now:1050,dt:.05,rng:()=>.5});}

test('Seven Blades simulates and credits players beyond the former sixteen-player cap',()=>{
 const f=fixture(32),last=f.actors.at(-1);last.b.pending={targetId:'boss',remaining:0};
 const results=step(f);
 assert.equal(results.length,32);
 assert.equal(Object.keys(f.room.contributions).length,32);
 assert(f.room.contributions[last.id].damage>0,'the thirty-second player must deal authoritative damage');
 assert.equal(last.b.metrics.seconds,.05);
});

test('the unlimited Seven Blades roster still rejects duplicate participants',()=>{
 const f=fixture(2);f.actors.push(f.actors[0]);
 assert.throws(()=>step(f),/weekly_boss_roster_invalid/);
});

test('admiral encounters keep their existing simultaneous participant limit',()=>{
 const f=fixture(17,false);
 assert.throws(()=>step(f),/weekly_boss_roster_invalid/);
});

test('the previous live combat signature upgrades without resetting an ongoing encounter',()=>{
 const b=fixture(1).actors[0].b;
 b.rulesHash='7c488c5157959ffdfa0aec67e9c3ed8bc8512f947c123b15033fde6f17092d24';
 b.hp=23;b.energy=17;b.cooldowns=[2,4];b.attackClock=.6;
 b.pending={targetId:'boss',remaining:.2};b.mobs[0].hp=12345;
 const before=structuredClone(b);
 E.upgradeBalance(b);
 assert.deepEqual(b,{...before,rulesHash:E.rulesHash});
 E.upgradeBalance(b);
 assert.deepEqual(b,{...before,rulesHash:E.rulesHash},'upgrading twice must preserve the same state');
});

test('Seven Blades starts at the current controller cadence and reload preserves an in-flight attack',()=>{
 const f=fixture(1),b=f.actors[0].b,boss=b.mobs[0];boss.nextPunchAt=1000;
 D.step(boss,f.actors,{nav,now:1050,dt:.05});
 const before=structuredClone(b),reloaded=JSON.parse(JSON.stringify(b));
 E.upgradeBalance(reloaded);E.upgradeBalance(reloaded);
 assert.deepEqual(reloaded,before,'reload may not reschedule the pending impact or reset the saved boss');
 const starts=[boss.action.startedAt],hits=[];
 for(let now=1100;now<=4000;now+=50){
  const current=D.step(boss,f.actors,{nav,now,dt:.05});
  assert.deepEqual(D.step(reloaded.mobs[0],f.actors,{nav,now,dt:.05}),current);
  hits.push(...current);
  if(boss.action&&boss.action.startedAt!==starts.at(-1))starts.push(boss.action.startedAt);
 }
 assert.equal(new Set(hits.map(h=>h.attackId)).size,hits.length,'one hit per basic attack');
 assert(starts.length>=3);
 for(let i=1;i<starts.length;i++)assert(Math.abs(starts[i]-starts[i-1]-1000/1.1)<50,'the live step must use 1.10 attacks/s, within one simulation slice');
 assert.equal(boss.attackSec,C.monsterAttackInterval);
 assert.equal(boss.profile.attackSec,C.monsterAttackInterval);
 assert.deepEqual(reloaded.mobs[0],boss);
});

test('modern admirals expose the same cadence used by their controller',()=>{
 for(const id of Admirals.ids){
  const f=fixture(1),boss=Admirals.initialize(A.create({id:'boss',x:300,y:300,profile:Admirals.balanceProfile(id),now:1000}),id);
  boss.nextAoeAt=boss.nextSpecialAt=1e9;
  const starts=[];
  for(let now=1050;now<=3500;now+=50){
   Admirals.step(boss,f.actors,{nav,now,dt:.05});
   if(boss.action&&boss.action.startedAt!==starts.at(-1))starts.push(boss.action.startedAt);
  }
  assert(starts.length>=3);
  for(let i=1;i<starts.length;i++)assert(Math.abs(starts[i]-starts[i-1]-1000/1.1)<50);
  assert.equal(boss.attackSec,C.monsterAttackInterval,id);
  assert.equal(boss.profile.attackSec,C.monsterAttackInterval,id);
 }
});

test('a persisted Seven Blades room corrects obsolete cadence without rescheduling its pending hit',()=>{
 const f=fixture(1),boss=f.room.mobs[0];boss.nextPunchAt=1000;
 // A.create used to replace the requested 1.10/s profile with the legacy value.
 boss.attackSec=boss.profile.attackSec=2/3;
 D.step(boss,f.actors,{nav,now:1050,dt:.05});
 // Reproduce an old in-flight room, including its original recovery deadline.
 boss.attackSec=boss.profile.attackSec=2/3;
 boss.action.endAt=1050+2000/3;boss.nextPunchAt=1050+2000/3;
 const action=structuredClone(boss.action),deadline=boss.nextPunchAt;
 const reloaded=JSON.parse(JSON.stringify(boss));
 assert.deepEqual(D.step(reloaded,f.actors,{nav,now:1100,dt:.05}),[]);
 assert.deepEqual(reloaded.action,action);
 assert.equal(reloaded.nextPunchAt,deadline);
 assert.equal(reloaded.attackSec,C.monsterAttackInterval);
 assert.equal(reloaded.profile.attackSec,C.monsterAttackInterval);
});

test('a legacy Akainu read preserves its independent controller timing',()=>{
 const f=fixture(1),b=f.actors[0].b;
 b.mobs=[A.create({id:'boss',x:300,y:300,profile:Admirals.balanceProfile('akainu'),now:1000})];
 const before=structuredClone(b);E.upgradeBalance(b);E.upgradeBalance(b);
 assert.deepEqual(b,before);
 assert.equal(b.mobs[0].attackSec,2/3);
 b.mobs[0].attackSec=C.monsterAttackInterval;
 const normalized=structuredClone(b);normalized.mobs[0].attackSec=2/3;
 E.upgradeBalance(b);assert.deepEqual(b,normalized,'restore only the legacy metadata changed by the generic normalizer');
});

test('an unknown combat signature remains blocked',()=>{
 const f=fixture(1);f.actors[0].b.rulesHash='unknown-rules';
 E.upgradeBalance(f.actors[0].b);
 assert.equal(f.actors[0].b.rulesHash,'unknown-rules');
 assert.throws(()=>step(f),/battle_rules_changed/);
});
