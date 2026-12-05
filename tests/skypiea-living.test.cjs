'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {loadImage}=require('@napi-rs/canvas');
const {ROOT,loadScene,createCanvas}=require('../tools/render_skypiea_living.cjs');
let pending;
function scene(){
  if(!pending)pending=(async()=>{
    assert(fs.existsSync(path.join(ROOT,'skypiea-living.js')),'the original modular Skypiea renderer must exist');
    assert(fs.existsSync(path.join(ROOT,'skypiea-living-data.js')),'the Skypiea presentation data must exist');
    return loadScene();
  })();
  return pending;
}
function ground(live,view,seconds,reduced=false){
  const canvas=createCanvas(view.width,view.height),ctx=canvas.getContext('2d');ctx.translate(-view.x,-view.y);
  live.ground(ctx,view,view.width,view.height,seconds,reduced);
  return ctx.getImageData(0,0,view.width,view.height).data;
}
function inside(x,y,polygon){
  let result=false;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
    const a=polygon[i],b=polygon[j];
    if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)result=!result;
  }
  return result;
}
const plaza={x:2200,y:1400,width:128,height:96};
const cloudSea={x:80,y:1800,width:320,height:240};

test('Skypiea loads the new renderer without mutating the four authoritative destinations',async()=>{
  const s=await scene();assert.equal(s.renderer.state(),'ready');
  assert.equal(JSON.stringify(s.source),s.sourceBefore,'presentation must not alter physical data');
  assert.deepEqual(Array.from(s.source.specs,s=>s.id),['skypiea-01','skypiea-02','skypiea-03','skypiea-04']);
  for(const spec of s.source.specs){
    const map=s.context.MareSkypiea.worlds[spec.id].map,nav=new s.context.MareWorld.Navigation(map,16);
    assert(nav.path(map.spawn,map.returnPoint).length>0,'arrival-to-return route blocked in '+spec.id);
    for(const slot of spec.slots)assert(nav.path(map.spawn,slot).length>0,'encounter route blocked: '+slot.id);
    assert.equal(nav.walkable(64,64),false,'the cloud sea is not traversable');
  }
});

test('all original pillars, dais posts and gate pieces remain visible at their physical depth',async()=>{
  const s=await scene(),live=s.renderer,objects=live.props();
  const bySource=new Map();
  for(const p of objects)if(p.sourceId){if(!bySource.has(p.sourceId))bySource.set(p.sourceId,[]);bySource.get(p.sourceId).push(p);}
  const probe=createCanvas(1,1),ctx=probe.getContext('2d');ctx.scale(1/s.source.width,1/s.source.height);
  live.ground(ctx,{x:0,y:0,width:s.source.width,height:s.source.height},s.source.width,s.source.height,0,true);
  for(const source of s.source.props){
    const replacements=bySource.get(source.id);assert(replacements?.length,'missing original object: '+source.id);
    let rendered=false;
    for(const p of replacements){
      assert.equal(p.base,source.base,'occlusion depth changed: '+source.id);
      assert([p.x,p.y,p.w,p.h].every(Number.isFinite)&&p.w>0&&p.h>0,'invalid display bounds: '+source.id);
      const canvas=createCanvas(192,192),c=canvas.getContext('2d'),scale=Math.min(1,188/p.w,188/p.h);
      c.translate(2,2);c.scale(scale,scale);c.translate(-p.x,-p.y);live.prop(c,p,0,true);
      const pixels=c.getImageData(0,0,192,192).data;
      for(let i=3;i<pixels.length;i+=4)if(pixels[i]>8){rendered=true;break;}
    }
    assert(rendered,'replacement renders no pixels: '+source.id);
  }
  assert.equal(JSON.stringify(s.source),s.sourceBefore);
});

test('new structures and grounded props do not put uncollidable feet on traversable routes',()=>{
  const world=require('../skypiea-world.js'),data=require('../skypiea-living-data.js');
  require('../world-system.js');
  const nav=new global.MareWorld.Navigation(world.map,16);
  // Permeable ground cover, slender pennants and low braziers are decoration.
  // Solid-looking houses, roots, ruins, benches and craft must stay off routes.
  const structures=data.objects(world.data).filter(p=>!p.sourceId&&p.ground&&p.w>=80&&!p.cloth&&!p.fire);
  const falseObstacles=structures.filter(p=>[.1,.5,.9].some(f=>nav.walkable(p.ground.x+p.ground.w*f,p.base-2)));
  assert.deepEqual(falseObstacles.map(p=>p.id),[],'a player can walk through the base of these new objects');
});

test('the visual floor covers the union of physical cloud polygons including the overlapping gate approach',async()=>{
  const s=await scene(),snapshot=s.renderer.snapshot();
  assert.equal(typeof snapshot.floorAt,'function');assert.equal(typeof snapshot.waterAt,'function');
  let overlap=0;
  for(let y=8;y<s.source.height;y+=16)for(let x=8;x<s.source.width;x+=16){
    const polygons=s.source.walkableAreas.filter(p=>inside(x,y,p));
    if(!polygons.length)continue;
    if(polygons.length>1)overlap++;
    assert(snapshot.floorAt(x,y),'missing visual floor at '+[x,y]);
    assert.equal(snapshot.waterAt(x,y),false,'moving cloud sea on walking floor at '+[x,y]);
  }
  assert(overlap>0,'fixture must cover the two polygons overlapping at the gate');
  for(const [x,y]of [[534,2604],[1068,2190],[2304,1434]])assert(snapshot.floorAt(x,y),'arrival or plaza lacks floor');
  for(const [x,y]of [[64,64],[200,1900],[4400,2800]])assert(snapshot.waterAt(x,y),'open cloud sea not identified');
});

test('cloud sea moves while solid ground remains anchored and completely painted',async()=>{
  const s=await scene(),live=s.renderer;
  const first={plaza:ground(live,plaza,10),cloudSea:ground(live,cloudSea,10)};
  const second={plaza:ground(live,plaza,12),cloudSea:ground(live,cloudSea,12)};
  assert.deepEqual(first.plaza,second.plaza,'ambient movement must not scroll the solid floor');
  assert.notDeepEqual(first.cloudSea,second.cloudSea,'cloud sea needs visible motion');
  for(const [name,pixels]of Object.entries(first))for(let i=3;i<pixels.length;i+=4)assert.equal(pixels[i],255,'transparent hole in '+name);
});

test('pausing preserves the current cloud pose and resuming discards hidden elapsed time',async()=>{
  const live=(await scene()).renderer;
  const running=ground(live,cloudSea,40),time=live.snapshot().ambientTime;
  assert(Number.isFinite(time));
  const paused=ground(live,cloudSea,500,true),later=ground(live,cloudSea,1000,true);
  assert.equal(live.snapshot().ambientTime,time);assert.equal(live.snapshot().paused,true);
  assert.deepEqual(paused,running);assert.deepEqual(later,paused);
  const resumed=ground(live,cloudSea,5000,false);
  assert.equal(live.snapshot().ambientTime,time);assert.equal(live.snapshot().paused,false);assert.deepEqual(resumed,paused);
  const advanced=ground(live,cloudSea,5000.5,false);
  assert(Math.abs(live.snapshot().ambientTime-time-.5)<1e-9);
  assert.notDeepEqual(advanced,resumed,'fresh elapsed time should resume cloud motion');
});

test('wind moves a tree canopy while the roots stay anchored and pause preserves the full pose',async()=>{
  const s=await scene(),live=s.renderer;
  const tree=live.props().find(p=>p.kind==='jungleTree'&&p.foliage);assert(tree,'the original pack needs an animated forest tree');
  const probe=createCanvas(1,1),pctx=probe.getContext('2d');pctx.scale(1/s.source.width,1/s.source.height);
  live.ground(pctx,{x:0,y:0,width:s.source.width,height:s.source.height},s.source.width,s.source.height,6000,false);
  const width=Math.ceil(tree.w+40),height=Math.ceil(tree.h+40),rootY=Math.ceil(20+tree.h*.9);
  function draw(seconds,reduced=false){
    const canvas=createCanvas(width,height),ctx=canvas.getContext('2d');ctx.translate(20-tree.x,20-tree.y);live.prop(ctx,tree,seconds,reduced);
    return {pixels:ctx.getImageData(0,0,width,height).data,roots:ctx.getImageData(0,rootY,width,height-rootY).data};
  }
  const first=draw(6000),second=draw(6002);
  assert(first.roots.some((value,i)=>i%4===3&&value>8),'the root fixture must include painted pixels');
  assert.notDeepEqual(first.pixels,second.pixels,'tree foliage must visibly respond to wind');
  assert.deepEqual(first.roots,second.roots,'wind must not slide or sway the rooted lower slice');
  assert.deepEqual(draw(8000,true).pixels,second.pixels,'pausing must keep the current tree pose');
  assert.deepEqual(draw(9000,true).pixels,second.pixels,'paused foliage must remain anchored over time');
});

test('props outside the current camera do not submit visible pixels',async()=>{
  const live=(await scene()).renderer;
  ground(live,{x:0,y:0,width:64,height:64},5010,true);
  const p=live.props().find(p=>p.x>1000&&p.y>500);assert(p,'a distant object is required');
  const canvas=createCanvas(192,192),ctx=canvas.getContext('2d');ctx.scale(Math.min(1,190/p.w,190/p.h),Math.min(1,190/p.w,190/p.h));ctx.translate(-p.x,-p.y);
  live.prop(ctx,p,5010,true);
  const pixels=ctx.getImageData(0,0,192,192).data;for(let i=3;i<pixels.length;i+=4)assert.equal(pixels[i],0,'off-camera object escaped culling');
});

test('all modular atlas frames have pixels and stay inside original local image sheets',async()=>{
  const s=await scene(),atlasRequest=s.requests.find(file=>/atlas\.json(?:[?#]|$)/.test(file));
  assert(atlasRequest,'renderer must load a local atlas');
  const {fileURLToPath}=require('node:url');
  const atlasPath=atlasRequest.startsWith('file:')?fileURLToPath(atlasRequest):path.resolve(ROOT,atlasRequest);
  const atlas=JSON.parse(fs.readFileSync(atlasPath,'utf8')),directory=path.dirname(atlasPath);
  assert(Object.keys(atlas.sheets).length>=2,'a separate object/material pack is required');
  for(const [key,file]of Object.entries(atlas.sheets)){
    assert.equal(path.dirname(file),'.','environment sheets must live inside their original package');
    const image=await loadImage(path.join(directory,file)),canvas=createCanvas(image.width,image.height),ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);
    const frames=Object.entries(atlas.frames).filter(([,f])=>f.sheet===key);
    for(const [name,frame]of frames){
      const [x,y,w,h]=frame.rect;
      assert([x,y,w,h].every(Number.isFinite)&&x>=0&&y>=0&&w>0&&h>0&&x+w<=image.width&&y+h<=image.height,'frame outside sheet: '+name);
      const pixels=ctx.getImageData(x,y,w,h).data;let painted=0;
      for(let i=3;i<pixels.length;i+=4)painted+=Number(pixels[i]>8);
      assert(painted>0,'empty sprite frame: '+name);
    }
    if(frames.length){const pixels=ctx.getImageData(0,0,image.width,image.height).data;let transparent=0;for(let i=3;i<pixels.length;i+=4)transparent+=Number(pixels[i]===0);assert(transparent>0,'object sheet requires real alpha: '+key);}
  }
  for(const [name,frame]of Object.entries(atlas.frames))assert(Object.hasOwn(atlas.sheets,frame.sheet),'unknown sheet: '+name);
});

test('asset loading failure is reported instead of presenting a falsely ready map',async()=>{
  await scene();const s=await loadScene({prepare:false,failFetch:true});
  await s.renderer.prepare().catch(()=>{});
  assert.equal(s.renderer.state(),'failed');assert(s.renderer.snapshot().error,'asset failure must carry a diagnostic');
});
