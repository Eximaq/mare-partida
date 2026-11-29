'use strict';
const {test,before}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const ROOT=path.resolve(__dirname,'..'),{make,cv}=require('./rework-integration-support.cjs');
const A=require('../hd-position.js');
for(const file of ['player-rework-hair-anatomy-hd.js','player-rework-skin-hd.js','player-rework-sword0-checkpoint.js',
 'player-rework-female-head-palette-data.js','player-rework-female-head-materials.js','player-rework-female-hair-parts-hd.js',
 'player-rework-female-shared-appearance-hd.js','player-rework-female-base-garment-hd.js','player-rework-female-body-skin-hd.js',
 'player-rework-female-atomic-north-hd.js','player-rework-female-atomic-weapon-hd.js','player-rework-female-signed-garment-hd.js',
 'player-rework-female-shared-base-hd.js'])require(path.join(ROOT,file));
const load=require('../tools/rework-hd-test-loader.cjs').create(ROOT);
let api,headShots=null;
const nativeHeadFactory=global.MareOriginalHairHelmetsHD.create;
global.MareOriginalHairHelmetsHD.create=(...args)=>{
 const registry=nativeHeadFactory(...args),draw=registry.draw;
 registry.draw=(ctx,record,images,proof,options)=>{
  const value=draw(ctx,record,images,proof,options);
  if(headShots){
   const mask=cv.createCanvas(ctx.canvas.width,ctx.canvas.height),m=mask.getContext('2d'),t=ctx.getTransform();
   m.setTransform(t.a,t.b,t.c,t.d,t.e,t.f);draw(m,record,images,proof,options);
   headShots.push({canvas:ctx.canvas,width:ctx.canvas.width,mask:pixels(mask),before:pixels(ctx.canvas),
    neck:{x:proof.targetNeck.x*4+(options?.carryInset||0),y:proof.targetNeck.y*4+(options?.carryInset||0)}});mask.width=1;
  }
  return value;
 };
 return registry;
};
before(async()=>{
 api=make({fetchJSON:async file=>{
  const p=[path.join(ROOT,file),path.join(ROOT,'dist',file)].find(p=>fs.existsSync(p)||fs.existsSync(p+'.gz'));
  if(!p)throw Error('Missing fixture '+file);
  return JSON.parse(fs.existsSync(p)?fs.readFileSync(p):zlib.gunzipSync(fs.readFileSync(p+'.gz')));
 },loadImage:p=>fs.existsSync(path.join(ROOT,'dist',p))&&!fs.existsSync(path.join(ROOT,p))?cv.loadImage(path.join(ROOT,'dist',p)):load(p)});
 await api.ready;
});
const actor=(head=19)=>MareCharacterAppearance.apply({classId:'sword',equipment:{coat:{def:6},legs:{def:133},boots:{def:148},head:{def:head},weapon:{def:1}}},
 {gender:'feminino',hairStyle:'hair-long',hairColor:'blue',skinColor:'dark'});
const pixels=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data;

test('female native helmet stays registered to the neck when inheriting the legacy padded male adjustment',async()=>{
 const player=actor(),saved=JSON.stringify(player),options={action:'idle',direction:'north',consumer:'world'};
 const source=api.selectVisual(player,options);
 assert.equal(source?.femaleSharedBase?.source.slotRoutes?.head?.item,19,'the shared receiver must retain the equipped helmet');
 assert.equal(source.femaleSharedBase.nativeHeadgear,19);
 const male=MareFemaleSharedBaseHD.actorFor(player),bundles=[];
 try{
  const m=await api.prepareConfiguration([{player:male,options}],{inspectPositions:true,resolve:()=>({player:male,options,source:source.femaleSharedBase.source})});bundles.push(m);
  const f=await api.prepareConfiguration([{player,options}],{inspectPositions:true});bundles.push(f);
  const mv=m.positionView(options),fv=f.positionView(options),mt=mv.targets.find(t=>t.slot==='head'&&t.part==='*'),ft=fv.targets.find(t=>t.slot==='head'&&t.part==='*');
  assert(mt&&ft,'both receivers expose the original helmet operation');
  assert.equal(ft.receiver,mt.receiver);assert.equal(ft.source,mt.source,'female face composition must not become an equipment signature');
  const approved=JSON.parse(fs.readFileSync(path.join(ROOT,'hd-position-approved.json'))),rows=approved.records.filter(r=>r.body==='male'&&r.slot==='head'&&r.item===19&&r.action==='idle'&&r.direction==='north');
  const manifest={...approved,records:rows};
  assert.deepEqual(A.positionFor(mt,rows,A.gearOf(male)).cycle,[260,249],'the archived male adjustment retains its historical origin compensation');
  headShots=[];
  const actual=await api.prepareConfiguration([{player,options}],{positions:manifest,bakePositions:true});bundles.push(actual);
  // Registration is independent of the adjustment being tested: the signed
  // body NECK must sit below the real helmet silhouette, never to its side.
  const shot=headShots.findLast(s=>s.mask.some((v,i)=>i%4===3&&v>0));
  assert(shot,'the baked frame contains an actual native helmet draw');
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
  for(let i=3;i<shot.mask.length;i+=4)if(shot.mask[i]){
   const p=(i-3)/4,x=p%shot.width,y=Math.floor(p/shot.width);
   x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
  }
  assert(x0<shot.neck.x&&x1>shot.neck.x,'helmet must straddle the registered neck, not float beside the body');
  assert(y1<shot.neck.y&&y0>shot.neck.y-128,'helmet must cover the scalp immediately above the registered neck');
  headShots=null;
  // The old draw omitted its 256 px carry inset. Preserve the authored 4/-7
  // fit while removing that known duplicate origin compensation exactly once.
  fv.set(A.withPosition(A.empty(),ft,'direction',[4,-7]));
  const expected=cv.createCanvas(fv.width,fv.height),canvas=cv.createCanvas(fv.width,fv.height),bare=cv.createCanvas(fv.width,fv.height),sample={...options,progress:0};
  f.drawNative(expected.getContext('2d'),sample);f.drawNative(bare.getContext('2d'),sample,true);actual.drawNative(canvas.getContext('2d'),sample);
  assert.notDeepEqual(pixels(expected),pixels(bare),'approved native adjustment must move the visible helmet');
  assert.deepEqual(pixels(canvas),pixels(expected),'male adjustment is baked exactly once on the native receiver');
  assert.equal(JSON.stringify(player),saved,'the selected female identity and items remain unchanged');
 }finally{headShots=null;for(const b of bundles)b.release();}
});

test('hidden native helmet retains the long female hairstyle and has no head adjustment target',async()=>{
 for(const id of [18,19])assert.equal(MareHeadgear.alwaysHidden({equipment:{head:{def:id}},appearance96:{gender:'masculino'}}),true);
 const player=actor();player.preferences={hideHeadgear:true};
 const options={action:'idle',direction:'north',consumer:'world'},source=api.selectVisual(player,options);
 assert(source?.femaleSharedBase);assert.equal(source.femaleSharedBase.look.head,undefined);
 assert.equal(source.femaleSharedBase.nativeHeadgear,undefined);
 assert.equal(source.femaleSharedBase.headRecipe.recipe.style,'long');
 const bundle=await api.prepareConfiguration([{player,options}],{inspectPositions:true});
 try{assert.equal(bundle.positionView(options).targets.some(t=>t.slot==='head'),false);}
 finally{bundle.release();}
});


test('long female front hair stays behind a native partial helmet after its real draw',async()=>{
 const player=actor(129),options={action:'idle',direction:'north',consumer:'world'},source=api.selectVisual(player,options);
 assert.equal(source?.femaleSharedBase?.nativeHeadgear,129);
 assert.equal(source.femaleSharedBase.headRecipe.recipe.style,'long');
 const bundle=await api.prepareConfiguration([{player,options}],{inspectPositions:true});
 try{
  headShots=[];
  const view=bundle.positionView(options),target=view.targets.find(t=>t.slot==='head'&&t.part==='*');
  view.set(A.withPosition(A.empty(),target,'direction',[5,3]));
  const frame=view.frame(0,false),shot=headShots.findLast(s=>s.canvas===frame.canvas);
  assert(shot,'the fixture draws the native helmet on its actual final receiver');
  const final=pixels(frame.canvas);let checked=0,overpainted=0;
  for(let i=0;i<shot.mask.length;i+=4)if(shot.mask[i+3]===255){
   checked++;
   if(!final.subarray(i,i+4).every((v,k)=>v===shot.before[i+k]))overpainted++;
  }
  assert(checked>100,'must inspect the real helmet silhouette');
  assert.equal(overpainted,0,'deferred female hair cannot repaint the native helmet');
 }finally{headShots=null;bundle.release();}
});
