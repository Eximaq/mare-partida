'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const batch=require('../inventory-batch.js'),dungeons=require('../boss-dungeon-system.js');
const defs=[...dungeons.fragments,{kind:'gear'}],owner='00000000-0000-4000-8000-000000000001';
const fragment=(id,rank,quantity,extra={})=>({id,def:defs.findIndex(def=>def.rank===rank),materialId:'akuma_fragment_'+rank.toLowerCase(),rank,quantity,rarity:dungeons.rarities[rank],level:1,plus:0,locked:false,origin:'Caçada',obtainedAt:1,...extra});

test('every Akuma rank combines different acquisition sources without changing rank or quantity format',()=>{
 for(const rank of ['E','D','C','B','A','S']){
  const input=[fragment('drop',rank,3),fragment('mail',rank,4,{origin:'Correio',sources:['dungeon:one']})],before=structuredClone(input);
  const packed=batch.compact(input,defs);
  assert.equal(packed.length,1,rank);assert.equal(packed[0].quantity,7);assert.equal(packed[0].qty,undefined);
  assert.equal(packed[0].rank,rank);assert.equal(packed[0].origin,'Origens variadas');assert.deepEqual(packed[0].sources,['dungeon:one']);
  assert.deepEqual(input,before);assert.deepEqual(batch.compact(JSON.parse(JSON.stringify(packed)),defs),packed);
 }
});

test('manual fragment split survives reload and merges sources while preserving a character binding',()=>{
 const source=fragment('bound','C',20,{binding:'character',boundToCharacter:owner,sources:['dungeon:wapol']}),before=structuredClone(source);
 const split=batch.restack([source],defs,source.id,7,'split:seven',new Set(),250);
 assert.deepEqual(split?.map(item=>item.quantity),[13,7]);assert(split.every(item=>item.qty===undefined&&item.boundToCharacter===owner));
 assert.deepEqual(batch.compact(split,defs),split,'a deliberate split is not silently undone');
 split[1].origin='Correio';split[1].sources=['dungeon:crocodile'];
 const joined=batch.restack(JSON.parse(JSON.stringify(split)),defs,'split:seven',0,null,new Set(),250);
 assert.equal(joined?.length,1);assert.equal(joined[0].quantity,20);assert.equal(joined[0].boundToCharacter,owner);
 assert.deepEqual(joined[0].sources,['dungeon:wapol','dungeon:crocodile']);assert.deepEqual(source,before);
});

test('fragment packing keeps ranks, bindings, locked items and active trade reservations separate',()=>{
 const input=[fragment('c','C',3),fragment('b','B',4),fragment('bound','C',5,{binding:'character',boundToCharacter:owner}),
  fragment('locked','C',6,{locked:true}),fragment('locked-again','C',7,{locked:true}),fragment('reserved','C',8),fragment('free','C',2,{origin:'Tripulação'})];
 const packed=batch.compact(input,defs,new Set(['reserved']));
 assert.equal(packed.length,6);assert.equal(packed.find(item=>item.id==='c').quantity,5);
 for(const id of ['b','bound','locked','locked-again','reserved'])assert.deepEqual(packed.find(item=>item.id===id),input.find(item=>item.id===id));
 for(const target of ['b','bound','locked','reserved'])assert.equal(batch.restack(input,defs,'c',0,null,new Set(['reserved']),250,target),null);
});

test('fragment stacks retain the existing 9999 limit and never lose overflow',()=>{
 const input=[fragment('almost','A',9998),fragment('more','A',2)];
 const packed=batch.compact(input,defs);
 assert.deepEqual(packed.map(item=>item.quantity),[9999,1]);
 assert.equal(batch.restack(packed,defs,'more',0,null,new Set(),250),null);
 assert.deepEqual(batch.compact(packed,defs),packed);
});

test('map and crew fragment grants reuse compatible sources even when all inventory slots are occupied',()=>{
 const existing=fragment('existing','C',8,{origin:'Loja da Tripulação'});
 const inventory=[existing,...Array.from({length:249},(_,i)=>({id:'gear'+i,def:6}))];
 const grant=dungeons.addTradeableFragment(inventory,defs,'C','Caçada · Vila Dawn',()=>{throw Error('No new stack needed');},2);
 assert.equal(grant?.id,'existing');assert.equal(inventory.length,250);assert.equal(grant.quantity,9);assert.equal(grant.origin,'Origens variadas');
 const protectedInventory=[fragment('reserved','C',1),fragment('available','C',1,{origin:'Correio'})];
 const safeGrant=dungeons.addTradeableFragment(protectedInventory,defs,'C','Loja da Tripulação',()=>{throw Error('No new stack needed');},2,new Set(['reserved']));
 assert.equal(safeGrant.id,'available');assert.equal(protectedInventory[0].quantity,1);
});

test('crafting consumes packed fragments once, honors save failure and retains inherited binding',()=>{
 const fruit={id:'test_c',rank:'C'},catalog=[...defs,{fruitId:fruit.id}];
 const inventory=batch.compact([fragment('bound','C',10,{binding:'character',boundToCharacter:owner}),fragment('bound-mail','C',10,{binding:'character',boundToCharacter:owner,origin:'Correio'})],catalog);
 const state={characterId:owner,gold:40000,bossDungeons:{seq:0,records:{}},inventory},before=structuredClone(state);
 const failed=dungeons.craft(state,{expectedSeq:0,rank:'C',defs:catalog,catalog:[fruit],random:()=>0,commit:()=>false});
 assert.equal(failed.ok,false);assert.deepEqual(state,before);
 const formed=dungeons.craft(state,{expectedSeq:0,rank:'C',defs:catalog,catalog:[fruit],random:()=>0,commit:()=>true});
 assert.equal(formed.ok,true);assert.equal(formed.state.inventory.length,1);assert.equal(formed.item.boundToCharacter,owner);
 assert.equal(dungeons.craft(formed.state,{expectedSeq:0,rank:'C',defs:catalog,catalog:[fruit],commit:()=>true}).ok,false);
});

test('offline warehouse transfer merges fragment sources before capacity checks and preserves save atomicity',()=>{
 const warehouse=require('../warehouse-system.js');
 const state={characterId:owner,equipment:{},inventory:[fragment('bag','D',4)],warehouse:[fragment('stored','D',6,{origin:'Correio'}),...Array.from({length:299},(_,i)=>({id:'gear'+i,def:6}))]},before=structuredClone(state);
 const failed=warehouse.transfer(state,'deposit','bag',{defs,commit:()=>false});
 assert.equal(failed.error,'warehouse_save_failed');assert.deepEqual(state,before);
 const moved=warehouse.transfer(state,'deposit','bag',{defs,commit:()=>true});
 assert.equal(moved.ok,true);assert.equal(moved.state.inventory.length,0);assert.equal(moved.state.warehouse.length,300);
 assert.equal(moved.state.warehouse.find(item=>item.materialId==='akuma_fragment_d').quantity,10);
 assert.equal(warehouse.transfer(moved.state,'deposit','bag',{defs}).ok,false);
});
