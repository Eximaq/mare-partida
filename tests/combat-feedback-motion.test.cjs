'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {createCanvas,GlobalFonts}=require('@napi-rs/canvas');
const Feedback=require('../combat-feedback.js');
assert.ok(GlobalFonts.registerFromPath(path.join(__dirname,'../assets/ui/fonts/interface/InterVariable.woff2'),'Kaizoku Inter'),'the approved game font is available for geometry tests');

const variants=[
 {type:'normal',amount:12345678},
 {type:'critical',amount:12345678},
 {type:'incoming',amount:12345678},
 {type:'incoming',amount:12345678,critical:true},
 {type:'heal',amount:12345678},
 {type:'energy',amount:12345678},
 {type:'dodge'}, {type:'miss'}, {type:'block'}, {type:'shield'},
 {type:'status',text:'PROTEÇÃO / ÍMPETO / ÁGUA'},
];

function pixelsBounds(pixels,width,height){
 let left=width,top=height,right=-1,bottom=-1;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  if(pixels[(y*width+x)*4+3]<3)continue;
  left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x+1);bottom=Math.max(bottom,y+1);
 }
 return right<0?null:{left,top,right,bottom,width:right-left,height:bottom-top};
}

function render(variant,progress,options={},api=Feedback){
 const canvas=createCanvas(420,240),ctx=canvas.getContext('2d'),scale=options.scale||1;
 ctx.scale(scale,scale);
 const effect=api.create({...variant,x:210/scale,y:150/scale,lane:0});
 effect.life=effect.max*(1-progress);
 const result=api.draw(ctx,effect,options),pixels=ctx.getImageData(0,0,420,240).data;
 return {effect,result,pixels,bounds:pixelsBounds(pixels,420,240)};
}

test('critical impact has a brief visible pop that settles within 200ms',()=>{
 const critical={type:'critical',amount:12345};
 const entry=[0,.035,.07,.11].map(seconds=>render(critical,seconds/1.35).bounds.width);
 assert.ok(Math.max(...entry)-Math.min(...entry)>=2,'the first impact changes size instead of only drifting upward');
 const settled=[.21,.35,.55].map(seconds=>render(critical,seconds/1.35).bounds.width);
 assert.ok(Math.max(...settled)-Math.min(...settled)<=1,'the number settles promptly for reading');
});

test('every animated symbol and number stays within the declared label bounds',()=>{
 for(const variant of variants)for(const scale of [.65,1,2])for(const maxWidth of [48,142,176])for(const progress of [0,.05,.12,.3,.65,.9]){
  const {result,bounds}=render(variant,progress,{scale,maxWidth});
  const description=JSON.stringify({variant,scale,maxWidth,progress,result,bounds});
  assert.ok(bounds,description);
  assert.ok(result.width*scale<=maxWidth+.01,'mobile width budget: '+description);
  assert.ok(bounds.height<=36,'three 38px lanes retain vertical breathing room: '+description);
  assert.ok(bounds.left>=Math.floor(result.left*scale)-1,'left bound: '+description);
  assert.ok(bounds.right<=Math.ceil(result.right*scale)+1,'right bound: '+description);
  assert.ok(bounds.top>=Math.floor(result.top*scale)-1,'top bound: '+description);
  assert.ok(bounds.bottom<=Math.ceil(result.bottom*scale)+1,'bottom bound: '+description);
 }
});

test('reduced motion keeps the complete rendered feedback still before its fade',()=>{
 for(const variant of variants){
  const first=render(variant,.05,{reducedMotion:true}),later=render(variant,.55,{reducedMotion:true});
  assert.deepEqual(later.pixels,first.pixels,variant.type+' must not pulse, turn or drift in reduced motion');
 }
});

test('replaying or seeking to the same age reproduces identical pixels without editing the event',()=>{
 const canvas=createCanvas(420,240),ctx=canvas.getContext('2d');
 for(const variant of variants){
  const effect=Feedback.create({...variant,x:210,y:150});
  function frame(progress){
   ctx.clearRect(0,0,420,240);effect.life=effect.max*(1-progress);
   const before={...effect};delete before.metrics;
   Feedback.draw(ctx,effect);
   const after={...effect};delete after.metrics;
   assert.deepEqual(after,before,'drawing cannot change the confirmed amount or event clock');
   return ctx.getImageData(0,0,420,240).data;
  }
  const first=frame(.1);frame(.8);frame(.02);
  assert.deepEqual(frame(.1),first,variant.type+' seeking must not depend on draw order');
 }
});

test('animated bursts retain the three-lane and global queue limits without losing summed damage',()=>{
 const ring={ring:true,life:1},effects=[ring];
 for(let index=0;index<20;index++)Feedback.enqueue(effects,{type:'critical',amount:7,targetId:'target',x:210,y:150});
 const labels=effects.filter(effect=>effect.combatFeedback);
 assert.equal(labels.length,3);assert.equal(new Set(labels.map(effect=>effect.lane)).size,3);
 assert.equal(labels.reduce((total,effect)=>total+effect.amount,0),140);
 for(let index=0;index<100;index++)Feedback.enqueue(effects,{type:'normal',amount:1,targetId:'target-'+index,x:210,y:150});
 assert.equal(effects.filter(effect=>effect.combatFeedback).length,48);
 assert.ok(effects.includes(ring),'feedback must preserve other combat visuals');
});

test('drawing all variants needs only the existing clock and canvas paths',()=>{
 const forbidden=name=>()=>{throw Error('unexpected presentation side effect: '+name);};
 const math=Object.create(Math);math.random=forbidden('Math.random');
 const sandbox={Intl,Math:math,Date:{now:forbidden('Date.now')},
  performance:{now:forbidden('performance.now')},requestAnimationFrame:forbidden('requestAnimationFrame'),
  setTimeout:forbidden('setTimeout'),setInterval:forbidden('setInterval'),
  Image:forbidden('Image'),fetch:forbidden('fetch')};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../combat-feedback.js'),'utf8'),sandbox);
 for(const variant of variants)for(const progress of [0,.05,.2,.8]){
  assert.ok(render(variant,progress,{},sandbox.MareCombatFeedback).bounds);
 }
});

test('the real Coliseu keeps animated feedback in separate mobile columns at both pixel densities',async()=>{
 const arenaSource=fs.readFileSync(path.join(__dirname,'../coliseu-arena.js'),'utf8');
 for(const ratio of [1,2]){
  const painted=[],instrumented={...Feedback,draw(ctx,effect,options){
   const transform=ctx.getTransform(),result=Feedback.draw(ctx,effect,options);
   if(result)painted.push({target:effect.targetId,
    left:(result.left*transform.a+transform.e)/ratio,right:(result.right*transform.a+transform.e)/ratio});
   return result;
  }};
  const sandbox={MareCombatFeedback:instrumented,devicePixelRatio:ratio,module:{exports:{}},require,structuredClone};
  vm.runInNewContext(arenaSource,sandbox);
  const canvas=createCanvas(320*ratio,560*ratio),actors=[
   {id:'a',name:'Coruja',classId:'sword',equipment:{}},
   {id:'b',name:'Aurora',classId:'brawler',equipment:{}},
  ],states=[
   {id:'a',hp:750,maxHP:1000,hero:{x:1495,y:1180,direction:'right',moving:false}},
   {id:'b',hp:800,maxHP:1000,hero:{x:1505,y:1180,direction:'left',moving:false}},
  ];
  const replay={id:'motion-mobile',mapId:'dressrosa-colosseum',durationMs:2500,challengerId:'a',winnerId:'a',result:'win',pointDelta:10,actors,
   frames:[{atMs:0,actors:states,events:[]},{atMs:500,actors:states,events:[
    {type:'damage',actorId:'a',targetId:'b',amount:123456789,critical:true,atMs:500},
    {type:'damage',actorId:'b',targetId:'a',amount:987654321,atMs:500},
    {type:'heal',actorId:'a',targetId:'a',amount:123456,atMs:500},
    {type:'energy',actorId:'b',targetId:'b',amount:123456,atMs:500},
    {type:'talent',actorId:'a',kind:'energyShield',atMs:500},
    {type:'dodge',actorId:'b',targetId:'b',atMs:500},
   ]},{atMs:2500,actors:states,events:[]}]};
  const before=JSON.stringify(replay),stage={prepare:async()=>{},ground(){},props:()=>[],foreground(){},dispose(){}};
  const viewer=sandbox.module.exports.create({canvas,document:{hidden:false},drawActor:()=>true,
   loadMap:async()=>({layout:{width:3072,height:2304},createRenderer:()=>stage}),requestFrame:()=>1,cancelFrame(){}});
  try{
   await viewer.load(replay);
   for(const time of [500,535,570,610,710,950,1400]){
    painted.length=0;viewer.seek(time);
    assert.equal(painted.length,6,'all six confirmed notices are still visible at '+time);
    for(const label of painted){
     assert.ok(label.left>=5&&label.right<=315,'the full animated label fits 320px: '+JSON.stringify({ratio,time,label}));
     assert.ok(label.target==='a'?label.right<=155:label.left>=165,'the opposing columns do not meet: '+JSON.stringify({ratio,time,label}));
    }
   }
   assert.equal(JSON.stringify(replay),before);
  }finally{viewer.dispose();}
 }
});
