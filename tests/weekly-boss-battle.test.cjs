'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const A=require('../akainu-combat.js'),E=require('../world-battle.cjs'),C=require('../character-system.js');
const S=fs.existsSync(path.join(__dirname,'../weekly-boss-battle.cjs'))?require('../weekly-boss-battle.cjs'):{};
const profile={hp:10000,attack:50,defense:0,magicDefense:0,speed:80,reach:65,attackSec:2,aoeCooldown:8,aoeRadius:120,aoeWindup:1,aoeMultiplier:1.6,level:50,leash:480};
const nav={map:{width:1200,height:1200,spawn:{x:600,y:600}},walkable:()=>true,projectileClear:()=>true,path:(_,p)=>[{...p}],follow(a,p,s,dt){if(!p.length)return;const t=p[0],d=Math.hypot(t.x-a.x,t.y-a.y),r=Math.min(1,s*dt/Math.max(d,.001));a.x+=(t.x-a.x)*r;a.y+=(t.y-a.y)*r;}};
function fixture(){const stats=C.derive({classId:'sword',level:10,attributes:C.empty()},E.catalog.classes.sword,E.catalog.factions.pirate,{attack:0,defense:0,hp:0});const room={id:'event',config:{profile},contributions:{},mobs:[A.create({id:'boss',x:300,y:300,profile,now:1000})]};const actors=['a','b'].map((id,i)=>{const b=E.create(null,stats,1000,()=>.5);b.weeklyBossInstanceId=room.id;b.area='marineford';b.mobs=room.mobs;b.autoSkills=false;return {id,connected:true,hero:{x:320+i*10,y:300,direction:'left'},b,stats,baseStats:stats,classId:'sword',factionId:'pirate',level:10,build:undefined};});return {room,actors};}
function step(f,now,dt=.05){assert.equal(typeof S.step,'function','Weekly shared combat not implemented');return S.step(f.room,f.actors,{nav,now,dt,rng:()=>.5});}
test('all actors use one boss HP pool and player attacks cannot produce hunt loot',()=>{const f=fixture(),m=f.room.mobs[0];m.hp=1;m.nextPunchAt=1e9;m.nextAoeAt=1e9;f.actors[0].b.pending={targetId:'boss',remaining:0};const r=step(f,1050);assert.equal(m.hp,0);assert.equal(m.alive,false);assert.equal(r.flatMap(x=>x.kills).length,1);assert.equal(r[0].kills[0].reward,null);assert.equal(r[0].kills[0].weeklyBossId,'event');assert.deepEqual(f.actors[1].b.mobs,f.actors[0].b.mobs);assert.equal(f.actors[0].b.hunts.areas.beach.kills,0);});
test('AoE uses the real defensive damage pipeline and hits two actors in one shared timeline',()=>{const f=fixture();f.room.mobs[0].nextAoeAt=1000;const initial=f.actors.map(a=>a.b.hp);for(let t=1050;t<=2200;t+=50)step(f,t);for(let i=0;i<2;i++)assert(f.actors[i].b.hp<initial[i]);assert.equal(f.room.mobs[0].attackCount,1);for(const a of f.actors)assert.equal(a.b.events.filter(e=>e.type==='hurt').length,1);});
test('disconnected actor has no damage, cooldown advance or contribution',()=>{const f=fixture();f.actors[1].connected=false;const before=structuredClone(f.actors[1].b);f.room.mobs[0].nextAoeAt=1000;for(let t=1050;t<=2200;t+=50)step(f,t);assert.equal(f.actors[1].b.hp,before.hp);assert.equal(f.actors[1].b.metrics,undefined);assert.equal(f.room.contributions.b,undefined);});
test('lethal player damage cancels an in-progress magma cast',()=>{const f=fixture();f.room.mobs[0].nextAoeAt=1000;step(f,1050);f.room.mobs[0].hp=1;f.actors[0].b.pending={targetId:'boss',remaining:0};step(f,1100);for(let t=1150;t<=2400;t+=50)step(f,t);assert.equal(f.actors[0].b.events.filter(e=>e.type==='hurt').length,0);assert.equal(f.room.mobs[0].telegraph,null);});
test('combat never credits idle observation as damage or healing',()=>{const f=fixture();step(f,1050);assert.equal(f.room.contributions.a.damage,0);assert.equal(f.room.contributions.a.healing,0);});
test('weekly impacts use each defender max HP and the current 0.80 attack factor exactly once',()=>{
 const D=require('../weekly-admirals.js'),f=fixture();
 f.room.mobs=[D.initialize(A.create({id:'boss',x:300,y:300,profile:D.balanceProfile('kizaru'),now:1000}),'kizaru')];
 const boss=f.room.mobs[0];boss.attack=999999;boss.nextAoeAt=1000;
 assert.equal(boss.maxHP,300000);
 const base=[4000,10000];
 for(const [i,a] of f.actors.entries()){
  a.stats={...a.stats,maxHP:base[i],mitigation:0,defense:0,magicDefense:0,impactResistancePercent:0};
  a.baseStats=a.stats;a.b.hp=base[i]/2;
 }
 for(let t=1050;t<=2400;t+=50)step(f,t);
 for(const [i,a] of f.actors.entries()){
  const max=E.combatStats(a.b,a).maxHP;
  assert.equal(max,base[i]);
  // The 01/12 combat revision applies 0.80 to weekly attacks before defenses.
  // With zero defenses and this fixed damage roll, the two hits are 156 / 390.
  const expected=[156,390][i];
  assert.equal(a.b.events.filter(e=>e.type==='hurt').length,1);
  assert.equal(a.b.events.find(e=>e.type==='hurt').amount,expected);
 }
 assert.equal(boss.attack,999999,'must not mutate the shared boss attack per defender');
});

test('the daily swordsmen and both weekly boss controllers cover 35% extra distance per tick',()=>{
 const D=require('../weekly-admirals.js'),daily=require('../daily-sword-battle.cjs');
 for(const kind of ['daily','admiral','legacy']){
  const f=fixture(),options={id:'boss',x:300,y:300,now:1000};
  if(kind==='daily')f.room.mobs=[daily.create({...options,boss:'daily-mihawk'})];
  if(kind==='admiral')f.room.mobs=[D.initialize(A.create({...options,profile:D.balanceProfile('kizaru')}),'kizaru')];
  for(const a of f.actors)a.hero={x:620,y:300};
  const boss=f.room.mobs[0];
  step(f,1100,.1);
  const distance={daily:8.64,admiral:12.15,legacy:10.8}[kind];
  assert.ok(Math.abs(boss.x-300-distance)<1e-8,kind+' moved '+(boss.x-300));
 }
});

test('in a public raid group support reaches only active members of the healer party',()=>{
 const f=fixture(),[caster,friend]=f.actors;
 caster.partyId=friend.partyId='crew-a';caster.classId='healer';
 const stranger=structuredClone(friend);stranger.id='other';stranger.partyId='crew-b';f.actors.push(stranger);
 for(const a of f.actors){a.b.hp=100;Object.assign(a.stats,{maxHP:3000,healing:100,healthRegen:0,vitalityHealthRegen:0,vitalityRegenRate:0});}
 caster.b.skillJob={index:0,remaining:0};step(f,1050);
 assert.ok(friend.b.hp>300);
 assert.ok(stranger.b.hp<101);
 caster.b.skillJob={index:1,remaining:0};step(f,1100);
 assert.ok(friend.b.guard>7);
 assert.equal(stranger.b.blessing,0);
});

test('automatic restoration in a raid saves its cooldown when only another party needs healing',()=>{
 function attempt(casterParty,friendParty,hp){
  const f=fixture(),[caster,friend]=f.actors;
  Object.assign(caster,{classId:'healer',partyId:casterParty,preferences:{healThreshold:.7}});
  friend.partyId=friendParty;
  for(const a of f.actors)Object.assign(a.stats,{maxHP:3000,maxEnergy:300,healthRegen:0,vitalityHealthRegen:0,vitalityRegenRate:0});
  Object.assign(caster.b,{hp,energy:300,auto:true,autoSkills:true,targetId:'boss',attackClock:30,cooldowns:[0,30]});
  friend.b.hp=2000;
  step(f,1100,.1);
  return caster.b;
 }
 const other=attempt('party-a','party-b',2900);
 assert.equal(other.cooldowns[0],0);
 assert.equal(other.energy,300);
 assert.equal(attempt('party-a','party-a',3000).skillJob?.index,0,'a wounded member can trigger a full-health caster');
 assert.equal(attempt('party-a','party-b',1800).skillJob?.index,0,'the caster can still self-heal');
 assert.equal(attempt(null,'party-b',2900).skillJob?.index,0,'solo raid triage remains unchanged');
});
