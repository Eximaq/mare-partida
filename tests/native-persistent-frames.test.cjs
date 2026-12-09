'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {make,cv}=require('./rework-integration-support.cjs');
const actor={characterId:'private-character-not-a-raster-key',appearance96:{gender:'masculino',hairStyle:'original'},equipment:{}};
const options={action:'idle',direction:'south',consumer:'world'};
const source={id:'persistent-frame-fixture',body:'male',direction:'south',action:'idle',hdKind:'base',sourceRefs:['fixture-png'],
 pack:{frame:{width:128,height:128},pivot:{x:64,y:112},density:4,directions:{south:{
  clip:{frames:1,fps:1,loop:false},rest:{},poses:[{}],layers:[{id:'torso',slot:'body',source:'fixture-png',binding:{kind:'fixed'},depth:0}]
 }}}};
const pose={player:actor,options};
const request={bakePositions:true,compactFrames:true,persistFrames:true,assetRevision:'native96-fixture',resolve:()=>({...pose,source})};
const frames=()=>new Map([[0,{canvas:cv.createCanvas(4,4),info:{width:4,height:4,pivot:{x:2,y:3},density:4,visualHeight:3}}]]);

test('a validated persistent pose bypasses PNG loading and composition but keeps current routing',async()=>{
 const previous=global.MareReworkFrameCache,calls=[];
 global.MareReworkFrameCache={key:async meta=>{calls.push(['key',meta]);return 'fixture-key';},load:async(key,meta)=>{calls.push(['load',meta]);return {frames:frames(),diagnostics:['saved adjustment diagnostic']};},save:()=>{throw Error('a hit must not rewrite its PNGs');}};
 try{
  const native=make({loadImage:async()=>{throw Error('unexpected source PNG load');}});await native.ready;
  const bundle=await native.prepareConfiguration([pose],request);
  assert.equal(bundle.coverage[0].source,source.id);
  assert.equal(bundle.coverage[0].frames,1);
  assert.deepEqual(bundle.positionView(options).diagnostics,['saved adjustment diagnostic']);
  assert.deepEqual(calls[1][1].expectedFrames,[0]);
  assert.equal(calls[0][1].sourceKey.includes(actor.characterId),false,'persistent identity must not contain the player id');
  assert.equal(calls[0][1].assetRevision,request.assetRevision);
  bundle.release();
 }finally{global.MareReworkFrameCache=previous;}
});

test('successful composition schedules persistence without waiting for storage',async()=>{
 const previous=global.MareReworkFrameCache;let scheduled=null;
 global.MareReworkFrameCache={key:async()=> 'fixture-key',load:async()=>null,save:(key,payload)=>{scheduled={key,payload};return new Promise(()=>{});}};
 try{
  const image=cv.createCanvas(512,512);image.getContext('2d').fillRect(248,420,16,24);
  const native=make({loadImage:async()=>image});await native.ready;
  const bundle=await native.prepareConfiguration([pose],request);
  assert(scheduled,'the complete local pose should become reusable on reload');
  assert.equal(scheduled.key,'fixture-key');assert.equal(scheduled.payload.frames.size,1);
  assert(bundle.byteSize>0);bundle.release();
 }finally{global.MareReworkFrameCache=previous;}
});

test('other consumers and unavailable persistence use the original composition path',async()=>{
 const previous=global.MareReworkFrameCache;let keys=0,reads=0;
 global.MareReworkFrameCache={key:async()=>{keys++;throw Error('storage unavailable');},load:async()=>{reads++;return null;}};
 try{
  const image=cv.createCanvas(512,512);image.getContext('2d').fillRect(248,420,16,24);
  const native=make({loadImage:async()=>image});await native.ready;
  const world=await native.prepareConfiguration([pose],request);assert(world.byteSize>0);world.release();
  assert.equal(keys,1);assert.equal(reads,0);
  for(const overrides of [{persistFrames:false},{bakePositions:false},{compactFrames:false}]){
   const bundle=await native.prepareConfiguration([pose],{...request,...overrides});assert(bundle.byteSize>0);bundle.release();
  }
  const partial=await native.prepareConfiguration([pose],{...request,resolve:()=>({...pose,source:{...source,omitted:['coat']}})});
  assert.deepEqual(partial.coverage[0].omitted,['coat']);partial.release();
  assert.equal(keys,1,'previews, workbench and unopted consumers must not use persistent world frames');
 }finally{global.MareReworkFrameCache=previous;}
});
