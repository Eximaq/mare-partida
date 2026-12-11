const test=require('node:test'),assert=require('node:assert/strict');
const R=require('../chronicles-rules.js'),B=require('../inventory-batch.js');
const C=require('../item-catalog.js').create({forge:require('../forge-system.js'),prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:require('../akuma-system.js'),hakiProgression:require('../haki-progression.js')});
test('each guardian offers awakening essence at the independent5percent boundary',()=>{
 const cases=[['benn-beckman',1],['bon-clay',2],['enel',2],['franky',3],['brook',3],['eustass-kid',4],['marco',5]];
 for(const [id,qty] of cases){let calls=0;const hit=R.rollRewards(id,()=>[.9,.9,.049999][calls++]);assert.deepEqual(hit,[{def:276,qty}]);assert.equal(calls,3);
  calls=0;assert.deepEqual(R.rollRewards(id,()=>[.9,.9,.05][calls++]),[]);assert.equal(calls,3);}
});
test('existing guardian material and legendary fragment rolls remain independent of the new material',()=>{
 let i=0;assert.deepEqual(R.rollRewards('benn-beckman',()=>[0,0,.9][i++]),[{def:269,qty:1},{def:229,quantity:1}]);
});
test('the essence has its own appended identity,stacks and is protected from NPC sale',()=>{
 const def=C.items.find(d=>d.id==='awakening-essence');assert.ok(def,'new material is missing');assert.equal(C.items.indexOf(def),276);
 const item={id:'essence-1',def:276,qty:2,level:1,plus:0,locked:false,rarity:'legendary',obtainedAt:1};
 assert.equal(B.isStackable(def),true);assert.equal(B.stackLimitFor(def),9999);assert.equal(B.compact([item,{...item,id:'essence-2',qty:3}],C.items).length,1);
 assert.equal(B.compact([item,{...item,id:'essence-2',qty:3}],C.items)[0].qty,5);assert.notEqual(B.reason(item,C.items), '');
 assert.equal(def.tradable,true);assert.equal(def.marketable,true);
});
