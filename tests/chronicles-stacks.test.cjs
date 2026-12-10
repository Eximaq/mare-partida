'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const batch=require('../inventory-batch.js');
const warehouse=require('../warehouse-system.js');

// These literal definitions model the public catalog contract. Removing either
// regional kind from the consumer or using its old global limit loses this behavior.
const defs=[
  {id:'poneglyph-aurora',name:'Poneglyph da Aurora',kind:'poneglyph',rarity:'legendary',stackLimit:9999},
  {id:'material-capsula-haki-ruivo',name:'Cápsula do Haki do Ruivo',kind:'guardian-material',rarity:'legendary',stackLimit:9999},
  {id:'poneglyph-pluton',name:'Poneglyph de Pluton',kind:'poneglyph',rarity:'legendary',stackLimit:9999},
  {id:'laugh-tale-star',name:'Estrela de Laugh Tale',kind:'forge-booster',rarity:'legendary',stackLimit:99999},
];
const item=(id,def,qty,extra={})=>({id,def,level:1,plus:0,locked:false,rarity:'legendary',obtainedAt:1,qty,...extra});

test('regional relics combine to 9999 and retain overflow as a separate owned stack',()=>{
  for(const def of [0,1]){
    const inventory=[item('first',def,9998),item('second',def,1),item('third',def,1)];
    const packed=batch.compact(inventory,defs);
    assert.deepEqual(packed.map(({id,qty})=>({id,qty})),[{id:'first',qty:9999},{id:'third',qty:1}]);
    assert.deepEqual(inventory.map(x=>x.qty),[9998,1,1],'compacting must not mutate the saved input');
    assert.equal(batch.stackLimitFor(defs[def]),9999);
  }
});

test('regional stacks keep different regions, reservations and bindings separate',()=>{
  const inventory=[item('reserved',0,2),item('free',0,3),item('pluton',2,4),item('bound',0,1,{binding:'character',boundToCharacter:'owner'})];
  const packed=batch.compact(inventory,defs,new Set(['reserved']));
  assert.deepEqual(packed,inventory);
  assert.deepEqual(batch.compact([item('left',1,7000),item('right',1,3000)],defs).map(x=>x.qty),[7000,3000]);
});

test('ordinary consumables keep their established 99999 stack capacity',()=>{
  const packed=batch.compact([item('old-a',3,99998),item('old-b',3,1)],defs);
  assert.equal(packed.length,1);
  assert.equal(packed[0].qty,99999);
  assert.equal(batch.stackLimitFor(defs[3]),99999);
});

test('poneglyphs and guardian materials cannot enter NPC bulk sale',()=>{
  for(const def of [0,1]){
    const relic=item('relic',def,10);
    assert.notEqual(batch.reason(relic,defs,{}),'');
    const quote=batch.preview({inventory:[relic],equipment:{}},['relic'],defs);
    assert.notEqual(quote.error,'');
    assert.equal(quote.total,0);
  }
});

test('personal warehouse moves the complete 9999-unit stack and restores it without duplication',()=>{
  const relic=item('warehouse-relic',0,9999),state={inventory:[relic],warehouse:[],equipment:{}};
  const deposited=warehouse.transfer(state,'deposit','warehouse-relic');
  assert.equal(deposited.ok,true);
  assert.equal(deposited.state.inventory.length,0);
  assert.deepEqual(deposited.state.warehouse,[relic]);
  const withdrawn=warehouse.transfer(deposited.state,'withdraw','warehouse-relic');
  assert.equal(withdrawn.ok,true);
  assert.deepEqual(withdrawn.state.inventory,[relic]);
  assert.equal(withdrawn.state.warehouse.length,0);
  assert.deepEqual(state.inventory,[relic]);
});
