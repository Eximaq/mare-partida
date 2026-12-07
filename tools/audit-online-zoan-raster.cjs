#!/usr/bin/env node
'use strict';

// Exercise the shipped transformation renderer with real PNG decoding/Canvas.
// Isolated VM caches are not browser sessions or a network synchronization test.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const crypto=require('node:crypto'),cp=require('node:child_process');
const cv=require('@napi-rs/canvas');
const {pixelEvidence}=require('./audit-online-animation-raster.cjs');
const ROOT=path.resolve(__dirname,'..');
const FILES=['sprite-combat-v2-data.js','zoan-art.js','sprite-combat-v2.js'];
const PHASES=[0,.35,.65,.999],SIZE=512,ANCHOR=[256,400];
const sha=value=>crypto.createHash('sha256').update(value).digest('hex');
const git=(root,args)=>cp.execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim();

function renderer(root){
 const errors=[],pending=[];
 class AssetImage {
  constructor(){this.complete=false;this.naturalWidth=0;this.naturalHeight=0;this.listeners={};}
  addEventListener(name,fn){(this.listeners[name]??=[]).push(fn);}
  set src(url){
   const resolved=path.resolve(root,String(url).split('?')[0]);
   if(!resolved.startsWith(root+path.sep))throw Error('Asset path leaves the audit root');
   this.task=cv.loadImage(resolved).then(image=>{
    this.native=image;this.complete=true;this.naturalWidth=image.width;this.naturalHeight=image.height;
    for(const listener of this.listeners.load||[])listener();
   }).catch(error=>{
    this.complete=true;errors.push(String(error));
    for(const listener of this.listeners.error||[])listener();
    throw error;
   });
   // Keep a handler even when status(), rather than prepare(), starts a request.
   pending.push(this.task);this.task.catch(()=>{});
  }
  decode(){return this.task;}
 }
 const context=vm.createContext({Image:AssetImage,URL,Date,Promise,Map,WeakMap,Number,
  console:{error:(...values)=>errors.push(values.map(value=>typeof value==='string'?value:JSON.stringify(value)).join(' '))}});
 for(const file of FILES)vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
 const canvas=cv.createCanvas(SIZE,SIZE),native=canvas.getContext('2d');
 const drawContext=new Proxy(native,{
  get(target,key){
   if(key==='drawImage')return (image,...args)=>target.drawImage(image.native||image,...args);
   const value=Reflect.get(target,key,target);return typeof value==='function'?value.bind(target):value;
  },
  set(target,key,value){Reflect.set(target,key,value,target);return true;}
 });
 return {context,canvas,native,drawContext,errors,pending};
}

async function audit({root=ROOT,outDir,only=[]}={}){
 root=path.resolve(root);outDir=path.resolve(outDir);
 fs.mkdirSync(outDir,{recursive:true});
 const revision=git(ROOT,['rev-parse','HEAD']),status=git(ROOT,['status','--short']);
 const hashes=Object.fromEntries(FILES.map(file=>[file,sha(fs.readFileSync(path.join(root,file)))]));
 const setup=renderer(root),registered=Object.entries(setup.context.MareSpriteCombatV2.fruits);
 setup.canvas.width=1;
 const unknown=only.filter(value=>!registered.some(([id,key])=>value===id||value===key));
 if(unknown.length)throw Error('Unknown transformation filter: '+unknown.join(', '));
 const forms=registered.filter(([id,key])=>!only.length||only.includes(id)||only.includes(key));
 if(!forms.length)throw Error('No registered transformations to audit');
 const rows=[],issues=[],started=Date.now();let draws=0;
 for(const [fruitId,key]of forms){
  const left=renderer(root),right=renderer(root);
  const entry=left.context.MareSpriteCombatV2Data[key];
  if(!entry){issues.push({fruitId,key,error:'Missing registered current form'});continue;}
  const prepared=await Promise.all([left.context.MareSpriteCombatV2.prepare(key),right.context.MareSpriteCombatV2.prepare(key)]);
  if(prepared.some(value=>!value))issues.push({fruitId,key,error:'A registered clip failed real PNG decoding'});
  for(const [action,directions]of Object.entries(entry.clips))for(const direction of Object.keys(directions)){
   const resolved=left.context.MareSpriteCombatV2.resolve(key,action,direction);
   const row={fruitId,actor:key,requestedAction:action,requestedDirection:direction,
    resolvedAction:resolved?.action,resolvedDirection:resolved?.facing,source:resolved?.clip?.image,
    declaredFrames:resolved?.clip?.frames,anchor:ANCHOR,phases:[],
    validation:'real PNG decode and Canvas in two isolated renderer contexts; no browser or network',
    remoteObservation:'not-executed'};
   for(const progress of PHASES){
    const pixels=[];let png=null;
    for(const render of [left,right]){
     render.native.clearRect(0,0,SIZE,SIZE);
     const shown=render.context.MareZoanArt.draw(render.drawContext,fruitId,...ANCHOR,{action,direction,progress,scale:1});
     draws++;
     const rgba=Buffer.from(render.native.getImageData(0,0,SIZE,SIZE).data);
     pixels.push({shown,evidence:pixelEvidence(rgba,SIZE,SIZE),rgba});
     if(render===left&&action==='attack'&&direction==='south'&&progress===.35)png=render.canvas.toBuffer('image/png');
    }
    const equal=pixels[0].rgba.equals(pixels[1].rgba);
    const frame={progress,frame:resolved?.clip?left.context.MareSpriteCombatV2.frameAt(resolved.clip,{progress}):null,
     equal,...pixels[0].evidence};
    row.phases.push(frame);
    const bounds=frame.bounds;
    if(pixels.some(p=>!p.shown||!p.evidence.opaquePixels)||!equal||
       bounds&&(bounds[0]===0||bounds[1]===0||bounds[2]===SIZE||bounds[3]===SIZE)){
     issues.push({fruitId,action,direction,progress,error:!equal?'Independent rasters differ':
      pixels.some(p=>!p.shown||!p.evidence.opaquePixels)?'Blank or rejected draw':'Touches audit canvas boundary'});
    }
    if(png)fs.writeFileSync(path.join(outDir,key+'-attack-south.png'),png);
   }
   row.distinctSampledFrames=new Set(row.phases.map(frame=>frame.sha256)).size;rows.push(row);
  }
  for(const render of [left,right]){
   if(render.errors.length)issues.push({fruitId,error:'Renderer diagnostics',details:render.errors});
   render.canvas.width=1;
  }
  process.stdout.write(JSON.stringify({actor:key,completed:rows.length,issues:issues.length})+'\n');
  global.gc?.();
 }
 const report={schema:'kaizoku-zoan-raster-v1',generatedAt:new Date().toISOString(),revision,
  provenance:{sourceRoot:root,executedState:status?'uncommitted-working-tree':'clean-commit',dirty:!!status,runtimeHashes:hashes,
   auditorSHA256:sha(fs.readFileSync(__filename)),pixelEvidenceSHA256:sha(fs.readFileSync(path.join(__dirname,'audit-online-animation-raster.cjs')))},
  summary:{forms:forms.length,configurations:rows.length,phaseComparisons:rows.length*PHASES.length,actualCanvasDraws:draws,
   issues:issues.length,durationMs:Date.now()-started},
  limitations:['Two VM renderer contexts are not authenticated clients or browser sessions.',
   'Four phase samples do not exercise every authored frame or prove smooth playback.',
   'The requested/resolved action and direction are recorded; approved aliases and south-only hurt remain unchanged.',
   'Nonblank pixels and stable equality do not independently prove artistic quality, foot anchoring or online lifecycle.'],rows,issues};
 fs.writeFileSync(path.join(outDir,'report.json'),JSON.stringify(report,null,2)+'\n');
 const fields=['fruitId','actor','requestedAction','requestedDirection','resolvedAction','resolvedDirection','source','declaredFrames','distinctSampledFrames','phases','validation','remoteObservation'];
 const quote=value=>'"'+String(typeof value==='object'?JSON.stringify(value):value??'').replaceAll('"','""')+'"';
 fs.writeFileSync(path.join(outDir,'matrix.csv'),[fields.map(quote).join(','),...rows.map(row=>fields.map(field=>quote(row[field])).join(','))].join('\n')+'\n');
 return report;
}

module.exports={audit};
if(require.main===module){
 const args=process.argv.slice(2),arg=name=>{const index=args.indexOf(name);return index<0?null:args[index+1];};
 if(!arg('--out-dir')){console.error('Usage: node --expose-gc tools/audit-online-zoan-raster.cjs --out-dir /absolute/output [--root dist] [--forms phoenix,ryu]');process.exitCode=2;}
 else audit({root:arg('--root')||ROOT,outDir:arg('--out-dir'),only:arg('--forms')?.split(',')||[]})
  .then(report=>{console.log(JSON.stringify(report.summary));if(report.issues.length)process.exitCode=1;})
  .catch(error=>{console.error(error);process.exitCode=1;});
}
