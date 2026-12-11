'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createCanvas}=require('@napi-rs/canvas');
const Remake=require('../skill-remake-runtime.js');
const kinds=['meteor','lightning','ice','emp','guardianAngel','immortal','energyShield','gravity','burnLine'];
const root=path.resolve(__dirname,'..'),gameSource=fs.readFileSync(path.join(root,'game.js'),'utf8');
const freeze=value=>{if(value&&typeof value==='object'){Object.freeze(value);Object.values(value).forEach(freeze);}return value;};

function fixture({pending=false,failed=false}={}){
 const images={},clips={},bindings={},requests=[];
 for(const [index,kind]of kinds.entries()){
  const image=createCanvas(8,2),ctx=image.getContext('2d');
  for(let frame=0;frame<4;frame++){ctx.fillStyle=`rgb(${(index+1)*20},${(frame+1)*40},120)`;ctx.fillRect(frame*2,0,2,2);}
  images[kind+'.webp']=image;bindings['talent:'+kind]=kind;
  clips[kind]={image:kind+'.webp',sheet:[8,2],canvas:[2,2],anchor:[1,2],frames:Array.from({length:4},(_,frame)=>({x:frame*2,y:0,w:2,h:2,durationMs:100}))};
 }
 let settle;
 const renderer=Remake.createRenderer({loadImage:url=>{requests.push(url);if(failed)return Promise.reject(Error('fixture transport failed'));return pending?new Promise(resolve=>{settle=()=>resolve(images[url]);}):Promise.resolve(images[url]);}});
 const env=vm.createContext({MareSkillRemake:renderer,MARE_EXTRA_COMBAT_VFX_MANIFEST:freeze({version:1,clips,bindings})});
 const file=path.join(root,'extra-combat-vfx.js');if(fs.existsSync(file))vm.runInContext(fs.readFileSync(file,'utf8'),env,{filename:file});
 assert.equal(typeof env.MareExtraCombatVfx?.drawTrigger,'function','The extra combat adapter must paint confirmed talent events.');
 return {api:env.MareExtraCombatVfx,renderer,requests,settle:()=>settle?.()};
}
const context=(width=600,height=320)=>createCanvas(width,height).getContext('2d');
function colors(ctx){const set=new Set(),data=ctx.getImageData(0,0,ctx.canvas.width,ctx.canvas.height).data;for(let i=0;i<data.length;i+=4)if(data[i+3])set.add([data[i],data[i+1],data[i+2]].join(','));return set;}
function coloredPixels(ctx){const data=ctx.getImageData(0,0,ctx.canvas.width,ctx.canvas.height).data;let n=0;for(let i=3;i<data.length;i+=4)if(data[i])n++;return n;}
function gameFunction(name){const start=gameSource.indexOf('  function '+name+'(');assert.ok(start>=0,'Missing game consumer '+name);const end=gameSource.indexOf('\n  function ',start+1);return gameSource.slice(start,end<0?undefined:end);}
function gameHarness(extra={}){
 const env=vm.createContext({spawnCombatFeedback:()=>{},world:{hero:{x:100,y:220},mobs:[{id:'target',x:300,y:220}],fx:[],time:10},session:{talents:{ultimate:{fields:[],delayed:[]}}},scene:'hunt',ONLINE_GAME:null,clamp:(x,a,b)=>Math.max(a,Math.min(b,x)),reducedFX:false,...extra});
 const start=gameSource.indexOf('  function presentTalentEffect(');
 if(start>=0)vm.runInContext(gameFunction('presentTalentEffect'),env);
 vm.runInContext(gameFunction('isFreeClassAreaEffect'),env);
 return env;
}
function paintGameFx(env){const line=gameSource.split('\n').find(line=>line.trim().startsWith('for(let f of world.fx){'));assert.ok(line,'The world effects consumer must exist.');vm.runInContext(line,env);}

test('each confirmed trigger selects its authored binding without mutating the event',async()=>{
 const f=fixture();try{
  await f.renderer.preload(kinds.map(kind=>'talent:'+kind));
  for(const [index,kind]of kinds.slice(0,7).entries()){
   const ctx=context(),event=freeze({kind,x:260,y:230,id:'confirmed-event',damage:999}),options=freeze({elapsedMs:150,durationMs:500});
   const before=JSON.stringify({event,options});
   assert.equal(f.api.drawTrigger(ctx,event,options),true);
   assert.ok(colors(ctx).has(`${(index+1)*20},80,120`),kind+' must use its own second authored frame.');
   assert.equal(JSON.stringify({event,options}),before);
  }
 }finally{f.renderer.dispose();}
});

test('trigger frames follow elapsed time at different paint frequencies and expire on the existing boundary',async()=>{
 const f=fixture();try{
  await f.renderer.preload(['talent:meteor']);const event=freeze({kind:'meteor',x:260,y:230}),ctx=context();
  for(const durationMs of [500,550])for(const fps of [30,60,120]){
   for(let i=0;i<fps;i++)f.api.drawTrigger(ctx,event,{elapsedMs:durationMs*.6,durationMs});
   assert.ok(colors(ctx).has('20,120,120'),'Repeated paints must not advance the third frame.');
   ctx.clearRect(0,0,600,320);
   assert.equal(f.api.drawTrigger(ctx,event,{elapsedMs:durationMs,durationMs}),false);
   assert.equal(coloredPixels(ctx),0,'An expired event must not leave a permanent aura.');
  }
 }finally{f.renderer.dispose();}
});

test('the meteor descends toward its confirmed contact without moving the event or inventing another hit',async()=>{
 const f=fixture();try{
  await f.renderer.preload(['talent:meteor']);const event=freeze({kind:'meteor',x:250,y:450,id:'contact'}),ctx=context(600,600),bottom=()=>{const data=ctx.getImageData(0,0,600,600).data;for(let y=599;y>=0;y--)for(let x=0;x<600;x++)if(data[(y*600+x)*4+3])return y;return -1;};
  f.api.drawTrigger(ctx,event,{elapsedMs:50,durationMs:500});const first=bottom();ctx.clearRect(0,0,600,600);
  f.api.drawTrigger(ctx,event,{elapsedMs:350,durationMs:500});assert.ok(bottom()>first+30,'The falling body must travel toward the already confirmed contact.');assert.equal(event.y,450);
 }finally{f.renderer.dispose();}
});

test('invalid, unconfirmed and unknown triggers neither draw nor request an atlas',async()=>{
 const f=fixture();try{
  const ctx=context();
  for(const [event,options]of [
   [{kind:'unknown',x:20,y:20},{elapsedMs:0,durationMs:500}],
   [{kind:'toString',x:20,y:20},{elapsedMs:0,durationMs:500}],
   [{kind:'meteor',x:NaN,y:20},{elapsedMs:0,durationMs:500}],
   [{kind:'meteor',x:20,y:20},{elapsedMs:-1,durationMs:500}],
   [{kind:'meteor',x:20,y:20},{elapsedMs:Infinity,durationMs:500}],
   [{kind:'meteor',x:20,y:20},{elapsedMs:0,durationMs:0}],
  ])assert.equal(f.api.drawTrigger(ctx,event,options),false);
  await Promise.resolve();assert.equal(coloredPixels(ctx),0);assert.deepEqual(f.requests,[]);
 }finally{f.renderer.dispose();}
});

for(const failed of [false,true])test((failed?'failed':'pending')+' decode keeps the old ring and never requests a second image per frame',async()=>{
 const f=fixture({pending:!failed,failed});try{
  const ctx=context(),event=freeze({kind:'ice',x:260,y:230,color:'#a1ecff'});
  for(let frame=0;frame<20;frame++)assert.equal(f.api.drawTrigger(ctx,event,{elapsedMs:200,durationMs:500}),true);
  await Promise.resolve();assert.ok(coloredPixels(ctx)>0,'Fallback must stay visible while the atlas cannot paint.');
  assert.deepEqual(f.requests,['ice.webp']);
  if(!failed)f.settle();await f.renderer.preload(['talent:ice']);
  ctx.clearRect(0,0,600,320);f.api.drawTrigger(ctx,event,{elapsedMs:200,durationMs:500});
  assert.ok(coloredPixels(ctx)>0);assert.deepEqual(f.requests,['ice.webp']);
 }finally{f.renderer.dispose();}
});

test('confirmed gravity and burn fields use their remaining lifetime and never mutate combat geometry',async()=>{
 const f=fixture();try{
  await f.renderer.preload(['talent:gravity','talent:burnLine']);
  const state=freeze({fields:[{kind:'gravity',x:400,y:130,radius:180,remaining:1.5},{kind:'burnLine',from:{x:70,y:270},to:{x:220,y:270},remaining:3.5,clock:.5,power:999}]}),before=JSON.stringify(state),ctx=context();
  assert.equal(f.api.drawFields(ctx,state),2);
  assert.ok(colors(ctx).has('160,80,120'),'Gravity must sample 500 ms into its 2 s field.');
  assert.ok(colors(ctx).has('180,40,120'),'Burn must sample 500 ms into its 4 s field.');
  assert.equal(JSON.stringify(state),before);
  ctx.clearRect(0,0,600,320);f.api.drawFields(ctx,freeze({fields:[state.fields[0]]}),{elapsedMs:500});
  assert.ok(colors(ctx).has('160,120,120'),'Online interpolation must advance from the received remaining time.');
  ctx.clearRect(0,0,600,320);assert.equal(f.api.drawFields(ctx,freeze({fields:[state.fields[0]]}),{elapsedMs:1500}),0);assert.equal(coloredPixels(ctx),0);
 }finally{f.renderer.dispose();}
});

test('expired and malformed fields never draw, queue images or touch state',async()=>{
 const f=fixture();try{
  const ctx=context(),state=freeze({fields:[{kind:'gravity',x:100,y:100,remaining:0},{kind:'gravity',x:100,y:100,remaining:NaN},{kind:'burnLine',from:{x:0,y:0},to:{x:100,y:0},remaining:-1},{kind:'burnLine',from:{x:0,y:0},to:{x:Infinity,y:0},remaining:2},{kind:'unknown',remaining:2}]});
  assert.equal(f.api.drawFields(ctx,state),0);await Promise.resolve();assert.equal(coloredPixels(ctx),0);assert.deepEqual(f.requests,[]);
 }finally{f.renderer.dispose();}
});

test('long burn segments keep a bounded number of painted flame instances at every quality',async()=>{
 const f=fixture();try{
  await f.renderer.preload(['talent:burnLine']);const state=freeze({fields:[{kind:'burnLine',from:{x:100,y:220},to:{x:3000,y:220},remaining:3.5}]});
  for(const [quality,limit]of [['desktop',12],['mobile',8],['economico',5]]){
   f.renderer.beginFrame({quality});const ctx=context(3200,300);
   assert.equal(f.api.drawFields(ctx,state,{quality}),1);
   assert.ok(f.renderer.stats().draws>0);assert.ok(f.renderer.stats().draws<=limit);
   assert.ok(ctx.getImageData(100,218,1,1).data[3]>0,'The trail must retain its original start.');
   assert.ok(ctx.getImageData(3000,218,1,1).data[3]>0,'The trail must retain its original end.');
  }
 }finally{f.renderer.dispose();}
});

test('offline Cataclysm reaches the world painter once while keeping its original lifetime',async()=>{
 const f=fixture();try{
  await f.renderer.preload(['talent:meteor']);const ctx=context(),env=gameHarness({ctx,MareExtraCombatVfx:f.api});
  vm.runInContext(gameFunction('applyUltimateActions'),env);
  const event=freeze({visualOnly:true,kind:'meteor',target:{x:300,y:220,id:'target'}}),before=JSON.stringify(event);env.applyUltimateActions([event]);
  assert.equal(env.world.fx.length,1);assert.equal(env.world.fx[0].max,.55);assert.equal(env.world.fx[0].talentVfx,'meteor');
  env.world.fx[0].life=.385;paintGameFx(env);
  assert.ok(colors(ctx).has('20,80,120'),'The real world painter must consume the new talent effect.');assert.equal(JSON.stringify(event),before);
 }finally{f.renderer.dispose();}
});

test('online talent events keep sequence dedupe and dispatch their kind into the real painter',async()=>{
 const f=fixture();try{
  await f.renderer.preload(['talent:lightning']);const ctx=context(),env=gameHarness({ctx,MareExtraCombatVfx:f.api,onlineBattleSeq:40,presentationEvents:freeze([{type:'talent',kind:'lightning',id:'target',seq:41}]),b:{seq:41}});
  const source=gameFunction('syncOnlineBattle'),start=source.indexOf('    const events=presentationEvents.filter'),end=source.indexOf('    onlineBattleSeq=b.seq;',start)+'    onlineBattleSeq=b.seq;'.length;
  assert.ok(start>=0&&end>start,'The existing online presentation sequence must be testable.');const body=source.slice(start,end);
  vm.runInContext('{'+body+'}',env);vm.runInContext('{'+body+'}',env);
  assert.equal(env.world.fx.length,1,'The same server event must not emit twice.');assert.equal(env.world.fx[0].max,.5);assert.equal(env.world.fx[0].talentVfx,'lightning');
  env.world.fx[0].life=.35;paintGameFx(env);assert.ok(colors(ctx).has('40,80,120'));
 }finally{f.renderer.dispose();}
});

for(const [name,id,withTarget]of [
 ['a target that moved after the hit','target',true],
 ['a target absent from the current and previous frame','departed',false],
 ['a defensive activation after the owner moved',null,false],
])test('the owner talent painter preserves confirmed contact coordinates for '+name,async()=>{
 const f=fixture();try{
  await f.renderer.preload(['talent:lightning']);const ctx=context();
  const event=freeze({type:'talent',kind:'lightning',id,seq:41,x:460,y:180,at:1000});
  const env=gameHarness({ctx,MareExtraCombatVfx:f.api,previous:new Map(),epoch:1200,onlineBattleSeq:40,presentationEvents:freeze([event]),b:{seq:41}});
  if(!withTarget)env.world.mobs=[];
  const source=gameFunction('syncOnlineBattle'),start=source.indexOf('    const events=presentationEvents.filter'),end=source.indexOf('    onlineBattleSeq=b.seq;',start)+'    onlineBattleSeq=b.seq;'.length;
  const body=source.slice(start,end);vm.runInContext('{'+body+'}',env);vm.runInContext('{'+body+'}',env);
  assert.equal(env.world.fx.length,1);const effect=env.world.fx[0];
  assert.deepEqual({x:effect.x,y:effect.y},{x:460,y:180},'The confirmed contact must win over the actor current position.');
  assert.equal(effect.max,.5);assert.ok(Math.abs(effect.life-.3)<1e-9,'The first received frame must already be 200 ms into the event.');
  paintGameFx(env);assert.ok(colors(ctx).has('40,80,120'),'The owner must use the same authored phase as peers at this server time.');
 }finally{f.renderer.dispose();}
});

for(const [name,epoch]of [['at its exact expiry',1500],['after delayed delivery',1800],['before its confirmed start',999]])
test('the owner cannot restart a talent effect '+name,async()=>{
 const f=fixture();try{
  const ctx=context(),env=gameHarness({ctx,MareExtraCombatVfx:f.api,previous:new Map(),epoch,onlineBattleSeq:40,
   presentationEvents:freeze([{type:'talent',kind:'lightning',id:'target',seq:41,x:460,y:180,at:1000}]),b:{seq:41}});
  const source=gameFunction('syncOnlineBattle'),start=source.indexOf('    const events=presentationEvents.filter'),end=source.indexOf('    onlineBattleSeq=b.seq;',start)+'    onlineBattleSeq=b.seq;'.length;
  vm.runInContext('{'+source.slice(start,end)+'}',env);assert.equal(env.world.fx.length,0);
  assert.equal(env.onlineBattleSeq,41,'The server sequence must still be consumed once.');
  paintGameFx(env);await Promise.resolve();assert.equal(coloredPixels(ctx),0);assert.deepEqual(f.requests,[]);
 }finally{f.renderer.dispose();}
});

for(const [name,event,previous,expected]of [
 ['retains the last known target position',{type:'talent',kind:'lightning',id:'departed',seq:41},[['departed',{id:'departed',x:420,y:180}]],{x:420,y:180}],
 ['skips a target with no known position',{type:'talent',kind:'lightning',id:'unknown',seq:41},[],null],
 ['keeps an untargeted defensive trigger on the hero',{type:'talent',kind:'energyShield',seq:41},[],{x:100,y:220}],
])test('online talent presentation '+name,async()=>{
 const f=fixture();try{
  await f.renderer.preload(['talent:'+event.kind]);
  const ctx=context(),history=new Map(previous.map(([id,actor])=>[id,freeze(actor)])),env=gameHarness({ctx,MareExtraCombatVfx:f.api,previous:history,onlineBattleSeq:40,presentationEvents:freeze([event]),b:{seq:41}});
  env.world.mobs=[];
  const source=gameFunction('syncOnlineBattle'),start=source.indexOf('    const events=presentationEvents.filter'),end=source.indexOf('    onlineBattleSeq=b.seq;',start)+'    onlineBattleSeq=b.seq;'.length;
  assert.ok(start>=0&&end>start);const body=source.slice(start,end);
  vm.runInContext('{'+body+'}',env);vm.runInContext('{'+body+'}',env);
  assert.equal(env.world.fx.length,expected?1:0,'A missing target must never redirect an offensive effect to the hero.');
  if(expected){
   const effect=env.world.fx[0];assert.deepEqual({x:effect.x,y:effect.y},expected);assert.equal(effect.talentVfx,event.kind);
   effect.life=.35;paintGameFx(env);assert.ok(coloredPixels(ctx)>0,'The retained confirmed event must reach the real painter.');
  }
  assert.equal(JSON.stringify([...history]),JSON.stringify(previous),'Presentation must leave the previous actor snapshot intact.');
 }finally{f.renderer.dispose();}
});

test('defensive activation branches dispatch short visuals without replacing their current text or mechanics',async()=>{
 const f=fixture();try{
  await f.renderer.preload(kinds.slice(3,7).map(kind=>'talent:'+kind));
  const source=gameFunction('takeDamage');
  for(const kind of ['emp','guardianAngel','immortal','energyShield']){
   const ctx=context(),texts=[],env=gameHarness({ctx,MareExtraCombatVfx:f.api,game:{talentCooldowns:{}},reaction:kind==='energyShield'?{shieldTriggered:true}:{trigger:kind},d:{maxHP:500,maxEnergy:100},MareUltimates:{internalCooldown:(_g,n)=>n},saveGame:()=>{},spawnCombatFeedback:(actor,type,amount,text)=>{if(text)texts.push(text)},onScreenMobs:()=>[]});
   const branch=kind==='energyShield'?source.split('\n').find(line=>line.trim().startsWith('if(reaction.shieldTriggered)')):source.slice(source.indexOf('    if(reaction.trigger){'),source.indexOf('    if(appliedDamage>0)'));
   vm.runInContext(branch,env);
   assert.equal(env.world.fx.length,1,kind+' must emit one activation visual.');assert.equal(env.world.fx[0].max,.5);assert.deepEqual(texts,[{energyShield:'ESCUDO DE ENERGIA',immortal:'IMORTAL',guardianAngel:'ANJO GUARDI\u00c3O',emp:'PULSO EMP'}[kind]]);
   env.world.fx[0].life=.35;paintGameFx(env);assert.ok(colors(ctx).has(`${(kinds.indexOf(kind)+1)*20},80,120`));
  }
 }finally{f.renderer.dispose();}
});

test('the field consumer advances online presentation only and stops painting outside its confirmed window',async()=>{
 const f=fixture();try{
  await f.renderer.preload(['talent:gravity']);const ctx=context(),state=freeze({fields:[{kind:'gravity',x:300,y:200,radius:180,remaining:1.5}]}),env=gameHarness({ctx,MareExtraCombatVfx:f.api,ONLINE_GAME:{}});
  env.session.talents.ultimate=state;env.session.talentVisualReceivedAt=9.5;
  vm.runInContext(gameFunction('drawTalentFields'),env);env.drawTalentFields();assert.ok(colors(ctx).has('160,120,120'));
  ctx.clearRect(0,0,600,320);env.world.time=11;env.drawTalentFields();assert.equal(coloredPixels(ctx),0);assert.equal(state.fields[0].remaining,1.5);
 }finally{f.renderer.dispose();}
});

// The public world enters battlefield for both real-time PvP maps. Keep the
// actual mode predicates: a hunt-only painter silently hides confirmed fields.
for(const [name,mapId,battle]of [
 ['God Valley','good-valley',{godValleyInstanceId:'valley-live'}],
 ['duel','dressrosa-colosseum',{duelInstanceId:'duel-live'}],
])test('confirmed talent fields paint in the active '+name+' battlefield',async()=>{
 const f=fixture();try{
  await f.renderer.preload(['talent:gravity','talent:burnLine']);
  const state=freeze({fields:[{kind:'gravity',x:400,y:130,radius:180,remaining:1.5},{kind:'burnLine',from:{x:70,y:270},to:{x:220,y:270},remaining:3.5,clock:.5,power:999}]}),before=JSON.stringify(state),ctx=context();
  const env=gameHarness({ctx,MareExtraCombatVfx:f.api,scene:'battlefield',ONLINE_GAME:{data:{online:{battle,world:{mapId}}}},mapKey:()=>mapId});
  env.session.talents.ultimate=state;env.session.talentVisualReceivedAt=10;
  for(const name of ['isGodValleyCombat','isDuelCombat','isOnlinePvpCombat','drawTalentFields'])vm.runInContext(gameFunction(name),env);
  env.drawTalentFields();
  assert.ok(colors(ctx).has('160,80,120'),'The confirmed gravity field must be visible in '+name+'.');
  assert.ok(colors(ctx).has('180,40,120'),'The confirmed orbital burn field must be visible in '+name+'.');
  assert.equal(JSON.stringify(state),before,'Painting cannot change the server field or damage.');
  ctx.clearRect(0,0,600,320);env.world.time=14;env.drawTalentFields();assert.equal(coloredPixels(ctx),0,'Expired PvP fields must stop drawing.');
 }finally{f.renderer.dispose();}
});

test('talent fields stay hidden in the lobby, an inactive battlefield and without a session',async()=>{
 const f=fixture();try{
  await f.renderer.preload(['talent:gravity']);
  for(const setup of [
   {scene:'lobby',mapId:'lobby',battle:{}},
   {scene:'lobby',mapId:'dressrosa-colosseum',battle:{duelInstanceId:'stale-duel'}},
   {scene:'battlefield',mapId:'good-valley',battle:{}},
   {scene:'battlefield',mapId:'dressrosa-colosseum',battle:{}},
   {scene:'battlefield',mapId:'good-valley',battle:{godValleyInstanceId:'valley-live'},noSession:true},
  ]){
   const ctx=context(),env=gameHarness({ctx,MareExtraCombatVfx:f.api,scene:setup.scene,ONLINE_GAME:{data:{online:{battle:setup.battle,world:{mapId:setup.mapId}}}},mapKey:()=>setup.mapId});
   env.session.talents.ultimate=freeze({fields:[{kind:'gravity',x:300,y:200,radius:180,remaining:1.5}]});
   if(setup.noSession)env.session=null;
   for(const name of ['isGodValleyCombat','isDuelCombat','isOnlinePvpCombat','drawTalentFields'])vm.runInContext(gameFunction(name),env);
   env.drawTalentFields();assert.equal(coloredPixels(ctx),0,JSON.stringify(setup));
  }
 }finally{f.renderer.dispose();}
});
