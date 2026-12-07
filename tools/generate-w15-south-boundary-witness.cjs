#!/usr/bin/env node
'use strict';
// Reproduce the existing Node/Skia W15 composition, before canonical lookup.
// Writes numeric witnesses only. Never writes runtime, PNGs, masks or indexes.
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),crypto=require('node:crypto'),zlib=require('node:zlib');
const ROOT=path.resolve(__dirname,'..');
const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const packed=(bytes,i)=>(bytes[i]|bytes[i+1]<<8|bytes[i+2]<<16|bytes[i+3]<<24)>>>0;
function polygonAreaInPixel(points,x,y){
 let p=points.map(([a,b])=>[a-x,b-y]);
 for(const [axis,edge,positive]of [[0,0,true],[0,1,false],[1,0,true],[1,1,false]]){
  const next=[],inside=q=>positive?q[axis]>=edge:q[axis]<=edge;
  for(let i=0;i<p.length;i++){
   const a=p[i],b=p[(i+1)%p.length],aa=inside(a),bb=inside(b);
   if(aa)next.push(a);
   if(aa!==bb){const t=(edge-a[axis])/(b[axis]-a[axis]);next.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);}
  }
  p=next;if(!p.length)return 0;
 }
 return Math.abs(p.reduce((sum,a,i)=>{const b=p[(i+1)%p.length];return sum+a[0]*b[1]-b[0]*a[1];},0))/2;
}

async function generate({runtimeRoot=ROOT,assetsRoot=path.join(ROOT,'dist'),out,allHeadPalettes=false}={}){
 runtimeRoot=path.resolve(runtimeRoot);assetsRoot=path.resolve(assetsRoot);
 process.env.HD_PUBLISHED_ROOT=runtimeRoot;process.env.HD_ASSET_ROOT=assetsRoot;
 const target=fs.realpathSync(path.join(runtimeRoot,'player-rework-weapon-native-hd.js')),original=fs.readFileSync(target,'utf8');
 if(require.cache[target])throw Error('Run the witness generator in a fresh Node process');
 const marker='const source=draw(cannonSouthRaw),actual=draw(shaded);';
 if(original.split(marker).length!==2)throw Error('W15 diagnostic capture point changed');
 const lookup='canonicalCannon15SouthBoundary(r,s,l,cannonSouthRaw,shaded,gear[0],patch,mask,makeCanvas)';
 if(original.split(lookup).length>2)throw Error('W15 canonical lookup is not unique');
 const opaqueLookup='canonicalCyborgSouthOpaque(r,s,l,cannonSouthRaw,shaded,gear[0],patch,mask,cannonBoundary,makeCanvas)';
 if(original.includes('function canonicalCyborgSouthOpaque(')&&original.split(opaqueLookup).length!==2)
  throw Error('Cyborg opaque lookup changed; the witness must use the original Canvas composition');
 // Captured source/actual are produced by the original draw-and-clip operation.
 // Disable both later canonical paths only in this process. This keeps the
 // original Canvas composition and every old source guard as the oracle.
 const captureName='__w15BoundaryWitnessCapture';
 const instrumented=original.replace(marker,marker+'\nif(r.item===15)globalThis.'+captureName+'(r,Number(s.state),l,patch,mask,source,actual,cannonSouthRaw,shaded,gear);')
  .replace(lookup,'new Map()').replace(opaqueLookup,'new Map()');
 const oldLoader=Module._extensions['.js'];
 Module._extensions['.js']=function(module,file){
  if(file===target)return module._compile(instrumented,file);
  return oldLoader(module,file);
 };
 let support;
 try{support=require(path.join(ROOT,'tests/rework-integration-support.cjs'));}
 finally{Module._extensions['.js']=oldLoader;}
 const {make,cv}=support,A=require(path.join(runtimeRoot,'character-appearance.js'));
 for(const file of ['player-rework-hair-anatomy-hd','player-rework-skin-hd','player-rework-female-head-palette-data','player-rework-female-head-materials','player-rework-female-hair-parts-hd',
  'player-rework-female-shared-appearance-hd','player-rework-female-base-garment-hd','player-rework-female-body-skin-hd','player-rework-female-atomic-north-hd',
  'player-rework-female-atomic-weapon-hd','player-rework-female-signed-garment-hd','player-rework-female-shared-base-hd','player-rework-sword0-checkpoint'])require(path.join(runtimeRoot,file+'.js'));
 const api=make(),frames=new Map(),configurations=[],pixels=c=>c.getContext('2d').getImageData(0,0,640,640).data;
 let current;
 globalThis[captureName]=(r,state,layer,patch,mask,source,actual,rawCanvas,shadedCanvas,gear)=>{
  if(!current||gear.length!==1)throw Error('Unexpected capture context');
  const raw=pixels(rawCanvas),shaded=pixels(shadedCanvas),tile=cv.createCanvas(640,640);
  tile.getContext('2d').drawImage(gear[0],0,0);const hardware=Buffer.from(pixels(tile));tile.width=1;
  let frame=frames.get(state);
  if(!frame){
   const c=cv.createCanvas(640,640),x=c.getContext('2d');x.beginPath();layer.ownCannon15Restore.forEach(([a,b],i)=>i?x.lineTo(a,b):x.moveTo(a,b));x.closePath();x.clip();x.fillStyle='white';x.fillRect(0,0,640,640);
   const coverage=Buffer.from(pixels(c));c.width=1;
   frame={state,sourceArchive:r.sourceArchiveSHA256,patchSHA:layer.sha256,maskSHA:layer.mask.sha256,gearPath:layer.ownCannon15Gear.url,
    restore:layer.ownCannon15Restore,maskCount:layer.ownCannon15Count,points:new Map()};
   for(let i=0;i<mask.length;i+=4)if(mask[i]){
    const pixel=i/4,px=pixel%640,py=Math.floor(pixel/640),alpha=coverage[i+3],area=polygonAreaInPixel(frame.restore,px,py);
    // This epsilon classifies polygon area only; it never relaxes pixel guards.
    if(alpha>0&&alpha<255||area>1e-9&&area<1-1e-9)
     frame.points.set(pixel,{pixel,coverage:alpha,area,raw:packed(raw,i),gear:packed(hardware,i),patch:packed(patch,i),materials:new Map()});
   }
   frames.set(state,frame);
  }
  for(const pin of frame.points.values()){
   const i=pin.pixel*4;
   if(mask[i]!==255||pin.raw!==packed(raw,i)||pin.gear!==packed(hardware,i)||pin.patch!==packed(patch,i)||packed(source,i)!==pin.patch)
    throw Error('Canonical inputs differ from the signed authored source');
   const material=packed(shaded,i),output=packed(actual,i);
   if((output>>>24)!==(pin.patch>>>24))throw Error('Material changes authored alpha');
   if(pin.materials.has(material)&&pin.materials.get(material)!==output)throw Error('A material RGBA has two canonical outputs');
   pin.materials.set(material,output);current.samples.set(state+'/'+pin.pixel,material);
  }
 };
 await api.ready;
 const world=require(path.join(runtimeRoot,'paper-doll-96-lobby.js')),weapons=JSON.parse(fs.readFileSync(path.join(assetsRoot,'tools/paper-doll-96-v3/weapons.json')));
 const skins=Object.keys(A.skins),hairs=Object.keys(A.hairs),eyes=Object.keys(A.eyes),plan=[];
 for(const gender of ['masculino','feminino']){
  for(const skin of skins)for(const hair of hairs)for(const eye of allHeadPalettes?eyes:['blue'])plan.push({gender,skin,hair,eye});
  if(!allHeadPalettes)for(const skin of ['light','porcelain','ebony'])for(const eye of eyes.filter(e=>e!=='blue'))plan.push({gender,skin,hair:'black',eye});
 }
 try{
  for(const look of plan){
   current={...look,samples:new Map()};
   const player=A.commit({classId:'cyborg',equipment:{weapon:{def:15}}},{gender:look.gender,skinColor:look.skin,hairStyle:'original',hairColor:look.hair,eyeStyle:'original',eyeColor:look.eye},()=>true);
   const options={action:'attack',direction:'south',consumer:'world'},source=world.selectWorldHDOnly(api,weapons,player,options);
   if(!source)throw Error('No approved W15 route for '+JSON.stringify(look));
   let bundle;
   try{bundle=await api.prepareConfiguration([{player,options,source}],{resolve:x=>x});}
   finally{bundle?.release();}
   if(frames.size!==8||current.samples.size===0||current.samples.size!==[...frames.values()].reduce((n,f)=>n+f.points.size,0))throw Error('Not every boundary state was captured');
   configurations.push(current);if(configurations.length%20===0)console.log(JSON.stringify({completed:configurations.length,planned:plan.length}));
  }
 }finally{delete globalThis[captureName];}
 const identity=c=>[c.gender,c.skin,c.hair,c.eye].join('/'),byConfiguration=new Map(configurations.map(c=>[identity(c),c]));
 const comparisons=configurations.filter(c=>c.hair!=='black'||c.eye!=='blue').map(c=>{
  const baseline=byConfiguration.get([c.gender,c.skin,'black','blue'].join('/'));
  return {gender:c.gender,skin:c.skin,hair:c.hair,eye:c.eye,changedBoundaryInputs:[...c.samples].filter(([key,value])=>baseline.samples.get(key)!==value).length};
 });
 const ordered=[...frames.values()].sort((a,b)=>a.state-b.state),all=ordered.flatMap(f=>[...f.points.values()]);
 const report={schema:'w15-south-canonical-boundary-v1',packing:'unsigned uint32 little-endian RGBA',
  provenance:{runtimeRoot,assetsRoot,sourceHash:sha(original),canonicalLookupDisabledInMemory:original.includes(lookup),
   femaleProviderHash:sha(fs.readFileSync(path.join(runtimeRoot,'player-rework-female-shared-base-hd.js'))),
   canvasVersion:JSON.parse(fs.readFileSync(path.join(ROOT,'node_modules/@napi-rs/canvas/package.json'))).version},
  coverage:{skins,hairs,eyes,allHeadPalettes,configurations:configurations.length,statesPerConfiguration:8,
   eyeSamples:allHeadPalettes?'all skin/hair/eye products':'all eyes at light/porcelain/ebony with black hair; skin/hair product with blue eyes'},
  frames:ordered.map(f=>({state:f.state,sourceArchive:f.sourceArchive,patchSHA:f.patchSHA,maskSHA:f.maskSHA,gearPath:f.gearPath,restore:f.restore,maskCount:f.maskCount,
   points:[...f.points.values()].map(p=>[p.pixel,p.raw,p.gear,p.patch,[...p.materials]])}))};
 const encoded=JSON.stringify(report),summary={positions:all.length,positionsByState:ordered.map(f=>f.points.size),
  materialEntries:all.reduce((n,p)=>n+p.materials.size,0),configurations:configurations.length,canonicalFrames:configurations.length*8,
  rawGearPatchInputsStable:true,materialKeyCollisions:0,uncompressedBytes:Buffer.byteLength(encoded),gzipBytes:zlib.gzipSync(encoded).length,
  eyeComparisons:comparisons.filter(c=>c.eye!=='blue').length,eyeComparisonsWithChangedInputs:comparisons.filter(c=>c.eye!=='blue'&&c.changedBoundaryInputs).length,
  hairComparisons:comparisons.filter(c=>c.hair!=='black').length,hairComparisonsWithChangedInputs:comparisons.filter(c=>c.hair!=='black'&&c.changedBoundaryInputs).length};
 fs.mkdirSync(path.dirname(path.resolve(out)),{recursive:true});fs.writeFileSync(out,encoded+'\n');
 fs.writeFileSync(out.replace(/\.json$/,'')+'-summary.json',JSON.stringify({summary,comparisons},null,2)+'\n');
 return summary;
}
module.exports={polygonAreaInPixel,generate};
if(require.main===module){
 const args=process.argv.slice(2),arg=name=>{const i=args.indexOf(name);return i<0?null:args[i+1];};
 if(!arg('--out')){console.error('Usage: node tools/generate-w15-south-boundary-witness.cjs --out /absolute/table.json [--runtime-root source] [--assets-root dist] [--all-head-palettes]');process.exitCode=2;}
 else generate({runtimeRoot:arg('--runtime-root')||ROOT,assetsRoot:arg('--assets-root')||path.join(ROOT,'dist'),out:arg('--out'),allHeadPalettes:args.includes('--all-head-palettes')})
  .then(summary=>console.log(JSON.stringify(summary))).catch(error=>{console.error(error);process.exitCode=1;});
}
