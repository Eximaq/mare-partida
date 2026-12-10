'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const E=require('../world-battle.cjs'),characters=require('../character-system.js'),T=require('../talent-system.js');

function fighter(classId,{pvp=false,enemy=true}={}){
 const stats=characters.derive({classId,level:40},E.catalog.classes[classId],E.catalog.factions.pirate,{attack:0,defense:0,hp:0});
 Object.assign(stats,{maxHP:2000,maxEnergy:2000,physical:400,elemental:400,attack:400,defense:0,magicDefense:0,crit:0,
  accuracy:1,evasion:0,healthRegen:0,vitalityHealthRegen:0,vitalityRegenRate:0,regenBuff:0,healing:100,
  healingReceivedPercent:0,mitigation:0,impactResistancePercent:0});
 const b=E.create(null,stats,1000,()=>.5);b.area='beach';b.auto=false;b.autoSkills=false;
 const target={id:'opponent',x:1030,y:1000,alive:true,hp:10000,maxHP:10000,defense:0,magicDefense:0,evasion:0,
  source:pvp?'kingdom-war':'world',type:'fighter',reach:40,attack:400,returning:false};
 b.mobs=enemy?[target]:[];b.targetId=enemy?target.id:null;
 const hero={x:1000,y:1000,direction:'right'},hits=[];
 const nav={map:{spawn:{...hero},width:3072,height:2304},walkable:()=>true,clear:()=>true,projectileClear:()=>true};
 const context={id:'self',hero,nav,stats,classId,factionId:'pirate',level:40,build:T.empty(),rng:()=>.5,
  combatMode:pvp?'pvp':'pve',shared:{actorId:'self',owns:()=>false},...(pvp?{pvp:{hit:(other,amount)=>hits.push({id:other.id,amount}),talentTargets:enemies=>enemies}}:{})};
 let now=1000;
 const step=(dt=.05,extra={})=>E.step(b,{...context,now:now+=dt*1000,dt,...extra});
 return {b,stats,target,hero,nav,context,hits,step};
}

// Regressions: the old healer sacrifices an entire offensive action to a tiny
// self heal; an absent/blocked enemy must never prevent the healing itself.
test('PvE healer restores the hybrid amount and can damage a valid enemy in the same cast',()=>{
 const f=fighter('healer');f.b.hp=900;f.b.skillJob={index:0,targetId:f.target.id,remaining:0};
 f.step();assert.equal(f.b.hp,1130,'30 from own HP plus 200 from healing potency');
 for(let i=0;i<10;i++)f.step(.1);
 assert.ok(f.target.hp<10000,'the restoration cast also releases its offensive hit');
 assert.equal(f.b.events.filter(e=>e.type==='projectile').length,1);
});

test('PvE healer still heals without an enemy and refuses a needless full-health cast',()=>{
 const f=fighter('healer',{enemy:false});f.b.hp=900;f.b.skillJob={index:0,remaining:0};
 f.step();assert.equal(f.b.hp,1130);assert.equal(f.b.events.filter(e=>e.type==='damage'||e.type==='projectile').length,0);
 f.b.hp=2000;assert.equal(E.skill(f.b,0,{...f.context,now:1000}),false);
});

test('a restorative cast reserves its equipment before an approaching enemy becomes hittable',()=>{
 for(const reachesImpact of [true,false]){
  const f=fighter('healer'),range=E.combatStats(f.b,f.context).range;
  f.b.hp=900;f.target.x=f.hero.x+range+5;
  let confirmed=0;
  f.context.wear={owner:'self',begin:()=>({ids:['weapon-at-cast'],confirmed:false}),confirm:()=>{confirmed++;}};
  assert.equal(E.skill(f.b,0,{...f.context,now:1000}),true);
  assert.ok(E.pendingWearIds(f.b).has('weapon-at-cast'),'equipment cannot be transferred while its restorative impact is pending');
  assert.equal(confirmed,0,'reserving the item does not consume durability');
  if(reachesImpact)f.target.x=f.hero.x+30;
  for(let i=0;i<40;i++)f.step();
  assert.ok(f.b.hp>900,'the healing does not depend on the offensive impact');
  assert.equal(f.target.hp<10000,reachesImpact);
  assert.equal(confirmed,reachesImpact?1:0,'only a damaging impact consumes durability, once');
  assert.equal(E.pendingWearIds(f.b).size,0);
 }
});

test('restoration on an ally follows the same PvE formula and actual missing health',()=>{
 const f=fighter('healer',{enemy:false}),ally={id:'ally',b:{hp:700},stats:{maxHP:1000,healingReceivedPercent:0},hero:{x:1020,y:1000}};
 f.b.hp=1800;f.b.skillJob={index:0,remaining:0};f.step(.05,{allies:[ally]});
 assert.equal(ally.b.hp,930);assert.equal(f.b.hp,1800);
 ally.b.hp=980;f.b.hp=2000;f.b.skillJob={index:0,remaining:0};f.step(.05,{allies:[ally]});assert.equal(ally.b.hp,1000);
});

test('PvP restoration remains distinct from the PvE hybrid amount',()=>{
 const f=fighter('healer',{pvp:true,enemy:false});f.b.hp=900;f.b.skillJob={index:0,remaining:0};f.step();
 assert.equal(f.b.hp,1000);assert.equal(f.b.events.filter(e=>e.type==='projectile').length,0);
});

test('PvP elemental attacks respect evasion at the actual impact',()=>{
 const f=fighter('strategist',{pvp:true});f.stats.accuracy=.1;f.target.evasion=.5;
 f.b.pending={targetId:f.target.id,remaining:0};f.step();
 assert.equal(f.b.events.filter(e=>e.type==='miss').length,1);assert.equal(f.b.projectiles.length,0);
});

test('a committed melee impact tolerates a short retreat without extending initiation range',()=>{
 const f=fighter('sword',{pvp:true});const range=E.combatStats(f.b,f.context).range;
 f.target.x=f.hero.x+range+20;
 assert.equal(E.skill(f.b,0,{...f.context,now:1000}),false,'the attack cannot start from the tolerance zone');
 f.b.pending={targetId:f.target.id,remaining:0};f.step();assert.equal(f.hits.length,1,'a previously committed attack still connects');
 f.target.x=f.hero.x+range+80;f.b.pending={targetId:f.target.id,remaining:0};f.step();assert.equal(f.hits.length,1,'large retreats still avoid the impact');
 f.target.x=f.hero.x+range+20;f.nav.projectileClear=()=>false;f.b.pending={targetId:f.target.id,remaining:0};f.step();assert.equal(f.hits.length,1,'walls still block it');
});

test('the PvP automatic policy can spend an area skill against a single opponent',()=>{
 const f=fighter('sword',{pvp:true});f.b.auto=true;f.b.autoSkills=true;f.b.cooldowns=[999,0];f.step(.05);
 assert.equal(f.b.events.filter(e=>e.type==='skill'&&e.index===1).length,1);
});

test('combined passive PvP recovery is capped after healing-received bonuses',()=>{
 const f=fighter('cyborg',{pvp:true,enemy:false});
 Object.assign(f.stats,{healthRegen:100,vitalityHealthRegen:70,vitalityRegenRate:.035,healingReceivedPercent:1});
 f.b.hp=500;f.step(1);
 assert.ok(f.b.hp>500);assert.ok(f.b.hp<=505.1+1e-9,'at most 0.3% of the contextual 1700 HP during one second');
});

test('PvP guard recovery no longer restores its full PvE percentage',()=>{
 const f=fighter('brawler',{pvp:true,enemy:false});f.b.hp=500;f.b.skillJob={index:1,remaining:0};f.step();
 assert.ok(f.b.hp>500);assert.ok(f.b.hp<=600,'recovery must fit the reduced outgoing PvP damage scale');
});

test('lifesteal is a percentage of damage already scaled for PvP, with no second reduction',()=>{
 const f=fighter('brawler',{pvp:true});f.context.build={nodes:{'brawler-0-0':10},keystone:'fury',ultimate:null};f.b.hp=500;
 f.b.pending={targetId:f.target.id,remaining:0};f.step();
 assert.equal(f.hits.length,1);
 const restored=f.b.hp-500,expected=f.hits[0].amount*.12;
 assert.ok(Math.abs(restored-expected)<1e-9,`restored ${restored}, expected ${expected}`);
});

test('current live encounters keep their HP, cooldowns and targets during the rule upgrade',()=>{
 assert.doesNotThrow(()=>E.upgradeBalance(null));
 const f=fighter('sword');f.b.hp=911;f.b.cooldowns=[2.4,6.8];f.b.rulesHash='e07bc3273bfb4b36015bf76d40a3b96bfaee8ead67fa4f29ae8aa2ea06d0a808';
 const expected=structuredClone({...f.b,rulesHash:E.rulesHash});
 E.upgradeBalance(f.b);assert.deepEqual(f.b,expected);E.upgradeBalance(f.b);assert.deepEqual(f.b,expected);
});
