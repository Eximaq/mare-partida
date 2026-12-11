'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createCanvas}=require('@napi-rs/canvas');
let runtime;
try{runtime=require('../skill-remake-runtime.js');}catch(error){if(error.code!=='MODULE_NOT_FOUND')throw error;}

function create(options){
 assert.equal(typeof runtime?.createRenderer,'function','The skill remake renderer must be available.');
 return runtime.createRenderer(options);
}
function atlas(count=32){
 const image=createCanvas(count*2,2),ctx=image.getContext('2d');
 const frames=Array.from({length:count},(_,i)=>{
  ctx.fillStyle=`rgb(${i+1},80,140)`;ctx.fillRect(i*2,0,2,2);
  return {x:i*2,y:0,w:2,h:2,offsetX:0,offsetY:0,durationMs:20};
 });
 return {image,clip:{image:'test.webp',sheet:[count*2,2],canvas:[2,2],anchor:[1,2],frames}};
}
function manifest(clips){return {version:1,clips,bindings:Object.fromEntries(Object.keys(clips).map(id=>['test:'+id,id]))};}
function pixel(ctx,x=9,y=8){return [...ctx.getImageData(x,y,1,1).data];}
function freeze(value){if(value&&typeof value==='object'){Object.freeze(value);for(const v of Object.values(value))freeze(v);}return value;}

test('32 authored poses use continuous elapsed time, independent of draw frequency',async()=>{
 const a=atlas(),data=freeze(manifest({fire:a.clip}));
 const r=create({manifest:data,loadImage:async()=>a.image});
 assert.equal(r.draw(createCanvas(20,20).getContext('2d'),'test:fire',{x:10,y:10,elapsedMs:0,width:2}),false);
 await r.preload(['test:fire']);
 const ctx=createCanvas(20,20).getContext('2d');
 for(let i=0;i<32;i++){
  ctx.clearRect(0,0,20,20);
  assert.equal(r.draw(ctx,'test:fire',freeze({x:10,y:10,elapsedMs:i*20+1,width:2})),true);
  assert.equal(pixel(ctx)[0],i+1);
 }
 for(const fps of [30,60,120]){
  for(let i=0;i<fps;i++){r.beginFrame({frameId:i,dtMs:1000/fps});r.draw(ctx,'test:fire',{x:10,y:10,elapsedMs:200,width:2});}
  assert.equal(pixel(ctx)[0],11,'Drawing twice or changing refresh rate must not advance the phase.');
 }
 r.dispose();
});

test('trimmed frames retain the logical anchor and restore the canvas state',async()=>{
 const image=createCanvas(4,4);image.getContext('2d').fillRect(0,0,4,4);
 const r=create({manifest:manifest({trim:{image:'trim.webp',sheet:[4,4],canvas:[10,10],anchor:[5,10],frames:[{x:0,y:0,w:4,h:4,offsetX:3,offsetY:6,durationMs:80}]}}),loadImage:async()=>image});
 await r.preload(['test:trim']);
 const ctx=createCanvas(64,64).getContext('2d');ctx.translate(3,4);ctx.globalAlpha=.6;ctx.globalCompositeOperation='screen';ctx.imageSmoothingEnabled=true;
 const before={transform:ctx.getTransform().toJSON(),alpha:ctx.globalAlpha,blend:ctx.globalCompositeOperation,smoothing:ctx.imageSmoothingEnabled};
 assert.equal(r.draw(ctx,'test:trim',{x:20,y:20,width:20,height:20,elapsedMs:25}),true);
 assert.ok(pixel(ctx,19,16)[3]>0);assert.equal(pixel(ctx,18,16)[3],0);assert.equal(pixel(ctx,19,24)[3],0);
 assert.deepEqual({transform:ctx.getTransform().toJSON(),alpha:ctx.globalAlpha,blend:ctx.globalCompositeOperation,smoothing:ctx.imageSmoothingEnabled},before);
 r.dispose();
});

test('transparent frames, hold and looping suppress fallback without inventing another impact',async()=>{
 const a=atlas(3);a.clip.frames[1]={durationMs:20,transparent:true};
 const r=create({manifest:manifest({phase:a.clip}),loadImage:async()=>a.image});await r.preload(['test:phase']);
 const ctx=createCanvas(20,20).getContext('2d');
 for(const elapsedMs of [20,60,100]){ctx.clearRect(0,0,20,20);assert.equal(r.draw(ctx,'test:phase',{x:10,y:10,width:2,elapsedMs}),true);assert.equal(pixel(ctx)[3],0);}
 assert.equal(r.draw(ctx,'test:phase',{x:10,y:10,width:2,elapsedMs:100,mode:'hold'}),true);assert.equal(pixel(ctx)[0],3);
 ctx.clearRect(0,0,20,20);r.draw(ctx,'test:phase',{x:10,y:10,width:2,elapsedMs:61,mode:'loop'});assert.equal(pixel(ctx)[0],1);
 ctx.clearRect(0,0,20,20);r.draw(ctx,'test:phase',{x:10,y:10,width:2,elapsedMs:101,durationMs:120});assert.equal(pixel(ctx)[0],3);
 r.dispose();
});

test('persistent effects play their growth once, loop only sustain, and dissolve at the existing end',async()=>{
 const a=atlas(4);a.clip.phases={intro:{start:0,end:1},sustain:{start:1,end:3},outro:{start:3,end:4}};
 const r=create({manifest:manifest({tornado:a.clip}),loadImage:async()=>a.image});await r.preload(['test:tornado']);
 const ctx=createCanvas(20,20).getContext('2d');
 for(const [elapsedMs,red] of [[0,1],[25,2],[45,3],[65,2],[175,3],[185,4]]){
  ctx.clearRect(0,0,20,20);r.draw(ctx,'test:tornado',{x:10,y:10,width:2,elapsedMs,durationMs:200,mode:'loop'});assert.equal(pixel(ctx)[0],red);
 }
 ctx.clearRect(0,0,20,20);assert.equal(r.draw(ctx,'test:tornado',{x:10,y:10,width:2,elapsedMs:201,durationMs:200,mode:'loop'}),true);assert.equal(pixel(ctx)[3],0);
 r.dispose();
});

test('atlas memory evicts inactive images and preserves images used in the current frame',async()=>{
 const images={};const clips={};
 for(const id of ['a','b','c']){images[id+'.webp']=createCanvas(2,2);images[id+'.webp'].getContext('2d').fillRect(0,0,2,2);clips[id]={image:id+'.webp',sheet:[2,2],canvas:[2,2],anchor:[1,1],frames:[{x:0,y:0,w:2,h:2,durationMs:20}]};}
 const r=create({manifest:manifest(clips),maxDecodedBytes:32,loadImage:async path=>images[path]});
 await r.preload(['test:a','test:b']);r.beginFrame({frameId:1,dtMs:16});
 const ctx=createCanvas(20,20).getContext('2d');assert.equal(r.draw(ctx,'test:a',{x:10,y:10,width:2,elapsedMs:0}),true);
 await r.preload(['test:c']);
 assert.equal(r.stats().decodedBytes,32);assert.equal(r.stats().cachedImages,2);
 assert.equal(r.draw(ctx,'test:a',{x:10,y:10,width:2,elapsedMs:0}),true);
 assert.equal(r.draw(ctx,'test:b',{x:10,y:10,width:2,elapsedMs:0}),false,'The inactive atlas must have been evicted.');
 assert.ok(r.stats().decodedBytes+r.stats().reservedBytes<=32);
 r.dispose();
});

test('only three decodes start at once and failures remain eligible for the original fallback',async()=>{
 const a=atlas(1),clips={},waiting=[];
 for(let i=0;i<5;i++)clips['c'+i]={...a.clip,image:i+'.webp'};
 const r=create({manifest:manifest(clips),loadImage:()=>new Promise((resolve,reject)=>waiting.push({resolve,reject}))});
 const pending=r.preload(Object.keys(clips).map(id=>'test:'+id));
 await Promise.resolve();assert.equal(r.stats().activeDecodes,3);assert.equal(waiting.length,3);
 waiting[0].reject(Error('asset unavailable'));waiting[1].resolve(a.image);waiting[2].resolve(a.image);
 for(let i=0;i<8;i++)await Promise.resolve();
 assert.equal(waiting.length,5);assert.ok(r.stats().activeDecodes<=3);
 waiting[3].resolve(a.image);waiting[4].resolve(a.image);await pending;
 assert.equal(r.draw(createCanvas(20,20).getContext('2d'),'test:c0',{x:10,y:10,width:2,elapsedMs:0}),false);
 assert.equal(r.stats().failedImages,1);r.dispose();
});

test('invalid descriptors and disposed renderers never draw or retain decoded memory',async()=>{
 const a=atlas(1),r=create({manifest:manifest({one:a.clip}),loadImage:async()=>a.image});await r.preload(['test:one']);
 const ctx=createCanvas(20,20).getContext('2d');
 for(const patch of [{x:NaN},{elapsedMs:Infinity},{width:-1},{angle:NaN}])assert.equal(r.draw(ctx,'test:one',{x:10,y:10,width:2,elapsedMs:0,...patch}),false);
 assert.equal(pixel(ctx)[3],0);r.dispose();assert.equal(r.stats().decodedBytes,0);
 assert.equal(r.draw(ctx,'test:one',{x:10,y:10,width:2,elapsedMs:0}),false);
});

test('lighting culls offscreen sources and keeps the highest priority within a reduced budget',()=>{
 const r=create({createCanvas:(w,h)=>createCanvas(w,h)}),ctx=createCanvas(160,100).getContext('2d');
 ctx.fillStyle='#101010';ctx.fillRect(0,0,160,100);r.beginFrame({frameId:1,dtMs:16,quality:'economico'});
 r.submitLight({id:'off',x:-1000,y:40,radius:10,intensity:1,color:'#ff5500',priority:100});
 r.submitLight({id:'low',x:20,y:40,radius:12,intensity:1,color:'#ff5500',priority:1});
 r.submitLight({id:'high',x:80,y:40,radius:12,intensity:1,color:'#ff5500',priority:10});
 r.submitLight({id:'mid',x:130,y:40,radius:12,intensity:1,color:'#ff5500',priority:5});
 r.drawGround(ctx,{x:0,y:0,width:160,height:100});
 assert.equal(pixel(ctx,20,40)[0],16);assert.ok(pixel(ctx,80,40)[0]>16);assert.ok(pixel(ctx,130,40)[0]>16);
 assert.equal(r.stats().lighting.selected,2);r.dispose();
});

test('new manifests accept WebP assets only and never queue a source PNG',async()=>{
 const a=atlas(1);a.clip.image='source.png';
 const r=create({manifest:manifest({source:a.clip}),loadImage:async()=>a.image});
 const result=await r.preload(['test:source']);assert.deepEqual(result,[false]);
 assert.equal(r.stats().invalidClips,1);assert.equal(r.stats().decodedBytes,0);
 assert.equal(r.draw(createCanvas(20,20).getContext('2d'),'test:source',{x:10,y:10,width:2,elapsedMs:0}),false);r.dispose();
});

test('known pending atlases suppress a second legacy download, while failures permit fallback',async()=>{
 const a=atlas(1);let fail;
 const r=create({manifest:manifest({one:a.clip}),loadImage:()=>new Promise((_resolve,reject)=>{fail=reject;})});
 assert.equal(typeof r.shouldFallback,'function');
 assert.equal(r.has('test:one'),true);assert.equal(r.shouldFallback('test:one'),false);assert.equal(r.shouldFallback('absent'),true);
 const pending=r.preload(['test:one']);await Promise.resolve();assert.equal(r.shouldFallback('test:one'),false);
 fail(Error('missing'));await pending;assert.equal(r.shouldFallback('test:one'),true);r.dispose();
});

test('height and width fits preserve aspect ratio independently of an old padded destination',async()=>{
 const image=createCanvas(4,8),source=image.getContext('2d');source.fillStyle='#f08020';source.fillRect(0,0,4,8);
 const clip={image:'upright.webp',sheet:[4,8],canvas:[4,8],anchor:[2,8],fit:'height',frames:[{x:0,y:0,w:4,h:8,durationMs:100}]};
 const r=create({manifest:manifest({upright:clip}),loadImage:async()=>image});await r.preload(['test:upright']);
 const c=createCanvas(80,80).getContext('2d');
 r.draw(c,'test:upright',{x:40,y:60,width:4,height:32,elapsedMs:0});
 assert.ok(pixel(c,32,28)[3]>0,'The new fire tornado must use the authored height even with a narrow old box.');
 assert.equal(pixel(c,31,28)[3],0);assert.equal(pixel(c,47,59)[3],255);assert.equal(pixel(c,48,59)[3],0);
 c.clearRect(0,0,80,80);r.draw(c,'test:upright',{x:40,y:60,width:12,height:8,fit:'width',elapsedMs:0});
 assert.ok(pixel(c,34,36)[3]>0);assert.equal(pixel(c,34,35)[3],0);assert.equal(pixel(c,46,59)[3],0);r.dispose();
});

test('body overlays retain a shared reference canvas when their packed content is narrow',async()=>{
 const image=createCanvas(4,2);image.getContext('2d').fillRect(0,0,4,2);
 const clip={image:'eyes.webp',sheet:[4,2],canvas:[4,2],referenceCanvas:[16,16],anchor:[2,12],frames:[{x:0,y:0,w:4,h:2,durationMs:100}]};
 const r=create({manifest:manifest({eyes:clip}),loadImage:async()=>image});await r.preload(['test:eyes']);
 const c=createCanvas(64,64).getContext('2d');r.draw(c,'test:eyes',{x:32,y:50,width:32,height:32,elapsedMs:0});
 assert.equal(pixel(c,28,26)[3],255);assert.equal(pixel(c,27,26)[3],0);assert.equal(pixel(c,36,26)[3],0);assert.equal(pixel(c,28,30)[3],0);r.dispose();
});

test('high resolution body overlays use their logical draw rectangle without magnifying cropped details',async()=>{
 const image=createCanvas(16,8);image.getContext('2d').fillRect(0,0,16,8);
 const clip={image:'eyes-large.webp',sheet:[16,8],canvas:[16,16],referenceCanvas:[16,16],anchor:[8,14],frames:[{x:0,y:0,w:16,h:8,offsetX:6,offsetY:3,drawW:4,drawH:2,durationMs:100}]};
 const r=create({manifest:manifest({eyes:clip}),loadImage:async()=>image});await r.preload(['test:eyes']);
 const c=createCanvas(64,64).getContext('2d');r.draw(c,'test:eyes',{x:32,y:50,width:32,height:32,elapsedMs:0});
 assert.equal(pixel(c,28,28)[3],255);assert.equal(pixel(c,27,28)[3],0);
 assert.equal(pixel(c,35,31)[3],255);assert.equal(pixel(c,36,28)[3],0,'Source resolution must not enlarge the eye overlay.');
 assert.equal(pixel(c,28,32)[3],0);r.dispose();
 const invalid=create({manifest:manifest({zero:{...clip,referenceCanvas:[0,16]},negative:{...clip,frames:[{...clip.frames[0],drawW:-4}]}})});
 assert.equal(invalid.stats().invalidClips,2);invalid.dispose();
});

test('manifest light submission follows the existing lifetime without starting an atlas decode',()=>{
 const a=atlas(1);a.clip.light={color:'#ff6600',radius:24,intensity:.7,priority:8};let loads=0;
 const r=create({manifest:manifest({fire:a.clip}),loadImage:async()=>{loads++;return a.image;},createCanvas});
 assert.equal(typeof r.submitEffectLight,'function');r.beginFrame({quality:'mobile'});
 assert.equal(r.submitEffectLight('test:fire',{id:'cast',x:50,y:50,elapsedMs:250,durationMs:1000,width:80}),true);
 assert.equal(r.submitEffectLight('test:fire',{id:'expired',x:50,y:50,elapsedMs:1000,durationMs:1000,width:80}),false);
 assert.equal(r.submitEffectLight('missing',{id:'missing',x:50,y:50,elapsedMs:250,width:80}),false);
 const c=createCanvas(100,100).getContext('2d');c.fillStyle='#101010';c.fillRect(0,0,100,100);r.drawGround(c,{x:0,y:0,width:100,height:100});
 assert.ok(pixel(c,50,50)[0]>16);assert.equal(loads,0);assert.equal(r.stats().lighting.submitted,1);r.dispose();
});

test('a new frame releases old atlas pins and radial texture storage stays bounded',async()=>{
 const a=atlas(1),r=create({manifest:manifest({a:a.clip,b:{...a.clip,image:'second.webp'}}),maxDecodedBytes:16,loadImage:async()=>a.image,createCanvas});
 await r.preload(['test:a']);const c=createCanvas(80,80).getContext('2d');r.beginFrame();r.draw(c,'test:a',{x:20,y:20,width:2,elapsedMs:0});
 assert.deepEqual(await r.preload(['test:b']),[false]);r.beginFrame();assert.deepEqual(await r.preload(['test:b']),[true]);assert.equal(r.ready('test:a'),false);
 for(let i=0;i<45;i++){r.beginFrame();r.submitLight({id:'l',x:40,y:40,radius:12,intensity:.5,color:'#'+(0x100000+i*256).toString(16)});r.drawGround(c,{x:0,y:0,width:80,height:80});}
 assert.equal(r.stats().lighting.cachedTextures,32);assert.equal(r.stats().lighting.textureBytes,32*96*96*4);r.dispose();assert.equal(r.stats().lighting.cachedTextures,0);
});

test('offscreen and transparent poses skip decoding, including under a translated camera',async()=>{
 const a=atlas(2);a.clip.frames[1]={transparent:true,durationMs:20};let loads=0;
 const r=create({manifest:manifest({one:a.clip}),loadImage:async()=>{loads++;return a.image;}}),c=createCanvas(80,80).getContext('2d');
 assert.equal(r.draw(c,'test:one',{x:-1000,y:40,width:20,elapsedMs:0}),true);assert.equal(r.stats().activeDecodes,0);
 assert.equal(r.draw(c,'test:one',{x:40,y:40,width:20,elapsedMs:21}),true);assert.equal(r.stats().activeDecodes,0);
 c.translate(1000,0);assert.equal(r.draw(c,'test:one',{x:-960,y:40,width:20,elapsedMs:0}),false);await r.preload(['test:one']);assert.equal(loads,1);
 assert.equal(r.draw(c,'test:one',{x:-960,y:40,width:20,elapsedMs:0}),true);assert.ok(pixel(c,40,30)[3]>0);r.dispose();
});

test('simultaneous decode completions transfer reservations without evicting extra atlases',async()=>{
 const a=atlas(1),clips={},waiting=[];
 for(const id of ['a','b','c','d'])clips[id]={...a.clip,image:id+'.webp'};
 const r=create({manifest:manifest(clips),maxDecodedBytes:48,loadImage:path=>new Promise(resolve=>waiting.push({path,resolve}))});
 const pending=r.preload(['test:a','test:b','test:c','test:d']);await Promise.resolve();
 for(const job of waiting.slice())job.resolve(a.image);
 for(let i=0;i<12;i++)await Promise.resolve();
 for(const job of waiting.slice(3))job.resolve(a.image);
 assert.deepEqual(await pending,[true,true,true,true]);
 assert.equal(r.stats().cachedImages,3,'A budget for three atlases must retain three after loading a fourth.');
 assert.equal(r.stats().evictions,1,'Completed images must not also count as pending reservations.');
 assert.equal(r.stats().decodedBytes,48);assert.equal(r.stats().reservedBytes,0);r.dispose();
});

test('a visible draw pins its pending atlas before background preloads finish',async()=>{
 const a=atlas(1),clips={},waiting=[];
 for(const id of ['a','b','c','d'])clips[id]={...a.clip,image:id+'.webp'};
 const r=create({manifest:manifest(clips),maxDecodedBytes:48,loadImage:path=>new Promise(resolve=>waiting.push({path,resolve}))});
 const ctx=createCanvas(20,20).getContext('2d');r.beginFrame();
 assert.equal(r.draw(ctx,'test:a',{x:10,y:10,width:2,elapsedMs:0}),false);
 const pending=r.preload(['test:b','test:c','test:d']);await Promise.resolve();
 for(const job of waiting.slice())job.resolve(a.image);
 for(let i=0;i<12;i++)await Promise.resolve();
 for(const job of waiting.slice(3))job.resolve(a.image);
 await pending;
 assert.equal(r.draw(ctx,'test:a',{x:10,y:10,width:2,elapsedMs:0}),true,'The visible pending image must survive preload pressure in the same frame.');
 assert.equal(pixel(ctx)[0],1);assert.equal(waiting.filter(job=>job.path==='a.webp').length,1);r.dispose();
});

test('a decoded image with mismatched dimensions is released and permits fallback',async()=>{
 const a=atlas(1);let closed=0;
 const image={width:4,height:2,close(){closed++;}};
 const r=create({manifest:manifest({a:a.clip}),loadImage:async()=>image});
 assert.deepEqual(await r.preload(['test:a']),[false]);
 assert.equal(r.shouldFallback('test:a'),true);assert.equal(r.stats().decodedBytes,0);assert.equal(r.stats().reservedBytes,0);
 assert.equal(closed,1,'Rejected decoded resources must be closed even though they never enter the cache.');r.dispose();
});

test('disposal settles outstanding preloads before a stalled decoder responds',async()=>{
 const a=atlas(1);let release,settled=false,result;
 const r=create({manifest:manifest({a:a.clip}),loadImage:()=>new Promise(resolve=>{release=resolve;})});
 const pending=r.preload(['test:a']).then(value=>{settled=true;result=value;});await Promise.resolve();
 r.dispose();for(let i=0;i<4;i++)await Promise.resolve();
 assert.equal(settled,true,'Disposal must not wait for the network or decoder to finish.');assert.deepEqual(result,[false]);
 let closed=0;release({width:2,height:2,close(){closed++;}});
 for(let i=0;i<8;i++)await Promise.resolve();await pending;
 assert.equal(closed,1);assert.equal(r.stats().decodedBytes,0);assert.equal(r.stats().reservedBytes,0);assert.equal(r.stats().activeDecodes,0);
});

test('an atlas decoded after switching to economy cannot remain above the new memory budget',async()=>{
 const clip={image:'large.webp',sheet:[4096,2048],canvas:[64,64],anchor:[32,64],frames:[{x:0,y:0,w:64,h:64,durationMs:100}]};
 let finish,closed=0;
 const r=create({manifest:manifest({large:clip}),loadImage:()=>new Promise(resolve=>{finish=resolve;})});
 const pending=r.preload(['test:large']);await Promise.resolve();
 assert.equal(r.stats().reservedBytes,32*1024*1024);
 r.beginFrame({quality:'economico'});
 finish({width:4096,height:2048,close(){closed++;}});
 assert.deepEqual(await pending,[false],'An already-started decode must not retain a resource that no longer fits.');
 assert.equal(closed,1);assert.equal(r.ready('test:large'),false);assert.equal(r.shouldFallback('test:large'),true);
 assert.equal(r.stats().decodedBytes,0);assert.equal(r.stats().reservedBytes,0);
 assert.equal(r.stats().maxDecodedBytes,16*1024*1024);r.dispose();
});
