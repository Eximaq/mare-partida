'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createCanvas}=require('@napi-rs/canvas');
const file=path.join(__dirname,'../world-reactions.js'),reactions=fs.existsSync(file)?require(file):{};
const map=()=>({id:'dawn',width:960,height:720,terrainWalkable:(x,y)=>y<260,colliders:[]});
const environment={density:1,windX:.8,windY:.2,windStrength:.65,rain:0,waterAt:(x,y)=>x>=0&&x<960&&y>=260&&y<720,skyAt:()=>true};
const camera={x:0,y:0,width:512,height:512};
function instance(options={}){assert.equal(typeof reactions.create,'function','the event-driven reaction runtime is available');return reactions.create({createCanvas,...options});}
function update(e,m,dt=.016,extra={}){return e.update(m,dt,{camera,width:512,height:512,environment,...extra});}
function frame(e,m,view=camera,w=512,h=512){const c=createCanvas(w,h),ctx=c.getContext('2d');ctx.translate(-view.x,-view.y);e.ground(ctx,m,view,w,h);for(const effect of e.effects())e.draw(ctx,effect,view,w,h);e.lighting(ctx,m,view,w,h);return c;}
const pixels=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data;
const samePixels=(a,b)=>Buffer.from(a.buffer,a.byteOffset,a.byteLength).equals(Buffer.from(b.buffer,b.byteOffset,b.byteLength));
const visible=c=>pixels(c).some((value,index)=>index%4===3&&value>0);
const hammer=(id='hammer-1',extra={})=>({id,kind:'smith-forge',sourceId:'smith',x:140,y:170,base:200,humanHeight:105,...extra});

// Catches continuous emissions or effects without an actual action contact.
test('a visible forge contact creates a short reaction and idle time creates nothing',()=>{
  const e=instance(),m=map();update(e,m);for(let i=0;i<30;i++)update(e,m,.1);
  assert.equal(e.effects().length,0);assert.equal(visible(frame(e,m)),false);
  assert.equal(e.emit(hammer()),true);assert.equal(e.effects().length,1);assert.ok(visible(frame(e,m)));
  for(let i=0;i<20;i++)update(e,m,.1);
  assert.equal(e.effects().length,0);assert.equal(visible(frame(e,m)),false);
});

// Catches repeated contacts, malformed coordinates and offscreen bursts consuming the pool.
test('duplicate, invalid and offscreen events do not create extra reactions',()=>{
  const e=instance(),m=map();update(e,m);
  assert.equal(e.emit(hammer()),true);assert.equal(e.emit(hammer()),false);
  assert.equal(e.emit(hammer('invalid',{x:NaN})),false);
  assert.equal(e.emit(hammer('far',{x:900,y:680})),false);
  assert.equal(e.emit(hammer('other-map',{mapId:'baratie'})),false);
  assert.equal(e.emit({...hammer('unknown'),kind:'combat-hit'}),false);
  assert.equal(e.effects().length,1);
});

// Catches growing arrays or replaying a backlog when many actors produce contacts together.
test('an event storm stays within twenty-four pooled effects and slots are reusable',()=>{
  const e=instance(),m=map();update(e,m);let accepted=0;
  for(let i=0;i<200;i++)accepted+=Number(e.emit(hammer('burst-'+i,{sourceId:'smith-'+i,x:50+i%20*16})));
  assert.ok(accepted>0&&accepted<=24);assert.ok(e.effects().length<=24);assert.ok(e.snapshot().capacity<=24);
  for(let i=0;i<20;i++)update(e,m,.1);
  assert.equal(e.effects().length,0);assert.equal(e.emit(hammer('after-expiry')),true);
});

// Catches accepting arbitrary blue/blocked terrain as water or splashing across the shoreline.
test('fishing effects require confirmed water including the ripple footprint',()=>{
  const e=instance(),m=map();update(e,m);
  const event={id:'cast',kind:'fisher-cast',sourceId:'fisher',x:170,y:200,base:230,targetX:210,targetY:310,humanHeight:105,duration:2};
  assert.equal(e.emit({...event,id:'dry',targetY:200}),false);
  assert.equal(e.emit({...event,id:'edge',targetY:262}),false);
  assert.equal(e.emit(event),true);
  assert.ok(visible(frame(e,m)));
  const unknown=instance();update(unknown,m,.016,{environment:{density:1,skyAt:()=>true}});
  assert.equal(unknown.emit({...event,id:'unknown-water'}),false);
});

// Catches private timers, accumulated hidden time, and repeated actions on resume.
test('pause and hidden frames freeze reactions and reject contacts without a resume jump',()=>{
  const e=instance(),m=map();update(e,m);e.emit(hammer());update(e,m,.1);
  const before=pixels(frame(e,m)),time=e.snapshot().time;
  update(e,m,20,{paused:true});assert.ok(samePixels(pixels(frame(e,m)),before));
  assert.equal(e.emit(hammer('paused')),false);
  update(e,m,30,{hidden:true});assert.equal(e.snapshot().time,time);assert.equal(visible(frame(e,m)),false);
  update(e,m,30);assert.ok(samePixels(pixels(frame(e,m)),before));
  update(e,m,.05);assert.equal(samePixels(pixels(frame(e,m)),before),false);
});

// Catches bursts being replayed while reduced motion is enabled or when switching scenes.
test('reduced motion rejects new reactions and map changes discard the previous scene',()=>{
  const e=instance(),m=map();update(e,m);e.emit(hammer());update(e,m,.1);
  const time=e.snapshot().time;update(e,m,10,{reduced:true});assert.equal(e.snapshot().time,time);
  assert.equal(e.emit(hammer('reduced')),false);assert.equal(visible(frame(e,m)),false);
  const next={...map(),id:'orange'};update(e,next,.1);assert.equal(e.effects().length,0);
  assert.equal(visible(frame(e,m)),false);
});

// Catches optional raster creation slowing initial entry or being repeated per event/frame.
test('small reaction textures are prepared only after a drawn frame and then shared',()=>{
  let allocations=0;const e=instance({createCanvas:(w,h)=>{allocations++;return createCanvas(w,h);}}),m=map();
  update(e,m);e.emit(hammer());assert.equal(allocations,0);frame(e,m);assert.equal(allocations,0);
  update(e,m);frame(e,m);assert.ok(allocations>0&&allocations<=2);assert.ok(e.snapshot().cachePixels<=16384);
  const count=allocations;for(let i=0;i<20;i++){e.emit(hammer('next-'+i,{sourceId:'smith-'+i}));update(e,m);frame(e,m);}
  assert.equal(allocations,count);
});

// Catches applying screen coordinates twice when a camera pans over an existing effect.
test('reactions stay attached to world coordinates across camera movement',()=>{
  const e=instance(),m=map();update(e,m);e.emit(hammer());frame(e,m);update(e,m,.06);
  const a=frame(e,m,{x:0,y:0},420,300),b=frame(e,m,{x:100,y:0},320,300);
  assert.ok(samePixels(a.getContext('2d').getImageData(100,0,320,300).data,pixels(b)));
});

// Catches replacing a pan toss with an unrelated particle stream or losing its ground-depth anchor.
test('a cook toss lifts food above the pan then finishes without moving its depth anchor',()=>{
  const e=instance(),m=map();update(e,m);
  assert.equal(e.emit({id:'pan-1',kind:'cook-toss',sourceId:'cook',x:210,y:190,base:240,humanHeight:105,duration:.8}),true);
  for(let i=0;i<3;i++)update(e,m,.08);
  const c=frame(e,m);assert.equal(e.effects()[0].base,240);
  assert.ok(c.getContext('2d').getImageData(180,140,60,40).data.some((v,i)=>i%4===3&&v>0),'food follows an elevated arc');
  for(let i=0;i<20;i++)update(e,m,.1);assert.equal(e.effects().length,0);
});

// Catches the line detaching from an actor's live hand/rod during an action.
test('a live fishing anchor follows the rod while the water target stays fixed',()=>{
  const e=instance(),m=map(),anchor={x:160,y:160,base:230};update(e,m);
  assert.equal(e.emit({id:'line-1',kind:'fisher-cast',sourceId:'fisher',x:160,y:160,base:230,anchor,targetX:260,targetY:330,duration:2}),true);
  for(let i=0;i<7;i++)update(e,m,.1);
  const a=pixels(frame(e,m));anchor.x=190;anchor.y=150;
  assert.equal(samePixels(pixels(frame(e,m)),a),false);
  assert.deepEqual(anchor,{x:190,y:150,base:230},'rendering cannot move the actor');
});

// Catches dust inside a kitchen or footsteps being fabricated in impassable sea.
test('foot contacts distinguish dry ground, wet exposed ground and sheltered floors',()=>{
  const m=map(),step={id:'foot-1',kind:'step',sourceId:'porter',x:140,y:180,base:180};
  const dry=instance();update(dry,m);assert.equal(dry.emit(step),true);update(dry,m,.08);
  const wet=instance();update(wet,m,.016,{environment:{...environment,rain:.8}});assert.equal(wet.emit(step),true);update(wet,m,.08,{environment:{...environment,rain:.8}});
  assert.equal(samePixels(pixels(frame(dry,m)),pixels(frame(wet,m))),false);
  const indoor=instance();update(indoor,m,.016,{environment:{...environment,skyAt:()=>false}});assert.equal(indoor.emit(step),false);
  assert.equal(dry.emit({...step,id:'sea-step',y:330,base:330}),false);
});

// Catches expensive effects surviving unchanged under a slow or crowded frame budget.
test('slow or crowded frames use a smaller visible reaction budget',()=>{
  const m=map(),fast=instance(),slow=instance();update(fast,m);update(slow,m,.016,{frameMs:40,actorCount:60});
  let regular=0,reduced=0;
  for(let i=0;i<50;i++){const event=hammer('budget-'+i,{sourceId:'smith-'+i});regular+=Number(fast.emit(event));reduced+=Number(slow.emit(event));}
  assert.ok(reduced>0&&reduced<regular);assert.ok(slow.effects().length<=8);
});

// Catches a missing optional raster context breaking the playable scene.
test('a failed tiny texture allocation keeps the analytic reaction drawable',()=>{
  const e=instance({createCanvas:()=>{throw Error('no offscreen surface');}}),m=map();update(e,m);e.emit(hammer());frame(e,m);update(e,m,.05);
  assert.doesNotThrow(()=>frame(e,m));assert.ok(visible(frame(e,m)));assert.equal(e.snapshot().cachePixels,0);
});

// Catches assuming coastal rain uses a normalized 0..1 downpour value: Dawn peaks near .12.
test('visible coastal rain produces wet foot contacts at the environment rain scale',()=>{
  const m=map(),step={id:'coastal-step',kind:'step',sourceId:'porter',x:150,y:180,base:180};
  const dry=instance(),rain=instance();update(dry,m);update(rain,m,.016,{environment:{...environment,rain:.12}});
  dry.emit(step);rain.emit(step);update(dry,m,.1);update(rain,m,.1,{environment:{...environment,rain:.12}});
  assert.equal(samePixels(pixels(frame(dry,m)),pixels(frame(rain,m))),false);
});

// Catches simultaneously drawing cast and reel lines when the next authored phase starts early.
test('a fishing phase replaces the same fisher line and keeps another fisher independent',()=>{
  const e=instance(),m=map();update(e,m);
  const cast={kind:'fisher-cast',x:100,y:140,base:190,targetX:180,targetY:310,duration:2};
  e.emit({...cast,id:'first-cast',sourceId:'first'});e.emit({...cast,id:'second-cast',sourceId:'second',x:300,targetX:330});update(e,m,.1);
  assert.equal(e.emit({...cast,id:'first-reel',sourceId:'first',kind:'fisher-reel',duration:.3}),true);
  assert.equal(e.effects().length,2);
  assert.equal(e.effects().filter(p=>p.source==='first').length,1);
  assert.equal(e.effects().find(p=>p.source==='second').type,'cast');
  assert.equal(e.emit({...cast,id:'first-catch',sourceId:'first',kind:'fisher-catch',duration:.8}),true);
  assert.equal(e.effects().filter(p=>p.source==='first').length,1);
});

// Catches a hard minimum duration keeping the previous animation beat on screen.
test('a short authored cast ends at its stated duration',()=>{
  const e=instance(),m=map();update(e,m);e.emit({id:'short',kind:'fisher-cast',sourceId:'fisher',x:100,y:140,base:190,targetX:180,targetY:310,duration:.4});
  for(let i=0;i<5;i++)update(e,m,.09);
  assert.equal(e.effects().length,0);
});

// Catches the line disappearing during the longest authored rest before the next bite.
test('the fishing line survives the full authored watch interval and still expires',()=>{
  const e=instance(),m=map();update(e,m);e.emit({id:'watch',kind:'fisher-cast',sourceId:'fisher',x:100,y:140,base:190,targetX:180,targetY:310,duration:5.2});
  for(let i=0;i<51;i++)update(e,m,.1);
  assert.equal(e.effects().length,1);
  for(let i=0;i<3;i++)update(e,m,.1);
  assert.equal(e.effects().length,0);
});
