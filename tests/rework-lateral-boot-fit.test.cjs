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
const load=require('../tools/rework-hd-test-loader.cjs').create(ROOT);
const read=file=>{
 const p=[path.join(ROOT,file),path.join(ROOT,'dist',file)].find(p=>fs.existsSync(p)||fs.existsSync(p+'.gz'));
 if(!p)throw Error('Missing fixture '+file);
 return JSON.parse(fs.existsSync(p)?fs.readFileSync(p):zlib.gunzipSync(fs.readFileSync(p+'.gz')));
};

test('lateral closed boots contain the moving heel and toe on both shared bodies',async()=>{
 const api=make({fetchJSON:async file=>read(file),loadImage:p=>fs.existsSync(path.join(ROOT,'dist',p))&&!fs.existsSync(path.join(ROOT,p))?cv.loadImage(path.join(ROOT,'dist',p)):load(p)});
 await api.ready;await api.warmSwordCheckpoint();
 const manifest=process.env.HD_BOOT_POSITIONS?JSON.parse(fs.readFileSync(process.env.HD_BOOT_POSITIONS)):read('hd-position-approved.json');
 const pants={8:21,9:22,134:133,148:147,162:161,176:175,183:182};
 async function prepare(boot,gender,wear,direction){
  const options={consumer:'world',action:'walk',direction};
  const equipment={coat:{def:6},legs:{def:pants[boot]},gloves:{def:25},weapon:{def:0},...(wear?{boots:{def:boot}}:{})};
  const player={classId:'sword',appearance96:global.MareCharacterAppearance.normalize({gender,skinColor:'light',hairStyle:gender==='feminino'?'hair-bob':'original'}),equipment};
  const source=world.selectWorldHDOnly(api,weapons,player,options);
  assert(source);if(gender==='feminino')assert(source.femaleSharedBase);
  const bundle=await api.prepareConfiguration([{player,options}],{inspectPositions:true,resolve:()=>({player,options,source})});
  const view=bundle.positionView(options);assert.deepEqual(view.set(manifest,false),[]);
  return {bundle,view};
 }
 const cases=[...[9,8].flatMap(boot=>['masculino','feminino'].map(gender=>({boot,gender,direction:'east'}))),
  ...[134,148,162,176,183].flatMap(boot=>['east','west'].map(direction=>({boot,gender:'masculino',direction}))),
  {boot:134,gender:'feminino',direction:'west'}];
 const leaks=[];
 for(const {boot,gender,direction} of cases){
  const bare=await prepare(boot,gender,false,direction),worn=await prepare(boot,gender,true,direction);
  try{for(const frame of [2,7]){
   const a=bare.view.frame(frame),b=worn.view.frame(frame),w=a.canvas.width,h=a.canvas.height,p=a.info.pivot;
   assert.equal(b.canvas.width,w);assert.equal(b.canvas.height,h);
   const original=a.canvas.getContext('2d').getImageData(0,0,w,h).data,clothed=b.canvas.getContext('2d').getImageData(0,0,w,h).data;
   const upper=p.y-(boot<10?100:132);
   assert.deepEqual(clothed.subarray(0,upper*w*4),original.subarray(0,upper*w*4),'equipping the boot must not move or repaint the body above its shaft');
   let exposed=0;
   for(let y=p.y-48;y<p.y+4;y++)for(let x=p.x-120;x<p.x+120;x++){
    const i=(y*w+x)*4,r=original[i],g=original[i+1],blue=original[i+2];
    if(original[i+3]!==255||r<120||g<65||r<g*1.15||blue>g*.85)continue;
    if(Math.max(Math.abs(r-clothed[i]),Math.abs(g-clothed[i+1]),Math.abs(blue-clothed[i+2]))<2)exposed++;
   }
   // The window is below the intended exposed shin of cropped trousers133.
   // Open shoes141/169 are deliberately excluded. Allow outline pixels,
   // never a visible heel/toe patch in a closed model.
   if(exposed>24)leaks.push({boot,gender,direction,frame,exposed});
  }}finally{bare.bundle.release();worn.bundle.release();}
 }
 assert.deepEqual(leaks,[],'bare-foot pixels remain outside the closed shoe: '+JSON.stringify(leaks));
});

test('conserved West boot phases close the foot without moving the shared body',async()=>{
 const api=make({fetchJSON:async file=>read(file),loadImage:p=>fs.existsSync(path.join(ROOT,'dist',p))&&!fs.existsSync(path.join(ROOT,p))?cv.loadImage(path.join(ROOT,'dist',p)):load(p)});
 await api.ready;await api.warmSwordCheckpoint();
 const manifest=process.env.HD_BOOT_POSITIONS?JSON.parse(fs.readFileSync(process.env.HD_BOOT_POSITIONS)):read('hd-position-approved.json');
 async function prepare(boot,legs,gender,wear){
  const options={consumer:'world',action:'walk',direction:'west'},equipment={coat:{def:6},legs:{def:legs},gloves:{def:25},weapon:{def:0},...(wear?{boots:{def:boot}}:{})};
  const player={classId:'sword',appearance96:global.MareCharacterAppearance.normalize({gender,skinColor:'light',hairStyle:'original'}),equipment};
  const source=world.selectWorldHDOnly(api,weapons,player,options);assert(source);if(gender==='feminino')assert(source.femaleSharedBase);
  const bundle=await api.prepareConfiguration([{player,options}],{inspectPositions:true,resolve:()=>({player,options,source})}),view=bundle.positionView(options);assert.deepEqual(view.set(manifest,false),[]);
  return {bundle,view};
 }
 const failures=[];
 for(const[boot,legs,frames]of[[134,133,[11]],[162,161,[11]],[176,175,[2,11,13]],[183,182,[11,13]]]){
  const bare=await prepare(boot,legs,'masculino',false),male=await prepare(boot,legs,'masculino',true),female=await prepare(boot,legs,'feminino',true);
  try{
   for(const view of[male.view,female.view]){
    assert.equal(view.clock.length,16);
    for(const part of['foot:near','foot:far']){const target=view.targets.find(t=>t.slot==='boots'&&t.part===part);assert(target);assert(manifest.records.some(r=>r.item===boot&&r.slot==='boots'&&r.action==='walk'&&r.direction==='west'&&r.part===part&&r.source===target.source&&r.receiver===target.receiver),'saved foot identity must still match');}
   }
   for(const frame of frames){
    const a=bare.view.frame(frame),b=male.view.frame(frame),c=female.view.frame(frame),w=a.canvas.width,h=a.canvas.height,p=a.info.pivot;
    assert.equal(b.canvas.width,w);assert.equal(c.canvas.width,w);assert.deepEqual(b.info.pivot,p);assert.deepEqual(c.info.pivot,p);
    const body=a.canvas.getContext('2d').getImageData(0,0,w,h).data,m=b.canvas.getContext('2d').getImageData(0,0,w,h).data,f=c.canvas.getContext('2d').getImageData(0,0,w,h).data;
    assert.deepEqual(m.subarray(0,(p.y-132)*w*4),body.subarray(0,(p.y-132)*w*4),'boot adjustment must preserve the scene above the shaft');
    assert.deepEqual(m.subarray((p.y-238)*w*4),f.subarray((p.y-238)*w*4),'the lower composition must remain identical on both shared bodies');
    let exposed=0;const exposedPoints=[];
    for(let y=frame===11?p.y-23:p.y-48;y<p.y+4;y++)for(let x=p.x-120;x<p.x+120;x++){
     const nx=x-p.x+256,ny=y-p.y+448;
     // F11 exposes the shin above its shaft; its concrete heel defect is
     // below native y425. The higher orange trouser panel183 is not skin.
     const i=(y*w+x)*4,r=body[i],g=body[i+1],blue=body[i+2];
     if(body[i+3]!==255||r<120||g<65||r<g*1.15||blue>g*.85)continue;
     if(Math.max(Math.abs(r-m[i]),Math.abs(g-m[i+1]),Math.abs(blue-m[i+2]))<2){exposed++;exposedPoints.push([nx,ny]);}
    }
    // Retain the established outline tolerance; this region excludes the
    // deliberately visible shin above the cropped trouser cuffs.
    if(frame===11){
     // One isolated original outline pixel remains at the far heel of162.
     // It is documented explicitly; all other opaque foot pixels are covered.
     const unexpected=exposedPoints.filter(([x,y])=>!(boot===162&&x===289&&y===441));
     if(unexpected.length)failures.push({boot,frame,exposed,unexpected});
    }else if(exposed>24)failures.push({boot,frame,exposed});
    if(boot===176&&frame===2){
     // This concrete toe patch was below the aggregate outline allowance.
     const i=((p.y-448+439)*w+p.x-256+268)*4;
     if(Math.max(Math.abs(body[i]-m[i]),Math.abs(body[i+1]-m[i+1]),Math.abs(body[i+2]-m[i+2]))<=8)failures.push({boot,frame,reason:'raised toe remains exposed'});
    }
   }
  }finally{bare.bundle.release();male.bundle.release();female.bundle.release();global.gc?.();}
 }
 assert.deepEqual(failures,[],'conserved West phases still expose the foot: '+JSON.stringify(failures));
});
