'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createHash}=require('node:crypto');
const visuals=require('../visual-completo.js'),renderer=require('../visual-completo-renderer.js');
const atlas=require('./fixtures/coby-atlas.cjs');
const forge=require('../forge-system.js');
const catalog=()=>require('../item-catalog.js').create({forge,prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:require('../akuma-system.js'),hakiProgression:require('../haki-progression.js')});
const classes=['sword','brawler','gunner','rogue','cyborg','strategist','healer'];
const actor=(classId='sword',weaponId=0)=>({id:'local',characterId:'owner',classId,hp:42.25,energy:17.5,xp:1234,gold:99,
 appearance96:{gender:'feminino',hairColor:'blue'},equipment:{visual_completo:{def:251,id:'owned-coby'},...(weaponId===null?{}:{weapon:{def:weaponId,id:'owned-weapon'}})},inventory:[]});

test('Coby appends after every current saved definition and remains purely cosmetic',()=>{
 const defs=catalog().items;
 assert.equal(defs[251]?.id,'visual_completo_coby');
 assert.equal(createHash('sha256').update(JSON.stringify(defs.slice(0,251).map(d=>[d.id??d.name,d.kind??d.slot??null]))).digest('hex'),'a66a4b9baee4ac0da7157fbc9ebeef1844e85775a4beaa507ffa7a054a9c9154');
 assert.equal(defs.filter(d=>d.id==='visual_completo_coby').length,1);
 assert.equal(visuals.isVisual({def:251},defs),true);
 assert.equal(defs[251].icon_path,'assets/skins/visual-completo/coby/icon.webp');
 for(const key of ['attack','defense','hp','energy','rarity','price','equipmentSet','collectionId'])assert.equal(defs[251][key],undefined,key);
 const p=actor();
 assert.equal(forge.isGear(p.equipment.visual_completo,defs),false);
 assert.deepEqual(forge.aggregate(p.equipment,defs),forge.aggregate({weapon:p.equipment.weapon},defs));
});

test('all seven classes equip, replace and reload Coby without changing owned gear or state',()=>{
 const defs=catalog().items;
 for(const classId of classes){
  const p=actor(classId),owned=p.equipment.visual_completo,luffy={id:'owned-luffy',def:246};
  p.equipment.visual_completo=luffy;p.inventory=[owned];
  const before=structuredClone(p),equipped=visuals.equip(p,owned.id,defs);
  assert.equal(equipped.ok,true,classId);assert.deepEqual(p,before);
  assert.deepEqual(equipped.state.inventory,[luffy]);
  const removed=visuals.unequip(JSON.parse(JSON.stringify(equipped.state)),defs);
  assert.equal(removed.ok,true);
  assert.deepEqual(removed.state.inventory,[owned,luffy]);
  for(const key of ['hp','energy','xp','gold','appearance96','classId'])assert.deepEqual(removed.state[key],before[key]);
  assert.deepEqual(removed.state.equipment.weapon,before.equipment.weapon);
  assert.equal(visuals.unequip(removed.state,defs).ok,false);
  assert.equal(visuals.canEquip({classId},defs[187]),classId==='sword');
 }
 const p=actor();p.equipment={};
 assert.equal(visuals.equip(p,'not-owned',defs).ok,false);
 p.inventory=[{id:'foreign',def:251,boundToCharacter:'another-owner'}];
 assert.equal(visuals.equip(p,'foreign',defs).ok,false);
 assert.equal(visuals.canEquip({classId:'unknown'},defs[251]),false);
});

test('every real class weapon resolves the canonical Coby costume without changing combat data',()=>{
 const expected={sword:'sword_sabre',brawler:'brawler_bare',gunner:'gunner_rifle',rogue:'rogue_dual_daggers',cyborg:'cyborg_cannon',strategist:'strategist_staff',healer:'healer_staff'};
 for(const [weaponId,def] of catalog().items.entries()){
  if(def.slot!=='weapon')continue;
  const player=actor(def.type,weaponId),before=structuredClone(player);
  assert.equal(renderer.equipped(player),true,def.name);assert.equal(renderer.skinId(player),'visual_completo_coby');
  for(const direction of ['south','north','east','west'])for(const action of ['idle','walk','attack','hurt']){
   const p=renderer.pose(atlas,player,{action,direction,progress:.3,timing:{hitFrameRatio:.3}});
   assert.ok(p,def.name+' / '+action+' / '+direction);
   assert.equal(p.action,action+'_'+expected[def.type]);assert.equal(p.direction,direction);
   if(action==='attack')assert.equal(p.index,4,'draw contact follows the existing contact clock');
  }
  assert.deepEqual(player,before);
 }
});

test('all fourteen class skills use Coby clips and completed skills cannot override locomotion or damage',()=>{
 const cases=[['sword',0,'special_sword_tide','special_sword_horizon'],['brawler',2,'attack_brawler_bare','guard_brawler_bare'],
  ['gunner',114,'attack_gunner_rifle','burst_gunner_rifle'],['rogue',12,'attack_rogue_dual_daggers','dance_rogue_dual_daggers'],
  ['cyborg',14,'taunt_cyborg_cannon','guard_cyborg_cannon'],['strategist',17,'channel_strategist_staff','channel_strategist_staff'],
  ['healer',32,'channel_healer_staff','bless_healer_staff']];
 for(const [classId,weaponId,...expected] of cases){
  const p=actor(classId,weaponId);
  for(let skillIndex=0;skillIndex<2;skillIndex++)assert.equal(renderer.pose(atlas,p,{action:'skill',skillIndex,direction:'north',progress:.5})?.action,expected[skillIndex]);
  for(const action of ['idle','walk','hurt'])assert.ok(renderer.pose(atlas,p,{action,skillIndex:1,direction:'east'})?.action.startsWith(action+'_'));
 }
});

test('free-hand power hides the prop then restores it; empty weapons, Zoan and death retain their routes',()=>{
 const p=actor('cyborg',120),before=structuredClone(p);
 assert.equal(renderer.pose(atlas,p,{action:'attack-unarmed',weaponless:true,direction:'west',progress:.5})?.action,'cast_palm_shared');
 assert.equal(renderer.pose(atlas,p,{action:'idle',direction:'west'})?.action,'idle_cyborg_cannon');
 assert.equal(renderer.pose(atlas,actor('gunner',null),{action:'attack'})?.action,'attack_brawler_bare');
 assert.equal(renderer.pose(atlas,actor('healer',null),{action:'skill',skillIndex:0})?.action,'cast_palm_shared');
 assert.equal(renderer.pose(atlas,actor('cyborg',null),{action:'skill',skillIndex:1})?.action,'guard_brawler_bare');
 assert.equal(renderer.pose(atlas,{...p,zoanTransformed:true},{action:'attack'}),null);
 assert.equal(renderer.pose(atlas,p,{action:'death'}),null);assert.deepEqual(p,before);
});

function browserBox({delay,fail=false,scripts}={}){
 const imagePaths=[];
 class Img{set src(value){this.url=value;imagePaths.push(value);}async decode(){
  const src=Object.values(atlas.sources).find(s=>this.url.split('?')[0].endsWith(s.file));assert.ok(src);await delay?.(src.file);[this.naturalWidth,this.naturalHeight]=src.size;
 }}
 const box={Date,console:{error(){}},Image:Img,fetch:async()=>({ok:!fail,status:fail?404:200,json:async()=>atlas})};
 for(const name of scripts||['luffy-animation.js','visual-completo-luffy.js','coby-animation.js','visual-completo-coby.js','visual-completo-renderer.js']){
  const file=path.join(__dirname,'..',name);if(fs.existsSync(file))vm.runInNewContext(fs.readFileSync(file,'utf8'),box,{filename:name});
 }
 return {box,imagePaths};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const context=()=>({canvas:{width:300,height:320},draws:[],save(){},restore(){},translate(){},scale(){},drawImage(image,...args){this.draws.push({image,args});}});

test('local class warmup holds prepared Coby poses, mirrors west, and a remote actor does not steal the local plan',async()=>{
 const waits=new Map(),{box,imagePaths}=browserBox({delay:file=>new Promise(resolve=>waits.set(file,resolve))});
 const r=box.MareVisualCompletoRenderer,p=actor('sword',0),before=structuredClone(p),ctx=context();
 r.warmClass(p,'east');await tick();
 assert.deepEqual([...waits.keys()],['atlases/idle_sword_sabre/east.png','atlases/cast_palm_shared/east.png']);
 assert.equal(r.draw(ctx,p,{action:'idle',direction:'east'}),false);
 const release=async()=>{for(const resolve of waits.values())resolve();waits.clear();await tick();};
 await release();assert.equal(r.draw(ctx,p,{action:'idle',direction:'east'}),true);
 assert.equal(r.worldReady(p),true);
 assert.equal(r.draw(ctx,p,{action:'attack',direction:'north',progress:.5}),true);
 assert.equal(r.snapshot().last.held,true);assert.equal(r.snapshot().last.action,'idle_sword_sabre');
 const peer={...actor('sword',68),id:'peer',characterId:'peer'};
 assert.equal(r.draw(ctx,peer,{consumer:'shared-lobby',action:'idle',direction:'east'}),true);
 assert.equal(r.worldReady(p),true,'remote rendering cannot change the owner of the warmed class');
 assert.equal(r.worldReady(peer),false);
 for(let i=0;i<24&&box.MareCobyVisual.snapshot().warm.ready<21;i++)await release();
 assert.equal(r.draw(ctx,p,{action:'walk',direction:'west',time:.2}),true);
 assert.equal(r.snapshot().last.direction,'west');assert.ok(ctx.draws.at(-1).image.url.includes('/east.png'));
 assert.ok(imagePaths.every(url=>url.includes('/coby/')&&!url.includes('/west.png')));
 assert.equal(r.combatReady(p),true);assert.deepEqual(p,before);
 r.warmClass(null);assert.equal(box.MareCobyVisual.snapshot().warm,null);
});

test('missing Coby sources return control to the native renderer',async()=>{
 const {box,imagePaths}=browserBox({fail:true});
 assert.equal(await box.MareVisualCompletoRenderer.prepare(actor()),false);
 assert.equal(box.MareVisualCompletoRenderer.draw(context(),actor()),false);
 assert.equal(imagePaths.length,0);
});

for(const html of ['index.html','ui-preview.html'])test(html+' loads the Coby selector before the full-skin dispatcher',()=>{
 const scripts=[...fs.readFileSync(path.join(__dirname,'..',html),'utf8').matchAll(/<script\b[^>]*\bsrc="([^"?]+)(?:\?[^"]*)?"[^>]*><\/script>/g)]
  .map(m=>m[1]).filter(name=>/^(?:luffy-animation|visual-completo-luffy|coby-animation|visual-completo-coby|visual-completo-renderer)\.js$/.test(name));
 const {box}=browserBox({scripts});
 assert.equal(box.MareVisualCompletoRenderer.pose(atlas,actor('healer',32),{action:'skill',skillIndex:1})?.action,'bless_healer_staff');
});
