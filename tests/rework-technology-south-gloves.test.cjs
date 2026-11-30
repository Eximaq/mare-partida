'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const h=require('./rework-audit-support.cjs');
const load=require(h.path.join(h.ASSET_ROOT,'tools/rework-hd-test-loader.cjs')).create(h.ASSET_ROOT);
const ready=h.ready();
const IDs=[25,26,131,138,145,152,159,166,173,180];
async function native(){
 await ready;
 const index=h.json('tools/rework-weapon-layers-hd/index.json');
 const registry=global.MareReworkWeaponNativeHD.create(index,{makeCanvas:h.cv.createCanvas});
 const body=index.records.find(r=>r.id==='arm117-south-native-layers').basePack;
 const skin=body.pack.directions.south.layers.find(l=>l.id==='skin-arms-phase');
 const reg={slot:'gloves',item:145,
  skinFiles:Array.from({length:12},(_,f)=>'tools/rework-weapon-layers-hd/'+body.images[skin.frames[Math.min(f,7)]]),
  armSheets:Array.from({length:12},(_,f)=>{const path=registry.southArmProjection(f);return path?'tools/rework-weapon-layers-hd/'+path:null;})};
 const images=new Map();for(const file of new Set([...reg.skinFiles,...reg.armSheets].filter(Boolean)))images.set(file,await load(file));
 return {registry,reg,entry:{images},bank:h.json('tools/rework-combat-wardrobe/index.json').southPunchGloves};
}
const rgba=image=>{const c=h.cv.createCanvas(image.width,image.height);c.getContext('2d').drawImage(image,0,0);const p=c.getContext('2d').getImageData(0,0,c.width,c.height).data;c.width=1;return p;};

test('the twelve native hand masks protect actual fingers without taking the torso',async()=>{
 const {registry,reg,entry}=await native();
 const fingers=[[[252,360],[392,360]],[[289,250],[350,250]],[[276,300],[352,260]],[[275,270],[356,265]],
  [[290,260],[363,260]],[[287,267],[354,260]],[[288,250],[350,252]],[[295,285],[345,285]],
  [[283,316],[357,316]],[[279,322],[362,322]],[[260,346],[380,346]],[[250,355],[394,355]]];
 for(let f=0;f<12;f++){
  const masks=registry.technologySouthHandMasks(reg,f,entry);
  assert.equal(masks.length,2);
  for(let side=0;side<2;side++){
   const mask=masks[side],[x,y]=fingers[f][side];assert.equal(mask.length,640*640);
   assert.ok(mask[y*640+x]>=250,`${f}/${side}: native finger ownership`);
   for(const [u,v]of [[320,285],[320,300],[320,315],[320,250]])assert.equal(mask[v*640+u],0,`${f}/${side}: torso protection`);
  }
  if(f===8)assert.equal(masks[0][301*640+299],0,'exposed torso beside the recovering fist is not glove ownership');
 }
 assert.throws(()=>registry.technologySouthHandMasks({...reg,skinFiles:reg.skinFiles.map(()=>reg.skinFiles[0])},4,entry),/Unsigned/);
});

test('all ten South gloves retain original RGBA and fill only signed hand alpha across twelve poses',async()=>{
 const {registry,reg,entry,bank}=await native();let samples=0,filled=0;
 for(const item of IDs)for(let f=0;f<12;f++){
  const originals=await Promise.all(['right','left'].map(side=>load('tools/rework-combat-wardrobe/assets/'+bank.items[item][side][f].art+'.png')));
  const painted=registry.technologySouthGloveTiles({...reg,item},f,entry,originals),masks=registry.technologySouthHandMasks(reg,f,entry);
  for(let side=0;side<2;side++){
   assert.deepEqual([painted[side].width,painted[side].height],[640,640]);
   const before=rgba(originals[side]),after=rgba(painted[side]),mask=masks[side],palette=new Set();
   for(let i=0;i<before.length;i+=4)if(before[i+3]>=240)palette.add(before[i]+','+before[i+1]+','+before[i+2]);
   assert.ok(palette.size>50,`${item}/${f}/${side}: native material exists`);
   for(let p=0;p<mask.length;p++){
    const i=p*4;
    if(before[i+3]||!mask[p]){
     for(let c=0;c<4;c++)if(before[i+c]!==after[i+c])assert.fail(`${item}/${f}/${side}: changed original pixel ${p}/${c}`);
    }else{
     assert.equal(after[i+3],mask[p],`${item}/${f}/${side}: missing native alpha at ${p}`);
     if(mask[p]===255)assert.ok(palette.has(after[i]+','+after[i+1]+','+after[i+2]),`${item}/${f}/${side}: foreign material`);
     filled++;
    }
   }
   if(painted[side]!==originals[side])painted[side].width=1;samples++;
  }
 }
 assert.equal(samples,240);assert.ok(filled>10000,'the original donor has real hand gaps');
});
