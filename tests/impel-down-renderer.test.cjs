'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createCanvas,Image}=require('@napi-rs/canvas');
const {PNG}=require('pngjs');
const ROOT=path.resolve(__dirname,'..');
const scene=fs.readFileSync(path.join(ROOT,'assets/impel-down/infinite-prison/scene-hd.png'));
// The native test decoder rejects the provenance chunk in the generated PNG.
// Decode pixels with pngjs for the canvas test only; shipped bytes stay intact
// and the browser gate loads the unchanged file through its real image loader.
const nativePng=buffer=>PNG.sync.write(PNG.sync.read(buffer));

test('camera crops use the complete HD source instead of the previous flattened map',async()=>{
 // Use the real image decoder and canvas; only local asset transport replaces HTTP.
 class LocalImage extends Image{set src(url){super.src=nativePng(fs.readFileSync(path.join(ROOT,url)));}}
 const context=vm.createContext({Image:LocalImage});
 vm.runInContext(fs.readFileSync(path.join(ROOT,'impel-down-world.js'),'utf8'),context);
 const I=context.MareImpel;await I.image.decode();
 const reference=new Image();reference.src=nativePng(scene);await reference.decode();
 for(const camera of [{x:120,y:300},{x:800,y:600},{x:1536,y:944}]){
  const actual=createCanvas(640,400),expected=createCanvas(640,400);
  const a=actual.getContext('2d'),e=expected.getContext('2d');
  a.imageSmoothingEnabled=false;a.translate(-camera.x,-camera.y);
  I.ground(a,camera,640,400);
  e.imageSmoothingEnabled=true;e.imageSmoothingQuality='high';
  e.drawImage(reference,camera.x*1595/2176,camera.y*986/1344,640*1595/2176,400*986/1344,0,0,640,400);
  const got=a.getImageData(2,2,636,396).data,want=e.getImageData(2,2,636,396).data;
  let delta=0;for(let i=0;i<got.length;i++)delta+=Math.abs(got[i]-want[i]);
  assert.ok(delta/got.length<.25,`HD camera crop differs by ${delta/got.length} channel levels`);
  assert.equal(a.imageSmoothingEnabled,false,'ground restores sprite sampling');
 }
});

test('front masonry occludes only its painted silhouette while the open floor stays visible',async()=>{
 class LocalImage extends Image{set src(url){super.src=nativePng(fs.readFileSync(path.join(ROOT,url)));}}
 const context=vm.createContext({Image:LocalImage});
 for(const file of ['impel-down-world.js','world-system.js','world-depth.js'])vm.runInContext(fs.readFileSync(path.join(ROOT,file),'utf8'),context);
 const I=context.MareImpel;await I.image.decode();
 const regions=context.MareWorldDepth.regions('impel-down');
 assert.ok(regions.length,'front-wall depth is registered');
 const canvas=createCanvas(2176,1344),c=canvas.getContext('2d');
 c.fillStyle='#ff00ff';c.fillRect(320,1080,100,60);
 const behind={x:370,y:1120,visualWidth:100,visualHeight:40};
 assert.equal(context.MareWorldDepth.draw(c,regions[0],[behind]),true);
 assert.deepEqual(Array.from(c.getImageData(360,1090,1,1).data),[255,0,255,255],'open floor never becomes an overlay');
 assert.notDeepEqual(Array.from(c.getImageData(360,1120,1,1).data),[255,0,255,255],'stone replaces the feet behind it');
 c.clearRect(0,0,2176,1344);
 assert.equal(context.MareWorldDepth.draw(c,regions[0],[{x:370,y:1330,visualWidth:100,visualHeight:40}]),false,'front actor remains in front');
});
