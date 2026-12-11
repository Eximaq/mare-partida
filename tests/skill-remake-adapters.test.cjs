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

function gameFunction(name,scope){
 const fs=require('node:fs'),vm=require('node:vm'),source=fs.readFileSync(require.resolve('../game.js'),'utf8');
 const start=source.indexOf('  function '+name+'('),end=source.indexOf('\n  }',start)+4;assert.ok(start>=0&&end>start);vm.runInNewContext(source.slice(start,end),scope);return scope[name];
}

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
