'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createCanvas}=require('@napi-rs/canvas');
const remake=require('../skill-remake-runtime.js');
// Old DOM image downloads remain unavailable. The real new renderer must supply
// the pixels, so a skipped adapter or an accidental legacy fallback fails.
global.Image=class{constructor(){this.complete=false;this.naturalWidth=0;this.naturalHeight=0;}};
const cases=[
 ['combat:explosion','combat-vfx.js',(api,c)=>api.draw(c,'explosion',128,128,65,{width:32})],
 ['rank-c:heal','rank-c-system.js',(api,c)=>api.draw(c,'heal',128,128,65,{width:32,loop:false})],
 ['rank-b:slime','rank-b-system.js',(api,c)=>api.draw(c,'slime',128,128,65,{width:32,loop:true})],
 ['rank-c-expansion:breath','rank-c-expansion.js',(api,c)=>api.drawEffect(c,'breath',128,128,65,{width:32,mode:'flight'})],
 ['jiki:rocket:flight','jiki-system.js',(api,c)=>api.draw(c,'rocket',128,128,65,{width:32,phase:'flight'})],
 ['hoya:buff','hoya-system.js',(api,c)=>api.drawEffect(c,'buff',128,128,65,{width:32})],
 ['wolf:bleed','wolf-system.js',(api,c)=>api.drawEffect(c,'bleed',128,128,65)],
 ['doru:1:flight','doru-system.js',(api,c)=>api.draw(c,{key:'1',phase:'flight',elapsed:65,x:128,y:128,dx:1,dy:0})],
 ['supa:slash','supa-art.js',(api,c)=>api.draw(c,new global.Image(),'slash',128,128,65,{scale:1})],
 ['zoan:bite','zoan-art.js',(api,c)=>api.drawRework(c,'bite',128,128,.065)],
];
for(const [binding,file,draw]of cases)test(binding+' uses the new elapsed-time atlas before loading its old art',async()=>{
 const image=createCanvas(8,2),paint=image.getContext('2d');
 for(let i=0;i<4;i++){paint.fillStyle=`rgb(${50+i*40},80,100)`;paint.fillRect(i*2,0,2,2);}
 const clip={image:'test.webp',sheet:[8,2],canvas:[2,2],anchor:[1,1],frames:Array.from({length:4},(_,i)=>({x:i*2,y:0,w:2,h:2,durationMs:20}))};
 const renderer=remake.createRenderer({manifest:{version:1,clips:{clip},bindings:{[binding]:'clip'}},loadImage:async()=>image});
 global.MareSkillRemake=renderer;await renderer.preload([binding]);
 const api=require('../'+file),c=createCanvas(256,256).getContext('2d');
 assert.equal(draw(api,c),true,'The new atlas must handle the current draw call.');
 const pixels=c.getImageData(0,0,256,256).data;
 let found=false;for(let i=0;i<pixels.length;i+=4)if([50,90,130,170].includes(pixels[i])&&pixels[i+1]===80&&pixels[i+2]===100&&pixels[i+3]){found=true;break;}
 assert.equal(found,true,'The real atlas pixels must replace the unavailable old art.');
 renderer.dispose();
});

test('a selected fruit warms its known WebP bindings without a parallel legacy PNG preload',async()=>{
 const api=require('../rank-b-system.js'),paths=[],image=createCanvas(2,2);
 global.Image=class{constructor(){this.complete=false;this.naturalWidth=0;}set src(path){paths.push(path);}};
 const clip={image:'fruit.webp',sheet:[2,2],canvas:[2,2],anchor:[1,1],frames:[{x:0,y:0,w:2,h:2,durationMs:100}]};
 const bindings=Object.fromEntries(Object.keys(api.effects).map(key=>['rank-b:'+key,'clip']));
 const renderer=remake.createRenderer({manifest:{version:1,clips:{clip},bindings},loadImage:async()=>image});global.MareSkillRemake=renderer;
 await api.preload();assert.deepEqual(paths,[],'Known new atlases must not trigger the original image preloader.');
 assert.equal(renderer.stats().cachedImages,1);renderer.dispose();
});

test('Hibashira samples continuous time between old frame boundaries without changing its job',async()=>{
 const image=createCanvas(64,2),c0=image.getContext('2d');
 for(let i=0;i<32;i++){c0.fillStyle=`rgb(${i+1},80,140)`;c0.fillRect(i*2,0,2,2);}
 const clip={image:'tornado.webp',sheet:[64,2],canvas:[2,2],anchor:[1,2],frames:Array.from({length:32},(_,i)=>({x:i*2,y:0,w:2,h:2,durationMs:20})),phases:{intro:{start:0,end:8},sustain:{start:8,end:24},outro:{start:24,end:32}}};
 const renderer=remake.createRenderer({manifest:{version:1,clips:{clip},bindings:{'rank-s:pillar':'clip'}},loadImage:async()=>image});global.MareSkillRemake=renderer;await renderer.preload(['rank-s:pillar']);
 const art=require('../rank-s-system.js'),job={id:1,kind:'pillar',started:0,duration:7,until:7,x:128,y:220,origin:{x:128,y:220},direction:[1,0]},state={time:0,jobs:[job],burns:[]};
 const before=JSON.stringify(state),ctx=createCanvas(256,256).getContext('2d');
 for(const [seconds,expected]of [[.04,3],[.065,4]]){
  ctx.clearRect(0,0,256,256);art.draw(ctx,state,seconds,[],'back',{x:128,y:220});
  const pixels=ctx.getImageData(0,0,256,256).data;let found=false;
  for(let i=0;i<pixels.length;i+=4)if(pixels[i]===expected&&pixels[i+1]===80&&pixels[i+2]===140&&pixels[i+3]){found=true;break;}
  assert.equal(found,true,'Both timestamps have legacy frame zero but different new poses.');
 }
 assert.equal(JSON.stringify(state),before);renderer.dispose();
});

test('Rank A expansion draws a distinct Hydra atlas without modifying target or cast state',async()=>{
 const image=createCanvas(2,2);image.getContext('2d').fillStyle='#32508c';image.getContext('2d').fillRect(0,0,2,2);
 const clip={image:'hydra.webp',sheet:[2,2],canvas:[2,2],anchor:[1,1],frames:[{x:0,y:0,w:2,h:2,durationMs:1000}]};
 const renderer=remake.createRenderer({manifest:{version:1,clips:{clip},bindings:{'paramecia:doku:hydra':'clip'}},loadImage:async()=>image});global.MareSkillRemake=renderer;await renderer.preload(['paramecia:doku:hydra']);
 const art=require('../rank-a-system.js'),state={room:null,jobs:[],trails:[],expansion:{jobs:[{id:1,kind:'hydra',started:0,duration:1.427,targetId:'target',direction:[1,0],origin:{x:40,y:180}}],dots:[],fields:[],dome:null}},targets=[{id:'target',x:180,y:180,hp:100,alive:true}];
 const snapshot=JSON.stringify({state,targets}),ctx=createCanvas(256,256).getContext('2d');art.draw(ctx,state,.2,targets,'back',{x:40,y:180});
 const pixels=ctx.getImageData(0,0,256,256).data;let found=false;for(let i=0;i<pixels.length;i+=4)if(pixels[i]===50&&pixels[i+1]===80&&pixels[i+2]===140&&pixels[i+3]){found=true;break;}
 assert.equal(found,true);assert.equal(JSON.stringify({state,targets}),snapshot);renderer.dispose();
});

async function paintedRenderer(bindings){
 const image=createCanvas(64,2),c=image.getContext('2d');
 for(let i=0;i<32;i++){c.fillStyle=`rgb(${i*7+1},80,140)`;c.fillRect(i*2,0,2,2);}
 const clip={image:'adapter.webp',sheet:[64,2],canvas:[2,2],anchor:[1,1],frames:Array.from({length:32},(_,i)=>({x:i*2,y:0,w:2,h:2,durationMs:20}))};
 const renderer=remake.createRenderer({manifest:{version:1,clips:{clip},bindings:Object.fromEntries(bindings.map(id=>[id,'clip']))},loadImage:async()=>image});
 await renderer.preload(bindings);return renderer;
}
const pixelCount=c=>c.getImageData(0,0,c.canvas.width,c.canvas.height).data.filter((v,i)=>i%4===3&&v).length;

test('Haki uses selected new overlays without opening either old PNG atlas',async()=>{
 const vm=require('node:vm'),fs=require('node:fs'),paths=[];
 const renderer=await paintedRenderer(['haki:armament-south','haki:focus-south']);
 const env=vm.createContext({MareSkillRemake:renderer,fetch:async()=>({ok:true,json:async()=>({})}),Image:class{set src(path){paths.push(path);}},document:{createElement:()=>createCanvas(1,1)}});
 vm.runInContext(fs.readFileSync(require.resolve('../haki-art.js'),'utf8'),env);
 const c=createCanvas(256,256).getContext('2d'),hero={x:128,y:180,direction:'south'},rt={active:'armament'};
 env.MareHakiArt.draw(c,rt,hero,.065,false);assert.ok(pixelCount(c)>0);assert.deepEqual(paths,[]);assert.deepEqual(rt,{active:'armament'});
 c.clearRect(0,0,256,256);env.MareHakiArt.draw(c,{active:'observation',eyeFX:.2},{...hero,direction:'north'},0,false);assert.equal(pixelCount(c),0,'Observation must keep its blind side.');renderer.dispose();
});

test('Zoan transition selects the separate Phoenix cover and avoids a generic PNG preload',async()=>{
 const vm=require('node:vm'),fs=require('node:fs'),paths=[];const renderer=await paintedRenderer(['zoan-transition:phoenix']);
 const env=vm.createContext({MareSkillRemake:renderer,Image:class{set src(path){paths.push(path);}}});
 for(const file of ['zoan-transition-data.js','zoan-transition.js'])vm.runInContext(fs.readFileSync(require.resolve('../'+file),'utf8'),env);
 const c=createCanvas(256,256).getContext('2d'),state={effect:{started:0,from:'human',to:'akuma_tori_phoenix',width:100,height:100}},before=JSON.stringify(state);
 assert.equal(env.MareZoanTransition.draw(c,state,128,180,.1),true);assert.ok(pixelCount(c)>0);assert.deepEqual(paths,[]);assert.equal(JSON.stringify(state),before);renderer.dispose();
});

test('peer Supa draws the new shield even when no legacy image exists',async()=>{
 const renderer=await paintedRenderer(['supa:shield']);global.MareSkillRemake=renderer;global.MareSupaArt=require('../supa-art.js');
 const api=require('../peer-fruit-art.js'),c=createCanvas(256,256).getContext('2d');
 const visual={fruitId:'akuma_supa_supa',now:.2,effects:{buffs:[{kind:'supa',started:0,until:2}]}},hero={x:128,y:180,hp:100};
 assert.equal(api.draw(c,visual,hero,[],'back'),true);assert.ok(pixelCount(c)>0);renderer.dispose();
});

test('weapon tinting does not quantize a new atlas through the old frame cache',async()=>{
 const renderer=await paintedRenderer(['combat:sword']);global.MareSkillRemake=renderer;global.document={createElement:()=>createCanvas(1,1)};
 global.MareCombatVfx=require('../combat-vfx.js');const api=require('../class-weapon-vfx.js'),c=createCanvas(256,256).getContext('2d');
 const legacy=global.MareCombatVfx;assert.equal(legacy.frame('sword',5),legacy.frame('sword',25));
 api.hit(c,'coral-impact','sword',128,128,5,{width:128});const first=Buffer.from(c.getImageData(80,80,96,96).data);
 c.clearRect(0,0,256,256);api.hit(c,'coral-impact','sword',128,128,25,{width:128});const second=Buffer.from(c.getImageData(80,80,96,96).data);
 assert.ok(pixelCount(c)>0);assert.notDeepEqual(first,second,'Continuous new poses must not reuse a cached old-index tile.');renderer.dispose();
});

test('generic combat readiness and preload request WebP without warming a parallel source PNG',async()=>{
 const paths=[],image=createCanvas(2,2),api=require('../combat-vfx.js');global.Image=class{set src(path){paths.push(path);}};
 const clip={image:'combat.webp',sheet:[2,2],canvas:[2,2],anchor:[1,1],frames:[{x:0,y:0,w:2,h:2,durationMs:100}]};
 const renderer=remake.createRenderer({manifest:{version:1,clips:{clip},bindings:{'combat:punch':'clip'}},loadImage:async()=>image});global.MareSkillRemake=renderer;
 assert.equal(api.ready('punch'),false);await api.preload(['punch']);assert.equal(api.ready('punch'),true);assert.deepEqual(paths,[]);renderer.dispose();
});

test('healing tide becomes ready with only the two facing layers inside its image budget',async()=>{
 const api=require('../combat-vfx.js'),paths=[],clips={},bindings={},image=createCanvas(2,2);
 image.getContext('2d').fillRect(0,0,2,2);
 for(const direction of ['south','north','west'])for(const layer of ['back','front']){
  const id='tide:'+direction+'-'+layer;bindings[id]=id;
  clips[id]={image:id+'.webp',sheet:[2,2],canvas:[2,2],anchor:[1,1],frames:[{x:0,y:0,w:2,h:2,durationMs:800}]};
 }
 const renderer=remake.createRenderer({maxDecodedBytes:32,manifest:{version:1,clips,bindings},loadImage:async path=>{paths.push(path);return image;}});
 global.MareSkillRemake=renderer;
 try{
  for(const direction of ['right','north','south']){
   renderer.beginFrame();assert.equal(api.ready('mareRestauradora',direction),false);
   await api.preload(['mareRestauradora'],direction);
   assert.equal(api.ready('mareRestauradora',direction),true,'Unseen facings must not prevent the visible cast from starting.');
   const expected=api.tideBindings(direction).map(id=>id+'.webp');
   assert.deepEqual(paths.splice(0),expected,'A direction change loads only its visible back and front.');
   const c=createCanvas(32,32).getContext('2d');assert.equal(api.drawTide(c,{x:16,y:16,direction},200),true);assert.ok(pixelCount(c)>0);
   assert.equal(renderer.stats().decodedBytes,32);
  }
 }finally{renderer.dispose();}
});

test('Haki preload keeps only the active facing in a one-atlas budget',async()=>{
 const vm=require('node:vm'),fs=require('node:fs'),paths=[],legacy=[],clips={},bindings={},image=createCanvas(2,2);
 image.getContext('2d').fillRect(0,0,2,2);
 for(const direction of ['south','north','west']){
  const id='haki:armament-'+direction;bindings[id]=id;
  clips[id]={image:id+'.webp',sheet:[2,2],canvas:[2,2],anchor:[1,1],frames:[{x:0,y:0,w:2,h:2,durationMs:1200}]};
 }
 const renderer=remake.createRenderer({maxDecodedBytes:16,manifest:{version:1,clips,bindings},loadImage:async path=>{paths.push(path);return image;}});
 const env=vm.createContext({MareSkillRemake:renderer,fetch:async()=>({ok:true,json:async()=>({})}),Image:class{set src(path){legacy.push(path);}}});
 vm.runInContext(fs.readFileSync(require.resolve('../haki-art.js'),'utf8'),env);
 try{
  for(const [direction,clipDirection]of [['right','west'],['north','north'],['front','south']]){
   renderer.beginFrame();await env.MareHakiArt.preload('armament',direction);
   assert.deepEqual(paths.splice(0),['haki:armament-'+clipDirection+'.webp']);
   assert.equal(renderer.ready('haki:armament-'+clipDirection),true);
   const c=createCanvas(32,32).getContext('2d');env.MareHakiArt.draw(c,{active:'armament'},{x:16,y:16,direction},.4,false);assert.ok(pixelCount(c)>0);
   assert.equal(renderer.stats().decodedBytes,16);assert.deepEqual(legacy,[]);
  }
 }finally{renderer.dispose();}
});

test('a frozen combat pose preserves the requested frame instead of jumping to the final dissolve',async()=>{
 const api=require('../combat-vfx.js'),oldFrames=api.data.effects.punch.frames,count=oldFrames.length*2;
 const image=createCanvas(count*2,2),paint=image.getContext('2d');
 const frames=Array.from({length:count},(_,i)=>{
  paint.fillStyle=`rgb(${i+1},80,140)`;paint.fillRect(i*2,0,2,2);
  return {x:i*2,y:0,w:2,h:2,durationMs:oldFrames[Math.floor(i/2)].duration/2};
 });
 const clip={image:'frozen.webp',sheet:[count*2,2],canvas:[2,2],anchor:[1,1],frames};
 const renderer=remake.createRenderer({manifest:{version:1,clips:{clip},bindings:{'combat:punch':'clip'}},loadImage:async()=>image});
 global.MareSkillRemake=renderer;await renderer.preload(['combat:punch']);const c=createCanvas(32,32).getContext('2d');
 try{
  for(const index of [0,3,oldFrames.length-1])for(const elapsed of [0,10000]){
   c.clearRect(0,0,32,32);api.draw(c,'punch',16,16,elapsed,{width:8,staticFrame:index});
   assert.equal(c.getImageData(16,16,1,1).data[0],index*2+1,'The caller chooses the frozen pose on its existing timeline.');
  }
 }finally{renderer.dispose();}
});

function gameFunction(name,scope){
 const fs=require('node:fs'),vm=require('node:vm'),source=fs.readFileSync(require.resolve('../game.js'),'utf8');
 const start=source.indexOf('  function '+name+'('),end=source.indexOf('\n  }',start)+4;assert.ok(start>=0&&end>start);vm.runInNewContext(source.slice(start,end),scope);return scope[name];
}

test('local tide presentation starts and resumes using the actor facing without changing its cast lifetime',async()=>{
 const api=require('../combat-vfx.js'),clips={},bindings={},image=createCanvas(2,2),hero={x:128,y:200,direction:'right',hp:100};
 for(const direction of ['south','north','west'])for(const layer of ['back','front']){
  const id='tide:'+direction+'-'+layer;bindings[id]=id;
  clips[id]={image:id+'.webp',sheet:[2,2],canvas:[2,2],anchor:[1,1],frames:[{x:0,y:0,w:2,h:2,durationMs:800}]};
 }
 const renderer=remake.createRenderer({maxDecodedBytes:32,manifest:{version:1,clips,bindings},loadImage:async()=>image});global.MareSkillRemake=renderer;
 const scope={MareCombatVfx:api,world:{time:12,hero},session:{},game:{zoanTransformed:true},isNekoForm:()=>false,combatChest:actor=>({x:actor.x,y:actor.y-32})};
 const emit=gameFunction('emitCombatVfx',scope),step=gameFunction('stepCombatVfx',scope),before=JSON.stringify(hero);
 try{
  await api.preload(['mareRestauradora'],'right');emit('mareRestauradora',hero);
  const cast=scope.session.combatHits[0];assert.equal(cast.started,12);assert.equal(cast.lifeMs,800);
  cast.started=null;hero.direction='north';renderer.beginFrame();await api.preload(['mareRestauradora'],'north');scope.world.time=12.1;step(0);
  assert.equal(cast.started,12.1,'A waiting presentation must use the actor current direction too.');assert.equal(cast.lifeMs,800);
  assert.equal(JSON.stringify({...hero,direction:'right'}),before);
 }finally{renderer.dispose();}
});

test('class rebrand samples the remake before touching legacy atlases and respects its existing cast rate',async()=>{
 const renderer=await paintedRenderer(['class:corteMare']);const scope={MareSkillRemake:renderer,MareCombatVfx:require('../combat-vfx.js'),classSkillArtImages:new Map(),classSkillArtClips:new Map()};
 const draw=gameFunction('drawClassSkillArt',scope),c=createCanvas(256,256).getContext('2d');
 assert.equal(draw(c,'corteMare',128,128,100*8.4,8.4,{width:96}),true);assert.ok(pixelCount(c)>0);renderer.dispose();
});

test('healing tide wraps its two new body layers at the original 800 ms lifetime',async()=>{
 const renderer=await paintedRenderer(['tide:west-back','tide:west-front']),hero={x:128,y:200,direction:'right'};
 const scope={MareSkillRemake:renderer,world:{hero,time:.2},session:{combatHits:[{kind:'mareRestauradora',actor:hero,started:0}]},healingTideArt:{manifest:null,images:new Map()}};
 const state=gameFunction('healingTideState',scope)();assert.ok(state,'The new layers must work without loading the old tide manifest.');
 const draw=gameFunction('drawHealingTide',scope),c=createCanvas(256,256).getContext('2d');draw(c,state,0,hero.x,hero.y,107);assert.ok(pixelCount(c)>0);
 c.clearRect(0,0,256,256);scope.world.time=.801;draw(c,state,1,hero.x,hero.y,107);assert.equal(pixelCount(c),0);renderer.dispose();
});

test('generic fruit bursts keep continuous age instead of passing an old frame number',async()=>{
 const renderer=await paintedRenderer(['fruit:akuma_beri_beri']);
 const scope={MareSkillRemake:renderer,MareAkuma:{byId:()=>({skill_frames:18,skill_fps:12,skill_render_size:128})},FRUIT_VFX_FPS:12,fruitEffectImage(){throw Error('Legacy atlas must remain cold');}};
 gameFunction('drawFruitFrame',scope);const draw=gameFunction('drawFruitBurst',scope),c=createCanvas(256,256).getContext('2d');
 draw(c,128,128,'akuma_beri_beri',.04);const first=Buffer.from(c.getImageData(64,64,128,128).data);
 c.clearRect(0,0,256,256);draw(c,128,128,'akuma_beri_beri',.065);const next=Buffer.from(c.getImageData(64,64,128,128).data);
 assert.ok(pixelCount(c)>0);assert.notDeepEqual(first,next);renderer.dispose();
});

test('a cold Beri peer atlas keeps its native body while the new image loads',async()=>{
 let resolve;const clip={image:'beri.webp',sheet:[2,2],canvas:[2,2],anchor:[1,1],frames:[{x:0,y:0,w:2,h:2,durationMs:100}]};
 const renderer=remake.createRenderer({manifest:{version:1,clips:{clip},bindings:{'fruit:akuma_beri_beri':'clip'}},loadImage:()=>new Promise(r=>resolve=r)});global.MareSkillRemake=renderer;global.MareAkuma={byId:()=>({skill_frames:18,skill_fps:12,skill_render_size:128})};
 const api=require('../peer-fruit-art.js'),c=createCanvas(256,256).getContext('2d'),visual={now:.2,effects:{buffs:[{kind:'beri-separation',started:0,until:1.5}]}},actor={x:128,y:128,hp:100};let bodies=0;
 api.drawBody(c,visual,actor,()=>{bodies++;return true;});assert.equal(bodies,1);await Promise.resolve();assert.equal(renderer.stats().activeDecodes,1,'The visible replacement should request only its new atlas.');resolve(createCanvas(2,2));await renderer.preload(['fruit:akuma_beri_beri']);renderer.dispose();
});

for(const [binding,draw]of [
 ['rank-b:tether',c=>require('../rank-b-system.js').drawTether(c,{x:30,y:128},{x:200,y:160},65)],
 ['zoan:wind',c=>require('../zoan-art.js').drawVfx(c,'akuma_tori_albatroz',128,180,{time:.065})],
 ['zoan:wolf-trail',c=>require('../zoan-art.js').drawRework(c,'wolf-trail',128,180,.065)]
])test(binding+' uses its distinct atlas while retaining the existing geometric pose',async()=>{
 const renderer=await paintedRenderer([binding]);global.MareSkillRemake=renderer;const c=createCanvas(256,256).getContext('2d');draw(c);const pixels=c.getImageData(0,0,256,256).data;let found=false;
 for(let i=0;i<pixels.length;i+=4)if(pixels[i+1]===80&&pixels[i+2]===140&&pixels[i+3]){found=true;break;}
 assert.equal(found,true);renderer.dispose();
});

test('world prepass lights the active fire position before body painting without sampling combat again',()=>{
 const Scene=require('../skill-remake-scene.js'),clip={image:'fire.webp',sheet:[2,2],canvas:[2,2],anchor:[1,1],frames:[{x:0,y:0,w:2,h:2,durationMs:100}],light:{color:'#ff6600',radius:28,intensity:.8,priority:10}};
 const renderer=remake.createRenderer({manifest:{version:1,clips:{clip},bindings:{'rank-s:pillar':'clip'}},createCanvas}),collector=Scene.createCollector(renderer);
 const c=createCanvas(300,200).getContext('2d');c.fillStyle='#101010';c.fillRect(0,0,300,200);
 const state={rankS:{jobs:[{id:1,kind:'pillar',started:0,duration:7,x:210,y:120,origin:{x:40,y:120}}],burns:[]}},world={time:1,hero:{x:40,y:120},mobs:[]},session={combatHits:[],combatProjectiles:[]};
 const before=JSON.stringify({state,world,session}),scope={MareSkillRemakeScene:collector,MareSkillRemake:renderer,ctx:c,canvas:{clientWidth:300},W:300,H:200,camera:{x:0,y:0},reducedFX:false,world,session,game:{hp:100},ONLINE_GAME:null,presentHaki:()=>null,livingMobs:()=>[],isDuelCombat:()=>false};
 const draw=gameFunction('drawSkillRemakeLighting',scope);draw([],state,1,null,1000);
 assert.ok(c.getImageData(210,120,1,1).data[0]>16);assert.equal(JSON.stringify({state,world,session}),before);renderer.dispose();
});

for(const [binding,call]of [
 ['jiki:rocket:impact',c=>require('../jiki-system.js').draw(c,'rocket',128,128,354,{phase:'impact',width:32})],
 ['rank-c-expansion:bomb',c=>require('../rank-c-expansion.js').drawEffect(c,'bomb',128,128,141,{mode:'impact',width:32})]
])test(binding+' reaches its final authored pose at the unchanged original impact end',async()=>{
 const renderer=await paintedRenderer([binding]);global.MareSkillRemake=renderer;const c=createCanvas(256,256).getContext('2d');call(c);
 assert.equal(c.getImageData(128,128,1,1).data[0],218);renderer.dispose();
});

for(const [binding,call]of [
 ['supa:shield',c=>require('../supa-art.js').draw(c,null,'shield',128,128,2500,{loop:true})],
 ['rank-b:slime',c=>require('../rank-b-system.js').draw(c,'slime',128,128,3500,{loop:true,width:32})],
 ['rank-c:mutation',c=>require('../rank-c-system.js').draw(c,'mutation',128,128,3500,{loop:true,width:32})],
 ['combat:bencaoFarol',c=>require('../combat-vfx.js').draw(c,'bencaoFarol',128,128,4500,{loop:true,end:33,width:32})]
])test(binding+' continues its sustain after the old animation cycle ends',async()=>{
 const image=createCanvas(8,2),paint=image.getContext('2d');for(let i=0;i<4;i++){paint.fillStyle=`rgb(${i*40+50},80,140)`;paint.fillRect(i*2,0,2,2);}
 const clip={image:'hold.webp',sheet:[8,2],canvas:[2,2],anchor:[1,1],frames:Array.from({length:4},(_,i)=>({x:i*2,y:0,w:2,h:2,durationMs:100})),phases:{intro:{start:0,end:1},sustain:{start:1,end:3},outro:{start:3,end:4}}};
 const renderer=remake.createRenderer({manifest:{version:1,clips:{clip},bindings:{[binding]:'clip'}},loadImage:async()=>image});global.MareSkillRemake=renderer;await renderer.preload([binding]);
 const c=createCanvas(256,256).getContext('2d');call(c);const pixel=[...c.getImageData(128,128,1,1).data];assert.ok(pixel[3]>0);assert.ok([90,130].includes(pixel[0]),'Only held poses may loop.');renderer.dispose();
});

test('an omitted legacy loop boundary cannot accidentally select only the new outro',async()=>{
 const image=createCanvas(8,2),p=image.getContext('2d');for(let i=0;i<4;i++){p.fillStyle=`rgb(${50+i*40},80,140)`;p.fillRect(i*2,0,2,2);}
 const clip={image:'phases.webp',sheet:[8,2],canvas:[2,2],anchor:[1,1],frames:Array.from({length:4},(_,i)=>({x:i*2,y:0,w:2,h:2,durationMs:100})),phases:{intro:{start:0,end:1},sustain:{start:1,end:3},outro:{start:3,end:4}}};
 const renderer=remake.createRenderer({manifest:{version:1,clips:{clip},bindings:{'combat:punch':'clip','class:corteMare':'clip'}},loadImage:async()=>image});global.MareSkillRemake=renderer;await renderer.preload(['combat:punch','class:corteMare']);
 const c=createCanvas(256,256).getContext('2d'),V=require('../combat-vfx.js');V.draw(c,'punch',128,128,0,{width:32});assert.equal(c.getImageData(128,128,1,1).data[0],50);
 c.clearRect(0,0,256,256);gameFunction('drawClassSkillArt',{MareSkillRemake:renderer,MareCombatVfx:V})(c,'corteMare',128,128,0,8.4,{width:32});assert.equal(c.getImageData(128,128,1,1).data[0],50);renderer.dispose();
});

for(const [binding,state,layer,point]of [
 ['rank-a:room',{room:{x:400,y:600,started:0,until:30},jobs:[],trails:[]},'front',{x:400,y:600}],
 ['rank-a:tact',{room:null,jobs:[{kind:'tact',targetId:'target',started:0,duration:1}],trails:[]},'front',{x:400,y:600}],
 ['rank-a:gamma',{room:null,jobs:[{kind:'gamma',targetId:'target',started:0,duration:1}],trails:[]},'back',{x:400,y:564}],
 ['paramecia:ope:shambles',{room:null,jobs:[],trails:[{x:200,y:600,to:{x:400,y:600},started:.4}]},'front',{x:200,y:600}],
 ['rank-s:hieFreeze',{room:null,jobs:[],trails:[],rankS:{jobs:[{kind:'hieFreeze',id:1,targetId:'target',started:0,duration:2,origin:{x:400,y:600},direction:[1,0]}],burns:[]}},'front',{x:400,y:600}]
])test(binding+' keeps its new anatomical pivot on the confirmed floor or torso point',async()=>{
 const image=createCanvas(2,2),paint=image.getContext('2d');paint.fillStyle='#32508c';paint.fillRect(0,0,2,2);
 const clip={image:'grounded.webp',sheet:[2,2],canvas:[2,2],anchor:[1,2],frames:[{x:0,y:0,w:2,h:2,durationMs:1000}]};
 const renderer=remake.createRenderer({manifest:{version:1,clips:{clip},bindings:{[binding]:'clip'}},loadImage:async()=>image});global.MareSkillRemake=renderer;await renderer.preload([binding]);
 const art=require('../rank-a-system.js'),ctx=createCanvas(800,800).getContext('2d'),target={id:'target',x:400,y:600,hp:100,alive:true};const before=JSON.stringify({state,target});
 art.draw(ctx,state,.5,[target],layer,{x:100,y:600});assert.ok(ctx.getImageData(point.x,point.y-1,1,1).data[3]>0);assert.equal(ctx.getImageData(point.x,point.y,1,1).data[3],0);assert.equal(JSON.stringify({state,target}),before);renderer.dispose();
});

test('Leopard preserves both authored slash variants and samples each complete new subclip',async()=>{
 const image=createCanvas(128,2),p=image.getContext('2d');p.fillStyle='#32508c';p.fillRect(0,0,64,2);p.fillStyle='#b4508c';p.fillRect(64,0,64,2);
 const clip={image:'claws.webp',sheet:[128,2],canvas:[2,2],anchor:[1,1],frames:Array.from({length:64},(_,i)=>({x:i*2,y:0,w:2,h:2,durationMs:20})),phases:{'variant-a':{start:0,end:32},'variant-b':{start:32,end:64}}};
 const renderer=remake.createRenderer({manifest:{version:1,clips:{clip},bindings:{'zoan:leopard':'clip'}},loadImage:async()=>image});global.MareSkillRemake=renderer;await renderer.preload(['zoan:leopard']);
 const art=require('../zoan-art.js'),c=createCanvas(256,256).getContext('2d');art.drawRework(c,'leopard',128,128,.05,{index:0});assert.equal(c.getImageData(128,128,1,1).data[0],50);
 c.clearRect(0,0,256,256);art.drawRework(c,'leopard',128,128,.05,{index:1});assert.equal(c.getImageData(128,128,1,1).data[0],180);renderer.dispose();
});

test('Doru cuffs root at the target feet rather than inheriting the airborne projectile lift',async()=>{
 const image=createCanvas(2,2);image.getContext('2d').fillRect(0,0,2,2);const clip={image:'cuffs.webp',sheet:[2,2],canvas:[2,2],anchor:[1,2],frames:[{x:0,y:0,w:2,h:2,durationMs:100}]};
 const renderer=remake.createRenderer({manifest:{version:1,clips:{clip},bindings:{'doru:2:root':'clip'}},loadImage:async()=>image});global.MareSkillRemake=renderer;await renderer.preload(['doru:2:root']);
 const c=createCanvas(256,256).getContext('2d'),p={key:'2',phase:'root',elapsed:200,x:128,y:180,dx:1,dy:0},before=JSON.stringify(p);require('../doru-system.js').draw(c,p);
 assert.equal(c.getImageData(128,179,1,1).data[3],255);assert.equal(c.getImageData(128,180,1,1).data[3],0);assert.equal(JSON.stringify(p),before);renderer.dispose();
});

test('Giraffe preparation avoids an unused old VFX PNG when the replacement body layers exist',async()=>{
 const renderer=await paintedRenderer(['zoan:giraffe-back','zoan:giraffe-front']);global.MareSkillRemake=renderer;const paths=[];global.Image=class{set src(path){paths.push(path);}};
 require('../ushi-system.js');await global.MareUshi.preload({actors:false});assert.deepEqual(paths,[]);renderer.dispose();
});

test('each Tamaito shot and its impact keep their own continuous presentation clocks',async()=>{
 const renderer=await paintedRenderer(['paramecia:ito:tamaito','paramecia:ito:tamaito-impact']);global.MareSkillRemake=renderer;
 const state={room:null,jobs:[],trails:[],expansion:{jobs:[{kind:'tamaito',started:0,duration:.7,targetId:'target',direction:[1,0],origin:{x:100,y:180},shots:[{released:0,hit:true},{released:.12,hit:false}]}],fields:[],dots:[],dome:null}},target={id:'target',x:300,y:180,hp:100,alive:true};
 const before=JSON.stringify({state,target}),c=createCanvas(500,300).getContext('2d');require('../rank-a-system.js').draw(c,state,.251,[target],'front',{x:100,y:180});
 assert.equal(c.getImageData(230,148,1,1).data[0],141,'The second travelling shot starts 120 ms after the first.');
 assert.equal(c.getImageData(300,148,1,1).data[0],71,'The first impact samples 51 ms of its existing 160 ms duration.');
 assert.equal(JSON.stringify({state,target}),before);renderer.dispose();
});

test('Parasite pulses reach their own final poses during the existing 180 ms pulse',async()=>{
 const renderer=await paintedRenderer(['paramecia:ito:parasite-pulse']);global.MareSkillRemake=renderer;
 const state={room:null,jobs:[],trails:[],expansion:{jobs:[{kind:'parasite',started:0,duration:5.332,targetId:'target',direction:[1,0]}],fields:[],dots:[],dome:null}},target={id:'target',x:250,y:180,hp:100,alive:true};
 const c=createCanvas(500,300).getContext('2d');require('../rank-a-system.js').draw(c,state,1.679,[target],'front',{x:100,y:180});
 assert.equal(c.getImageData(250,180,1,1).data[0],218);renderer.dispose();
});

for(const [binding,kind,expansion]of [['rank-a:kiss','kiss',false],['paramecia:doku:gasBomb','gasBomb',true]])test(binding+' restarts only its impact clip at the confirmed hit time',async()=>{
 const image=createCanvas(8,2),p=image.getContext('2d');for(let i=0;i<4;i++){p.fillStyle=`rgb(${50+i*40},80,140)`;p.fillRect(i*2,0,2,2);}
 const clip={image:'split.webp',sheet:[8,2],canvas:[2,2],anchor:[1,1],frames:Array.from({length:4},(_,i)=>({x:i*2,y:0,w:2,h:2,durationMs:100})),phases:{flight:{start:0,end:2},impact:{start:2,end:4}}};
 const renderer=remake.createRenderer({manifest:{version:1,clips:{clip},bindings:{[binding]:'clip'}},loadImage:async()=>image});global.MareSkillRemake=renderer;await renderer.preload([binding]);
 const job={kind,started:0,duration:.2,impact:.2,hit:true,x:250,y:180,origin:{x:100,y:180},point:{x:250,y:180},targetId:'target',direction:[1,0]},state={room:null,jobs:expansion?[]:[job],trails:[],...(expansion?{expansion:{jobs:[job],fields:[],dots:[],dome:null}}:{})};
 const c=createCanvas(500,300).getContext('2d');require('../rank-a-system.js').draw(c,state,.999,[{id:'target',x:250,y:180,hp:100,alive:true}],'front',{x:100,y:180});
 assert.equal(c.getImageData(250,148,1,1).data[0],170,'The effect must remain visible through its unchanged 800 ms impact.');renderer.dispose();
});

test('Fire Fist includes its birth poses before flight and does not restart them during travel',async()=>{
 const image=createCanvas(8,2),p=image.getContext('2d');for(let i=0;i<4;i++){p.fillStyle=`rgb(${50+i*40},80,140)`;p.fillRect(i*2,0,2,2);}
 const clip={image:'launch.webp',sheet:[8,2],canvas:[2,2],anchor:[1,1],frames:Array.from({length:4},(_,i)=>({x:i*2,y:0,w:2,h:2,durationMs:100})),phases:{birth:{start:0,end:1},launch:{start:0,end:3},flight:{start:1,end:3},impact:{start:3,end:4}}};
 const renderer=remake.createRenderer({manifest:{version:1,clips:{clip},bindings:{'rank-s:fireFist':'clip'}},loadImage:async()=>image});global.MareSkillRemake=renderer;await renderer.preload(['rank-s:fireFist']);
 const state={room:null,jobs:[],trails:[],rankS:{jobs:[{kind:'fireFist',id:1,started:0,duration:.806,x:200,y:200,direction:[1,0]}],burns:[]}},c=createCanvas(400,300).getContext('2d'),art=require('../rank-a-system.js');
 art.draw(c,state,.02,[],'front',{x:100,y:200});assert.equal(c.getImageData(200,168,1,1).data[0],50);
 c.clearRect(0,0,400,300);art.draw(c,state,.35,[],'front',{x:100,y:200});assert.equal(c.getImageData(200,168,1,1).data[0],130);renderer.dispose();
});

test('Gura debris starts on its original delayed clock and finishes within its existing job',async()=>{
 const renderer=await paintedRenderer(['rank-s:guraDust2']);global.MareSkillRemake=renderer;
 const state={room:null,jobs:[],trails:[],rankS:{jobs:[{kind:'guraCrack',id:1,started:0,duration:.8,origin:{x:200,y:220},direction:[1,0]}],burns:[]}},c=createCanvas(600,400).getContext('2d'),art=require('../rank-a-system.js');
 art.draw(c,state,.1,[],'front',{x:200,y:220});assert.equal(c.getImageData(264,204,1,1).data[0],1);
 c.clearRect(0,0,600,400);art.draw(c,state,.799,[],'front',{x:200,y:220});assert.equal(c.getImageData(264,204,1,1).data[0],218);renderer.dispose();
});

test('remote healing tide uses both body layers and never opens the old generic PNG',async()=>{
 const back=createCanvas(2,2),front=createCanvas(2,2);back.getContext('2d').fillStyle='#32508c';back.getContext('2d').fillRect(0,0,2,2);front.getContext('2d').fillStyle='#b4508c';front.getContext('2d').fillRect(0,0,2,2);
 const clip=image=>({image,sheet:[2,2],canvas:[128,128],referenceCanvas:[128,128],anchor:[64,112],frames:[{x:0,y:0,w:2,h:2,offsetX:60,offsetY:108,drawW:8,drawH:4,durationMs:1000}]}),bindings={};
 for(const direction of ['south','north','west'])for(const layer of ['back','front'])bindings['tide:'+direction+'-'+layer]=layer;
 const renderer=remake.createRenderer({manifest:{version:1,clips:{back:clip('back.webp'),front:clip('front.webp')},bindings},loadImage:async path=>path==='back.webp'?back:front});global.MareSkillRemake=renderer;
 const paths=[];global.Image=class{set src(path){paths.push(path);}};const V=require('../combat-vfx.js');await V.preload(['mareRestauradora']);assert.deepEqual(paths,[]);assert.equal(renderer.stats().cachedImages,2);
 const p=require('../duel-peer-combat.js').create(),peer={id:'healer',instanceId:'one',classId:'healer',x:180,y:240,direction:'right',hp:100,world:{serverNow:new Date(1400).toISOString()},combatEvents:[{seq:1,type:'skillEffect',at:1000,attackSeq:1,id:'healer',source:'class',skillIndex:0}]};p.update(peer,100);
 const c=createCanvas(400,300).getContext('2d');assert.equal(p.drawEffects(c,peer,1200,()=>peer,{layer:'back',actorHeight:()=>107}),1);assert.equal(c.getImageData(180,239,1,1).data[0],50);assert.equal(c.getImageData(180,240,1,1).data[3],0);
 c.clearRect(0,0,400,300);assert.equal(p.drawEffects(c,peer,1200,()=>peer,{layer:'front',actorHeight:()=>107}),1);assert.equal(c.getImageData(180,239,1,1).data[0],180);
 c.clearRect(0,0,400,300);p.drawEffects(c,peer,1801,()=>peer,{layer:'front',actorHeight:()=>107});assert.equal(pixelCount(c),0);assert.deepEqual(paths,[]);renderer.dispose();
});
