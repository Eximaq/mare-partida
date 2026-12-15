'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const warehouse=require('../warehouse-system.js'),{validIntent}=require('../apps/account-client/game-session.js');
const item=(id,extra={})=>({id,def:0,level:1,plus:7,locked:true,obtainedAt:1,...extra});
const seed=()=>({inventory:[],warehouse:[item('first'),item('second',{qty:12}),item('leave')],equipment:{},gold:19,hp:33});
test('batch withdrawal is one atomic move with exact item metadata and no replay after reload',()=>{
 const state=seed(),before=structuredClone(state);let saved,commits=0;
 const result=warehouse.transfer(state,'withdraw',['first','second'],{commit:next=>{saved=JSON.stringify(next);commits++;}});
 assert.equal(result.ok,true);assert.equal(commits,1);assert.deepEqual(result.state.inventory,before.warehouse.slice(0,2));
 assert.deepEqual(result.state.warehouse,[before.warehouse[2]]);assert.deepEqual(state,before);assert.equal(result.state.gold,19);assert.equal(result.state.hp,33);
 assert.equal(warehouse.transfer(JSON.parse(saved),'withdraw',['first','second']).ok,false);
});
test('batch withdrawal keeps both containers untouched if any item, space or save is invalid',()=>{
 for(const [change,ids,error] of [
  [state=>state.inventory=Array.from({length:249},(_,i)=>item('bag-'+i)),['first','second'],'inventory_full'],
  [()=>{},['first','missing'],'item_not_found'],[()=>{},['first','first'],'warehouse_duplicate_item'],
  [state=>state.warehouse[1].reserved=true,['first','second'],'trade_item_reserved'],
 ]){
  const state=seed();change(state);const before=structuredClone(state);let commits=0;
  assert.equal(warehouse.transfer(state,'withdraw',ids,{commit:()=>commits++}).error,error);assert.deepEqual(state,before);assert.equal(commits,0);
 }
 const state=seed(),before=structuredClone(state);
 assert.equal(warehouse.transfer(state,'withdraw',['first','second'],{commit:()=>false}).error,'warehouse_save_failed');assert.deepEqual(state,before);
});
test('client withdrawal accepts at most 300 unique owned identities and rejects quantities or injected state',()=>{
 const ids=Array.from({length:300},(_,i)=>'stored-'+i);
 for(const payload of [{itemId:'first'},{itemIds:['first','second']},{itemIds:ids}])assert.equal(validIntent('items.withdraw',payload),true);
 for(const payload of [{itemIds:[]},{itemIds:['first','first']},{itemIds:[...ids,'overflow']},{itemIds:['first'],quantity:1},{itemIds:['first'],itemId:'first'}])assert.equal(validIntent('items.withdraw',payload),false);
});

test('warehouse honors reservation lists for source movement and destination fruit packing',()=>{
 const defs=[{type:'akuma_no_mi',fruitId:'akuma_kuku_kuku',rank:'E',rarity:'common'},{name:'gear'}];
 const fruit=(id,qty)=>item(id,{def:0,qty,type:'akuma_no_mi',fruitId:'akuma_kuku_kuku',rank:'E',locked:false});
 const state={inventory:[fruit('bag',2),...Array.from({length:249},(_,i)=>item('gear-'+i,{def:1}))],warehouse:[fruit('stored',3)],equipment:{},reservedItemIds:['bag']},before=structuredClone(state);
 assert.equal(warehouse.transfer(state,'withdraw','stored',{defs}).error,'inventory_full','a reserved destination pile cannot absorb an incoming fruit');
 assert.deepEqual(state,before);
 assert.equal(warehouse.transfer({...state,reservedItemIds:['stored']},'withdraw','stored',{defs}).error,'trade_item_reserved');
});
