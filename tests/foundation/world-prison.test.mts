import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),E=require('../../world-battle.cjs'),P=require('../../prison-system.js'),C=require('../../character-system.js'),M=E.prisonCatalog,maps=require('../../world-catalog.cjs').load();
function setup(floor=1){
 const stats={...C.derive({classId:'sword',level:1,attributes:C.empty()},E.catalog.classes.sword,E.catalog.factions.pirate,{attack:0,defense:0,hp:0}),maxHP:1000,maxEnergy:100,accuracy:1,crit:0,evasion:0,healthRegen:0,energyRegen:0};
 const b=E.create(null,stats,1000,()=>0),spec=P.rollEncounter(floor,M,()=>0),hero={...maps.maps['impel-down'].spawn},nav=maps.navigation('impel-down');
 b.cooldowns=[7,9];b.talentCooldowns={immortalUntil:90000};b.energy=42;E.enterPrison(b,spec,stats,hero);
 let now=1000;const step=(dt=.05)=>E.step(b,{hero,nav,stats,baseStats:stats,classId:'sword',factionId:'pirate',level:1,build:{nodes:{},keystone:null,ultimate:null},rng:()=>0,now:now+=dt*1000,dt});
 return {b,spec,hero,stats,step};
}
test('prison uses exactly one original scaled monster and preserves energy, cooldowns and regional hunts',()=>{
 for(const floor of [1,5,50,100]){const f=setup(floor),m=f.b.mobs[0];assert.equal(f.b.mobs.length,1);assert.equal(m.hp,f.spec.hp);assert.equal(m.attack,f.spec.atk);assert.equal(m.defense,f.spec.def);assert.equal(f.b.area,'impel-down');assert.equal(f.b.energy,42);assert.deepEqual(f.b.cooldowns,[7,9]);assert.equal(f.b.talentCooldowns.immortalUntil,90000);assert.equal(m.type,f.spec.type);assert.equal(!!m.prisonElite,floor%5===0);}
});
test('prison enemy approaches without provocation and remains aggressive beyond ordinary leash',()=>{
 const f=setup(),x=f.b.mobs[0].x;f.b.auto=false;f.step(1);assert(f.b.mobs[0].x<x);assert(f.b.mobs[0].engaged);assert(!f.b.mobs[0].returning);f.step(1);assert(f.b.mobs[0].x<x);
});
test('prison victory produces a single domain event with no regional rewards or respawns',()=>{
 const f=setup(),m=f.b.mobs[0],hunts=structuredClone(f.b.hunts);Object.assign(f.hero,{x:m.x-20,y:m.y});Object.assign(m,{hp:1,defense:0,attackClock:999});f.b.pending={targetId:m.id,remaining:0};f.b.auto=false;
 const r=f.step();assert.equal(r.kills.length,1);assert.equal(r.kills[0].prisonFloor,1);assert.equal(r.kills[0].reward,null);assert.deepEqual(f.b.hunts,hunts);assert.equal(f.step(1).kills.length,0);assert.equal(f.b.mobs.length,1);
});
test('prison respawn restores the same encounter and server spawn without rerolling or changing cooldowns',()=>{
 const f=setup(),id=f.b.mobs[0].id;f.b.auto=false;f.b.hp=0;f.b.respawn=.01;f.b.mobs[0].hp=1;f.step();assert.equal(f.b.hp,f.stats.maxHP);assert.equal(f.b.mobs[0].hp,f.spec.hp);assert.equal(f.b.mobs[0].id,id);assert.equal(f.hero.x,maps.maps['impel-down'].spawn.x);assert.equal(f.hero.y,maps.maps['impel-down'].spawn.y);assert.equal(f.b.talentCooldowns.immortalUntil,90000);
});


test('the duel catalog preserves official enemies and omits all retired identities',()=>{
 assert.equal(Object.keys(E.prisonCatalog).length,28);
 for(const id of ['crab','bandit','spirit','boss'])assert.equal(E.prisonCatalog[id],undefined);
 assert.equal(P.resolveEncounter({floor:1,type:'crab',token:'impel-1-crab-1'},M).type,'cesar');
 assert(P.resolveEncounter({floor:5,type:'boss',token:'impel-5-boss-1'},M).prisonElite);
});

test('prison server applies the doubled damage once and upgrades a wounded fight in place',()=>{
 const first=setup(1),second=setup(2);
 for(const f of [first,second]){
  const monster=f.b.mobs[0];Object.assign(f.hero,{x:monster.x-20,y:monster.y});
  monster.attackClock=0;f.b.auto=false;f.step();
  const hurt=f.b.events.find((e:any)=>e.type==='hurt')?.amount;
  assert.equal(hurt,C.incoming(f.stats,f.spec.atk*1.6,false,.85,{monster}));
 }
 assert(second.b.hp<first.b.hp);
 const f=setup(6),m=f.b.mobs[0];
 const previous='3298aee04b7eb328cc649ab0e2c59ecc8b9b06934ea0e771606f64a0119466cc';
 f.b.rulesHash=previous;f.b.prison.spec.impelCurveRevision=1;
 Object.assign(m,{maxHP:1000,hp:250,attack:15,x:m.x+10});const {id,x,prisonToken}=m;
 E.upgradeBalance(f.b);
 assert.equal(f.b.rulesHash,E.rulesHash);
 assert.deepEqual([m.id,m.x,m.prisonToken],[id,x,prisonToken]);
 assert.equal(m.hp,Math.ceil(f.spec.hp/4));assert.equal(m.attack,f.spec.atk);
 assert.equal(m.attackSec,f.spec.attackSec);assert.equal(f.b.prison.spec.impelCurveRevision,P.CURVE_REVISION);
 const saved=structuredClone(f.b);E.upgradeBalance(f.b);assert.deepEqual(f.b,saved);
});

test('the previous live revision upgrades a wounded prison encounter without replaying its entry or healing to full',()=>{
 const f=setup(50),m=f.b.mobs[0];
 f.b.rulesHash='549bb1903c69d694b218e44f963cdb8cb0e3b830db9efde8b93e3ef45eb24f19';
 Object.assign(f.b.prison.spec,{impelCurveRevision:2,hp:52000,atk:1900});
 Object.assign(m,{impelCurveRevision:2,maxHP:52000,hp:13000,attack:1900});
 const {id,x,y,prisonToken,attackClock}=m,energy=f.b.energy,cooldowns=[...f.b.cooldowns];
 E.upgradeBalance(f.b);
 assert.equal(f.b.rulesHash,E.rulesHash);
 assert.deepEqual([m.hp,m.maxHP,m.attack],[45000,180000,80000]);
 assert.deepEqual([m.id,m.x,m.y,m.prisonToken,m.attackClock],[id,x,y,prisonToken,attackClock]);
 assert.equal(f.b.energy,energy);assert.deepEqual(f.b.cooldowns,cooldowns);
 const saved=structuredClone(f.b);E.upgradeBalance(f.b);assert.deepEqual(f.b,saved);
});

test('late floors sustain increasing pressure after the old attack plateau without raising the entry cost',()=>{
 const attacks=[1,10,30,50,60,75,90,100].map(floor=>setup(floor).b.mobs[0].attack);
 assert.deepEqual(attacks.slice(0,6),[26,950,2860,80000,400000,2085665]);
 assert.ok(attacks[6]>220000 && attacks[7]>890000);
});

test('the deployed prison battle refreshes attack once and preserves injuries, identity, progression and clocks',()=>{
 const f=setup(75),m=f.b.mobs[0];
 f.b.rulesHash='2cae09c95bd36a4779214a7cf05b5ac7c62cd67342d5655f3b198f4b245c63a7';
 Object.assign(f.b.prison.spec,{impelCurveRevision:3,atk:11148});
 Object.assign(m,{impelCurveRevision:3,atk:11148,hp:8888,attack:11148});
 const before=structuredClone(f.b);
 E.upgradeBalance(f.b);
 assert.equal(f.b.rulesHash,E.rulesHash);
 assert.equal(m.attack,2085665);
 assert.equal(f.b.prison.spec.atk,2085665);
 assert.deepEqual([m.id,m.hp,m.x,m.y,m.attackClock,f.b.cooldowns,f.b.energy,f.b.prison.token],
  [before.mobs[0].id,8888,before.mobs[0].x,before.mobs[0].y,before.mobs[0].attackClock,before.cooldowns,before.energy,before.prison.token]);
 const resumed=structuredClone(f.b);E.upgradeBalance(f.b);assert.deepEqual(f.b,resumed);
});

test('skipped updates still refresh the prison curve while foreign signatures stay blocked',()=>{
 const f=setup(75),m=f.b.mobs[0];
 f.b.rulesHash='unverified';
 Object.assign(f.b.prison.spec,{impelCurveRevision:3,atk:11148});
 Object.assign(m,{impelCurveRevision:3,attack:11148});
 const before=structuredClone(f.b);E.upgradeBalance(f.b);assert.deepEqual(f.b,before);
 f.b.rulesHash='60bd96741fe72740d18a420a3a6beaa7331270f4bc6c31675dc40258a6a6605b';
 E.upgradeBalance(f.b);assert.equal(f.b.rulesHash,E.rulesHash);assert.equal(m.attack,2085665);
});

test('a prison rush closes the gap and only control profiles interrupt a player',()=>{
 for(const floor of [1,3,5,60]){
  const f=setup(floor),m=f.b.mobs[0];f.b.auto=false;m.attackClock=99;
  Object.assign(f.hero,{x:m.x-225,y:m.y});
  m.rushReady=1;
  for(let n=0;n<7;n++)f.step();
  assert(Math.hypot(m.x-f.hero.x,m.y-f.hero.y)<90);
  assert.equal(f.b.prisonStunUntil>1350,floor!==1);
  assert.equal(f.b.hp,1000);
  const next=m.rushReady;
  f.hero.x=m.x-200;f.step();assert.equal(m.rushReady,next);
  E.cancel(f.b);assert(!f.b.prisonStunUntil);
 }
});
