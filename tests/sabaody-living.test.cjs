'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {pathToFileURL,fileURLToPath}=require('node:url');
const repo=path.resolve(__dirname,'..'),source=require('../late-archipelago-map-data.js').sabaody;
const optional=file=>{try{return require(file);}catch(e){if(e.code!=='MODULE_NOT_FOUND')throw e;return null;}};
const data=optional('../sabaody-living-data.js'),terrain=optional('../sabaody-living-terrain.js');

// An omitted or displaced replacement makes a retained collision invisible.
test('every retained Sabaody footprint has an independent visible replacement',()=>{
  assert.ok(data,'Sabaody modular scenery data must exist');
  const before=JSON.stringify(source),objects=data.objects(source);
  for(const original of source.props){
    const p=objects.find(v=>v.sourceId===original.id);
    assert.ok(p,'replacement for '+original.id);assert.equal(p.base,original.base);
    assert.equal(!!p.decoration,!!original.decoration);
    if(original.decoration)continue;
    assert.notEqual(p.ground,original.ground);
    for(const foot of original.feet||[original.ground]){
      assert.ok(p.x<=foot.x&&p.x+p.w>=foot.x+foot.w,'covers horizontal feet: '+p.id);
      assert.ok(p.y<=foot.y&&p.y+p.h>=foot.y+foot.h-2,'reaches physical base: '+p.id);
    }
  }
  assert.equal(JSON.stringify(source),before,'source geometry remains untouched');
  for(const p of objects.filter(v=>!v.sourceId&&v.vegetation)){
    for(const goal of [source.spawn,...source.goals])assert.ok(Math.hypot(p.cx-goal.x,p.base-goal.y)>65,'clear approach: '+p.id);
  }
});

// Coverage is all g; confusing it with rows would erase the sea or flood bridges.
test('water is separated from every walkable tile, the four bridges and arrival pier',()=>{
  assert.ok(terrain,'Sabaody terrain builder must exist');
  const g=terrain.geometry(source);
  for(const [x,y,want] of [[1500,1500,true],[60,2800,true],[1502,911,false],[730,1409,false],[2325,1406,false],[1502,2114,false],[2531,2788,false]])assert.equal(g.waterAt(x,y),want,`${x},${y}`);
  for(const p of [source.spawn,...source.goals])assert.equal(g.waterAt(p.x,p.y),false,p.id||'arrival');
  source.rows.forEach((r,y)=>{for(let x=0;x<r.length;x++)if(r[x]==='g')assert.equal(g.waterAt(x*16+8,y*16+8),false,'walkable tile must stay dry');});
});

async function loadRenderer(){
  const file=path.join(repo,'sabaody-living.js');assert.ok(fs.existsSync(file),'Sabaody living renderer must exist');
  const {createCanvas,Image}=require('@napi-rs/canvas');
  class LocalImage extends Image{set src(v){super.src=String(v).startsWith('file:')?fileURLToPath(v):v;}get src(){return super.src;}}
  const context=vm.createContext({console,Image:LocalImage,URL,performance,
    document:{createElement:()=>createCanvas(1,1),currentScript:{src:pathToFileURL(file).href}},
    fetch:async url=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(new URL(url),'utf8'))})});
  for(const name of ['late-archipelago-map-data.js','world-ambient-motion.js','sabaody-living-data.js','sabaody-living-terrain.js'])vm.runInContext(fs.readFileSync(path.join(repo,name),'utf8'),context,{filename:name});
  context.MareMapExportData=context.MareLateArchipelagoData;
  const before=JSON.stringify(context.MareMapExportData.sabaody);
  vm.runInContext(fs.readFileSync(file,'utf8'),context,{filename:file});
  const renderer=context.MareSabaodyLiving;await renderer.prepare();assert.equal(renderer.state(),'ready');
  assert.equal(JSON.stringify(context.MareMapExportData.sabaody),before,'preparation cannot alter navigation or collisions');
  return {renderer,createCanvas};
}

test('real water moves while bridge boards remain stable and pause freezes the full scene',async()=>{
  const {renderer:r,createCanvas}=await loadRenderer(),cam={x:1160,y:840,width:700,height:800};
  const draw=(t,paused,full)=>{const image=createCanvas(cam.width,cam.height),c=image.getContext('2d');c.translate(-cam.x,-cam.y);r.ground(c,cam,cam.width,cam.height,t,paused);if(full){for(const p of r.props().slice().sort((a,b)=>a.base-b.base))r.prop(c,p,t,paused);r.foreground(c,cam,cam.width,cam.height,t,paused);}return image;};
  const a=draw(0,false,false),b=draw(3,false,false);
  assert.notDeepEqual(a.toBuffer('image/png'),b.toBuffer('image/png'),'water motion is visible');
  const boards=c=>Buffer.from(c.getContext('2d').getImageData(240,35,120,30).data);
  assert.deepEqual(boards(a),boards(b),'north bridge cannot ripple or slide');
  const moving=draw(3,false,true),paused=draw(4,true,true),later=draw(40,true,true);
  assert.deepEqual(moving.toBuffer('image/png'),paused.toBuffer('image/png'),'pause keeps the current pose');
  assert.deepEqual(paused.toBuffer('image/png'),later.toBuffer('image/png'),'all ambient layers stay frozen');
});

test('mangrove crowns animate independently of their rigid trunk and roots',async()=>{
  const {renderer:r,createCanvas}=await loadRenderer(),p=r.props().find(v=>v.sourceId==='sabaody-mangue_gigante-006');
  assert.ok(p);const cam={x:0,y:0,width:3072,height:3072};
  const setup=createCanvas(1,1);r.ground(setup.getContext('2d'),cam,1,1,0,false);
  const draw=t=>{const image=createCanvas(Math.ceil(p.w)+24,Math.ceil(p.h)+24),c=image.getContext('2d');c.translate(12-p.x,12-p.y);r.prop(c,p,t,false);return image;};
  const a=draw(0),b=draw(3);assert.notDeepEqual(a.toBuffer('image/png'),b.toBuffer('image/png'),'crown moves');
  const roots=c=>Buffer.from(c.getContext('2d').getImageData(0,Math.floor(p.h*.7)+12,c.width,Math.floor(p.h*.25)).data);
  assert.deepEqual(roots(a),roots(b),'heavy roots and trunk stay still');
  assert.equal(a.getContext('2d').getImageData(0,0,1,1).data[3],0,'isolated art has transparent edges');
});

test('the Ferris wheel moves above a fixed support and keeps its pose when paused',async()=>{
  const {renderer:r,createCanvas}=await loadRenderer(),p=r.props().find(v=>v.kind==='wheel');
  assert.ok(p);const cam={x:0,y:0,width:3072,height:3072};
  r.ground(createCanvas(1,1).getContext('2d'),cam,1,1,0,false);
  const draw=(t,paused=false)=>{const image=createCanvas(Math.ceil(p.w)+24,Math.ceil(p.h)+24),c=image.getContext('2d');c.translate(12-p.x,12-p.y);r.prop(c,p,t,paused);return image;};
  const a=draw(0),b=draw(6),paused=draw(8,true),later=draw(40,true);
  assert.notDeepEqual(a.toBuffer('image/png'),b.toBuffer('image/png'),'the wheel and suspended cabins move');
  const support=c=>Buffer.from(c.getContext('2d').getImageData(0,Math.floor(p.h)-48,c.width,48).data);
  assert.deepEqual(support(a),support(b),'the support feet stay rigid');
  assert.deepEqual(b.toBuffer('image/png'),paused.toBuffer('image/png'),'pause holds the current wheel angle');
  assert.deepEqual(paused.toBuffer('image/png'),later.toBuffer('image/png'),'paused cabins remain still');
});
