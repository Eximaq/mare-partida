#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),cp=require('node:child_process');
const ROOT=path.resolve(__dirname,'..');
const RUNTIME=['player-rework-native-hd.js','paper-doll-96-lobby.js','player-rework-female-shared-base-hd.js',
 'player-rework-female-shared-appearance-hd.js','player-rework-female-body-skin-hd.js','player-rework-female-atomic-weapon-hd.js',
 'player-rework-female-signed-garment-hd.js','player-rework-weapon-native-hd.js','player-rework-weapon-carry-hd.js',
 'player-rework-modular-outfits-hd.js','headgear-visibility.js','item-catalog.js'];
const phases=[0,.35,.5,.999],sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
function pixelEvidence(pixels,width,height,reference=null){
 if(pixels.length!==width*height*4||reference&&reference.length!==pixels.length)throw Error('RGBA dimensions do not match');
 let opaquePixels=0,changedPixels=reference?0:null,minX=width,minY=height,maxX=-1,maxY=-1;
 for(let offset=0;offset<pixels.length;offset+=4){
  if(pixels[offset+3]){const pixel=offset/4,x=pixel%width,y=Math.floor(pixel/width);opaquePixels++;minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}
  if(reference&&(pixels[offset]!==reference[offset]||pixels[offset+1]!==reference[offset+1]||pixels[offset+2]!==reference[offset+2]||pixels[offset+3]!==reference[offset+3]))changedPixels++;
 }
 return {opaquePixels,bounds:opaquePixels?[minX,minY,maxX+1,maxY+1]:null,changedPixels,sha256:sha(pixels)};
}
function classifyRaster(row){
 if(!row.selected)return 'no-hd';
 if(row.error)return 'render-error';
 if(row.omitted?.length||row.unsupported?.length)return 'partial-route';
 if(!row.frames?.length)return 'not-rendered';
 if(row.frames.some(f=>f.opaquePixels===0))return 'blank-frame';
 if(row.hidden)return 'hidden-by-policy';
 if(row.slot==='weapon')return 'rendered-native-weapon';
 return row.frames.some(f=>f.changedPixels>0)?'rendered-with-pixel-change':'no-visible-item-change';
}
function catalog(root){
 const mod=file=>require(path.join(root,file+'.js'));
 return mod('item-catalog').create({forge:mod('forge-system'),prison:mod('prison-system'),haki:mod('haki-system'),
  akuma:mod('akuma-system'),hakiProgression:mod('haki-progression')}).items;
}
async function rasterItem({root=ROOT,builtRoot=root,item}){
 root=path.resolve(root);builtRoot=path.resolve(builtRoot);
 process.env.HD_PUBLISHED_ROOT=root;process.env.HD_ASSET_ROOT=builtRoot;
 const {make,cv}=require(path.join(ROOT,'tests/rework-integration-support.cjs'));
 for(const file of ['player-rework-hair-anatomy-hd','player-rework-skin-hd','player-rework-female-head-palette-data',
  'player-rework-female-head-materials','player-rework-female-hair-parts-hd','player-rework-female-shared-appearance-hd',
  'player-rework-female-base-garment-hd','player-rework-female-body-skin-hd','player-rework-female-atomic-north-hd',
  'player-rework-female-atomic-weapon-hd','player-rework-female-signed-garment-hd','player-rework-female-shared-base-hd',
  'player-rework-sword0-checkpoint'])require(path.join(root,file+'.js'));
 const A=require(path.join(root,'character-appearance.js')),world=require(path.join(root,'paper-doll-96-lobby.js'));
 const weapons=JSON.parse(fs.readFileSync(path.join(builtRoot,'tools/paper-doll-96-v3/weapons.json'))),definition=catalog(root)[item];
 const {visibleEquipmentFor,classifyRoute}=require('./audit-online-animation-routes.cjs');
 const api=make(),started=performance.now();await api.ready;
 if(api.snapshot().state!=='ready')throw Error(api.snapshot().error||'Native renderer did not initialize');
 const classId=definition.slot==='weapon'?definition.type:'brawler',rows=[];
 let peakRSS=process.memoryUsage().rss,referenceDraws=0,equipmentDraws=0;
 for(const gender of ['masculino','feminino'])for(const direction of ['north','south','east','west'])for(const action of ['idle','walk','attack']){
  const player=A.commit({classId,equipment:{[definition.slot]:{def:item}}},
   {gender,skinColor:'light',hairColor:'black',eyeColor:'blue',hairStyle:'original',eyeStyle:'original'},()=>true),saved=JSON.stringify(player);
  const options={consumer:'world',action,direction},visible=visibleEquipmentFor(player,options);
  const source=world.selectWorldHDOnly(api,weapons,player,options),verdict=classifyRoute(source,visible);
  const row={item,name:definition.name,slot:definition.slot,classId,gender,action,direction,hidden:!Object.hasOwn(visible,definition.slot),
   selected:!!source,source:source?.id??null,resolvedAction:source?.resolvedAction??source?.action??null,
   omitted:source?.omitted||[],unsupported:source?.unsupported||[],allVisibleSlotsDeclared:verdict.allRequestedSlotsDeclared,
   frames:[],validation:'native-Canvas-rendered; no live clients',remoteObservation:'not-executed'};
  let bundle,referenceBundle;
  try{
   if(source){
    bundle=await api.prepareConfiguration([{player,options}],{resolve:pose=>({...pose,source})});
    row.preparedCoverage=bundle.coverage?.[0]??null;
    row.omitted=[...new Set([...row.omitted,...(row.preparedCoverage?.omitted||[])])];
    row.unsupported=[...new Set([...row.unsupported,...(row.preparedCoverage?.unsupported||[])])];
    if(definition.slot!=='weapon'){
     const bare={...player,equipment:{}},reference=world.selectWorldHDOnly(api,weapons,bare,options);
     if(!reference)throw Error('No bare reference for clothing comparison');
     referenceBundle=await api.prepareConfiguration([{player:bare,options}],{resolve:pose=>({...pose,source:reference})});
    }
    for(const progress of phases){
     let reference=null;
     if(referenceBundle){
      const canvas=cv.createCanvas(1024,1024),ctx=canvas.getContext('2d');
      if(!referenceBundle.drawNative(ctx,{...options,progress}))throw Error('Bare reference failed to draw');
      reference=Buffer.from(ctx.getImageData(0,0,1024,1024).data);canvas.width=1;referenceDraws++;
     }
     const canvas=cv.createCanvas(1024,1024),ctx=canvas.getContext('2d');
     const info=bundle.drawNative(ctx,{...options,progress});if(!info)throw Error('Selected equipment failed to draw');
     const pixels=Buffer.from(ctx.getImageData(0,0,1024,1024).data),evidence=pixelEvidence(pixels,1024,1024,reference);
     row.frames.push({progress,...evidence,width:info.width??null,height:info.height??null,pivot:info.pivot??null});
     canvas.width=1;equipmentDraws++;
     peakRSS=Math.max(peakRSS,process.memoryUsage().rss);
    }
   }
  }catch(error){row.error=String(error.stack||error).slice(0,1400);}
  finally{bundle?.release();referenceBundle?.release();}
  if(JSON.stringify(player)!==saved)row.error='Native renderer mutated the saved player';
  row.distinctSampledFrames=new Set(row.frames.map(f=>f.sha256)).size;row.status=classifyRaster(row);rows.push(row);
 }
 return {item,slot:definition.slot,name:definition.name,durationMs:Math.round(performance.now()-started),peakRSS,
  equipmentDraws,referenceDraws,initialization:api.snapshot(),rows};
}
const goodStatuses=new Set(['rendered-native-weapon','rendered-with-pixel-change','hidden-by-policy']);
function summarize(items,planned){
 const rows=items.flatMap(x=>x.rows||[]),counts={};for(const row of rows)counts[row.status]=(counts[row.status]||0)+1;
 return {plannedItems:planned,completedItems:items.length,fatalItems:items.filter(x=>x.fatal).length,
  configurations:rows.length,expectedConfigurations:planned*24,equipmentDraws:items.reduce((sum,x)=>sum+(x.equipmentDraws||0),0),
  referenceDraws:items.reduce((sum,x)=>sum+(x.referenceDraws||0),0),counts,
  flaggedConfigurations:rows.filter(x=>!goodStatuses.has(x.status)).length,
  maximumWorkerRSS:Math.max(0,...items.map(x=>x.peakRSS||0)),workerDurationMs:items.reduce((sum,x)=>sum+(x.durationMs||0),0)};
}
async function run({root=ROOT,builtRoot=root,outDir,items=null,pauseFile,resume=false}){
 root=path.resolve(root);builtRoot=path.resolve(builtRoot);outDir=path.resolve(outDir);
 fs.mkdirSync(outDir,{recursive:true});pauseFile=pauseFile||path.join(outDir,'PAUSE');
 const {workingTreeProvenance,csv}=require('./audit-online-animation-inventory.cjs');
 const provenance=workingTreeProvenance(root,RUNTIME),runtimeFingerprint=sha(JSON.stringify(provenance.fingerprints)+fs.readFileSync(__filename));
 const allowed=new Set(['weapon','coat','legs','boots','gloves','head']),defs=catalog(root);
 const ids=defs.flatMap((d,i)=>allowed.has(d.slot)&&(!items||items.includes(i))?[i]:[]),finished=[],startedAt=new Date().toISOString();
 const writeProgress=status=>fs.writeFileSync(path.join(outDir,'progress.json'),JSON.stringify({status,startedAt,updatedAt:new Date().toISOString(),pauseFile,...summarize(finished,ids.length)},null,2)+'\n');
 for(const item of ids){
  while(fs.existsSync(pauseFile)){writeProgress('paused-between-items');await new Promise(resolve=>setTimeout(resolve,2000));}
  if(sha(JSON.stringify(workingTreeProvenance(root,RUNTIME).fingerprints)+fs.readFileSync(__filename))!==runtimeFingerprint)throw Error('Runtime changed during raster audit; resume with a consistent build');
  const output=path.join(outDir,'item-'+item+'.json');
  let result=resume&&fs.existsSync(output)?JSON.parse(fs.readFileSync(output)):null;
  if(result?.runtimeFingerprint!==runtimeFingerprint||result?.fatal){
   writeProgress('rendering-item-'+item);
   let errors='';
   const code=await new Promise((resolve,reject)=>{
    const child=cp.spawn(process.execPath,[__filename,'--worker-item',String(item),'--root',root,'--built-root',builtRoot,'--out-dir',outDir],{stdio:['ignore','ignore','pipe']});
    child.stderr.on('data',chunk=>{if(errors.length<12000)errors+=chunk;});child.on('error',reject);child.on('close',(code,signal)=>resolve({code,signal}));
   });
   result=code.code===0&&fs.existsSync(output)?JSON.parse(fs.readFileSync(output)):{item,fatal:{...code,errors},rows:[]};
   result.runtimeFingerprint=runtimeFingerprint;fs.writeFileSync(output,JSON.stringify(result,null,2)+'\n');
  }
  finished.push(result);writeProgress('between-items');
  console.log(JSON.stringify({done:finished.length,total:ids.length,item,durationMs:result.durationMs,peakRSS:result.peakRSS,flagged:result.rows?.filter(row=>!goodStatuses.has(row.status)).length,fatal:!!result.fatal}));
 }
 const summary=summarize(finished,ids.length),report={schema:'kaizoku-online-animation-raster-v1',startedAt,finishedAt:new Date().toISOString(),
  revision:cp.execFileSync('git',['-C',root,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),provenance,builtRoot,runtimeFingerprint,
  scope:'Isolated catalog weapons and clothing, both bodies, four cardinal directions, idle/walk/attack. Four phase samples per configuration. Real PNG/Canvas rendering; clothing compared with the same bare receiver. One process per item bounds decoder/cache lifetime.',
  limitations:['Clothing uses the unarmed brawler receiver; mixed outfits and every weapon/clothing pair are outside this raster sweep.',
   'Four phase samples do not cover every authored frame or prove smooth live playback.','A nonzero clothing difference proves a visible contribution, not artistic quality or absence of occlusion conflicts.',
   'Headgear hidden by production policy is reported separately.','No live clients or server performance are measured.','Opaque pixel counts mean alpha greater than zero; translucent pixels are included.'],summary,items:finished,rows:finished.flatMap(x=>x.rows||[])};
 fs.writeFileSync(path.join(outDir,'report.json'),JSON.stringify(report,null,2)+'\n');
 fs.writeFileSync(path.join(outDir,'matrix.csv'),csv(report.rows,['item','name','slot','classId','gender','action','direction','hidden','selected','status','allVisibleSlotsDeclared','source','resolvedAction','omitted','unsupported','preparedCoverage','distinctSampledFrames','frames','error','validation','remoteObservation']));
 writeProgress('complete');return report;
}
module.exports={pixelEvidence,classifyRaster,rasterItem,run,summarize};
if(require.main===module){
 const args=process.argv.slice(2),arg=name=>{const index=args.indexOf(name);return index<0?null:args[index+1];};
 const root=path.resolve(arg('--root')||ROOT),builtRoot=path.resolve(arg('--built-root')||root),outDir=arg('--out-dir'),worker=arg('--worker-item');
 if(!outDir){console.error('Usage: node tools/audit-online-animation-raster.cjs --out-dir /absolute/directory [--built-root dist] [--items 4,8] [--resume] [--pause-file /absolute/PAUSE]');process.exitCode=2;}
 else if(worker!==null)rasterItem({root,builtRoot,item:Number(worker)}).then(result=>{
  fs.mkdirSync(outDir,{recursive:true});fs.writeFileSync(path.join(outDir,'item-'+worker+'.json'),JSON.stringify(result,null,2)+'\n');
 }).catch(error=>{console.error(error);process.exitCode=1;});
 else run({root,builtRoot,outDir,items:arg('--items')?.split(',').map(Number),pauseFile:arg('--pause-file'),resume:args.includes('--resume')})
  .then(report=>{console.log(JSON.stringify({executedState:report.provenance.executedState,runtimeFingerprint:report.runtimeFingerprint,...report.summary}));if(report.summary.fatalItems||report.summary.flaggedConfigurations)process.exitCode=1;})
  .catch(error=>{console.error(error);process.exitCode=1;});
}
