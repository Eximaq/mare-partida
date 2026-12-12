'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const P=require('../prison-system.js'),F=require('../forge-system.js'),B=require('../inventory-batch.js');
const defs=require('../item-catalog.js').create({forge:F,prison:P,haki:require('../haki-system.js'),akuma:require('../akuma-system.js'),hakiProgression:require('../haki-progression.js')}).items;
const boxDef=defs.findIndex(d=>d.kind==='pearl-box'&&d.boxLevel===1),pearls=defs.map((d,index)=>({...d,index})).filter(d=>d.kind==='pearl'&&d.pearlId.endsWith('_1'));
function fixture({slots=250,boxQty=4,withPearls=true}={}){
 const inventory=[{id:'box',def:boxDef,level:1,plus:0,qty:boxQty,locked:false,binding:'character',boundToCharacter:'captain',origin:'Impel Down'}];
 if(withPearls)for(const p of pearls)inventory.push({id:p.pearlId,def:p.index,pearlId:p.pearlId,level:1,plus:0,qty:2,locked:false,binding:'character',boundToCharacter:'captain',origin:'Forja'});
 while(inventory.length<slots)inventory.push({id:'equipment-'+inventory.length,def:0,level:1,plus:0,locked:false});
 return {characterId:'captain',inventory,equipment:{},reservedItemIds:[]};
}
test('a full bag opens pearl boxes when every possible result fits existing compatible stacks',()=>{
 const g=fixture(),before=structuredClone(g);let rolls=0;
 const result=P.openBox(g,'box',defs,()=>{rolls++;return .1;},1234,3);
 assert.equal(result.ok,true);assert.equal(rolls,3);assert.equal(result.state.inventory.length,250);
 assert.equal(result.state.inventory.find(i=>i.id==='box').qty,1);
 assert.equal(result.state.inventory.filter(i=>defs[i.def]?.kind==='pearl').reduce((sum,i)=>sum+B.quantity(i),0),13);
 assert.equal(result.items.length,3,'The receipt still reports the three new units');assert.deepEqual(g,before);
});
test('capacity is decided before RNG, including reservations and possible distinct pearl types',()=>{
 for(const g of [fixture({slots:249,withPearls:false}),{...fixture(),reservedItemIds:pearls.map(p=>p.pearlId)}]){
  let rolls=0;const before=structuredClone(g),result=P.openBox(g,'box',defs,()=>{rolls++;return 0;},1234,2);
  assert.equal(result.ok,false);assert.equal(result.error,'inventory_full');assert.equal(rolls,0,'A failed capacity check must not select a favorable RNG outcome');assert.deepEqual(g,before);
 }
});
test('one free slot accommodates any single result while a consumed box releases its own slot',()=>{
 for(const [slots,boxQty,quantity] of [[249,4,1],[250,1,1]]){
  for(const random of [0,.3,.5,.7,.99]){
   const g=fixture({slots,boxQty,withPearls:false}),result=P.openBox(g,'box',defs,()=>random,1234,quantity);
   assert.equal(result.ok,true);assert.equal(result.state.inventory.length,250);
   assert.equal(result.state.inventory.filter(i=>defs[i.def]?.kind==='pearl').reduce((sum,i)=>sum+B.quantity(i),0),1);
  }
 }
});
test('reserved compatible stacks keep their IDs and quantities when another slot is available',()=>{
 const g=fixture({slots:249});g.reservedItemIds=pearls.map(p=>p.pearlId);
 const result=P.openBox(g,'box',defs,()=>0,1234,1);assert.equal(result.ok,true);
 for(const id of g.reservedItemIds)assert.deepEqual(result.state.inventory.find(i=>i.id===id),g.inventory.find(i=>i.id===id));
 assert.equal(result.state.inventory.length,250);
});
