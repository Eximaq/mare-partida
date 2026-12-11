'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const ROOT=path.resolve(__dirname,'..'),FRUIT='akuma_inu_dachshund';

async function renderer(){
 class AssetImage{
  constructor(){this.complete=false;this.naturalWidth=0;this.naturalHeight=0;}
  set src(url){this.ready=loadImage(path.join(ROOT,url)).then(image=>{
   this.native=image;this.complete=true;this.naturalWidth=image.width;this.naturalHeight=image.height;
  });}
  decode(){return this.ready;}
 }
 const runtime=vm.createContext({Image:AssetImage,console});
 for(const file of ['sprite-combat-v2-data.js','zoan-art.js','sprite-combat-v2.js'])
  vm.runInContext(fs.readFileSync(path.join(ROOT,file),'utf8'),runtime,{filename:file});
 assert.equal(await runtime.MareSpriteCombatV2.prepare('inu'),true,'all native Dachshund sheets decode');
 const canvas=createCanvas(512,512),ctx=canvas.getContext('2d');
 const drawImage=ctx.drawImage.bind(ctx);let transform;
 ctx.drawImage=(image,...args)=>{transform=args;drawImage(image.native,...args);};
 function render(action,direction,progress=0,fit=null){
  ctx.clearRect(0,0,512,512);
  assert.equal(runtime.MareZoanArt.draw(ctx,FRUIT,256,400,{action,direction,progress,scale:74/48,fit}),true);
  const pixels=ctx.getImageData(0,0,512,512).data;
  let left=512,right=-1,top=512,bottom=-1;
  for(let y=0;y<512;y++)for(let x=0;x<512;x++)if(pixels[(y*512+x)*4+3]){
   left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
  }
  assert.ok(right>=left&&bottom>=top,'the frame must draw real opaque pixels');
  return {width:right-left+1,height:bottom-top+1,bottom,factor:transform[6]/transform[2]};
 }
 return {render,runtime};
}

test('Dachshund lateral proportions remain comparable to north and grounded across idle/attack',async()=>{
 const {render}=await renderer();
 const north=render('idle','back'),south=render('idle','front');
 assert.ok(Math.abs(north.height-south.height)<=2,'the approved front and back reference remains coherent');
 for(const direction of ['left','right']){
  const idle=render('idle',direction);
  // The approved #517 side view is long and low, approximately 110 px wide.
  assert.ok(idle.width>=108&&idle.width<=113,JSON.stringify({direction,idle}));
  assert.ok(idle.height>=north.height*.64&&idle.height<=north.height*.70,JSON.stringify({direction,idle,north}));
  const attack=render('attack',direction);
  assert.ok(Math.abs(attack.height-idle.height)<=2,'starting an attack must not resize the body');
  assert.ok(Math.abs(attack.width-idle.width)<=2,'different source cell sizes must not resize the body');
  assert.ok(Math.abs(attack.bottom-idle.bottom)<=1,'switching action must preserve the foot anchor');
  assert.ok(Math.abs(idle.bottom-399)<=1,'the enlarged feet stay at the world ground point');
 }
 for(const direction of ['front','back','left','right']){
  const preview=render('idle',direction,0,64);
  assert.ok(Math.max(preview.width,preview.height)<=65,'portrait fit still bounds the enlarged silhouette');
 }
});

test('Dachshund attack frames keep a fixed body scale in every direction',async()=>{
 const {render,runtime}=await renderer();
 for(const direction of ['south','north','east','west']){
  const clip=runtime.MareSpriteCombatV2.resolve('inu','attack',direction).clip;
  const frames=Array.from({length:clip.frames},(_,frame)=>render('attack',direction,frame/clip.frames));
  assert.ok(frames.every(frame=>frame.factor===frames[0].factor),'animation poses must not trigger frame-by-frame resizing');
  const widths=frames.map(frame=>frame.width),heights=frames.map(frame=>frame.height);
  assert.ok(Math.max(...widths)-Math.min(...widths)<=6,'the native bite keeps the same body width');
  const authoredHeights=clip.bounds.map(([left,top,right,bottom])=>(bottom-top)*frames[0].factor);
  assert.ok(Math.max(...heights)-Math.min(...heights)<=Math.max(...authoredHeights)-Math.min(...authoredHeights)+2,'the crouch stays within its native pixel range');
 }
});
