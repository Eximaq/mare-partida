'use strict';
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {runInNewContext}=require('node:vm');
const {test}=require('node:test');

const source=readFileSync(join(__dirname,'../paper-doll-96-lobby.js'),'utf8');
const pose={action:'idle',direction:'south',consumer:'world'};
const settle=()=>new Promise(resolve=>setImmediate(resolve));
function fixture({aliases=false,holdPositions=false,holdScripts=false}={}){
 let clock=0;
 let resolvePositions;const approved=new Promise(resolve=>{resolvePositions=resolve;});
 const jobs=[],scripts=[],asset='assets/test-body.png',poseSpec={modular:true,frames:1,fps:1,layers:{body:asset}};
 const dirs=Object.fromEntries(['south','north','east','west'].map(dir=>[dir,poseSpec]));
 const body={clips:Object.fromEntries(['idle','walk','attack-sword','attack-unarmed','attack-firearm',
  'attack-daggers','attack-focus','attack-tech'].map(action=>[action,dirs]))};
 const files={
  'player-pack.json':{id:'native-player96-v1',productionEnabled:true,renderer:'native96',
   assetRevision:'native96-1111111111111111',manifestRevision:'fixture',weaponRevision:'fixture',resources:{[asset]:[128,128]}},
  'manifest.json':{referenceHeight:96,frame:{width:128,height:128},visualRevision:'fixture',bodies:{masculino:body,feminino:body}},
  'appearance-catalog.json':{styles:[],productionEnabled:false,canonicalMirror:{allLayers:true}},
  'appearance-rig.json':{},
  'weapons.json':{revision:'fixture',classes:{sword:'sword'},items:[]}
 };
 const native={
  ready:Promise.resolve(),snapshot:()=>({}),
  selectVisual(player,o){
   const physical=aliases&&['attack','skill'].includes(o.action)?'attack-sword':o.action;
   return {id:'gloves-'+player.equipment.gloves.def+'/'+physical+'/'+o.direction,resolvedAction:physical};
  },
  sourceKeyFor:r=>r.id,
  bakedSourceKeyFor:aliases?r=>r.id:undefined,
  prepareConfiguration([requested],options){
   return new Promise((resolve,reject)=>jobs.push({requested,options,resolve,reject}));
  }
 };
 const globals={
  URL,AbortController,setTimeout,console:{error(){}},
  performance:{now:()=>clock},
  fetch:async url=>({ok:true,json:async()=>url.pathname.endsWith('hd-position-approved.json')?approved:files[url.pathname.split('/').pop()]}),
  ...(holdPositions?{MareHDPosition:{validate:v=>v}}:{}),
  document:{createElement:()=>({}),head:{append(node){scripts.push(node);if(!holdScripts)node.onload();}}},
  MareHeadgear:{hidden:()=>false},MareReworkNativeHD:{create:()=>native},
  MareLayers96:{validate(){}},MareWardrobe96:{create(){}},MareAppearance96:{skins:{},hairs:{}}
 };
 runInNewContext(source,globals);
 const core=globals.MarePaperDoll96Lobby.create({baseURL:'https://fixture.test/'});
 const player={classId:'sword',appearance96:{gender:'masculino'},equipment:{gloves:{def:25},boots:{def:9}}};
 const ctx={frames:[],globalAlpha:1,save(){},restore(){},beginPath(){},moveTo(){},lineTo(){},stroke(){}};
 return {core,player,ctx,jobs,scripts,resolvePositions,advance(ms){clock+=ms;},draw(options){return core.drawWorldVisual(ctx,{...pose,...options},player);}};
}
function visual(label,omitted=[]){
 return {released:false,byteSize:128,draws:[],coverage:[{omitted,slotResolution:Object.fromEntries(omitted.map(slot=>[slot,{state:'load-failed'}]))}],
  draw(ctx,_player,options){assert.equal(this.released,false);this.draws.push(options);ctx.frames.push(label);return true;},
  release(){this.released=true;}};
}

test('warming the current pose shares work and a past equipment response cannot take over',async()=>{
 const {core,player,ctx,jobs,draw}=fixture();
 await core.ready;
 const startup=core.ensure(player);
 assert.equal(draw(),false);
 await settle();
 assert.equal(jobs.length,1);
 const stale=visual('old gloves');
 player.equipment.gloves.def=26;
 assert.equal(draw(),false);
 await settle();
 assert.equal(jobs[0].requested.player.equipment.gloves.def,25);
 assert.equal(jobs[0].options.signal.aborted,true);
 assert.equal(jobs[1].requested.player.equipment.gloves.def,26);
 jobs[0].resolve(stale);
 await startup;
 assert.equal(stale.released,true);
 assert.equal(draw(),false);
 jobs[1].resolve(visual('new gloves'));
 await settle();
 assert.equal(draw(),true);
 assert.deepEqual(ctx.frames,['new gloves']);
});

test('an unavailable owned layer retries twice while the other passes keep drawing',async()=>{
 const {core,jobs,draw,ctx,advance}=fixture();
 await core.ready;
 assert.equal(draw(),false);
 await settle();
 const partial=visual('working passes',['gloves']);
 jobs[0].resolve(partial);
 await settle();
 assert.equal(draw(),true);
 advance(1500);
 assert.equal(draw(),true);
 await settle();
 const regress=visual('fewer passes',['gloves','boots']);
 jobs[1].resolve(regress);
 await settle();
 assert.equal(regress.released,true);
 assert.equal(draw(),true);
 advance(3000);
 assert.equal(draw(),true);
 await settle();
 jobs[2].reject(Error('Network request failed again'));
 await settle();
 advance(30000);
 assert.equal(draw(),true);
 assert.equal(partial.released,false);
 assert.equal(jobs.length,3);
 assert.deepEqual(ctx.frames,Array(5).fill('working passes'));
 core.retryWorldVisual();
 assert.equal(draw(),true);
 await settle();
 jobs[3].resolve(visual('complete'));
 await settle();
 assert.equal(draw(),true);
 assert.equal(partial.released,true);
 assert.equal(ctx.frames.at(-1),'complete');
});

test('a pending attack and the next movement keep the current HD actor in motion',async()=>{
 const {core,player,jobs,draw,ctx,advance}=fixture();
 await core.ready;
 const walk={action:'walk',direction:'east',time:.125};
 assert.equal(draw(walk),false);
 await settle();
 const eastWalk=visual('east walk');
 jobs[0].resolve(eastWalk);
 await settle();
 assert.equal(draw(walk),true);
 const attack={action:'attack',direction:'east',time:.2,progress:.6,timing:{locked:true},x:30,y:42};
 advance(125);
 assert.equal(draw(attack),true);
 const shown=eastWalk.draws.at(-1);
 assert.deepEqual([shown.action,shown.direction,shown.time,shown.progress,shown.timing,shown.x,shown.y],
  ['walk','east',.25,null,null,30,42]);
 assert.equal(core.worldVisual().displayed.exact,false);
 await settle();
 const northWalk={action:'walk',direction:'north',time:.25};
 assert.equal(draw(northWalk),true);
 await settle();
 const eastAttack=visual('late east attack');
 jobs[1].resolve(eastAttack);
 await settle();
 assert.equal(draw(northWalk),true);
 assert.equal(ctx.frames.at(-1),'east walk');
 assert.equal(eastAttack.draws.length,0);
 jobs[2].resolve(visual('north walk'));
 await settle();
 assert.equal(draw(northWalk),true);
 assert.equal(core.worldVisual().displayed.direction,'north');
 assert.equal(core.worldVisual().displayed.exact,true);
 assert.equal(draw(attack),true);
 assert.equal(jobs.length,3);
 assert.equal(eastAttack.draws.at(-1).timing,attack.timing);
 assert.equal(core.worldVisual().displayed.exact,true);
 assert.equal(draw(northWalk),true);
 assert.equal(ctx.frames.at(-1),'north walk');
 player.equipment.gloves.def=26;
 assert.equal(draw(northWalk),false);
 assert.equal(core.worldVisual().displayed,null);
 core.clearWorldVisual();
});

test('anticipation is bounded and a weaponless pose cannot borrow a visible weapon',async()=>{
 const {core,player,jobs,draw,ctx}=fixture();
 player.equipment.weapon={def:0};
 await core.ready;
 assert.equal(core.warmWorldVisual(player,{action:'attack',direction:'south'}),false);
 assert.equal(draw(),false);
 await settle();
 const idle=visual('armed idle');
 jobs[0].resolve(idle);
 await settle();
 assert.equal(draw(),true);
 const idleKey=core.worldVisual().key;
 const punch={action:'attack-unarmed',direction:'south',weaponless:true};
 assert.equal(core.warmWorldVisual(player,punch),true);
 assert.equal(core.warmWorldVisual(player,{action:'walk',direction:'north'}),false);
 assert.equal(core.worldVisual().key,idleKey);
 assert.equal(draw(punch),false);
 assert.equal(core.worldVisual().displayed,null);
 await settle();
 assert.equal(jobs.length,2);
 const noWeapon=visual('weaponless punch');
 jobs[1].resolve(noWeapon);
 await settle();
 assert.equal(draw(punch),true);
 assert.equal(ctx.frames.at(-1),'weaponless punch');
 assert.equal(noWeapon.draws.at(-1).weaponless,true);
 assert.equal(draw(),true);
 assert.equal(ctx.frames.at(-1),'armed idle');
 assert.equal(core.warmWorldVisual(player,{action:'idle',direction:'south',weaponless:true}),true);
 await settle();
 const stopped=jobs[2].options.signal;
 assert.equal(draw({action:'walk',direction:'west'}),true);
 assert.equal(stopped.aborted,true);
 const late=visual('abandoned weaponless anticipation');
 jobs[2].resolve(late);
 await settle();
 assert.equal(late.released,true);
 assert.equal(draw({action:'walk',direction:'west'}),true);
 assert.equal(ctx.frames.at(-1),'armed idle');
 core.clearWorldVisual();
});

test('the first ready frame appears while the remaining directional poses warm in the background',async()=>{
 const {core,player,jobs,draw,ctx}=fixture();
 const directions=['north','east','south','west'];
 const actions=[{action:'attack',essential:true}];
 core.primeWorldVisual(player,{direction:'south',actions});
 assert.equal(draw(),false);
 await settle();
 assert.equal(jobs.length,1);
 const east={action:'walk',direction:'east',time:.25};
 assert.equal(draw(east),false);
 for(let index=0;index<12;index++){
  const job=jobs[index];
  assert(job,'each planned pose launches in sequence');
  if(index===1)assert.deepEqual([job.requested.options.action,job.requested.options.direction],['walk','east']);
  assert.ok(jobs.length-index<=2,'one background lane and one foreground lane');
  const o=job.requested.options;
  assert.equal(job.options.compactFrames,true);
  job.resolve(visual(o.action+'/'+o.direction));
  await settle();
  assert.equal(draw(east),true);
  assert.equal(core.worldVisual().displayed.exact,index!==0);
  if(index===0){
   assert.equal(core.worldVisual().displayed.direction,'south');
   assert.equal(core.worldVisual().preparation.essentialReady,false);
   assert.equal(core.worldVisual().preparation.prepared,1);
  }
 }
 assert.deepEqual(Array.from(core.worldVisual().preparation.readyWalks),directions);
 assert.deepEqual(Array.from(core.worldVisual().preparation.readyIdles),directions);
 assert.equal(core.worldVisual().preparation.prepared,12);
 for(const direction of directions)for(const action of ['walk','idle','attack']){
  assert.equal(draw({action,direction}),true);
  assert.equal(core.worldVisual().displayed.exact,true);
  assert.equal(ctx.frames.at(-1),action+'/'+direction);
 }
 const extra={action:'attack-focus',direction:'east'};
 assert.equal(draw(extra),true);
 assert.equal(core.worldVisual().displayed.direction,'east');
 assert.equal(core.worldVisual().displayed.exact,false);
 const request=core.worldVisual().key;
 assert.equal(core.draw(ctx,player,{consumer:'world-silhouette',action:'attack-focus',direction:'west'}),false);
 assert.equal(core.draw(ctx,player,{consumer:'world-silhouette',action:'attack-focus',direction:'east'}),true);
 assert.equal(core.worldVisual().key,request);
 core.primeWorldVisual(player,{direction:'west',actions});
 await settle();
 assert.equal(jobs.length,13);
 core.clearWorldVisual();
});

test('cold attacks during a turn use ready HD while their exact pose is queued',async()=>{
 const {core,player,jobs,draw,ctx}=fixture();
 const actions=[{action:'attack',essential:true}];
 core.primeWorldVisual(player,{direction:'south',actions});
 assert.equal(draw(),false);
 await settle();
 jobs[0].resolve(visual('south idle'));
 await settle();
 assert.equal(draw(),true);
 const attack={action:'attack',direction:'north',progress:.4};
 assert.equal(draw(attack),true);
 assert.equal(core.worldVisual().displayed.exact,false);
 assert.equal(ctx.frames.at(-1),'south idle');
 await settle();
 const north=jobs.find(job=>job.requested.options.action==='attack'&&job.requested.options.direction==='north');
 assert.ok(north,'the attack starts in the foreground without waiting for the background queue');
 north.resolve(visual('north attack'));
 await settle();
 assert.equal(draw(attack),true);
 assert.equal(core.worldVisual().displayed.exact,true);
 assert.equal(ctx.frames.at(-1),'north attack');
 assert.equal(draw({action:'idle',direction:'east'}),true);
 assert.equal(core.worldVisual().displayed.exact,false);
 assert.equal(ctx.frames.at(-1),'south idle','the previous attack cannot persist after a request for a new idle');
 core.clearWorldVisual();
});

test('new background work waits for the requested pose without cancelling work already started',async()=>{
 const {core,player,jobs,draw,ctx}=fixture();
 core.primeWorldVisual(player,{direction:'south',actions:[{action:'attack',essential:true}]});
 assert.equal(draw(),false);
 await settle();
 jobs[0].resolve(visual('south idle'));
 await settle();
 const background=jobs[1];
 assert.deepEqual([background.requested.options.action,background.requested.options.direction],['attack','south']);
 const east={action:'walk',direction:'east',time:.25};
 assert.equal(draw(east),true);
 await settle();
 const foreground=jobs[2];
 assert.deepEqual([foreground.requested.options.action,foreground.requested.options.direction],['walk','east']);
 assert.equal(background.options.signal.aborted,false,'an in-flight background pose remains valid');
 background.resolve(visual('south attack'));
 await settle();
 assert.equal(jobs.length,3,'another background attack must not start while the requested walk is unfinished');
 assert.equal(draw(east),true);
 assert.equal(ctx.frames.at(-1),'south idle','the ready actor remains visible during preparation');
 assert.equal(core.worldVisual().displayed.exact,false);
 foreground.resolve(visual('east walk'));
 await settle();
 assert.equal(draw(east),true);
 assert.equal(core.worldVisual().displayed.exact,true);
 assert.equal(ctx.frames.at(-1),'east walk');
 assert.equal(jobs.length,4,'background preparation resumes when the requested pose finishes');
 assert.equal(jobs[3].requested.options.action,'attack');
 core.clearWorldVisual();
});

test('a prioritized fruit pose can prepare beside an unfinished background pose',async()=>{
 const {core,player,jobs}=fixture();
 const pose={action:'attack-unarmed',direction:'north',weaponless:true,prioritize:true};
 core.primeWorldVisual(player,{direction:'south',actions:[{action:pose.action,weaponless:true,essential:true}]});
 await settle();
 assert.equal(jobs.length,1);
 assert.equal(core.combatVisualState(player,pose),'loading');
 await settle();
 assert.equal(jobs.length,2);
 assert.equal(jobs[1].requested.options.action,pose.action);
 assert.equal(jobs[1].requested.options.direction,pose.direction);
 jobs[1].resolve(visual('north fruit cast'));
 await settle();
 assert.equal(core.combatVisualState(player,pose),'ready');
 core.clearWorldVisual();
 jobs[0].resolve(visual('stale background'));
 await settle();
});

test('a weaponless cast is ready only after its exact clip has been prepared',async()=>{
 const {core,player,jobs,draw,ctx}=fixture();
 player.equipment.weapon={def:0};
 core.primeWorldVisual(player,{actions:[{action:'attack-unarmed',weaponless:true,essential:true}]});
 await settle();
 jobs[0].resolve(visual('armed idle'));
 await settle();
 assert.equal(draw(),true);
 const attack={action:'attack-unarmed',direction:'south',weaponless:true,progress:.4};
 assert.equal(core.combatVisualState(player,attack),'loading');
 assert.equal(jobs[1].requested.options.action,'attack-unarmed');
 jobs[1].resolve(visual('weaponless attack'));
 await settle();
 assert.equal(core.combatVisualState(player,attack),'ready');
 assert.equal(core.combatVisualState(player),'loading');
 const count=jobs.length;
 assert.equal(draw(attack),true);
 assert.equal(ctx.frames.at(-1),'weaponless attack');
 assert.equal(core.worldVisual().displayed.exact,true);
 assert.equal(core.worldVisual().displayed.weaponless,true);
 assert.equal(jobs.length,count);
 assert.equal(draw(),true);
 assert.equal(ctx.frames.at(-1),'armed idle');
 core.clearWorldVisual();
});

test('an appearance refresh keeps the armed attack and direction available until the new cycles are ready',async()=>{
 const {core,player,jobs,draw,ctx}=fixture();
 const actions=[{action:'attack',essential:true}];
 await core.ready;
 core.primeWorldVisual(player,{actions});
 for(let i=0;i<12;i++){await settle();jobs[i].resolve(visual('original '+jobs[i].requested.options.action));}
 await settle();
 assert.equal(draw(),true);
 player.appearance96={...player.appearance96,hairColor:'green'};
 core.primeWorldVisual(player,{actions});
 const attack={action:'attack',direction:'east',progress:.4};
 assert.equal(core.preparationFor(player).state,'loading');
 assert.equal(core.combatVisualState(player,attack),'ready');
 assert.equal(draw(attack),true);
 assert.equal(ctx.frames.at(-1),'original attack');
 for(let i=12;i<24;i++){await settle();jobs[i].resolve(visual('green '+jobs[i].requested.options.action));}
 await settle();
 assert.equal(core.preparationFor(player).state,'ready');
 assert.equal(draw(attack),true);
 assert.equal(ctx.frames.at(-1),'green attack');
});
test('verified aliases share a composed bundle but keep the requested action metadata',async()=>{
 const {core,player,jobs,draw,ctx}=fixture({aliases:true});
 const actions=[{action:'attack',essential:true},{action:'skill',essential:true}];
 core.primeWorldVisual(player,{actions});
 await settle();
 const rasters=[];
 for(let index=0;index<12;index++){
  const job=jobs[index],o=job.requested.options;
  const raster=visual(o.action+'/'+o.direction);
  raster.expectedAction=o.action;
  const paint=raster.draw;
  raster.draw=function(ctx,p,options){assert.equal(options.action,this.expectedAction);return paint.call(this,ctx,p,options);};
  rasters.push(raster);
  job.resolve(raster);
  await settle();
 }
 assert.equal(jobs.length,12);
 assert.equal(draw({action:'skill',direction:'west'}),true);
 assert.equal(ctx.frames.at(-1),'attack/west');
 assert.equal(core.worldVisual().preparation.total,16);
 assert.equal(core.worldVisual().preparation.prepared,16);
 assert.equal(core.worldVisual().displayed.action,'skill');
 core.clearWorldVisual();
 assert(rasters.every(raster=>raster.released));
});

test('approved positions arrive before the visual plan and an outdated queue cannot publish',async()=>{
 const {core,player,jobs,draw,resolvePositions}=fixture({holdPositions:true});
 const actions=[];
 core.primeWorldVisual(player,{actions});
 assert.equal(draw(),false);
 await settle();
 assert.equal(jobs.length,0);
 const positions={revision:'new-positions',records:[{}]};
 resolvePositions(positions);
 await settle();
 assert.equal(jobs[0].options.positions,positions);
 const prior=jobs[0];
 player.equipment.gloves.def=26;
 core.primeWorldVisual(player,{direction:'west',actions});
 assert.equal(draw({direction:'west'}),false);
 await settle();
 assert.equal(jobs.length,2);
 assert.equal(prior.options.signal.aborted,true);
 assert.equal(jobs[1].requested.player.equipment.gloves.def,26);
 const stale=visual('wrong equipment');
 prior.resolve(stale);
 await settle();
 assert.equal(stale.released,true);
 assert.equal(core.worldVisual().displayed,null);
 assert.equal(core.worldVisual().preparation.total,8);
 core.clearWorldVisual();
});

test('the startup scripts fetch in parallel and execute in their assigned order',async()=>{
 const {core,scripts}=fixture({holdScripts:true});
 await settle();
 assert.deepEqual(scripts.map(s=>new URL(s.src).pathname.split('/').pop()),
  ['rig.js','layers.js','motion.js','surface.js','torso.js','appearance.js','weapons.js','wardrobe.js']);
 assert(scripts.every(s=>s.async===false));
 for(const script of scripts)script.onload();
 assert.equal((await core.ready).state,'ready');
});

test('concurrent preparation keeps a slow pose alive while more than twelve clips complete out of order',async()=>{
 const {core,player,jobs}=fixture();
 await core.ready;
 const clips=['idle','walk','attack','skill'].flatMap(action=>
  ['north','east','south','west'].map(direction=>({action,direction,consumer:'world'})));
 const completed=new Set(),prepared=[];
 let next=0;
 const workers=Array.from({length:4},async()=>{
  while(next<clips.length){
   const index=next++;
   prepared[index]=await core.prepareVisual(player,clips[index]);
  }
 });
 await settle();
 assert.equal(jobs.length,4);
 // Hold the oldest request while the other three lanes fill and evict the
 // settled cache. Network/decode completion need not follow request order.
 for(let round=0;round<clips.length;round++){
  for(const job of jobs.slice(1).reverse())if(!completed.has(job)){
   completed.add(job);job.resolve(visual('prepared '+completed.size));
  }
  await settle();
 }
 const oldestAborted=jobs[0].options.signal.aborted;
 jobs[0].resolve(visual('slow first pose'));
 await Promise.all(workers);
 core.clearWorldVisual();
 assert.equal(jobs.length,clips.length);
 assert.equal(oldestAborted,false,'cache pressure must not cancel a pending pose');
 assert.deepEqual(prepared,clips.map(()=>true));
});

test('clearing prepared poses aborts in-flight work and releases late decode results',async()=>{
 const {core,player,jobs}=fixture();
 await core.ready;
 const pending=['north','east','south','west'].map(direction=>
  core.prepareVisual(player,{action:'walk',direction,consumer:'world'}));
 await settle();
 assert.equal(jobs.length,4);
 core.clearWorldVisual();
 assert(jobs.every(job=>job.options.signal.aborted));
 const late=jobs.map((job,index)=>{const bundle=visual('cancelled '+index);job.resolve(bundle);return bundle;});
 assert.deepEqual(await Promise.all(pending),[false,false,false,false]);
 assert(late.every(bundle=>bundle.released),'no late bundle survives its cancelled owner');
 assert.equal(core.worldVisual(),null);
 assert.equal(jobs.length,4);
});
