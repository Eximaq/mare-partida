'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');

test('strong fixtures obey level gates, talent budgets and available equipment recipes',()=>{
  const F=require('../tools/chronicles/fixtures.cjs');
  const T=require('../talent-system.js');
  const Forge=require('../forge-system.js');
  for(const classId of F.classIds)for(const level of [40,50,180]){
    const actor=F.fighter(classId,'fixture',{level,profile:'strong'});
    assert.equal(actor.level,level);
    assert.equal(T.validate(classId,actor.build,actor.metadata.talentBudget,actor.build),'');
    assert.ok(T.spent(actor.build)<=actor.metadata.talentBudget);
    assert.equal(actor.haki.unlocked,level>=50);
    assert.ok(actor.fruitId);
    assert.ok(actor.stats.maxHP>0&&Number.isFinite(actor.stats.attack));
    for(const item of Object.values(actor.equipment).filter(item=>item&&Forge.isGear(item,F.items))){
      assert.ok(item.level<=level);
      assert.equal(item.plus,20);
      assert.equal(item.potential,100);
      assert.notEqual(item.rarity,'supreme','unavailable Supreme recipes cannot inflate the benchmark');
      assert.notEqual(F.items[item.def].normalDrop,false,'reserved accessories without an acquisition source cannot inflate an obtained-build fixture');
      assert.ok(item.sockets.every(id=>id&&Forge.pearlById[id]));
    }
  }
});

test('the mandatory matrix includes every guardian, class and isolated level offset',()=>{
  const B=require('../tools/chronicles-benchmark.cjs');
  const R=require('../chronicles-rules.cjs');
  const F=require('../tools/chronicles/fixtures.cjs');
  const rows=B.configurations({profiles:['strong'],pilots:['auto']});
  for(const guardian of R.guardians)for(const classId of F.classIds)for(const offset of [0,10,20,40])
    assert.ok(rows.some(row=>row.guardianId===guardian.id&&row.kind==='solo'&&row.members[0].classId===classId&&row.members[0].level===guardian.level+offset));
  for(const size of [2,3,4])assert.ok(rows.some(row=>row.members.length===size));
  assert.ok(rows.some(row=>row.kind==='support'&&row.members.some(member=>member.classId==='healer')));
  assert.ok(rows.some(row=>row.kind==='mixed'&&new Set(row.members.map(member=>member.level)).size>1));
});

test('real combat telemetry is deterministic and counts damage without granting a respawn',()=>{
  const B=require('../tools/chronicles-benchmark.cjs');
  const config={guardianId:'benn-beckman',kind:'solo',profile:'strong',pilot:'auto',members:[{classId:'sword',level:40}]};
  const first=B.run(config,{seed:7,seconds:20,dt:.1}),second=B.run(config,{seed:7,seconds:20,dt:.1});
  assert.deepEqual(first,second);
  assert.ok(first.seconds>0&&first.seconds<=20);
  assert.ok(['victory','defeat','timeout'].includes(first.outcome));
  assert.equal(first.respawns,0);
  assert.ok(Number.isFinite(first.damageDealt)&&first.damageDealt>=0);
  assert.equal(first.damageDealt,first.actors.reduce((sum,actor)=>sum+actor.damage,0));
  assert.equal(first.healthPotions,first.actors.reduce((sum,actor)=>sum+actor.healthPotions,0));
});

test('compressed evidence preserves measured trials and ignores machine timing',()=>{
  const B=require('../tools/chronicles-benchmark.cjs');
  const {gunzipSync}=require('node:zlib');
  const measured={provenance:{engineRulesHash:'measured-rules'},runs:[{seed:1,outcome:'defeat',seconds:38.4,damageDealt:12345}],wallSeconds:1};
  const first=B.evidenceBytes(measured),repeat=B.evidenceBytes({...measured,wallSeconds:999});
  assert.deepEqual(first,repeat,'wall clock speed must not change the archived evidence');
  assert.deepEqual(JSON.parse(gunzipSync(first).toString()),{provenance:measured.provenance,runs:measured.runs});
  assert.notDeepEqual(first,B.evidenceBytes({...measured,runs:[{...measured.runs[0],damageDealt:54321}]}));
});

test('health recovery measures real HP writes including sustain and potions',()=>{
  const B=require('../tools/chronicles-benchmark.cjs');
  const config={guardianId:'benn-beckman',kind:'solo',profile:'strong',pilot:'auto',members:[{classId:'brawler',level:40}]};
  const result=B.run(config,{seed:3,seconds:20,dt:.1}),actor=result.actors[0];
  assert.ok(actor.healthRecovered>0);
  assert.ok(Math.abs(actor.initialHp+actor.healthRecovered-actor.damageReceived-actor.hp)<1e-6);
  assert.ok(Math.abs(Object.values(actor.healthRecoveredBy10s).reduce((n,value)=>n+value,0)-actor.healthRecovered)<1e-6);
});

test('the offensive Brawler variant retains the same legal levels and equipment investment',()=>{
  const F=require('../tools/chronicles/fixtures.cjs');
  for(const level of [40,50,60,80]){
    const defensive=F.fighter('brawler','bari',{level,profile:'strong'});
    const offensive=F.fighter('brawler','gura',{level,profile:'strong',fruitId:'akuma_gura_gura'});
    assert.equal(defensive.fruitId,'akuma_bari_bari');assert.equal(offensive.fruitId,'akuma_gura_gura');
    assert.deepEqual(offensive.allocated,defensive.allocated);
    assert.deepEqual(offensive.equipment.weapon,defensive.equipment.weapon);
    assert.equal(offensive.equipment.akuma_no_mi.fruitId,offensive.fruitId);
    assert.equal(offensive.metadata.fruitId,offensive.fruitId);
  }
});
