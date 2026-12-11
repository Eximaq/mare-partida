'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createCanvas}=require('@napi-rs/canvas');
const {spawnSync}=require('node:child_process');
const path=require('node:path'),fs=require('node:fs');
const renderer=require('../pet-renderer.js');

// Independent hand-drawn fixture: two poses with a fixed ground anchor. The
// compact sheet stores only two 2x3 colored rectangles, preserving their offset.
function fixture(){
 const source=createCanvas(24,40),s=source.getContext('2d');
 const compact=createCanvas(8,5),c=compact.getContext('2d');
 c.fillStyle='#ff0000';c.fillRect(1,1,2,3);c.fillStyle='#0000ff';c.fillRect(5,1,2,3);
 for(let d=0;d<4;d++){
  s.fillStyle='#ff0000';s.fillRect(4,d*10+5,2,3);
  s.fillStyle='#0000ff';s.fillRect(12+6,d*10+4,2,3);
 }
 const clip=action=>({file:'sprites/gonbe-'+action+'.webp',frames:2,cols:2,rowsPerDirection:1,loop:action!=='gesture'});
 const manifest={animationRevision:3,fps:24,cell:[12,10],anchor:[6,9],directions:['south','north','east','west'],worldPixelScale:.5,
  pets:[{id:'gonbe',name:'Gonbe',nominalWorldHeight:16,clips:{idle:clip('idle'),move:clip('move'),gesture:clip('gesture')}}]};
 const packed=action=>({file:'assets/pets/hud/gonbe-'+action+'.webp',size:[8,5],rects:[[1,1,2,3],[5,1,2,3]],
  frames:Array.from({length:4},()=>[[0,4,5],[1,6,4]])});
 const hudManifest={version:1,pixelRatio:1,sourceAnimationRevision:3,pets:{gonbe:{idle:packed('idle'),move:packed('move'),gesture:packed('gesture')}}};
 const loads=[];
 const loadImage=async url=>{loads.push(url);return url.includes('/hud/')?compact:source;};
 return {source,compact,manifest,hudManifest,loads,loadImage};
}
function pixel(ctx,x,y){return [...ctx.getImageData(x,y,1,1).data];}

test('HUD reads the compact native atlas and preserves the pivot of both poses',async()=>{
 const f=fixture(),api=renderer.create(f);assert.equal(await api.prepare('gonbe'),true);
 assert.ok(f.loads.every(url=>url.startsWith('assets/pets/hud/')),'preview must decode the compact atlas');
 assert.equal(api.snapshot().decodedBytes,160,'8x5 RGBA atlas, with no full-sheet padding');
 const canvas=createCanvas(40,40),ctx=canvas.getContext('2d');
 api.drawPreview(ctx,'gonbe',{x:20,y:20,size:128,seconds:0,direction:'north'});
 assert.deepEqual(pixel(ctx,18,16),[255,0,0,255]);assert.deepEqual(pixel(ctx,18,19),[0,0,0,0]);
 ctx.clearRect(0,0,40,40);api.drawPreview(ctx,'gonbe',{x:20,y:20,size:128,seconds:1/24,direction:'west'});
 assert.deepEqual(pixel(ctx,20,15),[0,0,255,255]);assert.deepEqual(pixel(ctx,18,16),[0,0,0,0]);
});
test('compaction leaves gesture duration and its return to idle unchanged',async()=>{
 const f=fixture(),api=renderer.create(f);await api.prepare('gonbe',{gesture:true});
 const ctx=createCanvas(40,40).getContext('2d');
 api.drawPreview(ctx,'gonbe',{x:20,y:20,size:128,seconds:1/24,action:'gesture'});
 assert.deepEqual(pixel(ctx,20,15),[0,0,255,255]);
 ctx.clearRect(0,0,40,40);api.drawPreview(ctx,'gonbe',{x:20,y:20,size:128,seconds:2/24,action:'gesture'});
 assert.deepEqual(pixel(ctx,18,16),[255,0,0,255]);assert.equal(api.metadata('gonbe').gestureDuration,2/24);
});
async function fetched(status,value){
 const f=fixture(),requests=[];
 const api=renderer.create({loadImage:f.loadImage,fetch:async url=>{
  requests.push(url);
  if(url==='prototypes/pets-hd/manifest.json')return {ok:true,status:200,json:async()=>f.manifest};
  if(url==='assets/pets/hud/manifest.json')return {ok:status===200,status,json:async()=>value??f.hudManifest};
  throw Error('unexpected URL: '+url);
 }});
 return {...f,api,requests};
}
test('native preview falls back only when its compact manifest is absent',async()=>{
 for(const status of [404,410]){
  const f=await fetched(status);assert.equal(await f.api.prepare('gonbe'),true);
  assert.deepEqual(f.requests,['prototypes/pets-hd/manifest.json','assets/pets/hud/manifest.json']);
  assert.deepEqual(f.loads,['prototypes/pets-hd/sprites/gonbe-idle.webp']);
 }
});
test('a transient manifest failure does not decode the giant source sheet',async()=>{
 const f=await fetched(503);assert.equal(await f.api.prepare('gonbe'),false);
 assert.deepEqual(f.loads,[]);assert.equal(f.api.snapshot().hudAtlases,'failed');
});
test('a corrupt frame offset is rejected instead of drawing beyond the source cell',async()=>{
 const base=fixture(),bad=structuredClone(base.hudManifest);bad.pets.gonbe.idle.frames[0][0][1]=12;
 const f=await fetched(200,bad);assert.equal(await f.api.prepare('gonbe'),false);
 assert.deepEqual(f.loads,[]);
});
test('a compact image failure is visible and never triggers an original-sheet download',async()=>{
 const f=fixture(),requests=[];
 const api=renderer.create({...f,loadImage:async url=>{requests.push(url);throw Error('decoder failed');}});
 assert.equal(await api.prepare('gonbe'),false);assert.equal(api.snapshot().failed,1);
 assert.deepEqual(requests,['assets/pets/hud/gonbe-idle.webp']);
});
test('an explicit retry recovers a failed compact image and concurrent requests share the retry',async()=>{
 const f=fixture();let attempts=0;
 const api=renderer.create({...f,loadImage:async()=>{
  if(++attempts===1)throw Error('temporary decoder failure');
  return f.compact;
 }});
 assert.equal(await api.prepare('gonbe'),false);
 assert.deepEqual(await Promise.all([api.prepare('gonbe'),api.prepare('gonbe')]),[true,true]);
 assert.equal(attempts,2,'a repeated request retries once, without a duplicate concurrent decode');
 assert.equal(api.snapshot().failed,0);
 assert.equal(api.snapshot().ready,1);
});
test('a later preview request recovers a transient compact manifest failure',async()=>{
 const f=fixture();let manifests=0;
 const api=renderer.create({loadImage:f.loadImage,fetch:async url=>{
  if(url==='prototypes/pets-hd/manifest.json')return {ok:true,status:200,json:async()=>f.manifest};
  if(++manifests===1)return {ok:false,status:503};
  return {ok:true,status:200,json:async()=>f.hudManifest};
 }});
 assert.equal(await api.prepare('gonbe'),false);
 assert.equal(await api.prepare('gonbe'),true);
 assert.equal(manifests,2);
 assert.deepEqual(f.loads,['assets/pets/hud/gonbe-idle.webp']);
 assert.equal(api.snapshot().hudAtlases,'compact');
});
test('late previews cannot evict the currently selected atlas from the two-image cache',async()=>{
 const f=fixture(),ids=['gonbe','hattori','suu'],release={};
 const manifest=structuredClone(f.manifest),hudManifest=structuredClone(f.hudManifest);
 manifest.pets=ids.map(id=>{
  const pet=structuredClone(f.manifest.pets[0]);pet.id=id;
  for(const [action,clip]of Object.entries(pet.clips))clip.file='sprites/'+id+'-'+action+'.webp';
  hudManifest.pets[id]=structuredClone(f.hudManifest.pets.gonbe);
  for(const [action,clip]of Object.entries(hudManifest.pets[id]))clip.file='assets/pets/hud/'+id+'-'+action+'.webp';
  return pet;
 });
 const api=renderer.create({manifest,hudManifest,loadImage:url=>new Promise(resolve=>{release[url.split('/').pop().split('-')[0]]=resolve;})});
 const requests=ids.map(id=>api.prepare(id));
 release.suu(f.compact);await requests[2];
 assert.equal(api.drawPreview(createCanvas(40,40).getContext('2d'),'suu',{size:128}),true);
 release.hattori(f.compact);await requests[1];
 release.gonbe(f.compact);await requests[0];
 assert.equal(api.snapshot().ready,2);
 assert.equal(api.drawPreview(createCanvas(40,40).getContext('2d'),'suu',{size:128}),true,'completion of stale previews must not blank the active pet');
});
test('every shipped HUD frame reconstructs the approved native pixels',()=>{
 const run=spawnSync(process.platform==='win32'?'python':'python3',['tools/pack_pet_world.py','--profile','hud','--verify'],
  {cwd:path.join(__dirname,'..'),encoding:'utf8',maxBuffer:2*1024*1024});
 assert.equal(run.status,0,run.stderr||run.stdout);
 const report=JSON.parse(run.stdout);assert.equal(report.verifiedFrames,4468);
 assert.equal(report.pixelRatio,1);assert.ok(report.allDecodedBytes<100*1024*1024,'all HUD atlases must fit below 100 MiB');
 const pack=JSON.parse(fs.readFileSync(path.join(__dirname,'../assets/pets/hud/manifest.json')));
 assert.equal(Object.keys(pack.pets).length,10);
});
