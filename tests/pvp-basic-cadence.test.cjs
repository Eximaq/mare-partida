'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const E=require('../world-battle.cjs'),characters=require('../character-system.js'),T=require('../talent-system.js');

// A stationary, non-attacking opponent isolates the real scheduler from AI
// movement. All damage, action locks and cooldowns still use the battle engine.
function duel(speed,{pvp=true,fruitId=null}={}){
 const stats=characters.derive({classId:'sword',level:40},E.catalog.classes.sword,E.catalog.factions.pirate,{attack:0,defense:0,hp:0});
 Object.assign(stats,{maxHP:5000,maxEnergy:5000,physical:100,elemental:100,attack:100,defense:0,magicDefense:0,
  speed,range:48,crit:0,accuracy:1,evasion:0,healthRegen:0,vitalityHealthRegen:0,vitalityRegenRate:0,regenBuff:0,healingReceivedPercent:0});
 let b=E.create(null,stats,1000,()=>.5),now=1000;
 b.area='beach';b.auto=true;b.autoSkills=false;
 b.mobs=[{id:'opponent',x:1030,y:1000,alive:true,hp:1e9,maxHP:1e9,defense:0,magicDefense:0,evasion:0,
  source:pvp?'kingdom-war':'world',type:'fighter',reach:40,attack:100,returning:false}];b.targetId='opponent';
 const hero={x:1000,y:1000,direction:'right'},attacks=[];
 const nav={map:{spawn:{...hero},width:3072,height:2304},walkable:()=>true,clear:()=>true,projectileClear:()=>true,
  path:()=>[],follow:()=>{}};
 const context={id:'self',hero,nav,stats,classId:'sword',factionId:'pirate',level:40,build:T.empty(),rng:()=>.5,fruitId,
  combatMode:pvp?'pvp':'pve',shared:{actorId:'self',owns:()=>false},...(pvp?{pvp:{hit:()=>{}}}:{})};
 function step(dt=.05,extra={}){
  const seq=b.seq;now+=dt*1000;E.step(b,{...context,now,dt,...extra});
  for(const event of b.events)if(event.seq>seq&&event.type==='attack')attacks.push({...event,realAt:now});
 }
 function untilCount(count){for(let i=0;attacks.length<count&&i<2000;i++)step();assert.equal(attacks.length,count);return attacks.at(-1);}
 return {get b(){return b;},get now(){return now;},get target(){return b.mobs[0];},stats,hero,nav,context,attacks,step,untilCount,
  run(seconds){for(let i=0;i<seconds/.05;i++)step();return attacks;},reload(){b=JSON.parse(JSON.stringify(b));}};
}
function intervals(attacks){return attacks.slice(1).map((a,i)=>a.realAt-attacks[i].realAt);}

test('nearby PvP speeds do not lose a full 50 ms tick on every basic attack',()=>{
 for(const fruitId of [null,'akuma_bomu_bomu']){
  const slow=duel(1.66541,{fruitId}).run(60),fast=duel(1.679,{fruitId}).run(60);
  assert.ok(slow.length>=fast.length-1,`slower build started ${slow.length}, faster build ${fast.length}`);
  assert.ok(slow.length<=fast.length,'additional speed cannot reduce attack count');
 }
});

test('PvP compensation never starts basics less than 500 ms apart or carries more than a tick',()=>{
 for(const speed of [1.66541,1.99,2,3]){
  const attacks=duel(speed).run(20);
  assert.ok(intervals(attacks).every(gap=>gap>=500),'the cap uses actual starts, not visual timestamps');
  assert.ok(attacks.every(a=>a.realAt-a.startedAt>=0&&a.realAt-a.startedAt<=50+1e-8));
 }
});

test('PvE basic scheduling retains its existing discrete timing',()=>{
 for(const [speed,expected] of [[1.66541,650],[1.679,600]]){
  const attacks=duel(speed,{pvp:false}).run(10);
  assert.ok(intervals(attacks).every(gap=>gap===expected));
  assert.ok(attacks.every(a=>a.startedAt===a.realAt));
 }
});

test('legacy battles start without temporal credit and a saved PvP phase resumes identically',()=>{
 const continuous=duel(1.66541),reloaded=duel(1.66541);
 continuous.b.cooldowns=[8,9];reloaded.b.cooldowns=[8,9];
 for(let i=0;i<43;i++){continuous.step();reloaded.step();}
 reloaded.reload();
 for(let i=0;i<200;i++){continuous.step();reloaded.step();}
 assert.equal(continuous.attacks[0].realAt,continuous.attacks[0].startedAt);
 assert.deepEqual(reloaded.attacks,continuous.attacks);
 assert.equal(reloaded.b.hp,continuous.b.hp);assert.equal(reloaded.b.energy,continuous.b.energy);
 assert.deepEqual(reloaded.b.cooldowns,continuous.b.cooldowns);
});

test('interruptions discard PvP temporal credit instead of banking it for a later attack',()=>{
 const cases={
  cancel(f){E.cancel(f.b);},
  pause(f){f.b.auto=false;f.step();},
  control(f){f.hero.talentControl={type:'stun',remaining:1};f.b.auto=false;f.step();delete f.hero.talentControl;},
  manual(f){f.context.manualPath=[{x:1100,y:1000}];f.step();f.context.manualPath=[];},
  range(f){f.target.x=1200;f.step();f.target.x=1030;},
  wall(f){f.nav.projectileClear=()=>false;f.step();f.nav.projectileClear=()=>true;},
  target(f){f.target.id='replacement';f.b.targetId='replacement';f.step();},
 };
 for(const [name,interrupt] of Object.entries(cases)){
  const f=duel(1.66541);f.untilCount(2);interrupt(f);f.b.auto=true;f.b.targetId=f.target.id;
  const resumed=f.untilCount(3);
  assert.equal(resumed.startedAt,resumed.realAt,`${name} must start a fresh phase`);
  assert.ok(intervals(f.attacks).every(gap=>gap>=500));
 }
});

test('class and fruit casts preserve their own locks and do not transfer basic temporal credit',()=>{
 for(const source of ['class','fruit']){
  const f=duel(1.66541,{fruitId:'akuma_bomu_bomu'});f.untilCount(2);
  while(f.now+50<f.b.actionLockUntil)f.step();
  // Player commands can arrive between the worker's 50 ms substeps.
  const castAt=Math.ceil(f.b.actionLockUntil),accepted=source==='class'?
   E.skill(f.b,0,{...f.context,now:castAt}):E.fruitCast(f.b,'1',{...f.context,now:castAt});
  assert.equal(accepted,true,source);const lockedUntil=f.b.actionLockUntil;
  const resumed=f.untilCount(3);
  assert.ok(resumed.realAt>=lockedUntil,`${source} recovery must finish before a basic`);
  assert.equal(resumed.startedAt,resumed.realAt,`${source} interrupts the basic phase`);
 }
});

test('death and respawn cannot retain or accumulate PvP temporal credit',()=>{
 const f=duel(1.66541);f.untilCount(2);
 f.step(0,{pvp:{...f.context.pvp,respawnSeconds:.2,impacts:[{source:f.target,amount:1e9,physical:true}]}});
 assert.equal(f.b.hp,0);
 const resumed=f.untilCount(3);
 assert.equal(resumed.startedAt,resumed.realAt);assert.ok(intervals(f.attacks).every(gap=>gap>=500));
});
