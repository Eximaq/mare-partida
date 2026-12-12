'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
function economy(){let value;assert.doesNotThrow(()=>{value=require('../berry-economy.js');},'the shared emission policy must be available');return value;}

test('the global factor falls with supply and scales with the reference population',()=>{
 const e=economy();assert.equal(e.factor(0),1);assert.equal(e.factor(500000000),.5);assert.equal(e.factor(1000000000),.25);assert.equal(e.factor(250000000,1000),.5);
 let previous=1;for(let stock=1000000;stock<=5000000000;stock+=1000000){const f=e.factor(stock);assert(f<previous&&f>.1);previous=f;}
});
test('per-kill issuance applies the universal 300 cap before the global factor',()=>{
 const e=economy();assert.equal(e.issue(1200,.5,0,{kill:true}).amount,150);assert.equal(e.issue(1200,1,0,{kill:true}).amount,300);
 assert.equal(e.issue(60,.5,0,{kill:true}).amount,30);assert.equal(e.issue(1200,.5).amount,600);
});
test('small rewards retain fractional income across saves without a minimum-one exploit',()=>{
 const e=economy();let remainder=0,paid=0;
 for(let i=0;i<10;i++){const r=e.issue(1,.1,remainder,{kill:true});paid+=r.amount;remainder=JSON.parse(JSON.stringify(r.remainder));}
 assert.equal(paid,1);assert(Math.abs(remainder)<1e-9);
 const split=e.issue(3,.25,.5);assert.equal(split.amount,1);assert.equal(split.remainder,.25);
});
test('invalid monetary inputs are rejected instead of minting or destroying unintended currency',()=>{
 const e=economy();for(const run of [()=>e.factor(-1),()=>e.factor(10,0),()=>e.issue(-1,.5),()=>e.issue(Infinity,.5),()=>e.issue(10,1.1),()=>e.issue(10,.5,1),()=>e.issue(10,.5,-.1)])assert.throws(run,RangeError);
});
