'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const runtime=fs.readFileSync(require.resolve('../sprite-combat-v2.js'),'utf8');
const source='assets/sprites-combat-v2/probe/idle-south.png';
const packed='assets/sprites-combat-v2/packed/probe.webp';
const clip=(image=source,extra={})=>({image,size:8,frames:2,fps:4,loop:true,anchor:[4,7],bounds:[[2,2,6,7],[1,1,6,7]],...extra});
const actor=clips=>({legacyHeight:10,worldHeight:10,monster:true,clips:{idle:{south:clip()},...clips}});
const atlas=(image=packed)=>({image,width:6,height:4,rects:[[0,0,2,3,2,4],[2,0,3,4,1,3]]});
function fixture({actors={probe:actor()},mapping={[source]:atlas()},textures={[packed]:[6,4],[source]:[16,8]},decodeFailure=null,bitmapFailure=null,scriptURL=null,bitmapSupport=true}={}){
 let now=10_000;
 const loads=[],decodes=[],draws=[],events={},bitmaps=[],closed=[],copies=[],cells=[],readyEvents=[];
 class Texture{
  constructor(){this.listeners={};this.complete=false;}
  addEventListener(name,fn){this.listeners[name]=fn;}
  set src(url){this.url=url;loads.push(this);const key=url.startsWith('https:')?new URL(url).pathname.replace(/^\/game\//,''):url,size=textures[key]||[0,0];this.naturalWidth=size[0];this.naturalHeight=size[1];this.complete=true;}
  decode(){decodes.push(this.url);return decodeFailure?.(this,decodes.length)?Promise.reject(Error('decode failed')):Promise.resolve();}
 }
 class CellCanvas{
  constructor(width,height){this.width=width;this.height=height;cells.push(this);}
  getContext(){return {drawImage:(im,...args)=>{this.url=im.url;copies.push({image:im.url,args});}};}
 }
 const context=vm.createContext({MareSpriteCombatV2Data:actors,MareSpriteAtlasData:mapping,Image:Texture,URL,Event:class{constructor(type){this.type=type;}},document:scriptURL?{currentScript:{src:scriptURL}}:undefined,Date:{now:()=>now},console:{error(){}},addEventListener(name,fn){events[name]=fn;},dispatchEvent(event){readyEvents.push(event.type);events[event.type]?.(event);},...(bitmapSupport?{
  OffscreenCanvas:CellCanvas,
  createImageBitmap:async(im,options)=>{
   bitmaps.push({image:im.url,options});
   if(bitmapFailure?.(im,bitmaps.length))throw Error('bitmap failed');
   return {url:im.url,width:im.naturalWidth,height:im.naturalHeight,close(){closed.push(im.url);}};
  }
 }:{})});
 context.window=context;
 vm.runInContext(runtime,context,{filename:'sprite-combat-v2.js'});
 const canvas={imageSmoothingEnabled:true,save(){},restore(){},drawImage(image,...args){draws.push({image:image.url,args});}};
 return {api:context.MareSpriteCombatV2,context,loads,decodes,draws,canvas,events,bitmaps,closed,copies,cells,readyEvents,setTime:value=>{now=value;}};
}

// Chromium premultiplies a WebP Image differently from PNG at translucent edges;
// a bitmap decoded without premultiplication and a full native cell preserve both edges and sampling.
test('packed rendering waits for exact bitmap decode and restores one reusable native cell',async()=>{
 const f=fixture();
 assert.equal(f.api.status('probe','idle','front'),'loading');
 assert.equal(await f.api.prepare('probe'),true);
 assert.equal(f.bitmaps.length,1);
 assert.deepEqual({...f.bitmaps[0].options},{premultiplyAlpha:'none',colorSpaceConversion:'none'});
 assert.equal(f.api.draw(f.canvas,'probe',20,30,{time:0}),true);
 assert.deepEqual(f.copies,[{image:packed,args:[0,0,2,3,2,4,2,3]}]);
 assert.deepEqual(f.draws[0],{image:packed,args:[0,0,8,8,12,16,16,16]});
 f.api.draw(f.canvas,'probe',20,30,{time:0});
 assert.equal(f.copies.length,1,'repeated draws reuse the restored frame');
});

// Portraits repaint on this event rather than on the world's animation loop.
test('a packed portrait receives one ready event only after its bitmap can draw',async()=>{
 const f=fixture(),painted=[];
 f.context.addEventListener('mare-zoan-sprite-ready',()=>painted.push(f.api.draw(f.canvas,'probe',20,30)));
 assert.equal(f.api.status('probe','idle','front'),'loading');
 f.loads[0].listeners.load();
 assert.equal(await f.api.prepare('probe'),true);
 assert.deepEqual(painted,[true],'the repaint event must reach a fully drawable bitmap');
 assert.equal(await f.api.prepare('probe'),true);
 assert.deepEqual(painted,[true],'shared decode reuse must not schedule repeated portrait repaints');
});

test('unavailable bitmap decoding uses the original PNG cell without requesting a lossy fallback',()=>{
 const f=fixture({bitmapSupport:false});
 assert.equal(f.api.draw(f.canvas,'probe',20,30,{time:.25}),true);
 assert.deepEqual(f.loads.map(im=>im.url),[source]);
 assert.deepEqual(f.draws[0],{image:source,args:[8,0,8,8,12,16,16,16]});
});

test('restored native cells have a bounded cache separate from shared textures',async()=>{
 const timing=clip(source,{size:512,frames:32});
 const record={image:packed,width:2048,height:2048,rects:Array.from({length:32},(_,i)=>[i*4,0,2,3,2,4])};
 const f=fixture({actors:{probe:actor({idle:{south:timing}})},mapping:{[source]:record},textures:{[packed]:[2048,2048]}});
 assert.equal(await f.api.prepare('probe'),true);
 for(let frame=0;frame<32;frame++)assert.equal(f.api.draw(f.canvas,'probe',20,30,{time:frame/4}),true);
 assert.equal(f.copies.length,32);
 assert.ok(f.cells.reduce((sum,cell)=>sum+cell.width*cell.height*4,0)<=16*1024*1024);
 f.api.draw(f.canvas,'probe',20,30,{time:31/4});
 assert.equal(f.copies.length,32,'the active restored frame remains cached');
 f.api.draw(f.canvas,'probe',20,30,{time:0});
 assert.equal(f.copies.length,33,'old restored pixels are rebuilt without downloading or decoding the texture again');
 assert.equal(f.loads.length,1);
 assert.equal(f.bitmaps.length,1);
});

// A wrong crop offset or rounding it independently would move the feet and resample pixels.
test('trimmed WebP frames retain the original cell origin, scale and foot pivot',async()=>{
 const f=fixture();
 assert.equal(await f.api.prepare('probe'),true);
 assert.equal(f.api.draw(f.canvas,'probe',20,30,{time:0}),true);
 assert.deepEqual(f.draws[0],{image:packed,args:[0,0,8,8,12,16,16,16]});
 assert.deepEqual(f.copies[0],{image:packed,args:[0,0,2,3,2,4,2,3]});
 assert.equal(f.api.draw(f.canvas,'probe',20,30,{time:.25}),true);
 assert.deepEqual(f.draws[1],{image:packed,args:[0,0,8,8,12,16,16,16]});
 assert.deepEqual(f.copies[1],{image:packed,args:[2,0,3,4,1,3,3,4]});
 f.api.draw(f.canvas,'probe',20,30,{time:.25,height:7});
 // Original cell: round(8*7/5)=11 px; left=round(20-11/2)=15; top=round(30-7*7/5)=20.
 assert.deepEqual(f.draws[2],{image:packed,args:[0,0,8,8,15,20,11,11]},'the restored cell uses the exact original transform');
 assert.equal(f.canvas.imageSmoothingEnabled,false);
 assert.deepEqual(f.loads.map(x=>x.url),[packed]);
});

// Aliases, different actions and concurrent prepares must not decode a shared page repeatedly.
test('concurrent preparation shares one texture and one decode across clips and actor aliases',async()=>{
 const walk='assets/sprites-combat-v2/probe/walk-south.png',a=actor({walk:{south:clip(walk)}});
 const f=fixture({actors:{probe:a,alias:a},mapping:{[source]:atlas(),[walk]:atlas()}});
 assert.deepEqual(await Promise.all([f.api.prepare('probe'),f.api.prepare('alias')]),[true,true]);
 assert.deepEqual(f.loads.map(x=>x.url),[packed]);
 assert.deepEqual(f.decodes,[packed]);
 assert.equal(f.bitmaps.length,1);
 assert.equal(f.api.status('probe','walk','front'),'ready');
});

// Bad atlas metadata cannot silently fall back to an excluded legacy file or read another frame.
test('malformed or out-of-bounds atlas records fail before loading a texture',()=>{
 for(const bad of [
  {...atlas(),rects:[[0,0,2,3,2,4]]},
  {...atlas(),rects:[[5,0,2,3,2,4],[2,0,3,4,1,3]]},
  {...atlas(),rects:[[0,0,2,3,7,4],[2,0,3,4,1,3]]},
  {...atlas(),rects:[[0,0,2,3,-1,4],[2,0,3,4,1,3]]},
  {...atlas(),image:'https://invalid.example/sprite.webp'},
  {...atlas(),width:0},
  {...atlas(),width:4097},
  {...atlas(),height:4097}
 ]){
  const f=fixture({mapping:{[source]:bad}});
  assert.equal(f.api.status('probe','idle','front'),'failed');
  assert.equal(f.loads.length,0);
  assert.equal(f.api.diagnostics().at(-1).code,'invalid-atlas-metadata');
 }
});

// Packing may select rectangles; it must never change the combat contact, bounded Hurt or loop clocks.
test('atlas lookup preserves contact, Hurt and loop frame selection',async()=>{
 const timing=clip(source,{frames:4,fps:8,impact_frame:2,loop_start:1,loop_end:3});
 const record={image:packed,width:6,height:4,rects:[...atlas().rects,...atlas().rects]};
 const f=fixture({actors:{probe:actor({idle:{south:timing},attack:{south:timing},hurt:{south:{...timing,loop:false,playback_start:1,playback_frames:2,playback_seconds:.18}}})},mapping:{[source]:record}});
 assert.equal(await f.api.prepare('probe'),true);
 assert.equal(f.api.frameAt(timing,{progress:.3,hitRatio:.3}),2);
 assert.equal(f.api.frameAt(timing,{time:3/8}),1);
 assert.equal(f.api.frameAt(f.api.resolve('probe','hurt','front').clip,{progress:1}),2);
 assert.equal(f.api.draw(f.canvas,'probe',20,30,{action:'attack',progress:.3,hitRatio:.3}),true);
 assert.deepEqual(f.copies[0].args.slice(0,4),[0,0,2,3]);
 assert.equal(timing.frames,4);
 assert.equal(timing.fps,8);
 assert.equal(timing.impact_frame,2);
});

// A default warmup used to request all directions and specials for every visible actor.
test('preload warms the current facing and an explicit action without loading the whole actor',()=>{
 const clips={},mapping={},textures={};
 for(const action of ['idle','walk','attack','hurt','special']){
  clips[action]={};
  for(const direction of ['south','north','east','west']){
   const p=`assets/sprites-combat-v2/probe/${action}-${direction}.png`,webp=`assets/sprites-combat-v2/packed/${action}-${direction}.webp`;
   clips[action][direction]=clip(p);mapping[p]=atlas(webp);textures[webp]=[6,4];textures[p]=[16,8];
  }
 }
 const f=fixture({actors:{probe:{...actor(clips),directionalHurt:true}},mapping,textures});
 f.api.preload('probe');
 assert.deepEqual(f.loads.map(x=>x.url).sort(),['idle','walk','attack','hurt'].map(a=>`assets/sprites-combat-v2/packed/${a}-south.webp`).sort());
 f.api.preload('probe',{direction:'left',action:'walk'});
 assert.equal(f.loads.at(-1).url,'assets/sprites-combat-v2/packed/walk-west.webp');
 assert.equal(f.loads.length,5);
});

// The cache must release cold decoded pages while repeated draws retain the active texture.
test('decoded texture budget evicts cold pages and retains a recently drawn actor',async()=>{
 const actors={},mapping={},textures={};
 for(let i=0;i<7;i++){
  const p=`assets/sprites-combat-v2/probe/idle-${i}.png`,webp=`assets/sprites-combat-v2/packed/page-${i}.webp`;
  actors['p'+i]=actor({idle:{south:clip(p)}});mapping[p]={...atlas(webp),width:2048,height:2048};textures[webp]=[2048,2048];textures[p]=[16,8];
 }
 const f=fixture({actors,mapping,textures});
 assert.equal(await f.api.prepare('p0'),true);
 for(let i=0;i<7;i++){
  f.setTime(10_000+i*3_000);
  f.api.draw(f.canvas,'p0',20,30);
  assert.equal(await f.api.prepare('p'+i),true);
 }
 assert.equal(f.loads.filter(x=>x.url.endsWith('/page-0.webp')).length,1,'the active texture survives pressure');
 f.api.status('p1','idle','front');
 assert.equal(f.loads.filter(x=>x.url.endsWith('/page-1.webp')).length,2,'a cold decoded page is released and reloaded on demand');
 assert.ok(f.closed.includes('assets/sprites-combat-v2/packed/page-1.webp'),'eviction closes the old bitmap');
 assert.ok(!f.closed.includes('assets/sprites-combat-v2/packed/page-0.webp'),'a currently drawn bitmap is never closed');
});

test('texture accounting includes both the decoded image and its exact bitmap',async()=>{
 const actors={},mapping={},textures={};
 for(let i=0;i<3;i++){
  const p=`assets/sprites-combat-v2/probe/idle-${i}.png`,webp=`assets/sprites-combat-v2/packed/page-${i}.webp`;
  actors['p'+i]=actor({idle:{south:clip(p)}});mapping[p]={...atlas(webp),width:2048,height:2048};textures[webp]=[2048,2048];
 }
 const f=fixture({actors,mapping,textures});
 for(let i=0;i<3;i++){
  f.setTime(10_000+i*3_000);
  assert.equal(await f.api.prepare('p'+i),true);
 }
 // Three 16 MiB Images alone fit under 64 MiB; with their bitmaps the oldest pair must leave.
 assert.deepEqual(f.closed,['assets/sprites-combat-v2/packed/page-0.webp']);
 assert.equal(await f.api.prepare('p0'),true);
 assert.equal(f.loads.filter(im=>im.url.endsWith('/page-0.webp')).length,2);
});

// A decode failure must use the existing bounded retry clock instead of poisoning the shared promise forever.
test('shared atlas decode recovers through the existing retry backoff',async()=>{
 const f=fixture({decodeFailure:(_image,attempt)=>attempt===1});
 assert.equal(await f.api.prepare('probe'),false);
 f.setTime(10_999);
 assert.equal(await f.api.prepare('probe'),false);
 assert.equal(f.loads.length,1);
 f.setTime(11_000);
 assert.equal(await f.api.prepare('probe'),true);
 assert.equal(f.loads.length,2);
 assert.equal(f.decodes.length,2);
});

// Valid dimensions alone must not reset the failure history before decoding succeeds.
for(const failure of ['decodeFailure','bitmapFailure'])test(`persistent ${failure} exhausts its retry budget until connectivity returns`,async()=>{
 let broken=true;
 const f=fixture({[failure]:()=>broken});
 for(const [now,attempts] of [[10_000,1],[10_999,1],[11_000,2],[12_999,2],[13_000,3],[73_000,3]]){
  f.setTime(now);
  assert.equal(await f.api.prepare('probe'),false);
  assert.equal(f.loads.length,attempts,`retry count at ${now}`);
  assert.equal(f.decodes.length,attempts,`decode count at ${now}`);
 }
 broken=false;
 f.events.online();
 assert.equal(await f.api.prepare('probe'),true);
 assert.equal(f.loads.length,4,'only reconnection starts a fresh retry budget');
 assert.equal(f.api.status('probe','idle','front'),'ready');
 assert.ok(f.loads.every(im=>im.url===packed),'transient bitmap errors never switch to giant source sheets');
});

// Evicting an image may release its memory, but must not restart a broken URL's attempts.
test('cache pressure cannot restart exhausted texture requests',()=>{
 const actors={},mapping={};
 for(let i=0;i<130;i++){
  const p=`assets/sprites-combat-v2/probe/idle-${i}.png`;
  actors['p'+i]=actor({idle:{south:clip(p)}});
  mapping[p]=atlas(`assets/sprites-combat-v2/packed/page-${i}.webp`);
 }
 const f=fixture({actors,mapping,textures:{}});
 for(const now of [10_000,11_000,13_000]){
  f.setTime(now);
  assert.equal(f.api.status('p0','idle','front'),'failed');
 }
 for(let i=1;i<130;i++){
  f.setTime(13_000+i*3_000);
  assert.equal(f.api.status('p'+i,'idle','front'),'failed');
 }
 assert.equal(f.api.status('p0','idle','front'),'failed');
 assert.equal(f.loads.filter(im=>im.url.endsWith('/page-0.webp')).length,3);
});

test('source PNG cells remain available for development without a packed manifest',()=>{
 const f=fixture({mapping:{}});
 assert.equal(f.api.draw(f.canvas,'probe',20,30,{time:.25}),true);
 assert.deepEqual(f.draws[0],{image:source,args:[8,0,8,8,12,16,16,16]});
});

// Another actor changing its pixels must not invalidate an unchanged content-addressed texture.
test('hashed WebP URLs remain stable across builds while source PNG URLs keep their revision',async()=>{
 const hash='assets/sprites-combat-v2/packed/probe-0123456789abcdef01234567.webp',packedURLs=[],sourceURLs=[];
 for(const version of ['build-one','build-two']){
  const scriptURL=`https://game.example/game/sprite-combat-v2.js?v=${version}`;
  const f=fixture({mapping:{[source]:atlas(hash)},textures:{[hash]:[6,4]},scriptURL});
  assert.equal(await f.api.prepare('probe'),true);
  assert.equal(f.api.status('probe','idle','front'),'ready');packedURLs.push(f.loads[0].url);
  const legacy=fixture({mapping:{},scriptURL});
  assert.equal(legacy.api.status('probe','idle','front'),'ready');sourceURLs.push(legacy.loads[0].url);
 }
 assert.deepEqual(packedURLs,Array(2).fill('https://game.example/game/'+hash));
 assert.equal(new URL(sourceURLs[0]).searchParams.get('revision'),'build-one');
 assert.equal(new URL(sourceURLs[1]).searchParams.get('revision'),'build-two');
});

// These lossless fixtures include transparent margins and half-alpha pixels. Comparing the
// rendered pixels catches nearest-neighbour sampling changes invisible to coordinate spies.
test('lossless packed and original rasters match across fractional destination scales',async()=>{
 const {createCanvas,Image}=require('@napi-rs/canvas');
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAABAAAAAICAYAAADwdn+XAAAANklEQVR4nGNgGBlAcPuX/3/vqzT8F7f+j1PRf3Hr/4Lbv2BVANOMSx7FFnyG45JHsYVsL5ALAKCfLUPxyiYeAAAAAElFTkSuQmCC','base64');
 const webp=Buffer.from('UklGRkYAAABXRUJQVlA4TDkAAAAvBcAAEB8gECBc+L+RIE0gQIjwn4qQgPDL/+6GFwISwnNZLgDc6zahIAABRMx1zgE3bIvof4zxVQIA','base64');
 class Texture extends Image{set src(url){super.src=url===packed?webp:png;}}
 async function drawPacked(enabled,x,y,height,time){
  let bitmapCount=0;
  const context=vm.createContext({Image:Texture,console,MareSpriteCombatV2Data:{probe:actor()},MareSpriteAtlasData:enabled?{[source]:atlas()}:{},
   OffscreenCanvas:class{constructor(width,height){return createCanvas(width,height);}},
   createImageBitmap:async()=>{bitmapCount++;const image=new Image();image.src=webp;return image;}
  });
  vm.runInContext(runtime,context);
  if(enabled)assert.equal(await context.MareSpriteCombatV2.prepare('probe'),true);
  const canvas=createCanvas(50,50),ctx=canvas.getContext('2d');
  assert.equal(context.MareSpriteCombatV2.draw(ctx,'probe',x,y,{height,time}),true);
  assert.equal(bitmapCount,enabled?1:0,'the packed test must exercise its bitmap instead of falling back to PNG');
  return Buffer.from(ctx.getImageData(0,0,50,50).data);
 }
 for(const height of [4,7,10,11,17])for(const x of [19,20.2])for(const y of [30,29.8])for(const time of [0,.25])
  assert.deepEqual(await drawPacked(true,x,y,height,time),await drawPacked(false,x,y,height,time),`RGBA mismatch at ${JSON.stringify({height,x,y,time})}`);
});
