'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const h=require('./rework-audit-support.cjs');
const load=require(h.path.join(h.ASSET_ROOT,'tools/rework-hd-test-loader.cjs')).create(h.ASSET_ROOT);
const pixels=c=>c.getContext('2d').getImageData(0,0,640,640).data;
test('South technology repairs retain original metal, clocks, positions and unaffected receivers',async()=>{
 await h.ready();const rows=[];
 for(const weapon of [119,120])for(const gender of ['masculino','feminino']){
  const gear={weapon,coat:130,gloves:145},q=await h.prepare(gear,'attack','south',gender),save=JSON.stringify(q.player);
  const metadata={weapon,gender,id:h.hash(q.source.id),clock:h.hash(JSON.stringify(q.v.clock)),targets:h.hash(JSON.stringify(q.v.targets))};
  assert.deepEqual(q.source.omitted||[],[]);assert.equal(q.v.clock.length,20);
  const metal=q.source.southPunchCloth.metal;
  for(let f=0;f<12;f++){
   const bitmap=h.frame640(q.v,f),data=pixels(bitmap),mask=new Uint8Array(640*640),sources=[];let nativeMetal=0;
   for(const url of metal[f]){
    const image=await load(url),canvas=h.cv.createCanvas(640,640);canvas.getContext('2d').drawImage(image,0,0);
    const original=pixels(canvas);sources.push(h.hash(original));for(let p=0;p<mask.length;p++){if(original[p*4+3]===255)mask[p]=1;if(original[p*4+3]>=250)nativeMetal++;}canvas.width=1;
   }
   const protectedPixels=[];for(let p=0;p<mask.length;p++)if(mask[p])protectedPixels.push(...data.subarray(p*4,p*4+4));
   assert(nativeMetal>=200,'original hardware material exists');
   rows.push({...metadata,frame:f,sources,metalPixels:protectedPixels.length/4,metal:h.hash(Buffer.from(protectedPixels))});
   bitmap.width=1;
  }
  assert.equal(JSON.stringify(q.player),save,'appearance and equipment save');q.bundle.release();global.gc?.();
 }
 // These controls never enter the two technology garment repair routes.
 for(const gear of [{weapon:118,coat:130,gloves:145},{weapon:120,coat:6},{weapon:120,coat:151}]){
  const q=await h.prepare(gear,'attack','south');
  for(const f of [4,7]){const image=h.frame640(q.v,f);rows.push({control:gear,frame:f,pixels:h.hash(pixels(image)),targets:h.hash(JSON.stringify(q.v.targets))});image.width=1;}
  q.bundle.release();global.gc?.();
 }
 if(process.env.HD_AUDIT_CAPTURE)h.fs.writeFileSync(process.env.HD_AUDIT_CAPTURE,JSON.stringify(rows,null,2)+'\n');
 else assert.deepEqual(rows,require('./fixtures/cyborg-south-preservation.json'));
 console.log(JSON.stringify({frames:rows.length,protectedOpaquePixels:rows.reduce((n,r)=>n+(r.metalPixels||0),0)}));
});
