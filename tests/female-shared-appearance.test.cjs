const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const canvas=require('@napi-rs/canvas');
const ROOT=path.resolve(__dirname,'..');
vm.runInThisContext(fs.readFileSync(path.join(ROOT,'tools/rework-accessories/vendor.js'),'utf8'));
for(const [name,file] of Object.entries({
 MareAppearance96:'tools/paper-doll-96-v3/appearance.js',MareNativeSkinHD:'player-rework-skin-hd.js',
 MareCharacterAppearance:'character-appearance.js',MareHeadgear:'headgear-visibility.js',
 MareReworkEyeStylesHD:'player-rework-eye-styles-hd.js',MareReworkBaseHD:'player-rework-base-hd.js',
 MareReworkModularOutfitsHD:'player-rework-modular-outfits-hd.js',MareFemaleNamedHairHD:'player-rework-female-named-hair-hd.js',
 MareFemaleHeadPaletteV3:'player-rework-female-head-materials.js',MareFemaleHairPartsV3:'player-rework-female-hair-parts-hd.js'
}))global[name]=require(path.join(ROOT,file));
const read=file=>JSON.parse(fs.readFileSync(path.join(ROOT,file)));
const dependencies={baseIndex:read('tools/rework-base-hd/index.json'),heads:read('tools/rework-accessories/head-layer-index.json'),
 ownership:read('tools/rework-accessories/female-original-face-ownership.json'),partsIndex:read('tools/rework-female-shared-base/hair-parts-index.json'),makeCanvas:canvas.createCanvas};
const factory=require('../player-rework-female-shared-appearance-hd.js');
const appearance=factory.create(dependencies),load=require('../tools/rework-hd-test-loader.cjs').create(ROOT),cache=new Map();
const directions=['south','west','east','north'];
const rgba=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data;
const occupied=c=>rgba(c).some((v,i)=>i%4===3&&v>0);
async function compose(direction,look){
 const resolved=appearance.resolve(direction,look),images=new Map();
 for(const file of appearance.requiredFiles(resolved)){
  if(!cache.has(file))cache.set(file,await load(file));
  images.set(file,cache.get(file));
 }
 return {resolved,parts:appearance.composeParts(resolved,images)};
}

test('female appearance waits for the existing palette loader without poisoning startup',()=>{
 const saved=global.MareAppearance96;delete global.MareAppearance96;
 try{
  const pending=factory.create(dependencies);
  assert.equal(pending.resolve('south',{hair:'long'}),null);
  global.MareAppearance96=saved;
  assert.ok(pending.resolve('south',{hair:'long'}));
 }finally{global.MareAppearance96=saved;}
});

test('registered headgear keeps the selected hairstyle and its authored occlusion policy',async()=>{
 for(const direction of directions)for(const head of [19,129,164]){
  const look={hair:'long',hairColor:'pink',skin:'dark',eyeColor:'green',head},before=JSON.stringify(look);
  const {resolved,parts}=await compose(direction,look);
  assert.equal(resolved.recipe.gearRecord.item,head);
  const policy=global.MareHeadgear.resolve(head);
  // Historical full-coverage helmets have no per-hair recipe. Their shared
  // catalog policy hides all hair; partial hats/accessories keep its style.
  assert.equal(resolved.recipe.style,policy.hideHair?'none':'long');
  if(!policy.hideHair)assert.equal(resolved.recipe.gearRecord.headgearPolicy.mode,policy.hairHideMode);
  assert.ok(occupied(parts.faceNeck),'the registered helmet and female face must render');
  assert.equal(JSON.stringify(look),before,'the saved look is immutable');
  const restored=appearance.resolve(direction,{...look,head:undefined});
  assert.equal(restored.recipe.style,'long');
  assert.equal(restored.recipe.gearRecord,undefined);
 }
 assert.throws(()=>appearance.resolve('south',{hair:'long',head:999999}),/Missing registered female helmet/);
});

test('side views retain every authored part of ponytail, wavy, spiky and long female hair',async()=>{
 for(const direction of ['west','east'])for(const hair of ['ponytail','wavy','spiky','long']){
  const {parts}=await compose(direction,{hair,hairColor:'original',skin:'original'});
  const row=dependencies.partsIndex.records.find(r=>r.style===hair&&r.direction===direction);
  assert.deepEqual(new Set(parts.sourceLayers.map(l=>l.id)),new Set(row.hairLayers.map(l=>l.id)));
  for(const id of row.missingLayerIDs)assert.ok(parts.sourceLayers.some(l=>l.id===id&&l.restoredFromCatalog));
  assert.equal(parts.registration.newGeometricAdjustment,false);
  assert.equal(parts.registration.translationOnly,true);
  assert.ok(occupied(parts.hairFront)||occupied(parts.hairRear));
 }
});

test('partial hats and non-occluding accessories retain the authored rear hair parts',async()=>{
 for(const direction of ['west','east'])for(const hair of ['ponytail','wavy','spiky','long'])for(const head of [129,164,178]){
  const {parts}=await compose(direction,{hair,head,hairColor:'blue',skin:'light'});
  const row=dependencies.partsIndex.records.find(r=>r.style===hair&&r.direction===direction);
  assert.deepEqual(new Set((parts.sourceLayers||[]).map(l=>l.id)),new Set(row.hairLayers.map(l=>l.id)),direction+'/'+hair+'/'+head);
  if(row.hairLayers.some(l=>l.slot==='underArms'||l.depth<0))assert.ok(occupied(parts.hairRear),direction+'/'+hair+'/'+head+' must retain its rear tail/tips');
  else assert.ok(occupied(parts.hairFront),direction+'/'+hair+'/'+head+' must retain its visible hair tips');
 }
});

test('neck corrections preserve full-helmet pixels at native head depth behind foreground weapons',async()=>{
 const native=global.MareFemaleNamedHairHD.create(dependencies.heads,dependencies.ownership,{baseRegistry:global.MareReworkBaseHD.create(dependencies.baseIndex),makeCanvas:canvas.createCanvas});
 for(const direction of directions)for(const head of [19,136]){
  const {resolved,parts}=await compose(direction,{hair:'long',head,hairColor:'blue',skin:'light'});
  const r=resolved.recipe,g=r.gearRecord,a=g.adjustmentRecord.adjustment,prior=g.headgearPolicy?.headAdjustment||{};
  assert.equal(r.gearPolicy,'source-alpha-only');
  const layer=g.layers.find(l=>l.id===g.headgearPolicy.gearId),sha=r.ownHelmetSource?.source.source||layer.source;
  const neck=resolved.source.pack.directions[direction].rest.NECK;
  const dx=Math.round((neck.x-g.rest.NECK.x+(a.gearX||0)+(prior.x||0))*4),dy=Math.round((neck.y-g.rest.NECK.y+(a.gearY||0)+(prior.y||0))*4);
  const gear=canvas.createCanvas(512,512),combined=canvas.createCanvas(512,512);
  gear.getContext('2d').drawImage(cache.get('tools/rework-accessories/assets/'+sha+'.png'),dx,dy);
  for(const key of ['hairRear','faceNeck','hairFront'])combined.getContext('2d').drawImage(parts[key],0,0);
  const raw=rgba(gear),before=rgba(native.compose(resolved.source,r,cache)),after=rgba(combined),headDepth=rgba(parts.faceNeck);
  let owned=0;
  for(let i=0;i<raw.length;i+=4)if(raw[i+3]===255&&[0,1,2,3].every(k=>raw[i+k]===before[i+k])){
   owned++;
   assert.deepEqual(after.subarray(i,i+4),raw.subarray(i,i+4),direction+'/'+head+' source helmet pixel '+i/4);
   assert.deepEqual(headDepth.subarray(i,i+4),raw.subarray(i,i+4),direction+'/'+head+' helmet must remain behind native weapon foreground');
  }
  assert.ok(owned>0,'must compare actual visible helmet ownership');
 }
});

test('all skin palettes change the female face and neck while preserving separate hair RGBA',async()=>{
 for(const direction of directions){
  const original=await compose(direction,{hair:'bob',hairColor:'pink',skin:'original'});
  for(const skin of Object.keys(global.MareCharacterAppearance.skins)){
   const colored=await compose(direction,{hair:'bob',hairColor:'pink',skin});
   assert.deepEqual(rgba(colored.parts.hairFront),rgba(original.parts.hairFront),direction+'/'+skin+'/front');
   assert.deepEqual(rgba(colored.parts.hairRear),rgba(original.parts.hairRear),direction+'/'+skin+'/rear');
   const a=rgba(original.parts.faceNeck),b=rgba(colored.parts.faceNeck);
   let changed=0;
   for(let i=0;i<a.length;i+=4){assert.equal(a[i+3],b[i+3],'skin changes cannot alter head geometry');if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2])changed++;}
   assert.ok(changed>0,direction+'/'+skin+' must recolor visible face/neck skin');
  }
 }
});

test('hair dye reaches the original facial fringe while leaving neck skin unchanged',async()=>{
 const original=await compose('south',{hair:'original',skin:'light',hairColor:'brown'});
 const blue=await compose('south',{hair:'original',skin:'light',hairColor:'blue'});
 const pixel=(data,x,y)=>[...data.subarray((y*512+x)*4,(y*512+x)*4+4)];
 const a=rgba(original.parts.faceNeck),b=rgba(blue.parts.faceNeck);
 const fringe=pixel(b,260,110),ramp=global.MareCharacterAppearance.hairs.blue.ramp.map(hex=>parseInt(hex.slice(1),16));
 assert.ok(ramp.includes((fringe[0]<<16)|(fringe[1]<<8)|fringe[2]),'registered fringe must follow the selected hair palette');
 assert.notDeepEqual(pixel(a,260,110),fringe);
 assert.equal(pixel(a,256,166)[3],255,'registered neck witness must be visible');
 assert.deepEqual(pixel(a,256,166),pixel(b,256,166),'hair dye must never recolor neck skin');
});

test('eye colors affect only the registered iris and never the neck or hair',async()=>{
 for(const direction of directions){
  const original=await compose(direction,{hair:'bob',skin:'light',eyeColor:'brown'});
  const iris=dependencies.ownership.directions[direction].attackLayers.find(l=>l.id==='iris');
  const mask=canvas.createCanvas(512,512);mask.getContext('2d').drawImage(await load('tools/rework-base-hd/assets/'+iris.source+'.png'),-64,-64);
  const support=rgba(mask),a=rgba(original.parts.faceNeck);
  for(const eyeColor of ['blue','green','violet']){
   const colored=await compose(direction,{hair:'bob',skin:'light',eyeColor}),b=rgba(colored.parts.faceNeck);let changed=0;
   assert.deepEqual(rgba(colored.parts.hairFront),rgba(original.parts.hairFront));
   assert.deepEqual(rgba(colored.parts.hairRear),rgba(original.parts.hairRear));
   for(let i=0;i<a.length;i+=4){
    assert.equal(a[i+3],b[i+3]);
    if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]){assert.ok(support[i+3],'eye pigment escaped its registered iris');changed++;}
   }
   assert.equal(changed>0,direction!=='north');
  }
 }
});
