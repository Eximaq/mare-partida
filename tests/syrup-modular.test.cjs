'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createCanvas,Image}=require('@napi-rs/canvas');
const root=path.resolve(__dirname,'..'),layout=require('../syrup-map-data.js');
let data;
try{data=require('../syrup-modular-data.js');}catch(e){if(e.code!=='MODULE_NOT_FOUND')throw e;}

// Catches a decorative replacement hiding a solid base or modifying navigation.
test('every original solid has independent visible art over its unchanged footprint',()=>{
  assert.ok(data,'Syrup modular data is required');
  const before=JSON.stringify(layout.source),objects=data.objects(layout.source);
  for(const p of layout.props){
    const q=objects.find(o=>o.sourceId===p.id);assert.ok(q,'missing '+p.id);
    assert.equal(q.base,p.base,'depth anchor '+p.id);
    for(const f of p.feet){assert.ok(q.x<=f.x+1&&q.x+q.w>=f.x+f.w-1,'visible width '+p.id);assert.ok(q.y<=f.y+1&&q.y+q.h>=f.y+f.h-1,'visible height '+p.id);}
  }
  assert.equal(JSON.stringify(layout.source),before,'visual preparation cannot mutate authoritative map');
});

// Catches decoration placed across a required destination or narrow gate approach.
test('new planting and props keep arrival, return and navigation goals clear',()=>{
  assert.ok(data,'Syrup modular data is required');
  const targets=[layout.source.spawn,layout.source.returnPoint,...layout.source.goals];
  for(const p of data.objects(layout.source).filter(o=>!o.sourceId&&!o.water)){
    for(const g of targets)assert.ok(Math.hypot(p.cx-g.x,p.base-g.y)>80,p.id+' covers a navigation goal');
  }
});

test('new tall scenery has its base on already blocked terrain rather than pass-through trees on a route',()=>{
  assert.ok(data,'Syrup modular data is required');
  for(const p of data.objects(layout.source).filter(o=>!o.sourceId&&!o.water&&o.tall))
    assert.notEqual(layout.source.rows[Math.floor(p.base/16)]?.[Math.floor(p.cx/16)],'g',p.id+' creates a pass-through solid on a route');
});

async function loadRenderer(){
  const file=path.join(root,'syrup-modular.js');assert.ok(fs.existsSync(file),'Syrup modular renderer is required');
  class LocalImage extends Image{set src(value){super.src=String(value).startsWith('file:')?require('node:url').fileURLToPath(value):value;}get src(){return super.src;}}
  const context={console,Image:LocalImage,URL,performance,document:{createElement:()=>createCanvas(1,1),currentScript:{src:'file://'+file}},fetch:async url=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(new URL(url),'utf8'))})};
  context.globalThis=context;vm.createContext(context);
  for(const name of ['world-map-exports-data.js','syrup-map-data.js','world-ambient-motion.js','syrup-modular-data.js','syrup-modular-terrain.js','syrup-modular.js'])vm.runInContext(fs.readFileSync(path.join(root,name),'utf8'),context);
  await context.MareSyrupModular.prepare();return context.MareSyrupModular;
}

// Catches moving the dry floor, painting water over the road, a clock jump on pause,
// or drawing a complete flattened scenery when just one prop is requested.
test('real Canvas rendering animates the sea and separate foliage while the floor and pause remain stable',async()=>{
  const renderer=await loadRenderer();assert.equal(renderer.state(),'ready');
  const camera={x:0,y:0,width:3072,height:2304};
  const render=(time,paused,props)=>{const c=createCanvas(3072,2304),ctx=c.getContext('2d');renderer.ground(ctx,camera,3072,2304,time,paused);if(props){for(const p of renderer.props().slice().sort((a,b)=>a.base-b.base))renderer.prop(ctx,p,time,paused);renderer.foreground(ctx,camera,3072,2304,time,paused);}return c;};
  const a=render(0,false,false),b=render(2,false,false);
  const pixels=(c,x,y,w,h)=>Buffer.from(c.getContext('2d').getImageData(x,y,w,h).data);
  assert.deepEqual(pixels(a,1500,1500,70,70),pixels(b,1500,1500,70,70),'dry ramp must remain stable');
  assert.notDeepEqual(pixels(a,40,2170,650,100),pixels(b,40,2170,650,100),'sea must animate');
  const active=render(3,false,true),paused=render(8,true,true),later=render(30,true,true);
  assert.deepEqual(active.toBuffer('image/png'),paused.toBuffer('image/png'),'pause must preserve last pose');
  assert.deepEqual(paused.toBuffer('image/png'),later.toBuffer('image/png'),'pause must freeze all effects');
  const separate=createCanvas(3072,2304),ctx=separate.getContext('2d'),oak=renderer.props().find(p=>p.sourceId==='syrup-square-oak');
  renderer.prop(ctx,oak,30,true);
  assert.ok(pixels(separate,Math.floor(oak.x),Math.floor(oak.y),Math.floor(oak.w),Math.floor(oak.h)).some((v,i)=>i%4===3&&v>0),'independent oak sprite is visible');
  assert.equal(ctx.getImageData(100,2200,1,1).data[3],0,'drawing an object cannot draw the old map');
});

module.exports={loadRenderer};
