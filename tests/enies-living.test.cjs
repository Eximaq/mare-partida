'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {fileURLToPath}=require('node:url');
const {createCanvas,Image,loadImage}=require('@napi-rs/canvas');
const ROOT=path.resolve(__dirname,'..');
const ASSETS=path.join(ROOT,'assets/enies-lobby/living-justice');

global.document={currentScript:null,createElement:tag=>{assert.equal(tag,'canvas');return createCanvas(1,1);}};
global.Image=Image;
global.fetch=async file=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(String(file).startsWith('file:')?fileURLToPath(file):path.resolve(ROOT,file),'utf8'))});
require('../world-ambient-motion.js');
require('../enies-lobby-map-data.js');
const physical=global.MareEniesLobbyData;
const physicalBefore=JSON.stringify(physical);
const catalogue=require('../world-catalog.cjs').load();
const hashBefore=catalogue.rulesHash;
const worldsBefore=JSON.stringify(Object.values(catalogue.maps).filter(m=>m.id.startsWith('enies-lobby-')));
let prepared;
async function renderer(){
  if(!prepared)prepared=(async()=>{
    const file=path.join(ROOT,'enies-living.js');
    assert(fs.existsSync(file),'the original modular Enies renderer must exist');
    assert(fs.existsSync(path.join(ROOT,'enies-living-data.js')),'the Enies presentation data must exist');
    require('../enies-living-data.js');
    const live=require(file);await live.prepare();return live;
  })();
  return prepared;
}
function unchangedPhysics(){assert.equal(JSON.stringify(physical),physicalBefore,'presentation must not mutate source geometry, object IDs, goals or spawn data');}
function ground(live,{x,y,width,height},seconds,reduced=false){
  const canvas=createCanvas(width,height),ctx=canvas.getContext('2d');ctx.translate(-x,-y);
  live.ground(ctx,{x,y,width,height},width,height,seconds,reduced);
  return ctx.getImageData(0,0,width,height).data;
}
const plaza={x:1453,y:3092,width:160,height:96};
const abyss={x:808,y:2172,width:384,height:256};
const ocean={x:90,y:3880,width:320,height:240};

test('Enies prepares its four original sheets and preserves all five authoritative worlds',async()=>{
  const live=await renderer();
  assert.equal(live.state(),'ready');assert.equal(live.snapshot().originalSheets,4);
  unchangedPhysics();
  // A fresh catalogue recomputes the fingerprint instead of reusing its cache.
  delete require.cache[require.resolve('../world-catalog.cjs')];
  const after=require('../world-catalog.cjs').load();
  assert.equal(after.rulesHash,hashBefore);
  assert.equal(JSON.stringify(Object.values(after.maps).filter(m=>m.id.startsWith('enies-lobby-'))),worldsBefore);
});

test('all 87 original Enies objects have visible modular replacements, including the four floor bridges',async()=>{
  const live=await renderer(),objects=live.props();
  assert.equal(physical.props.length,87,'the established geometry supplies 87 objects');
  const sources=new Map();for(const p of objects){if(!p.sourceId)continue;if(!sources.has(p.sourceId))sources.set(p.sourceId,[]);sources.get(p.sourceId).push(p);}
  // Establish a whole-map culling viewport on a single pixel. Individual props
  // below are then inspected in small canvases, without allocating full scenes.
  const probe=createCanvas(1,1),probeCtx=probe.getContext('2d');probeCtx.scale(1/physical.width,1/physical.height);
  live.ground(probeCtx,{x:0,y:0,width:physical.width,height:physical.height},physical.width,physical.height,0,true);
  let bridges=0;
  for(const source of physical.props){
    const replacements=sources.get(source.id);assert(replacements?.length,'missing presentation for '+source.id);
    for(const p of replacements)assert([p.x,p.y,p.w,p.h,p.base].every(Number.isFinite)&&p.w>0&&p.h>0,'invalid display bounds for '+source.id);
    if(source.base<source.y){
      bridges++;assert(replacements.some(p=>p.floor===true&&p.tall===false),'bridge must remain floor without an actor silhouette: '+source.id);continue;
    }
    const visible=replacements.some(p=>{
      const canvas=createCanvas(192,192),ctx=canvas.getContext('2d');
      const scale=Math.min(1,188/p.w,188/p.h);ctx.translate(2,2);ctx.scale(scale,scale);ctx.translate(-p.x,-p.y);
      live.prop(ctx,p,0,true);
      const rgba=ctx.getImageData(0,0,192,192).data;
      for(let i=3;i<rgba.length;i+=4)if(rgba[i]>8)return true;
      return false;
    });
    assert(visible,'replacement renders no pixels for '+source.id);
  }
  assert.equal(bridges,4);unchangedPhysics();
});

test('Enies atlas frames are populated, transparent and contained in its four local generated sheets',async()=>{
  const atlas=JSON.parse(fs.readFileSync(path.join(ASSETS,'atlas.json'),'utf8'));
  assert.deepEqual(Object.keys(atlas.sheets).sort(),['city','materials','monuments','props']);
  assert.equal(new Set(Object.values(atlas.sheets)).size,4,'each original sheet has its own file');
  for(const [key,file]of Object.entries(atlas.sheets)){
    assert.equal(path.dirname(file),'.','atlas cannot reference another environment');
    const image=await loadImage(path.join(ASSETS,file));assert(image.width>0&&image.height>0);
    const canvas=createCanvas(image.width,image.height),ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);
    const rgba=ctx.getImageData(0,0,image.width,image.height).data;
    let transparent=0,painted=0;for(let i=3;i<rgba.length;i+=4){transparent+=Number(rgba[i]===0);painted+=Number(rgba[i]>8);}
    assert(painted>0,'empty original sheet '+key);
    if(key!=='materials')assert(transparent>0,'object sheet lacks real alpha: '+key);
    const frames=Object.entries(atlas.frames).filter(([,f])=>f.sheet===key);
    if(key!=='materials')assert(frames.length>0,'object sheet has no usable frames: '+key);
    for(const [name,f]of frames){
      assert(Array.isArray(f.rect)&&f.rect.length===4,'missing frame rectangle: '+name);
      const [x,y,w,h]=f.rect;
      assert([x,y,w,h].every(Number.isFinite)&&x>=0&&y>=0&&w>0&&h>0&&x+w<=image.width&&y+h<=image.height,'frame outside original sheet: '+name);
      const pixels=ctx.getImageData(x,y,w,h).data;let content=false;
      for(let i=3;i<pixels.length;i+=4)if(pixels[i]>8){content=true;break;}
      assert(content,'empty sprite frame: '+name);
    }
  }
  for(const [name,f]of Object.entries(atlas.frames))assert(Object.hasOwn(atlas.sheets,f.sheet),'unknown frame sheet: '+name);
  if(atlas.materials){
    const material=await loadImage(path.join(ASSETS,atlas.sheets.materials));
    for(const [name,rect]of Object.entries(atlas.materials)){
      const [x,y,w,h]=rect;assert([x,y,w,h].every(Number.isFinite)&&x>=0&&y>=0&&w>0&&h>0&&x+w<=material.width&&y+h<=material.height,'material outside sheet: '+name);
    }
  }
});

test('every authoritative Enies walking cell has dry visual flooring, including both north-south bridges',async()=>{
  const live=await renderer(),snapshot=live.snapshot();
  assert.equal(typeof snapshot.waterAt,'function');assert.equal(typeof snapshot.floorAt,'function');
  for(let row=0;row<physical.rows.length;row++)for(let col=0;col<physical.rows[row].length;col++)if(physical.rows[row][col]==='g'){
    const x=col*16+8,y=row*16+8;
    assert(snapshot.floorAt(x,y),'missing floor at '+[x,y]);
    assert.equal(snapshot.waterAt(x,y),false,'water on authoritative walking cell '+[x,y]);
  }
  for(const [x,y]of [[1533,3140],[1533,1338],[1533,2301]])assert.equal(snapshot.waterAt(x,y),false,'dry plaza or bridge '+[x,y]);
  for(const [x,y]of [[32,32],[1000,2300],[250,4000]])assert.equal(snapshot.waterAt(x,y),true,'open ocean or abyss '+[x,y]);
});

test('Enies ocean and abyss animate while the dry central plaza stays anchored',async()=>{
  const live=await renderer();
  const a={plaza:ground(live,plaza,10),abyss:ground(live,abyss,10),ocean:ground(live,ocean,10)};
  const b={plaza:ground(live,plaza,12),abyss:ground(live,abyss,12),ocean:ground(live,ocean,12)};
  assert.deepEqual(a.plaza,b.plaza,'water animation must not move the dry plaza');
  assert.notDeepEqual(a.abyss,b.abyss,'the abyss needs visible local motion');
  assert.notDeepEqual(a.ocean,b.ocean,'the surrounding ocean needs visible local motion');
  for(const [name,pixels]of Object.entries(a))for(let i=3;i<pixels.length;i+=4)assert.equal(pixels[i],255,'terrain has a transparent hole in '+name);
});

test('pausing freezes the current Enies water frame and resuming never catches up hidden elapsed time',async()=>{
  const live=await renderer();
  const running=ground(live,abyss,40),time=live.snapshot().ambientTime;
  assert(Number.isFinite(time));
  const paused=ground(live,abyss,500,true),later=ground(live,abyss,1000,true);
  assert.equal(live.snapshot().ambientTime,time);assert.equal(live.snapshot().paused,true);
  assert.deepEqual(running,paused,'pause preserves the current wave phase');assert.deepEqual(paused,later,'paused time must not move water');
  const resumed=ground(live,abyss,5000,false);
  assert.equal(live.snapshot().ambientTime,time,'first resumed frame discards the paused interval');
  assert.equal(live.snapshot().paused,false);assert.deepEqual(resumed,paused,'resume starts at the paused phase');
  const advanced=ground(live,abyss,5000.5,false);
  assert(Math.abs(live.snapshot().ambientTime-time-.5)<1e-9,'only fresh simulation time advances ambient motion');
  assert.notDeepEqual(advanced,resumed,'animation resumes on the next live delta');unchangedPhysics();
});

test('water motion stays behind the exposed limestone face below the tower',async()=>{
  const live=await renderer(),face={x:1160,y:2220,width:120,height:36};
  const a=ground(live,face,5010),b=ground(live,face,5012);
  assert.deepEqual(a,b,'abyss ripples must not be painted on the anchored cliff face');
});
