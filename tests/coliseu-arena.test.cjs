'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const file = path.join(__dirname, '../coliseu-arena.js');
const V = fs.existsSync(file) ? require(file) : {};

function replay() {
  return {id:'duel-1',mapId:'dressrosa-colosseum',durationMs:1000,challengerId:'a',winnerId:'a',result:'win',pointDelta:10,
    actors:[{id:'a',name:'Coruja',classId:'sword',appearance96:{gender:'masculino'},equipment:{weapon:{def:0}}},
      {id:'b',name:'Aurora',classId:'brawler',appearance96:{gender:'feminino'},equipment:{}}],
    frames:[
      {atMs:0,actors:[{id:'a',hp:100,maxHP:100,hero:{x:1200,y:1180,direction:'right',moving:true}},
        {id:'b',hp:100,maxHP:100,hero:{x:1800,y:1180,direction:'left',moving:true}}],events:[]},
      {atMs:500,actors:[{id:'a',hp:75,maxHP:100,hero:{x:1450,y:1180,direction:'right',moving:false},pose:{startedAt:500,duration:.4,direction:'right'}},
        {id:'b',hp:80,maxHP:100,hero:{x:1550,y:1180,direction:'left',moving:false}}],events:[{type:'damage',id:'b',amount:20,actorId:'a',atMs:500}]},
      {atMs:1000,actors:[{id:'a',hp:75,maxHP:100,hero:{x:1450,y:1180,direction:'right',moving:false}},
        {id:'b',hp:0,maxHP:100,hero:{x:1550,y:1180,direction:'left',moving:false}}],events:[{type:'damage',id:'b',amount:80,actorId:'a',atMs:1000}]}
    ]};
}

test('replay sampling interpolates movement but does not reveal future health, poses or result', () => {
  assert.equal(typeof V.sampleReplay,'function','viewer sampler must exist');
  const source=replay(), copy=JSON.stringify(source), frame=V.sampleReplay(source,250);
  assert.equal(frame.actors[0].hero.x,1325);
  assert.equal(frame.actors[0].hp,100);
  assert.equal(frame.actors[0].pose,null);
  assert.equal(frame.actors[0].name,'Coruja');
  assert.deepEqual(frame.actors[0].equipment,{weapon:{def:0}});
  assert.equal(frame.complete,false);
  assert.equal(frame.result,null);
  assert.equal(frame.events.length,0);
  assert.equal(JSON.stringify(source),copy,'rendering must not alter frozen snapshots');
});

test('confirmed impacts and final defeated actor remain viewable at the exact server boundary', () => {
  assert.equal(typeof V.sampleReplay,'function');
  const source=replay(), middle=V.sampleReplay(source,700), end=V.sampleReplay(source,2000);
  assert.equal(middle.actors[0].pose.progress,.5);
  assert.equal(middle.events.length,1);
  assert.equal(middle.events[0].amount,20);
  assert.equal(end.actors.length,2);
  assert.equal(end.actors[1].hp,0);
  assert.equal(end.complete,true);
  assert.equal(end.result,'win');
  assert.equal(end.elapsedMs,1000);
});

test('malformed replays cannot start playback or request another map', () => {
  assert.equal(typeof V.validateReplay,'function');
  assert.throws(()=>V.validateReplay({...replay(),mapId:'impel-down'}),/mapa/i);
  const unordered=replay();unordered.frames[1].atMs=-1;
  assert.throws(()=>V.validateReplay(unordered),/quadros|tempo/i);
  const invalid=replay();invalid.frames[1].actors[0].hero.x=NaN;
  assert.throws(()=>V.validateReplay(invalid),/posição|personagem/i);
  const unknown=replay();unknown.frames[0].actors[0].id='foreign';
  assert.throws(()=>V.validateReplay(unknown),/personagem/i);
});

test('duel camera contains both participants and stays inside the Dressrosa world on narrow screens', () => {
  assert.equal(typeof V.cameraFor,'function');
  const actors=replay().frames[1].actors;
  const camera=V.cameraFor({width:3072,height:2304},{width:390,height:420},actors,'duel');
  assert(camera.x>=0&&camera.y>=0);
  assert(camera.x+camera.width<=3072.001&&camera.y+camera.height<=2304.001);
  for(const actor of actors){
    assert(actor.hero.x>=camera.x&&actor.hero.x<=camera.x+camera.width);
    assert(actor.hero.y-140>=camera.y&&actor.hero.y<=camera.y+camera.height);
  }
  assert(camera.scale>=.4,'characters stay legible while in melee');
});

test('the automatic camera introduction starts on the complete arena and approaches the duel without moving fighters',()=>{
  const map={width:3072,height:2304},viewport={width:1100,height:620},actors=replay().frames[1].actors;
  const overview=V.cameraFor(map,viewport,actors,'overview'),start=V.cameraFor(map,viewport,actors,'duel',0);
  assert.deepEqual(start,overview);
  const middle=V.cameraFor(map,viewport,actors,'duel',.5),end=V.cameraFor(map,viewport,actors,'duel',1);
  assert(start.scale<middle.scale&&middle.scale<end.scale);
  assert.equal(actors[0].hero.x,1450);
});

function controllerHarness(overrides={}) {
  const {createCanvas}=require('@napi-rs/canvas'),canvas=createCanvas(780,420),queued=new Map();
  let handle=0,disposed=0,ended=0;
  const stage={prepare:async()=>{},ground(ctx){ctx.fillStyle='#594c36';ctx.fillRect(0,0,3072,2304);},
    props:()=>[],foreground(){},dispose(){disposed++;},snapshot:()=>({state:'ready'})};
  const options={canvas,document:{hidden:false},
    loadMap:async()=>({layout:{width:3072,height:2304},createRenderer:()=>stage}),
    drawActor(ctx,actor){ctx.fillStyle=actor.id==='a'?'#f82b2b':'#208cff';ctx.fillRect(actor.hero.x-15,actor.hero.y-90,30,90);return true;},
    requestFrame:callback=>{queued.set(++handle,callback);return handle;},
    cancelFrame:id=>queued.delete(id),onEnded:()=>ended++,...overrides};
  return {options,canvas,queued,stage,frame(ms){const [id,callback]=queued.entries().next().value||[];assert(callback,'frame scheduled');queued.delete(id);callback(ms);},
    get disposed(){return disposed;},get ended(){return ended;}};
}

test('playback pause, replay and speed affect only presentation and dispose cancels its loop',async()=>{
  assert.equal(typeof V.create,'function','viewer controller must exist');
  const h=controllerHarness(),viewer=V.create(h.options),source=replay(),unchanged=JSON.stringify(source);
  await viewer.load(source);
  assert.equal(viewer.snapshot().ready,true);
  assert.equal(viewer.snapshot().playing,false);
  viewer.play();h.frame(1000);h.frame(1250);
  assert.equal(viewer.snapshot().elapsedMs,250);
  viewer.pause();assert.equal(h.queued.size,0);
  viewer.setSpeed(2);viewer.play();h.frame(1500);h.frame(1750);
  assert.equal(viewer.snapshot().elapsedMs,750);
  h.frame(2000);
  assert.equal(viewer.snapshot().elapsedMs,1000);assert.equal(h.ended,1);
  assert.equal(viewer.snapshot().playing,false);
  viewer.seek(0);viewer.play();h.frame(2500);h.frame(3000);
  assert.equal(h.ended,2);
  assert.equal(JSON.stringify(source),unchanged);
  viewer.dispose();assert.equal(h.queued.size,0);assert.equal(h.disposed,1);
  assert.equal(viewer.snapshot().ready,false);
  await assert.rejects(viewer.load(source),/descartado/i);
});

test('an asset failure is visible, consumes no playback time and supports a clean retry',async()=>{
  assert.equal(typeof V.create,'function');
  const h=controllerHarness();let fail=true;
  h.stage.prepare=async()=>{if(fail)throw Error('Imagem indisponível');};
  const viewer=V.create(h.options);
  await assert.rejects(viewer.load(replay()),/Imagem/);
  assert.equal(viewer.snapshot().ready,false);assert.equal(viewer.snapshot().elapsedMs,0);
  assert.match(viewer.snapshot().error,/Imagem/);assert.equal(h.queued.size,0);
  fail=false;await viewer.load(replay());
  assert.equal(viewer.snapshot().ready,true);assert.equal(viewer.snapshot().error,null);
  viewer.dispose();
});

test('confirmed fruit visual events receive the replay age and facing through the actual VFX contract',async()=>{
  const previous=globalThis.MareZoanArt,calls=[];
  globalThis.MareZoanArt={drawVfx(ctx,id,x,y,options){calls.push({id,x,y,options});}};
  const h=controllerHarness(),viewer=V.create(h.options),battle=replay();
  for(const frame of battle.frames)Object.assign(frame.actors[0],{transformed:true,fruitId:'akuma_uma_uma'});
  battle.frames[1].events.push({type:'fruit',actorId:'a',atMs:500});
  try{
    await viewer.load(battle);viewer.seek(700);
    assert.equal(calls.length,1);
    assert.deepEqual(calls[0],{id:'akuma_uma_uma',x:1450,y:1180,options:{time:.2,scale:1.6,direction:'right'}});
  }finally{viewer.dispose();globalThis.MareZoanArt=previous;}
});

test('simultaneous damage labels remain separate when the two fighters meet in melee',async()=>{
  const h=controllerHarness(),ctx=h.canvas.getContext('2d'),stroke=ctx.strokeText.bind(ctx),labels=[];
  ctx.strokeText=(text,x,y,...rest)=>{if(text.startsWith('−'))labels.push({x,width:ctx.measureText(text).width});stroke(text,x,y,...rest);};
  const battle=replay();battle.frames[1].actors[0].hero.x=1500;battle.frames[1].actors[1].hero.x=1520;
  battle.frames[1].events=[{type:'damage',actorId:'a',id:'b',amount:2000,atMs:500},
    {type:'damage',actorId:'b',id:'a',amount:1800,atMs:500}];
  const viewer=V.create(h.options);
  try{await viewer.load(battle);viewer.seek(500);labels.sort((a,b)=>a.x-b.x);
    assert.equal(labels.length,2);assert(labels[0].x+labels[0].width/2<labels[1].x-labels[1].width/2,'confirmed damage numbers may not overlap');
  }finally{viewer.dispose();}
});
