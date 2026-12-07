'use strict';
const assert=require('node:assert/strict'),p=require('node:path'),fs=require('node:fs'),A=require('../character-appearance'),{make,cv}=require('./rework-integration-support.cjs'),api=make();
const runtimeRoot=p.resolve(process.env.HD_PUBLISHED_ROOT||p.dirname(__dirname)),assetRoot=p.resolve(process.env.HD_ASSET_ROOT||runtimeRoot);
const V=global.ReworkAccessoryVendor,idx=JSON.parse(fs.readFileSync(p.join(assetRoot,'tools/rework-weapon-layers-hd/index.json'))),load=require('../tools/rework-hd-test-loader.cjs').create(assetRoot,runtimeRoot);
const record=idx.records.find(r=>r.id==='cannon15-south-native-layers'),d=record.basePack.pack.directions.south;
const makeCanvas=cv.createCanvas,pix=c=>Buffer.from(c.getContext('2d').getImageData(0,0,640,640).data),canvas=()=>makeCanvas(640,640),opt={action:'attack-unarmed',direction:'south',consumer:'world'};
const player=(skin='light',rest={},look={})=>JSON.parse(JSON.stringify(A.commit({id:'cannon15',classId:'cyborg',equipment:{weapon:{def:15}},...rest},{skinColor:skin,...look},()=>true)));
const native=global.MareReworkWeaponNativeHD.create(idx,{vendor:V,makeCanvas});
const base=global.MareReworkBaseHD.create({schema:'rework-full-hd-v1',records:[]},{vendor:V,prefix:''});
const pathDraw=(c,pts)=>{c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.clip();};
(async()=>{await api.ready;
const raw=player();const own=api.select(raw,opt);
assert(own?.ownedCannon15SouthAttack);assert.deepEqual(own.timeline,record.timeline);assert.deepEqual(own.pivot,[80,128]);assert.equal(own.fps,12);assert.equal(own.basePack.pack.directions.south.clip.contactFrame,4);
const legacy={...raw,appearance96:{...raw.appearance96,skinColor:'original',hairColor:'original',eyeColor:'original'}};
assert.equal(api.select(legacy,opt).id,record.id);
for(const q of [player('light',{classId:'brawler'}),player('light',{equipment:{weapon:{def:15,variant:'unreviewed'}}}),player('light',{equipment:{weapon:{def:15},gloves:26}}),player('light',{equipment:{weapon:{def:15},coat:151}}),player('light',{equipment:{weapon:{def:118}}}),player('light',{}, {hairStyle:'hair-bob'})])
 assert(!api.select(q,opt)?.ownedCannon15SouthAttack);
// The current saved-head contract supports all published eye palettes.
for(const eyeColor of Object.keys(A.eyes))assert(api.select(player('light',{}, {eyeColor}),opt)?.ownedCannon15SouthAttack);
for(const o of [{action:'walk'},{weaponless:true},{consumer:'portrait'},{direction:'east'},{direction:'north'}])assert(!api.select(raw,{...opt,...o})?.ownedCannon15SouthAttack);
const prefix='tools/rework-weapon-layers-hd/',files=new Map(await Promise.all(native.requiredFiles(own).map(async f=>[f,await load(f)])));
const face=d.layers.find(l=>l.slot==='face'),MP=global.MareReworkModularOutfitsHD,ir=MP.southIrisSamples();
assert.equal(ir.length,45);
const absolute=(x)=>prefix+record.basePack.images[x];
const irPaint=(src,old)=>{const c=canvas(),x=c.getContext('2d');x.drawImage(src,0,0);const y=x.getImageData(0,0,640,640);for(const [a,b,R,G,B,alpha,i]of ir){const j=(b*640+a)*4,h=parseInt(A.eyes.blue.ramp[i-1].slice(1),16);assert.equal(y.data[j+3],alpha);y.data.set([h>>>16,(h>>>8)&255,h&255],j);}x.putImageData(y,0,0);return c;};
let report={};
for(const tone of Object.keys(A.skins)){
 const actor=player(tone),old=JSON.stringify(actor),r=api.select(actor,opt);assert(r?.ownedCannon15SouthAttack);
 const ready=await api.prepareConfiguration([{player:actor,source:r,options:opt}],{resolve:v=>v});
 try{const phases=[];
 for(let i=0;i<8;i++){
  let w;assert(ready.draw({save(){},restore(){},drawImage(y){w=y}},actor,{...opt,progress:(i+.25)/8}));const sampled=pix(w);
  const q=r.states[i].layers[0],origLayer=record.states[i].layers[0],gear=files.get(prefix+q.ownCannon15Gear.url),mask=files.get(prefix+q.mask.url);
  const frameSources=d.layers.map(l=>l.frames?.[i]||l.source),assets=new Map(frameSources.map(h=>[h,files.get(absolute(h))]));
  const stock=canvas(),b=canvas(),flat=canvas(),tc=flat.getContext('2d'),maskC=canvas();
  native.render(stock.getContext('2d'),record,files,{frame:i});
  base.render(b.getContext('2d'),{id:'fixture-render',pack:record.basePack.pack,direction:'south',sourceRefs:frameSources},assets,{frame:i,appearance:r.colorAppearance,makeCanvas,afterMaterialSource:(k,im,old)=>k===face.source?irPaint(im,old):im});
  tc.drawImage(b,0,0);tc.drawImage(gear,0,0);tc.save();pathDraw(tc,q.ownCannon15Restore);tc.drawImage(b,0,0);tc.restore();
  maskC.getContext('2d').drawImage(mask,0,0);
  const original=pix(stock),skin=pix(b),composed=pix(flat),matte=pix(maskC);let n=0,skinN=0;
  for(let j=0;j<matte.length;j+=4){const allowed=matte[j]!==0;a: {
    assert.equal(sampled.readUInt32LE(j),(allowed?composed:skin).readUInt32LE(j),'native South pose '+i+' at '+j/4);
    assert.equal(sampled[j+3],original[j+3]);if(allowed){n++;skinN+=+(sampled.readUInt32LE(j)!==original.readUInt32LE(j));}
   }}
  assert(n===q.ownCannon15Count&&skinN>0);assert.equal(q.sha256,origLayer.sha256);
  for(const [x,y,R,G,B,av,t]of ir){const c=parseInt(A.eyes.blue.ramp[t-1].slice(1),16),j=(y*640+x)*4;assert.deepEqual([...sampled.subarray(j,j+4)],[c>>>16,(c>>>8)&255,c&255,av]);}
  phases.push([n,skinN]);
 }
 report[tone]=phases;assert.equal(JSON.stringify(actor),old);
 }finally{ready.release();}global.gc?.();
}
// The canonical boundary must never turn edited material, mask or geometry
// into accepted artwork. Alter real decoded inputs after the signed loader.
const runtime=fs.readFileSync(p.resolve(process.env.HD_PUBLISHED_ROOT||p.dirname(__dirname),'player-rework-weapon-native-hd.js'),'utf8');
const boundary=JSON.parse(runtime.match(/const cannon15SouthBoundaryWitness=(.+);\r?\n/)[1]);
const pixel=boundary[0][0][0],offset=pixel*4;
const corruptions=['body','gear','patch','mask','polygon','count'];
for(const kind of corruptions){
 const r=structuredClone(own),l=r.states[0].layers[0],inputs=new Map(files),target=canvas();let changed;
 try{
  if(kind==='polygon')l.ownCannon15Restore[0][0]+=.25;
  else if(kind==='count')l.ownCannon15Count++;
  else{
   const ref=kind==='body'?r.basePack.pack.directions.south.layers.find(v=>v.id==='skin-arms-phase').frames[0]
    :kind==='gear'?l.ownCannon15Gear.url:kind==='mask'?l.mask.url:l.url;
   const key=prefix+ref;changed=canvas();const ctx=changed.getContext('2d');ctx.drawImage(inputs.get(key),0,0);
   const data=ctx.getImageData(0,0,640,640);data.data[offset]^=64;ctx.putImageData(data,0,0);inputs.set(key,changed);
  }
  assert.throws(()=>native.render(target.getContext('2d'),r,inputs,{frame:0}),
   /W15 South boundary source differs|Unverified W15 South boundary authority/,kind+' stays rejected');
 }finally{target.width=1;if(changed)changed.width=1;}
}
console.log('PASS W15 SOUTH 64 saved frames, full ordered RGBA + exact iris/clock/skin/alpha; six source/geometry corruptions rejected',JSON.stringify(report));
})().catch(e=>{console.error(e);process.exitCode=1});
