'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const F=require('../forge-system.js'),B=require('../inventory-batch.js');
const defs=require('../item-catalog.js').create({forge:F,prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:require('../akuma-system.js'),hakiProgression:require('../haki-progression.js')}).items;
const owner='owner-a';
function pearl(id,qty,level=1,extra={}){const pearlId='pearl_for_'+level,def=defs.findIndex(d=>d.pearlId===pearlId);return {id,def,pearlId,level:1,plus:0,locked:false,obtainedAt:1,...(qty===undefined?{}:{qty}),...extra};}
function state(inventory,extra={}){return {characterId:owner,accountId:'account-a',gold:100000,materials:100,forgeVersion:5,forgeSeq:0,forgeHistory:[],inventory,equipment:{},...extra};}
function gear(id='gear'){return F.normalizeItem({id,def:1,level:1,plus:0,locked:false,rarity:'uncommon',obtainedAt:1},defs);}

test('imbue consumes one pearl from a stack and keeps the rest and its binding',()=>{
 const stone=pearl('pearls',3,1,{binding:'character',boundToCharacter:owner}),weapon=gear(),s=state([stone],{equipment:{weapon}}),before=structuredClone(s);
 const result=F.execute(s,{type:'imbue',expectedSeq:0,itemId:'gear',pearlItemId:'pearls',socket:0},defs,()=>0,100);
 assert.equal(result.ok,true);assert.equal(result.state.inventory.length,1);assert.equal(result.state.inventory[0].qty,2);
 assert.equal(result.state.inventory[0].binding,'character');assert.equal(result.state.inventory[0].boundToCharacter,owner);
 assert.equal(result.state.equipment.weapon.sockets[0],'pearl_for_1');assert.equal(result.state.equipment.weapon.socketBindings[0],owner);
 assert.equal(result.state.forgeSeq,1);assert.deepEqual(s,before);
});

test('fusion selects five units from one stack and preserves surplus on success and failure',()=>{
 for(const random of [0,.999999]){
  const s=state([pearl('stack',7)]),before=structuredClone(s),ids=Array(5).fill('stack'),plan=F.pearlFusion(s,ids,defs);
  assert.equal(plan.error,undefined);assert.equal(plan.items.length,5);
  const result=F.execute(s,{type:'fuse',expectedSeq:0,itemIds:ids},defs,()=>random,100);
  assert.equal(result.ok,true);assert.equal(result.state.inventory.find(i=>i.id==='stack').qty,2);
  assert.equal(result.state.inventory.filter(i=>i.pearlId==='pearl_for_2').reduce((n,i)=>n+B.quantity(i),0),random===0?1:0);
  assert.equal(result.state.gold,s.gold-plan.gold);assert.equal(result.state.forgeSeq,1);assert.deepEqual(s,before);
  assert.equal(F.execute(result.state,{type:'fuse',expectedSeq:0,itemIds:ids},defs,()=>0).ok,false,'replaying a revision cannot consume twice');
 }
});

test('fusion groups selected quantities by ID across multiple equivalent stacks',()=>{
 const s=state([pearl('first',3,1,{origin:'Masmorra'}),pearl('second',4,1,{origin:'Correio'})]);
 const result=F.execute(s,{type:'fuse',expectedSeq:0,itemIds:['first','first','second','second','second']},defs,()=>0,100);
 assert.equal(result.ok,true);assert.equal(result.state.inventory.filter(i=>i.pearlId==='pearl_for_1').reduce((n,i)=>n+B.quantity(i),0),2);
 assert.equal(result.state.inventory.filter(i=>i.pearlId==='pearl_for_2').reduce((n,i)=>n+B.quantity(i),0),1);
 assert.equal(s.inventory[0].qty,3);assert.equal(s.inventory[1].qty,4);
});

test('five historical single-instance pearls still fuse with their original prices and chances',()=>{
 const s=state(Array.from({length:5},(_,i)=>pearl('unit-'+i,undefined))),ids=s.inventory.map(i=>i.id),plan=F.pearlFusion(s,ids,defs);
 const result=F.execute(s,{type:'fuse',expectedSeq:0,itemIds:ids},defs,()=>0,100);
 assert.equal(result.ok,true);assert.equal(result.state.inventory.length,1);assert.equal(result.state.inventory[0].pearlId,'pearl_for_2');
 assert.equal(result.state.gold,s.gold-plan.gold);assert.equal(plan.chance,F.fusion[0].chance);
});

test('fusion rejects overdraw, malformed counts, incompatible pearls and unavailable units atomically',()=>{
 const cases=[
  [pearl('stack',4),{}],[pearl('stack',0),{}],[pearl('stack',5.5),{}],[pearl('stack',Infinity),{}],
  [pearl('stack',5,1,{quantity:5}),{}],[pearl('stack',5,1,{locked:true}),{}],[pearl('stack',5,1,{reserved:true}),{}],
  [pearl('stack',5,1,{binding:'character',boundToCharacter:'another-owner'}),{}],
  [pearl('stack',5),{reservedItemIds:['stack']}],[pearl('stack',5,5),{}],
 ];
 for(const [stone,extra] of cases){
  const s=state([stone],extra),before=structuredClone(s),ids=Array(5).fill('stack');
  assert.ok(F.pearlFusion(s,ids,defs).error,JSON.stringify(stone));
  assert.equal(F.execute(s,{type:'fuse',expectedSeq:0,itemIds:ids},defs,()=>0,100).ok,false);
  assert.deepEqual(s,before);
 }
 const mixed=state([pearl('one',4),pearl('two',1,2)]);
 assert.ok(F.pearlFusion(mixed,['one','one','one','one','two'],defs).error);
});

test('imbue checks reservations and count before removing any inventory or socket value',()=>{
 for(const extra of [{qty:0},{qty:1.5},{qty:Infinity},{qty:2,quantity:2},{locked:true},{reserved:true}]){
  const s=state([pearl('stone',2,1,extra)],{equipment:{weapon:gear()}}),before=structuredClone(s);
  assert.equal(F.execute(s,{type:'imbue',expectedSeq:0,itemId:'gear',pearlItemId:'stone',socket:0},defs,()=>0,100).ok,false);
  assert.deepEqual(s,before);
 }
 const s=state([pearl('stone',2)],{equipment:{weapon:gear()},reservedItemIds:['stone']});
 assert.equal(F.availableItem(s,s.inventory[0]),false);
 assert.equal(F.execute(s,{type:'imbue',expectedSeq:0,itemId:'gear',pearlItemId:'stone',socket:0},defs,()=>0,100).ok,false);
 assert.equal(F.availableItem({...s,reservedItemIds:[]},s.inventory[0]),true);
 const targetReserved={...s,reservedItemIds:['gear']};
 assert.equal(F.execute(targetReserved,{type:'imbue',expectedSeq:0,itemId:'gear',pearlItemId:'stone',socket:0},defs,()=>0,100).ok,false);
});

test('removing a pearl can reuse an existing stack in a full bag without consuming a slot',()=>{
 const weapon=gear();weapon.sockets[0]='pearl_for_1';weapon.socketBindings=[owner];
 const inventory=[pearl('stored',2,1,{binding:'character',boundToCharacter:owner}),...Array.from({length:249},(_,i)=>gear('filler-'+i))];
 const s=state(inventory,{equipment:{weapon}}),before=structuredClone(s);
 const result=F.execute(s,{type:'remove',expectedSeq:0,itemId:'gear',socket:0},defs,()=>0,100);
 assert.equal(result.ok,true);assert.equal(result.state.inventory.length,250);assert.equal(result.state.inventory.find(i=>i.id==='stored').qty,3);
 assert.equal(result.state.equipment.weapon.sockets[0],null);assert.deepEqual(s,before);
});

test('fusion output uses a compatible existing stack and respects real remaining capacity',()=>{
 const fillers=Array.from({length:248},(_,i)=>gear('filler-'+i));
 const s=state([pearl('input',8),pearl('output',2,2),...fillers]);
 const result=F.execute(s,{type:'fuse',expectedSeq:0,itemIds:Array(5).fill('input')},defs,()=>0,100);
 assert.equal(result.ok,true);assert.equal(result.state.inventory.length,250);assert.equal(result.state.inventory.find(i=>i.id==='input').qty,3);assert.equal(result.state.inventory.find(i=>i.id==='output').qty,3);
 const full=state([pearl('input',8),...Array.from({length:249},(_,i)=>gear('full-'+i))]),before=structuredClone(full);
 for(const roll of [.999999,0]){
  let calls=0;
  assert.equal(F.execute(full,{type:'fuse',expectedSeq:0,itemIds:Array(5).fill('input')},defs,()=>{calls++;return roll;},100).ok,false);
  assert.equal(calls,0,'capacity must be decided before either successful or failed RNG');assert.deepEqual(full,before);
 }
});

test('forge operations preserve exact data of unrelated reserved instances',()=>{
 const reserved=pearl('reserved',2),s=state([reserved,pearl('free',2)],{equipment:{weapon:gear()},reservedItemIds:['reserved']});
 const result=F.execute(s,{type:'imbue',expectedSeq:0,itemId:'gear',pearlItemId:'free',socket:0},defs,()=>0,100);
 assert.equal(result.ok,true);assert.deepEqual(result.state.inventory.find(i=>i.id==='reserved'),reserved);
 assert.equal(result.state.inventory.find(i=>i.id==='free').qty,1);assert.deepEqual(s.inventory[0],reserved);
});
