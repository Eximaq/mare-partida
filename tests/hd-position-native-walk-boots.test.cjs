'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),crypto=require('node:crypto');
const ROOT=path.resolve(__dirname,'..'),A=require('../hd-position.js');
global.MareHDPosition=A;
const {make,cv}=require('./rework-integration-support.cjs');
for(const file of ['player-rework-hair-anatomy-hd.js','player-rework-skin-hd.js','player-rework-sword0-checkpoint.js',
 'player-rework-female-head-palette-data.js','player-rework-female-head-materials.js','player-rework-female-hair-parts-hd.js',
 'player-rework-female-shared-appearance-hd.js','player-rework-female-base-garment-hd.js','player-rework-female-body-skin-hd.js',
 'player-rework-female-atomic-north-hd.js','player-rework-female-atomic-weapon-hd.js','player-rework-female-signed-garment-hd.js',
 'player-rework-female-shared-base-hd.js'])require(path.join(ROOT,file));
const world=require('../paper-doll-96-lobby.js'),weapons=require('../tools/paper-doll-96-v3/weapons.json');
const approved=require('../hd-position-approved.json'),load=require('../tools/rework-hd-test-loader.cjs').create(ROOT);
const pixels=c=>crypto.createHash('sha256').update(c.getContext('2d').getImageData(0,0,c.width,c.height).data).digest('hex');

test('approved walking boots retain native foot motion on both shared bodies',async()=>{
 const api=make({fetchJSON:async file=>{
  const p=[path.join(ROOT,file),path.join(ROOT,'dist',file)].find(p=>fs.existsSync(p)||fs.existsSync(p+'.gz'));
  if(!p)throw Error('Missing fixture '+file);
  return JSON.parse(fs.existsSync(p)?fs.readFileSync(p):zlib.gunzipSync(fs.readFileSync(p+'.gz')));
 },loadImage:p=>fs.existsSync(path.join(ROOT,'dist',p))&&!fs.existsSync(path.join(ROOT,p))?cv.loadImage(path.join(ROOT,'dist',p)):load(p)});
 await api.ready;await api.warmSwordCheckpoint();
 const pairs=[[8,21],[9,22],[134,133],[141,140],[148,147],[155,154],[162,161],[169,168],[176,175],[183,182]];
 const cases=pairs.map(([boot,pant])=>({boot,pant,direction:'south'})).concat(
  pairs.filter(([boot])=>[148,176,183].includes(boot)).map(([boot,pant])=>({boot,pant,direction:'north'})));
 const parity=new Map();
 for(const {boot,pant,direction} of cases)for(const gender of ['masculino','feminino']){
  const player={classId:'sword',appearance96:global.MareCharacterAppearance.normalize({gender,hairStyle:gender==='feminino'?'hair-bob':'original'}),
   equipment:{weapon:{def:0},coat:{def:6},legs:{def:pant},boots:{def:boot},gloves:{def:25}}};
  const options={consumer:'world',action:'walk',direction},source=world.selectWorldHDOnly(api,weapons,player,options);
  assert(source);if(gender==='feminino')assert(source.femaleSharedBase);
  const bundle=await api.prepareConfiguration([{player,options}],{inspectPositions:true,resolve:()=>({player,options,source})});
  try{
   const v=bundle.positionView(options),native={...approved,records:approved.records.filter(r=>!(r.slot==='boots'&&r.item===boot&&r.action==='walk'&&r.direction===direction))};
   assert.deepEqual(v.set(native,false),[]);
   const expected=new Map([0,2,8,15].map(f=>[f,pixels(v.frame(f).canvas)]));
   assert.deepEqual(v.set(approved,false),[]);
   for(const f of [0,2,8,15]){
    const frame=v.frame(f),canvas=frame.canvas;
    assert.equal(pixels(canvas),expected.get(f),'boot '+boot+' / '+direction+' / '+gender+' / frame '+f+' must follow its native foot');
    const lower=canvas.getContext('2d').getImageData(frame.info.pivot.x-160,frame.info.pivot.y-240,320,260).data;
    const hash=crypto.createHash('sha256').update(lower).digest('hex'),key=[boot,direction,f].join('/');
    if(gender==='masculino')parity.set(key,hash);else assert.equal(hash,parity.get(key),'shared lower body '+key);
   }
  }finally{bundle.release();global.gc?.();}
 }
 // Lateral boots still require their own registered correction. A blanket
 // reset would detach #9 from the feet in this direction.
 const lateral=approved.records.find(r=>r.slot==='boots'&&r.item===9&&r.action==='walk'&&r.direction==='east'&&r.part==='foot:near'&&r.range==='direction');
 assert.deepEqual(lateral.cycle,[21,24]);
});
