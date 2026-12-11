'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const B=require('../inventory-batch.js'),F=require('../forge-system.js');
const defs=require('../item-catalog.js').create({forge:F,prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:require('../akuma-system.js'),hakiProgression:require('../haki-progression.js')}).items;
const index=kind=>defs.findIndex(d=>d.kind===kind);
const quantityKind=kind=>kind==='akuma-fragment'||kind==='weapon-fragment';
function item(id,def,count=1,extra={}){
 const d=defs[def];
 return {id,def,level:1,plus:0,locked:false,rarity:d.rarity,obtainedAt:1,
  ...(d.pearlId?{pearlId:d.pearlId}:{}),
  ...(quantityKind(d.kind)?{materialId:d.materialId,...(d.rank?{rank:d.rank}:{}),quantity:count}:{qty:count}),...extra};
}

test('equivalent consumables merge across origins and acquisition records without mutating input',()=>{
 const def=index('xp-boost'),left=item('daily',def,2,{origin:'Missões diárias',sources:['receipt-daily'],receiptId:'receipt-daily'}),right=item('weekly',def,3,{origin:'Missões semanais',obtainedAt:9,sources:['receipt-weekly'],receiptId:'receipt-weekly'});
 const inventory=[left,right],before=structuredClone(inventory);
 const compact=B.compact(inventory,defs),manual=B.restack(inventory,defs,left.id,0,null,new Set(),250,right.id);
 assert.equal(compact.length,1);assert.equal(compact[0].qty,5);assert.equal(compact[0].origin,'Origens variadas');
 assert.deepEqual(compact[0].sources,['receipt-daily','receipt-weekly']);
 assert.ok(manual);assert.equal(manual.length,1);assert.equal(manual[0].id,right.id);assert.equal(manual[0].qty,5);
 assert.equal(B.stackKey(left,defs),B.stackKey(right,defs));
 assert.deepEqual(inventory,before);
});

test('character and account bindings remain restrictions but no longer prevent equal stacks from joining',()=>{
 for(const binding of [{binding:'character',boundToCharacter:'owner-a'},{binding:'account',boundToAccount:'account-a'}]){
  const inventory=[item('one',index('xp-boost'),2,{...binding,origin:'Pacote de Apoiador'}),item('two',index('xp-boost'),3,{...binding,origin:'Recompensa'})];
  assert.equal(B.canArrange(inventory[0],defs),true);
  const merged=B.restack(inventory,defs,'one',0,null,new Set(),250,'two');
  assert.ok(merged);assert.equal(merged[0].qty,5);
  for(const [key,value] of Object.entries(binding))assert.equal(merged[0][key],value);
 }
});

test('material fragments retain their count fields, identity, bindings and established limits',()=>{
 for(const kind of ['akuma-fragment','weapon-fragment','haki-fragment','sword-fragment']){
  const def=index(kind),inventory=[item('old',def,2,{origin:'Mapa'}),item('new',def,3,{origin:'Correio',sources:['mail:1']})];
  const packed=B.compact(inventory,defs);
  assert.equal(B.isStackable(defs[def]),true,kind);assert.equal(packed.length,1,kind);assert.equal(B.quantity(packed[0]),5,kind);
  const key=quantityKind(kind)?'quantity':'qty',other=quantityKind(kind)?'qty':'quantity';
  assert.equal(packed[0][key],5);assert.equal(packed[0][other],undefined);
  const split=B.restack(packed,defs,'old',2,'split:fragment',new Set(),250);
  assert.deepEqual(split.map(i=>i[key]),[3,2]);assert.ok(split.every(i=>i[other]===undefined));
  const consumed=B.consume(packed,'old',1);assert.equal(consumed[0][key],4);assert.equal(consumed[0][other],undefined);
 }
 for(const kind of ['akuma-fragment','weapon-fragment']){
  const def=index(kind),packed=B.compact([item('first',def,9000),item('second',def,2000),item('third',def,500)],defs);
  assert.deepEqual(packed.map(i=>i.quantity),[9999,1501]);assert.equal(packed.reduce((sum,i)=>sum+B.quantity(i),0),11500);
  assert.deepEqual(B.compact(packed,defs),packed,'reload cannot change total or identities');
 }
});

test('equivalent pearls stack across prison and forge presentation metadata',()=>{
 const def=index('pearl'),a=item('chest',def,2,{origin:'Caixa de pérolas'}),b=item('forge',def,3,{origin:'Forja',forgeVersion:5});
 delete a.rarity;delete a.pearlId;
 const packed=B.compact([a,b],defs);
 assert.equal(B.isStackable(defs[def]),true);assert.equal(packed.length,1);assert.equal(packed[0].qty,5);
 assert.equal(packed[0].quantity,undefined);assert.equal(B.stackKey(a,defs),B.stackKey(b,defs));
});

test('different characteristics never share a stack even with the same display name',()=>{
 const def=index('xp-boost'),base=item('base',def,2,{durationMs:3600000,boostPercent:100,passive:{attack:2,defense:3},extras:[{stat:'vitality',value:2}]});
 const differences=[
  {def:defs.findIndex(d=>d.id==='kairoseki-xp-boost')},{type:'another-kind'},{rarity:'rare'},{level:2},{plus:1},
  {durationMs:1800000},{boostPercent:50},{passive:{attack:2,defense:4}},{extras:[{stat:'vitality',value:3}]},
  {binding:'character',boundToCharacter:'owner-a'},{binding:'account'},{boundToAccount:'owner-b'},
  {locked:true},{sockets:['pearl_for_1']},{socketBindings:['owner-a']},{potential:20},
 ];
 for(const change of differences){
  const different={...base,id:'different',origin:'Outra origem',...change};
  assert.equal(B.compact([base,different],defs).length,2,JSON.stringify(change));
  assert.equal(B.restack([base,different],defs,'base',0,null,new Set(),250,'different'),null,JSON.stringify(change));
 }
 const owner=item('bound-a',def,1,{binding:'character',boundToCharacter:'owner-a'}),other={...owner,id:'bound-b',boundToCharacter:'owner-b'};
 assert.equal(B.compact([owner,other],defs).length,2);
 const pearl=item('strength',index('pearl'),1),otherPearl={...pearl,id:'dexterity',pearlId:'pearl_des_1'};
 assert.equal(B.compact([pearl,otherPearl],defs).length,2);
});

test('object property order and generation source do not create artificial characteristic differences',()=>{
 const def=index('drop-boost'),a=item('a',def,2,{passive:{attack:2,defense:3},generation:{version:0,family:'legacy',nativeRarity:null,source:'shop'}});
 const b=item('b',def,3,{passive:{defense:3,attack:2},generation:{nativeRarity:null,source:'reward',family:'legacy',version:0}});
 assert.equal(B.compact([a,b],defs).length,1);
 assert.equal(B.compact([a,{...b,generation:{...b.generation,baseMultiplier:2}}],defs).length,2);
});

test('locked, reserved, split, malformed and unique instances retain their inventory slots',()=>{
 const def=index('xp-boost');
 for(const traits of [{locked:true},{reserved:true},{qty:null},{qty:0},{qty:1.5},{qty:100000},{qty:NaN},{qty:Infinity},{qty:2,quantity:2}]){
  const inventory=[item('a',def,2,traits),item('b',def,3,traits)];
  assert.deepEqual(B.compact(inventory,defs),inventory);
  assert.equal(B.canArrange(inventory[0],defs),false);
 }
 const inventory=[item('reserved',def,2),item('free',def,3),item('split:keep',def,4)];
 assert.deepEqual(B.compact(inventory,defs,new Set(['reserved'])),inventory);
 assert.equal(B.restack(inventory,defs,'reserved',0,null,new Set(['reserved']),250,'free'),null);
 const gear=[{id:'gear-a',def:0,level:1,plus:0,locked:false},{id:'gear-b',def:0,level:1,plus:0,locked:false}];
 const fruit=defs.findIndex(d=>d.type==='akuma_no_mi'),fruits=[item('fruit-a',fruit),item('fruit-b',fruit)];
 assert.equal(B.isStackable(defs[0]),false);assert.equal(B.isStackable(defs[fruit]),false);
 assert.deepEqual(B.compact(gear,defs),gear);assert.deepEqual(B.compact(fruits,defs),fruits);
});

test('consumable stack overflow and split capacity never discard or duplicate quantities',()=>{
 const def=index('xp-boost'),inventory=[item('first',def,99998),item('second',def,2)];
 assert.deepEqual(B.compact(inventory,defs),inventory);assert.equal(B.restack(inventory,defs,'first',0,null,new Set(),250,'second'),null);
 assert.equal(B.restack(inventory,defs,'first',1,'split:full',new Set(),2),null);
 assert.equal(B.restack(inventory,defs,'first',1,'second',new Set(),250),null);
 const split=B.restack(inventory,defs,'first',7,'split:new',new Set(),250);
 assert.equal(split.reduce((n,i)=>n+B.quantity(i),0),100000);
 const packed=B.compact(split,defs);assert.equal(packed.reduce((n,i)=>n+B.quantity(i),0),100000);assert.deepEqual(packed.find(i=>i.id==='split:new'),split.find(i=>i.id==='split:new'));
 assert.equal(B.consume([item('invalid',def,Infinity)],'invalid',1),null);
});

test('forge normalization does not invent gear bonuses for equivalent XP and drop boosts',()=>{
 for(const kind of ['xp-boost','drop-boost']){
  const def=index(kind),a=item('reward-a',def,2,{origin:'Missão'}),b=item('reward-b',def,3,{origin:'Loja'});
  const normalized=[F.normalizeItem(a,defs),F.normalizeItem(b,defs)];
  assert.deepEqual(normalized,[a,b]);assert.equal(B.compact(normalized,defs)[0].qty,5);
  const existing={...a,extras:[{stat:'vitality',value:2}],sockets:[null]};
  assert.deepEqual(F.normalizeItem(existing,defs),existing,'saved explicit characteristics are preserved');
 }
});

test('warehouse transfer preserves external trade reservations while merging free stacks',()=>{
 const W=require('../warehouse-system.js'),def=index('xp-boost'),incoming=item('incoming',def,2,{origin:'Missão'}),reserved=item('reserved',def,3,{origin:'Loja'});
 const s={inventory:[incoming],warehouse:[reserved],equipment:{},reservedItemIds:['reserved']},before=structuredClone(s);
 const moved=W.transfer(s,'deposit','incoming',{defs});
 assert.equal(moved.ok,true);assert.equal(moved.state.warehouse.length,2);assert.deepEqual(moved.state.warehouse.find(i=>i.id==='reserved'),reserved);assert.deepEqual(s,before);
 assert.equal(W.transfer({...s,reservedItemIds:['incoming']},'deposit','incoming',{defs}).error,'trade_item_reserved');
 const merged=W.transfer({...s,reservedItemIds:[]},'deposit','incoming',{defs});assert.equal(merged.ok,true);assert.equal(merged.state.warehouse.length,1);assert.equal(merged.state.warehouse[0].qty,5);
});
