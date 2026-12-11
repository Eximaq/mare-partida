'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const E=require('../world-battle.cjs'),C=require('../character-system.js');
const catalog=require('../character-catalog.js').create({characters:C});
const offensive=['sword','gunner','rogue','strategist'];

function fixture(classId='sword',range=256){
 const stats=C.derive({classId,level:30,attributes:C.empty()},catalog.classes[classId],catalog.factions.pirate,{attack:0,defense:0,hp:0});
 const b=E.create('beach',stats,1000,()=>.5),m=b.mobs[0];
 for(const mob of b.mobs)b.hunts.areas.beach.respawns[mob.spawnId]=1e9;
 b.mobs=[m];b.autoSkills=false;b.targetId=m.id;
 Object.assign(m,{hp:100000,maxHP:100000,attack:0,speed:0,patrolClock:100,attackClock:100});
 const hero={x:m.x-range,y:m.y,direction:'right'};
 const nav={map:{spawn:{...hero},width:4096,height:4096},walkable:()=>true,clear:()=>true,projectileClear:()=>true,
  path:()=>[],follow(){},move(actor,dx,dy){actor.x+=dx;actor.y+=dy;}};
 let now=1000;
 const extra={},context=()=>({hero,nav,stats,classId,factionId:'pirate',level:30,now,rng:()=>.5,...extra});
 const step=(dt=.05)=>{now+=dt*1000;return E.step(b,{...context(),dt});};
 const settle=()=>{for(let i=0;i<40;i++)step();};
 return {b,m,hero,nav,stats,context,step,settle,extra};
}

for(const classId of offensive){
 test(classId+': the second skill casts and lands at four tiles, without increasing basic/first-skill reach',()=>{
  const f=fixture(classId),energy=f.b.energy;
  assert.equal(E.attack(f.b,f.context()),false);
  assert.equal(E.skill(f.b,0,f.context()),false);
  assert.equal(f.b.energy,energy);
  assert.equal(E.skill(f.b,1,f.context()),true);
  assert.equal(f.m.hp,100000,'cast acceptance must not cause early damage');
  assert.equal(f.b.energy,energy-catalog.classes[classId].skills[1].cost);
  assert.equal(E.skill(f.b,1,f.context()),false,'a repeated command cannot spend twice');
  f.settle();
  assert(f.m.hp<100000,'the accepted extended-range skill must actually land');
 });
 test(classId+': automatic hunting uses the second skill against one target at four tiles',()=>{
  const f=fixture(classId);f.b.auto=true;f.b.autoSkills=true;
  f.step();
  assert(f.b.events.some(e=>e.type==='skill'&&e.index===1));
  assert(f.b.cooldowns[1]>0);
  f.b.auto=false;f.settle();
  assert(f.m.hp<100000);
 });
}

test('extended casts keep the distance boundary, line of sight, cooldown, energy and control gates',()=>{
 for(const reason of ['range','wall','energy','cooldown','control']){
  const f=fixture('sword');
  if(reason==='range')f.m.x+=.01;
  if(reason==='wall')f.nav.projectileClear=()=>false;
  if(reason==='energy')f.b.energy=0;
  if(reason==='cooldown')f.b.cooldowns[1]=3;
  if(reason==='control')f.hero.talentControl={remaining:1};
  const energy=f.b.energy,cd=f.b.cooldowns[1];
  assert.equal(E.skill(f.b,1,f.context()),false,reason);
  assert.equal(f.b.energy,energy,reason);assert.equal(f.b.cooldowns[1],cd,reason);
  assert.equal(f.m.hp,100000,reason);
 }
});

test('a larger existing reach remains available to the second skill',()=>{
 const f=fixture('gunner',384);f.stats.range=384;
 assert(E.skill(f.b,1,f.context()));f.settle();assert(f.m.hp<100000);
});

test('the extended cast preserves the original area radius and impact line of sight',()=>{
 const f=fixture(),inside={...f.m,id:'inside',x:f.m.x+124},outside={...f.m,id:'outside',x:f.m.x+126},blocked={...f.m,id:'blocked',x:f.m.x,y:f.m.y+40};
 f.b.mobs.push(inside,outside,blocked);f.nav.projectileClear=(_from,to)=>to.id!=='blocked';
 assert(E.skill(f.b,1,f.context()));f.settle();
 assert(f.m.hp<100000);assert(inside.hp<100000);assert.equal(outside.hp,100000);assert.equal(blocked.hp,100000);
 const lateWall=fixture();assert(E.skill(lateWall.b,1,lateWall.context()));lateWall.nav.projectileClear=()=>false;
 lateWall.settle();assert.equal(lateWall.m.hp,100000);
});

test('manual second area casts without a target around the hero and cannot select a remote enemy',()=>{
 for(const classId of offensive){
  const f=fixture(classId,60);f.b.targetId=null;
  const remote={...f.m,id:'remote',x:f.hero.x+500},blocked={...f.m,id:'blocked',y:f.hero.y+40};
  f.b.mobs.push(remote,blocked);f.nav.projectileClear=(_from,to)=>to.id!=='blocked';
  assert(E.skill(f.b,1,f.context()),classId);
  Object.assign(f.b,JSON.parse(JSON.stringify(f.b)));
  f.settle();
  assert(f.b.mobs.find(m=>m.id===f.m.id).hp<100000,classId);
  assert.equal(f.b.mobs.find(m=>m.id==='remote').hp,100000,classId);
  assert.equal(f.b.mobs.find(m=>m.id==='blocked').hp,100000,classId);
 }
 const empty=fixture();empty.b.mobs=[];empty.b.targetId=null;
 assert(E.skill(empty.b,1,empty.context()));empty.settle();
 assert.equal(empty.b.mobs.length,0);assert.equal(empty.b.skillJob,null);
 const automatic=fixture();automatic.b.targetId=null;
 assert.equal(E.skill(automatic.b,1,{...automatic.context(),automatic:true}),false);
});

test('automatic defense and blessing still activate when useful and do not refresh an active protection',()=>{
 for(const classId of ['brawler','cyborg','healer']){
  const f=fixture(classId,180);f.b.auto=true;f.b.autoSkills=true;f.b.cooldowns[0]=10;
  if(classId!=='healer')f.b.hp=f.stats.maxHP*.7;
  f.step();assert(f.b.events.some(e=>e.type==='skill'&&e.index===1),classId);
  const active=fixture(classId,180);active.b.auto=true;active.b.autoSkills=true;active.b.cooldowns[0]=10;active.b.guard=5;
  if(classId!=='healer')active.b.hp=active.stats.maxHP*.7;
  active.step();assert(!active.b.events.some(e=>e.type==='skill'&&e.index===1),classId);
 }
});

test('promoting the verified predecessor keeps pending skills, resources and cooldowns intact',()=>{
 const f=fixture(),b=E.create('beach',f.stats,1000,()=>.5);
 b.hp-=7;b.energy-=20;b.cooldowns=[2.5,8.2];b.potionReadyAt=12000;
 b.skillJob={index:1,targetId:b.mobs[0].id,remaining:.2};
 const expected=structuredClone(b);b.rulesHash='60bd96741fe72740d18a420a3a6beaa7331270f4bc6c31675dc40258a6a6605b';
 E.upgradeBalance(b);assert.deepEqual(b,expected);
});

test('a free area publishes one confirmed effect at its saved origin, only after resolving',()=>{
 for(const classId of offensive){
  const f=fixture(classId,60);f.b.targetId=null;f.extra.shared={actorId:'peer',owns:()=>true};
  f.b.mobs.push({...f.m,id:'second',x:f.m.x+10});
  const origin={x:f.hero.x,y:f.hero.y};assert(E.skill(f.b,1,f.context()));
  const cast=f.b.events.at(-1);assert.equal(cast.type,'skill');
  assert.equal(f.b.events.some(e=>e.type==='skillEffect'),false,'wind-up cannot announce an impact');
  f.hero.x+=10;f.settle();
  const effects=f.b.events.filter(e=>e.type==='skillEffect');assert.equal(effects.length,1,classId);
  assert.deepEqual({x:effects[0].x,y:effects[0].y},origin);assert.equal(effects[0].id,'peer');
  assert.equal(effects[0].attackSeq,cast.seq);assert.equal(effects[0].skillIndex,1);assert.equal(effects[0].source,'class');
  assert(effects[0].at>cast.startedAt);
 }
 const empty=fixture();empty.b.targetId=null;empty.b.mobs=[];assert(E.skill(empty.b,1,empty.context()));empty.settle();
 assert.equal(empty.b.events.filter(e=>e.type==='skillEffect').length,1,'an empty free area still resolves visually');
 const cancelled=fixture();cancelled.b.targetId=null;assert(E.skill(cancelled.b,1,cancelled.context()));E.cancel(cancelled.b);cancelled.settle();
 assert.equal(cancelled.b.events.some(e=>e.type==='skillEffect'),false,'cancelled casts cannot show a false impact');
});

test('a free cast requires finite authoritative origin coordinates',()=>{
 for(const value of [NaN,Infinity,-Infinity]){
  const f=fixture();f.b.targetId=null;f.hero.x=value;const energy=f.b.energy;
  assert.equal(E.skill(f.b,1,f.context()),false);assert.equal(f.b.energy,energy);
 }
});
