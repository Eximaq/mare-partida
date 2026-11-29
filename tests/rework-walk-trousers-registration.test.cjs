'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const ROOT=path.resolve(__dirname,'..');
global.MareHDPosition=require('../hd-position.js');
const {make,cv}=require('./rework-integration-support.cjs');
for(const file of ['player-rework-hair-anatomy-hd.js','player-rework-skin-hd.js','player-rework-sword0-checkpoint.js',
 'player-rework-female-head-palette-data.js','player-rework-female-head-materials.js','player-rework-female-hair-parts-hd.js',
 'player-rework-female-shared-appearance-hd.js','player-rework-female-base-garment-hd.js','player-rework-female-body-skin-hd.js',
 'player-rework-female-atomic-north-hd.js','player-rework-female-atomic-weapon-hd.js','player-rework-female-signed-garment-hd.js',
 'player-rework-female-shared-base-hd.js'])require(path.join(ROOT,file));
const world=require('../paper-doll-96-lobby.js'),weapons=require('../tools/paper-doll-96-v3/weapons.json');
const load=require('../tools/rework-hd-test-loader.cjs').create(ROOT),HP=global.MareHDPosition;
const readJSON=file=>{
 const p=[path.join(ROOT,file),path.join(ROOT,'dist',file)].find(p=>fs.existsSync(p)||fs.existsSync(p+'.gz'));
 if(!p)throw Error('Missing fixture '+file);
 return JSON.parse(fs.existsSync(p)?fs.readFileSync(p):zlib.gunzipSync(fs.readFileSync(p+'.gz')));
};
function rgba(image){
 if(image.getContext)return Buffer.from(image.getContext('2d').getImageData(0,0,image.width,image.height).data);
 const canvas=cv.createCanvas(image.width,image.height);canvas.getContext('2d').drawImage(image,0,0);
 const pixels=Buffer.from(canvas.getContext('2d').getImageData(0,0,image.width,image.height).data);canvas.width=canvas.height=1;return pixels;
}
const skinAt=(p,i)=>p[i+3]>200&&p[i]>120&&p[i]>p[i+1]*1.1&&p[i+1]>p[i+2]*1.1&&p[i+2]>40;
function exposed(body,dressed,direction,[x0,y0,x1,y1]){
 let skin=0,same=0;
 for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
  const i=(y*512+x)*4,j=(y*512+(direction==='west'?511-x:x))*4;
  if(!skinAt(body,i))continue;skin++;
  if(body.readUInt32LE(i)===dressed.readUInt32LE(j))same++;
 }
 return {skin,same};
}

test('registered walking trousers cover the lifted thigh while retaining waistband, cropped shins and shared anatomy',async()=>{
 const loaded=new Map(),originals=new WeakMap(),pixels=image=>{if(!originals.has(image))originals.set(image,rgba(image));return originals.get(image);};
 let inspect=null;
 const originalLayer=HP.layer;
 HP.layer=function(ctx,layer,image,args){
  if(inspect&&layer.id==='lower-redrawn')inspect.body.set(layer.source,rgba(image));
  if(inspect?.ownedLayers.has(layer.id)){
   inspect.owned++;
   const original=loaded.get(layer.source);
   assert(original,'the draw keeps its registered source '+layer.id);
   assert.equal(image.width,original.width);assert.equal(image.height,original.height);
   const actual=rgba(image),stock=pixels(original),panel=/-original-panel(?:-independent)?$/.test(layer.id);
   if(inspect.control||panel){
    assert(actual.equals(stock),'preserve the complete original '+layer.id);
    if(panel)inspect.panels++;
   }else{
    assert.equal(image.width,512,'native trouser registration uses its original density');
    assert(actual.subarray(0,512*272*4).equals(stock.subarray(0,512*272*4)),'preserve the current-frame waistband '+layer.id);
    inspect.waists++;
   }
  }
  return originalLayer.call(this,ctx,layer,image,args);
 };
 const options={fetchJSON:async f=>readJSON(f),loadImage:async file=>{
  const image=fs.existsSync(path.join(ROOT,'dist',file))&&!fs.existsSync(path.join(ROOT,file))?await cv.loadImage(path.join(ROOT,'dist',file)):await load(file);
  const hash=/([a-f0-9]{64})\.png$/.exec(file)?.[1];if(hash)loaded.set(hash,image);return image;
 },makeCanvas:cv.createCanvas};
 let create=make;
 // Optional signed baseline verifies that this behavioral assertion detects
 // the original exposed thigh; ordinary runs always use the checked-out code.
 if(process.env.REWORK_RUNTIME_FIXTURE){
  const Module=require('node:module'),filename=path.join(ROOT,'player-rework-native-hd.js'),m=new Module(filename,module);
  m.filename=filename;m.paths=Module._nodeModulePaths(ROOT);m._compile(fs.readFileSync(process.env.REWORK_RUNTIME_FIXTURE,'utf8'),filename);create=o=>m.exports.create(o);
 }
 const api=create(options),lower=new Map();
 const actor=(legs,gender)=>({classId:'brawler',appearance96:global.MareCharacterAppearance.normalize({gender,hairStyle:gender==='feminino'?'hair-bob':'original',skinColor:'light'}),equipment:{legs:{def:legs}}});
 async function render(legs,gender,direction,action='walk',control=false){
  const player=actor(legs,gender),o={consumer:'world',action,direction},source=world.selectWorldHDOnly(api,weapons,player,o);
  assert(source);assert.deepEqual(source.omitted,[]);if(gender==='feminino')assert(source.femaleSharedBase);
  const ownedLayers=new Set((source.independentPlan.passes.get('pants')?.layers||[]).filter(l=>l.id!=='lower-redrawn').map(l=>l.id));
  inspect={body:new Map(),waists:0,panels:0,owned:0,ownedLayers,control};const inspection=inspect;
  const bundle=await api.prepareConfiguration([{player,options:o}],{inspectPositions:true,resolve:()=>({player,options:o,source})});
  try{
   const view=bundle.positionView(o);assert(view);assert.deepEqual(view.set(HP.empty(),false),[]);
   if(!control){
    const frame=view.frame(12).canvas;assert.equal(frame.width,512);assert.equal(frame.height,512);
    const result=rgba(frame),bodyLayer=source.pack.directions[direction].layers.find(l=>l.id==='lower-redrawn'),body=inspection.body.get(bodyLayer.frames[12]);
    assert(body,'observe the actual receiving anatomy in frame12');
    const knee=exposed(body,result,direction,[292,322,324,350]);
    assert(knee.skin>300,'the regression window must contain the lifted anatomical thigh');
    assert(knee.same<=Math.max(10,knee.skin*.02),'coat-independent trouser fabric must cover frame12 thigh: '+JSON.stringify({legs,gender,direction,...knee}));
    if(legs===133)for(const box of [[230,398,270,414],[284,364,315,376]]){
     const shin=exposed(body,result,direction,box);assert(shin.skin>100);
     assert.equal(shin.same,shin.skin,'retain the intentionally bare shin below the cropped trouser hem');
    }
    assert(inspection.waists>=16,'verify the waistband across the full walk cycle');
    if(legs===168)assert(inspection.panels>=16,'the separate original168 panel is rendered and preserved');
    if(legs===133)lower.set(gender+'/'+direction,result.subarray(272*512*4));
   }else assert(inspection.owned>0,'control renders an unchanged owned garment '+JSON.stringify({legs,action,direction}));
  }finally{inspect=null;bundle.release();global.gc?.();}
 }
 try{
  await api.ready;await api.warmSwordCheckpoint();
  for(const gender of ['masculino','feminino'])for(const direction of ['east','west'])await render(133,gender,direction);
  for(const direction of ['east','west'])assert(lower.get('masculino/'+direction).equals(lower.get('feminino/'+direction)),'male and female share the exact registered lower body');
  // Two other families, idle, and both non-lateral directions are unchanged.
  for(const [legs,action,direction] of [[21,'walk','east'],[22,'walk','west'],[133,'idle','east'],[133,'walk','south'],[133,'walk','north']])await render(legs,'masculino',direction,action,true);
  for(const direction of ['east','west'])await render(168,'masculino',direction);
 }finally{inspect=null;HP.layer=originalLayer;}
});
