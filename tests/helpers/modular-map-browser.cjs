'use strict';
const assert=require('node:assert/strict');

// These snippets run inside the served game's closure, beside the existing QA
// movement hooks. All scenery still comes from the served modular renderer.
function depthFixtureSource(mapId,spec){
 return `depthFixture(){const n=navigator(),spec=${JSON.stringify(spec)},renderer=MareEastBlueLiving.get(${JSON.stringify(mapId)}),p=renderer.props().find(p=>p.id===spec.id);
  if(!p?.tall)throw Error('The authored modular landmark must have depth');
  const {behind,front}=spec;
  if(!n.walkable(behind.x,behind.y)||!n.walkable(front.x,front.y)||!n.path(world.hero,behind).length||!n.path(behind,front).length)throw Error('Both sides of the modular landmark must be reachable');
  if(!MareWorld.occluded(behind,[p],74,74)||MareWorld.occluded(front,[p],74,74))throw Error('The modular landmark must distinguish its behind/front points');
  const probe=document.createElement('canvas');probe.width=48;probe.height=120;const c=probe.getContext('2d');
  const view={x:behind.x-24,y:behind.y-112,width:48,height:120};
  c.save();c.translate(-view.x,-view.y);renderer.ground(c,view,48,120,world.time,true);c.restore();c.clearRect(0,0,48,120);
  let drawCalls=0;const draw=c.drawImage.bind(c);c.drawImage=function(...args){drawCalls++;return draw(...args);};
  c.save();c.translate(-view.x,-view.y);const drawn=renderer.prop(c,p,world.time,true);c.restore();
  const data=c.getImageData(12,32,24,68).data;let pixels=0;for(let i=3;i<data.length;i+=4)if(data[i]>0)pixels++;
  this.snap();return {id:p.id,kind:p.kind,behind,front,pixels,drawn,drawCalls};},`;
}

function depthTrackingSource(mapId,qaName){
 return `const modularDepthRenderer=MareEastBlueLiving.get(${JSON.stringify(mapId)}),modularDepthDraw=modularDepthRenderer.prop;
 modularDepthRenderer.prop=function(c,p,...rest){const q=window[${JSON.stringify(qaName)}];
  const event=q.tracking&&c===q.context?{kind:'scenery',id:p.id,drawn:false}:null;if(event)q.events.push(event);
  let sample=null;
  if(event&&p.id===q.depthTarget){const s=camera.worldToScreen(world.hero.x,world.hero.y),size=Math.ceil(combatVisualHeight(world.hero));
   const x=Math.max(0,Math.floor(s.x-size/2)),y=Math.max(0,Math.floor(s.y-size)),w=Math.min(size,W-x),h=Math.min(size,H-y);
   if(w>0&&h>0){event.sample={x,y,w,h};sample={x,y,w,h,before:c.getImageData(x,y,w,h).data};}}
  const drawn=modularDepthDraw.call(this,c,p,...rest);if(event)event.drawn=!!drawn;
  if(sample){const after=c.getImageData(sample.x,sample.y,sample.w,sample.h).data;let changed=0;
   for(let i=0;i<after.length;i+=4)if([0,1,2].some(channel=>Math.abs(after[i+channel]-sample.before[i+channel])>3))changed++;
   event.changedHeroPixels=changed;}
  return drawn;
 };`;
}

// Click an exposed part of the real return circle. Its center can be covered by
// the location badge on mobile; every candidate remains inside the same marker.
const returnScreenSource=`returnScreen(){this.snap();const p=activeMap().returnPoint,r=canvas.getBoundingClientRect();
  const points=[[0,0],[24,0],[-24,0],[0,-24],[0,24],[24,-24],[-24,-24],[24,24],[-24,24]].map(([dx,dy])=>{
   const s=camera.worldToScreen(p.x+dx,p.y+dy),x=r.left+s.x*r.width/W,y=r.top+s.y*r.height/H;
   return {x,y,world:{x:p.x+dx,y:p.y+dy},hitId:document.elementFromPoint(x,y)?.id};});
  return points.find(p=>p.hitId==='worldCanvas')||points[0];},`;

async function inspectModularScene(page,{mapId,qaName,expectedObjects}){
 const scene=await page.evaluate(({mapId,qaName})=>{
  const q=window[qaName],renderer=MareEastBlueLiving.get(mapId),data=MareMapExports.get(mapId);
  q.stop();const heroBefore={x:q.world.hero.x,y:q.world.hero.y},start=q.world.time;
  const camera={x:900,y:1450,width:900,height:700};
  function render(view,seconds,reduced){
   const canvas=document.createElement('canvas');canvas.width=view.width;canvas.height=view.height;
   const c=canvas.getContext('2d');c.translate(-view.x,-view.y);
   renderer.ground(c,view,canvas.width,canvas.height,seconds,reduced);
   for(const p of renderer.props().slice().sort((a,b)=>a.base-b.base))renderer.prop(c,p,seconds,reduced);
   renderer.foreground(c,view,canvas.width,canvas.height,seconds,reduced);return c;
  }
  function changed(a,b){let count=0;for(let i=0;i<a.length;i+=4)if([0,1,2,3].some(ch=>a[i+ch]!==b[i+ch]))count++;return count;}
  try{
   const first=render(camera,start,false).getImageData(0,0,900,700).data;
   for(let i=0;i<40;i++)q.step(.05,false);
   const time=q.world.time,moving=render(camera,time,false).getImageData(0,0,900,700).data;
   const paused=render(camera,time+10,true).getImageData(0,0,900,700).data;
   const still=render(camera,time+20,true).getImageData(0,0,900,700).data;
   const view={x:1420,y:1950,width:192,height:128};
   const wide=render(camera,time+20,true),narrow=render(view,time+20,true);
   const want=wide.getImageData(view.x-camera.x+4,view.y-camera.y+4,184,120).data,have=narrow.getImageData(4,4,184,120).data;
   let difference=0,badChannels=0,opaque=0;
   for(let i=0;i<have.length;i++){if(i%4===3){opaque+=Number(have[i]===255);continue;}
    const delta=Math.abs(have[i]-want[i]);difference+=delta;badChannels+=Number(delta>3);}
   return {mode:data.spriteMode,snapshot:renderer.snapshot(),size:[data.width,data.height],
    heroBefore,heroAfter:{x:q.world.hero.x,y:q.world.hero.y},elapsed:time-start,
    motionPixels:changed(first,moving),pausePixels:changed(moving,paused),stillPixels:changed(paused,still),
    crop:{opaque,pixels:have.length/4,meanDifference:difference/(have.length*.75),badFraction:badChannels/(have.length*.75)}};
  }finally{q.snap();}
 },{mapId,qaName});
 assert.equal(scene.mode,'modular','catalog travel must select the promoted modular scene');
 assert.equal(scene.snapshot.status,'ready');assert.equal(scene.snapshot.error,null);
 assert.equal(scene.snapshot.objects,expectedObjects,'the complete authored environment must be loaded');
 assert.deepEqual(scene.size,[3072,2304]);
 assert.deepEqual(scene.heroAfter,scene.heroBefore,'ambient animation must work while the hero is stationary');
 assert(scene.elapsed>1.9,'the real simulation clock must advance while automatic combat is off');
 assert(scene.motionPixels>100,'the real scenery layers must animate without actors');
 assert.equal(scene.pausePixels,0,'reduced motion must preserve the last complete scenery pose');
 assert.equal(scene.stillPixels,0,'all layers must stay frozen together');
 assert.equal(scene.crop.opaque,scene.crop.pixels,'the narrow viewport must be completely painted');
 assert(scene.crop.meanDifference<.25&&scene.crop.badFraction<.01,'camera crops must agree at the same world position and ambient phase: '+JSON.stringify(scene.crop));
 return scene;
}

module.exports={depthFixtureSource,depthTrackingSource,returnScreenSource,inspectModularScene};
