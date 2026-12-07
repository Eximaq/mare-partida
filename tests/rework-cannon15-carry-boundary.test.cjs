'use strict';
const {test,before}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const ROOT=path.resolve(process.env.HD_PUBLISHED_ROOT||path.join(__dirname,'..'));
const ASSETS=path.resolve(process.env.HD_ASSET_ROOT||ROOT);
const {make,cv}=require('./rework-integration-support.cjs');
for(const file of ['player-rework-hair-anatomy-hd','player-rework-skin-hd','player-rework-female-head-palette-data',
 'player-rework-female-head-materials','player-rework-female-hair-parts-hd','player-rework-female-shared-appearance-hd',
 'player-rework-female-base-garment-hd','player-rework-female-body-skin-hd','player-rework-female-atomic-north-hd',
 'player-rework-female-atomic-weapon-hd','player-rework-female-signed-garment-hd','player-rework-female-shared-base-hd'])require(path.join(ROOT,file+'.js'));
const A=require(path.join(ROOT,'character-appearance.js')),world=require(path.join(ROOT,'paper-doll-96-lobby.js'));
const json=file=>JSON.parse(fs.readFileSync(path.join(ASSETS,file)));
const weapons=json('tools/paper-doll-96-v3/weapons.json'),baseIndex=json('tools/rework-base-hd/index.json');
const carryIndex=json('tools/rework-weapon-layers-hd/carry-binding-plan.json');
const Carry=require(path.join(ROOT,'player-rework-weapon-carry-hd.js'));
const baseline=require('./fixtures/cannon15-carry-main.json'),api=make();
const load=require('../tools/rework-hd-test-loader.cjs').create(ASSETS,ROOT);
const digest=canvas=>crypto.createHash('sha256').update(canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data).digest('hex');
const actor=row=>A.commit({classId:'cyborg',equipment:{weapon:{def:15}}},
 {gender:row.gender,skinColor:row.skinColor,hairColor:'black',eyeColor:'blue',hairStyle:'original',eyeStyle:'original'},()=>true);
const options=action=>({action,direction:'south',consumer:'world'});
before(async()=>{await api.ready;assert.equal(api.snapshot().state,'ready');});

for(const row of baseline.rows)test('W15 South '+row.gender+' '+row.skinColor+' '+row.action+' preserves every native main frame',async()=>{
 const player=actor(row),saved=JSON.stringify(player),pose=options(row.action),source=world.selectWorldHDOnly(api,weapons,player,pose);
 const native=source.femaleSharedBase?.source||source,clip=native.pack.directions.south.clip;
 assert(native.cannon15SavedPalette);assert.equal(clip.frames,row.action==='idle'?1:16);assert.equal(clip.fps,row.fps);
 assert.equal(native.item,15);assert.equal(native.plan.item,15);assert(native.plan.parts[0].joined15South);
 assert.deepEqual(source.omitted||[],[]);assert.deepEqual(source.unsupported||[],[]);
 const bundle=await api.prepareConfiguration([{player,options:pose}],{resolve:p=>({...p,source})});
 const canvas=cv.createCanvas(512,512),ctx=canvas.getContext('2d'),hashes=[];
 try{
  for(const frame of row.frames){
   ctx.clearRect(0,0,512,512);const info=bundle.drawNative(ctx,{...pose,progress:frame.progress});
   assert(info);assert.equal(info.width,512);assert.equal(info.height,512);
   if(row.gender==='feminino'){assert.equal(info.femaleHeadIdentity,true);assert(info.baseGarmentPixels>0);}
   const hash=digest(canvas);assert.equal(hash,frame.sha256,'state '+frame.state);hashes.push(hash);
  }
  if(row.action==='walk')assert(new Set(hashes).size>1,'walking must contain real motion');
  assert.equal(JSON.stringify(player),saved);
 }finally{bundle.release();canvas.width=1;}
});

async function carryFixture(){
 const player=actor({gender:'masculino',skinColor:'light'}),pose=options('idle'),source=api.select(player,pose);
 assert(source.cannon15SavedPalette&&source.plan.parts[0].joined15South);
 const native=Carry.create(baseIndex,carryIndex,{vendor:global.ReworkAccessoryVendor,makeCanvas:cv.createCanvas});
 const images=new Map(await Promise.all(native.requiredFiles(source).map(async file=>[file,await load(file)])));
 return {source,images};
}

// This unit simulation reproduces the two concrete Chromium158 samples that
// the real browser RED recorded at the original polygon's first vertex. It is
// complemented by the Chromium observer test, and is not browser evidence.
function chromiumQuantization(){
 const counts={clip:0,fill:0};
 const makeCanvas=(w,h)=>{
  const canvas=cv.createCanvas(w,h),ctx=canvas.getContext('2d');
  if(w!==640||h!==640)return canvas;
  const draw=ctx.drawImage.bind(ctx),clip=ctx.clip.bind(ctx),fill=ctx.fill.bind(ctx),
   save=ctx.save.bind(ctx),restore=ctx.restore.bind(ctx),stack=[];let clipped=false;
  ctx.save=(...args)=>{stack.push(clipped);return save(...args);};
  ctx.restore=(...args)=>{clipped=stack.pop()||false;return restore(...args);};
  ctx.clip=(...args)=>{clipped=true;return clip(...args);};
  ctx.drawImage=(...args)=>{
   const result=draw(...args);
   if(clipped){const sample=ctx.getImageData(255,343,1,1);sample.data[1]--;sample.data[2]--;ctx.putImageData(sample,255,343);counts.clip++;}
   return result;
  };
  ctx.fill=(...args)=>{
   const result=fill(...args),sample=ctx.getImageData(255,343,1,1);sample.data[3]=255;ctx.putImageData(sample,255,343);counts.fill++;return result;
  };
  return canvas;
 };
 return {makeCanvas,counts};
}

function directRender(source,images,makeCanvas=cv.createCanvas,appearanceAPI=global.MareAppearance96){
 const renderer=Carry.create(baseIndex,carryIndex,{vendor:global.ReworkAccessoryVendor,makeCanvas});
 const canvas=cv.createCanvas(512,512),planes=[],previous=global.MareHDPosition;
 // Observe the actual independent hardware/body planes produced by the carry
 // provider. The final raster still comes from its original drawing routine.
 global.MareHDPosition={active:true,bodyPlane(...args){return args.at(-1)();},
  layer(ctx,layer,image,args){ctx.drawImage(image,...args);},
  blit(ctx,slot,part,refs,image,args,sign,composite,body){
   if(body)planes.push({hardware:digest(image),body:digest(body)});
   ctx.drawImage(composite||image,...args);
  }};
 try{
  const info=renderer.render(canvas.getContext('2d'),source,images,{frame:0,appearance:source.colorAppearance,appearanceAPI});
  return {sha256:digest(canvas),planes,info};
 }finally{global.MareHDPosition=previous;canvas.width=1;}
}

test('W15 keeps its pixels and hardware/body ownership under the observed Chromium clip/fill quantization',async()=>{
 const {source,images}=await carryFixture(),control=directRender(source,images),quantized=chromiumQuantization();
 const actual=directRender(source,images,quantized.makeCanvas);
 assert.equal(actual.sha256,control.sha256);assert.deepEqual(actual.planes,control.planes);
 assert.equal(actual.planes.length,1);assert.deepEqual(quantized.counts,{clip:2,fill:1});
});

test('W15 carry preserves its native frame and ownership under the observed Chromium141 source-over sample',async()=>{
 const {source,images}=await carryFixture(),control=directRender(source,images),gear=images.get('tools/rework-weapon-layers-hd/'+source.plan.parts[0].joined15Sources[2]);
 let observed=0;
 const makeCanvas=(w,h)=>{
  const canvas=cv.createCanvas(w,h),ctx=canvas.getContext('2d');if(w!==640||h!==640)return canvas;
  const draw=ctx.drawImage.bind(ctx);
  ctx.drawImage=(im,...args)=>{
   const before=im===gear?[...ctx.getImageData(258,335,1,1).data]:null,result=draw(im,...args);
   if(before&&JSON.stringify(before)==='[252,174,122,255]'){
    const sample=ctx.getImageData(258,335,1,1);assert.deepEqual([...sample.data],[250,172,121,255]);
    sample.data.set([250,171,120,255]);ctx.putImageData(sample,258,335);observed++;
   }
   return result;
  };return canvas;
 };
 const actual=directRender(source,images,makeCanvas);
 assert.equal(observed,1);assert.equal(actual.sha256,control.sha256);assert.deepEqual(actual.planes,control.planes);
});

for(const point of [[255,343],[258,335]])for(const kind of ['body','shorts','gear','crop','declared-source','source-bone','palette'])test('W15 carry rejects altered '+kind+' at '+point+' before canonicalizing the contact',async()=>{
 const fixture=await carryFixture(),source=structuredClone(fixture.source),part=source.plan.parts[0],images=new Map(fixture.images);
 let changed,appearanceAPI=global.MareAppearance96;
 try{
  if(kind==='declared-source')part.source.sha256='0'.repeat(64);
  else if(kind==='source-bone')part.sourceBone['RIGHT ARM'].x+=.25;
  else if(kind==='palette')appearanceAPI={...appearanceAPI,skins:{...appearanceAPI.skins,light:{...appearanceAPI.skins.light,ramp:Array(5).fill('#010203')}}};
  else{
   const url=kind==='crop'?part.source.url:part.joined15Sources[{body:0,shorts:1,gear:2}[kind]],key='tools/rework-weapon-layers-hd/'+url;
   changed=cv.createCanvas(640,640);const ctx=changed.getContext('2d');ctx.drawImage(images.get(key),0,0);
    const sample=ctx.getImageData(...point,1,1);sample.data[0]^=64;sample.data[3]=255;ctx.putImageData(sample,...point);images.set(key,changed);
  }
  assert.throws(()=>directRender(source,images,cv.createCanvas,appearanceAPI),/W15 carry boundary|117 carry archive no longer matches|117 carry silhouette changed/);
 }finally{if(changed)changed.width=1;}
});
