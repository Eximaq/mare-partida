'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL,fileURLToPath} = require('node:url');
let canvas;
try { canvas = require('@napi-rs/canvas'); }
catch { canvas = require(require.resolve('@napi-rs/canvas',{paths:[process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES]})); }
const root = path.resolve(__dirname,'..');
const production = path.join(root,'dressrosa-colosseum-world.js');
const api = fs.existsSync(production) ? require(production) : {};
const baseUrl = pathToFileURL(root+path.sep).href;
const decode = source => canvas.loadImage(source.startsWith('file:') ? fileURLToPath(source) : source);
function create(options={}) {
  assert.equal(typeof api.createRenderer,'function','the production renderer factory must exist');
  return api.createRenderer({createCanvas:canvas.createCanvas,loadImage:decode,baseUrl,...options});
}
function draw(renderer,t,paused=false,camera={x:0,y:0,width:3072,height:2304}) {
  const out=canvas.createCanvas(1536,1152),ctx=out.getContext('2d');
  ctx.scale(.5,.5);
  renderer.ground(ctx,camera,camera.width,camera.height,t,paused);
  for(const prop of [...renderer.props()].sort((a,b)=>a.base-b.base))renderer.prop(ctx,prop,t,paused);
  renderer.foreground(ctx,camera,camera.width,camera.height,t,paused);
  return out;
}
function pixels(image,x,y,w=48,h=32){return image.getContext('2d').getImageData(x,y,w,h).data;}

test('the animated moat excludes the visible outside edge of the stone coping',async()=>{
  const data=require('../dressrosa-colosseum-data.js');
  const images=Object.fromEntries(await Promise.all(Object.entries(data.assets).map(async([key,file])=>[key,await decode(new URL(file,baseUrl).href)])));
  const layers=require('../dressrosa-colosseum-terrain.js').build(data,images,canvas.createCanvas);
  try{
    // This point is on the outward half of the painted rim, outside the ellipse.
    assert.equal(pixels(layers.waterMask,2307,836,1,1)[3],0,'water cannot replace a visible stone rim pixel');
  }finally{for(const layer of Object.values(layers)){layer.width=1;layer.height=1;}}
});

test('factory stays dormant and concurrent preparation decodes one complete asset set',async()=>{
  const loaded=[];
  const renderer=create({loadImage:async url=>{loaded.push(url);return decode(url);},assetVersion:'review-v1'});
  assert.equal(renderer.state(),'idle');
  assert.deepEqual(loaded,[]);
  const first=renderer.prepare(),second=renderer.prepare();
  assert.strictEqual(first,second,'simultaneous entry must not allocate duplicate world caches');
  await first;
  const network=loaded.filter(url=>url.startsWith('file:'));
  assert.equal(network.length,3);
  for(const url of network)assert.equal(new URL(url).searchParams.get('v'),'review-v1');
  assert.equal(renderer.state(),'ready');
  assert.equal(renderer.snapshot().cacheBuilds,1);
  renderer.dispose();
});

test('failed image load never exposes partial terrain and can be retried',async()=>{
  let broken=true;
  const renderer=create({loadImage:source=>broken&&new URL(source).pathname.endsWith(require('../dressrosa-colosseum-data.js').assets.props)?Promise.reject(new Error('fixture image unavailable')):decode(source)});
  await assert.rejects(renderer.prepare(),/fixture image unavailable/);
  assert.equal(renderer.state(),'failed');
  const ctx=canvas.createCanvas(10,10).getContext('2d');
  assert.equal(renderer.ground(ctx,{x:0,y:0,width:10,height:10},10,10,0),false);
  broken=false;
  await renderer.prepare();
  assert.equal(renderer.state(),'ready');
  renderer.dispose();
});

test('water and spectators move while dry fighting floor and bridges remain pixel stable',async()=>{
  const renderer=create();await renderer.prepare();
  const first=draw(renderer,0),later=draw(renderer,3.25);
  assert.deepEqual(pixels(first,700,500,120,80),pixels(later,700,500,120,80),'stone cannot shimmer with the water');
  assert.deepEqual(pixels(first,730,895,65,70),pixels(later,730,895,65,70),'bridge surface must remain dry and stationary');
  assert.deepEqual(pixels(first,1153,418,1,1),pixels(later,1153,418,1,1),'the outer coping stroke must stay dry at world point 2307,836');
  assert.notDeepEqual(pixels(first,450,900,90,50),pixels(later,450,900,90,50),'the moat must animate');
  const crowd=renderer.props().find(object=>object.motion==='crowd'&&object.y>5);
  assert(crowd,'the stadium must have independent spectators');
  const region=[Math.floor(crowd.x/2)-2,Math.floor(crowd.y/2)-2,Math.ceil(crowd.w/2)+4,Math.ceil(crowd.h/2)+4];
  assert.notDeepEqual(pixels(first,...region),pixels(later,...region),'spectators must be visible above the stands and animate');
  assert.equal(renderer.snapshot().cacheBuilds,1);
  renderer.dispose();
});

test('pause, hidden document and reduced motion freeze exactly the same pose without catch-up',async()=>{
  const document={hidden:false};
  let reduced=false;
  const renderer=create({document,matchMedia:()=>({get matches(){return reduced;}})});await renderer.prepare();
  draw(renderer,0);draw(renderer,2);
  const a=draw(renderer,2,true),b=draw(renderer,75,true);
  assert.deepEqual(pixels(a,0,0,1536,1152),pixels(b,0,0,1536,1152));
  document.hidden=true;
  const c=draw(renderer,76),d=draw(renderer,200);
  assert.deepEqual(pixels(c,0,0,1536,1152),pixels(d,0,0,1536,1152));
  document.hidden=false;
  const frozenTime=renderer.snapshot().ambientTime;
  draw(renderer,200.016);
  assert(renderer.snapshot().ambientTime-frozenTime<.1,'hidden elapsed time must not jump the water/crowd');
  reduced=true;
  const e=draw(renderer,201),f=draw(renderer,401);
  assert.deepEqual(pixels(e,0,0,1536,1152),pixels(f,0,0,1536,1152));
  renderer.dispose();
});

test('camera culling skips stadium objects outside a small central viewport',async()=>{
  const renderer=create();await renderer.prepare();
  draw(renderer,0,false,{x:1300,y:1000,width:400,height:300});
  const snapshot=renderer.snapshot();
  assert.equal(snapshot.drawnProps,0,'architecture and crowd outside the viewport should not be submitted');
  assert(snapshot.effectWidth<=401&&snapshot.effectHeight<=301,'water intermediate canvas is bounded by the visible area plus rounding margin');
  draw(renderer,.016,false,{x:1300.5,y:1000.5,width:400,height:300});
  assert.equal(renderer.snapshot().effectWidth,snapshot.effectWidth,'fractional camera travel must not reallocate the water canvas');
  assert.equal(renderer.snapshot().effectHeight,snapshot.effectHeight,'fractional camera travel must not reallocate the water canvas');
  renderer.dispose();
});

test('leaving the future module releases renderer surfaces and prevents stale preparation from reviving it',async()=>{
  let release;
  const latch=new Promise(resolve=>{release=resolve;});
  const renderer=create({loadImage:async source=>{await latch;return decode(source);}});
  const pending=renderer.prepare();
  renderer.dispose();release();
  await assert.rejects(pending,/disposed|descartad/i);
  assert.equal(renderer.state(),'disposed');
  assert.equal(renderer.snapshot().cacheBytes,0);
  await assert.rejects(renderer.prepare(),/disposed|descartad/i);
});
