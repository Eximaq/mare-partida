'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const h=require('./rework-audit-support.cjs');
const ready=h.ready();
const witnesses={south:[317,128],north:[313,130],east:[335,133],west:[304,133]};
for(const head of [129,171])test(`tricorne${head} contains the original crown in all four directions`,async()=>{
 await ready;
 for(const [direction,[x,y]]of Object.entries(witnesses)){
  const q=await h.prepare({weapon:16,head},'attack-focus',direction);
  try{
   assert.deepEqual(q.source.omitted,[]);assert.equal(q.source.slotRoutes.head.quality,'hd');
   const image=h.frame640(q.v,4),ctx=image.getContext('2d');
   assert.equal(ctx.getImageData(x,y,1,1).data[3],0,`${direction}: original hair protrudes through the crown`);
   assert.ok(ctx.getImageData(320,250,1,1).data[3],`${direction}: body remains rendered`);
  }finally{q.bundle.release();}
 }
});
