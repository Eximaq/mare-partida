'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const F=require('../forge-system.js'),P=require('../prison-system.js'),B=require('../inventory-batch.js');
const defs=require('../item-catalog.js').create({forge:F,prison:P,haki:require('../haki-system.js'),akuma:require('../akuma-system.js'),hakiProgression:require('../haki-progression.js')}).items;
let R={};try{R=require('../reward-items.js');}catch(error){if(error.code!=='MODULE_NOT_FOUND')throw error;}
const owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
const seed=()=>({characterId:owner,level:87,gold:123,materials:100,forgeSeq:0,inventory:[],equipment:{weapon:null}});
const box=(key,extra={})=>({id:'box',def:defs.findIndex(d=>d.id===key),level:1,plus:0,locked:false,obtainedAt:1,...extra});
const open=(g,rng=()=>0,quantity=1)=>{assert.equal(typeof R.openBox,'function','reward boxes must expose their real opening transaction');return R.openBox(g,'box',defs,rng,1000,quantity);};

test('new daily consumables keep their inventory identities and stack separately by binding',()=>{
 for(const key of ['laugh-tale-star','kairoseki-anchor','berry-box-small','berry-box-large','daily-equipment-box','daily-epic-equipment-box']){
  const item=box(key);assert(item.def>=255,`${key} must be appended to the persisted catalog`);
  assert(B.isStackable(defs[item.def]),`${key} uses canonical qty stacks`);
  assert.equal(F.isGear(item,defs),false);assert.equal(F.itemStats(item,defs).attack,0);
  const items=B.compact([item,{...item,id:'second'},{...item,id:'bound',binding:'character',boundToCharacter:owner}],defs);
  assert.equal(items.length,2);assert.equal(items[0].qty,2);assert.equal(items[1].boundToCharacter,owner);
 }
});
test('Berry boxes include both specified endpoints, consume once, and do not mutate their input',()=>{
 for(const [key,min,max] of [['berry-box-small',1000,25000],['berry-box-large',2000,35000]])for(const [roll,want] of [[0,min],[.999999999,max]]){
  const g=seed();g.inventory=[box(key)];const before=structuredClone(g),r=open(g,()=>roll);
  assert.equal(r.ok,true);assert.equal(r.goldReward,want);assert.equal(r.state.gold,123+want);
  assert.equal(r.state.inventory.length,0);assert.deepEqual(g,before);assert.equal(open(r.state).ok,false);
 }
});
test('Berry batches debit only the opened quantity and reject invalid randomness atomically',()=>{
 const g=seed();g.inventory=[box('berry-box-small',{qty:3})];
 const r=open(g,()=>0,2);assert(r.ok);assert.equal(r.goldReward,2000);assert.equal(r.state.inventory[0].qty,1);
 for(const roll of [-1,1,NaN]){const before=structuredClone(g);assert.equal(open(g,()=>roll,2).ok,false);assert.deepEqual(g,before);}
 const huge={...g,gold:Number.MAX_SAFE_INTEGER};assert.equal(open(huge).ok,false);
});
test('equipment boxes roll only their allowed rarities at the current character level',()=>{
 for(const [key,allowed] of [['daily-equipment-box',['common','uncommon','rare']],['daily-epic-equipment-box',['epic']]])for(const roll of [0,.18,.5,.8,.999999]){
  const g=seed();g.inventory=[box(key,{level:999})];const r=open(g,()=>roll);
  assert.equal(r.ok,true);assert.equal(r.items.length,1);assert.equal(r.item.level,87);
  assert(allowed.includes(r.item.rarity));assert(F.isGear(r.item,defs));assert(!defs[r.item.def].unavailable);
  assert.equal(r.state.gold,123);assert.equal(r.state.inventory.length,1);assert.equal(open(r.state).ok,false);
 }
});
test('equipment box output preserves owner binding and rejects locked, foreign and reserved boxes',()=>{
 const g=seed();g.inventory=[box('daily-equipment-box',{binding:'character',boundToCharacter:owner})];
 const r=open(g);assert(r.ok);assert.equal(r.item.binding,'character');assert.equal(r.item.boundToCharacter,owner);
 for(const traits of [{locked:true},{binding:'character',boundToCharacter:other},{reserved:true}]){
  const blocked=seed();blocked.inventory=[box('daily-equipment-box',traits)];const before=structuredClone(blocked);
  assert.equal(open(blocked).ok,false);assert.deepEqual(blocked,before);
 }
});
test('equipment batches reserve output space before consuming and allow one-for-one replacement',()=>{
 const g=seed();g.inventory=[box('daily-equipment-box',{qty:2}),...Array.from({length:119},(_,i)=>({id:'gear'+i,def:0,level:1,plus:0,locked:false,obtainedAt:1}))];
 assert.equal(open(g).ok,false);assert.equal(open(g,()=>0,2).ok,false);
 g.inventory[0].qty=1;const r=open(g);assert(r.ok);assert.equal(r.state.inventory.length,120);
});
test('Impel milestones, opened pearls, and legacy inventory stay bound to the character',()=>{
 const g=seed();const reward=P.completeFloor(g,1,true,defs);assert(reward.ok);
 assert.equal(reward.item.binding,'character');assert.equal(reward.item.boundToCharacter,owner);
 const opened=P.openBox(reward.state,reward.item.id,defs,()=>0,10);assert(opened.ok);
 assert.equal(opened.item.binding,'character');assert.equal(opened.item.boundToCharacter,owner);
 const legacy=seed();legacy.inventory=[{id:'impel-milestone-2',def:58,level:1,plus:0,locked:false,obtainedAt:1},{id:'pearl-from-impel-milestone-3',def:33,pearlId:'pearl_for_1',origin:'Impel Down · Andar 3'},{id:'historic-pearl',def:33,pearlId:'pearl_for_1',origin:'Evento antigo'}];
 legacy.equipment.weapon=F.normalizeItem({id:'weapon',def:0,rarity:'common',level:1,plus:0,sockets:['pearl_for_1']},defs);
 const migrated=P.migrate(legacy,defs);assert.equal(migrated.inventory[0].boundToCharacter,owner);assert.equal(migrated.inventory[1].boundToCharacter,owner);assert.equal(migrated.inventory[2].binding,undefined);
 assert.equal(migrated.equipment.weapon.socketBindings[0],owner);assert.deepEqual(P.migrate(migrated,defs),migrated);
 const foreign=seed();foreign.inventory=[{...reward.item,boundToCharacter:other}];assert.equal(P.openBox(foreign,reward.item.id,defs).ok,false);
});
