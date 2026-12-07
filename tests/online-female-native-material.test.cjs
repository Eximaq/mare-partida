'use strict';
const {test,before}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const ROOT=path.resolve(process.env.HD_PUBLISHED_ROOT||path.join(__dirname,'..'));
const ASSETS=path.resolve(process.env.HD_ASSET_ROOT||ROOT);
const {make,cv}=require('./rework-integration-support.cjs');
for(const file of ['player-rework-hair-anatomy-hd','player-rework-skin-hd','player-rework-female-head-palette-data',
 'player-rework-female-head-materials','player-rework-female-hair-parts-hd','player-rework-female-shared-appearance-hd',
 'player-rework-female-base-garment-hd','player-rework-female-body-skin-hd','player-rework-female-atomic-north-hd',
 'player-rework-female-atomic-weapon-hd','player-rework-female-signed-garment-hd','player-rework-female-shared-base-hd'])require(path.join(ROOT,file+'.js'));
const A=require(path.join(ROOT,'character-appearance.js')),world=require(path.join(ROOT,'paper-doll-96-lobby.js'));
const weapons=JSON.parse(fs.readFileSync(path.join(ASSETS,'tools/paper-doll-96-v3/weapons.json')));
const baseline=require('./fixtures/female-native-author-guards-male-main.json'),api=make();
before(async()=>{await api.ready;assert.equal(api.snapshot().state,'ready');});
const player=(row,gender)=>A.commit({classId:row.classId,equipment:{weapon:{def:row.item}}},
 {gender,skinColor:'light',hairColor:'black',eyeColor:'blue',hairStyle:'original',eyeStyle:'original'},()=>true);
const prepare=(actor,options,source)=>api.prepareConfiguration([{player:actor,options}],{resolve:pose=>({...pose,source})});
const rgba=canvas=>Buffer.from(canvas.getContext('2d').getImageData(0,0,640,640).data);

for(const row of baseline.rows){
 const options={action:'attack',direction:row.direction,consumer:'world'},label='W'+row.item+' '+row.direction;
 test(label+' female validates original materials before drawing its approved identity',async()=>{
  const actor=player(row,'feminino'),saved=JSON.stringify(actor),source=world.selectWorldHDOnly(api,weapons,actor,options);
  assert.ok(source?.femaleSharedBase);assert.equal(source.slotRoutes.weapon.item,row.item);
  assert.equal(source.slotRoutes.weapon.quality,'hd');assert.deepEqual(source.omitted||[],[]);assert.deepEqual(source.unsupported||[],[]);
  assert.equal(source.fps,row.fps);assert.deepEqual(source.timeline,row.timeline);
  const bundle=await prepare(actor,options,source),canvas=cv.createCanvas(640,640),ctx=canvas.getContext('2d'),hashes=[];
  try{
   for(const frame of row.frames){
    ctx.clearRect(0,0,640,640);const info=bundle.drawNative(ctx,{...options,progress:frame.progress});
    assert.ok(info);assert.equal(info.femaleSharedRig,true);assert.equal(info.femaleHeadIdentity,true);
    assert.equal(info.baseGarment,true);assert.ok(info.baseGarmentPixels>0);
    const pixels=rgba(canvas),head=pixels.subarray(0,640*232*4),body=pixels.subarray(640*260*4);
    assert.ok(head.some((v,i)=>i%4===3&&v),'female head cannot be blank');
    assert.ok(body.some((v,i)=>i%4===3&&v),'body and equipped weapon cannot be blank');
    const hash=crypto.createHash('sha256').update(pixels).digest('hex');hashes.push(hash);
    assert.notEqual(hash,frame.sha256,'female identity cannot silently fall back to the masculine raster');
   }
   assert.ok(new Set(hashes).size>1,'authored attack must contain visible motion');
   assert.deepEqual(bundle.coverage[0].omitted,[]);assert.equal(JSON.stringify(actor),saved);
  }finally{bundle.release();canvas.width=1;}
 });

 test(label+' male remains pixel-identical to the main renderer in every authored state',async()=>{
  const actor=player(row,'masculino'),source=world.selectWorldHDOnly(api,weapons,actor,options),bundle=await prepare(actor,options,source),canvas=cv.createCanvas(640,640),ctx=canvas.getContext('2d');
  try{for(const frame of row.frames){ctx.clearRect(0,0,640,640);assert.ok(bundle.drawNative(ctx,{...options,progress:frame.progress}));
   assert.equal(crypto.createHash('sha256').update(rgba(canvas)).digest('hex'),frame.sha256,label+' state '+frame.state);}}
  finally{bundle.release();canvas.width=1;}
 });

 test(label+' female still rejects changed signed source pixels or head geometry',async()=>{
  const actor=player(row,'feminino'),source=structuredClone(world.selectWorldHDOnly(api,weapons,actor,options)),native=source.femaleSharedBase.source;
  if(row.item===32){
   native.basePack.pack.directions[row.direction].poses[0].NECK.y+=.25;
   await assert.rejects(prepare(actor,options,source),/Relic32 iris/);
   const swapped=structuredClone(world.selectWorldHDOnly(api,weapons,actor,options)),d=swapped.femaleSharedBase.source.basePack.pack.directions[row.direction];
   d.layers.find(l=>l.id==='face').source=d.layers.find(l=>l.id==='hair').source;
   await assert.rejects(prepare(actor,options,swapped),/Relic32 iris/);
  }else{
   const d=(native.ownDaggersBody||native.basePack.pack).directions.south,body=d.layers.find(l=>l.frames?.length>1);
   body.frames[0]=body.frames[1];
   await assert.rejects(prepare(actor,options,source),/signed anatomy|South contact|SOUTH contact|W15 South boundary source differs/);
  }
 });
}
