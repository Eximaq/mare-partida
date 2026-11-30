'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {cv}=require('./rework-integration-support.cjs');
const position=require('../hd-position.js');
const weapon=require('../player-rework-weapon-native-hd.js').create({schema:'native-hd-weapon-layers-v1',records:[]},
 {makeCanvas:cv.createCanvas});

test('corrected leg pixels retain approved placement through their original calibration identity',async()=>{
 const oldKey='a'.repeat(64),newKey='b'.repeat(64),url=k=>'tools/rework-combat-wardrobe/assets/'+k+'.png';
 const old=cv.createCanvas(3,3),fixed=cv.createCanvas(3,3);
 old.getContext('2d').fillStyle='#9b642d';old.getContext('2d').fillRect(0,0,3,3);
 fixed.getContext('2d').drawImage(old,0,0);fixed.getContext('2d').clearRect(1,1,1,1);
 async function mounted(plate,image){
  const session=position.session({action:'attack-sword',direction:'south'},
   {appearance96:{gender:'masculino'},equipment:{weapon:{def:0},boots:{def:8}}},{},cv.createCanvas);
  const draw=(capture=false)=>session.visit(0,capture,()=>{
   const canvas=cv.createCanvas(640,640);
   weapon.paintSouthFirearmLegs(canvas.getContext('2d'),
    [{owner:'boots',track:[{front:plate,rear:null,cut:[],guard:[]}]}],0,new Map([[url(plate[0]),image]]));
   return {canvas};
  }).canvas;
  draw(true);await session.finish({width:640,height:640,pivot:{x:320,y:512}},[0],12);
  return {session,draw};
 }
 const before=await mounted([oldKey,300,450],old),after=await mounted([newKey,300,450,oldKey],fixed);
 const target=s=>s.targets.find(t=>t.slot==='boots'&&t.part==='*');
 const {limits,...identity}=target(before.session);
 assert.equal(target(after.session).source,identity.source,'repair must not orphan the approved position');
 const manifest={...position.empty(),records:[{...identity,cycle:[2,-1],phases:{}}]};
 assert.deepEqual(after.session.configure(manifest,true),[]);
 const actual=after.draw(),expected=cv.createCanvas(640,640);expected.getContext('2d').drawImage(fixed,302,449);
 assert.deepEqual(actual.getContext('2d').getImageData(0,0,640,640).data,
  expected.getContext('2d').getImageData(0,0,640,640).data);
});
