'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {pathToFileURL,fileURLToPath}=require('node:url');
const repo=path.resolve(__dirname,'..');
require('../world-map-exports-data.js');
const source=require('../arlong-map-data.js').source;
const optional=file=>{try{return require(file);}catch(error){if(error.code!=='MODULE_NOT_FOUND')throw error;return null;}};
const data=optional('../arlong-park-data.js'),terrain=optional('../arlong-park-terrain.js');

// Missing replacement art must never leave an invisible physical obstacle.
test('new scenery covers every retained footprint without mutating the authoritative scene',()=>{
  assert.ok(data,'the modular Arlong data must exist');
  const before=JSON.stringify(source),props=data.objects(source);
  for(const original of source.props){
    const p=props.find(item=>item.sourceId===original.id);
    assert.ok(p,'visible replacement for '+original.id);
    assert.equal(p.base,original.base);
    for(const foot of original.feet){
      assert.ok(p.x<=foot.x&&p.x+p.w>=foot.x+foot.w,p.id+' spans the physical base');
      assert.ok(p.y<=foot.y&&p.y+p.h>=foot.y+foot.h-2,p.id+' reaches the floor');
    }
  }
  for(const p of props.filter(p=>!p.sourceId&&p.vegetation)){
    for(const goal of [source.spawn,source.returnPoint,...source.goals,...Object.values(source.slots)]){
      assert.ok(Math.hypot(p.cx-goal.x,p.base-goal.y)>65,p.id+' leaves the playable approach clear');
    }
  }
  assert.equal(JSON.stringify(source),before);
});

// A water effect bleeding onto either the courtyard or arrival pier is a regression.
test('water mask distinguishes both pools, open sea, central avenue and arrival pier',()=>{
  assert.ok(terrain,'the independent ground builder must exist');
  const shape=terrain.geometry(source);
  for(const [x,y,want] of [[965,1390,true],[2124,1390,true],[100,2200,true],[1536,1390,false],[1536,2080,false],[1536,1020,false]]){
    assert.equal(shape.waterAt(x,y),want,`${x},${y}`);
  }
  for(const goal of [source.spawn,source.returnPoint,...source.goals,...Object.values(source.slots)]){
    assert.equal(shape.waterAt(goal.x,goal.y),false,goal.id||'patrol');
  }
});

async function loadRenderer(){
  const file=path.join(repo,'arlong-park.js');
  assert.ok(fs.existsSync(file),'the living Arlong renderer must exist');
  const {createCanvas,Image}=require('@napi-rs/canvas');
  class LocalImage extends Image{
    set src(value){super.src=String(value).startsWith('file:')?fileURLToPath(value):value;}
    get src(){return super.src;}
  }
  const context=vm.createContext({console,Image:LocalImage,URL,performance,
    document:{createElement:()=>createCanvas(1,1),currentScript:{src:pathToFileURL(file).href}},
    fetch:async url=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(new URL(url),'utf8'))})});
  for(const name of ['world-map-exports-data.js','arlong-map-data.js','world-ambient-motion.js','arlong-park-data.js','arlong-park-terrain.js','arlong-park.js']){
    vm.runInContext(fs.readFileSync(path.join(repo,name),'utf8'),context,{filename:name});
  }
  const renderer=context.MareArlongPark;
  await renderer.prepare();assert.equal(renderer.state(),'ready');
  return {renderer,createCanvas};
}

test('real water animates, dry paving is stable, and pausing keeps the last complete pose',async()=>{
  const {renderer,createCanvas}=await loadRenderer();
  const camera={x:780,y:1190,width:1000,height:560};
  const draw=(seconds,paused,objects=true)=>{
    const image=createCanvas(camera.width,camera.height),c=image.getContext('2d');c.translate(-camera.x,-camera.y);
    renderer.ground(c,camera,image.width,image.height,seconds,paused);
    if(objects)for(const p of renderer.props().slice().sort((a,b)=>a.base-b.base))renderer.prop(c,p,seconds,paused);
    return image;
  };
  const early=draw(0,false,false),late=draw(2,false,false);
  assert.notDeepEqual(early.toBuffer('image/png'),late.toBuffer('image/png'),'water moves');
  const sample=c=>Buffer.from(c.getContext('2d').getImageData(690,80,90,270).data);
  assert.deepEqual(sample(early),sample(late),'central avenue does not slide or ripple');
  const full=draw(2,false),paused=draw(3,true),stillPaused=draw(15,true);
  assert.deepEqual(full.toBuffer('image/png'),paused.toBuffer('image/png'),'pause retains the current pose');
  assert.deepEqual(paused.toBuffer('image/png'),stillPaused.toBuffer('image/png'),'pause freezes water and independent objects');
});

test('palms and architecture draw independently with transparent source edges',async()=>{
  const {renderer,createCanvas}=await loadRenderer();
  const camera={x:0,y:0,width:3072,height:2304};
  const blank=createCanvas(3072,2304),c=blank.getContext('2d');
  renderer.ground(c,camera,3072,2304,0,false);c.clearRect(0,0,3072,2304);
  const palm=renderer.props().find(p=>p.sourceId==='arlong-west-palm');
  assert.ok(palm);renderer.prop(c,palm,0,false);
  const pixels=c.getImageData(0,0,3072,2304).data;
  assert.ok(pixels.some((v,i)=>i%4===3&&v>0),'sprite is drawn without its map');
  assert.equal(c.getImageData(1536,1300,1,1).data[3],0,'drawing a palm cannot repaint the courtyard');
  const a=blank.toBuffer('image/png');c.clearRect(0,0,3072,2304);renderer.prop(c,palm,2,false);
  assert.notDeepEqual(a,blank.toBuffer('image/png'),'foliage responds to wind');
});
