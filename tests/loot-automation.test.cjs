'use strict';
const assert=require('node:assert/strict');
const {existsSync,readFileSync}=require('node:fs');
const path=require('node:path');
const {runInNewContext}=require('node:vm');
const test=require('node:test');
const F=require('../forge-system.js'),B=require('../inventory-batch.js');
const defs=require('../item-catalog.js').create({forge:F,prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:require('../akuma-system.js'),hakiProgression:require('../haki-progression.js')}).items;
const modulePath=path.join(__dirname,'../loot-automation.js');
const api=()=>{assert(existsSync(modulePath),'Loot automation must be available to the game and server');return require(modulePath);};
const keep={action:'keep',gold:0,materials:0};
const settings=(action='dismantle',minPotential=80,rarities=['common','uncommon'])=>({action,minPotential,rarities});
const state=()=>({characterId:'owner',gold:1000,materials:3,equipment:{},inventory:[]});
const item=(patch={})=>F.generateItem({id:'new-drop',def:8,level:20,rarity:'common',plus:0,locked:false,obtainedAt:1,...patch},defs,()=>.45,{potential:patch.potential??79,source:'map:beach'});

test('missing or malformed preferences fail closed without retaining an active action',()=>{
  const L=api();
  for(const value of [undefined,null,{},[],settings('destroy'),settings('sell',101),settings('sell',-1),settings('sell',1.5),settings('sell',80,['rare','rare']),settings('sell',80,['unknown']),{...settings('sell'),gold:100}]){
    assert.equal(L.valid(value),false);
    assert.deepEqual(L.normalize(value),{action:'off',minPotential:80,rarities:['common','uncommon']});
    assert.deepEqual(L.decision(item(),value,state(),defs),keep);
  }
  const active=settings('sell',100,['supreme','common']),normal=L.normalize(active);
  assert.equal(L.valid(active),true);
  assert.deepEqual(normal,active);
  normal.rarities.push('epic');
  assert.deepEqual(active.rarities,['supreme','common'],'normalization cannot alias saved preferences');
  assert.equal(L.valid(settings('off',0,[])),true);
});

test('automation requires both a selected rarity and potential strictly below the keep threshold',()=>{
  const L=api(),s=state();
  assert.deepEqual(L.decision(item(),settings(),s,defs),{action:'dismantle',gold:0,materials:2});
  assert.deepEqual(L.decision(item({potential:80}),settings(),s,defs),keep);
  assert.deepEqual(L.decision(item({potential:81}),settings(),s,defs),keep);
  assert.deepEqual(L.decision(item({potential:100}),settings('sell',100),s,defs),keep);
  assert.deepEqual(L.decision(item({potential:0}),settings('sell',0),s,defs),keep);
  assert.deepEqual(L.decision(item(),settings('off'),s,defs),keep);
  assert.deepEqual(L.decision(item(),settings('sell',80,[]),s,defs),keep);
  assert.deepEqual(L.decision(item({def:9,rarity:'rare'}),settings(),s,defs),keep);
  assert.deepEqual(L.decision(item({def:9,rarity:'rare'}),settings('dismantle',80,['rare']),s,defs),{action:'dismantle',gold:0,materials:12});
});

test('only a valid enabled action with a positive threshold and selected rarities activates drop processing',()=>{
  const L=api();
  assert.equal(typeof L.active,'function');
  for(const value of [undefined,{},settings('off'),settings('sell',0),settings('sell',80,[]),settings('invalid')])assert.equal(L.active(value),false);
  for(const action of ['sell','dismantle'])assert.equal(L.active(settings(action,1,['supreme'])),true);
});

test('sale and dismantle decisions return the existing level-based rewards without changing state or items',()=>{
  const L=api(),s=state(),drop=item({def:9,rarity:'rare'}),before=structuredClone({s,drop});
  assert.deepEqual(L.decision(drop,settings('sell',80,['rare']),s,defs),{action:'sell',gold:154,materials:0});
  assert.deepEqual(L.decision(drop,settings('dismantle',80,['rare']),s,defs),{action:'dismantle',gold:0,materials:12});
  assert.deepEqual({s,drop},before);
});

test('legacy, non-map, malformed-potential and non-equipment drops are always preserved',()=>{
  const L=api(),drop=item(),s=state();
  const protectedItems=[
    {...drop,generation:undefined},{...drop,generation:{...drop.generation,version:0}},
    ...['catalog','legacy','fusion','synthesis','map:','chest:daily'].map(source=>({...drop,generation:{...drop.generation,source}})),
    ...[null,undefined,'20',NaN,Infinity,-1,101,1.5].map(potential=>({...drop,potential})),
    {...drop,def:-1},{...drop,def:defs.findIndex(d=>d.kind==='haki-book')},
    {...drop,pearlId:'pearl_for_1'},{...drop,type:'akuma_no_mi'},
  ];
  for(const value of protectedItems)for(const action of ['sell','dismantle'])assert.deepEqual(L.decision(value,settings(action),s,defs),keep);
});

test('automatic processing preserves every protected, improved, socketed or stacked item',()=>{
  const L=api(),drop=item(),s=state();
  for(const patch of [
    {locked:true},{reserved:true},{binding:'character'},{binding:'account'},
    {boundToCharacter:'owner'},{boundToCharacter:'other'},{plus:1},{plus:-1},{plus:undefined},
    {sockets:['pearl_for_1']},{sockets:'invalid'},{socketBindings:['owner']},
    {quantity:2},{qty:2},{quantity:1,qty:2},{quantity:0},{quantity:1.5},
    {dismantlable:false},
  ])for(const action of ['sell','dismantle'])assert.deepEqual(L.decision({...drop,...patch},settings(action),s,defs),keep,JSON.stringify(patch));
  for(const action of ['sell','dismantle']){
    assert.deepEqual(L.decision(drop,settings(action),{...s,equipment:{boots:drop}},defs),keep);
    assert.deepEqual(L.decision(drop,settings(action),{...s,reservedItemIds:[drop.id]},defs),keep);
    const protectedDefs=defs.slice();protectedDefs[drop.def]={...defs[drop.def],dismantlable:false};
    assert.deepEqual(L.decision(drop,settings(action),s,protectedDefs),keep);
  }
});

test('fragment limits preserve a drop instead of overflowing or accepting an invalid balance',()=>{
  const L=api(),drop=item(),s=state();
  assert.deepEqual(L.decision(drop,settings(),{...s,materials:999999998},defs),{action:'dismantle',gold:0,materials:2});
  for(const materials of [999999999,1000000000,1000000001,-1,1.5,NaN,undefined,'0'])assert.deepEqual(L.decision(drop,settings(),{...s,materials},defs),keep);
});

test('sale limits preserve local integer accuracy and the authoritative bigint wallet',()=>{
  const L=api(),drop=item(),s=state(),config=settings('sell');
  for(const gold of [Number.MAX_SAFE_INTEGER-154,'9223372036854775653',9223372036854775653n])assert.deepEqual(L.decision(drop,config,{...s,gold},defs),{action:'sell',gold:154,materials:0});
  for(const gold of [Number.MAX_SAFE_INTEGER-153,Number.MAX_SAFE_INTEGER+1,'9223372036854775654',9223372036854775654n,-1,-1n,1.5,NaN,Infinity,'1.5','bad',undefined])assert.deepEqual(L.decision(drop,config,{...s,gold},defs),keep);
});

test('the browser consumer exposes the same pure decisions and fails closed when dependencies are unavailable',()=>{
  const L=api(),source=readFileSync(modulePath,'utf8'),box={MareForge:F,MareInventoryBatch:B};
  runInNewContext(source,box);
  assert.equal(typeof box.MareLootAutomation.decision,'function');
  assert.deepEqual(JSON.parse(JSON.stringify(box.MareLootAutomation.decision(item(),settings('sell'),state(),defs))),L.decision(item(),settings('sell'),state(),defs));
  const missing={};runInNewContext(source,missing);
  assert.deepEqual(JSON.parse(JSON.stringify(missing.MareLootAutomation.decision(item(),settings(),state(),defs))),keep);
});
