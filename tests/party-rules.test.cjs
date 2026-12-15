const {test}=require('node:test'),assert=require('node:assert/strict');
const P=require('../party-rules.cjs');
test('density follows the owner scale and caps the map population',()=>{for(const [n,want] of [[0,20],[1,24],[2,28],[3,32],[4,36]])assert.equal(P.population(20,n),want);assert.equal(P.population(60,4),80);assert.throws(()=>P.population(20,5));});
test('XP shares conserve the base amount for two, three and four members',()=>{assert.deepEqual(P.shares(1000,['a','b']),{a:500,b:500});assert.deepEqual(P.shares(1000,['a','b','c']),{a:334,b:333,c:333});assert.deepEqual(P.shares(1000,['a','b','c','d']),{a:250,b:250,c:250,d:250});assert.deepEqual(P.shares(2,['a','b','c'],1),{a:0,b:1,c:1});assert.throws(()=>P.shares(100,['a','a']));});
test('XP eligibility excludes disconnected, dead, distant or other-instance members',()=>{const now=10000,base={id:'a',instanceId:'room',connected:true,lastSeen:9500,hp:10,x:0,y:0};assert.deepEqual(P.eligible([base,{...base,id:'b',connected:false},{...base,id:'c',instanceId:'else'},{...base,id:'d',lastSeen:0},{...base,id:'e',hp:0},{...base,id:'f',x:2000}],{instanceId:'room',x:0,y:0},now).map(x=>x.id),['a']);});
test('preparation requires current roster and unanimous consent',()=>{const prep={nonce:'n',members:['a','b'],ready:{a:true,b:true},kind:'hunt',destination:'dawn'};assert(P.canStart(prep,['a','b'],'n'));assert(!P.canStart(prep,['a','c'],'n'));assert(!P.canStart(prep,['a','b'],'stale'));assert(!P.canStart({...prep,ready:{a:true}},['a','b'],'n'));assert(!P.canStart({...prep,members:['a'],ready:{a:true}},['a'],'n'));});
test('hunting loot selects one eligible owner independently of shared Berry',()=>{
 const ids=['a','b','c'];
 assert.deepEqual(P.shares(10,ids,1),{a:3,b:4,c:3});
 assert.equal(P.lootOwner(ids,'a','random',()=>0),'a');
 assert.equal(P.lootOwner(ids,'a','random',()=>.999),'c');
 assert.equal(P.lootOwner(ids,'a','b'),'b');
 assert.equal(P.lootOwner(ids,'a','absent'),'a');
 assert.equal(P.lootOwner([],'a','random'),'a');
});
