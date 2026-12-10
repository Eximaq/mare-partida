'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const batch=require('../inventory-batch.js');
const defs=[{name:'Equipamento',slot:'coat'},{name:'Livro',kind:'haki-book',slot:'consumable'}];
const item=(id,def=0,qty=1)=>({id,def,level:1,plus:0,qty});

test('fifty selected records can be sold with whole stacks, while fifty-one have no partial sale plan',()=>{
  const inventory=[item('stack',1,80),...Array.from({length:50},(_,index)=>item('gear-'+index))];
  const state={inventory,equipment:{}},before=structuredClone(state);
  const allowed=batch.preview(state,inventory.slice(0,50).map(i=>i.id),defs);
  assert.equal(allowed.error,'');assert.equal(allowed.items.length,50);assert.equal(allowed.total,2709);
  assert.equal(allowed.items[0].quantity,80,'the entire stack counts as one selected record');
  const rejected=batch.preview(state,inventory.map(i=>i.id),defs);
  assert.ok(rejected.error,'more than fifty records must not be sellable');
  assert.equal(rejected.items.length,0);assert.equal(rejected.rows.length,0);assert.equal(rejected.total,0);
  assert.deepEqual(state,before,'neither preview changes any item or quantity');
});
