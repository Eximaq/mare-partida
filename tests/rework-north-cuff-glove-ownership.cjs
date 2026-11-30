'use strict';
// Regression: the C137 bare-hand repair must not repaint an equipped glove.
// The two exposed fingertip samples were checked in the approved proposal;
// their skin and glove colors are deliberately independent of the compositor.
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
const load=runtime('tools/rework-hd-test-loader.cjs').create(ROOT);
const loadImage=p=>fs.existsSync(path.join(ROOT,'dist',p))&&!fs.existsSync(path.join(ROOT,p))?cv.loadImage(path.join(ROOT,'dist',p)):load(p);
const api=make({fetchJSON:async f=>json(f),loadImage});
const world=runtime('paper-doll-96-lobby.js'),weapons=json('tools/paper-doll-96-v3/weapons.json'),positions=json('hd-position-approved.json');
const pixel=(c,x,y)=>Array.from(c.getContext('2d').getImageData(x,y,1,1).data);
const samples={0:[[199,297],[312,297]],8:[[199,297],[312,297]],15:[[199,300],[312,294]]};
(async()=>{
 await api.ready;assert.equal(api.snapshot().state,'ready');let frames=0;
 for(const gender of ['masculino','feminino'])for(const action of ['idle','walk'])for(const gloves of [null,138]){
  const player={classId:'brawler',appearance96:global.MareCharacterAppearance.normalize({gender,skinColor:'light',hairColor:'black',hairStyle:gender==='feminino'?'hair-bob':'original'}),
   equipment:{coat:{def:137},legs:{def:22},boots:{def:148},...(gloves==null?{}:{gloves:{def:gloves}})}};
  const saved=JSON.stringify(player),options={consumer:'world',action,direction:'north'},source=world.selectWorldHDOnly(api,weapons,player,options);
  assert(source);if(gender==='feminino')assert(source.femaleSharedBase,'female must retain the shared body route');
  const bundle=await api.prepareConfiguration([{player,options}],{inspectPositions:true,resolve:()=>({player,options,source})});
  try{
   const view=bundle.positionView(options);assert(view);view.set(positions,false);
   for(const frame of action==='idle'?[0]:[0,8,15]){
    const c=view.frame(frame).canvas;
    for(const [side,[x,y]]of samples[frame].entries()){
     const expected=gloves==null?(side===0?[243,169,121,255]:[248,165,116,255]):[56,32,25,255];
     assert.deepEqual(pixel(c,x,y),expected,`${gender}/${action}/${frame}: ${gloves==null?'unequipped hand must keep its skin':'equipped glove must remain visible'} (${side})`);
    }
    frames++;
   }
  }finally{bundle.release();global.gc?.();}
  assert.equal(JSON.stringify(player),saved,'composition must preserve saved appearance and equipment');
 }
 // An unavailable glove is not a mounted glove: the normal slot-recovery path
 // must retain the hand repair while diagnosing the failed garment.
 const player={classId:'brawler',appearance96:global.MareCharacterAppearance.normalize({gender:'masculino',skinColor:'light',hairColor:'black'}),
  equipment:{coat:{def:137},legs:{def:22},boots:{def:148},gloves:{def:138}}};
 const options={consumer:'world',action:'idle',direction:'north'},source=world.selectWorldHDOnly(api,weapons,player,options);
 const failed=source.pack.directions.north.layers.find(l=>source.slotResolution.gloves.layers.includes(l.id)).source;
 const broken=make({fetchJSON:async f=>json(f),loadImage:file=>file.endsWith('/'+failed+'.png')?Promise.reject(Error('test missing glove raster')):loadImage(file)});
 await broken.ready;
 const bundle=await broken.prepareConfiguration([{player,options}],{inspectPositions:true,resolve:()=>({player,options,source})});
 try{
  assert.deepEqual(bundle.coverage[0].omitted,['gloves']);assert.equal(bundle.coverage[0].slotResolution.gloves.state,'load-failed');
  const view=bundle.positionView(options);view.set(positions,false);const c=view.frame(0).canvas;
  assert.deepEqual(pixel(c,199,297),[243,169,121,255]);assert.deepEqual(pixel(c,312,297),[248,165,116,255]);frames++;
 }finally{bundle.release();global.gc?.();}
 console.log(`PASS North C137 hand ownership: ${frames} rendered frames, both genders, equipped, bare and failed-load hands`);
})().catch(e=>{console.error(e);process.exitCode=1;});
