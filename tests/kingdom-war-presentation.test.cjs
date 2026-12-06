'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createCanvas}=require('@napi-rs/canvas');
const file=path.join(__dirname,'../kingdom-war-presentation.js');
const P=fs.existsSync(file)?require(file):{};
const motion=require('../world-ambient-motion.js');
function api(){assert.equal(typeof P.create,'function','the war needs a map-aware presentation controller');return P;}
function stage(overrides={}){
  let status='ready';
  return {name:'Test bastion',map:{id:'kingdom-war-bastion',width:400,height:240},
    state:()=>status,prepare:async()=>{status='ready';},
    ground(c){c.fillStyle='#c8bda8';c.fillRect(0,0,400,240);},props:()=>[],drawProp(){},foreground(){},...overrides};
}
const active=(actors=[])=>({id:'match-one',mapId:'kingdom-war-bastion',phase:'fighting',actors});
const pixel=(c,x,y)=>[...c.getContext('2d').getImageData(x,y,1,1).data];

test('server mapId chooses the new renderer, while persisted Impel matches stay on their own geometry',async()=>{
  api();
  const context={MareAmbientMotion:motion,MareKingdomWarArena:stage(),MareImpel:{map:{id:'impel-down',width:2176,height:1344},image:{complete:true,naturalWidth:1595},ground(){},props:[],drawProp(){}}};
  vm.runInNewContext(fs.readFileSync(file,'utf8'),context);
  const p=context.MareKingdomWarPresentation.create();
  assert.equal(await p.prepare('kingdom-war-bastion'),true);
  assert.equal(p.name('kingdom-war-bastion'),'Test bastion');
  assert.equal(await p.prepare('impel-down'),true);
  assert.equal(p.name('impel-down'),'Impel Down');
  assert.equal(p.state('unregistered-arena'),'unsupported');
  assert.equal(await p.prepare('unregistered-arena'),false);
});

test('loading and rejected resources cannot be treated as a ready arena',async()=>{
  let resolve,status='loading',calls=0;
  const s=stage({state:()=>status,prepare(){calls++;return new Promise(r=>{resolve=()=>{status='ready';r();};});}});
  const p=api().create({getStage:()=>s}),a=p.prepare('kingdom-war-bastion'),b=p.prepare('kingdom-war-bastion');
  assert.equal(p.state('kingdom-war-bastion'),'loading');
  await Promise.resolve();resolve();
  assert.equal(await a,true);assert.equal(await b,true);assert.equal(calls,1);
  const broken=api().create({getStage:()=>stage({state:()=> 'failed',prepare:async()=>{throw Error('missing PNG');}})});
  assert.equal(await broken.prepare('kingdom-war-bastion'),false);
  assert.equal(broken.state('kingdom-war-bastion'),'failed');
});

test('overview preserves aspect ratio and centers a wide arena without stretching',()=>{
  api();assert.equal(typeof P.camera,'function');
  const c=P.camera({width:400,height:200},{width:800,height:600,cssWidth:800},{mode:'overview'});
  assert.equal(c.scale,2);assert.equal(c.tx,0);assert.equal(c.ty,100);
  assert.equal(c.x,0);assert.equal(c.y,0);assert.equal(c.width,400);assert.equal(c.height,200);
});

test('mobile follow keeps the local fighter readable and clamps the view to the actual map',()=>{
  api();const map={width:2304,height:1536};
  const actors=[{id:'me',hp:20,hero:{x:512,y:896}},{id:'other',hp:20,hero:{x:1792,y:896}}];
  const c=P.camera(map,{width:1088,height:725,cssWidth:360},{mode:'follow',selfId:'me',actors});
  assert.ok(c.scale*360/1088*110>=35,'110-unit actor needs a readable mobile height');
  assert.ok(c.x<=512&&c.x+c.width>=512);assert.ok(c.y<=896&&c.y+c.height>=896);
  assert.ok(c.x>=0&&c.y>=0&&c.x+c.width<=map.width+.01&&c.y+c.height<=map.height+.01);
  const edge=P.camera(map,{width:1088,height:725,cssWidth:360},{mode:'follow',selfId:'me',actors:[{id:'me',hp:20,hero:{x:2280,y:1510}}]});
  assert.ok(edge.x+edge.width<=2304+.01&&edge.y+edge.height<=1536+.01);
});

test('actors are interleaved with scenery by their feet and defeated actors do not paint',()=>{
  const surface=createCanvas(400,240),ctx=surface.getContext('2d');
  const s=stage({props:()=>[{id:'rear',base:100,x:80,y:90,w:80,h:100,color:'#ee0000'},{id:'front',base:200,x:110,y:120,w:50,h:70,color:'#00cc00'}],
    drawProp(c,p){c.fillStyle=p.color;c.fillRect(p.x,p.y,p.w,p.h);}});
  const p=api().create({getStage:()=>s});
  const result=p.draw(ctx,active([{id:'alive',hp:5,hero:{x:100,y:150}},{id:'dead',hp:0,hero:{x:100,y:220}}]),2,
    {width:400,height:240,cssWidth:400,mode:'overview',drawActor(c,a){c.fillStyle=a.id==='alive'?'#0000ff':'#ff00ff';c.fillRect(a.hero.x,a.hero.y-50,50,50);}});
  assert.equal(result.ready,true);assert.deepEqual(pixel(surface,104,130),[0,0,255,255]);
  assert.deepEqual(pixel(surface,120,130),[0,204,0,255]);assert.notDeepEqual(pixel(surface,110,200),[255,0,255,255]);
});

test('ambient suspension freezes the scene across a hidden interval and resumes without catching up',()=>{
  const surface=createCanvas(400,240),ctx=surface.getContext('2d');
  const s=stage({ground(c,cam,w,h,t){c.fillStyle='#222222';c.fillRect(0,0,400,240);c.fillStyle='#ffffff';c.fillRect(20+t*4,40,4,4);}});
  const p=api().create({getStage:()=>s}),options={width:400,height:240,cssWidth:400,mode:'overview'};
  p.draw(ctx,active(),2,options);const before=surface.toBuffer('image/png');
  p.pause(2);p.draw(ctx,active(),100,options);assert.deepEqual(surface.toBuffer('image/png'),before);
  p.draw(ctx,active(),101,options);assert.notDeepEqual(surface.toBuffer('image/png'),before);
});

test('pausing scenery still paints the current authoritative actor positions',()=>{
  const surface=createCanvas(400,240),ctx=surface.getContext('2d');
  const p=api().create({getStage:()=>stage()});
  const options={width:400,height:240,cssWidth:400,paused:true,drawActor(c,a){c.fillStyle='#0000ff';c.fillRect(a.hero.x,a.hero.y,4,4);}};
  p.draw(ctx,active([{id:'a',hp:5,hero:{x:30,y:80}}]),1,options);
  p.draw(ctx,active([{id:'a',hp:5,hero:{x:130,y:80}}]),20,options);
  assert.deepEqual(pixel(surface,131,81),[0,0,255,255]);assert.notDeepEqual(pixel(surface,31,81),[0,0,255,255]);
});

test('unsupported or loading arenas clear a previous fight instead of painting a wrong map',()=>{
  const surface=createCanvas(400,240),ctx=surface.getContext('2d');ctx.fillStyle='red';ctx.fillRect(0,0,400,240);
  const p=api().create({getStage:()=>null});
  const result=p.draw(ctx,{...active(),mapId:'unknown'},1,{width:400,height:240});
  assert.equal(result.ready,false);assert.equal(result.status,'unsupported');assert.notDeepEqual(pixel(surface,20,20),[255,0,0,255]);
});

test('confirmed fruit effects paint behind and in front of actors in arena coordinates',()=>{
 const order=[],surface=createCanvas(400,240),ctx=surface.getContext('2d');
 const p=api().create({getStage:()=>stage({ground(){order.push('ground');},props:()=>[{base:100}],drawProp(){order.push('prop');},foreground(){order.push('foreground');}})});
 p.draw(ctx,active([{id:'me',hp:10,hero:{x:100,y:150}}]),1,{width:400,height:240,
  drawEffects(_ctx,layer,actors){order.push(layer);assert.equal(actors[0].id,'me');},drawActor(){order.push('actor');}});
 assert.deepEqual(order,['ground','back','prop','actor','front','foreground']);
});
