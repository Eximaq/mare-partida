'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createCanvas}=require('@napi-rs/canvas'),A=require('../hd-position.js');
const pixel=(c,x,y)=>[...c.getContext('2d').getImageData(x,y,1,1).data];

test('repaired material follows approved transforms without replacing the source identity',async()=>{
 const source=createCanvas(4,4),sc=source.getContext('2d');sc.fillStyle='#ff0000';sc.fillRect(0,0,4,4);
 const actor={equipment:{coat:{def:130}},appearance96:{gender:'masculino'}};
 async function view(repair){
  const session=A.session({action:'attack-firearm',direction:'east'},actor,{},createCanvas);
  const draw=capture=>session.visit(0,capture,()=>{
   const canvas=createCanvas(24,24),ctx=canvas.getContext('2d');
   const paint=repair?()=>{ctx.fillStyle='#0000ff';ctx.fillRect(6,8,5,4);}:null;
   A.blit(ctx,'coat','sleeve','original-signed-cloth',source,[6,8],1,null,null,'sleeve',[6,8],paint);
   return canvas;
  });
  draw(true);await session.finish({width:24,height:24,pivot:{x:12,y:22}},[{frame:0,phase:0}],8);
  return {session,draw};
 }
 const original=await view(false),repaired=await view(true);
 assert.deepEqual(repaired.session.targets,original.session.targets);
 const target=original.session.targets.find(t=>t.part==='*');
 const manifest=A.withPosition(A.empty(),target,'pose',[2,-1]);
 repaired.session.configure(manifest,true);
 const result=repaired.draw(false);
 assert.deepEqual(pixel(result,8,7),[0,0,255,255]);
 assert.deepEqual(pixel(result,12,7),[0,0,255,255]);
 assert.equal(pixel(result,6,8)[3],0);
 assert.equal(source.getContext('2d').getImageData(0,0,1,1).data[0],255);
});

test('repaired material is also used outside position inspection; legacy draws stay unchanged',()=>{
 const source=createCanvas(2,2),src=source.getContext('2d');src.fillStyle='#ff0000';src.fillRect(0,0,2,2);
 const canvas=createCanvas(8,8),ctx=canvas.getContext('2d');
 A.blit(ctx,'coat','panel','signed',source,[0,0],1,null,null,'panel',[0,0],()=>{ctx.fillStyle='#0000ff';ctx.fillRect(0,0,2,2);});
 assert.deepEqual(pixel(canvas,0,0),[0,0,255,255]);
 A.blit(ctx,'coat','panel','signed',source,[3,0]);
 assert.deepEqual(pixel(canvas,3,0),[255,0,0,255]);
});

test('a repaired vendor layer keeps the original alpha bounds and approved source key',async()=>{
 const original=createCanvas(8,8),old=original.getContext('2d');old.fillStyle='#ff0000';old.fillRect(3,4,2,2);
 const repaired=createCanvas(8,8),fresh=repaired.getContext('2d');fresh.fillStyle='#0000ff';fresh.fillRect(2,1,4,5);
 async function make(repair){
  const session=A.session({action:'attack-sword',direction:'north'},{equipment:{coat:{def:130}}},{},createCanvas);
  const layer={id:'sleeve',positionOwner:'coat',positionSource:'original-panel',...(repair?{positionImage:original}:{})};
  const draw=capture=>session.visit(0,capture,()=>{
   const canvas=createCanvas(16,16);A.layer(canvas.getContext('2d'),layer,repair?repaired:original,[2,2]);return canvas;
  });
  draw(true);await session.finish({width:16,height:16,pivot:{x:8,y:14}},[{frame:0,phase:0}],8);
  return {session,draw};
 }
 const before=await make(false),after=await make(true);
 assert.deepEqual(after.session.targets,before.session.targets);
 const target=before.session.targets.find(t=>t.part==='*');
 after.session.configure(A.withPosition(A.empty(),target,'pose',[1,-1]),true);
 assert.deepEqual(pixel(after.draw(false),5,2),[0,0,255,255]);
});

test('registered image repairs preserve vendor calibration while painting the new material',async()=>{
 const original=createCanvas(8,8),repaired=createCanvas(8,8);
 original.getContext('2d').fillRect(3,4,2,2);
 const ink=repaired.getContext('2d');ink.fillStyle='#0000ff';ink.fillRect(2,1,4,5);
 A.registerMaterialImage(repaired,original);
 async function make(image){
  const session=A.session({action:'attack-staff',direction:'north'},{equipment:{gloves:{def:145}}},{},createCanvas);
  const draw=capture=>session.visit(0,capture,()=>{
   const canvas=createCanvas(16,16);A.layer(canvas.getContext('2d'),{id:'hand',positionOwner:'gloves',positionSource:'signed-hand'},image,[2,2]);return canvas;
  });
  draw(true);await session.finish({width:16,height:16,pivot:{x:8,y:14}},[{frame:0,phase:0}],9);
  return {session,draw};
 }
 const before=await make(original),after=await make(repaired);
 assert.deepEqual(after.session.targets,before.session.targets);
 const target=before.session.targets.find(t=>t.part==='*');
 after.session.configure(A.withPosition(A.empty(),target,'pose',[1,-1]),true);
 assert.deepEqual(pixel(after.draw(false),5,2),[0,0,255,255]);
 assert.throws(()=>A.registerMaterialImage(createCanvas(4,4),original),/dimensions/);
});
