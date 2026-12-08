'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),Module=require('node:module');
const ROOT=process.env.HD_FOCUS_FIT_ROOT||path.resolve(__dirname,'..');
if(process.env.HD_FOCUS_FIT_WEAPON){const file=path.join(ROOT,'player-rework-weapon-native-hd.js'),m=new Module(file,module);m.filename=file;m.paths=Module._nodeModulePaths(ROOT);m._compile(fs.readFileSync(process.env.HD_FOCUS_FIT_WEAPON,'utf8'),file);m.loaded=true;require.cache[file]=m;}
const from=file=>require(path.join(ROOT,file));global.MareHDPosition=from('hd-position.js');const {make,cv}=require('./rework-integration-support.cjs');
for(const file of ['player-rework-hair-anatomy-hd.js','player-rework-skin-hd.js','player-rework-sword0-checkpoint.js','player-rework-female-head-palette-data.js','player-rework-female-head-materials.js','player-rework-female-hair-parts-hd.js','player-rework-female-shared-appearance-hd.js','player-rework-female-base-garment-hd.js','player-rework-female-body-skin-hd.js','player-rework-female-atomic-north-hd.js','player-rework-female-atomic-weapon-hd.js','player-rework-female-signed-garment-hd.js','player-rework-female-shared-base-hd.js'])from(file);
const world=from('paper-doll-96-lobby.js'),weapons=from('tools/paper-doll-96-v3/weapons.json'),load=require('../tools/rework-hd-test-loader.cjs').create(ROOT),read=file=>{const p=[path.join(ROOT,file),path.join(ROOT,'dist',file)].find(p=>fs.existsSync(p)||fs.existsSync(p+'.gz'));return JSON.parse(fs.existsSync(p)?fs.readFileSync(p):zlib.gunzipSync(fs.readFileSync(p+'.gz')));};
test('North focus coats keep the flexed elbow covered with their own cloth on both bodies',async()=>{
 const api=make({fetchJSON:async f=>read(f),loadImage:p=>fs.existsSync(path.join(ROOT,'dist',p))&&!fs.existsSync(path.join(ROOT,p))?cv.loadImage(path.join(ROOT,'dist',p)):load(p)});await api.ready;await api.warmSwordCheckpoint();const positions=read('hd-position-approved.json'),points={2:[370,296],3:[383,272],5:[386,274],6:[364,282]},errors=[],seen={};
 for(const gender of ['masculino','feminino']){
  let bare;
  for(const coat of [null,130,137,172]){const player={classId:'strategist',appearance96:global.MareCharacterAppearance.normalize({gender,skinColor:'light',hairStyle:'original'}),equipment:{legs:{def:22},boots:{def:148},gloves:{def:25},weapon:{def:17},...(coat==null?{}:{coat:{def:coat}})}},options={consumer:'world',action:'attack-focus',direction:'north'},source=world.selectWorldHDOnly(api,weapons,player,options);assert(source);if(gender==='feminino')assert(source.femaleSharedBase);
   const bundle=await api.prepareConfiguration([{player,options}],{inspectPositions:true,resolve:()=>({player,options,source})}),v=bundle.positionView(options);assert.deepEqual(v.set(positions,false),[]);
   try{const samples={};for(const [f,[x,y]]of Object.entries(points)){const o=v.frame(Number(f));samples[f]=Buffer.from(o.canvas.getContext('2d').getImageData(x,y,1,1).data);}
    if(coat===null){bare=samples;continue;}
    for(const f of Object.keys(points))if(samples[f].equals(bare[f]))errors.push({gender,coat,frame:Number(f),reason:'elbow exposed'});
    const values=Buffer.concat(Object.values(samples));if(gender==='masculino')seen[coat]=values;else assert.deepEqual(values,seen[coat]);
   }finally{bundle.release();global.gc?.();}
  }
 }
 assert.deepEqual(errors,[],'North focus elbow falls outside its upper sleeve');
});
