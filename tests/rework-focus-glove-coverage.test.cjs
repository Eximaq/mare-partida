'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const h=require('./rework-audit-support.cjs');
const ready=h.ready();
const pixel=(canvas,x,y)=>Array.from(canvas.getContext('2d').getImageData(x,y,1,1).data);
const gloveIDs=[25,26,131,138,145,152,159,166,173,180];

// These are actual exposed finger samples from the published receiver, before
// filling donor-alpha gaps. Each changed from skin light to ebony with glove145.
for(const row of [
 {weapon:16,direction:'east',point:[438,253],frames:8},
 {weapon:16,direction:'north',point:[259,338],frames:8},
 {weapon:124,direction:'north',point:[428,223],frames:9}
])test(`glove145 covers the native ${row.weapon}/${row.direction} finger`,async()=>{
 await ready;const samples=[];
 for(const skinColor of ['light','ebony']){
  const q=await h.prepare({weapon:row.weapon,gloves:145},'attack-focus',row.direction,'masculino',{skinColor});
  try{
   assert.deepEqual(q.source.omitted,[]);assert.equal(q.source.slotRoutes.gloves.quality,'hd');
   assert.equal(new Set(q.v.clock.map(p=>p.frame)).size,row.frames);
   samples.push(pixel(h.frame640(q.v,4),...row.point));
  }finally{q.bundle.release();}
 }
 assert.equal(samples[0][3],255);
 assert.deepEqual(samples[0],samples[1],'a covered finger must use its own glove material for either skin');
});

test('all ten own materials fill only native hand gaps and retain their signed crop',async()=>{
 await ready;
 const bank=h.json('tools/rework-combat-wardrobe/index.json');
 const registry=global.MareReworkWeaponNativeHD.create(h.json('tools/rework-weapon-layers-hd/index.json'),{makeCanvas:h.cv.createCanvas});
 let checked=0,added=0;
 for(const item of gloveIDs){
  const north=bank.northFocusGloves.items[item],samples=[];
  for(const side of ['left','right']){
   samples.push({sha:bank.staffGloves.items[item][side][4].art,key:`side/staff/${side}/4`});
   samples.push({sha:bank.orbGloves.items[item][side][4].art,key:`side/orb/${side}/4`});
  }
  samples.push({sha:bank.scepterGloves.right[item][4].art,key:'side/scepter/right/4'});
  // F0 open palm, F2 fingers behind the arm, and the independent staff grip.
  for(const [f,kind]of [[0,'open'],[2,'normal'],[4,'staff']]){
   samples.push({sha:north.near[f].normal.hand,key:`north/near/${f}/normal/hand`});
   for(const part of ['hand','behind','grip'])if(north.far[f][kind][part])
    samples.push({sha:north.far[f][kind][part],key:`north/far/${f}/${kind}/${part}`});
  }
  for(let weapon=123;weapon<=128;weapon++){
   const row=bank.northStaffWardrobe.items[weapon].frames[4];
   samples.push({sha:row.gloves[item],key:'staff/'+row.pose,x:175,y:172});
  }
  for(const {sha,key,x=0,y=0}of samples){
   const image=await h.cv.loadImage(h.path.join(h.ASSET_ROOT,'tools/rework-combat-wardrobe/assets',sha+'.png'));
   const before=h.cv.createCanvas(image.width,image.height),bc=before.getContext('2d');bc.drawImage(image,0,0);
   const original=bc.getImageData(0,0,image.width,image.height).data;
   const filled=registry.fillFocusGloveGaps(image,key,x,y),after=filled.getContext?.('2d');
   const painted=after?after.getImageData(0,0,filled.width,filled.height).data:original;
   const mask=registry.focusHandMask(key);
   assert.deepEqual([filled.width,filled.height],[image.width,image.height]);
   const palette=new Set();for(let i=0;i<original.length;i+=4)if(original[i+3]>=240)palette.add(original[i]+','+original[i+1]+','+original[i+2]);
   if(!palette.size)for(let i=0;i<original.length;i+=4)if(original[i+3])palette.add(original[i]+','+original[i+1]+','+original[i+2]);
   for(let p=0;p<original.length/4;p++){
    const i=p*4,own=mask[(Math.floor(p/image.width)+y)*640+p%image.width+x];
    if(original[i+3]||!own){
     for(let c=0;c<4;c++)if(painted[i+c]!==original[i+c])assert.fail(`${item}/${key}: changed retained pixel ${p}/${c}`);
    }else{
     assert.equal(painted[i+3],own,`${item}/${key}: hand alpha ${p}`);
     // Opaque donors remain exact. Translucent output can quantize RGB on
     // the canvas premultiplied-alpha boundary, so compare its material core.
     if(own===255)assert.ok(palette.has(painted[i]+','+painted[i+1]+','+painted[i+2]),`${item}/${key}: foreign material`);
     added++;
    }
   }
   before.width=1;if(filled!==image)filled.width=1;checked++;
  }
 }
 assert.equal(checked,190);assert.ok(added>10000,'the registered donors actually contain native hand gaps');
 assert.throws(()=>registry.northStaffHandMask('unsigned-pose'),/Unregistered focus hand/);
});
