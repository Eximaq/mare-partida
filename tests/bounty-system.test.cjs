'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),B=require('../bounty-system.js');
const complete={...B.rules,competitive:{gvg:true,duels:true}};
const max={...B.rules.reference,impel:100,impelMax:100,hierarchy:8,hierarchyMax:8,haki:3,achievements:1};

test('each active source has an absolute ceiling even when competitive sources are disabled',()=>{
  for(const [key,score] of Object.entries({power:.15,impel:.06,level:.06,hierarchy:.06,haki:.045,achievements:.03,berry:.01,crew:.035})){
    const input={impelMax:100,hierarchyMax:8,[key]:max[key]};
    assert.equal(B.calculate(input).score,score,key);
    assert.equal(B.calculate(input,complete).score,score,key);
  }
});
test('the displayed amount follows the exponential curve with capped inputs',()=>{
  assert.equal(B.calculate({}).berry,10000);
  assert.equal(B.calculate({power:100000}).berry,375837);
  assert.equal(B.calculate(max).score,.45);
  assert.equal(B.calculate({...max,power:1e20,berry:1e20}).berry,530884444);
  assert.equal(B.calculate(max,complete).score,.55);
  assert.equal(B.calculate(max,complete).berry,1000000000);
  assert.equal(B.calculate({}).version,2);
});
test('solo progression at the minimum power for each objective pet',()=>{
  const solo={impelMax:100,hierarchyMax:8,crew:0};
  const pets=require('../pet-rules.js');
  for(const [id,level,power,attribute,impel,hierarchy,haki,achievements,berry,estimate,threshold] of [
    ['den_den_mushi',35,10000,150,10,2,0,.20,100000,535504,500000],
    ['hattori',70,30000,275,20,3,0,.25,500000,1436419,1250000],
    ['suu',100,15000,400,25,4,1,.33,1000000,2847257,2500000]
  ]){
    const bounty=B.calculate({...solo,level,power,impel,hierarchy,haki,achievements,berry}).berry;
    assert.equal(bounty,estimate,id);
    const eligible=value=>pets.evaluateObjectives(id,{level,power,attribute,crewLevel:0,bounty:value}).eligible;
    assert.equal(eligible(bounty),true,id);
    assert.equal(eligible(threshold),true,id);
    assert.equal(eligible(threshold-1),false,id);
  }
});
test('crew membership is live, and competitive weights are active globally',()=>{
  const row=(view,id)=>view.entries.find(r=>r.id===id);
  const solo=B.calculate({...max,crew:0}),weak=B.calculate({...max,crew:1000}),strong=B.calculate(max);
  assert(solo.berry<weak.berry&&weak.berry<strong.berry);
  assert.equal(B.calculate({...max,crew:0}).berry,solo.berry);
  assert.equal(row(strong,'crew').contribution,.035);
  assert.equal(row(strong,'gvg').normalized,null);
  assert.equal(row(strong,'duels').effectiveWeight,0);
  const launch=B.calculate({...max,gvg:0,duels:0},complete);
  assert.equal(row(launch,'gvg').effectiveWeight,.06);
  assert.equal(row(launch,'duels').normalized,0);
  assert.equal(row(B.calculate(max,complete),'duels').contribution,.04);
  assert.equal(strong.berry,530884444);
});
test('eligible achievements are counted once, with or without claiming the reward',()=>{
  assert.equal(B.countAchievements([
    {enabled:true,progress:10,target:10},
    {enabled:true,claimed:true,progress:0,target:10},
    {enabled:true,progress:9,target:10},
    {enabled:false,progress:10,target:10}
  ]),2/3);
});
