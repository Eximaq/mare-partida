'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const ROOT=process.env.REWORK_REPO_ROOT||path.resolve(__dirname,'..'),runtime=file=>require(path.join(ROOT,file));
global.MareHDPosition=runtime('hd-position.js');const {make,cv}=runtime('tests/rework-integration-support.cjs');
for(const file of ['player-rework-hair-anatomy-hd.js','player-rework-skin-hd.js','player-rework-sword0-checkpoint.js',
 'player-rework-female-head-palette-data.js','player-rework-female-head-materials.js','player-rework-female-hair-parts-hd.js',
 'player-rework-female-shared-appearance-hd.js','player-rework-female-base-garment-hd.js','player-rework-female-body-skin-hd.js',
 'player-rework-female-atomic-north-hd.js','player-rework-female-atomic-weapon-hd.js','player-rework-female-signed-garment-hd.js',
 'player-rework-female-shared-base-hd.js'])runtime(file);
const HP=global.MareHDPosition,world=runtime('paper-doll-96-lobby.js'),weapons=runtime('tools/paper-doll-96-v3/weapons.json'),load=runtime('tools/rework-hd-test-loader.cjs').create(ROOT);
const read=file=>{const p=[path.join(ROOT,file),path.join(ROOT,'dist',file)].find(p=>fs.existsSync(p)||fs.existsSync(p+'.gz'));if(!p)throw Error('Missing fixture '+file);return JSON.parse(fs.existsSync(p)?fs.readFileSync(p):zlib.gunzipSync(fs.readFileSync(p+'.gz')));};
const skin=(p,i)=>p[i+3]>200&&p[i]>120&&p[i]>p[i+1]*1.1&&p[i+1]>p[i+2]*1.1&&p[i+2]>40;
test('coat172 lateral punch keeps its outer elbow clothed in phase2 on both shared bodies',async()=>{
 let create=make;if(process.env.REWORK_RUNTIME_FIXTURE){const Module=require('node:module'),file=path.join(ROOT,'player-rework-native-hd.js'),m=new Module(file,module);m.filename=file;m.paths=Module._nodeModulePaths(ROOT);m._compile(fs.readFileSync(process.env.REWORK_RUNTIME_FIXTURE,'utf8'),file);create=o=>m.exports.create(o);}
 const api=create({fetchJSON:async f=>read(f),loadImage:p=>load(p),makeCanvas:cv.createCanvas});await api.ready;await api.warmSwordCheckpoint();
 for(const gender of ['masculino','feminino'])for(const direction of ['east','west']){
  const pixels=[];for(const coat of [false,true]){
   const player={classId:'brawler',appearance96:global.MareCharacterAppearance.normalize({gender,skinColor:'light',hairColor:'black',hairStyle:gender==='feminino'?'hair-bob':'original'}),equipment:{legs:{def:22},boots:{def:148},gloves:{def:173},...(coat?{coat:{def:172}}:{})}},options={consumer:'world',action:'attack-unarmed',direction},source=world.selectWorldHDOnly(api,weapons,player,options);assert.deepEqual(source.omitted,[]);if(gender==='feminino')assert(source.femaleSharedBase);
   const bundle=await api.prepareConfiguration([{player,options}],{inspectPositions:true,resolve:()=>({player,options,source})});try{const view=bundle.positionView(options);assert.deepEqual(view.set(HP.empty(),false),[]);const c=view.frame(2).canvas;pixels.push(Buffer.from(c.getContext('2d').getImageData(0,0,640,640).data));}finally{bundle.release();global.gc?.();}
  }
  let sampled=0,exposed=0;for(let y=276;y<300;y++)for(let x=264;x<280;x++){const p=direction==='east'?x:639-x,i=(y*640+p)*4;if(!skin(pixels[0],i))continue;sampled++;if(pixels[0].readUInt32LE(i)===pixels[1].readUInt32LE(i))exposed++;}
  assert(sampled>150,'observe the actual bent elbow');assert(exposed<=2,'close the cloth joint without changing the arm '+JSON.stringify({gender,direction,sampled,exposed}));
 }
});
