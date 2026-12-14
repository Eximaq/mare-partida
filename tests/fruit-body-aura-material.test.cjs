'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const path=require('node:path');
const {createHash}=require('node:crypto');
const A=require('../fruit-body-aura.js');
const {W,H,X,Y,K}=A.sample;
const root=path.resolve(__dirname,'..');
const digest=data=>createHash('sha256').update(data).digest('hex');

function subject(c,x,y,pose=0){
 c.fillStyle='#fff';c.fillRect(x-12,y-155,24,30);c.fillRect(x-19,y-125,38,73);
 c.fillRect(x-18,y-52,13,52);c.fillRect(x+5,y-52,13,52);
 if(pose)c.fillRect(x+19,y-112,48,12);else c.fillRect(x+19,y-112,12,50);
 return true;
}
function draw(r,id,t,{pose=0,reduced=false}={}){
 const surface=createCanvas(W,H),c=surface.getContext('2d');
 assert.equal(r.draw(c,id,X,Y,t,K,(s,x,y)=>subject(s,x,y,pose),{reduced}),true);
 return c.getImageData(0,0,W,H).data;
}
test('the continuous material completes its three-second loop without a seam, even before download',()=>{
 const r=A.createRenderer(createCanvas,{loadImage:()=>new Promise(()=>{})});
 for(const id of A.ids){
  const first=draw(r,id,.25),next=draw(r,id,.25+1/48),loop=draw(r,id,3.25);
  assert.equal(digest(loop),digest(first),id+' repeats exactly after three seconds');
  assert.notEqual(digest(next),digest(first),id+' advances between adjacent frames');
 }
});
test('WebP loading is shared by fruit and unsupported fruits request nothing',async()=>{
 const requests=[];
 const r=A.createRenderer(createCanvas,{loadImage:async url=>{
  requests.push(url);return loadImage(path.join(root,url));
 }});
 assert.equal(typeof r.preload,'function','renderer can warm its material before the first draw');
 assert.equal(await r.preload('akuma_kuku_kuku'),false);
 assert.equal(requests.length,0);
 const jobs=Array.from({length:20},()=>r.preload('akuma_mera_mera'));
 assert((await Promise.all(jobs)).every(Boolean));
 for(let i=0;i<8;i++)draw(r,'akuma_mera_mera',i/48,{pose:i%2});
 assert.equal(requests.length,1,'views and poses reuse the same decoded material');
 assert.match(requests[0],/\.webp(?:\?|$)/);
});
test('loaded materials follow changed arms, leave the actor clear and keep the seamless loop',async()=>{
 const r=A.createRenderer(createCanvas,{loadImage:url=>loadImage(path.join(root,url))});
 for(const id of A.ids){
  const fallback=draw(r,id,.5);
  assert.equal(await r.preload(id),true,id);
  const pixels=[];
  for(const pose of [0,1]){
   const image=draw(r,id,.5,{pose});pixels.push(digest(image));
   if(!pose)assert.equal(digest(image),digest(fallback),id+' lossless WebP preserves the generated material');
   const body=createCanvas(W,H);subject(body.getContext('2d'),X,Y,pose);
   const g=A.geometry(body.getContext('2d').getImageData(0,0,W,H).data);
   let visible=0,overlap=0,outside=0;
   const eligible=new Set(g.indices);
   for(let i=0;i<W*H;i++)if(image[i*4+3]){
    visible++;if(g.mask[i])overlap++;if(!eligible.has(i))outside++;
   }
   assert(visible>1000,id+' has a visible continuous field');
   assert.equal(overlap,0,id+' never covers body pixels');
   assert.equal(outside,0,id+' follows the current contour');
   assert.equal(digest(draw(r,id,3.5,{pose})),digest(image),id+' loaded loop');
  }
  assert.notEqual(pixels[0],pixels[1],id+' changes with the arm pose');
 }
});
test('download failure leaves a visible fallback and retries after backoff without flooding requests',async()=>{
 let now=0,requests=0;
 const r=A.createRenderer(createCanvas,{clock:()=>now,loadImage:async url=>{
  requests++;if(requests===1)throw Error('temporary transport failure');
  return loadImage(path.join(root,url));
 }});
 assert.equal(await r.preload('akuma_yami_yami'),false);
 const failed=draw(r,'akuma_yami_yami',.5);
 assert(failed.some((v,i)=>i%4===3&&v>0),'failure must keep the approved fallback visible');
 for(let i=0;i<30;i++)draw(r,'akuma_yami_yami',i/48);
 assert.equal(requests,1,'rendering a failed resource cannot flood the network');
 now=1001;
 assert.equal(await r.preload('akuma_yami_yami'),true);
 assert.equal(requests,2);
 for(let i=0;i<30;i++)draw(r,'akuma_yami_yami',i/48);
 assert.equal(requests,2,'successful decode remains cached');
});
test('material completion replaces the cached fallback even when reduced motion freezes the clock',async()=>{
 let release;
 const r=A.createRenderer(createCanvas,{loadImage:url=>new Promise(resolve=>{
  release=async()=>{
   const decoded=await loadImage(path.join(root,url));
   // A valid opaque field distinct from the fallback makes a stale frozen
   // snapshot observable; normal lossless assets match their generated field.
   const changed=createCanvas(decoded.width,decoded.height),c=changed.getContext('2d');
   c.fillStyle='#000';c.fillRect(0,0,changed.width,changed.height);resolve(changed);
  };
 })});
 const before=draw(r,'akuma_mera_mera',.5,{reduced:true});
 const ready=r.preload('akuma_mera_mera');
 await Promise.resolve();
 await release();assert.equal(await ready,true);
 const after=draw(r,'akuma_mera_mera',.5,{reduced:true});
 assert.notEqual(digest(after),digest(before),'completed WebP replaces the procedural snapshot');
 assert.equal(digest(draw(r,'akuma_mera_mera',99,{reduced:true})),digest(after),'reduced mode remains still');
 assert.notEqual(digest(draw(r,'akuma_hie_hie',99,{reduced:true})),digest(after),'changing fruit does not reuse the wrong snapshot');
});
