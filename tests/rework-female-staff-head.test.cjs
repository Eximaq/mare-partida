'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const h=require('./rework-audit-support.cjs');
const ready=h.ready();
for(const weapon of [121,123,124,125,126,127,128])test(`staff${weapon} renders the shared female identity on its native lateral receiver`,async()=>{
 await ready;
 for(const direction of ['east','west']){
  const q=await h.prepare({weapon},'attack-focus',direction,'feminino');
  try{
   assert.deepEqual(q.source.omitted,[]);assert.ok(q.source.femaleSharedBase);
   assert.equal(new Set(q.v.clock.map(p=>p.frame)).size,8);
   for(const f of [0,4,7]){
    const out=q.v.frame(f);assert.equal(out.info.density,4);assert.ok(h.bounds(out.canvas));
   }
  }finally{q.bundle.release();}
 }
});

test('shared female staff heads retain the male body, gloves and native helmet operation',async()=>{
 await ready;
 for(const weapon of [121,124,128])for(const direction of ['east','west']){
  const images=[];
  for(const gender of ['masculino','feminino']){
   const q=await h.prepare({weapon,head:129,coat:130,gloves:145},'attack-focus',direction,gender);
   try{
    assert.deepEqual(q.source.omitted,[]);
    for(const slot of ['head','coat','gloves'])assert.equal(q.source.slotRoutes[slot]?.quality,'hd',`${weapon}/${slot}`);
    const canvas=h.frame640(q.v,4);images.push(canvas.getContext('2d').getImageData(0,0,640,640).data);
   }finally{q.bundle.release();}
  }
  let pixels=0;
  for(let y=0;y<640;y++)for(let x=0;x<640;x++){
   if(x>=225&&x<395&&y<285)continue;
   const i=(y*640+x)*4;for(let c=0;c<4;c++)if(images[0][i+c]!==images[1][i+c])
    assert.fail(`${weapon}/${direction}: shared body changed outside head at ${x},${y}/${c}`);
   if(images[0][i+3])pixels++;
  }
  assert.ok(pixels>10000);
 }
});
