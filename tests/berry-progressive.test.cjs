'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const C=require('../berry-costs.js'),E=require('../berry-economy.js');
test('every point is priced by total allocated, across manual and automatic batches',()=>{
 for(const [n,price] of [[1,35],[10,50],[25,90],[50,200],[100,600],[250,2000],[500,6000],[1000,20000]])assert.equal(C.attributeRange(n-1,1),price);
 assert.equal(C.attributeRange(999,3),20000+20028+20056);
 let sum=0,last=0;
 for(let n=1;n<=1000;n++){
  const price=C.attributeRange(n-1,1);
  assert(price>=last&&(!last||price<=1.08*last));last=price;
  assert.deepEqual(C.affordableAttributes(0,1000,sum+price-1),{count:n-1,cost:sum});
  sum+=price;
  assert.equal(C.attributeRange(0,n),sum);
  assert.deepEqual(C.affordableAttributes(0,1000,sum),{count:n,cost:sum});
 }
});
test('tier and rank grow independently and a small reset is affordable',()=>{
 assert.equal(C.talentRank(1,1),500);
 for(let t=1;t<=5;t++)for(let r=1;r<=10;r++){
  if(t>1)assert(C.talentRank(t,r)>C.talentRank(t-1,r));
  if(r>1)assert(C.talentRank(t,r)>C.talentRank(t,r-1));
 }
 for(const kind of ['attributes','talents'])assert(C.reset(kind,1)<C.reset(kind,50));
});
test('the encounter bounds theft and bonuses before scaling, without turning farm into a flat payout',()=>{
 for(const [level,cap] of [[5,150],[40,250],[95,275],[180,300]]){
  assert.equal(E.killCap(level),cap);
  assert.equal(E.issue(100000,.5,0,{kill:true,level,used:10}).amount,Math.floor((cap-10)/2));
  assert.equal(E.issue(100000,1,0,{kill:true,level,used:cap}).amount,0);
 }
 assert.equal(E.monsterBase(35,5),35);
 assert.equal(E.monsterBase(35,5,15),35);
 assert(E.monsterBase(35,5,180)<E.monsterBase(35,5,15));
 assert(E.monsterBase(700,63,180)<E.monsterBase(700,63,63)/4);
 assert(E.monsterBase(212374,176)<E.monsterBase(330359,176));
 assert(E.monsterBase(330359,176)<300);
});
