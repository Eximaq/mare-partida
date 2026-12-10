'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../coliseu-combat.cjs'),E=require('../world-battle.cjs');
const Characters=require('../character-system.js'),Forge=require('../forge-system.js'),Talents=require('../talent-system.js');
const center=require('../dressrosa-colosseum-map-data.js').combatCenter;
const K=require('../kingdom-war-combat.cjs'),AI=require('../coliseu-ai.cjs');
function rng(seed=914700){let state=seed;return ()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);}
function fighter(classId,id){
 const level=40,factionId='pirate';
 const stats=Characters.derive({classId,level},E.catalog.classes[classId],E.catalog.factions[factionId],Forge.aggregate({},[]));
 return {id,name:id,classId,level,factionId,stats,baseStats:structuredClone(stats),build:Talents.empty(),haki:{unlocked:false},
  preferences:{autoHealthPotion:true,autoManaPotion:true},potions:999,manaPotions:999};
}
function fight(a,b,seed){const inputs={a:fighter(a,'a'),b:fighter(b,'b')};return {inputs,replay:C.simulate('a','b',inputs,{startedAt:100000,rng:rng(seed)})};}
const gap=frame=>Math.hypot(frame.actors[0].hero.x-frame.actors[1].hero.x,frame.actors[0].hero.y-frame.actors[1].hero.y);

test('fast melee opponents never occupy overlapping foot circles in the authoritative Coliseu replay',()=>{
 const {replay}=fight('rogue','rogue');
 const minimum=Math.min(...replay.frames.filter(f=>f.actors.every(a=>a.hp>0)).map(gap));
 assert.ok(minimum>=36-1e-6,`two living bodies overlapped at ${minimum.toFixed(3)}px`);
 assert.ok(replay.frames.some(f=>f.actors.every(a=>a.hp<a.maxHP)),'separation must still permit both melee attacks');
});

test('the assassin changes its angle after contact instead of attacking forever from one point',()=>{
 const {replay}=fight('rogue','brawler');
 const first=replay.frames.find(f=>f.events.some(e=>e.type==='attack'&&e.actorId==='a'));
 assert.ok(first,'the actual engine must start a melee attack');
 const after=replay.frames.filter(f=>f.atMs>first.atMs&&f.actors[0].hp>0);
 assert.ok(after.some(f=>Math.abs(f.actors[0].hero.y-center.y)>=10),'flanking must change real y coordinates');
 assert.ok(after.some(f=>f.events.some(e=>e.type==='damage'&&e.actorId==='a')),'flanking must continue to deal damage');
});

test('ranged repositioning remains a bounded combat action, with damage received and no potion use',()=>{
 for(const classId of ['gunner','strategist','healer']){
  const {replay}=fight(classId,'brawler',104729);
  assert.ok(replay.frames.some(f=>Math.abs(f.actors[0].hero.y-center.y)>=5),`${classId} never repositions`);
  assert.ok(replay.frames.some(f=>f.actors[0].hp<f.actors[0].maxHP),`${classId} became unreachable`);
  assert.ok(replay.durationMs<90000,`${classId} evaded until timeout`);
  assert.ok(replay.frames.every(f=>f.events.every(e=>!/potion/i.test(e.type))));
  for(const frame of replay.frames)for(const actor of frame.actors)assert.ok(C.navigation().walkable(actor.hero.x,actor.hero.y));
 }
});

test('class tactics preserve source loadouts and seeded authoritative replays',()=>{
 const inputs={a:fighter('rogue','a'),b:fighter('gunner','b')},before=structuredClone(inputs);
 const a=C.simulate('a','b',inputs,{startedAt:100000,rng:rng(1009)});
 const b=C.simulate('a','b',inputs,{startedAt:100000,rng:rng(1009)});
 assert.deepEqual(a,b);assert.deepEqual(inputs,before);
});

test('installing Coliseu positioning preserves an active encounter from the exact prior main',()=>{
 const input=fighter('sword','a'),battle=E.create('beach',input.stats,100000,()=>.5);
 Object.assign(battle,{rulesHash:'018214cd6b065b8c5f1a03111b3ed7ee18821c441ea8a53e6734d7affc1795aa',
  hp:87,energy:23,targetId:battle.mobs[0].id,cooldowns:[2.3,5.7],auto:true,actionLockUntil:100700,
  pending:{targetId:battle.mobs[0].id,remaining:.3},attackClock:.4});
 const expected=structuredClone({...battle,rulesHash:E.rulesHash});
 E.upgradeBalance(battle);assert.deepEqual(battle,expected,'an arena-only AI update must not reset an existing hunt');
});

test('an exhausted tactical window does not disable the ranged class normal retreat',()=>{
 const inputs={a:fighter('gunner','a'),b:fighter('brawler','b')},nav=C.navigation();
 const actors=K.create(['a'],['b'],100000,'dressrosa-colosseum',inputs,{navigation:nav,
  spawn:(_nav,side)=>({x:center.x+(side==='attack'?0:-46),y:center.y,direction:'left',moving:0})});
 const a=actors.a,b=actors.b;
 a.battle.autoSkills=b.battle.autoSkills=false;a.battle.targetId='b';a.battle.attackClock=.25;
 a.coliseuTactics={nextShift:110000,nextRetreat:110000,until:101000,budget:0,turn:1};
 b.control.talentControl={remaining:2,type:'stun'};
 K.step({arena:'dressrosa-colosseum',tick:100000,actors},100050,()=>Infinity,()=>.5,
  {navigation:nav,position:AI.position,afterStep:AI.separate});
 assert.ok(a.hero.x>center.x,'normal kiting must continue when there is no extra tactical displacement');
});

function room(distance=120){
 const nav=C.navigation(),actors=K.create(['a'],['b'],100000,'dressrosa-colosseum',
  {a:fighter('rogue','a'),b:fighter('brawler','b')},{navigation:nav,
   spawn:(_nav,side)=>({x:center.x+(side==='attack'?-distance/2:distance/2),y:center.y,direction:side==='attack'?'right':'left',moving:0})});
 for(const a of Object.values(actors))a.battle.autoSkills=false;
 return {arena:'dressrosa-colosseum',tick:100000,actors,nav};
}

test('roots and freezes prevent tactical or normal movement until their real deadline',()=>{
 for(const effect of ['doruRootUntil','betaRootUntil','rankSFreezeUntil']){
  const r=room(),a=r.actors.a,position={...a.hero};a.control[effect]=101;
  K.step(r,100500,()=>Infinity,()=>.5,{navigation:r.nav,position:AI.position,afterStep:AI.separate});
  assert.equal(a.hero.x,position.x,effect);assert.equal(a.hero.y,position.y,effect);
  K.step(r,101500,()=>Infinity,()=>.5,{navigation:r.nav,position:AI.position,afterStep:AI.separate});
  assert.ok(a.hero.x>position.x,`${effect} must not freeze the actor permanently`);
 }
});

test('an approaching opponent cannot push a rooted or frozen fighter through body separation',()=>{
 for(const effect of ['doruRootUntil','rankSFreezeUntil','weeklyFrozenUntil']){
  const r=room(40),a=r.actors.a,position={...a.hero};
  if(effect==='weeklyFrozenUntil')a.battle[effect]=101000;else a.control[effect]=101;
  // Check first contact before a real impact can break rank S ice.
  K.step(r,100050,()=>Infinity,()=>.5,{navigation:r.nav,position:AI.position,afterStep:AI.separate});
  assert.equal(a.hero.x,position.x,effect);assert.equal(a.hero.y,position.y,effect);
  assert.ok(gap({actors:Object.values(r.actors)})>=36-1e-6,'the free fighter must leave room for the anchored body');
 }
});

test('two immobilized overlapping fighters retain their authoritative positions until control expires',()=>{
 const r=room(10),actors=Object.values(r.actors);
 actors[0].control.doruRootUntil=101;actors[1].control.rankSFreezeUntil=101;
 const previous=new Map(actors.map(a=>[a.id,{...a.hero}]));
 AI.separate({actors,previous,nav:r.nav,now:100050});
 for(const actor of actors)assert.deepEqual(actor.hero,previous.get(actor.id),'contact correction must not teleport a controlled actor');
 AI.separate({actors,previous,nav:r.nav,now:101050});
 assert.ok(gap({actors})>=36-1e-6,'normal separation resumes after control ends');
});

test('a fast crossing stops the free fighter at contact without moving its rooted opponent',()=>{
 const r=room(120),actors=Object.values(r.actors),anchor=actors[0];
 anchor.control.doruRootUntil=101;
 const previous=new Map(actors.map(a=>[a.id,{...a.hero}])),position={...anchor.hero};
 actors[1].hero.x=anchor.hero.x-90;
 AI.separate({actors,previous,nav:r.nav,now:100050});
 assert.deepEqual(anchor.hero,position);
 assert.ok(actors[1].hero.x>anchor.hero.x,'the free actor cannot tunnel through the anchored body');
 assert.ok(gap({actors})>=36-1e-6);
});

function fruitRootRoom(fruitId,{reverse=false,distance=180,casterClass='strategist',victimFruit=null}={}){
 const nav=C.navigation(),casterId=reverse?'b':'a',victimId=reverse?'a':'b';
 const inputs={a:fighter(reverse?'rogue':casterClass,'a'),b:fighter(reverse?casterClass:'rogue','b')};
 inputs[casterId].fruitId=fruitId;
 inputs[victimId].fruitId=victimFruit;
 const actors=K.create(['a'],['b'],100000,'dressrosa-colosseum',inputs,{navigation:nav,
  spawn:(_nav,side)=>({x:center.x+(side==='attack'?-distance/2:distance/2),y:center.y,direction:side==='attack'?'right':'left',moving:0})});
 for(const actor of Object.values(actors))actor.battle.autoSkills=false;
 const caster=actors[casterId],victim=actors[victimId],stats=K.combatStats(victim,100000);
 caster.battle.mobs=[{...victim.hero,id:victim.id,alive:true,hp:victim.battle.hp,maxHP:stats.maxHP,
  defense:stats.defense,magicDefense:stats.magicDefense,evasion:stats.evasion,source:'kingdom-war',type:'fighter',reach:stats.range}];
 caster.battle.targetId=victim.id;
 assert.equal(E.fruitCast(caster.battle,'2',{...caster,stats:caster.stats,combatMode:'pvp',now:100000,nav}),true,'the real root skill must be accepted');
 const room={arena:'dressrosa-colosseum',tick:100000,actors},options={navigation:nav,position:AI.position,afterStep:AI.separate,controlEffect:AI.controlEffect};
 const step=until=>K.step(room,until,()=>Infinity,()=>.5,options);
 const key=fruitId==='akuma_doru_doru'?'doruRootUntil':'betaRootUntil';
 while(room.tick<101000&&!(victim.control[key]>room.tick/1000))step(room.tick+50);
 assert.ok(victim.control[key]>room.tick/1000,`${fruitId} must transfer its real root from the target view to the controlled fighter`);
 return {room,caster,victim,step,key};
}

test('real Doru and Beta roots persist across Coliseu actors and release on their authored deadline from either side',()=>{
 for(const fruitId of ['akuma_doru_doru','akuma_beta_beta'])for(const reverse of [false,true]){
  const {room,victim,step,key}=fruitRootRoom(fruitId,{reverse}),position={...victim.hero},deadline=victim.control[key]*1000;
  step(deadline-50);
  assert.equal(victim.hero.x,position.x,fruitId);assert.equal(victim.hero.y,position.y,fruitId);
  assert.ok(victim.control[key]>room.tick/1000,'the comparison must occur while the real root is active');
  step(deadline+500);
  assert.ok(Math.hypot(victim.hero.x-position.x,victim.hero.y-position.y)>.01,`${fruitId} must not leave a permanent root`);
  if(fruitId==='akuma_doru_doru')assert.equal(victim.control.isRooted,false,'the actual projectile release clears its root flag');
 }
});

test('a real root prevents walking but preserves an in-range basic attack',()=>{
 for(const fruitId of ['akuma_doru_doru','akuma_beta_beta']){
  const {room,victim,step}=fruitRootRoom(fruitId,{distance:40,casterClass:'brawler'}),started=room.tick,position={...victim.hero};
  step(started+1500);
  assert.equal(victim.hero.x,position.x);assert.equal(victim.hero.y,position.y);
  assert.ok(victim.battle.events.some(e=>e.type==='damage'&&e.at>started),`${fruitId} root must not act as an attack stun`);
 }
});

test('real Horu2 cleansing clears both actor control and hero roots before their original deadline',()=>{
 for(const fruitId of ['akuma_doru_doru','akuma_beta_beta'])for(const reverse of [false,true]){
  const {room,victim,step,key}=fruitRootRoom(fruitId,{reverse,victimFruit:'akuma_horu_horu'}),position={...victim.hero};
  const deadline=victim.control[key]*1000,now=room.tick;
  assert.equal(E.fruitCast(victim.battle,'2',{...victim,stats:victim.stats,combatMode:'pvp',now,nav:C.navigation()}),true);
  step(now+600);assert.ok(room.tick<deadline,'the real cleanse must release the root early');
  assert.ok(victim.battle.fruit.effects.horuSpeedUntil>room.tick/1000,'the actual Horu action must have resolved');
  assert.equal(victim.control[key],0);assert.equal(victim.control.isRooted,false);
  assert.equal(victim.hero[key],0);assert.equal(victim.hero.isRooted,false);
  assert.ok(Math.hypot(victim.hero.x-position.x,victim.hero.y-position.y)>.01,`${fruitId} must allow movement after Horu2`);
 }
});

test('the ranked replay enables actual automatic Doru and Beta roots through the Coliseu adapter',()=>{
 for(const fruitId of ['akuma_doru_doru','akuma_beta_beta']){
  const inputs={a:{...fighter('strategist','a'),fruitId},b:fighter('rogue','b')};
  const key=fruitId==='akuma_doru_doru'?'doruRootUntil':'betaRootUntil',episodes=new Map();let heldFrames=0;
  C.simulate('a','b',inputs,{startedAt:100000,rng:()=>.5,project(actor,now){
   if(actor.id!=='b'||!(actor.control[key]>now/1000))return;
   const position={x:actor.hero.x,y:actor.hero.y},until=actor.control[key];heldFrames++;
   if(episodes.has(until))assert.deepEqual(position,episodes.get(until),'recorded root frames must retain the same real feet');
   else episodes.set(until,position);
  }});
  assert.ok(heldFrames>1,`${fruitId} must actually immobilize its opponent in automatic ranked combat`);
 }
});

test('body separation is symmetric and does not change resources',()=>{
 const r=room(10),actors=Object.values(r.actors),saved=structuredClone(actors),previous=new Map(saved.map(a=>[a.id,a.hero]));
 AI.separate({actors,previous,nav:r.nav});
 assert.ok(gap({actors})>=36);assert.ok(Math.abs((actors[0].hero.x+actors[1].hero.x)/2-center.x)<1e-6);
 for(let i=0;i<2;i++){assert.equal(actors[i].battle.hp,saved[i].battle.hp);assert.equal(actors[i].battle.energy,saved[i].battle.energy);}
 const reversed=structuredClone(saved).reverse();AI.separate({actors:reversed,previous,nav:r.nav});
 assert.deepEqual(reversed.map(a=>a.hero).reverse(),actors.map(a=>a.hero));
});

test('fast crossing stops at body contact and a wall leaves room to separate on the free side',()=>{
 const r=room(),actors=Object.values(r.actors),previous=new Map(actors.map(a=>[a.id,{...a.hero}]));
 actors[0].hero.x=center.x+90;actors[1].hero.x=center.x-90;
 AI.separate({actors,previous,nav:r.nav});
 assert.ok(actors[0].hero.x<actors[1].hero.x,'a dash cannot tunnel through the opponent');
 assert.ok(gap({actors})>=36-1e-6);
 let edge=0;while(edge<center.x&&!r.nav.walkable(edge,center.y))edge+=1;
 Object.assign(actors[0].hero,{x:edge,y:center.y});Object.assign(actors[1].hero,{x:edge+4,y:center.y});
 AI.separate({actors,previous:new Map(),nav:r.nav});
 assert.ok(gap({actors})>=36-1e-6,'a boundary cannot force the two bodies to overlap');
 for(const a of actors)assert.ok(r.nav.walkable(a.hero.x,a.hero.y));
});
