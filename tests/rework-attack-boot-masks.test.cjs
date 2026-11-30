'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const ROOT=path.resolve(__dirname,'..');
global.MareHDPosition=require('../hd-position.js');
const {make,cv}=require('./rework-integration-support.cjs');
for(const file of ['player-rework-hair-anatomy-hd.js','player-rework-skin-hd.js','player-rework-sword0-checkpoint.js',
 'player-rework-female-head-palette-data.js','player-rework-female-head-materials.js','player-rework-female-hair-parts-hd.js',
 'player-rework-female-shared-appearance-hd.js','player-rework-female-base-garment-hd.js','player-rework-female-body-skin-hd.js',
 'player-rework-female-atomic-north-hd.js','player-rework-female-atomic-weapon-hd.js','player-rework-female-signed-garment-hd.js',
 'player-rework-female-shared-base-hd.js'])require(path.join(ROOT,file));
const world=require('../paper-doll-96-lobby.js'),weapons=require('../tools/paper-doll-96-v3/weapons.json');
const load=require('../tools/rework-hd-test-loader.cjs').create(ROOT);
const read=file=>{const p=[path.join(ROOT,file),path.join(ROOT,'dist',file)].find(p=>fs.existsSync(p)||fs.existsSync(p+'.gz'));if(!p)throw Error('Missing fixture '+file);return JSON.parse(fs.existsSync(p)?fs.readFileSync(p):zlib.gunzipSync(fs.readFileSync(p+'.gz')));};

test('attack boot masks remove only the exterior original foot and preserve authored openings',async()=>{
 const api=make({fetchJSON:async f=>read(f),loadImage:p=>fs.existsSync(path.join(ROOT,'dist',p))&&!fs.existsSync(path.join(ROOT,p))?cv.loadImage(path.join(ROOT,'dist',p)):load(p)});
 await api.ready;await api.warmSwordCheckpoint();const manifest=read('hd-position-approved.json'),failures=[];
 async function prepare(boots,legs,weapon,action,direction,gender='masculino'){
  const equipment={coat:{def:6},gloves:{def:25},legs:{def:legs},weapon:{def:weapon},...(boots==null?{}:{boots:{def:boots}})};
  const classId={0:'sword',4:'gunner',12:'rogue',17:'strategist'}[weapon];
  const player={classId,appearance96:global.MareCharacterAppearance.normalize({gender,skinColor:'light',hairStyle:'original'}),equipment},options={consumer:'world',action,direction};
  const source=world.selectWorldHDOnly(api,weapons,player,options);assert(source);if(gender==='feminino')assert(source.femaleSharedBase);
  const bundle=await api.prepareConfiguration([{player,options}],{inspectPositions:true,resolve:()=>({player,options,source})}),view=bundle.positionView(options);
  assert.deepEqual(view.set(manifest,false),[]);return{source,bundle,view};
 }
 let maleLower;
 for(const[boots,legs,weapon,action,direction,frame,gender]of[
  [8,21,0,'attack-sword','east',1,'masculino'],[8,21,0,'attack-sword','east',1,'feminino'],
  [141,140,0,'attack-sword','east',6,'masculino'],[9,22,0,'attack-sword','east',0,'masculino'],
  [169,168,12,'attack-daggers','east',2,'masculino'],[162,161,4,'attack-firearm','east',0,'masculino'],
  [162,161,17,'attack-focus','east',0,'masculino']]){
  const q=await prepare(boots,legs,weapon,action,direction,gender),bare=boots===8||boots===141?await prepare(null,legs,weapon,action,direction,gender):null;
  try{
   assert.deepEqual([...new Set(q.view.clock.map(x=>x.frame))],[0,1,2,3,4,5,6,7]);
   const out=q.view.frame(frame),w=out.canvas.width,h=out.canvas.height,p=out.info.pivot,data=out.canvas.getContext('2d').getImageData(0,0,w,h).data;
   const row=q.source.bootTrack.phases[frame],target=q.view.targets.find(t=>t.slot==='boots'&&t.part==='sole-front');assert(target);
   if(boots===9)assert.deepEqual([row.x,row.y,row.width,row.height],[260,434,159,87],'an expanded mask must preserve the original artwork crop');
   if(boots===169)assert.deepEqual([row.x,row.y,row.width,row.height],[285,448,84,76],'the dagger mask must keep the approved art identity');
   if(bare){
    const body=bare.view.frame(frame);assert.deepEqual(body.info.pivot,p);const original=body.canvas.getContext('2d').getImageData(0,0,w,h).data;
    assert.deepEqual(data.subarray(0,(p.y-180)*w*4),original.subarray(0,(p.y-180)*w*4),'equipping a boot must preserve the scene above the cuff');
    if(boots===8){
     const i=((p.y-14)*w+p.x+41)*4;assert.equal(original[i+3],255,'the fixture point is part of the original foot');
     if(data[i+3]!==0)failures.push({boots,gender,action,frame,reason:'original heel survives outside the shoe',rgba:Array.from(data.subarray(i,i+4))});
     assert.equal(target.source,'b250a0de015760bb41393185f286e64b6b256e35930697d11b072b64c9390584');
     const lower=Buffer.from(data.subarray((p.y-238)*w*4));if(gender==='masculino')maleLower=lower;else assert.deepEqual(lower,maleLower,'both shared bodies must receive the same mask');
    }else{
     assert.equal(target.source,'67f3db7ce9c6d68099065d15f941207dee34934eda564ad064e44c2ae8a153f9');
     // Two transparent authored toe openings. They remain holes; the mask
     // must not paint over them or substitute a larger closed shoe.
     for(const[dx,dy]of[[95,-6],[-27,0]])assert.equal(data[((p.y+dy)*w+p.x+dx)*4+3],0,'the authored toe opening stays transparent');
     // A point on the deliberately exposed shin above the cuff remains
     // exactly the personalized anatomy of the unequipped consumer.
     const i=((p.y-84)*w+p.x-52)*4;assert.equal(original[i+3],255);assert.deepEqual(data.subarray(i,i+4),original.subarray(i,i+4));
    }
   }
  }finally{bare?.bundle.release();q.bundle.release();await new Promise(resolve=>setImmediate(resolve));global.gc?.();}
 }
 assert.deepEqual(failures,[],'exterior bare-foot material remains visible: '+JSON.stringify(failures));
});
