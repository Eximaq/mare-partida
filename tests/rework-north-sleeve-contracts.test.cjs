'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const h=require('./rework-audit-support.cjs'),fixture=require('./fixtures/north-sleeve-contracts.json');
// Captured on the published base before the recovery: the digest includes
// every target field and every phase limit, not just the target source IDs.
test('North original sleeves retain all position targets, clocks, shared female routes and untouched garment rasters',async()=>{
 await h.ready();
 for(const row of fixture.cases){
  const label=JSON.stringify({weapon:row.weapon,coat:row.coat,gender:row.gender});
  const q=await h.prepare({weapon:row.weapon,coat:row.coat},h.api.attackActionFor(row.weapon),'north',row.gender,{skinColor:'light',hairStyle:'original'});
  assert.deepEqual(q.source.omitted||[],[],label);assert.deepEqual(q.positionIssues,[],label);
  assert.equal(h.hash(JSON.stringify(q.v.targets)),row.targets,'Complete position targets changed: '+label);
  assert.deepEqual(q.v.clock,row.clock,'Native clock changed: '+label);
  if(row.control){const c=h.frame640(q.v,row.frame);assert.equal(h.hash(c.getContext('2d').getImageData(0,0,640,640).data),row.pixels,'Untouched garment changed: '+label);}
  q.bundle.release();global.gc?.();
 }
});
