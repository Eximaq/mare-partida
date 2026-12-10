'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),zlib=require('node:zlib');
const ROOT=path.resolve(process.env.HD_PUBLISHED_ROOT||path.join(__dirname,'..')),from=f=>require(path.join(ROOT,f));
global.MareHDPosition=from('hd-position.js');const{make,cv}=require('./rework-integration-support.cjs');
for(const name of ['player-rework-hair-anatomy-hd.js','player-rework-skin-hd.js','player-rework-sword0-checkpoint.js','player-rework-female-head-palette-data.js','player-rework-female-head-materials.js','player-rework-female-hair-parts-hd.js','player-rework-female-shared-appearance-hd.js','player-rework-female-base-garment-hd.js','player-rework-female-body-skin-hd.js','player-rework-female-atomic-north-hd.js','player-rework-female-atomic-weapon-hd.js','player-rework-female-signed-garment-hd.js','player-rework-female-shared-base-hd.js'])from(name);
const world=from('paper-doll-96-lobby.js'),weapons=from('tools/paper-doll-96-v3/weapons.json'),loader=require('../tools/rework-hd-test-loader.cjs').create(ROOT);
const read=f=>{const p=[path.join(ROOT,f),path.join(ROOT,'dist',f)].find(p=>fs.existsSync(p)||fs.existsSync(p+'.gz'));if(!p)throw Error('Missing '+f);return JSON.parse(fs.existsSync(p)?fs.readFileSync(p):zlib.gunzipSync(fs.readFileSync(p+'.gz')));};
test('North boot148 encloses the drawn calf and heel while preserving the exposed shin and shared body',async()=>{
 const api=make({fetchJSON:async f=>read(f),loadImage:p=>fs.existsSync(path.join(ROOT,'dist',p))&&!fs.existsSync(path.join(ROOT,p))?cv.loadImage(path.join(ROOT,'dist',p)):loader(p)});
 await api.ready;await api.warmSwordCheckpoint();const manifest=read('hd-position-approved.json'),failures=[],male=[];
 async function prepare(gender,boots){
  const equipment={coat:{def:144},gloves:{def:145},legs:{def:147},weapon:{def:12},...(boots?{boots:{def:148}}:{})};
  const player={classId:'rogue',equipment,appearance96:global.MareCharacterAppearance.normalize({gender,hairStyle:'original',skinColor:'light'})},options={consumer:'world',action:'attack-daggers',direction:'north'},source=world.selectWorldHDOnly(api,weapons,player,options);assert(source);if(gender==='feminino')assert(source.femaleSharedBase);
  const bundle=await api.prepareConfiguration([{player,options}],{inspectPositions:true,resolve:()=>({player,options,source})}),view=bundle.positionView(options);assert.deepEqual(view.set(manifest,false),[]);return{bundle,view,source};
 }
 for(const gender of ['masculino','feminino']){
  const q=await prepare(gender,true),bare=await prepare(gender,false);
  try{for(const frame of [0,4,7]){
   const out=q.view.frame(frame),original=bare.view.frame(frame),p=out.info.pivot,w=out.canvas.width,h=out.canvas.height;assert.deepEqual(original.info.pivot,p);
   const data=out.canvas.getContext('2d').getImageData(0,0,w,h).data,skin=original.canvas.getContext('2d').getImageData(0,0,w,h).data;
   assert.deepEqual(data.subarray(0,(p.y-90)*w*4),skin.subarray(0,(p.y-90)*w*4),'the boot must preserve the exposed shin and upper scene');
   for(const[dx,dy]of[[-57,-8],[55,-8],[-48,-59]]){const at=((p.y+dy)*w+p.x+dx)*4;assert.equal(skin[at+3],255,'fixture must be original visible anatomy');if(data[at+3]!==0)failures.push({gender,frame,point:[dx,dy],rgba:Array.from(data.subarray(at,at+4))});}
   const lower=Buffer.from(data.subarray((p.y-160)*w*4));if(gender==='masculino')male.push(lower);else assert.deepEqual(lower,male[[0,4,7].indexOf(frame)]);
   const target=q.view.targets.find(t=>t.slot==='boots'&&t.part==='sole-front');assert(target);
  }}finally{q.bundle.release();bare.bundle.release();await new Promise(r=>setImmediate(r));global.gc?.();}
 }
 assert.deepEqual(failures,[],'body remains outside the boot: '+JSON.stringify(failures));
});
