'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const R=require('../chronicles-rules.cjs'),S=require('../chronicles-battle.cjs');
const World=require('../chronicles-world.js');
const nav={walkable:World.isWalkable,projectileClear:()=>true};
const actor=(id,x=768,y=600)=>({id,connected:true,b:{hp:1000},hero:{x,y}});
const boss=id=>R.createRoom(id,'test-'+id,2,1000).mobs[0];

test('telegraphed impacts occur only at their deadlines and only once for a target',()=>{
  const m=boss('enel'),a=actor('a');
  S.beginAction(m,[a],R.getGuardian('enel').skills[0],1000,nav);
  assert.equal(S.advanceGuardian(m,[a],{nav,now:2199,dt:.05}).length,0);
  const hits=S.advanceGuardian(m,[a],{nav,now:2200,dt:.001});
  assert.equal(hits.length,1);assert.equal(hits[0].targetId,'a');
  assert.equal(S.advanceGuardian(m,[a],{nav,now:2201,dt:.001}).length,0);
});
test('moving out of an announced zone avoids its impact without retargeting',()=>{
  const m=boss('enel'),a=actor('a');
  S.beginAction(m,[a],R.getGuardian('enel').skills[0],1000,nav);
  a.hero.x+=250;
  assert.equal(S.advanceGuardian(m,[a],{nav,now:2200,dt:.05}).length,0);
});
test('precision burst assigns separate targets and IDs to individual pulses',()=>{
  const m=boss('benn-beckman'),actors=[actor('a',700,600),actor('b',850,600),actor('c',950,600)];
  S.beginAction(m,actors,R.getGuardian('benn-beckman').skills[1],1000,nav);
  assert.deepEqual(m.action.pulses.map(p=>p.targetId),m.action.pulses.map((_,i)=>['a','b','c'][i%3]));
  assert.equal(new Set(m.action.pulses.map(p=>p.id)).size,R.getGuardian('benn-beckman').skills[1].pulses);
});
test('an aimed basic visibly follows its locked target before impact and still respects range and cover',()=>{
  const skill={...R.getGuardian('benn-beckman').basicAttack,tracking:true,range:500};
  const m=boss('benn-beckman'),a=actor('a',900,480),b=actor('b',768,600);
  S.beginAction(m,[a,b],skill,1000,nav);a.hero={x:768,y:600};
  S.advanceGuardian(m,[a,b],{nav,now:1100,dt:.1});
  assert.equal(m.telegraph.shapes[0].angle,Math.PI/2);
  assert.equal(m.chroniclesAction.direction,'front');
  const hits=S.advanceGuardian(m,[a,b],{nav,now:1260,dt:.16});
  assert.deepEqual(hits.map(h=>h.targetId),['a']);
  assert.equal(S.advanceGuardian(m,[a,b],{nav,now:1261,dt:.001}).length,0);
  for(const covered of [false,true]){
    const enemy=boss('benn-beckman'),target=actor('target',900,480);
    S.beginAction(enemy,[target],skill,1000,nav);
    target.hero.x=covered?900:1300;
    const terrain=covered?{...nav,projectileClear:()=>false}:nav;
    assert.equal(S.advanceGuardian(enemy,[target],{nav:terrain,now:1260,dt:.26}).length,0);
  }
});
test('Yahazu Giri moves before the delayed hit; push and pull respect the real floor',()=>{
  const m=boss('brook'),a=actor('a',768,700);
  S.beginAction(m,[a],R.getGuardian('brook').skills[0],1000,nav);
  assert.equal(S.advanceGuardian(m,[a],{nav,now:1900,dt:.05}).length,0);
  assert.ok(m.y>480);assert.ok(World.isWalkable(m.x,m.y));
  assert.equal(S.advanceGuardian(m,[a],{nav,now:2350,dt:.05}).length,1);
  const edge={x:1400,y:600};S.moveSafely(edge,{x:1700,y:600},nav);assert.ok(World.isWalkable(edge.x,edge.y));
});
test('resurrection has a persisted encounter limit and pause never resets it',()=>{
  const room=R.createRoom('marco','marco-limit',2,1000),m=room.mobs[0],a=actor('a');
  const heal=R.getGuardian('marco').skills[2];m.hp=m.maxHP*.3;
  for(let i=0;i<2;i++){
    const at=1000+i*30000;assert.equal(S.beginAction(m,[a],heal,at,nav),true);
    S.advanceGuardian(m,[a],{nav,now:at+heal.windupMs,dt:.05});
    S.advanceGuardian(m,[a],{nav,now:at+heal.windupMs+heal.recoveryMs+1,dt:.05});
  }
  assert.equal(m.chronicles.uses[heal.id],2);assert.equal(S.beginAction(m,[a],heal,70000,nav),false);
  room.lastStepAt=62000;S.pause(room,90000);
  assert.equal(m.chronicles.uses[heal.id],2);assert.ok(m.hp<=m.maxHP*.47);
});
test('fixed pressure warns before amplification, pauses offline and never reads challenger stats',()=>{
  const room=R.createRoom('benn-beckman','pressure',2,1000),m=room.mobs[0],a=actor('a');
  Object.assign(m.profile,{pressureAfterMs:2000,pressureWarningMs:1000,pressureMultiplier:3});
  m.chronicles.nextBasic=100000;for(const key of Object.keys(m.chronicles.cooldowns))m.chronicles.cooldowns[key]=100000;
  S.advanceGuardian(m,[a],{nav,now:2000,dt:1});assert.equal(m.chroniclesPressure.phase,'warning');
  assert.equal(m.chroniclesPressure.startsAt,3000);
  room.lastStepAt=2000;S.pause(room,60000);assert.equal(m.chronicles.pressureElapsedMs,1000);
  S.advanceGuardian(m,[a],{nav,now:61000,dt:1});assert.equal(m.chroniclesPressure.phase,'active');
  const skill=R.getGuardian('benn-beckman').basicAttack;
  S.beginAction(m,[a],skill,61000,nav);
  const hits=S.advanceGuardian(m,[a],{nav,now:61000+skill.windupMs,dt:skill.windupMs/1000});
  assert.equal(hits.length,1);assert.equal(hits[0].multiplier,skill.multiplier*3);
});

test('a guardian closes the gap at boosted speed without erasing slows',()=>{
 const m=boss('benn-beckman'),a=actor('a',m.x+600,m.y);
 const x=m.x;m.speed=100;m.slow=2;
 S.advanceGuardian(m,[a],{nav:{walkable:()=>true,projectileClear:()=>true},now:1050,dt:.05});
 assert.ok(Math.abs(m.x-x-3.7125)<1e-8,'35% movement bonus followed by a 45% slow');
});
