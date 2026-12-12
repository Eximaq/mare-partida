'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
function costs(){let value;assert.doesNotThrow(()=>{value=require('../berry-costs.js');},'the shared quote implementation must be available');return value;}

test('talent quotes charge depth and purchased rank, with exact rounding per purchase',()=>{
 const c=costs();
 for(const [tier,rank,want] of [[1,1,10000],[1,5,17500],[1,10,35200],[3,5,70000],[5,1,160000],[5,10,562900]])assert.equal(c.talentRank(tier,rank),want);
 let fifty=0,hundred=0;
 for(let tier=1;tier<=5;tier++)for(let rank=1;rank<=10;rank++){hundred+=2*c.talentRank(tier,rank);if(rank<=5)fifty+=2*c.talentRank(tier,rank);}
 assert.equal(fifty+c.talentSpecial('intermediate')+c.talentSpecial('ultimate'),4531600);
 assert.equal(hundred+c.talentSpecial('intermediate')+c.talentSpecial('ultimate'),12942800);
});
test('attribute batch prices cross the 50-point boundary without restarting for a new stat',()=>{
 const c=costs();assert.equal(c.attributeRange(49,3),3300);assert.equal(c.attributeRange(0,345),543400);assert.equal(c.attributeRange(0,895),3742650);
 assert.deepEqual(c.affordableAttributes(49,3,3299),{count:2,cost:2150});assert.deepEqual(c.affordableAttributes(49,3,3300),{count:3,cost:3300});
 assert.deepEqual(c.affordableAttributes(0,5,0),{count:0,cost:0});assert.equal(c.attributeRange(100,0),0);
});
test('service quotes keep transfer based on its original cost and charge the approved floors',()=>{
 const c=costs();
 for(const [kind,base,want] of [['refine',1880,5000],['refine',188000,376000],['refine',752000,1504000],['repair',10,20],['reforge',500,10000],['equipmentFusion',100,25000],['pearlRemoval',20,5000],['transfer',492800,985600],['crewUpgrade',1000,50000]])assert.equal(c.serviceCost(kind,base),want);
 assert.deepEqual([1,2,3,4].map(x=>c.pearlFusionCost(x)),[5000,15000,50000,150000]);
 assert.equal(c.reset('talents'),100000);assert.equal(c.reset('attributes'),50000);
});
test('material progression charges the same catalogue as the approved economic study',()=>{
 const c=costs();let total=0;
 for(const branch of ['armament','observation','conqueror']){
  let subtotal=0;for(let order=0;order<(branch==='conqueror'?3:5);order++)for(let rank=1;rank<=3;rank++)subtotal+=c.hakiCost(branch,order,rank);
  subtotal+=c.hakiCost(branch,0,1,true);assert.equal(subtotal,branch==='conqueror'?1230400:1602300);total+=subtotal;
 }
 assert.equal(total,4435000);
 assert.deepEqual(['E','D','C','B','A','S'].map(x=>c.fruitFormationCost(x)),[5000,15000,40000,100000,250000,600000]);
 assert.equal([2,3,4,5,6,7].reduce((sum,x)=>sum+c.hierarchyCost(x),0),1575000);
 assert.equal([2,3,4,5,6,7,8,9,10].reduce((sum,x)=>sum+c.professionPromotionCost(x),0),374800);
 assert.equal([1,2,3,4,5].reduce((sum,x)=>sum+c.awakeningCost(x),0),6443750);
});
test('invalid or overflowing quotes cannot become negative prices or free purchases',()=>{
 const c=costs();
 for(const run of [()=>c.talentRank(0,1),()=>c.talentRank(1,11),()=>c.attributeRange(-1,5),()=>c.attributeRange(0,1.5),()=>c.attributeRange(999999,1),()=>c.affordableAttributes(0,5,-1),()=>c.serviceCost('unknown',1),()=>c.serviceCost('refine',-10),()=>c.hierarchyCost(8),()=>c.fruitFormationCost('X')])assert.throws(run,RangeError);
});
