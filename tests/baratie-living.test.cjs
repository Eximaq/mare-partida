'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const ROOT=path.resolve(__dirname,'..');
const {createCanvas,Image,loadImage}=require('@napi-rs/canvas');
const {load}=require('../world-catalog.cjs');
global.document={currentScript:null,createElement:tag=>{assert.equal(tag,'canvas');return createCanvas(1,1);}};
global.Image=Image;
global.fetch=async file=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(path.join(ROOT,file),'utf8'))});
require('../world-ambient-motion.js');
require('../baratie-map-data.js');
const source=load(),before=source.rulesHash;
assert.equal(typeof before,'string');
const physicalBefore=JSON.stringify(global.MareBaratieLayout.source);
let renderer;
test('Baratie draws original modular surfaces and leaves its authoritative world untouched',async()=>{
  const file=path.join(ROOT,'baratie-living.js');
  assert.ok(fs.existsSync(file),'new modular Baratie renderer must exist');
  require('../baratie-living-data.js');renderer=require(file);await renderer.prepare();
  assert.equal(renderer.state(),'ready');
  assert.equal(load().rulesHash,before);
  assert.equal(JSON.stringify(global.MareBaratieLayout.source),physicalBefore);
  assert.ok(renderer.props().length>=33,'each physical obstacle needs visible art');
  const physical=new Set(renderer.props().map(p=>p.sourceId).filter(Boolean));
  for(const p of global.MareBaratieLayout.source.props)assert.ok(physical.has(p.id),'missing visible obstacle '+p.id);
  const c=createCanvas(512,384),ctx=c.getContext('2d');ctx.scale(1/6,1/6);
  assert.equal(renderer.ground(ctx,{x:0,y:0,width:3072,height:2304},3072,2304,0,false),true);
  assert.ok(ctx.getImageData(250,220,1,1).data[3]>240,'the deck must be painted');
  assert.ok(ctx.getImageData(20,300,1,1).data[3]>240,'sea must cover full camera');
});
test('sea moves outside the hull while dry deck pixels and paused frames remain stable',async()=>{
  assert.ok(renderer,'renderer prepared by previous test');
  const draw=(t,paused)=>{const c=createCanvas(3072,2304),ctx=c.getContext('2d');renderer.ground(ctx,{x:0,y:0,width:3072,height:2304},3072,2304,t,paused);return ctx;};
  const a=draw(1,false),b=draw(3,false);
  assert.deepEqual(a.getImageData(1750,1250,240,80).data,b.getImageData(1750,1250,240,80).data,'water must never affect dry deck');
  assert.notDeepEqual(a.getImageData(180,1700,600,250).data,b.getImageData(180,1700,600,250).data,'sea must visibly move');
  const c=draw(50,true),d=draw(80,true);
  assert.deepEqual(c.getImageData(0,0,3072,2304).data,d.getImageData(0,0,3072,2304).data,'pause freezes, rather than removes, waves');
});
test('new atlas uses only its own generated sources and valid transparent object frames',async()=>{
  const dir=path.join(ROOT,'assets/baratie/living-restaurant'),atlas=JSON.parse(fs.readFileSync(path.join(dir,'atlas.json'),'utf8'));
  for(const [key,file]of Object.entries(atlas.sheets)){
    assert.equal(path.dirname(file),'.','no imported environmental atlas');
    const im=await loadImage(path.join(dir,file));assert.ok(im.width>=1024);
    if(key!=='materials'){
      const c=createCanvas(im.width,im.height),ctx=c.getContext('2d');ctx.drawImage(im,0,0);
      assert.equal(ctx.getImageData(0,0,1,1).data[3],0,'object sheet has actual transparency');
    }
    for(const f of Object.values(atlas.frames).filter(f=>f.sheet===key)){const [x,y,w,h]=f.rect;assert.ok(x>=0&&y>=0&&w>0&&h>0&&x+w<=im.width&&y+h<=im.height);}
  }
});
test('every authoritative walking cell has dry visual flooring',()=>{
  const rows=global.MareBaratieLayout.source.rows,water=renderer.snapshot().waterAt;
  for(let y=0;y<rows.length;y++)for(let x=0;x<rows[y].length;x++)if(rows[y][x]==='g')
    assert.equal(water(x*16+8,y*16+8),false,'water drawn on walkable cell '+[x*16+8,y*16+8]);
});
test('moving the camera never pops a long hull wave at the viewport border',()=>{
  const all=createCanvas(3072,2304),full=all.getContext('2d');renderer.ground(full,{x:0,y:0,width:3072,height:2304},3072,2304,80,true);
  for(const [x,y]of [[600,465],[2300,465]]){
    const c=createCanvas(700,650),ctx=c.getContext('2d');ctx.translate(-x,-y);renderer.ground(ctx,{x,y,width:700,height:650},700,650,80,true);
    // Clipping a stroked curve at a Canvas edge can change a few antialias
    // samples even when identical world geometry is submitted. The old
    // midpoint culling omits a whole wave; that exceeds both limits below.
    const a=ctx.getImageData(2,2,696,646).data,b=full.getImageData(x+2,y+2,696,646).data;
    let difference=0,changed=0;
    for(let i=0;i<a.length;i++){const delta=Math.abs(a[i]-b[i]);difference+=delta;changed+=Number(delta>3);}
    const mean=difference/a.length,fraction=changed/a.length;
    assert.ok(mean<.005&&fraction<.0001,'camera loses wave pixels at '+[x,y]+': '+JSON.stringify({mean,fraction}));
  }
});
