'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createCanvas,Image}=require('@napi-rs/canvas'),root=path.resolve(__dirname,'..');
test('Bari uses clean neighboring barrier artwork for damaged cells without changing its logical timeline',async()=>{
 const loaded=[],previous=global.Image;global.Image=class extends Image{set src(url){this.source=url;super.src=fs.readFileSync(path.join(root,url));loaded.push(this);}get src(){return this.source;}};
 try{
  const A=require('../rank-a-system.js');assert.equal(await A.preload('akuma_bari_bari'),true);await Promise.all(loaded.map(im=>im.decode()));
  const effect=A.effects.bariPush,atlas=new Image();atlas.src=fs.readFileSync(path.join(root,effect.image));await atlas.decode();
  const source=createCanvas(atlas.width,atlas.height),sc=source.getContext('2d');sc.drawImage(atlas,0,0);
  const matte=(ctx,x=0,y=0,w=ctx.canvas.width,h=ctx.canvas.height)=>{const data=ctx.getImageData(x,y,w,h).data;let count=0;for(let i=0;i<data.length;i+=4)if(data[i]===129&&data[i+1]===125&&data[i+2]===129&&data[i+3]===255)count++;return count;};
  for(const index of [5,10,14,18]){const f=effect.frames[index];assert(matte(sc,f.x,f.y,f.w,f.h)>800,'fixture retains the original opaque source mask');}
  const c=createCanvas(384,320),ctx=c.getContext('2d'),rectangles=[];const drawImage=ctx.drawImage.bind(ctx);
  ctx.drawImage=(im,...args)=>{assert(args[0]>=0&&args[1]>=0&&args[0]+args[2]<=im.naturalWidth&&args[1]+args[3]<=im.naturalHeight,'the actual source rectangle stays inside the decoded image');rectangles.push(args.slice(0,4));return drawImage(im,...args);};
  const job={kind:'bariPush',started:0,until:1,last:0,x:160,y:180,origin:{x:160,y:180},direction:[1,0],targetId:'target',hit:true};
  const state={...A.create(),expansion:{jobs:[job],fields:[],dots:[],dome:null}},before=structuredClone({state,effect});
  for(let index=0;index<effect.frames.length;index++){
   ctx.clearRect(0,0,c.width,c.height);A.draw(ctx,state,(index+.25)/effect.frames.length,[{id:'target',x:160,y:180,hp:100,alive:true}],'front');
   assert(matte(ctx)<=1,'frame '+index+' must not display the solid gray source mask');
   if(index<24)assert(ctx.getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4===3&&v),'the barrier stays visible in active frame '+index+' (draws '+rectangles.length+')');
  }
  assert.equal(rectangles.length,effect.frames.length,'every logical frame still renders once');
  assert.deepEqual({state,effect},before,'drawing cannot change duration, frames, damage or state');
 }finally{global.Image=previous;}
});
