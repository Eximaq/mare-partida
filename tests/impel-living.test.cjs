'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {loadLiving,ROOT}=require('./helpers/impel-living-harness.cjs');
let loaded;
const scene=()=>loaded||(loaded=loadLiving());
function draw(s,t,paused=false,camera={x:0,y:0},w=2176,h=1344,omit=null){
  const canvas=s.createCanvas(w,h),c=canvas.getContext('2d');
  c.translate(-camera.x,-camera.y);c.imageSmoothingEnabled=false;
  assert.equal(s.renderer.ground(c,camera,w,h,t,paused),true);
  for(const p of s.context.MareWorld.sortDepth(s.renderer.props().filter(p=>p.id!==omit).map(p=>({y:p.base,p}))))s.renderer.prop(c,p.p,t,paused);
  s.renderer.foreground(c,camera,w,h,t,paused);
  assert.equal(c.imageSmoothingEnabled,false,'environment must restore sprite sampling');
  return canvas;
}
function region(c,x,y,w,h){return Buffer.from(c.getContext('2d').getImageData(x,y,w,h).data);}

test('the active prison can prepare separate ground and depth objects',async()=>{
  // Removing the renderer or its preparation must fail this integration boundary.
  const runtime=path.join(ROOT,'impel-down-living.js');
  assert.ok(fs.existsSync(runtime),'modular Impel renderer is not implemented');
  const s=await scene();assert.equal(s.renderer.state(),'ready');
  const props=s.renderer.props();assert.ok(props.length>12,'prison requires independently sorted architecture and props');
  assert.equal(new Set(props.map(p=>p.id)).size,props.length);
  for(const p of props)assert.ok([p.x,p.y,p.w,p.h,p.base].every(Number.isFinite)&&p.w>0&&p.h>0,p.id);
});

test('preparation preserves the authoritative room and every existing combat route',async()=>{
  const s=await scene(),legacy=vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(ROOT,'impel-down-world.js'),'utf8'),legacy);
  assert.equal(JSON.stringify(s.context.MareImpel.map),JSON.stringify(legacy.MareImpel.map));
  const nav=new s.context.MareWorld.Navigation(s.context.MareImpel.map,32);
  for(const p of [{x:1744,y:736},{x:304,y:736},{x:1872,y:736},{x:1088,y:496},{x:1088,y:1088}])assert.ok(nav.path({x:480,y:736},p).length,JSON.stringify(p));
  assert.equal(nav.projectileClear({x:480,y:736},{x:1744,y:736}),true);
  for(const p of s.renderer.props().filter(p=>p.solidVisual))assert.equal(nav.walkable(p.x+p.w/2,p.base-4),false,'solid decoration must not occupy usable floor: '+p.id);
});

test('fire and moisture animate while central combat floor remains stable',async()=>{
  const s=await scene(),a=draw(s,1),b=draw(s,2);
  assert.notDeepEqual(region(a,0,0,2176,1344),region(b,0,0,2176,1344));
  assert.deepEqual(region(a,900,720,300,130),region(b,900,720,300,130),'clean central floor cannot ripple or wobble');
  const fires=s.renderer.props().filter(p=>p.kind==='brazier');assert.ok(fires.length>1);
  const p=fires[0],x=Math.max(0,Math.floor(p.x-30)),y=Math.max(0,Math.floor(p.y-50));
  assert.notDeepEqual(region(a,x,y,Math.ceil(p.w+60),Math.ceil(p.h+80)),region(b,x,y,Math.ceil(p.w+60),Math.ceil(p.h+80)),'brazier is animated at its own position');
});

test('brazier flames rise visibly above the bowl instead of hiding behind the iron sprite',async()=>{
  const s=await scene(),c=draw(s,3),p=s.renderer.props().find(p=>p.kind==='brazier');
  const pixels=region(c,Math.floor(p.cx-20),Math.floor(p.y-42),40,40);
  let warm=0;for(let i=0;i<pixels.length;i+=4)if(pixels[i]>200&&pixels[i+1]>90&&pixels[i+2]<150)warm++;
  assert.ok(warm>60,'visible flame must reach above the bowl');
});

test('mounted chains, lanterns and windows stay visible in the game depth queue',async()=>{
  const s=await scene(),full=draw(s,3,true);
  for(const suffix of ['hanging-chain-0','north-lantern-0','west-window-0']){
    const p=s.renderer.props().find(p=>p.id==='impel-living-'+suffix);
    const without=draw(s,3,true,{x:0,y:0},2176,1344,p.id);
    const x=Math.floor(p.x),y=Math.floor(p.y),w=Math.ceil(p.w),h=Math.ceil(p.h);
    const a=region(full,x,y,w,h),b=region(without,x,y,w,h);let changed=0;
    for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>15)changed++;
    assert.ok(changed>150,'mounted item cannot be buried behind its supporting masonry: '+suffix);
  }
});

test('environment pause freezes the complete image and resumes without catch-up',async()=>{
  const s=await scene();draw(s,4);const a=draw(s,5,true),b=draw(s,105,true),c=draw(s,205,false);
  assert.deepEqual(region(a,0,0,2176,1344),region(b,0,0,2176,1344));
  assert.deepEqual(region(b,0,0,2176,1344),region(c,0,0,2176,1344));
  const d=draw(s,206,false);assert.notDeepEqual(region(c,0,0,2176,1344),region(d,0,0,2176,1344));
});

test('desktop and narrow camera crops remain opaque and align with the same world',async()=>{
  const s=await scene(),full=draw(s,207,true);
  for(const [camera,w,h]of [[{x:300,y:400},1366,768],[{x:320,y:320},393,852]]){
    const crop=draw(s,207,true,camera,w,h),a=region(crop,3,3,w-6,h-6),b=region(full,camera.x+3,camera.y+3,w-6,h-6);
    let sum=0;for(let i=0;i<a.length;i++){sum+=Math.abs(a[i]-b[i]);if(i%4===3)assert.equal(a[i],255,'camera contains no holes');}
    assert.ok(sum/a.length<.15,'camera uses the same world pixels');
  }
});

test('device motion preference and a hidden document freeze environmental rendering',async()=>{
  const s=await loadLiving({reducedMotion:true}),a=draw(s,1),b=draw(s,20);
  assert.deepEqual(region(a,0,0,2176,1344),region(b,0,0,2176,1344));
  s.media.matches=false;draw(s,21);const c=draw(s,22);
  assert.notDeepEqual(region(a,0,0,2176,1344),region(c,0,0,2176,1344));
  s.document.hidden=true;const d=draw(s,23),e=draw(s,123);
  assert.deepEqual(region(c,0,0,2176,1344),region(d,0,0,2176,1344));
  assert.deepEqual(region(d,0,0,2176,1344),region(e,0,0,2176,1344));
  assert.equal(s.renderer.diagnostics().terrainBuilds,1,'animation never rebuilds the entire ground');
});

test('an unavailable atlas fails atomically so the game can keep its legacy scene',async()=>{
  const s=await loadLiving({prepare:false});s.context.fetch=async()=>({ok:false});
  await assert.rejects(s.renderer.prepare(),/Atlas de Impel Down indisponível/);
  assert.equal(s.renderer.state(),'failed');assert.equal(s.renderer.props().length,0);
  const c=s.createCanvas(1,1).getContext('2d');assert.equal(s.renderer.ground(c,{x:0,y:0},1,1,0),false);
  assert.ok(s.context.MareImpel.map.terrainWalkable(480,736));
});
