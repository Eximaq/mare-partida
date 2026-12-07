#!/usr/bin/env node
'use strict';
/* Executes the production world selector without decoding or rendering pixels.
 * Single-slot coverage is exhaustive across catalog IDs and class receivers;
 * clothing pairs use a finite-field covering array, not all products. */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),cp=require('node:child_process');
const ROOT=path.resolve(__dirname,'..'),slots=['head','coat','legs','boots','gloves'];
const canonical=k=>({torso:'coat',pants:'legs'}[k]||k);
const {trusted}=require('./audit-hd-slot-independence.cjs');
function visibleEquipmentFor(player,{weaponless=false}={}){
 const hiddenHead=require('../headgear-visibility.js').hidden(player);
 return Object.fromEntries(Object.entries(player.equipment||{})
  .filter(([slot])=>(!weaponless||slot!=='weapon')&&(!hiddenHead||slot!=='head'))
  .map(([slot,item])=>[slot,item?.def??item]));
}
function classifyRoute(record,equipment){
 if(!record)return {status:'no-hd',allRequestedSlotsDeclared:false,declaredSlots:[]};
 const partial=!!(record.omitted?.length||record.unsupported?.length||record.appearanceAdapted||record.visualDegraded);
 const declared={...Object.fromEntries(Object.entries({...record.equipment,...record.equipmentContract}).map(([k,v])=>[canonical(k),v?.def??v]))};
 if(record.item!=null)declared.weapon=record.item;
 const declaredSlots=Object.entries(equipment).filter(([slot,id])=>trusted(record,slot,id)||declared[slot]===id).map(([slot])=>slot);
 return {status:partial?'partial-or-adapted':'route-selected',allRequestedSlotsDeclared:!partial&&declaredSlots.length===Object.keys(equipment).length,declaredSlots};
}
function coveringLoadouts(groups){
 const names=Object.keys(groups);
 const prime=n=>{if(n<2)return false;for(let d=2;d*d<=n;d++)if(n%d===0)return false;return true;};
 let order=Math.max(names.length,...Object.values(groups).map(rows=>rows.length+1));
 while(!prime(order))order++;
 const samples=[];
 // Any two distinct columns are independent modulo a prime. Consequently,
 // every two-slot assignment (including empty) occurs in these order² rows.
 for(let a=0;a<order;a++)for(let b=0;b<order;b++){
  const row={};names.forEach((slot,c)=>{const index=(a+c*b)%order;if(index<groups[slot].length)row[slot]=groups[slot][index];});samples.push(row);
 }
 return samples;
}
function kits(items){
 const weapons=items.flatMap((item,id)=>item.slot==='weapon'?[{id,classId:item.type}]:[]),classes=[...new Set(weapons.map(w=>w.classId))];
 const groups=Object.fromEntries(slots.map(slot=>[slot,items.flatMap((item,id)=>item.slot===slot?[id]:[])]));
 const output=[],add=(group,classId,equipment)=>output.push({group,classId,equipment});
 for(const weapon of weapons)add('weapon',weapon.classId,{weapon:weapon.id});
 for(const classId of classes)add('unarmed-class',classId,{});
 for(const classId of classes){
  const weapon=weapons.find(w=>w.classId===classId).id;
  for(const slot of slots)for(const id of groups[slot])add('single-piece',classId,{weapon,[slot]:id});
  for(const clothing of coveringLoadouts(groups))add('pairwise-clothing',classId,{weapon,...clothing});
 }
 for(const weapon of weapons.filter(w=>w.classId==='gunner').map(w=>w.id))for(const legs of [21,22]){
  add('rifle-risk','gunner',{weapon,coat:151,legs,boots:9});
  add('rifle-risk','gunner',{weapon,coat:151,legs,boots:9,gloves:152,head:129});
 }
 return output;
}
async function auditRoutes({root=ROOT,builtRoot=null,groups=null}={}){
 root=path.resolve(root);builtRoot=builtRoot&&path.resolve(builtRoot);
 const requireLocal=file=>require(path.join(root,file+'.js'));
 const {items}=requireLocal('item-catalog').create({forge:requireLocal('forge-system'),prison:requireLocal('prison-system'),haki:requireLocal('haki-system'),akuma:requireLocal('akuma-system'),hakiProgression:requireLocal('haki-progression')});
 const {make}=require(path.join(root,'tests/rework-integration-support.cjs'));
 for(const file of ['player-rework-female-head-palette-data','player-rework-female-head-materials','player-rework-female-hair-parts-hd',
  'player-rework-female-shared-appearance-hd','player-rework-female-base-garment-hd','player-rework-female-body-skin-hd',
  'player-rework-female-atomic-north-hd','player-rework-female-atomic-weapon-hd','player-rework-female-signed-garment-hd',
  'player-rework-female-shared-base-hd','player-rework-sword0-checkpoint'])requireLocal(file);
 const json=file=>{const base=builtRoot&&fs.existsSync(path.join(builtRoot,file))?builtRoot:root,full=path.join(base,file);return JSON.parse(fs.existsSync(full)?fs.readFileSync(full):require('node:zlib').gunzipSync(fs.readFileSync(full+'.gz')));};
 let attemptedImageLoads=0;
 const api=make({fetchJSON:async p=>json(p),loadImage:async()=>{attemptedImageLoads++;throw Error('route-audit-does-not-decode-images');}});
 await api.ready;if(api.snapshot().state!=='ready')throw Error(api.snapshot().error);
 const A=requireLocal('character-appearance'),world=requireLocal('paper-doll-96-lobby'),weapons=json('tools/paper-doll-96-v3/weapons.json');
 const output=[],started=performance.now(),baseKits=kits(items).filter(k=>!groups||groups.includes(k.group));
 const add=(object,key)=>{object[key]=(object[key]||0)+1;};
 const counts={},byGroup={},byBody={},seen=new Set();
 for(const kit of baseKits)for(const gender of ['masculino','feminino']){
  const equipment=Object.fromEntries(Object.entries(kit.equipment).map(([slot,def])=>[slot,{def}]));
  const player=A.commit({classId:kit.classId,equipment},{gender,skinColor:'light',hairColor:'black',eyeColor:'blue',hairStyle:'original',eyeStyle:'original'},()=>true);
  const before=JSON.stringify(player);
  for(const direction of ['north','south','east','west'])for(const [action,weaponless]of [['idle',false],['idle',true],['walk',false],['attack',false],['attack-unarmed',true]]){
   const options={action,direction,weaponless,freeHandPower:weaponless&&action!=='idle',consumer:'world'},record=world.selectWorldHDOnly(api,weapons,player,options);
   const visibleEquipment=visibleEquipmentFor(player,options);
   const verdict=classifyRoute(record,visibleEquipment);
   if(JSON.stringify(player)!==before)throw Error('Selector mutated character appearance/equipment');
   const hiddenSlots=Object.keys(kit.equipment).filter(slot=>!Object.hasOwn(visibleEquipment,slot));
   const row={group:kit.group,classId:kit.classId,gender,equipment:kit.equipment,visibleEquipment,hiddenSlots,action,direction,weaponless,...verdict,
    source:record?.id??null,provider:record?.hdKind??null,resolvedAction:record?.resolvedAction??record?.action??null,resolvedDirection:record?.direction??null,
    omitted:record?.omitted||[],unsupported:record?.unsupported||[],slotResolution:record?.slotResolution||null,
    validation:'selector-executed; pixels-not-rendered',individualRender:'not-executed',remoteObservation:'not-executed'};
   output.push(row);add(counts,row.status);add(byGroup[kit.group]??={},row.status);add(byBody[gender]??={},row.status);
   Object.values(kit.equipment).forEach(id=>seen.add(id));
  }
  if(output.length%1024===0)await new Promise(setImmediate);
 }
 const files=['player-rework-native-hd.js','paper-doll-96-lobby.js','player-rework-female-shared-base-hd.js','player-rework-weapon-native-hd.js','item-catalog.js'];
 return {schema:'kaizoku-online-animation-routes-v1',revision:cp.execFileSync('git',['-C',root,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),generatedAt:new Date().toISOString(),
  provenance:require('./audit-online-animation-inventory.cjs').workingTreeProvenance(root,[...files,'headgear-visibility.js','tools/audit-online-animation-routes.cjs']),
  fingerprints:Object.fromEntries(files.map(f=>[f,crypto.createHash('sha256').update(fs.readFileSync(path.join(root,f))).digest('hex')])),builtRoot,
  scope:'Production selectWorldHDOnly with loaded native/female-shared providers. Both bodies, four cardinal directions, idle/walk/attack/weaponless attack and the weaponless idle used by fruit prewarming. Catalog weapon IDs and clothing singles; representative class receivers and a covering array exercising every pair of clothing choices, including empty slots. No pixels, animation playback, or remote clients are validated.',
  summary:{queries:output.length,kits:baseKits.length,catalogEquipmentIds:seen.size,counts,byGroup,byBody,allRequestedSlotsDeclared:output.filter(r=>r.allRequestedSlotsDeclared).length,
   attemptedImageLoads,durationMs:Math.round(performance.now()-started),individualRenderCases:0,remoteObservationCases:0},
  limitations:['Pixel/Canvas correctness and frame transitions are not implied by a selected route.','Weaponless queries include the fruit freeHandPower flag and preserve equipped identity. Hidden weapons and headgear are excluded from expected visible slots using the production policy, and recorded in hiddenSlots.','Every two-slot clothing choice is exercised in a covering array, but the full five-slot Cartesian product is not.','Only the light/black/blue/original saved palette is exercised.','Extension initialization is reported separately; no selected native registration is decoded or drawn by this selector-only audit.','Build-generated wardrobe routes require --built-root pointing to a complete local export.'],
  initialization:api.snapshot(),rows:output};
}
module.exports={classifyRoute,kits,auditRoutes,coveringLoadouts,visibleEquipmentFor};
if(require.main===module){
 const args=process.argv.slice(2),arg=name=>{const i=args.indexOf(name);return i<0?null:args[i+1];},out=arg('--out');
 if(!out){console.error('Usage: node tools/audit-online-animation-routes.cjs --out /absolute/prefix [--built-root dist] [--groups weapon,unarmed-class,single-piece,pairwise-clothing,rifle-risk]');process.exitCode=2;}
 else auditRoutes({builtRoot:arg('--built-root'),groups:arg('--groups')?.split(',')}).then(report=>{
  const target=path.resolve(out);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target+'.json',JSON.stringify(report,null,2)+'\n');
  const {csv}=require('./audit-online-animation-inventory.cjs');fs.writeFileSync(target+'.csv',csv(report.rows,['group','classId','gender','equipment','visibleEquipment','hiddenSlots','action','direction','weaponless','status','allRequestedSlotsDeclared','source','provider','resolvedAction','resolvedDirection','omitted','unsupported','validation','individualRender','remoteObservation']));
  console.log(JSON.stringify({revision:report.revision,executedState:report.provenance.executedState,dirty:report.provenance.dirty,
   fingerprints:report.fingerprints,...report.summary,output:target}));
 }).catch(error=>{console.error(error);process.exitCode=1;});
}
