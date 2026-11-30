'use strict';
// A visible diadem owns the white hairstyle in its raster. Saved base hair
// must not leak underneath it, and must return when the item is hidden/removed.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const ROOT=path.resolve(process.env.HD_PUBLISHED_ROOT||path.join(__dirname,'..'));
const runtime=file=>require(path.join(ROOT,file));
global.MareHDPosition=runtime('hd-position.js');
const {make,cv}=require('./rework-integration-support.cjs');
for(const file of ['player-rework-hair-anatomy-hd.js','player-rework-skin-hd.js','player-rework-eye-styles-hd.js','player-rework-original-hair-helmets-hd.js',
 'player-rework-female-head-palette-data.js','player-rework-female-head-materials.js','player-rework-female-hair-parts-hd.js',
 'player-rework-female-shared-appearance-hd.js','player-rework-female-base-garment-hd.js','player-rework-female-body-skin-hd.js',
 'player-rework-female-atomic-north-hd.js','player-rework-female-atomic-weapon-hd.js','player-rework-female-signed-garment-hd.js','player-rework-female-shared-base-hd.js'])runtime(file);
const json=file=>{const p=[path.join(ROOT,file),path.join(ROOT,'dist',file)].find(p=>fs.existsSync(p)||fs.existsSync(p+'.gz'));assert(p,'Missing fixture '+file);return JSON.parse(fs.existsSync(p)?fs.readFileSync(p):zlib.gunzipSync(fs.readFileSync(p+'.gz')));};
const nativeLoad=runtime('tools/rework-hd-test-loader.cjs').create(ROOT);
const loadImage=p=>fs.existsSync(path.join(ROOT,'dist',p))&&!fs.existsSync(path.join(ROOT,p))?cv.loadImage(path.join(ROOT,'dist',p)):nativeLoad(p);
const api=make({fetchJSON:async f=>json(f),loadImage}),world=runtime('paper-doll-96-lobby.js');
const weapons=json('tools/paper-doll-96-v3/weapons.json'),positions=json('hd-position-approved.json');
let frames=0;
const actor=gender=>({classId:'brawler',appearance96:global.MareCharacterAppearance.normalize({gender,skinColor:'light',hairColor:'black',hairStyle:'original',eyeColor:'blue'}),
 equipment:{coat:{def:6},legs:{def:22},boots:{def:148},gloves:{def:25}}});
function changed(a,b,ignore=new Set()){assert.equal(a.length,b.length);let n=0;for(let j=0;j<a.length;j+=4)if(!ignore.has(j/4)&&a.readUInt32LE(j)!==b.readUInt32LE(j))n++;return n;}
async function capture(player,options,phases,renderer=api,sourceOverride){
 const saved=JSON.stringify(player),source=sourceOverride||world.selectWorldHDOnly(renderer,weapons,player,options);assert(source);
 if(player.appearance96.gender==='feminino')assert(source.femaleSharedBase,'female identity must remain on the shared body');
 const bundle=await renderer.prepareConfiguration([{player,options}],{inspectPositions:true,resolve:()=>({player,options,source})});
 try{
  const view=bundle.positionView(options);view.set(positions,false);
  const pictures=phases.map(frame=>{const c=view.frame(frame).canvas;frames++;return Buffer.from(c.getContext('2d').getImageData(0,0,c.width,c.height).data);});
  assert.equal(JSON.stringify(player),saved,'rendering must not mutate saved appearance, preferences or equipment');
  return {source,pictures,coverage:bundle.coverage};
 }finally{bundle.release();global.gc?.();}
}
(async()=>{
 await api.ready;assert.equal(api.snapshot().state,'ready');
 // The existing male South source restores its blue iris only for black hair.
 // Keep that face behavior outside this hair-ownership check: these 45 signed
 // iris samples are not hair pixels. The female and North checks stay exact.
 const southIris=new Set(global.MareReworkModularOutfitsHD.southIrisSamples().map(([x,y])=>(y-64)*512+x-64));
 assert.equal(southIris.size,45);
 for(const id of [157,136])assert.equal(global.MareHeadgear.resolve(id).hairHideMode,'full');
 for(const id of [164,178])assert.equal(global.MareHeadgear.resolve(id).hairHideMode,'none');
 assert.equal(global.MareHeadgear.resolve(157,{hidden:true}).hideHair,false);
 const blackNorth=new Map();
 for(const gender of ['masculino','feminino'])for(const [action,direction,phases]of [['walk','north',[0,8,15]],['idle','south',[0]]]){
  const player=actor(gender),look=JSON.stringify(player.appearance96),options={consumer:'world',action,direction};
  const bare=await capture(player,options,phases);
  player.equipment.head={def:157};const worn=await capture(player,options,phases);
  assert.equal(worn.source.slotRoutes.head.item,157);assert.equal(worn.source.slotRoutes.head.quality,'hd');
  const pink={...player,appearance96:{...player.appearance96,hairColor:'pink'}},colored=await capture(pink,options,phases);
  const faceOnly=gender==='masculino'&&direction==='south'?southIris:new Set();
  for(let i=0;i<phases.length;i++)assert.equal(changed(worn.pictures[i],colored.pictures[i],faceOnly),0,`${gender}/${action}/${direction}/${phases[i]}: saved hair color must not leak under the white diadem hairstyle`);
  if(direction==='north')blackNorth.set(gender,worn.pictures[0]);
  player.preferences={hideHeadgear:true};const hidden=await capture(player,options,phases);
  delete player.equipment.head;delete player.preferences;const removed=await capture(player,options,phases);
  for(let i=0;i<phases.length;i++){
   assert.equal(changed(hidden.pictures[i],bare.pictures[i]),0,'hidden diadem must restore the saved hairstyle exactly');
   assert.equal(changed(removed.pictures[i],bare.pictures[i]),0,'unequipping must restore the saved hairstyle on the same renderer');
   assert.ok(changed(worn.pictures[i],bare.pictures[i])>1000,'the actual diadem raster must remain visibly equipped');
  }
  assert.equal(JSON.stringify(player.appearance96),look);
 }
 const custom=actor('feminino');Object.assign(custom.appearance96,{hairStyle:'hair-bob',hairColor:'pink'});custom.equipment.head={def:157};
 const options={consumer:'world',action:'walk',direction:'north'},visible=await capture(custom,options,[0]);
 assert.equal(changed(visible.pictures[0],blackNorth.get('feminino')),0,'custom female hair must obey the same diadem ownership');
 delete custom.equipment.head;const customBare=await capture(custom,options,[0]);custom.equipment.head={def:157};custom.preferences={hideHeadgear:true};
 const customHidden=await capture(custom,options,[0]);assert.equal(changed(customHidden.pictures[0],customBare.pictures[0]),0,'hiding must restore the custom female bob and pink palette');
 console.log(`PASS Diadem157 shared hair ownership: ${frames} rendered frames; visible palette invariant, hidden/removed hair restored, saved appearance preserved`);
})().catch(e=>{console.error(e);process.exitCode=1;});
