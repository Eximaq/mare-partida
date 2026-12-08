'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),Module=require('node:module');
const ROOT=process.env.HD_GLOVE_FIT_ROOT||path.resolve(__dirname,'..');
if(process.env.HD_GLOVE_FIT_NATIVE){const file=path.join(ROOT,'player-rework-native-hd.js'),m=new Module(file,module);m.filename=file;m.paths=Module._nodeModulePaths(ROOT);m._compile(fs.readFileSync(process.env.HD_GLOVE_FIT_NATIVE,'utf8'),file);m.loaded=true;require.cache[file]=m;}
const from=file=>require(path.join(ROOT,file));global.MareHDPosition=from('hd-position.js');
const {make,cv}=require('./rework-integration-support.cjs');
for(const file of ['player-rework-hair-anatomy-hd.js','player-rework-skin-hd.js','player-rework-sword0-checkpoint.js',
 'player-rework-female-head-palette-data.js','player-rework-female-head-materials.js','player-rework-female-hair-parts-hd.js',
 'player-rework-female-shared-appearance-hd.js','player-rework-female-base-garment-hd.js','player-rework-female-body-skin-hd.js',
 'player-rework-female-atomic-north-hd.js','player-rework-female-atomic-weapon-hd.js','player-rework-female-signed-garment-hd.js',
 'player-rework-female-shared-base-hd.js'])from(file);
const world=from('paper-doll-96-lobby.js'),weapons=from('tools/paper-doll-96-v3/weapons.json'),load=require('../tools/rework-hd-test-loader.cjs').create(ROOT);
const read=file=>{const p=[path.join(ROOT,file),path.join(ROOT,'dist',file)].find(p=>fs.existsSync(p)||fs.existsSync(p+'.gz'));if(!p)throw Error('Missing fixture '+file);return JSON.parse(fs.existsSync(p)?fs.readFileSync(p):zlib.gunzipSync(fs.readFileSync(p+'.gz')));};

test('gloves cover the visible north fist and keep open-focus fingers separate from the cuff',async()=>{
 const api=make({fetchJSON:async f=>read(f),loadImage:p=>fs.existsSync(path.join(ROOT,'dist',p))&&!fs.existsSync(path.join(ROOT,p))?cv.loadImage(path.join(ROOT,'dist',p)):load(p)});await api.ready;await api.warmSwordCheckpoint();
 const manifest=read('hd-position-approved.json'),samples={north:[[372,209],[368,216],[365,223]],south:[[328,243],[341,240],[359,245],[336,266]]},errors=[],seen={};
 async function render(direction,item,gender){const options={consumer:'world',action:direction==='north'?'attack-unarmed':'attack-focus',direction},player={classId:direction==='north'?'brawler':'healer',appearance96:global.MareCharacterAppearance.normalize({gender,skinColor:'light',hairStyle:'original'}),equipment:{coat:{def:6},legs:{def:22},boots:{def:148},...(item==null?{}:{gloves:{def:item}}),...(direction==='south'?{weapon:{def:31}}:{})}};
 const source=world.selectWorldHDOnly(api,weapons,player,options);assert(source);if(gender==='feminino')assert(source.femaleSharedBase);
 const bundle=await api.prepareConfiguration([{player,options}],{inspectPositions:true,resolve:()=>({player,options,source})}),view=bundle.positionView(options);assert.deepEqual(view.set(manifest,false),[]);
 try{const out={};for(const f of [1,4]){const o=view.frame(f);assert.equal(o.canvas.width,640);out[f]=Buffer.from(o.canvas.getContext('2d').getImageData(0,0,640,640).data);}return out;}finally{bundle.release();global.gc?.();}}
 for(const direction of ['north','south'])for(const gender of ['masculino','feminino']){
  const bare=await render(direction,null,gender);
  for(const item of [25,173]){const out=await render(direction,item,gender);
   for(const [x,y] of samples[direction]){const p=(y*640+x)*4;try{assert.notDeepEqual(out[4].subarray(p,p+3),bare[4].subarray(p,p+3),direction+' glove'+item+' missing hand coverage '+x+','+y);}catch(e){errors.push(e.message);}}
   // In the tucked opening pose the visible rounded point is the elbow;
   // the fist is behind the torso and must not be painted onto that elbow.
   if(direction==='north')for(let y=270;y<306;y++)for(let x=360;x<400;x++){const p=(y*640+x)*4;assert.deepEqual(out[1].subarray(p,p+4),bare[1].subarray(p,p+4),'occluded fist painted over elbow');}
   const rgba=Buffer.concat(samples[direction].map(([x,y])=>out[4].subarray((y*640+x)*4,(y*640+x)*4+4))),key=direction+'/'+item;
   if(gender==='masculino')seen[key]=rgba;else assert.deepEqual(rgba,seen[key],'shared glove pixels differ '+key);
  }
 }
 assert.deepEqual(errors,[],'glove coverage regression');
});
