'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
require('../world-map-exports-data.js');
const source=globalThis.MareMapExportData.lobby;
let data=null,terrain=null;
try{data=require('../lobby-harbor-data.js');}catch(e){if(e.code!=='MODULE_NOT_FOUND')throw e;}
try{terrain=require('../lobby-harbor-terrain.js');}catch(e){if(e.code!=='MODULE_NOT_FOUND')throw e;}

test('every existing solid footprint has a visible replacement, without changing navigation data',()=>{
  assert.ok(data,'modular lobby data must be available');
  const before=JSON.stringify(source),objects=data.objects(source);
  for(const original of source.props){
    const replacement=objects.find(o=>o.sourceId===original.id);
    assert.ok(replacement,'missing visible object for '+original.id);
    assert.equal(replacement.base,original.base);
    assert.ok(replacement.x<=original.ground.x+original.ground.w&&replacement.x+replacement.w>=original.ground.x);
  }
  assert.equal(JSON.stringify(source),before,'presentation must not mutate authoritative map data');
});

test('additional planting leaves every NPC and portal approach visible',()=>{
  assert.ok(data,'modular lobby data must be available');
  const plants=data.objects(source).filter(o=>o.vegetation&&!o.sourceId);
  assert.ok(plants.length>=30);
  for(const p of plants){
    assert.equal(source.rows[Math.floor(p.base/16)]?.[Math.floor((p.x+p.w/2)/16)],'g');
    for(const target of [...Object.values(source.npcs),...source.interactions,source.spawn]){
      assert.ok(Math.hypot(p.x+p.w/2-target.x,p.base-target.y)>90,'plant obscures service approach');
    }
  }
});

test('coast contours retain holes and disconnected islands',()=>{
  assert.ok(terrain,'modular terrain must be available');
  const loops=terrain.contours(['ggg..g','g.g..g','ggg...'],1);
  assert.equal(loops.length,3);
  assert.equal(terrain.contains(loops,.5,.5),true);
  assert.equal(terrain.contains(loops,1.5,1.5),false);
  assert.equal(terrain.contains(loops,5.5,.5),true);
  assert.equal(terrain.contains(loops,4.5,.5),false);
});

test('physical floor samples remain visible land or dock while open sea stays water',()=>{
  assert.ok(terrain,'modular terrain must be available');
  const surface=terrain.geometry(source);
  for(const p of [source.spawn,...Object.values(source.npcs),...source.interactions]){
    assert.ok(terrain.contains(surface.land,p.x,p.y)||terrain.contains(surface.docks,p.x,p.y),'floor missing at '+JSON.stringify(p));
  }
  for(const p of [[100,100],[3500,2200],[100,2400]])assert.equal(terrain.contains(surface.land,...p)||terrain.contains(surface.docks,...p),false);
});

test('new source sprites retain transparent pixels and valid atlas rectangles',async()=>{
  const {PNG}=require('pngjs'),dir=path.join(__dirname,'../assets/lobby-harbor-hd'),decoded=new Map();
  assert.ok(data,'modular lobby data must be available');
  const atlas=JSON.parse(fs.readFileSync(path.join(dir,'atlas.json'),'utf8'));
  for(const [key,f]of Object.entries(atlas.frames)){
    const file=path.join(dir,atlas.sheets[f.sheet]);
    if(!decoded.has(file))decoded.set(file,PNG.sync.read(fs.readFileSync(file)));
    const meta=decoded.get(file);
    const [x,y,w,h]=f.rect;
    assert.ok(meta.data.some((value,i)=>i%4===3&&value<32),key+' must retain transparent pixels');
    assert.ok(x>=0&&y>=0&&w>0&&h>0&&x+w<=meta.width&&y+h<=meta.height,key+' crop');
  }
  const known=new Set([...Object.keys(atlas.frames),...Object.keys(data.sharedFrames),...data.proceduralKinds]);
  for(const o of data.objects(source))assert.ok(known.has(o.kind),'unknown sprite '+o.kind);
});

test('the real harbor draws independent scenery and freezes ambient motion without moving the floor',async()=>{
  const file=path.join(__dirname,'../lobby-harbor.js');
  assert.ok(fs.existsSync(file),'harbor renderer must be available');
  const {createCanvas,Image}=require('@napi-rs/canvas'),vm=require('node:vm');
  class LocalImage extends Image {
    set src(value){super.src=String(value).startsWith('file:')?require('node:url').fileURLToPath(value):value;}
    get src(){return super.src;}
  }
  const rootDir=path.resolve(__dirname,'..'),context={console,Image:LocalImage,URL,performance,
    document:{createElement:()=>createCanvas(1,1),currentScript:{src:'file://'+file}},
    fetch:async url=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(new URL(url),'utf8'))})};
  context.globalThis=context;vm.createContext(context);
  for(const name of ['world-map-exports-data.js','lobby-map-data.js','world-ambient-motion.js','lobby-harbor-data.js','lobby-harbor-terrain.js','lobby-harbor.js'])vm.runInContext(fs.readFileSync(path.join(rootDir,name),'utf8'),context);
  const renderer=context.MareLobbyHarbor;await renderer.prepare();assert.equal(renderer.state(),'ready');
  for(const p of renderer.props().filter(p=>p.sourceId))assert.ok(p.x<=p.ground.x&&p.x+p.w>=p.ground.x+p.ground.w,p.id+' footprint must remain inside the final visible object bounds');
  const camera={x:1300,y:1020,width:720,height:600};
  const render=(time,paused)=>{const c=createCanvas(camera.width,camera.height),ctx=c.getContext('2d');ctx.translate(-camera.x,-camera.y);renderer.ground(ctx,camera,c.width,c.height,time,paused);for(const p of renderer.props().slice().sort((a,b)=>a.base-b.base))renderer.prop(ctx,p,time,paused);renderer.foreground(ctx,camera,c.width,c.height,time,paused);return c;};
  const a=render(0,false),b=render(2,false),c=render(3,true),d=render(12,true);
  assert.notDeepEqual(a.toBuffer('image/png'),b.toBuffer('image/png'),'living objects must move');
  assert.deepEqual(b.toBuffer('image/png'),c.toBuffer('image/png'),'pausing keeps the last visible pose, including particles');
  assert.deepEqual(c.toBuffer('image/png'),d.toBuffer('image/png'),'pause freezes the complete environment');
  const single=createCanvas(720,600),ctx=single.getContext('2d');ctx.translate(-camera.x,-camera.y);
  const forge=renderer.props().find(p=>p.kind==='forge');renderer.prop(ctx,forge,12,true);
  assert.ok(ctx.getImageData(0,0,720,600).data.some((v,i)=>i%4===3&&v>0),'object draws without a flattened background or actors');
});
