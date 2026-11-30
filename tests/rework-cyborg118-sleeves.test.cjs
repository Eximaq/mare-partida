'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const ROOT=process.env.REWORK_REPO_ROOT||path.resolve(__dirname,'..'),runtime=file=>require(path.join(ROOT,file));
global.MareHDPosition=runtime('hd-position.js');const {make,cv}=runtime('tests/rework-integration-support.cjs');
for(const file of ['player-rework-hair-anatomy-hd.js','player-rework-skin-hd.js','player-rework-sword0-checkpoint.js','player-rework-female-head-palette-data.js','player-rework-female-head-materials.js','player-rework-female-hair-parts-hd.js','player-rework-female-shared-appearance-hd.js','player-rework-female-base-garment-hd.js','player-rework-female-body-skin-hd.js','player-rework-female-atomic-north-hd.js','player-rework-female-atomic-weapon-hd.js','player-rework-female-signed-garment-hd.js','player-rework-female-shared-base-hd.js'])runtime(file);
const HP=global.MareHDPosition,world=runtime('paper-doll-96-lobby.js'),weapons=runtime('tools/paper-doll-96-v3/weapons.json'),load=runtime('tools/rework-hd-test-loader.cjs').create(ROOT);
const read=file=>{const p=[path.join(ROOT,file),path.join(ROOT,'dist',file)].find(p=>fs.existsSync(p)||fs.existsSync(p+'.gz'));if(!p)throw Error('Missing fixture '+file);return JSON.parse(fs.existsSync(p)?fs.readFileSync(p):zlib.gunzipSync(fs.readFileSync(p+'.gz')));};
let create=make;if(process.env.REWORK_RUNTIME_FIXTURE){const Module=require('node:module'),file=path.join(ROOT,'player-rework-native-hd.js'),m=new Module(file,module);m.filename=file;m.paths=Module._nodeModulePaths(ROOT);m._compile(fs.readFileSync(process.env.REWORK_RUNTIME_FIXTURE,'utf8'),file);create=o=>m.exports.create(o);}
const api=create({fetchJSON:async f=>read(f),loadImage:p=>load(p),makeCanvas:cv.createCanvas}),ready=(async()=>{await api.ready;await api.warmSwordCheckpoint();})();
const skin=(p,i)=>p[i+3]>200&&p[i]>120&&p[i]>p[i+1]*1.1&&p[i+1]>p[i+2]*1.1&&p[i+2]>40;
async function frame(coat,direction,gender,f,weapon){
 const player={classId:weapon===118?'cyborg':'brawler',appearance96:global.MareCharacterAppearance.normalize({gender,skinColor:'light',hairColor:'black',hairStyle:gender==='feminino'?'hair-bob':'original'}),equipment:{legs:{def:22},boots:{def:148},...(coat?{coat:{def:coat}}:{}),...(weapon?{weapon:{def:weapon}}:{})}},options={consumer:'world',action:'attack-unarmed',direction},source=world.selectWorldHDOnly(api,weapons,player,options);assert.deepEqual(source.omitted,[]);if(gender==='feminino')assert(source.femaleSharedBase);
 const bundle=await api.prepareConfiguration([{player,options}],{inspectPositions:true,resolve:()=>({player,options,source})});try{const view=bundle.positionView(options);assert.deepEqual(view.set(HP.empty(),false),[]);const c=view.frame(f).canvas;assert.equal(c.width,640);return Buffer.from(c.getContext('2d').getImageData(0,0,640,640).data);}finally{bundle.release();global.gc?.();}
}
function observed(bare,dressed,direction,box){let sampled=0,visible=0;for(let y=box[1];y<box[3];y++)for(let x=box[0];x<box[2];x++){const i=(y*640+(direction==='east'?x:639-x))*4;if(!skin(bare,i))continue;sampled++;if(bare.readUInt32LE(i)===dressed.readUInt32LE(i))visible++;}return {sampled,visible};}
test('the signed cyborg118 receiver uses the same registered sleeve path on both bodies',async()=>{await ready;
 for(const direction of ['east','west'])for(const gender of ['masculino','feminino']){const bare=await frame(null,direction,'masculino',4,118);
  for(const coat of [130,137,144,158,165,179]){const q=observed(bare,await frame(coat,direction,gender,4,118),direction,[350,254,365,270]);assert(q.sampled>100);assert(q.visible<=2,JSON.stringify({coat,direction,gender,...q})+' cyborg forearm must remain inside the long sleeve');}
  
 }
});
