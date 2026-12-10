'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const E=require('../world-battle.cjs'),C=require('../character-system.js');
const A=require('../akainu-combat.js'),D=require('../weekly-admirals.js'),S=require('../daily-sword-battle.cjs');
const P=require('../prison-system.js');
// Audited against the Git blob SHAs of all 104 sources at main 0e9b392.
const predecessor='e07bc3273bfb4b36015bf76d40a3b96bfaee8ead67fa4f29ae8aa2ea06d0a808';
const stats=C.derive({classId:'sword',level:10,attributes:C.empty()},E.catalog.classes.sword,E.catalog.factions.pirate,{attack:0,defense:0,hp:0});
function snapshot(kind){
 const b=E.create(kind==='hunt'||kind==='party'?'beach':null,stats,1000,()=>.5);
 if(kind==='dungeon'||kind==='chest')E.enterDungeon(b,'alvida',{phase:kind==='chest'?'pending':'running',runId:'run-preserved',encounterId:'encounter-preserved',spawnId:'dungeon-preserved',reward:{receipt:'reward-preserved'}},stats,{});
 if(kind==='prison')E.enterPrison(b,P.createRun({floor:1,catalog:E.prisonCatalog,random:()=>.5}).startFloor(),stats,{}, {id:'prison-preserved',missionRunId:'mission-preserved'});
 if(kind==='admiral'){
  const profile={...D.balanceProfile('akainu'),hp:300000};
  b.area='marineford';b.weeklyBossInstanceId='weekly-preserved';
  b.mobs=[D.initialize(A.create({id:'admiral-preserved',x:512,y:512,profile,now:1000}),'akainu')];
 }
 if(kind==='swords'){
  b.area='arena-espadachins';b.weeklyBossInstanceId='swords-preserved';
  const boss=S.create({id:'sword-preserved',boss:'daily-shanks',x:512,y:512,now:1000});
  boss.maxHP=boss.profile.hp=333000;b.mobs=[boss];
 }
 if(kind==='party')b.partyInstanceId='party-preserved';
 Object.assign(b,{rulesHash:predecessor,hp:73,energy:41,potionReadyAt:88000,cooldowns:[3.4,1.8],attackClock:.25,
  targetId:b.mobs[0]?.id??null,pending:{targetId:b.mobs[0]?.id??null,remaining:.32,wearId:'wear-preserved'},
  projectiles:[{id:'projectile-preserved',x:530,y:520,remaining:.15}],wearConfirmed:['wear-receipt'],
  events:[{seq:4,type:'hurt',amount:20}],seq:4});
 if(b.mobs[0])Object.assign(b.mobs[0],{hp:17,attackClock:.41,attackSec:C.monsterAttackInterval,
  action:{id:'attack-preserved',kind:'punch',impactAt:1400,endAt:1800},nextPunchAt:3200,nextAoeAt:9000});
 return b;
}

test('the exact deployed predecessor keeps encounters, resources, timers and reward state',()=>{
 for(const kind of ['hunt','party','dungeon','chest','prison','admiral','swords']){
  const b=snapshot(kind),before=structuredClone(b),mobs=b.mobs;
  E.upgradeBalance(b);
  assert.deepEqual(b,{...before,rulesHash:E.rulesHash},kind+' changes only the signature');
  assert.equal(b.mobs,mobs,kind+' keeps the canonical room object');
 }
});

test('reloading an already promoted event does not raise existing boss HP or restart its cast',()=>{
 for(const kind of ['admiral','swords']){
  const b=snapshot(kind);E.upgradeBalance(b);assert.equal(b.rulesHash,E.rulesHash);const once=structuredClone(b);
  E.upgradeBalance(b);assert.deepEqual(b,once,kind);
  assert.equal(b.mobs[0].hp,17);assert.equal(b.mobs[0].maxHP,kind==='admiral'?300000:333000);
 }
});

test('an unknown predecessor remains blocked by the combat boundary',()=>{
 const b=snapshot('admiral');b.rulesHash='unknown-expedition-predecessor';
 E.upgradeBalance(b);assert.equal(b.rulesHash,'unknown-expedition-predecessor');
 assert.throws(()=>E.step(b,{dt:.05}),/battle_rules_changed/);
});
