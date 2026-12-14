'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createCanvas}=require('@napi-rs/canvas'),Remake=require('../skill-remake-runtime.js');
const root=path.resolve(__dirname,'..'),kinds=['meteor','lightning','ice','emp','guardianAngel','immortal','energyShield','gravity','burnLine'];
const freeze=value=>{if(value&&typeof value==='object'){Object.freeze(value);Object.values(value).forEach(freeze);}return value;};
function fixture(){
 const clips={},bindings={},images={},requests=[];
 for(const [index,kind]of kinds.entries()){
  const image=createCanvas(8,2),ctx=image.getContext('2d');
  for(let frame=0;frame<4;frame++){ctx.fillStyle=`rgb(${(index+1)*20},${(frame+1)*40},120)`;ctx.fillRect(frame*2,0,2,2);}
  images[kind+'.webp']=image;bindings['talent:'+kind]=kind;
  clips[kind]={image:kind+'.webp',sheet:[8,2],canvas:[2,2],anchor:[1,2],frames:Array.from({length:4},(_,i)=>({x:i*2,y:0,w:2,h:2,durationMs:100}))};
 }
 const renderer=Remake.createRenderer({loadImage:async file=>{requests.push(file);return images[file];}});
 const env=vm.createContext({MareSkillRemake:renderer,MARE_EXTRA_COMBAT_VFX_MANIFEST:{version:1,clips,bindings}});
 vm.runInContext(fs.readFileSync(path.join(root,'extra-combat-vfx.js'),'utf8'),env);
 return {api:env.MareExtraCombatVfx,renderer,requests};
}
const surface=()=>createCanvas(600,340).getContext('2d');
function colorCount(ctx,r,g,b){const d=ctx.getImageData(0,0,ctx.canvas.width,ctx.canvas.height).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i]===r&&d[i+1]===g&&d[i+2]===b&&d[i+3])n++;return n;}
function pixelCount(ctx){const d=ctx.getImageData(0,0,ctx.canvas.width,ctx.canvas.height).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i])n++;return n;}
const event=(kind='emp',seq=1)=>({seq,kind,x:300,y:240,at:1000,durationMs:500});
const projection=(events=[],fields=[])=>({version:1,at:1200,events,fields});
function painter(f){assert.equal(typeof f.api.drawPresentation,'function','The public talent projection must reach the real extra-effects painter.');return f.api.drawPresentation;}

test('a public trigger uses its confirmed time and position, with one paint per sequence',async()=>{
 const f=fixture();try{
  const draw=painter(f);await f.renderer.preload(['talent:emp']);
  const data=freeze(projection([event(),event(),{...event('emp',2),at:1500}])),before=JSON.stringify(data),ctx=surface();
  f.renderer.beginFrame();assert.equal(draw(ctx,data,1200,{layer:'front'}),1);
  assert.equal(f.renderer.stats().draws,1,'Duplicated network records must not double the visual.');
  assert.ok(colorCount(ctx,80,80,120)>0,'200 ms into 500 ms must sample the second authored frame.');
  assert.ok(ctx.getImageData(300,230,1,1).data[3]>0,'The effect must use the confirmed event point.');
  assert.equal(JSON.stringify(data),before);
 }finally{f.renderer.dispose();}
});

test('repeated, rewound and expired public trigger samples never restart or advance the event',async()=>{
 const f=fixture();try{
  const draw=painter(f);await f.renderer.preload(['talent:immortal']);
  const data=freeze(projection([event('immortal')])),ctx=surface(),render=time=>{ctx.clearRect(0,0,600,340);draw(ctx,data,time,{layer:'front'});return Buffer.from(ctx.getImageData(0,0,600,340).data);};
  const first=render(1200);assert.ok(pixelCount(ctx)>0);assert.deepEqual(render(1200),first);
  assert.notDeepEqual(render(1400),first);render(1500);assert.equal(pixelCount(ctx),0);
  render(999);assert.equal(pixelCount(ctx),0);assert.deepEqual(render(1200),first);
 }finally{f.renderer.dispose();}
});

test('public fields keep their authoritative start, expiry and geometry on the back layer',async()=>{
 const f=fixture();try{
  const draw=painter(f);await f.renderer.preload(['talent:gravity','talent:burnLine']);
  const fields=[{id:'gravity:4',kind:'gravity',x:450,y:160,startedAt:1000,until:3000},
   {id:'burnLine:5',kind:'burnLine',from:{x:60,y:280},to:{x:180,y:280},startedAt:1000,until:5000}];
  const data=freeze(projection([],[...fields,fields[0]])),before=JSON.stringify(data),ctx=surface();
  assert.equal(draw(ctx,data,1500,{layer:'front'}),0);assert.equal(pixelCount(ctx),0);
  assert.equal(draw(ctx,data,1500,{layer:'back'}),2);
  assert.ok(colorCount(ctx,160,80,120)>0);assert.ok(colorCount(ctx,180,40,120)>0);
  ctx.clearRect(0,0,600,340);assert.equal(draw(ctx,data,999,{layer:'back'}),0);assert.equal(pixelCount(ctx),0);
  assert.equal(draw(ctx,data,3000,{layer:'back'}),1);assert.equal(colorCount(ctx,160,40,120),0);
  ctx.clearRect(0,0,600,340);assert.equal(draw(ctx,data,5000,{layer:'back'}),0);assert.equal(pixelCount(ctx),0);
  assert.equal(JSON.stringify(data),before);
 }finally{f.renderer.dispose();}
});

test('malformed public projections cannot paint, request assets or invent defensive locations',async()=>{
 const f=fixture();try{
  const draw=painter(f),ctx=surface();
  for(const data of [null,{version:2,at:0,events:[event()]},projection([
   {...event(),x:NaN},{...event(),at:Infinity},{...event(),durationMs:0},{...event(),seq:null},{...event('unknown')},
  ],[{id:'x',kind:'gravity',x:300,y:240,startedAt:1000,until:1000},{id:'y',kind:'burnLine',from:{x:0,y:0},to:{x:Infinity,y:0},startedAt:1000,until:5000}])]){
   assert.equal(draw(ctx,freeze(data),1200,{layer:'front'}),0);assert.equal(draw(ctx,data,1200,{layer:'back'}),0);
  }
  assert.equal(draw(ctx,projection([event()]),NaN,{layer:'front'}),0);
  await Promise.resolve();assert.equal(pixelCount(ctx),0);assert.deepEqual(f.requests,[]);
 }finally{f.renderer.dispose();}
});

test('a network history remains bounded and ignores repeated field ids',async()=>{
 const f=fixture();try{
  const draw=painter(f);await f.renderer.preload(['talent:ice']);const ctx=surface();
  const data=freeze(projection(Array.from({length:80},(_,i)=>event('ice',i+1))));
  f.renderer.beginFrame();assert.equal(draw(ctx,data,1200,{layer:'front'}),16);assert.equal(f.renderer.stats().draws,16);
 }finally{f.renderer.dispose();}
});

function gameFunction(name){const source=fs.readFileSync(path.join(root,'game.js'),'utf8'),start=source.indexOf('  function '+name+'('),end=source.indexOf('\n  function ',start+1);assert.ok(start>=0,'Missing world consumer '+name);return source.slice(start,end<0?undefined:end);}
test('world peers in live combat paint confirmed talents on their sampled clock and exclude the owner',async()=>{
 const f=fixture();try{
  await f.renderer.preload(['talent:energyShield']);const ctx=surface(),data=freeze(projection([event('energyShield')]));
  const env=vm.createContext({ctx,scene:'battlefield',session:{},ONLINE_GAME:{data:{character:{id:'self'}}},MareExtraCombatVfx:f.api,reducedFX:false,W:600,isOnlinePvpCombat:()=>true});
  vm.runInContext(gameFunction('drawSharedTalentEffects'),env);
  const peers=freeze([{id:'peer',talentVisual:data,talentVisualTime:1200},{id:'self',talentVisual:data,talentVisualTime:1200}]);
  f.renderer.beginFrame();env.drawSharedTalentEffects(peers,'front');assert.equal(f.renderer.stats().draws,1);assert.ok(colorCount(ctx,140,80,120)>0);
  ctx.clearRect(0,0,600,340);env.scene='lobby';env.drawSharedTalentEffects(peers,'front');assert.equal(pixelCount(ctx),0);
  env.scene='battlefield';env.drawSharedTalentEffects([{...peers[0],talentVisualTime:1500}],'front');assert.equal(pixelCount(ctx),0);
 }finally{f.renderer.dispose();}
});

test('the Coliseu viewer paints public talents on replay time while paused and after seeking backwards',async()=>{
 const f=fixture(),prior=global.MareExtraCombatVfx;let viewer;try{
  await f.renderer.preload(['talent:emp','talent:gravity']);global.MareExtraCombatVfx=f.api;
  const A=require('../coliseu-arena.js'),data=projection([event()],[{id:'gravity:2',kind:'gravity',x:180,y:220,startedAt:1000,until:3000}]);
  const actor=(id,x,visual)=>({id,hp:100,maxHP:100,hero:{x,y:240},...(visual?{talentVisual:visual}:{})});
  const replay=freeze({id:'talents',mapId:'dressrosa-colosseum',startedAt:'2026-12-11T12:00:00.000Z',durationMs:4000,actors:[{id:'a'},{id:'b'}],frames:[
   {atMs:0,actors:[actor('a',180),actor('b',380)]},
   {atMs:1000,actors:[actor('a',180,data),actor('b',380)]},
   {atMs:4000,actors:[actor('a',180),actor('b',380)]}
  ]}),before=JSON.stringify(replay),canvas=createCanvas(600,340),ctx=canvas.getContext('2d'),stage={prepare:async()=>{},ground(){},props:()=>[]};
  viewer=A.create({canvas,document:{hidden:false},loadMap:async()=>({layout:{width:600,height:340},createRenderer:()=>stage}),drawActor:()=>true});
  await viewer.load(replay);viewer.seek(1200);assert.ok(colorCount(ctx,80,80,120)>0,'Replay clock must be relative, without the live epoch offset.');
  const first=Buffer.from(ctx.getImageData(0,0,600,340).data);viewer.pause();assert.deepEqual(Buffer.from(ctx.getImageData(0,0,600,340).data),first);
  viewer.seek(3200);assert.equal(colorCount(ctx,80,80,120),0);assert.equal(colorCount(ctx,160,80,120),0);
  viewer.seek(1200);assert.deepEqual(Buffer.from(ctx.getImageData(0,0,600,340).data),first);assert.equal(JSON.stringify(replay),before);
 }finally{viewer?.dispose();global.MareExtraCombatVfx=prior;f.renderer.dispose();}
});

test('war actors preserve the buffered talent clock and the renderer uses it for both effect layers',async()=>{
 const f=fixture(),prior=global.MareExtraCombatVfx;let view;try{
  await f.renderer.preload(['talent:emp','talent:gravity']);global.MareExtraCombatVfx=f.api;
  const P=require('../kingdom-war-presentation.js'),UI=require('../apps/account-client/game-ui.js'),actors=P.createActors({ui:UI});
  const data=freeze(projection([event()],[{id:'gravity:2',kind:'gravity',x:180,y:220,startedAt:1000,until:3000}]));
  const arena=freeze({id:'war',mapId:'test',serverNow:new Date(1200).toISOString(),actors:[{id:'a',hp:100,hero:{x:180,y:240},attackPoses:[],talentVisual:data}]}),before=JSON.stringify(arena);
  actors.update(arena,200,1200);const sampled=actors.sample(200);assert.equal(sampled[0].talentVisualTime,1200);
  const ctx=surface(),stage={map:{width:600,height:340},state:()=> 'ready',ground(){},props:[]};view=P.create({getStage:()=>stage});
  view.draw(ctx,{...arena,actors:sampled},9,{drawActor:()=>true});assert.ok(colorCount(ctx,80,80,120)>0,'The talent must share the buffered actor clock, not the ambient seconds argument.');assert.ok(colorCount(ctx,160,40,120)>0);
  ctx.clearRect(0,0,600,340);view.draw(ctx,{...arena,actors:[{...sampled[0],talentVisualTime:5000}]},1.2,{drawActor:()=>true});assert.equal(colorCount(ctx,80,80,120),0);
  assert.equal(JSON.stringify(arena),before);
 }finally{view?.dispose();global.MareExtraCombatVfx=prior;f.renderer.dispose();}
});

test('the server projection feeds identical pixels to live and replay consumers without exposing or changing combat state',async()=>{
 const f=fixture();try{
  const Visuals=require('../talent-visuals.cjs'),Runtime=require('../talent-runtime.cjs'),epoch=Date.parse('2026-12-11T12:00:00Z');
  const battle={area:'dressrosa-colosseum',hp:100,seq:0,peerPoseFloor:0,mobs:[],damage:9999,talentCooldowns:{private:99}};
  for(const [index,kind]of kinds.slice(0,7).entries()){
   battle.seq++;Visuals.record(battle,{seq:battle.seq,type:'talent',kind,x:80+index*65,y:240,at:epoch+1000,power:9999});
  }
  const rt=Runtime.load(battle);rt.ultimate.fields=[
   {kind:'gravity',x:420,y:300,remaining:2,radius:180,power:9999},
   {kind:'burnLine',from:{x:40,y:320},to:{x:180,y:320},remaining:4,power:9999}
  ];Runtime.save(battle,rt);
  for(const field of rt.ultimate.fields){battle.seq++;Visuals.recordFields(battle,[field],epoch+1000);}
  freeze(battle);const before=JSON.stringify(battle),live=freeze(Visuals.view(battle,epoch+1200)),replay=freeze(Visuals.view(battle,epoch+1200,{offset:epoch}));
  assert.equal(live.events.length,7);assert.equal(live.fields.length,2);assert.equal(JSON.stringify(live).includes('power'),false);assert.equal(JSON.stringify(live).includes('talentCooldowns'),false);
  await f.renderer.preload(kinds.map(kind=>'talent:'+kind));
  const a=surface(),b=surface();for(const layer of ['back','front']){
   f.api.drawPresentation(a,live,epoch+1200,{layer});f.api.drawPresentation(b,replay,1200,{layer});
  }
  assert.ok(pixelCount(a)>0);assert.deepEqual(Buffer.from(a.getImageData(0,0,600,340).data),Buffer.from(b.getImageData(0,0,600,340).data));
  assert.equal(JSON.stringify(battle),before);
 }finally{f.renderer.dispose();}
});
