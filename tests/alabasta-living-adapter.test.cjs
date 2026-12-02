'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {createCanvas}=require('@napi-rs/canvas');
const ROOT=path.resolve(__dirname,'..');
const file=path.join(ROOT,'alabasta-living.js');
const API=fs.existsSync(file)?require(file):{};
const clock=require('../world-ambient-motion.js').createClock;
function surface(w,h,color){const canvas=createCanvas(w,h);const ctx=canvas.getContext('2d');ctx.fillStyle=color;ctx.fillRect(0,0,w,h);return canvas;}
function fixture(extra={}){
  assert.equal(typeof API.create,'function','modular game adapter is available');
  const data={width:256,height:192,assets:{structures:'assets/structures.png',nature:'assets/nature.png',props:'assets/props.png',materials:'assets/materials.png',luffyIdleSouth:'../dawn/assets/luffy/idle.png'},
    atlas:{pillar:{sheet:'structures',rect:[0,0,8,12]}},
    objects:[{id:'pillar',kind:'pillar',x:30,y:25,w:20,h:30,base:55},{id:'far',kind:'pillar',x:200,y:160,w:20,h:30,base:190}]};
  const samples=[],document={hidden:false};
  const ground=surface(256,192,'#d5b275');ground.getContext('2d').fillStyle='#679a83';ground.getContext('2d').fillRect(60,60,30,30);
  let builds=0;
  const terrainFactory={build(){builds++;return {ground};}};
  const ambient={createClock:clock,
    water(c,t,time,camera){samples.push(['water',time,camera]);},
    drawSprite(c,sprite,p,time){samples.push(['sprite',time,p.id]);c.drawImage(sprite,p.x,p.y,p.w,p.h);},
    draw(c,time,camera){samples.push(['foreground',time,camera]);}};
  const images=Object.fromEntries(['structures','nature','props','materials'].map(k=>[k,surface(8,12,'#a7452b')]));
  const api=API.create({data,terrainFactory,ambient,images,createCanvas,document,...extra});
  return {api,data,images,samples,document,builds:()=>builds};
}
// Loading unrelated character art used to couple environment readiness to preview-only assets.
test('game adapter loads only four environment sheets and resolves them under the shared preview assets',async()=>{
  assert.equal(typeof API.create,'function');const urls=[];
  class ImageFixture{
    constructor(){this.complete=false;this.naturalWidth=0;this.naturalHeight=0;}
    set src(value){urls.push(value);queueMicrotask(()=>{this.complete=true;this.naturalWidth=8;this.naturalHeight=12;this.onload?.();});}
  }
  const f=fixture({images:{},Image:ImageFixture,baseUrl:'https://example.test/game/alabasta-living.js'});
  assert.equal(f.api.state(),'loading');await f.api.prepare();assert.equal(f.api.state(),'ready');
  assert.equal(urls.length,4);assert(urls.every(x=>x.startsWith('https://example.test/game/prototypes/maps/alabasta/assets/')));
  assert(urls.every(x=>!x.includes('luffy')));
});
test('a failed environment image keeps the scene failed instead of presenting incomplete layers',async()=>{
  const f=fixture({images:{structures:{complete:true,naturalWidth:0,naturalHeight:0}}});
  await assert.rejects(f.api.prepare());assert.equal(f.api.state(),'failed');
});
test('world-coordinate ground crops match the requested camera and static terrain builds once',async()=>{
  const f=fixture();await f.api.prepare();
  const c=createCanvas(50,50),ctx=c.getContext('2d');ctx.translate(-50,-50);
  assert.equal(f.api.ground(ctx,{x:50,y:50},50,50,2,false),true);
  assert.deepEqual([...ctx.getImageData(15,15,1,1).data],[103,154,131,255]);
  assert.deepEqual([...ctx.getImageData(0,0,1,1).data],[213,178,117,255]);
  f.api.ground(ctx,{x:50,y:50},50,50,3,false);assert.equal(f.builds(),1);
});
test('depth objects draw from immutable sprite crops and off-camera objects are skipped',async()=>{
  let allocations=0;const f=fixture({createCanvas(w,h){allocations++;return createCanvas(w,h);}});
  const original=JSON.stringify(f.data);await f.api.prepare();const ctx=createCanvas(100,100).getContext('2d');
  f.api.ground(ctx,{x:0,y:0},100,100,1,false);
  const [near,far]=f.api.props();assert.equal(near.type,'alabasta-living');assert.equal(near.mapId,'alabasta');
  assert.equal(f.api.drawProp(ctx,near),true);const once=allocations;
  assert.equal(f.api.drawProp(ctx,near),true);assert.equal(allocations,once);
  assert.equal(f.api.drawProp(ctx,far),false);assert.equal(JSON.stringify(f.data),original);
});
test('ground, objects and foreground share seconds; pause and document hiding retain the last pose',async()=>{
  const f=fixture();await f.api.prepare();const ctx=createCanvas(100,100).getContext('2d');const camera={x:0,y:0};
  f.api.ground(ctx,camera,100,100,4,false);f.api.drawProp(ctx,f.api.props()[0]);f.api.foreground(ctx,camera,100,100,4,false);
  assert.deepEqual(f.samples.slice(-3).map(x=>x[1]),[4,4,4]);
  f.api.ground(ctx,camera,100,100,5,true);f.api.ground(ctx,camera,100,100,80,true);assert.equal(f.api.time,4);
  f.api.ground(ctx,camera,100,100,81,false);assert.equal(f.api.time,4);
  f.api.ground(ctx,camera,100,100,82,false);assert.equal(f.api.time,5);
  f.document.hidden=true;f.api.ground(ctx,camera,100,100,100,false);assert.equal(f.api.time,5);
  f.document.hidden=false;f.api.ground(ctx,camera,100,100,101,false);assert.equal(f.api.time,5);
});
