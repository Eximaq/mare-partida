'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),Module=require('node:module');
const ROOT=process.env.HD_SOUTH_GLOVE_ROOT||path.resolve(__dirname,'..');
if(process.env.HD_SOUTH_GLOVE_NATIVE){const file=path.join(ROOT,'player-rework-native-hd.js'),m=new Module(file,module);m.filename=file;m.paths=Module._nodeModulePaths(ROOT);m._compile(fs.readFileSync(process.env.HD_SOUTH_GLOVE_NATIVE,'utf8'),file);m.loaded=true;require.cache[file]=m;}
const from=file=>require(path.join(ROOT,file));global.MareHDPosition=from('hd-position.js');const {make,cv}=require('./rework-integration-support.cjs');
for(const file of ['player-rework-hair-anatomy-hd.js','player-rework-skin-hd.js','player-rework-sword0-checkpoint.js','player-rework-female-head-palette-data.js','player-rework-female-head-materials.js','player-rework-female-hair-parts-hd.js','player-rework-female-shared-appearance-hd.js','player-rework-female-base-garment-hd.js','player-rework-female-body-skin-hd.js','player-rework-female-atomic-north-hd.js','player-rework-female-atomic-weapon-hd.js','player-rework-female-signed-garment-hd.js','player-rework-female-shared-base-hd.js'])from(file);
const world=from('paper-doll-96-lobby.js'),weapons=from('tools/paper-doll-96-v3/weapons.json'),load=require('../tools/rework-hd-test-loader.cjs').create(ROOT),read=file=>{const p=[path.join(ROOT,file),path.join(ROOT,'dist',file)].find(p=>fs.existsSync(p)||fs.existsSync(p+'.gz'));return JSON.parse(fs.existsSync(p)?fs.readFileSync(p):zlib.gunzipSync(fs.readFileSync(p+'.gz')));};
test('South punch gloves cover the foreshortened knuckles with their own material on both bodies',async()=>{
 const api=make({fetchJSON:async f=>read(f),loadImage:p=>fs.existsSync(path.join(ROOT,'dist',p))&&!fs.existsSync(path.join(ROOT,p))?cv.loadImage(path.join(ROOT,'dist',p)):load(p)});await api.ready;const positions=read('hd-position-approved.json'),regions={3:[256,266,293,284],4:[262,247,308,272],5:[268,259,308,278]},errors=[],shared=new Map();
 const pose=async(item,gender)=>{const player={classId:'brawler',appearance96:global.MareCharacterAppearance.normalize({gender,skinColor:'light',hairStyle:'original'}),equipment:{legs:{def:22},boots:{def:148},...(item==null?{}:{gloves:{def:item}})}},options={consumer:'world',action:'attack-unarmed',direction:'south'},source=world.selectWorldHDOnly(api,weapons,player,options);assert(source);if(gender==='feminino')assert(source.femaleSharedBase);
  const bundle=await api.prepareConfiguration([{player,options}],{inspectPositions:true,resolve:()=>({player,options,source})}),v=bundle.positionView(options);assert.deepEqual(v.set(positions,false),[]);
  return {bundle,frame(f){const o=v.frame(f),c=cv.createCanvas(640,640),ctx=c.getContext('2d');ctx.drawImage(o.canvas,320-o.info.pivot.x,512-o.info.pivot.y);return Buffer.from(ctx.getImageData(0,0,640,640).data);}};
 };
 for(const gender of ['masculino','feminino']){
  const bare=await pose(null,gender),base={};try{for(const f of [3,4,5])base[f]=bare.frame(f);}finally{bare.bundle.release();}
  for(const item of gender==='masculino'?[25,26,131,138,145,152,159,166,173,180]:[25,166]){
   const equipped=await pose(item,gender);try{for(const f of [25,166].includes(item)?[3,4,5]:[4]){const original=base[f],actual=equipped.frame(f),roi=regions[f],visible=[];let exposed=0;
    for(let y=roi[1];y<roi[3];y++)for(let x=roi[0];x<roi[2];x++){const i=(y*640+x)*4;if(original[i+3]<245||original[i]<100||original[i]<original[i+1]*1.1||original[i+1]<original[i+2]*1.1)continue;visible.push(...actual.subarray(i,i+4));if(original.readUInt32LE(i)===actual.readUInt32LE(i))exposed++;}
    assert(visible.length>400,'native fist must supply an independent visible skin sample');if(exposed>visible.length/4*.04)errors.push({gender,item,frame:f,exposed,sampled:visible.length/4});
    const key=item+'/'+f,centers={3:[270,276],4:[285,255],5:[290,268]},[cx,cy]=centers[f],samples=actual.subarray((cy*640+cx)*4,(cy*640+cx)*4+4);if(gender==='masculino')shared.set(key,samples);else assert(samples.every((v,i)=>Math.abs(v-shared.get(key)[i])<=2),'shared female body must use the same own glove material');
    // The glove cannot repaint chest, legs, boots, or the clear space below the fist.
    for(const [x0,y0,x1,y1]of [[310,290,340,400],[200,400,440,550],[280,302,310,325]])for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){const i=(y*640+x)*4;assert.equal(actual.readUInt32LE(i),original.readUInt32LE(i),'glove escaped the hand at '+[item,f,x,y]);}
   }}finally{equipped.bundle.release();global.gc?.();}
  }
 }
 assert.deepEqual(errors,[],'frozen narrow gloves leave the native frontal fist exposed');
});
