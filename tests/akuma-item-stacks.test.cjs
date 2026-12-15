'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const batch=require('../inventory-batch.js'),akuma=require('../akuma-system.js'),dungeons=require('../boss-dungeon-system.js');
const defs=require('../item-catalog.js').create({forge:require('../forge-system.js'),prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma,hakiProgression:require('../haki-progression.js')}).items;
const owner='00000000-0000-4000-8000-000000000001';
const fruit=(id,fruitId='akuma_kuku_kuku',qty=1,extra={})=>{const def=defs.findIndex(d=>d.fruitId===fruitId);return {id,def,type:'akuma_no_mi',fruitId,rank:defs[def].rank,rarity:defs[def].rarity,qty,level:1,plus:0,locked:false,obtainedAt:1,origin:'Caçada',...extra};};
const gear=id=>({id,def:0,level:1,plus:0,locked:false,obtainedAt:1});
const seed=inventory=>({characterId:owner,inventory,warehouse:[],equipment:{akuma_no_mi:null},akumaCompendium:[],gold:17,hp:23});

test('identical fruits of every rank occupy one slot across origins and reload without changing quantities',()=>{
 for(const definition of defs.filter(d=>d.type==='akuma_no_mi')){
  const input=[fruit('first',definition.fruitId,3),fruit('mail',definition.fruitId,4,{origin:'Correio',obtainedAt:9})],before=structuredClone(input);
  const packed=batch.compact(input,defs);
  assert.equal(packed.length,1,definition.name);assert.equal(packed[0].qty,7);assert.equal(packed[0].quantity,undefined);
  assert.equal(packed[0].id,'first');assert.equal(packed[0].fruitId,definition.fruitId);assert.equal(packed[0].rank,definition.rank);
  assert.deepEqual(input,before);assert.deepEqual(batch.compact(JSON.parse(JSON.stringify(packed)),defs),packed);
 }
});

test('packing never combines different fruits, ranks, owners, locks or trade reservations',()=>{
 const input=[fruit('free'),fruit('other','akuma_beri_beri',2),fruit('bound','akuma_kuku_kuku',3,{binding:'character',boundToCharacter:owner}),
  fruit('foreign','akuma_kuku_kuku',4,{binding:'character',boundToCharacter:'00000000-0000-4000-8000-000000000002'}),
  fruit('locked','akuma_kuku_kuku',5,{locked:true}),fruit('locked-two','akuma_kuku_kuku',6,{locked:true}),
  fruit('reserved','akuma_kuku_kuku',7),fruit('wrong-rank','akuma_kuku_kuku',8,{rank:'S'}),fruit('extra','akuma_kuku_kuku',2)];
 const packed=batch.compact(input,defs,new Set(['reserved']));
 assert.equal(packed.length,8);assert.equal(packed.find(i=>i.id==='free').qty,3);
 for(const id of ['other','bound','foreign','locked','locked-two','reserved','wrong-rank'])assert.deepEqual(packed.find(i=>i.id===id),input.find(i=>i.id===id));
});

test('fruit overflow and intentional bound splits retain every unit and owner through a manual merge',()=>{
 assert.deepEqual(batch.compact([fruit('almost','akuma_kuku_kuku',99998),fruit('more','akuma_kuku_kuku',3)],defs).map(i=>i.qty),[99999,2]);
 const input=[fruit('owned','akuma_supa_supa',9,{binding:'character',boundToCharacter:owner})],before=structuredClone(input);
 const split=batch.restack(input,defs,'owned',4,'split:fruit',new Set(),250);
 assert.deepEqual(split?.map(i=>i.qty),[5,4]);assert(split.every(i=>i.boundToCharacter===owner&&i.rank==='D'));
 assert.deepEqual(batch.compact(JSON.parse(JSON.stringify(split)),defs),split);
 split[1].origin='Correio';
 const joined=batch.restack(split,defs,'split:fruit',0,null,new Set(),250,'owned');
 assert.equal(joined?.length,1);assert.equal(joined[0].id,'owned');assert.equal(joined[0].qty,9);assert.equal(joined[0].boundToCharacter,owner);assert.deepEqual(input,before);
});

test('equipping a fruit stack moves exactly one unit under a new identity and preserves binding and lock',()=>{
 for(const locked of [false,true]){
  const state=seed([fruit('pile','akuma_supa_supa',3,{locked,binding:'character',boundToCharacter:owner})]),before=structuredClone(state);
  const result=akuma.equipInventoryFruit?.(state,'pile',defs,{newId:'equipped:fruit',capacity:250});
  assert.equal(result?.ok,true,'a fruit pile must equip one unit');
  assert.equal(result.state.inventory.length,1);assert.equal(result.state.inventory[0].id,'pile');assert.equal(result.state.inventory[0].qty,2);
  assert.equal(result.state.equipment.akuma_no_mi.id,'equipped:fruit');assert.equal(result.state.equipment.akuma_no_mi.qty,1);
  for(const item of [result.state.inventory[0],result.state.equipment.akuma_no_mi]){assert.equal(item.locked,locked);assert.equal(item.boundToCharacter,owner);assert.equal(item.rank,'D');}
  assert.deepEqual(state,before);assert.equal(result.state.gold,17);assert.equal(result.state.hp,23);
 }
});

test('a full bag can receive the equipped fruit into its existing stack without creating a duplicate',()=>{
 const state=seed([fruit('pile','akuma_kuku_kuku',2),...Array.from({length:249},(_,i)=>gear('gear-'+i))]);
 state.equipment.akuma_no_mi=fruit('equipped');const before=structuredClone(state);
 const result=akuma.unequipInventoryFruit?.(state,defs,{capacity:250});
 assert.equal(result?.ok,true);assert.equal(result.state.inventory.length,250);assert.equal(result.state.inventory[0].id,'pile');assert.equal(result.state.inventory[0].qty,3);
 assert.equal(result.state.equipment.akuma_no_mi,null);assert.deepEqual(state,before);
 assert.equal(akuma.unequipInventoryFruit(result.state,defs,{capacity:250}).ok,false);
});

test('fruit swaps reject reserved identities and insufficient space atomically',()=>{
 const state=seed([fruit('pile','akuma_kuku_kuku',3),...Array.from({length:249},(_,i)=>gear('gear-'+i))]);state.equipment.akuma_no_mi=fruit('equipped','akuma_beri_beri');
 for(const options of [{newId:'unit',capacity:250},{newId:'unit',capacity:250,reserved:new Set(['pile'])},{newId:'pile',capacity:250}]){
  const before=structuredClone(state),result=akuma.equipInventoryFruit?.(state,'pile',defs,options);
  assert.equal(result?.ok,false);assert.deepEqual(state,before);
 }
 const reserved=seed([fruit('pile','akuma_kuku_kuku',2)]);reserved.equipment.akuma_no_mi=fruit('equipped');
 assert.equal(akuma.unequipInventoryFruit?.(reserved,defs,{capacity:1,reserved:new Set(['pile'])})?.ok,false);
 assert.equal(akuma.equipInventoryFruit({...reserved,reservedItemIds:['pile']},'pile',defs,{newId:'unit',capacity:250}).ok,false);
 assert.equal(akuma.unequipInventoryFruit({...reserved,reservedItemIds:['pile']},defs,{capacity:1}).ok,false);
});

test('fruit consumption takes one unit while compendium registration remains nonconsuming',()=>{
 const state=seed([fruit('pile','akuma_kuku_kuku',4)]),before=structuredClone(state);
 const consumed=batch.consume(state.inventory,'pile');assert.equal(consumed[0].qty,3);assert.equal(consumed[0].id,'pile');
 const registered=akuma.register(state,'akuma_kuku_kuku');assert.equal(registered.state.inventory[0].qty,4);assert.deepEqual(state,before);
});

test('forming a duplicate fruit fits a full bag by packing before capacity and never consumes on save failure',()=>{
 const def=defs.findIndex(d=>d.kind==='akuma-fragment'&&d.rank==='E');
 const fragments={id:'fragments',def,materialId:'akuma_fragment_e',rank:'E',rarity:defs[def].rarity,quantity:40,level:1,plus:0,locked:false,obtainedAt:1};
 const peers=akuma.catalog.filter(f=>f.rank==='E'&&f.id!=='akuma_kuku_kuku').map((f,i)=>fruit('peer-'+i,f.id));
 const state={...seed([fruit('owned'),fragments,...peers,...Array.from({length:244},(_,i)=>gear('gear-'+i))]),bossDungeons:{seq:0,records:{}}},before=structuredClone(state);
 const opts={expectedSeq:0,defs,catalog:akuma.catalog,rank:'E',chosenId:'akuma_kuku_kuku',commit:()=>true,now:10};
 const result=dungeons.craft(state,opts);assert.equal(result.ok,true);assert.equal(result.state.inventory.length,250);
 assert.equal(result.state.inventory.find(i=>i.id==='owned').qty,2);assert.equal(result.state.inventory.find(i=>i.id==='fragments').quantity,30);
 assert.equal(result.inventoryItemId,'owned','selection points at the resulting stack while the reveal keeps its receipt identity');
 assert.equal(result.state.bossDungeons.seq,1);assert.equal(result.state.bossDungeons.reveal.itemId,result.item.id);
 assert.equal(dungeons.craft(state,{...opts,commit:()=>false}).ok,false);assert.deepEqual(state,before);
 assert.equal(dungeons.craft(result.state,opts).ok,false);
});

test('formation never rerolls or consumes fragments when not every possible fruit can fit',()=>{
 const def=defs.findIndex(d=>d.kind==='akuma-fragment'&&d.rank==='E');
 const fragment={id:'fragments',def,materialId:'akuma_fragment_e',rank:'E',rarity:defs[def].rarity,quantity:40,level:1,plus:0,locked:false,obtainedAt:1};
 const state={...seed([fruit('owned'),fragment,...Array.from({length:248},(_,i)=>gear('gear-'+i))]),bossDungeons:{seq:0,records:{}}},before=structuredClone(state);let rolls=0,commits=0;
 const result=dungeons.craft(state,{expectedSeq:0,defs,catalog:akuma.catalog,rank:'E',random:()=>{rolls++;return 0;},commit:()=>{commits++;return true;}});
 assert.equal(result.ok,false);assert.equal(rolls,0);assert.equal(commits,0);assert.deepEqual(state,before);
});
