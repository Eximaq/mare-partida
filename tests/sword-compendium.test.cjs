'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const S=require('../sword-compendium.js');
const take=(number)=>({ 'bamboo':number });
test('40 supplied blades and the catalogue yield exactly 56.25% to every attribute',()=>{
 assert.equal(S.catalog.length,40);
 assert.deepEqual(Object.fromEntries(Object.entries(S.ranks).map(([rank,data])=>[rank,data.bonus])),{E:500,D:750,C:1000,B:1500,A:2000,S:3000});
 assert.deepEqual(Object.fromEntries(Object.entries(S.byRank).map(([k,v])=>[k,v.length])),{E:5,D:7,C:8,B:7,A:9,S:4});
 assert.equal(S.bonusUnits(Object.fromEntries(S.catalog.map(s=>[s.id,{active:true,fragments:0}]))),56250);
});
test('fragments route per sword, only activation yields bonus, and surplus stays recoverable',()=>{
 const grant=S.receive({bamboo:{fragments:18,active:false}},take(5));
 assert.equal(grant.collection.bamboo.fragments,23);
 assert.deepEqual(grant.excess,{});
 assert.equal(S.bonusUnits(grant.collection),0);
 assert.equal(S.activate(grant.collection,'nakiri'),null);
 const active=S.activate(grant.collection,'bamboo');
 assert.deepEqual(active.excess,take(3));
 assert.equal(S.bonusUnits(active.collection),500);
 assert.equal(S.activate(active.collection,'bamboo'),null);
 const next=S.receive(active.collection,{bamboo:4,nakiri:5});
 assert.deepEqual(next.excess,take(4));
 assert.deepEqual(next.collection.nakiri,{active:false,fragments:5});
 assert.equal(S.bonusUnits(JSON.parse(JSON.stringify(next.collection))),500);
});
test('the server can use one weekly rotation with independent rank rolls and exclusive closing time',()=>{
 assert.deepEqual(S.day(new Date('2026-11-23T22:59:59Z')),{key:'2026-11-23',boss:'daily-mihawk',status:'waiting'});
 assert.equal(S.day(new Date('2026-11-23T23:00:00Z')).status,'open');
 assert.equal(S.day(new Date('2026-11-24T00:00:00Z')).status,'closed');
 assert.equal(S.day(new Date('2026-11-27T23:30:00Z')).boss,'daily-rayleigh');
 const reward=S.roll(()=>0);
 assert.equal(Object.values(reward).reduce((sum,n)=>sum+n,0),12);
 const rolls=[.49,...Array(11).fill(.9999)];
 assert.deepEqual(S.roll(()=>rolls.shift()??.9999),{[S.byRank.E.at(-1).id]:10},'rank E can succeed independently while all other ranks miss');
 assert.deepEqual(S.roll(()=>.9999),{},'no rank has a guaranteed drop');
});

test('upper ranks use their new activation thresholds and past activations stay active',()=>{
 const requirements={C:15,B:10,A:10,S:10};
 for(const [rank,required] of Object.entries(requirements)){
  const {id,bonus}=S.byRank[rank][0];
  assert.equal(S.ranks[rank].required,required);
  assert.equal(S.activate({[id]:{active:false,fragments:required-1}},id),null);
  const active=S.activate({[id]:{active:false,fragments:required}},id).collection;
  assert.equal(S.bonusUnits(active),bonus);
  assert.deepEqual(S.receive(active,{[id]:1}).excess,{[id]:1});
 }
});
