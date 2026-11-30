'use strict';
// A female face/hair pass is required even when a helmet is absent or hidden.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const ROOT=path.resolve(process.env.HD_PUBLISHED_ROOT||path.join(__dirname,'..'));
const runtime=file=>require(path.join(ROOT,file));
global.MareHDPosition=runtime('hd-position.js');
const {make,cv}=runtime('tests/rework-integration-support.cjs');
for(const file of ['player-rework-hair-anatomy-hd.js','player-rework-skin-hd.js','player-rework-eye-styles-hd.js','player-rework-original-hair-helmets-hd.js',
 'player-rework-female-head-palette-data.js','player-rework-female-head-materials.js','player-rework-female-hair-parts-hd.js',
 'player-rework-female-shared-appearance-hd.js','player-rework-female-base-garment-hd.js','player-rework-female-body-skin-hd.js',
 'player-rework-female-atomic-north-hd.js','player-rework-female-atomic-weapon-hd.js','player-rework-female-signed-garment-hd.js','player-rework-female-shared-base-hd.js'])runtime(file);
const json=file=>{const p=[path.join(ROOT,file),path.join(ROOT,'dist',file)].find(p=>fs.existsSync(p)||fs.existsSync(p+'.gz'));assert(p,'Missing fixture '+file);return JSON.parse(fs.existsSync(p)?fs.readFileSync(p):zlib.gunzipSync(fs.readFileSync(p+'.gz')));};
const nativeLoad=runtime('tools/rework-hd-test-loader.cjs').create(ROOT);
const loadImage=p=>fs.existsSync(path.join(ROOT,'dist',p))&&!fs.existsSync(path.join(ROOT,p))?cv.loadImage(path.join(ROOT,'dist',p)):nativeLoad(p);
const items=runtime('item-catalog.js').create({forge:runtime('forge-system.js'),prison:runtime('prison-system.js'),haki:runtime('haki-system.js'),akuma:runtime('akuma-system.js'),hakiProgression:runtime('haki-progression.js')}).items;
const api=make({fetchJSON:async f=>json(f),loadImage}),world=runtime('paper-doll-96-lobby.js');
const weapons=json('tools/paper-doll-96-v3/weapons.json'),positions=json('hd-position-approved.json');


const actor=(gender,weapon)=>({classId:items[weapon].type,appearance96:global.MareCharacterAppearance.normalize({gender,skinColor:'light',hairColor:'black',hairStyle:'original',eyeColor:'blue'}),equipment:{coat:{def:130},legs:{def:22},boots:{def:148},gloves:{def:25},weapon:{def:weapon}}});
async function capture(player,direction,all=true){
 const options={consumer:'world',action:'attack-focus',direction},saved=JSON.stringify(player),source=world.selectWorldHDOnly(api,weapons,player,options);assert(source);
 const bundle=await api.prepareConfiguration([{player,options}],{inspectPositions:true,resolve:()=>({player,options,source})});
 try{
  const v=bundle.positionView(options);assert.deepEqual(v.set(positions,false),[]);const frames=[];
  for(const frame of all?[...new Set(v.clock.map(x=>x.frame))]:[4]){
   const o=v.frame(frame);frames.push({frame,info:o.info,width:o.canvas.width,pad:o.info.pivot.x-256,pixels:Buffer.from(o.canvas.getContext('2d').getImageData(0,0,o.canvas.width,o.canvas.height).data)});
  }
  assert.equal(JSON.stringify(player),saved,'drawing preserves saved appearance/equipment/preferences');return {source,clock:v.clock,frames};
 }finally{bundle.release();global.gc?.();}
}
function crop(f,[x0,y0,x1,y1]){const out=[];for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){const i=((y+f.pad)*f.width+x+f.pad)*4;out.push(...f.pixels.subarray(i,i+4));}return Buffer.from(out);}
(async()=>{
 await api.ready;assert.equal(api.snapshot().state,'ready');let frames=0;
 for(const weapon of [122,17])for(const direction of ['east','west']){
  const player=actor('feminino',weapon),saved=JSON.stringify(player.appearance96),bare=await capture(player,direction);
  player.equipment.head={def:143};player.preferences={hideHeadgear:true};const hidden=await capture(player,direction);
  assert.deepEqual(hidden.clock,bare.clock);assert.equal(bare.frames.length,8);assert.equal(hidden.source.femaleSharedBase.nativeHeadgear,undefined);
  for(let n=0;n<bare.frames.length;n++){
   const b=bare.frames[n],h=hidden.frames[n];assert(b.info.femaleHeadIdentity&&h.info.femaleHeadIdentity,'actual female identity reaches every frame');assert.equal(Buffer.compare(b.pixels,h.pixels),0,'hidden helmet must be identical to the uncovered saved identity');frames+=2;
  }
  delete player.equipment.head;delete player.preferences;const removed=await capture(player,direction,false),gold=bare.frames.find(x=>x.frame===4);
  assert.equal(Buffer.compare(removed.frames[0].pixels,gold.pixels),0,'removing hidden equipment retains the same face/hair');assert.equal(JSON.stringify(player.appearance96),saved);
  const malePlayer=actor('masculino',weapon),male=(await capture(malePlayer,direction,false)).frames[0],face=direction==='east'?[276,141,301,169]:[211,141,236,169];
  assert.notEqual(Buffer.compare(crop(gold,face),crop(male,face)),0,'a male face cannot satisfy female head ownership');
  assert.equal(Buffer.compare(crop(gold,[0,240,512,512]),crop(male,[0,240,512,512])),0,'clothing and weapon remain shared below the head');
  player.equipment.head={def:143};const visible=await capture(player,direction,false);
  assert(visible.frames[0].info.femaleHeadIdentity,'visible helmet retains actual female identity');
  assert.notEqual(Buffer.compare(visible.frames[0].pixels,gold.pixels),0,'visible helmet must render');
  assert.equal(Buffer.compare(crop(visible.frames[0],[0,240,512,512]),crop(gold,[0,240,512,512])),0,'helmet visibility preserves body and weapon');
  malePlayer.equipment.head={def:143};const maleVisible=(await capture(malePlayer,direction,false)).frames[0];
  assert.notEqual(Buffer.compare(crop(visible.frames[0],face),crop(maleVisible,face)),0,'visible helmet cannot substitute a male face');
  assert.equal(JSON.stringify(player.appearance96),saved);
  console.log('PASS focus'+weapon,direction,'eight phases bare=hidden143; removal, visible143, male face/body controls');
 }
 console.log('PASS uncovered female focus17/122:',frames,'cycle frames; E/W bare=hidden143, visible143, restored appearance, distinct face and shared body');
})().catch(e=>{console.error(e);process.exitCode=1;});
