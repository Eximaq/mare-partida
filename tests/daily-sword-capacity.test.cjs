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

// Timelines observed from the immutable main f7e658a with the same 50 ms
// slices. Expanding admission must not change the deployed damage cadence.
test('Seven Blades keeps the deployed attack and impact times after admission expands',()=>{
 const f=fixture(1),boss=f.room.mobs[0];boss.nextPunchAt=1000;
 const starts=[],hits=[];
 for(let now=1050;now<=4000;now+=50){
  const result=D.step(boss,f.actors,{nav,now,dt:.05});
  hits.push(...result.map(hit=>({at:now,id:hit.attackId})));
  if(boss.action&&boss.action.startedAt!==starts.at(-1))starts.push(boss.action.startedAt);
 }
 assert.deepEqual(starts,[1050,1750,2450,3150,3850]);
 assert.deepEqual(hits.map(hit=>hit.at),[1500,2200,2900,3600]);
 assert.equal(new Set(hits.map(hit=>hit.id)).size,hits.length,'each basic swing impacts once');
});

test('all modern admirals keep their deployed attack and impact times',()=>{
 for(const id of Admirals.ids){
  const f=fixture(1),boss=Admirals.initialize(A.create({id:'boss',x:300,y:300,profile:Admirals.balanceProfile(id),now:1000}),id);
  boss.nextAoeAt=boss.nextSpecialAt=1e9;
  const starts=[],hits=[];
  for(let now=1050;now<=3500;now+=50){
   hits.push(...Admirals.step(boss,f.actors,{nav,now,dt:.05}).map(hit=>({at:now,id:hit.attackId})));
   if(boss.action&&boss.action.startedAt!==starts.at(-1))starts.push(boss.action.startedAt);
  }
  assert.deepEqual(starts,[1050,2000,2950],id);
  assert.deepEqual(hits.map(hit=>hit.at),[1500,2450,3400],id);
  assert.equal(new Set(hits.map(hit=>hit.id)).size,hits.length,id+' impacts each swing once');
 }
});

test('an unknown combat signature remains blocked',()=>{
 const f=fixture(1);f.actors[0].b.rulesHash='unknown-rules';
 E.upgradeBalance(f.actors[0].b);
 assert.equal(f.actors[0].b.rulesHash,'unknown-rules');
 assert.throws(()=>step(f),/battle_rules_changed/);
});
