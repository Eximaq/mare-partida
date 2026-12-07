#!/usr/bin/env node
'use strict';
/* Read-only inventory. Metadata and Git presence are deliberately not reported
 * as pixel/composition or multiplayer execution coverage. No runtime imports it. */
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const crypto=require('node:crypto'),vm=require('node:vm'),cp=require('node:child_process');
const ROOT=path.resolve(__dirname,'..'),SHA=/^[a-f0-9]{64}$/;
const DIRECTIONS=new Set(['north','south','east','west','north-east','north-west','south-east','south-west']);
const positive=n=>Number.isFinite(n)&&n>0;
const issue=(code,detail)=>({code,...detail});

function validateAtlas(atlas){
 const issues=[];
 for(const [action,clip]of Object.entries(atlas.clips||{}))for(const [direction,frames]of Object.entries(clip.frames||{})){
  const source=atlas.sources?.[clip.directions?.[direction]?.source??clip.source];
  if(!source){issues.push(issue('missing-atlas-source',{action,direction}));continue;}
  if(!Array.isArray(source.size)||source.size.length!==2||!source.size.every(positive)){
   issues.push(issue('invalid-atlas-size',{action,direction}));continue;
  }
  if(!Array.isArray(frames)||frames.length===0){issues.push(issue('empty-clip',{action,direction}));continue;}
  frames.forEach((frame,index)=>{
   const r=frame.rect;
   if(!Array.isArray(r)||r.length!==4||!r.every(Number.isFinite)||r[0]<0||r[1]<0||r[2]<=0||r[3]<=0||r[0]+r[2]>source.size[0]||r[1]+r[3]>source.size[1])
    issues.push(issue('frame-out-of-bounds',{action,direction,index,rect:r,size:source.size}));
   if(!Array.isArray(frame.anchor)||frame.anchor.length!==2||!frame.anchor.every(Number.isFinite))issues.push(issue('invalid-anchor',{action,direction,index}));
  });
  if(clip.contactFrame!=null&&(!Number.isInteger(clip.contactFrame)||clip.contactFrame<0||clip.contactFrame>=frames.length))issues.push(issue('invalid-contact-frame',{action,direction}));
 }
 return issues;
}

function validateNativeRecord(record){
 const issues=[];
 if(Array.isArray(record.timeline)&&Array.isArray(record.states)&&record.states.every(s=>s.state!=null)){
  const states=new Set(record.states.map(s=>String(s.state)));
  for(const state of new Set(record.timeline.map(String)))if(!states.has(state))issues.push(issue('missing-timeline-state',{id:record.id,state}));
 }
 const pack=record.pack||record.baseRecord?.pack;
 for(const [direction,entry]of Object.entries(pack?.directions||{})){
  if(!Number.isInteger(entry.clip?.frames)||entry.clip.frames<1)issues.push(issue('invalid-frame-count',{id:record.id,direction}));
  if(!positive(entry.clip?.fps))issues.push(issue('invalid-fps',{id:record.id,direction}));
 }
 if(record.fps!=null&&!positive(record.fps))issues.push(issue('invalid-fps',{id:record.id}));
 return issues;
}

function locateDependency(reference,{tracked,exists,archives,directHashes=new Map()}){
 const candidates=reference.startsWith('sha:')?
  [...(archives.get(reference.slice(4))||[]),...(directHashes.get(reference.slice(4))||[]).map(file=>({file}))]:
  [{file:reference.slice(5)}];
 const locations=candidates.map(p=>({...p,tracked:tracked.has(p.file),local:exists(p.file)}));
 return {reference,repositoryPresent:locations.some(x=>x.tracked),locallyPresent:locations.some(x=>x.local),locations,integrity:'not-executed'};
}

function csv(rows,columns){
 const cell=v=>{const s=v==null?'':typeof v==='object'?JSON.stringify(v):String(v);return /[",\r\n]/.test(s)?'"'+s.replaceAll('"','""')+'"':s;};
 return [columns.join(','),...rows.map(r=>columns.map(c=>cell(r[c])).join(','))].join('\n')+'\n';
}

function readJSON(root,file){
 const full=path.join(root,file);
 return JSON.parse(fs.existsSync(full)?fs.readFileSync(full,'utf8'):zlib.gunzipSync(fs.readFileSync(full+'.gz')).toString('utf8'));
}
function workingTreeProvenance(root,files){
 const status=cp.execFileSync('git',['-C',root,'status','--porcelain'],{encoding:'utf8'}).trim();
 return {sourceRoot:root,dirty:!!status,executedState:status?'uncommitted-working-tree':'clean-HEAD',
  gitStatus:status?status.split('\n'):[],fingerprints:Object.fromEntries([...new Set(files)].sort().filter(file=>fs.existsSync(path.join(root,file)))
   .map(file=>[file,crypto.createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex')]))};
}
function layerReferences(record,manifest){
 const refs=new Set(),base=path.posix.dirname(manifest);
 const hash=v=>{if(typeof v==='string'&&SHA.test(v))refs.add('sha:'+v);};
 const layer=entry=>{
  if(!entry||typeof entry!=='object')return;
  hash(entry.source);hash(entry.sha256);
  for(const h of entry.frames||[])hash(h);
  if(entry.url&&!entry.sha256&&/\.(?:png|webp)$/.test(entry.url))refs.add('path:'+path.posix.join(base,entry.url));
  if(entry.mask)layer(entry.mask);
 };
 const walk=value=>{
  if(!value||typeof value!=='object')return;
  for(const [key,v]of Object.entries(value)){
   if(key==='sourceRefs'&&Array.isArray(v))v.forEach(hash);
   else if(key==='layers'&&Array.isArray(v))v.forEach(layer);
   else if(key==='parts'&&Array.isArray(v))v.forEach(x=>typeof x==='string'?hash(x):layer(x));
   if(v&&typeof v==='object')walk(v);
  }
 };
 walk(record);return [...refs].sort();
}

function auditPresentations(root=ROOT){
 root=path.resolve(root);
 const local=file=>require(path.join(root,file+'.js'));
 const fruits=local('akuma-system'),items=local('item-catalog').create({forge:local('forge-system'),prison:local('prison-system'),
  haki:local('haki-system'),akuma:fruits,hakiProgression:local('haki-progression')}).items;
 const visuals=local('visual-completo-renderer'),classes=['sword','brawler','gunner','rogue','cyborg','strategist','healer'];
 const rows=[],skins=[],transformations=[],progress=[0,.1,.49,.5,.75,.99,1],directions=['north','south','east','west'];
 for(const name of ['zoro','luffy','coby']){
  const id='visual_completo_'+name,item=items.findIndex(x=>x.id===id),base='assets/skins/visual-completo/'+name+'/',atlas=readJSON(root,base+'atlas.json');
  const eligibleClasses=classes.filter(classId=>visuals.skinId({classId,equipment:{visual_completo:{def:item}}})===id);
  skins.push({id,item,eligibleClasses,catalogApproved:atlas.approved??null,catalogProductionEnabled:atlas.productionEnabled??null,
   activation:'equipped-class-gate-executed',pixelRendering:'not-executed'});
  for(const classId of eligibleClasses){
   const weapons=[null,...items.flatMap((x,i)=>x.slot==='weapon'&&x.type===classId?[i]:[])];
   for(const gender of ['masculino','feminino'])for(const weapon of weapons)for(const direction of directions){
    const equipment={visual_completo:{def:item},...(weapon==null?{}:{weapon:{def:weapon}})},player={classId,appearance96:{gender},equipment};
    for(const [action,extra]of [['idle',{}],['walk',{}],['attack',{}],['attack-unarmed',{weaponless:true,freeHandPower:true}],
     ['skill',{skillIndex:0}],['skill',{skillIndex:1}],['hurt',{}]]){
     const poses=progress.map(p=>visuals.pose(atlas,player,{action,direction,time:p,progress:p,...extra})),selected=poses.every(Boolean),pose=poses[0];
     const clip=pose&&atlas.clips[pose.action],source=pose&&(pose.source||clip?.directions?.[pose.direction]?.source||clip?.source);
     rows.push({kind:'complete-visual',id,classId,gender,equipment:Object.fromEntries(Object.entries(equipment).map(([k,v])=>[k,v.def])),
      requestedAction:action,skillIndex:extra.skillIndex??null,weaponless:!!extra.weaponless,direction,selected,
      resolvedAction:pose?.action??null,resolvedDirection:pose?.direction??null,
      frameCount:clip?.frames?.[pose?.direction]?.length??0,frameIndices:poses.filter(Boolean).map(p=>p.index),
      image:source?base+atlas.sources[source].file:null,anchor:pose?.frame?.anchor??null,
      transformedSuppressesPose:visuals.pose(atlas,{...player,zoanTransformed:true},{action,direction,...extra})===null,
      validation:'runtime-pose-resolver-executed; pixels-not-rendered',individualRender:'not-executed',remoteObservation:'not-executed'});
    }
   }
  }
 }
 const context=vm.createContext({console:{warn(){},log(){},error(){}}});
 for(const file of ['sprite-combat-v2-data.js','sprite-combat-v2.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file,timeout:5000});
 const runtime=context.MareSpriteCombatV2,registry=context.MareSpriteCombatV2Data;
 for(const [id,runtimeActor]of Object.entries(runtime.fruits)){
  const fruit=fruits.byId(id),entry=registry[runtimeActor];
  transformations.push({id,runtimeActor,catalogFamily:fruit?.family??null,rank:fruit?.rank??null,
   activation:fruit?.family==='zoan'&&entry?'catalog-zoan-with-current-presentation':'unresolved',pixelRendering:'not-executed'});
  for(const action of new Set(['idle','walk','attack','hurt',...Object.keys(entry?.clips||{})]))for(const direction of directions){
   const selected=runtime.resolve(runtimeActor,action,direction),clip=selected?.clip;
   rows.push({kind:'zoan',id,runtimeActor,requestedAction:action,direction,selected:!!clip,
    resolvedAction:selected?.action??null,resolvedDirection:selected?.facing??null,frameCount:clip?.frames??0,
    frameIndices:clip?progress.map(p=>runtime.frameAt(clip,{time:p,progress:p})):[],
    image:clip?.image??null,anchor:clip?.anchor??null,
    validation:'runtime-pose-resolver-executed; pixels-not-rendered',individualRender:'not-executed',remoteObservation:'not-executed'});
  }
 }
 return {scope:'Pure production skin/Zoan pose resolvers; all compatible catalog weapons plus unequipped, both saved bodies for skins, cardinal directions and phase samples. No image decoding or live combat.',
  summary:{queries:rows.length,selected:rows.filter(r=>r.selected).length,unselected:rows.filter(r=>!r.selected).length,
   skins:skins.length,transformations:transformations.length,individualRenderCases:0,remoteObservationCases:0},skins,transformations,rows};
}

function loadedCombatRegistry(root,files){
 const issues=[],context=vm.createContext({console:{warn(){},log(){},error(){}},MareSpriteCombatV2Data:{}});
 for(const file of files){
  try{vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file,timeout:5000});}
  catch(error){issues.push(issue('unread-combat-registry',{file,message:error.message}));}
 }
 const registry=()=>({...context.MareSpriteCombatV2Data,...context.MareCp9SpriteData});
 const clips=()=>Object.entries(registry()).flatMap(([actor,entry])=>Object.entries(entry.clips||{})
  .flatMap(([action,directions])=>Object.keys(directions).map(direction=>({actor,action,direction}))));
 const key=clip=>JSON.stringify([clip.actor,clip.action,clip.direction]);
 const declared=new Set(clips().map(key)),file='sprite-combat-v2.js';
 // Production installation backports Phoenix hurt after the data files load.
 // Execute that same registration so the active source enters the inventory.
 try{vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file,timeout:5000});}
 catch(error){issues.push(issue('unread-combat-runtime',{file,message:error.message}));}
 return {registry:registry(),issues,runtimeRegistrations:clips().filter(clip=>!declared.has(key(clip)))
  .map(clip=>({...clip,metadata:file+'#install'}))};
}

function audit(root=ROOT,options={}){
 root=path.resolve(root);
 const builtRoot=options.builtRoot?path.resolve(options.builtRoot):null;
 const sourceRoot=file=>builtRoot&&fs.existsSync(path.join(builtRoot,file))?builtRoot:root;
 const git=(...args)=>cp.execFileSync('git',['-C',root,...args],{encoding:'utf8',maxBuffer:20*1024*1024}).trim();
 const tracked=new Set(git('ls-files','-z').split('\0').filter(Boolean));
 const exists=p=>fs.existsSync(path.join(root,p))||!!(builtRoot&&fs.existsSync(path.join(builtRoot,p)));
 const resources=[],issues=[],metadata=[],archiveSpecs=new Map(),archives=new Map(),directHashes=new Map(),dependencyIds=new Set();
 const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
 for(const file of tracked){const stem=path.posix.basename(file,'.png');if(file.endsWith('.png')&&SHA.test(stem)){
  if(!directHashes.has(stem))directHashes.set(stem,[]);directHashes.get(stem).push(file);
 }}
 if(builtRoot)for(const dir of ['tools/rework-combat-wardrobe','tools/rework-female-dagger-wardrobe','tools/rework-sword0-checkpoint']){
  const base=path.join(builtRoot,dir);if(!fs.existsSync(base))continue;
  for(const file of fs.readdirSync(base,{recursive:true}).filter(f=>f.endsWith('.png'))){
   const stem=path.basename(file,'.png'),relative=path.posix.join(dir,file);if(!SHA.test(stem))continue;
   if(!directHashes.has(stem))directHashes.set(stem,[]);if(!directHashes.get(stem).includes(relative))directHashes.get(stem).push(relative);
  }
 }
 const scripts=[...fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/<script\b[^>]*\bsrc=["']([^"'?]+)(?:\?[^"']*)?["']/g)].map(m=>m[1]).filter(exists);
 const staticRefs=new Set();
 for(const file of scripts){const text=fs.readFileSync(path.join(root,file),'utf8');for(const m of text.matchAll(/["']((?:assets|tools)\/[^"'\n${}]+\.(?:json|png|webp))["']/g))staticRefs.add(m[1]);}
 function load(file,required=true){
  try{const dir=sourceRoot(file),data=readJSON(dir,file),bytes=fs.existsSync(path.join(dir,file))?fs.readFileSync(path.join(dir,file)):zlib.gunzipSync(fs.readFileSync(path.join(dir,file+'.gz')));
   metadata.push({file,sha256:sha(bytes),bytes:bytes.length,runtimeReferenced:staticRefs.has(file),fromBuild:dir===builtRoot});return data;
  }catch(error){issues.push(issue(required?'missing-required-metadata':'unavailable-optional-metadata',{file,message:error.message}));return null;}
 }
 function pool(index,directory){
  for(const spec of index.archives||[])archiveSpecs.set(path.posix.join(directory,spec.file),spec);
  for(const [hash,source]of Object.entries(index.sources||{})){
   const loc={file:path.posix.join(directory,source.archive),member:source.path,bytes:source.bytes};
   if(!archives.has(hash))archives.set(hash,[]);archives.get(hash).push(loc);
  }
 }
 const nativeFiles=['tools/rework-base-hd/index.json','tools/rework-weapon-layers-hd/index.json','tools/rework-modular-outfits-hd/index.json',
  'tools/rework-accessories/head-layer-index.json','tools/rework-accessories/female-original-face-ownership.json','tools/rework-weapon-layers-hd/carry-binding-plan.json',
  'tools/rework-female-shared-base/index.json','tools/rework-female-shared-base/hair-parts-index.json','tools/rework-female-dagger-p22/index.json',
  'tools/rework-female-profile-rig/index.json','tools/rework-female-north-rig/index.json'];
 const nativeData=new Map(nativeFiles.map(p=>[p,load(p)]).filter(([,d])=>d));
 for(const directory of ['rework-base-hd','rework-weapon-layers-hd','rework-modular-outfits-hd','rework-female-shared-base']){
  const file='tools/'+directory+'/archives/archive-index.json',index=load(file);if(index)pool(index,path.posix.dirname(file));
 }
 for(const [file,data]of nativeData)if(data.archiveIndex)pool(data.archiveIndex,path.posix.dirname(file)+'/archives');
 // Several approved ownership masks/palettes live in the production providers,
 // not in the top-level record lists. Include known source hashes from those
 // tables, while avoiding unrelated provenance/signature hashes.
 for(const file of scripts.filter(p=>/^(?:player-rework-|native-head-)/.test(p))){
  const text=fs.readFileSync(path.join(root,file),'utf8'),refs=[...new Set([...text.matchAll(/["']([a-f0-9]{64})["']/g)]
   .map(m=>m[1]).filter(hash=>archives.has(hash)||directHashes.has(hash)).map(hash=>'sha:'+hash))].sort();
  if(!refs.length)continue;refs.forEach(ref=>dependencyIds.add(ref));
  resources.push({id:file,kind:'runtime-layer-reference-bank',metadata:file,frameCount:null,reachability:'loaded-provider-source-references',
   integrity:'static-checked',individualRender:'not-executed',composition:'not-executed',remoteObservation:'not-executed',dependencies:refs});
 }
 const weaponClass={sword:'attack-sword',brawler:'attack-unarmed',gunner:'attack-firearm',rogue:'attack-daggers',cyborg:'attack-tech',strategist:'attack-focus',healer:'attack-focus'};
 const requireLocal=file=>require(path.join(root,file+'.js'));
 const itemDefs=requireLocal('item-catalog').create({forge:requireLocal('forge-system'),prison:requireLocal('prison-system'),haki:requireLocal('haki-system'),akuma:requireLocal('akuma-system'),hakiProgression:requireLocal('haki-progression')}).items;
 const presentations=auditPresentations(root),currentForms=new Map(presentations.transformations.map(t=>[t.runtimeActor,t]));
 const canonicalSlot=s=>({torso:'coat',pants:'legs'}[s]||s);
 function nativeRow(file,collection,record,index){
  const pack=record.pack||record.baseRecord?.pack,direction=record.direction||record.targetDirection||null,d=pack?.directions?.[direction];
  const equipment=Object.fromEntries(Object.entries(record.equipment||{}).map(([s,v])=>[canonicalSlot(s),v?.def??v]));
  if(Number.isInteger(record.item)&&itemDefs[record.item])equipment[itemDefs[record.item].slot]=record.item;
  const kind=file.includes('head-layer')||collection==='historicalGear'?'head':file.includes('carry-binding')?'carry':file.includes('outfits')?'outfit':file.includes('weapon-layers')?'weapon':'base';
  const refs=layerReferences(record,file);refs.forEach(p=>dependencyIds.add(p));
  const frameCount=d?.clip?.frames??record.timeline?.length??record.states?.length??(kind==='head'?1:null);
  const row={id:record.id||`${collection}/${index}`,kind,metadata:file,collection,body:record.body||record.targetBody||null,
   action:record.action||record.targetAction||(kind==='head'?'attachment':kind==='weapon'?weaponClass[itemDefs[record.item]?.type]:null),direction,
   equipment,frameCount,authoredStateCount:record.states?.length??null,fps:d?.clip?.fps??record.fps??null,
   frame:pack?.frame??record.logicalFrame??record.frame??null,density:pack?.density??record.density??null,
   anchor:pack?.pivot??record.pivot??null,layerOrder:(d?.layers||record.layers||record.states?.[0]?.layers||[]).map(l=>({id:l.id||l.role,slot:l.slot,depth:l.depth})),
   status:record.status??record.sourceStatus??null,approved:record.approved??pack?.approved??null,productionEnabled:record.productionEnabled??pack?.productionReady??null,
   reachability:'runtime-index-candidate',integrity:'static-checked',individualRender:'not-executed',composition:'not-executed',remoteObservation:'not-executed',dependencies:refs};
  resources.push(row);for(const problem of validateNativeRecord(record))issues.push({...problem,file,record:row.id});
 }
 for(const [file,data]of nativeData)for(const collection of ['records','orderedAttackProfiles','femaleRegistrations','historicalGear'])
  (data[collection]||[]).forEach((r,i)=>nativeRow(file,collection,r,i));
 // Optional providers are intentionally caught by the real renderer. Their
 // absence is reported as a coverage gap, not changed into enabled content.
 const nativeText=fs.readFileSync(path.join(root,'player-rework-native-hd.js'),'utf8');
 for(const file of new Set([...nativeText.matchAll(/fetchJSON\('([^']+)'\)/g)].map(m=>m[1])))if(!nativeData.has(file)&&!metadata.some(m=>m.file===file)){
  const data=load(file,false);if(data?.records)data.records.forEach((r,i)=>nativeRow(file,'records',r,i));
 }
 const buildGenerated=new Set(['tools/rework-sword0-checkpoint/sword-catalog.json','tools/rework-combat-wardrobe/index.json','tools/rework-female-dagger-wardrobe/index.json']);
 for(const problem of issues)if(problem.code==='unavailable-optional-metadata'&&buildGenerated.has(problem.file)){
  problem.code='build-generated-metadata-not-audited';problem.message='Generated by tools/build_pages.py; run with --built-root after a complete build. This is a coverage gap, not a missing production-file diagnosis.';
 }
 function spriteRow(file,id,action,direction,clip,activation={}){
  const image=clip.image||clip.src;if(!image||!Number.isInteger(clip.frames))return;
  const ref='path:'+image;dependencyIds.add(ref);
  resources.push({id,kind:activation.kind||'sprite',metadata:file,body:activation.body||null,action,direction,
   frameCount:clip.frames,fps:clip.fps??null,frame:clip.frame||clip.size||null,anchor:clip.anchor||clip.feet||null,
   contactFrame:clip.impact_frame??null,playbackFrames:clip.playback_frames??null,sourceRow:clip.row??0,
   status:activation.status||null,approved:activation.approved??null,productionEnabled:activation.productionEnabled??null,
   reachability:activation.reachability||'metadata-declared',runtimeActor:activation.runtimeActor??null,fruitId:activation.fruitId??null,
   integrity:'static-checked',individualRender:'not-executed',composition:'not-executed',remoteObservation:'not-executed',dependencies:[ref]});
  if(clip.frames<1)issues.push(issue('invalid-frame-count',{file,id,action,direction}));
  if(clip.impact_frame!=null&&(!Number.isInteger(clip.impact_frame)||clip.impact_frame<0||clip.impact_frame>=clip.frames))issues.push(issue('invalid-contact-frame',{file,id,action,direction}));
  if(clip.feet&&clip.feet.length!==clip.frames)issues.push(issue('anchor-count-mismatch',{file,id,action,direction}));
 }
 for(const name of ['zoro','luffy','coby']){
  const file=`assets/skins/visual-completo/${name}/atlas.json`,data=load(file);if(!data)continue;
  issues.push(...validateAtlas(data).map(problem=>({...problem,file})));
  for(const [action,clip]of Object.entries(data.clips||{}))for(const [direction,frames]of Object.entries(clip.frames||{})){
   const source=data.sources[clip.directions?.[direction]?.source??clip.source],ref=source?'path:'+path.posix.join(path.posix.dirname(file),source.file):null;if(ref)dependencyIds.add(ref);
   resources.push({id:name+'/'+action,kind:'complete-visual',metadata:file,body:name,action,direction,classId:clip.classId??(name==='zoro'?'sword':null),
    equipment:{visual_completo:itemDefs.findIndex(item=>item.id==='visual_completo_'+name)},
    loadout:clip.loadout??null,frameCount:frames.length,fps:clip.fps??null,frame:frames[0]?.rect?.slice(2),anchor:frames.map(f=>f.anchor),
    contactFrame:clip.contactFrame??null,approved:data.approved??null,productionEnabled:data.productionEnabled??null,
    reachability:'equipped-runtime-override',status:'catalog-flags-recorded-without-assuming-runtime-gate',integrity:'static-checked',individualRender:'not-executed',composition:'not-executed',remoteObservation:'not-executed',dependencies:ref?[ref]:[]});
  }
 }
 // All declarations and installed clips in the combat registry, with a status
 // for content whose spawn/event activation is outside the art catalog.
 const combatFiles=scripts.filter(p=>/(?:sprite-combat-v2-data|dungeon-boss-art-data|prepared-dungeon-boss-art-data|daily-sword-boss-art-data|akainu-art-data|cp9-sprites|thriller-sprites|sabaody-sprites|enies-dungeon-art|sabaody-dungeon-art)\.js$/.test(p));
 const loadedCombat=loadedCombatRegistry(root,combatFiles),combatRegistry=loadedCombat.registry;
 issues.push(...loadedCombat.issues);
 const installedMetadata=new Map(loadedCombat.runtimeRegistrations.map(clip=>[JSON.stringify([clip.actor,clip.action,clip.direction]),clip.metadata]));
 for(const [id,actor]of Object.entries(combatRegistry))for(const [action,directions]of Object.entries(actor.clips||{}))
  for(const [direction,clip]of Object.entries(directions))spriteRow(installedMetadata.get(JSON.stringify([id,action,direction]))||'combat-registry',id,action,direction,clip,{kind:currentForms.has(id)?'current-zoan':actor.monster?'monster':'actor',status:actor.availability||null,
   fruitId:currentForms.get(id)?.id,runtimeActor:currentForms.has(id)?id:null,
   reachability:currentForms.has(id)?'catalog-zoan; current-pose-resolver-executed':'loaded-registry; spawn-activation-not-inferred'});
 for(const file of [...tracked].filter(p=>/^assets\/(?:akuma|combat-vfx|weekly-boss|vfx)\/.*\.json$/.test(p)).sort()){
  const data=load(file);if(!data)continue;
  const clips=data.clips||data;
  if(clips&&typeof clips==='object'&&!Array.isArray(clips))for(const [action,directions]of Object.entries(clips)){
   if(!directions||typeof directions!=='object'||Array.isArray(directions))continue;
   for(const [direction,clip]of Object.entries(directions))if(DIRECTIONS.has(direction)&&clip&&typeof clip==='object')spriteRow(file,file,action,direction,clip,{kind:file.startsWith('assets/akuma')?'legacy-zoan-or-fruit-metadata':'boss-or-effect',productionEnabled:data.productionEnabled,status:data.enabledByDefault===false?'disabled-by-default-catalog; explicit-spawn-gate-required':null,
    reachability:file.startsWith('assets/akuma')?'legacy-actor-metadata; logical-timing-or-vfx-may-still-be-used':'metadata-declared'});
  }
  if(data.meta?.size&&data.frames){
   const frames=Array.isArray(data.frames)?data.frames:Object.values(data.frames),image=file.replace(/\.json$/,'.png'),ref='path:'+image;dependencyIds.add(ref);
   const mini={sources:{source:{file:image,size:[data.meta.size.w,data.meta.size.h]}},clips:{effect:{source:'source',frames:{shared:frames.map(f=>({rect:[f.frame?.x,f.frame?.y,f.frame?.w,f.frame?.h],anchor:f.pivot?[f.pivot.x*f.frame.w,f.pivot.y*f.frame.h]:[0,0]}))}}}};
   issues.push(...validateAtlas(mini).map(p=>({...p,file})));
   for(const tag of data.meta.frameTags||[])if(!Number.isInteger(tag.from)||!Number.isInteger(tag.to)||tag.from<0||tag.to<tag.from||tag.to>=frames.length)issues.push(issue('invalid-frame-tag',{file,tag:tag.name,from:tag.from,to:tag.to}));
   resources.push({id:file,kind:'effect-atlas',metadata:file,action:'effect',direction:'shared',frameCount:frames.length,frame:[frames[0]?.frame?.w,frames[0]?.frame?.h],
    durationsMs:frames.map(f=>f.duration),anchor:frames[0]?.pivot??null,reachability:staticRefs.has(file)||staticRefs.has(image)?'runtime-literal-reference':'catalog-only; dynamic-use-not-inferred',
    integrity:'static-checked',individualRender:'not-executed',composition:'not-executed',remoteObservation:'not-executed',dependencies:[ref]});
  }
 }
 const dependencies=[...dependencyIds].sort().map(id=>locateDependency(id,{tracked,exists,archives,directHashes}));
 const archiveInventory=[...archiveSpecs].sort(([a],[b])=>a.localeCompare(b)).map(([file,spec])=>{
  const row={file,bytes:spec.bytes,sha256:spec.sha256,tracked:tracked.has(file),local:exists(file),integrity:'not-executed'};
  if(row.local){const bytes=fs.readFileSync(path.join(sourceRoot(file),file));row.integrity=bytes.length===spec.bytes&&sha(bytes)===spec.sha256?'sha256-and-size-checked':'failed';if(row.integrity==='failed')issues.push(issue('archive-integrity-mismatch',{file}));}
  return row;
 });
 const visualSlots=new Set(['weapon','head','coat','legs','boots','gloves','visual_completo']);
 const items=itemDefs.map((item,id)=>({id,name:item.name,slot:item.slot,classId:item.type??null,visibleSlot:visualSlots.has(item.slot),
  indexedRecords:resources.filter(r=>r.equipment?.[item.slot]===id).length}));
 const counts=key=>Object.fromEntries([...new Set(resources.map(r=>r[key]).filter(Boolean))].sort().map(v=>[v,resources.filter(r=>r[key]===v).length]));
 return {schema:'kaizoku-online-animation-inventory-v1',revision:git('rev-parse','HEAD'),generatedAt:new Date().toISOString(),builtRoot,
  provenance:workingTreeProvenance(root,['index.html',...scripts,'tools/audit-online-animation-inventory.cjs']),
  scope:'Inventory of native indexes, visual overrides, loaded and runtime-installed actor clips, and fruit/effect metadata. A record is a declared pose/clip, not a tested outfit combination. Runtime-generated ownership and other dynamic-only references remain explicit limitations.',
  summary:{catalogItems:items.length,visualItems:items.filter(x=>x.visibleSlot).length,records:resources.length,declaredFrames:resources.reduce((n,r)=>n+(r.frameCount||0),0),
   byKind:counts('kind'),byBody:counts('body'),byAction:counts('action'),dependencies:dependencies.length,repositoryPresent:dependencies.filter(x=>x.repositoryPresent).length,
   locallyPresent:dependencies.filter(x=>x.locallyPresent).length,archives:archiveInventory.length,archivesVerified:archiveInventory.filter(x=>x.integrity==='sha256-and-size-checked').length,
   issues:issues.length,individualRenderCases:0,compositionCases:0,remoteObservationCases:0},
  limitations:['Flags approved/productionEnabled are preserved verbatim; native candidate metadata and equipped skin gates differ.','Metadata existence is not artistic approval or a full gameplay test.','Runtime-selected/generated wardrobe combinations require the separate renderer audit.','A tracked binary absent from a sparse checkout is not labeled missing from the game.','Archive verification checks local ZIP SHA256 and length; individual PNG decode and internal CRC are not executed by this tool.','No player visibility, combat balance, participant limits, resources or runtime files are modified.'],
  items,resources,dependencies,archives:archiveInventory,metadata,issues,presentations,runtimeRegistrations:loadedCombat.runtimeRegistrations};
}
function markdown(report){
 const s=report.summary;
 return '# Inventário de animações online\n\nHEAD de referência: `'+report.revision+'`\n\nEstado efetivamente inspecionado: **'+report.provenance.executedState+'**. Os hashes dos scripts e os arquivos modificados constam no JSON; os resultados não devem ser atribuídos ao HEAD limpo quando há mudanças locais.\n\n'+report.scope+'\n\n'+
  `**Verificada estaticamente:** ${s.records} registros, ${s.declaredFrames} frames declarados, ${s.dependencies} dependências identificadas. ${s.repositoryPresent} dependências têm um arquivo rastreado no repositório; ${s.locallyPresent} têm uma fonte local disponível.\n\n`+
  `**Integridade binária executada:** ${s.archivesVerified}/${s.archives} ZIPs tiveram SHA256 e tamanho verificados.\n\n`+
  `**Seletores de skins e transformações executados:** ${report.presentations.summary.selected}/${report.presentations.summary.queries} poses de ${report.presentations.skins.length} skins e ${report.presentations.transformations.length} Zoans. Esta contagem não inclui decodificação nem desenho.\n\n`+
  '**Não executada por este auditor:** composição visual, combinações de roupas, desenho individual, observação remota e fluidez. Os números abaixo não são taxas de aprovação visual.\n\n'+
  '| Tipo | Registros |\n|---|---:|\n'+Object.entries(s.byKind).map(([k,v])=>`| ${k} | ${v} |`).join('\n')+'\n\n'+
  '## Limitações\n\n'+report.limitations.map(x=>'- '+x).join('\n')+'\n\n'+
  '## Ocorrências para investigação\n\n'+(report.issues.length?report.issues.map(x=>'- `'+x.code+'`: `'+(x.file||x.id||'')+'`'+(x.record?' / `'+x.record+'`':'')).join('\n'):'Nenhuma inconsistência nos contratos inspecionados.')+'\n';
}
module.exports={audit,auditPresentations,loadedCombatRegistry,workingTreeProvenance,validateAtlas,validateNativeRecord,locateDependency,csv,markdown};
if(require.main===module){
 const args=process.argv.slice(2),rootArg=args.indexOf('--root'),outArg=args.indexOf('--out'),builtArg=args.indexOf('--built-root');
 if(outArg<0||!args[outArg+1]){console.error('Usage: node tools/audit-online-animation-inventory.cjs --out /absolute/output-prefix [--root repository] [--built-root complete-distribution]');process.exitCode=2;}
 else{const report=audit(rootArg>=0?args[rootArg+1]:ROOT,{builtRoot:builtArg>=0?args[builtArg+1]:null}),out=path.resolve(args[outArg+1]);fs.mkdirSync(path.dirname(out),{recursive:true});
  fs.writeFileSync(out+'.json',JSON.stringify(report,null,2)+'\n');
  fs.writeFileSync(out+'.csv',csv(report.resources,['kind','id','metadata','body','action','direction','classId','equipment','frameCount','authoredStateCount','fps','frame','anchor','status','approved','productionEnabled','reachability','integrity','individualRender','composition','remoteObservation','dependencies']));
  fs.writeFileSync(out+'.presentations.csv',csv(report.presentations.rows,['kind','id','classId','gender','equipment','runtimeActor','requestedAction','skillIndex','weaponless','direction','selected','resolvedAction','resolvedDirection','frameCount','frameIndices','image','anchor','validation','individualRender','remoteObservation']));
  fs.writeFileSync(out+'.md',markdown(report));console.log(JSON.stringify({revision:report.revision,executedState:report.provenance.executedState,
   dirty:report.provenance.dirty,fingerprintReport:out+'.json',...report.summary,presentationQueries:report.presentations.summary,output:out}));
 }
}
