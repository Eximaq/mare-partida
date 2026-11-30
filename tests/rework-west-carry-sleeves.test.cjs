'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const ROOT=path.resolve(__dirname,'..'),{make,cv}=require('./rework-integration-support.cjs');
for(const file of ['player-rework-hair-anatomy-hd.js','player-rework-skin-hd.js','player-rework-sword0-checkpoint.js',
 'player-rework-female-head-palette-data.js','player-rework-female-head-materials.js','player-rework-female-hair-parts-hd.js',
 'player-rework-female-shared-appearance-hd.js','player-rework-female-base-garment-hd.js','player-rework-female-body-skin-hd.js',
 'player-rework-female-atomic-north-hd.js','player-rework-female-atomic-weapon-hd.js','player-rework-female-signed-garment-hd.js',
 'player-rework-female-shared-base-hd.js'])require(path.join(ROOT,file));
const world=require('../paper-doll-96-lobby.js'),weapons=require('../tools/paper-doll-96-v3/weapons.json');
const load=require('../tools/rework-hd-test-loader.cjs').create(ROOT);

test('unarmed frozen long sleeves cover the forearm and remain below the glove on both bodies',async()=>{
 const api=make({fetchJSON:async file=>{
  const p=[path.join(ROOT,file),path.join(ROOT,'dist',file)].find(p=>fs.existsSync(p)||fs.existsSync(p+'.gz'));
  if(!p)throw Error('Missing fixture '+file);
  return JSON.parse(fs.existsSync(p)?fs.readFileSync(p):zlib.gunzipSync(fs.readFileSync(p+'.gz')));
 },loadImage:p=>fs.existsSync(path.join(ROOT,'dist',p))&&!fs.existsSync(path.join(ROOT,p))?cv.loadImage(path.join(ROOT,'dist',p)):load(p)});
 await api.ready;await api.warmSwordCheckpoint();
 const long=[130,137,144,158,165,172,179],short=[6,7,151];
 for(const coat of [...long,...short])for(const gender of ['masculino','feminino'])for(const action of ['walk','idle']){
  const player={classId:'brawler',appearance96:global.MareCharacterAppearance.normalize({gender,hairStyle:gender==='feminino'?'hair-bob':'original'}),
   equipment:{coat:{def:coat},legs:{def:22},boots:{def:148},gloves:{def:131}}};
  const source=world.selectWorldHDOnly(api,weapons,player,{consumer:'world',action,direction:'west'});
  assert(source);if(gender==='feminino')assert(source.femaleSharedBase);
  const layers=source.pack.directions.west.layers,arm=layers.find(l=>l.id==='handNear');
  const sleeves=layers.filter(l=>l.binding?.kind==='fixed'&&/-(?:right|left|near|far)-lower$/i.test(l.id));
  const glove=layers.find(l=>/glove/.test(l.id));
  if(long.includes(coat)){
   assert.equal(sleeves.length,1,'one registered near forearm panel for coat '+coat);
   assert(glove,'equipped glove must retain its own layer');
   assert(sleeves[0].depth>arm.depth,'coat '+coat+' / '+gender+' / '+action+' must cover the anatomical forearm');
   assert(sleeves[0].depth<glove.depth,'coat '+coat+' must not cover the equipped glove');
  }else{
   assert.equal(sleeves.length,0,'short-sleeve coat '+coat+' must not gain a frozen forearm panel');
   for(const l of layers.filter(l=>/coat.*(?:right|left)-(?:upper|lower)$/i.test(l.id)))assert(l.depth<arm.depth,'preserve short sleeve '+l.id);
  }
 }
});
