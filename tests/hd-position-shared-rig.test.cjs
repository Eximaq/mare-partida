'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createCanvas}=require('@napi-rs/canvas'),A=require('../hd-position.js');
const pixels=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data;
const pixel=(c,x,y)=>[...c.getContext('2d').getImageData(x,y,1,1).data];
const equipment={coat:{def:6},boots:{def:148},weapon:{def:0},head:{def:19}};
const source={body:'male',action:'idle',direction:'south'};
test('historical helmet origins are rebased only for their exact shared-female records',()=>{
 assert.equal(typeof A.sharedHeadPosition,'function');
 const fs=require('node:fs'),path=require('node:path'),manifest=JSON.parse(fs.readFileSync(path.join(__dirname,'../hd-position-approved.json')));
 const cases=[[84,[4,-7]],[86,[3,-5]],[87,[-2,3]],[88,[3,-3]],[89,[-1,-6]],[90,[-1,3]],[91,[2,-5]],[92,[0,-6]],[94,[3,-5]],
  [97,[0,0]],[98,[0,0]],[100,[0,-8]],[101,[4,-8]],[102,[1,5]],[103,[1,5]],[104,[-2,-25]],[105,[-1,-13]],[106,[-8,-13]],
  [107,[-4,-22]],[118,[2,-15]],[119,[-7,-18]],[120,[2,-24]],[121,[5,-25]],[122,[-5,-23]],[123,[-1,-16]],[124,[-10,-25]],
  [125,[-2,-26]],[126,[1,-20]],[127,[-8,-33]],[128,[-3,-27]],[129,[-3,-31]],[132,[3,-24]],[133,[-1,-18]],[134,[-7,-22]],
  [136,[0,-26]],[137,[2,-19]]];
 const host=row=>({femaleSharedBase:{source,equipmentRig:'male',requested:{head:row.item},nativeHeadgear:row.item}});
 const original=JSON.stringify(manifest),changed=new Set(cases.map(([i])=>i));
 for(const [i,want] of cases){
  const row=manifest.records[i],receiver=host(row);
  assert.deepEqual(A.sharedHeadPosition(receiver,'female',manifest,row).cycle,want,'legacy head record '+i);
  assert.strictEqual(A.sharedHeadPosition(receiver,'male',manifest,row),row,'real male semantics stay unchanged');
  assert.deepEqual(A.sharedHeadPosition(receiver,'female',{...manifest,revision:manifest.revision+1},row).cycle,want,'editing another slot does not restore old padding');
 }
 manifest.records.forEach((row,i)=>{if(row.slot==='head'&&!changed.has(i))assert.strictEqual(A.sharedHeadPosition(host(row),'female',manifest,row),row,'unclassified head record '+i);});
 const old=manifest.records[84],receiver=host(old),edited={...old,cycle:[261,249]},witness={...old,witness:{...old.witness,gear:{...old.witness.gear,boots:9}}};
 for(const row of [edited,witness,{...old,source:'0'.repeat(64)}])assert.strictEqual(A.sharedHeadPosition(receiver,'female',manifest,row),row);
 const once=A.sharedHeadPosition(receiver,'female',manifest,old);
 assert.strictEqual(A.sharedHeadPosition(receiver,'female',manifest,once),once,'conversion is idempotent');
 assert.strictEqual(A.sharedHeadPosition({},'female',manifest,old),old);
 assert.strictEqual(A.sharedHeadPosition(receiver,'female',{...manifest,reference:'0'.repeat(40)},old),old);
 assert.equal(JSON.stringify(manifest),original,'approved JSON remains byte-for-byte representable without changes');
});
async function view(gender,shared=false,nativeHeadgear=false){
 const record={...source,body:gender==='feminino'?'female':'male',...(shared?{femaleSharedBase:{source,equipmentRig:'male',requested:{head:19},...(nativeHeadgear?{nativeHeadgear:19}:{})}}:{})};
 const session=A.session(record,{classId:'sword',appearance96:{gender},equipment},{},createCanvas);
 const draw=(phase,capture=false)=>session.visit(phase,capture,()=>{
  const c=createCanvas(64,64),ctx=c.getContext('2d');
  ctx.fillStyle='#ff00ff';ctx.fillRect(3,3,1,1); // Face/hair ownership is independent.
  for(const [slot,part,color,x,y,w,h] of [
   ['coat','panel','#ff0000',6,10,3,2],['weapon','blade','#00ff00',34,16,3,2],
   ['boots','boot148-left-front','#ffff00',12,44,2,2],['boots','boot148-right-front','#ff8800',25,44,2,2],
   ['head','helmet','#00ffff',46,4,2,3]
  ]){
   const tile=createCanvas(w,h),pen=tile.getContext('2d');pen.fillStyle=color;pen.fillRect(0,0,w,h);
   A.blit(ctx,slot,part,'signed-'+part,tile,[x,y]);
  }
  return c;
 });
 draw(0,true);draw(1,true);
 await session.finish({width:64,height:64,pivot:{x:32,y:56}},[{frame:0,phase:0},{frame:1,phase:1}],8);
 const row=(slot,part,cycle,phases={},style)=>{
  const t=session.targets.find(t=>t.slot===slot&&t.part===part);assert(t,slot+'/'+part);
  const {limits,...identity}=t;return {...identity,cycle,phases,...(style?{style}:{})};
 };
 return {session,draw,row};
}

test('shared female equipment inherits the signed male cycle, phases and styles exactly once',async()=>{
 const male=await view('masculino'),female=await view('feminino',true),original=pixels(female.draw(0));
 const records=[
  male.row('coat','*',[2,1],{1:[1,0]},{cycle:{flip:true},phases:{1:{size:150}}}),
  male.row('weapon','*',[1,1],{1:[0,1]},{cycle:{angle:90},phases:{1:{flip:true,size:150}}}),
  male.row('boots','*',[-1,-1]),male.row('boots','foot:left',[1,0],{1:[0,-1]}),
  male.row('boots','boot148-left-front',[1,0],{},{cycle:{angle:180},phases:{1:{flip:true}}})
 ];
 const manifest=A.validate({...A.empty(),schema:3,records}),saved=JSON.stringify(manifest);
 assert.deepEqual(male.session.configure(manifest,true),[]);
 assert.deepEqual(female.session.configure(manifest,true),[]);
 assert(female.session.moved,'male records must reach the shared female equipment');
 for(const phase of [0,1]){
  const actual=female.draw(phase);
  assert.deepEqual(pixels(actual),pixels(male.draw(phase)),'native equipment pixels at phase '+phase);
  assert.deepEqual(pixel(actual,13,43-phase),[255,255,0,255],'pair, foot and panel offsets apply once');
  assert.deepEqual(pixel(actual,3,3),[255,0,255,255],'face/hair remain fixed');
 }
 assert.notDeepEqual(pixels(female.draw(0)),original);
 assert(female.session.targets.every(t=>t.body==='female'),'editing still addresses the female identity');
 assert.equal(JSON.stringify(manifest),saved,'approved male JSON is not duplicated or rewritten');
 const bad={...manifest,records:[{...records[0],source:'0'.repeat(64)}]};
 female.session.configure(bad,true);
 assert.equal(female.session.moved,false,'incompatible male source cannot move female pixels');
});

test('compatible male adjustments take priority and female records remain a valid fallback',async()=>{
 const male=await view('masculino'),female=await view('feminino',true),independent=await view('feminino');
 const maleCoat=male.row('coat','*',[3,1],{1:[2,0]},{cycle:{flip:true},phases:{}});
 const femaleCoat=female.row('coat','*',[-2,0]);
 for(const records of [[maleCoat,femaleCoat],[femaleCoat,maleCoat]]){
  female.session.configure({...A.empty(),schema:3,records},true);
  for(const phase of [0,1])assert.deepEqual(pixel(female.draw(phase),9+2*phase,11),[255,0,0,255]);
 }
 const ownDirection=A.withPosition(A.empty(),female.session.targets.find(t=>t.slot==='coat'&&t.part==='*'),'direction',[1,0]);
 female.session.configure({...ownDirection,records:[maleCoat,...ownDirection.records]},true);
 assert.deepEqual(pixel(female.draw(1),11,11),[255,0,0,255],'approved male cycle takes priority over female XY');
 for(const incompatible of [{...maleCoat,source:'0'.repeat(64)},{...maleCoat,phases:{99:[1,1]}},{...maleCoat,cycle:[100,0]}]){
  female.session.configure({...A.empty(),schema:3,records:[incompatible,femaleCoat]},true);
  assert.deepEqual(pixel(female.draw(1),4,10),[255,0,0,255],'a stale or clipped male adjustment must not discard valid female pixels');
 }
 const staleFemale={...femaleCoat,receiver:'old-female-receiver',witness:{role:'sword',gear:{coat:6,boots:148,weapon:0,head:19},look:{gender:'feminino'},hide:false}};
 female.session.configure({...A.empty(),schema:3,records:[maleCoat,staleFemale]},true);
 assert.deepEqual(pixel(female.draw(0),9,11),[255,0,0,255],'a stale female witness cannot invalidate the compatible male owner');
 independent.session.configure({...A.empty(),schema:3,records:[maleCoat]},true);
 assert.equal(independent.session.moved,false,'unrelated female source cannot borrow male adjustments');
 female.session.configure({...A.empty(),records:[male.row('head','*',[5,3])]},true);
 assert.equal(female.session.moved,false,'female registered helmet has not claimed the male receiver');
 assert.deepEqual(pixel(female.draw(0),46,4),[0,255,255,255]);
 const nativeHead=await view('feminino',true,true);
 nativeHead.session.configure({...A.empty(),records:[male.row('head','*',[5,3])]},true);
 assert.deepEqual(pixel(nativeHead.draw(0),51,7),[0,255,255,255],'a proven native helmet uses the male receiver');
});

test('native preparation bakes male adjustments on the shared female without inspection mode',async()=>{
 const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
 const ROOT=path.resolve(__dirname,'..');
 const {make}=require('./rework-integration-support.cjs');
 for(const file of ['player-rework-hair-anatomy-hd.js','player-rework-skin-hd.js','player-rework-sword0-checkpoint.js',
  'player-rework-female-head-palette-data.js','player-rework-female-head-materials.js','player-rework-female-hair-parts-hd.js',
  'player-rework-female-shared-appearance-hd.js','player-rework-female-base-garment-hd.js','player-rework-female-body-skin-hd.js',
  'player-rework-female-atomic-north-hd.js','player-rework-female-atomic-weapon-hd.js','player-rework-female-signed-garment-hd.js',
  'player-rework-female-shared-base-hd.js'])require(path.join(ROOT,file));
 const load=require('../tools/rework-hd-test-loader.cjs').create(ROOT);
 const api=make({fetchJSON:async file=>{
  const p=[path.join(ROOT,file),path.join(ROOT,'dist',file)].find(p=>fs.existsSync(p)||fs.existsSync(p+'.gz'));
  if(!p)throw Error('Missing fixture '+file);
  return JSON.parse(fs.existsSync(p)?fs.readFileSync(p):zlib.gunzipSync(fs.readFileSync(p+'.gz')));
 },loadImage:p=>fs.existsSync(path.join(ROOT,'dist',p))&&!fs.existsSync(path.join(ROOT,p))?
  require('@napi-rs/canvas').loadImage(path.join(ROOT,'dist',p)):load(p)});
 await api.ready;
 const player={classId:'sword',appearance96:global.MareCharacterAppearance.normalize({gender:'feminino',hairStyle:'hair-bob',hairColor:'blue'}),
  equipment:{coat:{def:6},boots:{def:148},weapon:{def:0}}};
 const options={action:'idle',direction:'south',consumer:'world'},resolved=api.selectVisual(player,options);
 assert(resolved?.femaleSharedBase,'fixture must use the actual female shared renderer');
 const male=global.MareFemaleSharedBaseHD.actorFor(player),bundles=[];
 try{
  const from=await api.prepareConfiguration([{player:male,options}],{inspectPositions:true,resolve:()=>({player:male,options,source:resolved.femaleSharedBase.source})});bundles.push(from);
  const target=await api.prepareConfiguration([{player,options}],{inspectPositions:true});bundles.push(target);
  const mv=from.positionView(options),fv=target.positionView(options);
  for(const slot of ['coat','boots','weapon']){
   const a=mv.targets.find(t=>t.slot===slot&&t.part==='*'),b=fv.targets.find(t=>t.slot===slot&&t.part==='*');
   assert(a&&b,'native signed '+slot);assert.equal(b.source,a.source,'same native signature for '+slot);assert.equal(b.receiver,a.receiver);
  }
  const approved=JSON.parse(fs.readFileSync(path.join(ROOT,'hd-position-approved.json')));
  const manifest={...approved,records:approved.records.filter(r=>r.slot==='weapon'&&r.item===0&&r.action==='idle'&&r.direction==='south')};
  const signed=manifest.records.find(r=>!r.range),weapon=mv.targets.find(t=>t.slot==='weapon'&&t.part==='*');
  assert(signed,'the approved JSON retains its signed source record');
  // This current wardrobe uses another signed receiver; its approved whole-item
  // directional default is intentionally portable between those native rigs.
  assert.equal(A.positionFor(weapon,manifest.records).range,'direction');
  assert.deepEqual(A.positionFor(weapon,manifest.records).cycle,[9,-1]);
  mv.set(manifest);
  fv.set({...manifest,records:manifest.records.map(r=>({...r,body:'female',...(r.witness?{witness:{...r.witness,look:{...r.witness.look,gender:'feminino'}}}:{})}))});
  const baked=await api.prepareConfiguration([{player,options}],{positions:manifest,bakePositions:true});bundles.push(baked);
  const sample={...options,progress:0},expected=createCanvas(fv.width,fv.height),actual=createCanvas(fv.width,fv.height),before=createCanvas(fv.width,fv.height);
  target.drawNative(expected.getContext('2d'),sample);target.drawNative(before.getContext('2d'),sample,true);baked.drawNative(actual.getContext('2d'),sample);
  assert.notDeepEqual(pixels(expected),pixels(before),'approved sword adjustment actually moves female weapon pixels');
  assert.deepEqual(pixels(actual),pixels(expected),'normal bake must activate inherited positions');
 }finally{for(const b of bundles)b.release();}
});
