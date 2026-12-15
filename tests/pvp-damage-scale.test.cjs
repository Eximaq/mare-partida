'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const E=require('../world-battle.cjs'),chars=require('../character-system.js'),T=require('../talent-system.js');
const C=require('../coliseu-combat.cjs'),vfx=require('../combat-vfx.js');

function fixture({pvp=true,fruitId=null,classId='sword'}={}){
 const stats=chars.derive({classId,level:20},E.catalog.classes[classId],E.catalog.factions.pirate,{attack:0,defense:0,hp:0});
 Object.assign(stats,{maxHP:2000,maxEnergy:2000,physical:400,elemental:400,attack:400,defense:0,magicDefense:0,crit:0,
  accuracy:1,evasion:0,healthRegen:0,vitalityHealthRegen:0,vitalityRegenRate:0,mitigation:0,impactResistancePercent:0});
 const b=E.create(null,stats,1000,()=>.5);b.area='beach';b.autoSkills=false;
 const target={id:'other',x:1030,y:1000,alive:true,hp:10000,maxHP:10000,defense:0,magicDefense:0,evasion:0,
  accuracy:1,source:pvp?'kingdom-war':'world',type:'fighter',reach:40,attack:400,returning:false};
 b.mobs=[target];b.targetId=target.id;
 const hero={x:1000,y:1000,direction:'right'},hits=[];
 const nav={map:{spawn:hero,width:3072,height:2304},walkable:()=>true,clear:()=>true,projectileClear:()=>true};
 const context={id:'me',hero,nav,stats,classId,fruitId,factionId:'pirate',level:20,build:T.empty(),rng:()=>.5,
  shared:{actorId:'me',owns:()=>false},...(pvp?{pvp:{hit:(target,amount)=>hits.push({id:target.id,amount}),talentTargets:enemies=>enemies}}:{})};
 let now=1000;
 const step=(dt=.05,extra={})=>E.step(b,{...context,now:now+=dt*1000,dt,...extra});
 return {b,target,stats,hero,hits,context,step};
}

test('basic and class hits use a single PvP reduction before their authoritative impact',()=>{
 for(const [kind,want] of [['basic',108],['class',270]]){
  const f=fixture();
  if(kind==='basic')f.b.pending={targetId:f.target.id,remaining:0};
  else f.b.skillJob={targetId:f.target.id,index:0,remaining:0};
  f.step();
  assert.equal(f.hits.length,1);
  assert.equal(f.hits[0].amount,want,kind+' applies the 7% melee bonus to 404 / 1010 before the 25% PvP scale');
  assert.equal(f.b.events.find(e=>e.type==='damage').amount,want,'replay records the scaled amount');
 }
});

test('projectiles, fruit damage and periodic damage share the PvP reduction',()=>{
 const projectile=fixture();
 projectile.b.projectiles.push(vfx.projectile('gunner',projectile.hero,projectile.target.id,{damage:400,secondary:true}));
 projectile.step();assert.deepEqual(projectile.hits.map(h=>h.amount),[100]);
 const poison=fixture();poison.target.talentPoison={power:100,remaining:3,clock:.95};
 poison.step();assert.deepEqual(poison.hits.map(h=>h.amount),[25]);
 const fruit=fixture({fruitId:'akuma_mato_mato'});
 E.combatStats(fruit.b,fruit.context);
 fruit.target.wolfBleed={started:0,nextTick:1,attack:400};
 fruit.step();assert.deepEqual(fruit.hits.map(h=>h.amount),[20],'80 raw bleed damage is reduced once');
});

test('PvE damage and incoming already-scaled hits retain their own rules',()=>{
 const pve=fixture({pvp:false});pve.b.pending={targetId:pve.target.id,remaining:0};pve.step();
 assert.equal(pve.target.hp,9784,'PvE applies the 7% melee bonus to 404 before the 50% monster damage factor');
 const pvp=fixture();
 pvp.step(0,{pvp:{hit:()=>{},impacts:[{source:pvp.target,amount:100,physical:true}]}});
 assert.equal(pvp.b.hp,1900,'incoming 100 was scaled by the attacker and is not reduced again');
});

test('reflection preserves its percentage of already-reduced received damage',()=>{
 const f=fixture({fruitId:'akuma_supa_supa'});E.combatStats(f.b,f.context);
 f.step(0,{pvp:{hit:(target,amount)=>f.hits.push({id:target.id,amount}),impacts:[{source:f.target,amount:100,physical:true}]}});
 assert.equal(f.b.hp,1900);
 assert.deepEqual(f.hits.map(h=>h.amount),[5],'Supa passive reflects 5% of the 100 received, not another quarter');
});

test('an independent freeze burst triggered by reflection is still reduced once',()=>{
 const f=fixture({fruitId:'akuma_supa_supa'});E.combatStats(f.b,f.context);
 Object.assign(f.target,{rankSFreezeUntil:100,rankSFreezePower:400});
 f.step(0,{pvp:{hit:(target,amount)=>f.hits.push({id:target.id,amount}),impacts:[{source:f.target,amount:100,physical:true}]}});
 assert.deepEqual(f.hits.map(h=>h.amount),[105],'5 reflected damage plus 25% of the independent 400 freeze burst');
});

test('comparable level sixty fighters exchange several attacks before the Coliseu result',()=>{
 const input=Object.fromEntries(['sword','gunner'].map((classId,i)=>{
  const id='player-'+i,factionId=i?'marine':'pirate';
  const stats=chars.derive({classId,level:60},E.catalog.classes[classId],E.catalog.factions[factionId],{attack:0,defense:0,hp:0});
  return [id,{id,classId,factionId,level:60,stats,baseStats:structuredClone(stats),build:T.empty(),haki:{unlocked:false}}];
 }));
 let seed=104729;
 const replay=C.simulate('player-0','player-1',input,{startedAt:100000,rng:()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)});
 assert.ok(replay.durationMs>=6000,'comparable fighters must survive the opening burst');
 assert.ok(replay.durationMs<=90000);
 assert.ok(replay.frames.flatMap(f=>f.events).filter(e=>e.type==='damage').length>=6);
});

test('the previous live combat signature upgrades without changing PvE state',()=>{
 const f=fixture({pvp:false});
 f.b.rulesHash='7c488c5157959ffdfa0aec67e9c3ed8bc8512f947c123b15033fde6f17092d24';
 f.b.hp=901;f.b.cooldowns=[3.5,7];f.target.hp=9990;
 const expected=structuredClone({...f.b,rulesHash:E.rulesHash});
 E.upgradeBalance(f.b);assert.deepEqual(f.b,expected);
 E.upgradeBalance(f.b);assert.deepEqual(f.b,expected,'migration is idempotent');
});
