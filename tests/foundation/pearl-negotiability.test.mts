import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {getGameCatalog} from '../../apps/game-server/src/gameplay/catalog.js';
import {itemTradeRestriction} from '../../apps/game-server/src/characters/item-negotiability.js';
const require=createRequire(import.meta.url),forge=require('../../forge-system.js'),prison=require('../../prison-system.js');
const defs=getGameCatalog().items,owner='10000000-0000-4000-8000-000000000001';
function pearl(attribute:string,level:number,index=0){
 const pearlId=`pearl_${attribute}_${level}`,def=defs.findIndex(d=>d.pearlId===pearlId);
 return {id:`pearl-from-impel-${attribute}-${level}-${index}`,def,pearlId,level:1,plus:0,locked:false,obtainedAt:10,
  binding:'character' as const,boundToCharacter:owner,origin:'Impel Down · Fusão'};
}

test('all attributes at pearl level 4 and 5 become negotiable while keeping the same owned instances',()=>{
 for(const attribute of ['for','des','vit','int','esp'])for(const level of [4,5]){
  const old=pearl(attribute,level),before=structuredClone(old),[current]=prison.bindPrisonItems([old],owner,defs);
  assert.equal(current.binding,undefined);assert.equal(current.boundToCharacter,undefined);
  assert.equal(current.id,old.id);assert.equal(current.def,old.def);assert.equal(current.pearlId,old.pearlId);
  assert.equal(current.origin,old.origin);assert.equal(current.obtainedAt,10);
  assert.equal(itemTradeRestriction(old),null);assert.equal(itemTradeRestriction(current),null);
  assert.equal(prison.isPrisonReward(current,defs),false);
  assert.deepEqual(prison.bindPrisonItems([current],owner,defs),[current]);
  assert.deepEqual(old,before);
 }
});

test('small pearls, boxes, other bound items and player locks keep their trade restrictions',()=>{
 for(const level of [1,2,3]){
  const item=pearl('for',level),[current]=prison.bindPrisonItems([item],owner,defs);
  assert.equal(current.boundToCharacter,owner);assert.equal(itemTradeRestriction(current),'bound');
 }
 const high=pearl('for',4);
 assert.equal(itemTradeRestriction({...high,locked:true}),'locked');
 const fake={...pearl('for',1),pearlId:'pearl_for_5'};
 assert.equal(itemTradeRestriction(fake),'bound','catalog level controls eligibility, never the item hint');
 const box={...high,def:58};assert.equal(itemTradeRestriction(box),'bound');
 const gear={...high,def:0,pearlId:undefined};assert.equal(itemTradeRestriction(gear),'bound');
});

test('fusing bound pearls unlocks the result at level 4 without duplicating inputs or changing fusion costs',()=>{
 for(const level of [2,3,4]){
  const inventory=Array.from({length:5},(_,n)=>pearl('for',level,n));
  const state={characterId:owner,level:30,gold:100000,materials:0,inventory,equipment:{},forgeSeq:0};
  const before=structuredClone(state);
  const result=forge.execute(state,{type:'fuse',itemIds:inventory.map(i=>i.id),expectedSeq:0},defs,()=>0,100);
  assert.equal(result.ok,true);assert.equal(result.result.success,true);
  assert.equal(result.state.inventory.length,1);assert.equal(result.state.inventory[0].pearlId,`pearl_for_${level+1}`);
  assert.equal(result.state.gold,100000-forge.fusion[level-1].gold);
  assert.equal(result.state.inventory[0].boundToCharacter,level===2?owner:undefined);
  assert.equal(itemTradeRestriction(result.state.inventory[0]),level===2?'bound':null);
  assert.deepEqual(state,before);
 }
});

test('high pearls release socket ownership and removal remains usable by the receiving character',()=>{
 const gear=forge.normalizeItem({id:'socketed',def:0,level:30,plus:0,locked:false,obtainedAt:10,rarity:'rare',
  sockets:['pearl_for_4','pearl_vit_3'],socketBindings:[owner,owner]},defs);
 const [mixed]=prison.bindPrisonItems([gear],owner,defs);
 assert.deepEqual(mixed.socketBindings,[null,owner]);assert.equal(itemTradeRestriction(mixed),'bound');
 const [highOnly]=prison.bindPrisonItems([{...gear,sockets:['pearl_for_4',null],socketBindings:[owner,null]}],owner,defs);
 assert.equal(itemTradeRestriction(highOnly),null);assert.deepEqual(highOnly.socketBindings,[null,null]);
 const recipient='10000000-0000-4000-8000-000000000002';
 const result=forge.execute({characterId:recipient,level:30,gold:100000,materials:0,inventory:[],equipment:{weapon:highOnly},forgeSeq:0},
  {type:'remove',itemId:'socketed',socket:0,expectedSeq:0},defs,()=>0,100);
 assert.equal(result.ok,true);assert.equal(result.state.inventory.length,1);
 assert.equal(result.state.inventory[0].pearlId,'pearl_for_4');
 assert.equal(result.state.inventory[0].boundToCharacter,undefined);
 assert.equal(itemTradeRestriction(result.state.inventory[0]),null);
});

test('legacy inventory and warehouse reload do not bind high pearls back to the owner',()=>{
 const save={characterId:owner,inventory:[pearl('for',4)],warehouse:[pearl('des',5)],equipment:{}};
 const first=prison.migrate(save,defs),second=prison.migrate(JSON.parse(JSON.stringify(first)),defs);
 assert.equal(first.inventory[0].binding,undefined);assert.equal(first.warehouse[0].binding,undefined);
 assert.deepEqual(second,first);
});
