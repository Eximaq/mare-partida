'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {fileURLToPath,pathToFileURL}=require('node:url');
const {createCanvas,Image}=require('@napi-rs/canvas');
const root=path.resolve(__dirname,'..');

async function load(){
  assert.ok(fs.existsSync(path.join(root,'good-valley-world.js')),'Good Valley needs its own functioning modular renderer');
  class LocalImage extends Image {set src(v){super.src=String(v).startsWith('file:')?fileURLToPath(v):v;}get src(){return super.src;}}
  const document={hidden:false,currentScript:null,createElement:()=>createCanvas(1,1)};
  const c=vm.createContext({console,URL,Image:LocalImage,document,performance,
    fetch:async url=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(fileURLToPath(url),'utf8'))})});
  for(const file of ['world-ambient-motion.js','good-valley-map-data.js','good-valley-terrain.js','good-valley-world.js']){
    document.currentScript={src:pathToFileURL(path.join(root,file)).href};
    vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),c,{filename:file});
  }
  await c.MareGoodValley.prepare();
  return {renderer:c.MareGoodValley,data:c.MareGoodValleyData,terrain:c.MareGoodValleyTerrain};
}
function draw(renderer,camera,time,reduced=false,onlyGround=false){
  const canvas=createCanvas(camera.width,camera.height),ctx=canvas.getContext('2d');
  ctx.translate(-camera.x,-camera.y);
  assert.equal(renderer.ground(ctx,camera,camera.width,camera.height,time,reduced),true);
  if(!onlyGround){
    for(const p of renderer.props().slice().sort((a,b)=>a.base-b.base))renderer.prop(ctx,p,time,reduced);
    renderer.foreground(ctx,camera,camera.width,camera.height,time,reduced);
  }
  return canvas;
}

test('Good Valley renders independent objects at the same foot positions as its physical map',async()=>{
  const {renderer,data}=await load();
  assert.equal(renderer.state(),'ready');
  const props=renderer.props();
  assert.equal(props.length,data.props.length);
  for(const original of data.props){
    const p=props.find(o=>o.id===original.id);assert.ok(p,'missing visible object '+original.id);
    assert.equal(p.base,original.base,'depth anchor must not drift: '+p.id);
    assert.ok(p.w>0&&p.h>0);
  }
  for(const base of data.bases){
    const p=props.find(o=>o.faction===base.id&&/Outpost$/.test(o.kind));assert.ok(p);
    const canvas=createCanvas(700,700),ctx=canvas.getContext('2d');
    ctx.translate(350-p.cx,650-p.base);renderer.prop(ctx,p,0,true);
    const pixels=ctx.getImageData(0,0,700,700).data;
    assert.ok(pixels.some((v,i)=>i%4===3&&v>128),'each outpost must be an actual separate sprite');
    assert.ok(pixels.some((v,i)=>i%4===3&&v===0),'objects must retain transparency for depth ordering');
  }
});

test('Good Valley keeps dry combat ground stable while its ocean and banners move; pause freezes them',async()=>{
  const {renderer,data}=await load();
  const center={x:1760,y:1376,width:320,height:320};
  const stillA=draw(renderer,center,0,false,true),stillB=draw(renderer,center,2,false,true);
  assert.deepEqual(stillA.toBuffer('image/png'),stillB.toBuffer('image/png'),'combat floor must never ripple or slide');
  const camera={x:60,y:30,width:1300,height:950};
  const a=draw(renderer,camera,3),b=draw(renderer,camera,6);
  assert.notDeepEqual(a.toBuffer('image/png'),b.toBuffer('image/png'),'ocean and cloth should animate');
  const pausedA=draw(renderer,camera,7,true),pausedB=draw(renderer,camera,15,true);
  assert.deepEqual(b.toBuffer('image/png'),pausedA.toBuffer('image/png'),'pause retains the most recent pose');
  assert.deepEqual(pausedA.toBuffer('image/png'),pausedB.toBuffer('image/png'),'paused scenery must not tick');
  for(const base of data.bases){
    const camera={x:base.spawn.x-195,y:base.spawn.y-422,width:390,height:844};
    const pixels=draw(renderer,camera,16,true).getContext('2d').getImageData(0,0,390,844).data;
    assert.ok(pixels.every((v,i)=>i%4!==3||v===255),'narrow view must have complete ground coverage');
  }
});

test('authored shores agree with all faction spawn floors and keep ocean outside the battlefield',async()=>{
  const {data,terrain}=await load();
  assert.equal(terrain.waterAt(data,30,30),true);
  assert.equal(terrain.waterAt(data,1920,1536),false);
  for(const base of data.bases){
    assert.equal(terrain.waterAt(data,base.spawn.x,base.spawn.y),false);
    for(const exit of base.exits)assert.equal(terrain.waterAt(data,exit.x,exit.y),false);
  }
});
