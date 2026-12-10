'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createCanvas,Image}=require('@napi-rs/canvas');
const source=path.join(__dirname,'../world-surface-cache.js');
function pixels(color){const canvas=createCanvas(8,8),ctx=canvas.getContext('2d');ctx.fillStyle=color;ctx.fillRect(0,0,8,8);return canvas;}
function context(options={}){
  const calls=new Map(),colors={red:'#d83020',green:'#208b30',blue:'#207bd8'};
  class LocalImage extends Image{
    set src(url){
      const count=(calls.get(url)||0)+1;calls.set(url,count);
      super.src=options.failFirst&&count===1?Buffer.from('not an image'):pixels(colors[url]||colors.red).toBuffer('image/png');
    }
    get src(){return super.src;}
  }
  const box={Image:LocalImage,console};
  if(options.bitmap)box.createImageBitmap=options.bitmap;
  vm.createContext(box);
  if(fs.existsSync(source))vm.runInContext(fs.readFileSync(source,'utf8'),box);
  return {api:box.MareWorldSurfaceCache,calls};
}
function sample(image){const c=createCanvas(8,8),ctx=c.getContext('2d');ctx.drawImage(image,0,0);return [...ctx.getImageData(4,4,1,1).data];}

// Removing single-flight lookup would decode a shared atlas twice before either
// map has finished preparing; failed requests must not poison later navigation.
test('concurrent consumers share decoded images and a failed decode can be retried',async()=>{
  const {api,calls}=context({failFirst:true});assert.equal(typeof api?.load,'function');
  await assert.rejects(api.load('red'));
  const [a,b]=await Promise.all([api.load('red'),api.load('red')]);
  assert.equal(a,b);assert.deepEqual(sample(a),[216,48,32,255]);
  assert.equal(calls.get('red'),2,'one failed load and one shared successful retry');
});

// Eviction releases only the cache's reference, never an image still used by a
// prepared map. Keeping every visited atlas would grow retained decode memory.
test('decoded-image LRU respects its byte budget without invalidating active consumers',async()=>{
  const {api}=context();assert.equal(typeof api?.create,'function');
  const cache=api.create({maxBytes:512});
  const first=await cache.load('red');await cache.load('green');await cache.load('blue');
  assert(cache.stats().bytes<=512);
  assert.deepEqual(sample(first),[216,48,32,255],'an evicted source remains valid for its current owner');
  const reloaded=await cache.load('red');assert.notEqual(reloaded,first,'the oldest atlas is loaded after eviction');
  assert.deepEqual(sample(reloaded),[216,48,32,255]);
});

// Cleanup may release a canvas only after a distinct drawable was created.
test('bitmap snapshots release the source while preserving all rendered pixels',async()=>{
  const {api}=context({bitmap:async canvas=>{const copy=createCanvas(canvas.width,canvas.height);copy.getContext('2d').drawImage(canvas,0,0);return copy;}});
  assert.equal(typeof api?.freeze,'function');
  const original=pixels('#d83020'),image=await api.freeze(original,{releaseSource:true});
  assert.notEqual(image,original);assert.equal(original.width*original.height,1);
  assert.deepEqual(sample(image),[216,48,32,255]);
});

test('a rejected bitmap keeps its source usable instead of encoding or clearing it',async()=>{
  const {api}=context({bitmap:async()=>{throw new Error('unsupported');}});assert.equal(typeof api?.freeze,'function');
  const original=pixels('#208b30');original.toDataURL=()=>{throw new Error('unexpected PNG encode');};
  const image=await api.freeze(original,{releaseSource:true});
  assert.equal(image,original);assert.equal(original.width,8);assert.equal(original.height,8);
  assert.deepEqual(sample(image),[32,139,48,255]);
});
