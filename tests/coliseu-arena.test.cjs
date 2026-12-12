'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const file = path.join(__dirname, '../coliseu-arena.js');
const V = fs.existsSync(file) ? require(file) : {};
const textCenter=(ctx,x,width)=>['left','start'].includes(ctx.textAlign)?x+width/2:['right','end'].includes(ctx.textAlign)?x-width/2:x;
function screenTextBox(ctx,text,x,y,maxWidth=Infinity){
  const width=Math.min(ctx.measureText(text).width,maxWidth),height=Number(ctx.font.match(/([\d.]+)px/)[1]);
  const center=textCenter(ctx,x,width),matrix=ctx.getTransform();
  // Canvas text coordinates are local; camera and entry animation both transform them.
  const points=[[center-width/2,y-height],[center+width/2,y-height],[center-width/2,y],[center+width/2,y]]
    .map(([px,py])=>({x:matrix.a*px+matrix.c*py+matrix.e,y:matrix.b*px+matrix.d*py+matrix.f}));
  const left=Math.min(...points.map(point=>point.x)),right=Math.max(...points.map(point=>point.x));
  const top=Math.min(...points.map(point=>point.y)),bottom=Math.max(...points.map(point=>point.y));
  return {text,x:(left+right)/2,y:bottom,left,right,width:right-left,height:bottom-top};
}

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

test('recorded collision-timed Zoan progress interpolates within one special and never borrows the next action',()=>{
  const source=replay();
  source.frames[1].actors[0].pose={startedAt:500,duration:1,direction:'right',action:'charge',progress:.1,hitRatio:.5};
  source.frames[2].actors[0].pose={startedAt:500,duration:1,direction:'right',action:'charge',progress:.7,hitRatio:.5};
  assert.equal(V.sampleReplay(source,750).actors[0].pose.progress,.4);
  assert.equal(V.sampleReplay(source,750).actors[0].pose.hitRatio,.5);
  source.frames[2].actors[0].pose={startedAt:1000,duration:.5,direction:'right',action:'attack',progress:.9};
  assert.equal(V.sampleReplay(source,750).actors[0].pose.progress,.1);
  source.frames[1].actors[0].pose={startedAt:500,duration:1,direction:'right',action:'attack',special:true,fruitId:'akuma_neko_leopard',progress:.8};
  source.frames[2].actors[0].pose={...source.frames[1].actors[0].pose,progress:.2};
  assert(Math.abs(V.sampleReplay(source,750).actors[0].pose.progress)<1e-9,'Neko combo advances across its cycle boundary instead of playing backwards');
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

test('a close duel keeps readable sprites and both fighters on mobile at standard and retina density',()=>{
  const map={width:3072,height:2304},actors=replay().frames[1].actors;
  for(const pixelRatio of [1,2]){
    const camera=V.cameraFor(map,{width:390*pixelRatio,height:734*pixelRatio,pixelRatio},actors);
    assert(96*camera.scale/pixelRatio>=80,'human sprites occupy at least 80 CSS pixels while fighting close together');
    for(const actor of actors){
      assert(actor.hero.x-70>=camera.x&&actor.hero.x+70<=camera.x+camera.width,'each fighter has room to animate at both sides');
      assert(actor.hero.y-160>=camera.y&&actor.hero.y+40<=camera.y+camera.height,'names and feet remain within the playfield');
    }
  }
  const desktop=V.cameraFor(map,{width:1440,height:878},actors);
  assert(96*desktop.scale>=140,'desktop presentation gives the duel more prominence than the empty floor');
});

test('the camera focuses the fighters from frame zero and cannot enter a panoramic mode',()=>{
  const map={width:3072,height:2304},viewport={width:1100,height:620},actors=replay().frames[1].actors;
  const start=V.cameraFor(map,viewport,actors,'duel',0),end=V.cameraFor(map,viewport,actors,'duel',1);
  assert.deepEqual(start,end,'the initial frame must already be at the combat scale');
  assert.deepEqual(V.cameraFor(map,viewport,actors,'overview'),end,'legacy overview arguments cannot widen the camera');
  assert(start.scale>=1,'melee sprites are never reduced below native size on desktop');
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
    for(const frame of battle.frames)frame.actors[0].fruitId='akuma_tori_phoenix';
    await viewer.load(battle);calls.length=0;viewer.seek(700);
    assert.equal(calls.length,0,'advanced Zoans must not request retired generic skill sheets over their authored effects');
  }finally{viewer.dispose();globalThis.MareZoanArt=previous;}
});

test('simultaneous damage labels remain separate when the two fighters meet in melee',async()=>{
  const h=controllerHarness(),ctx=h.canvas.getContext('2d'),stroke=ctx.strokeText.bind(ctx),labels=[];
  ctx.strokeText=(text,x,y,...rest)=>{if(text.startsWith('−'))labels.push(screenTextBox(ctx,text,x,y,rest[0]));stroke(text,x,y,...rest);};
  const battle=replay();battle.frames[1].actors[0].hero.x=1500;battle.frames[1].actors[1].hero.x=1520;
  battle.frames[1].events=[{type:'damage',actorId:'a',id:'b',amount:2000,atMs:500},
    {type:'damage',actorId:'b',id:'a',amount:1800,atMs:500}];
  const viewer=V.create(h.options);
  try{await viewer.load(battle);viewer.seek(500);labels.sort((a,b)=>a.x-b.x);
    assert.equal(labels.length,2);assert(labels[0].x+labels[0].width/2<labels[1].x-labels[1].width/2,'confirmed damage numbers may not overlap');
  }finally{viewer.dispose();}
});

test('combat framing favors the fighters and preserves headroom without reserving the distant rim',()=>{
  const map={width:3072,height:2304,arena:{cx:1536,cy:1180,rx:1088,ry:480}},actors=replay().frames[1].actors;
  const camera=V.cameraFor(map,{width:1100,height:620},actors);
  assert(camera.y>700,'the distant northern rim must not force a zoom out');
  assert(camera.y<=980&&camera.y+camera.height>=1300,'there is room for sprites, names and effects');
  for(const actor of actors)assert(actor.hero.x>camera.x&&actor.hero.x<camera.x+camera.width);
});

test('the battle HUD exposes only health already reached by the replay and clears on disposal',async()=>{
  const h=controllerHarness(),viewer=V.create(h.options);
  try{
    await viewer.load(replay());viewer.seek(250);
    assert.deepEqual(viewer.snapshot().fighters,[{id:'a',name:'Coruja',factionId:undefined,hp:100,maxHP:100},{id:'b',name:'Aurora',factionId:undefined,hp:100,maxHP:100}]);
    viewer.seek(700);
    assert.equal(viewer.snapshot().fighters[0].hp,75);
    viewer.dispose();assert.deepEqual(viewer.snapshot().fighters,[]);
  }finally{viewer.dispose();}
});

test('fighter sprites retain names and KO while health is presented only in the top HUD',async()=>{
  const h=controllerHarness({drawActor:null}),ctx=h.canvas.getContext('2d'),rect=ctx.fillRect.bind(ctx),text=ctx.fillText.bind(ctx),bars=[],labels=[];
  ctx.fillRect=(x,y,w,height)=>{if(w>40&&height>0&&height<20&&w>height*3)bars.push([x,y,w,height]);rect(x,y,w,height);};
  ctx.fillText=(label,...args)=>{labels.push(label);text(label,...args);};
  await withPresentation({MarePlayerVisual:{create:()=>({ready:Promise.resolve(),prepareVisual:async()=>true,drawPeer:()=>true})}},async()=>{
    const viewer=V.create(h.options);
    try{
      await viewer.load(replay());
      assert.deepEqual(bars,[],'the canvas must not duplicate the two HUD health bars');
      assert(labels.includes('Coruja')&&labels.includes('Aurora'),'names identify both sprites');
      assert.equal(viewer.snapshot().fighters[0].maxHP,100,'the HUD retains authoritative health');
      labels.length=0;viewer.seek(1000);assert(labels.includes('K.O.'),'defeat remains visible');
    }finally{viewer.dispose();}
  });
});

test('mobile replay feedback stays on screen for simultaneous damage, recovery and energy',async()=>{
  const h=controllerHarness({drawActor:null});h.canvas.width=320;h.canvas.height=560;
  const ctx=h.canvas.getContext('2d'),stroke=ctx.strokeText.bind(ctx),labels=[];
  ctx.strokeText=(text,x,y,...rest)=>{
    if(/^[−+]/.test(text)){
      labels.push(screenTextBox(ctx,text,x,y,rest[0]));
    }
    stroke(text,x,y,...rest);
  };
  const battle=replay();battle.frames[1].actors[0].hero.x=1500;battle.frames[1].actors[1].hero.x=1510;
  battle.frames[1].events=[{type:'damage',actorId:'a',targetId:'b',amount:100000,critical:true,atMs:500},
    {type:'damage',actorId:'b',targetId:'a',amount:85000,atMs:500},
    {type:'heal',actorId:'a',targetId:'a',amount:50,atMs:500},
    {type:'energy',actorId:'b',targetId:'b',amount:25,atMs:500}];
  const before=JSON.stringify(battle);
  await withPresentation({MarePlayerVisual:{create:()=>({ready:Promise.resolve(),prepareVisual:async()=>true,drawPeer:()=>true})}},async()=>{
    const viewer=V.create(h.options);
    try{
      await viewer.load(battle);labels.length=0;viewer.seek(500);
      assert.equal(labels.length,4,'all four confirmed feedback categories are painted');
      for(const label of labels)assert(label.left>=3&&label.right<=317,'feedback remains in the playfield: '+JSON.stringify(label));
      assert.equal(JSON.stringify(battle),before,'feedback never edits authoritative events');
    }finally{viewer.dispose();}
  });
});

test('paired hurt shows actual health lost after defense once and unmatched hurt stays visible',async()=>{
  const h=controllerHarness(),ctx=h.canvas.getContext('2d'),stroke=ctx.strokeText.bind(ctx),labels=[];
  ctx.strokeText=(text,...args)=>{if(text.startsWith('−'))labels.push(text);stroke(text,...args);};
  const battle=replay();battle.frames[1].events=[
    {type:'damage',actorId:'a',targetId:'b',amount:53,critical:true,atMs:450},
    {type:'hurt',actorId:'b',amount:35},
    {type:'hurt',actorId:'a',amount:12},
  ];
  const viewer=V.create(h.options);
  try{await viewer.load(battle);labels.length=0;viewer.seek(500);assert.deepEqual(labels.sort(),['−12','−35']);}
  finally{viewer.dispose();}
});

test('a confirmed zero-loss receipt suppresses the source damage number',async()=>{
  const h=controllerHarness(),ctx=h.canvas.getContext('2d'),stroke=ctx.strokeText.bind(ctx),labels=[];
  ctx.strokeText=(text,...args)=>{labels.push(text);stroke(text,...args);};
  const battle=replay();battle.frames[1].events=[
    {type:'damage',actorId:'a',targetId:'b',amount:53,critical:true,atMs:450},
    {type:'hurt',actorId:'b',amount:0,atMs:500},
  ];
  const viewer=V.create(h.options);
  try{await viewer.load(battle);labels.length=0;viewer.seek(500);assert.deepEqual(labels,[],'zero actual loss must not produce a damage label');}
  finally{viewer.dispose();}
});

test('a confirmed parry replaces the source damage with its block feedback',async()=>{
  const h=controllerHarness(),ctx=h.canvas.getContext('2d'),stroke=ctx.strokeText.bind(ctx),labels=[];
  ctx.strokeText=(text,...args)=>{labels.push(text);stroke(text,...args);};
  const battle=replay();battle.frames[1].events=[
    {type:'damage',actorId:'a',targetId:'b',amount:53,atMs:450},
    {type:'block',actorId:'b',atMs:500},
  ];
  const viewer=V.create(h.options);
  try{await viewer.load(battle);labels.length=0;viewer.seek(500);assert.deepEqual(labels,['APAROU']);}
  finally{viewer.dispose();}
});

test('confirmed talent triggers retain shield and status notices in the replay',async()=>{
  const h=controllerHarness(),ctx=h.canvas.getContext('2d'),stroke=ctx.strokeText.bind(ctx),labels=[];
  ctx.strokeText=(text,...args)=>{labels.push(text);stroke(text,...args);};
  const battle=replay();battle.frames[1].events=[
    {type:'talent',actorId:'a',kind:'energyShield',atMs:500},
    {type:'talent',actorId:'a',kind:'immortal',atMs:500},
    {type:'talent',actorId:'b',kind:'guardianAngel',atMs:500},
    {type:'talent',actorId:'b',kind:'emp',atMs:500},
    {type:'status',actorId:'b',text:'PROTEÇÃO',atMs:500},
  ];
  const viewer=V.create(h.options);
  try{await viewer.load(battle);labels.length=0;viewer.seek(500);assert.deepEqual(labels,['ESCUDO DE ENERGIA','IMORTAL','ANJO GUARDIÃO','PULSO EMP','PROTEÇÃO']);}
  finally{viewer.dispose();}
});

test('critical feedback completes its fade and expires according to replay time',async()=>{
  const h=controllerHarness(),ctx=h.canvas.getContext('2d'),stroke=ctx.strokeText.bind(ctx),labels=[];
  ctx.strokeText=(text,...args)=>{if(text.startsWith('−'))labels.push(text);stroke(text,...args);};
  const battle=replay();battle.durationMs=2000;battle.frames[1].events[0].critical=true;
  battle.frames[2]={...structuredClone(battle.frames[1]),atMs:2000,events:[]};
  const viewer=V.create(h.options);
  try{
    await viewer.load(battle);labels.length=0;viewer.seek(1700);
    assert.deepEqual(labels,['−20'],'critical feedback remains during its final fade');
    labels.length=0;viewer.seek(1900);assert.deepEqual(labels,[],'expired feedback is not drawn');
    viewer.seek(1700);assert.deepEqual(labels,['−20'],'seeking restores the same confirmed effect');
  }finally{viewer.dispose();}
});

async function withPresentation(overrides,run){
  const saved=new Map(Object.keys(overrides).map(key=>[key,globalThis[key]]));
  Object.assign(globalThis,overrides);
  try{return await run();}finally{for(const [key,value] of saved){if(value===undefined)delete globalThis[key];else globalThis[key]=value;}}
}

for(const outcome of ['pending','failed'])test('replay entry remains ready while its distinct body aura images are '+outcome,async()=>{
  const requested=[],battle=replay(),h=controllerHarness();
  battle.actors[0].fruitId='akuma_yami_yami';
  battle.actors[1].fruitId='akuma_beri_beri';
  for(const frame of battle.frames)frame.actors[1].fruitId='akuma_mera_mera';
  const before=JSON.stringify(battle);
  let finish;const pending=new Promise(resolve=>{finish=resolve;});
  await withPresentation({MareFruitBodyAura:{has:id=>['akuma_yami_yami','akuma_mera_mera'].includes(id),
    preload(id){requested.push(id);return outcome==='pending'?pending:Promise.resolve(false);}}},async()=>{
    const viewer=V.create(h.options);let loading;
    try{
      loading=viewer.load(battle);
      const ready=await Promise.race([loading,new Promise(resolve=>setImmediate(()=>resolve(false)))]);
      assert.equal(ready,true,'cosmetic material downloads cannot delay the duel');
      assert.deepEqual(requested,['akuma_yami_yami','akuma_mera_mera']);
      assert.equal(viewer.snapshot().paintedActors,2);
      assert.equal(viewer.play(),true);
      assert.equal(JSON.stringify(battle),before,'preloading must leave the recorded battle unchanged');
    }finally{finish(false);await loading;viewer.dispose();}
  });
});

test('transformed replay waits for the current Zoan sprite pack without requiring a human wardrobe',async()=>{
  let finish,prepared=false;
  const ready=new Promise(resolve=>{finish=()=>{prepared=true;resolve(true);};});
  const battle=replay();
  for(const frame of battle.frames)for(const actor of frame.actors)Object.assign(actor,{transformed:true,fruitId:'akuma_uma_uma'});
  const h=controllerHarness({drawActor:null});
  await withPresentation({MarePlayerVisual:null,
    MareSpriteCombatV2Data:{uma:{legacyHeight:44,worldHeight:44,world_scale:2}},
    MareSpriteCombatV2:{fruits:{akuma_uma_uma:'uma'},prepare:()=>ready,draw(ctx,key,x,y){if(!prepared)return false;ctx.fillRect(x-20,y-100,40,100);return true;}}},async()=>{
    const viewer=V.create(h.options),loaded=viewer.load(battle);loaded.catch(()=>{});
    try{
      await new Promise(resolve=>setImmediate(resolve));
      assert.equal(viewer.snapshot().ready,false,'unprepared forms cannot start a replay');
      assert.equal(viewer.play(),false);
      finish();assert.equal(await loaded,true);
      assert.equal(viewer.snapshot().paintedActors,2);
    }finally{finish();await loaded.catch(()=>{});viewer.dispose();}
  });
});

test('the recorded Zoan special uses the approved larger form and its facing while its body aura follows the sprite',async()=>{
  const draws=[],auras=[],battle=replay();
  for(const frame of battle.frames)for(const actor of frame.actors)Object.assign(actor,{transformed:true,fruitId:'akuma_uma_uma'});
  Object.assign(battle.frames[1].actors[0].pose,{special:true,action:'special',fruitId:'akuma_uma_uma',hitRatio:.6});
  const h=controllerHarness({drawActor:null});
  await withPresentation({MarePlayerVisual:null,
    MareSpriteCombatV2Data:{uma:{legacyHeight:44,worldHeight:44,world_scale:2,world_header_height:136}},
    MareSpriteCombatV2:{fruits:{akuma_uma_uma:'uma'},prepare:async()=>true,draw(ctx,key,x,y,options){draws.push({key,options});ctx.fillRect(x-20,y-100,40,100);return true;}},
    MareFruitBodyAura:{draw(ctx,id,x,y,time,scale,body){auras.push({id,x,y,time,scale});return body(ctx,x,y);}}},async()=>{
    const viewer=V.create(h.options);
    try{
      await viewer.load(battle);draws.length=0;auras.length=0;viewer.seek(700);
      const special=draws.find(call=>call.options.action==='special');
      assert(special,'the authoritative special cannot become a basic attack');
      assert.equal(special.options.direction,'east');
      assert.equal(special.options.progress,.5);
      assert.equal(special.options.hitRatio,.6);
      assert.equal(special.options.scale,74/48*2);
      assert(auras.some(call=>call.id==='akuma_uma_uma'&&call.x===1450&&call.y===1180&&call.time===.7));
    }finally{viewer.dispose();}
  });
});

test('several impacts on one opponent are stacked without hiding another damage number',async()=>{
  const h=controllerHarness(),ctx=h.canvas.getContext('2d'),stroke=ctx.strokeText.bind(ctx),labels=[];
  ctx.strokeText=(text,x,y,...rest)=>{if(text.startsWith('−'))labels.push(screenTextBox(ctx,text,x,y,rest[0]));stroke(text,x,y,...rest);};
  const battle=replay();battle.frames[1].events=[1,2,3].map(seq=>({seq,type:'damage',actorId:'a',targetId:'b',amount:100*seq,atMs:500}));
  const viewer=V.create(h.options);
  try{await viewer.load(battle);viewer.seek(500);
    assert.equal(labels.length,3);
    assert.equal(new Set(labels.map(label=>label.y)).size,3,'same-target damage cannot share the same baseline');
  }finally{viewer.dispose();}
});

test('stacked melee damage remains outside the fighters nameplates as it rises',async()=>{
  const h=controllerHarness({drawActor:null}),ctx=h.canvas.getContext('2d'),stroke=ctx.strokeText.bind(ctx),labels=[];
  ctx.strokeText=(text,x,y,...rest)=>{if(['Coruja','Aurora'].includes(text)||text.startsWith('−'))
    labels.push(screenTextBox(ctx,text,x,y,rest[0]));stroke(text,x,y,...rest);};
  const battle=replay();battle.frames[1].events=[1,2,3].map(seq=>({seq,type:'damage',actorId:'a',targetId:'b',amount:100*seq,atMs:500}));
  await withPresentation({MarePlayerVisual:{create:()=>({ready:Promise.resolve(),prepareVisual:async()=>true,drawPeer:()=>true})}},async()=>{
    const viewer=V.create(h.options);
    try{
      await viewer.load(battle);labels.length=0;viewer.seek(500);
      for(const damage of labels.filter(label=>label.text.startsWith('−')))for(const name of labels.filter(label=>!label.text.startsWith('−'))){
        const overlapY=damage.y-damage.height<name.y&&damage.y>name.y-name.height;
        if(overlapY)assert(damage.x+damage.width/2<name.x-name.width/2||damage.x-damage.width/2>name.x+name.width/2,
          damage.text+' must not cover '+name.text);
      }
    }finally{viewer.dispose();}
  });
});

test('advanced fruit effects are prepared and rendered around the actors from recorded relative clocks only',async()=>{
  const battle=replay(),phases=[],effects=[];
  for(const frame of battle.frames)frame.actors[0].fruitId='akuma_tori_phoenix';
  battle.frames[1].actors[0].fruitVisual={advanced:{room:null,jobs:[],trails:[],
    rankS:{time:.5,jobs:[{kind:'phoenixDash',started:.5,duration:.97,origin:{x:1450,y:1180},direction:[1,0],targetId:'b',hit:true}],burns:[]}}};
  const original=JSON.stringify(battle),h=controllerHarness({drawActor(){phases.push('actor');return true;}});
  let prepared=false;
  await withPresentation({MareRankA:{has:id=>id==='akuma_tori_phoenix',preload:async()=>{prepared=true;return true;},
    cast(){throw Error('presentation cannot cast');},step(){throw Error('presentation cannot run damage');},
    draw(ctx,state,now,enemies,layer,hero){phases.push(layer);effects.push({state,now,enemies,layer,hero});}}},async()=>{
    const viewer=V.create(h.options);
    try{
      await viewer.load(battle);assert(prepared,'the first exclusive effect is ready before playback');
      phases.length=0;viewer.seek(700);
      assert.deepEqual(phases,['back','actor','actor','front']);
      assert.equal(effects[0].now,.7);
      assert.equal(effects[0].state.rankS.jobs[0].started,.5);
      assert.deepEqual(effects[0].enemies.map(e=>({id:e.id,x:e.x,y:e.y})),[{id:'b',x:1550,y:1180}]);
      assert.equal(effects[0].hero.x,1450);
      assert.equal(JSON.stringify(battle),original);
    }finally{viewer.dispose();}
  });
});

test('Zoro prepares and plays his authored class special while a fruit punch temporarily hides the weapon',async()=>{
  const battle=replay(),prepared=[],drawn=[];
  battle.actors[0].equipment.visual_completo={def:187};
  Object.assign(battle.frames[1].actors[0].pose,{skillIndex:0});
  const h=controllerHarness({drawActor:null});
  const full={skinId:p=>p.equipment?.visual_completo?.def===187?'visual_completo_zoro':null,
    equipped:p=>p.equipment?.visual_completo?.def===187};
  await withPresentation({MareVisualCompletoRenderer:full,
    MarePlayerVisual:{create:()=>({ready:Promise.resolve(),prepareVisual:async(_p,options)=>{prepared.push(options.action);return true;},
      drawPeer(ctx,p,options){drawn.push({id:p.id,options});ctx.fillRect(options.x,options.y-80,30,80);return true;}})}},async()=>{
    const viewer=V.create(h.options);
    try{
      await viewer.load(battle);viewer.seek(700);
      assert(prepared.includes('specialTide'),'the class-specific sheet is ready before the duel');
      assert(drawn.some(call=>call.id==='duel-1:a'&&call.options.action==='specialTide'));
      Object.assign(battle.frames[1].actors[0].pose,{weaponless:true});
      await viewer.load(battle);drawn.length=0;viewer.seek(700);
      assert(drawn.some(call=>call.id==='duel-1:a'&&call.options.action==='attack-unarmed'&&call.options.weaponless));
      drawn.length=0;viewer.seek(1000);
      assert(drawn.some(call=>call.id==='duel-1:a'&&call.options.action==='idle'&&!call.options.weaponless),'the weapon returns with the original facing after the cast');
    }finally{viewer.dispose();}
  });
});

test('defeat presentation follows the recorded clock when seeking and holds the final fallen pose',async()=>{
  const battle=replay(),drawn=[],prepared=[];
  battle.frames[1].actors[1].hp=0;
  const h=controllerHarness({drawActor:null});
  await withPresentation({MarePlayerVisual:{create:()=>({ready:Promise.resolve(),
    prepareVisual:async(_p,o)=>{prepared.push(o.action);return true;},
    drawPeer(ctx,p,o){drawn.push({id:p.id,action:o.action,progress:o.progress});ctx.fillRect(o.x,o.y-20,10,20);return true;}})}},async()=>{
    const viewer=V.create(h.options);
    try{
      await viewer.load(battle);assert(prepared.includes('death'));
      drawn.length=0;viewer.seek(700);
      assert.equal(drawn.findLast(p=>p.id==='duel-1:b').action,'death');
      assert.equal(drawn.findLast(p=>p.id==='duel-1:b').progress,200/900);
      drawn.length=0;viewer.seek(1000);
      assert.equal(drawn.findLast(p=>p.id==='duel-1:b').progress,1);
      drawn.length=0;viewer.seek(0);
      assert.equal(drawn.findLast(p=>p.id==='duel-1:b').action,'walk');
      drawn.length=0;viewer.seek(700);
      assert.equal(drawn.findLast(p=>p.id==='duel-1:b').progress,200/900);
    }finally{viewer.dispose();}
  });
});

test('seeking derives each defeat from its own confirmed zero-health interval',()=>{
  const battle=replay();
  battle.frames=[0,100,300,500,1000].map((atMs,index)=>({atMs,events:[],actors:[
    {...battle.frames[0].actors[0]},
    {...battle.frames[0].actors[1],hp:[100,0,100,0,0][index]}
  ]}));
  const original=JSON.stringify(battle);
  const sample=ms=>V.sampleReplay(battle,ms).actors[1];
  assert.equal(sample(50).defeatProgress,null,'future defeat is not shown early');
  assert.equal(sample(200).defeatProgress,100/900);
  assert.equal(sample(450).defeatProgress,null,'revival ends the earlier fallen pose');
  assert.equal(sample(700).defeatProgress,200/900,'a later defeat starts a fresh fall');
  assert.equal(sample(1000).defeatProgress,1,'the completed replay holds the fallen frame');
  assert.equal(sample(200).defeatProgress,100/900,'rewind does not retain the later defeat clock');
  assert.equal(JSON.stringify(battle),original,'presentation never edits recorded health or timing');
});

test('Phoenix visual tails keep renderer identity after a job ends and cannot leak across a rewind',async()=>{
  const battle=replay(),states=[],h=controllerHarness();
  for(const frame of battle.frames)frame.actors[0].fruitId='akuma_tori_phoenix';
  battle.frames[0].actors[0].fruitVisual={advanced:{room:null,jobs:[],trails:[],rankS:{time:0,
    jobs:[{id:1,kind:'phoenixDash',started:0,duration:.4,origin:{x:1200,y:1180},direction:[1,0]}],burns:[]}}};
  await withPresentation({MareRankA:{has:()=>true,preload:async()=>true,
    draw(ctx,state,now,enemies,layer){if(layer==='front')states.push({rankS:state.rankS,jobs:state.rankS.jobs.slice(),now});}}},async()=>{
    const viewer=V.create(h.options);
    try{
      await viewer.load(battle);const initial=states.at(-1).rankS;
      viewer.seek(600);
      assert.equal(states.at(-1).now,.6,'the renderer receives the short tail after the live job leaves the snapshot');
      assert.strictEqual(states.at(-1).rankS,initial,'RankS tracks tail art by visual state identity');
      assert.deepEqual(states.at(-1).jobs,[],'finished jobs are not replayed as live casts');
      viewer.seek(0);
      assert.notStrictEqual(states.at(-1).rankS,initial,'rewinding starts a fresh presentation state');
      const count=states.length;viewer.seek(950);
      assert.equal(states.length,count,'the expired visual tail must stop drawing');
    }finally{viewer.dispose();}
  });
});

test('the authored Hie freeze stops as soon as the server breaks it even while the visual job remains',async()=>{
  const sandbox={};require('node:vm').runInNewContext(fs.readFileSync(path.join(__dirname,'../rank-s-rework.js'),'utf8'),sandbox);
  const battle=replay(),painted=[],h=controllerHarness();
  for(const frame of battle.frames){
    frame.actors[0].fruitId='akuma_hie_hie';
    frame.actors[0].fruitVisual={advanced:{room:null,jobs:[],trails:[],rankS:{time:frame.atMs/1000,
      jobs:[{id:1,kind:'hieFreeze',targetId:'b',started:0,duration:3,origin:{x:1200,y:1180},direction:[1,0]}],burns:[]}}};
    frame.actors[1].rankSFreezeUntil=frame.atMs<500?2:0;
  }
  await withPresentation({MareRankA:{has:()=>true,preload:async()=>true,
    draw(ctx,state,now,enemies,layer,hero){
      for(const job of state.rankS.jobs)sandbox.MareRankSRework.draw(ctx,job,now-job.started,enemies,layer,hero,
        (ctx,key)=>painted.push(key),{},()=>[]);
    }}},async()=>{
    const viewer=V.create(h.options);
    try{
      await viewer.load(battle);painted.length=0;viewer.seek(100);
      assert.deepEqual(painted,['hieFreeze'],'the active freeze paints its authored shell');
      painted.length=0;viewer.seek(600);
      assert.deepEqual(painted,[],'an explicit server break removes ice without waiting for the job timeout');
    }finally{viewer.dispose();}
  });
});
