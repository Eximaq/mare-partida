'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createCanvas}=require('@napi-rs/canvas');
const environment=require('../world-environment.js'),motion=require('../world-ambient-motion.js');
const source=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');

// The shipped loader and environment run together; only network scheduling and
// the existing stage/avatar renderers are controlled at their external boundary.
function worldHarness(){
  const order=[],updates=[],environments=[],tasks=[],configurations=[];
  let disposed=0,reduced=false;
  const scope={URL,structuredClone,MareAmbientMotion:motion,document:{hidden:false},
    matchMedia:()=>({matches:reduced}),MareWorldEnvironment:{create(){
      const e=environment.create({createCanvas});environments.push(e);
      return {...e,update(map,dt,frame){updates.push({map,dt,frame:{...frame}});return e.update(map,dt,frame);},
        ground(...args){order.push('ambient-ground');return e.ground(...args);},
        lighting(...args){order.push('ambient-lighting');return e.lighting(...args);},
        foreground(...args){order.push('ambient-foreground');return e.foreground(...args);}};
    }}};
  vm.runInNewContext(source('world-detail-loader.js'),scope);
  const loader=scope.MareWorldDetailLoader;
  scope.MareWorldDetailLoader={createScene(config){
    configurations.push(config);
    const scene=loader.createScene({...config,loaderOptions:{modules:[],schedule:fn=>tasks.push(fn),loadScript:async()=>{throw Error('no network expected');}}});
    return {...scene,dispose(){disposed++;scene.dispose();}};
  }};
  return {scope,order,updates,environments,tasks,configurations,get disposed(){return disposed;},set reduced(value){reduced=value;}};
}
function battle(){
  const actor=(id,x,hp=100)=>({id,hp,maxHP:100,hero:{x,y:1180,direction:id==='a'?'right':'left',moving:false},
    ...(id==='a'?{fruitId:'akuma_gomu',fruitVisual:{advanced:{room:null,jobs:[],trails:[]}}}:{})});
  return {id:'ambient-duel',mapId:'dressrosa-colosseum',durationMs:1000,
    actors:[{id:'a',name:'Coruja',classId:'sword',equipment:{}},{id:'b',name:'Aurora',classId:'brawler',equipment:{}}],
    frames:[{atMs:0,actors:[actor('a',1200),actor('b',1800)],events:[]},
      {atMs:500,actors:[actor('a',1450,75),actor('b',1550,80)],events:[{type:'damage',actorId:'a',targetId:'b',amount:20,atMs:500}]},
      {atMs:1000,actors:[actor('a',1450,75),actor('b',1550,0)],events:[]}]};
}
function coliseuHarness(){
  const h=worldHarness(),canvas=createCanvas(780,420),ctx=canvas.getContext('2d'),frames=new Map();let handle=0;
  const layout=Object.freeze({width:3072,height:2304});
  const stage={prepare:async()=>{},ground(){h.order.push('ground');},props:()=>[{base:1100}],
    prop(){h.order.push('prop');},foreground(){h.order.push('foreground');},dispose(){}};
  h.scope.MarePlayerVisual={create:()=>({ready:Promise.resolve(),prepareVisual:async()=>true,
    drawPeer(c,actor,pose){h.order.push('actor:'+actor.id.split(':').at(-1));c.fillRect(pose.x,pose.y-80,24,80);return true;}})};
  h.scope.MareRankA={has:()=>true,preload:async()=>true,draw(c,state,seconds,enemies,layer){h.order.push(layer);}};
  const stroke=ctx.strokeText.bind(ctx);
  ctx.strokeText=(text,...rest)=>{if(['Coruja','Aurora'].includes(text))h.order.push('label:'+text);else if(text.startsWith('−'))h.order.push('damage');stroke(text,...rest);};
  vm.runInNewContext(source('combat-feedback.js'),h.scope);
  vm.runInNewContext(source('coliseu-arena.js'),h.scope);
  const viewer=h.scope.MareColiseuArena.create({canvas,document:h.scope.document,
    loadMap:async()=>({layout,createRenderer:()=>stage}),requestFrame:fn=>{frames.set(++handle,fn);return handle;},cancelFrame:id=>frames.delete(id)});
  return {...h,viewer,layout,frame(ms){const [id,fn]=frames.entries().next().value||[];assert(fn,'a replay frame is scheduled');frames.delete(id);fn(ms);},state:h};
}

test('Coliseu atmosphere loads after a playable frame and leaves labels, damage and front effects unobscured',async()=>{
  const h=coliseuHarness(),input=battle(),unchanged=JSON.stringify(input);
  try{
    assert.equal(h.tasks.length,0);await h.viewer.load(input);
    assert.equal(h.viewer.snapshot().ready,true);
    assert.equal(h.tasks.length,1,'optional loading is scheduled after the ready draw without blocking replay');
    assert.equal(h.environments.length,0,'the first playable draw does not initialize optional scenery');
    h.order.length=0;h.viewer.seek(700);
    assert.deepEqual(h.order,['ground','ambient-ground','back','prop','actor:a','actor:b','foreground','ambient-lighting','ambient-foreground','label:Coruja','label:Aurora','front','damage']);
    assert.equal(h.configurations[0].audio,false);assert.equal(h.configurations[0].actors,false);assert.equal(h.configurations[0].wind,false);
    const update=h.updates.at(-1);
    assert.equal(update.map.id,'dressrosa-colosseum');assert.equal(h.layout.id,undefined,'the renderer layout is never mutated');
    assert.equal(update.frame.combat,true);assert.equal(update.frame.quality,'low');assert.equal(update.frame.actorCount,2);
    assert.equal(update.frame.seconds,.7);assert.equal(update.frame.paused,true);assert(update.frame.camera.width>0);
    assert.equal(h.viewer.snapshot().elapsedMs,700);assert.equal(h.viewer.snapshot().fighters[1].hp,80);
    assert.equal(JSON.stringify(input),unchanged);
    h.viewer.dispose();assert.equal(h.state.disposed,1);
  }finally{h.viewer.dispose();}
});

test('Coliseu ambient pause, hidden pages and reduced motion never change replay time or confirmed health',async()=>{
  const h=coliseuHarness();
  try{
    await h.viewer.load(battle());h.viewer.play();h.frame(0);h.frame(100);h.frame(200);
    assert.equal(h.environments.length,1,'the optional environment is active');
    const e=h.environments[0],before=e.conditions().time;
    h.viewer.pause();h.viewer.seek(700);assert.equal(e.conditions().time,before,'a paused seek does not advance decoration');
    assert.equal(h.viewer.snapshot().fighters[1].hp,80,'authoritative HP still follows the requested replay frame');
    h.scope.document.hidden=true;h.viewer.draw();assert.equal(h.updates.at(-1).frame.hidden,true);
    h.scope.document.hidden=false;h.state.reduced=true;h.viewer.play();h.frame(1000);h.frame(1100);
    assert.equal(h.updates.at(-1).frame.reduced,true);assert.equal(e.conditions().time,before);
    assert.equal(h.viewer.snapshot().elapsedMs,800,'reduced motion freezes decoration, not playback');
  }finally{h.viewer.dispose();}
});

test('war viewer keeps ambient passes before labels and front combat effects, freezes decoration and releases it on close',()=>{
  const h=worldHarness(),canvas=createCanvas(400,240),ctx=canvas.getContext('2d');let ready=false;
  const stage={map:{id:'kingdom-war-bastion',width:400,height:240},state:()=>ready?'ready':'loading',
    ground(){h.order.push('ground');},props:()=>[{base:100}],drawProp(){h.order.push('prop');},foreground(){h.order.push('foreground');}};
  vm.runInNewContext(source('kingdom-war-presentation.js'),h.scope);
  const p=h.scope.MareKingdomWarPresentation.create({getStage:()=>stage});
  const snapshot={id:'war-one',mapId:'kingdom-war-bastion',actors:[{id:'me',hp:10,maxHP:20,hero:{x:100,y:150}},{id:'dead',hp:0,hero:{x:150,y:150}}]};
  const original=JSON.stringify(snapshot),view={width:400,height:240,drawActor(c,a){h.order.push('actor');c.fillStyle='#ff0000';c.fillRect(a.hero.x,a.hero.y,5,5);},
    drawLabels(c,a){h.order.push('label');c.fillStyle='#00ff00';c.fillRect(a.hero.x,a.hero.y-40,5,5);},drawEffects(c,layer){h.order.push(layer);}};
  assert.equal(p.draw(ctx,snapshot,1,view).ready,false);assert.equal(h.tasks.length,0);
  ready=true;assert.equal(p.draw(ctx,snapshot,1,view).ready,true);assert.equal(h.tasks.length,1);
  assert.equal(h.environments.length,0);
  p.draw(ctx,snapshot,1.1,view);h.order.length=0;p.draw(ctx,snapshot,1.2,view);
  assert.deepEqual(h.order,['ground','ambient-ground','back','prop','actor','foreground','ambient-lighting','ambient-foreground','label','front']);
  assert.deepEqual([...ctx.getImageData(102,112,1,1).data],[0,255,0,255],'the nameplate pass stays untinted');
  assert.equal(h.updates.at(-1).frame.combat,true);assert.equal(h.updates.at(-1).frame.quality,'low');assert.equal(h.updates.at(-1).frame.actorCount,1);
  const e=h.environments[0],time=e.conditions().time;
  p.draw(ctx,snapshot,100,{...view,paused:true});assert.equal(e.conditions().time,time);
  const moved={...snapshot,actors:[{...snapshot.actors[0],hp:7,hero:{x:200,y:150}}]};
  p.draw(ctx,moved,200,{...view,paused:true});assert.equal(e.conditions().time,time);
  assert.deepEqual([...ctx.getImageData(202,112,1,1).data],[0,255,0,255],'paused scenery still renders the latest server position');
  assert.equal(JSON.stringify(snapshot),original);
  p.dispose();assert.equal(h.disposed,1);
  assert.equal(p.draw(ctx,moved,201,view).ready,true,'the persistent war UI can reopen without preparing the stage again');
  assert.equal(h.configurations.length,2);assert.equal(h.tasks.length,2);
  p.dispose();
});
