'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const ROOT=path.resolve(process.env.REWORK_REPO_ROOT||process.env.HD_PUBLISHED_ROOT||path.join(__dirname,'..')),runtime=file=>require(path.join(ROOT,file));
global.MareHDPosition=runtime('hd-position.js');const {make,cv}=runtime('tests/rework-integration-support.cjs');
for(const file of ['player-rework-hair-anatomy-hd.js','player-rework-skin-hd.js','player-rework-eye-styles-hd.js','player-rework-original-hair-helmets-hd.js',
 'player-rework-female-head-palette-data.js','player-rework-female-head-materials.js','player-rework-female-hair-parts-hd.js',
 'player-rework-female-shared-appearance-hd.js','player-rework-female-base-garment-hd.js','player-rework-female-body-skin-hd.js',
 'player-rework-female-atomic-north-hd.js','player-rework-female-atomic-weapon-hd.js','player-rework-female-signed-garment-hd.js','player-rework-female-shared-base-hd.js'])runtime(file);
const read=file=>{const p=[path.join(ROOT,file),path.join(ROOT,'dist',file)].find(p=>fs.existsSync(p)||fs.existsSync(p+'.gz'));assert(p,'Missing fixture '+file);return JSON.parse(fs.existsSync(p)?fs.readFileSync(p):zlib.gunzipSync(fs.readFileSync(p+'.gz')));};
const nativeLoad=runtime('tools/rework-hd-test-loader.cjs').create(ROOT),loadImage=p=>fs.existsSync(path.join(ROOT,'dist',p))&&!fs.existsSync(path.join(ROOT,p))?cv.loadImage(path.join(ROOT,'dist',p)):nativeLoad(p);
const world=runtime('paper-doll-96-lobby.js'),weapons=read('tools/paper-doll-96-v3/weapons.json'),positions=read('hd-position-approved.json');
const elbows={1:[[254,276,270,296],[373,278,387,298]],2:[[240,272,256,290],[375,280,388,296]]};
// These interior patches belong to the drawn fist, beyond the garment cuff.
const hands={3:[260,263,292,278],4:[268,246,304,265],5:[270,259,304,277]};
const skin=(p,i)=>p[i+3]>240&&p[i]>120&&p[i]>p[i+1]*1.1&&p[i+1]>p[i+2]*1.1&&p[i+2]>40;
const same=(a,b,i)=>a[i]===b[i]&&a[i+1]===b[i+1]&&a[i+2]===b[i+2]&&a[i+3]===b[i+3];
async function capture(api,coat){
 const player={classId:'brawler',appearance96:global.MareCharacterAppearance.normalize({gender:'masculino',skinColor:'light',hairColor:'black',hairStyle:'original'}),equipment:{legs:{def:22},boots:{def:148},...(coat?{coat:{def:coat}}:{})}},saved=JSON.stringify(player),options={consumer:'world',action:'attack-unarmed',direction:'south'},source=world.selectWorldHDOnly(api,weapons,player,options);
 assert(source);assert.deepEqual(source.omitted,[]);
 const bundle=await api.prepareConfiguration([{player,options}],{inspectPositions:true,resolve:()=>({player,options,source})});
 try{const view=bundle.positionView(options);assert.deepEqual(view.set(positions,false),[]);const frames={};
  for(const f of [1,2,3,4,5]){const out=view.frame(f),canvas=cv.createCanvas(640,640),cx=canvas.getContext('2d');cx.drawImage(out.canvas,320-out.info.pivot.x,512-out.info.pivot.y);frames[f]=Buffer.from(cx.getImageData(0,0,640,640).data);}
  assert.equal(JSON.stringify(player),saved);return {frames,clock:view.clock};
 }finally{bundle.release();global.gc?.();}
}
test('South long sleeves close both bent elbows and preserve the native fists in front',async()=>{
 let create=make;if(process.env.REWORK_RUNTIME_FIXTURE){const Module=require('node:module'),file=path.join(ROOT,'player-rework-native-hd.js'),m=new Module(file,module);m.filename=file;m.paths=Module._nodeModulePaths(ROOT);m._compile(fs.readFileSync(process.env.REWORK_RUNTIME_FIXTURE,'utf8'),file);create=o=>m.exports.create(o);}
 const api=create({fetchJSON:async f=>read(f),loadImage,makeCanvas:cv.createCanvas});await api.ready;assert.equal(api.snapshot().state,'ready');const bare=await capture(api,null);
 for(const coat of [130,137,144,158,165,172,179]){
  const dressed=await capture(api,coat);assert.deepEqual(dressed.clock,bare.clock,'clothes preserve the combat clock');
  for(const f of [1,2])for(const [x0,y0,x1,y1]of elbows[f]){let sampled=0,exposed=0;const a=bare.frames[f],b=dressed.frames[f];
   for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){const i=(y*640+x)*4;if(!skin(a,i))continue;sampled++;if(same(a,b,i))exposed++;}
   assert(sampled>20,'sample a real elbow');assert(exposed<=Math.max(3,sampled*.05),'cloth closes the bent elbow '+JSON.stringify({coat,frame:f,sampled,exposed}));
  }
  for(const f of [3,4,5]){const [x0,y0,x1,y1]=hands[f],a=bare.frames[f],b=dressed.frames[f];let sampled=0,changed=0;
   for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){const i=(y*640+x)*4;if(!skin(a,i))continue;sampled++;if(!same(a,b,i))changed++;}
   assert(sampled>200,'sample the projected native fist');assert.equal(changed,0,'a shortened cuff cannot repaint the native fist '+JSON.stringify({coat,frame:f,sampled,changed}));
  }
 }
});
