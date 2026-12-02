'use strict';
/* Pixel checks against the integrated renderer and its actual PNGs. This does
 * not simulate a browser, multiplayer service, or a different visual scene. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {loadScene,renderFrame,cameraFor,createCanvas}=require('./render.cjs');
const repo=path.resolve(__dirname,'../..');
const destination=path.join(repo,'docs/review/alubarna/pixel-verification.json');
const propsGuide=JSON.parse(fs.readFileSync(path.join(repo,'assets/alubarna-city/modular-hd/frames-props.json'),'utf8'));
const floraGuide=JSON.parse(fs.readFileSync(path.join(repo,'assets/alubarna-city/modular-hd/frames-flora.json'),'utf8'));
function pixels(canvas){return canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height);}
function difference(a,b){
  assert.equal(a.width,b.width);assert.equal(a.height,b.height);
  let changedPixels=0,maxChannelDelta=0,opaqueReferencePixels=0;
  for(let i=0;i<a.data.length;i+=4){
    if(a.data[i+3]>=128)opaqueReferencePixels++;
    let changed=false;for(let k=0;k<4;k++){const d=Math.abs(a.data[i+k]-b.data[i+k]);if(d){changed=true;maxChannelDelta=Math.max(maxChannelDelta,d);}}
    if(changed)changedPixels++;
  }
  return{pixels:a.width*a.height,changedPixels,maxChannelDelta,opaqueReferencePixels};
}
function integerBox(rect){const x=Math.floor(rect.x),y=Math.floor(rect.y);return{x,y,w:Math.max(1,Math.ceil(rect.x+rect.w)-x),h:Math.max(1,Math.ceil(rect.y+rect.h)-y)};}
function normalizedBox(p,[x,y,w,h]){return{x:p.x+x*p.w,y:p.y+y*p.h,w:w*p.w,h:h*p.h};}
function extract(frame,rect){
  const box=integerBox(rect),x=box.x-frame.bounds.x,y=box.y-frame.bounds.y;
  assert(x>=0&&y>=0&&x+box.w<=frame.canvas.width&&y+box.h<=frame.canvas.height,'authored region must fit its isolated capture');
  return frame.canvas.getContext('2d').getImageData(x,y,box.w,box.h);
}
function isolated(scene,p,seconds,reduced=false){
  const bounds=integerBox({x:p.x-128,y:p.y-128,w:p.w+256,h:p.h+256});
  const camera={x:bounds.x,y:bounds.y,width:bounds.w,height:bounds.h,zoom:1};
  // Ground establishes the real frame clock and viewport; it is deliberately
  // not drawn into the transparent prop image whose alpha is being inspected.
  scene.renderer.ground(createCanvas(1,1).getContext('2d'),camera,bounds.w,bounds.h,seconds,reduced);
  const canvas=createCanvas(bounds.w,bounds.h),c=canvas.getContext('2d');c.translate(-bounds.x,-bounds.y);
  assert.equal(scene.renderer.prop(c,p,seconds,reduced),true,p.id+' must draw');
  return{canvas,bounds};
}
async function main(){
  const report={renderer:'MareAlubarnaLiving / real PNGs / @napi-rs/canvas',browserPlaytest:false,status:'running',checks:[]};
  const write=()=>{fs.mkdirSync(path.dirname(destination),{recursive:true});fs.writeFileSync(destination,JSON.stringify(report,null,2)+'\n');};
  try{
    const scene=await loadScene(),R=scene.renderer,objects=R.props();
    assert.equal(R.state(),'ready');
    const object=kind=>{const p=objects.find(p=>p.kind===kind);assert(p,'real scene contains '+kind);return p;};
    let seconds=0;const advance=delta=>(seconds+=delta);

    const gate=object('gateArch'),gateFrame=isolated(scene,gate,seconds),opening=scene.source.goals.find(p=>p.id==='gate-opening');
    assert(opening,'authoritative gate-opening goal exists');
    const alphaAt=(x,y)=>gateFrame.canvas.getContext('2d').getImageData(Math.round(x)-gateFrame.bounds.x,Math.round(y)-gateFrame.bounds.y,1,1).data[3];
    const openingAlpha=alphaAt(opening.x,opening.y),pillars=gate.feet.map(f=>({x:f.x+f.w/2,y:f.y+f.h*.7}));
    const pillarAlphas=pillars.map(p=>alphaAt(p.x,p.y));
    assert.equal(openingAlpha,0,'actual gate art must leave the navigable corridor transparent');
    assert(pillarAlphas.every(a=>a>=230),'actual gate pillars must remain opaque');
    report.checks.push({name:'gate-alpha',objectId:gate.id,opening:{...opening,alpha:openingAlpha},pillarAlphas,passed:true});

    const motionSpecs=[
      ['foliage','datePalm',p=>normalizedBox(p,p.frame.effects.foliage)],
      ['cloth','royalBanner',p=>normalizedBox(p,p.frame.effects.cloth[0])],
      ['fire','brazier',p=>{const [x,y,w,h]=p.frame.effects.fire;return normalizedBox(p,[x-w/2,y-h,w,h]);}],
      ['cistern-water','waterCistern',p=>normalizedBox(p,p.frame.effects.water)]
    ];
    const captured=new Map();
    for(const [name,kind,region]of motionSpecs){
      const p=object(kind),a=isolated(scene,p,advance(.25)),b=isolated(scene,p,advance(1.75)),rect=region(p);
      const stats=difference(extract(a,rect),extract(b,rect));
      assert(stats.changedPixels>0,name+' must visibly animate in its authored effect region');
      captured.set(kind,{p,a,b});report.checks.push({name,objectId:p.id,region:integerBox(rect),...stats,passed:true});
    }

    // The pole strip comes from its declared atlas center, not a guessed world location.
    const banner=captured.get('royalBanner'),guide=propsGuide.frames.royalBanner;
    const sourceX=guide.effects.fixedPoleCenterAtlasX-guide.rect[0],scale=banner.p.w/guide.rect[2];
    const poleRect={x:banner.p.x+(sourceX-3)*scale,y:banner.p.y,w:6*scale,h:banner.p.h};
    const poleStats=difference(extract(banner.a,poleRect),extract(banner.b,poleRect));
    assert(poleStats.opaqueReferencePixels>10,'pole check must include visible metal/wood');
    assert.equal(poleStats.changedPixels,0,'flag movement must not move its pole');
    report.checks.push({name:'fixed-banner-pole',objectId:banner.p.id,region:integerBox(poleRect),...poleStats,passed:true});

    for(const [kind,field,name]of [['datePalm','fixedTrunkBelowAtlasY','fixed-palm-trunk'],['terracottaPlant','fixedPotBelowAtlasY','fixed-ceramic-pot']]){
      const p=object(kind),guide=floraGuide.frames[kind],start=(guide.effects[field]-guide.rect[1])/guide.rect[3];
      // Two output pixels exclude interpolation at the boundary of the moving cutout.
      const rect={x:p.x,y:p.y+start*p.h+2,w:p.w,h:(1-start)*p.h-2};
      const prior=captured.get(kind),a=prior?.a||isolated(scene,p,advance(.25)),b=prior?.b||isolated(scene,p,advance(1.75));
      const stats=difference(extract(a,rect),extract(b,rect));
      assert(stats.opaqueReferencePixels>20,name+' must inspect the visible fixed part');
      assert.equal(stats.changedPixels,0,name+' must stay anchored');
      report.checks.push({name,objectId:p.id,region:integerBox(rect),...stats,passed:true});
    }

    const floorFocus=scene.source.spawn,floorCamera={x:Math.floor(floorFocus.x-64),y:Math.floor(floorFocus.y-64),width:128,height:128,zoom:1};
    function groundOnly(t){const c=createCanvas(128,128),ctx=c.getContext('2d');ctx.translate(-floorCamera.x,-floorCamera.y);R.ground(ctx,floorCamera,128,128,t,false);return pixels(c);}
    const floorStats=difference(groundOnly(advance(.25)),groundOnly(advance(2)));
    assert.equal(floorStats.opaqueReferencePixels,128*128,'floor sample must contain actual opaque ground');
    assert.equal(floorStats.changedPixels,0,'the ground texture must stay fixed as the ambient clock advances');
    report.checks.push({name:'fixed-ground',anchor:'source.spawn',camera:floorCamera,...floorStats,passed:true});

    const overview={x:0,y:0,width:scene.map.width,height:scene.map.height,zoom:.5};
    const before=renderFrame(scene,1536,1152,overview,advance(.25)),timeBefore=R.snapshot().ambientTime;
    const paused=renderFrame(scene,1536,1152,overview,advance(5),null,true);
    const pausedAgain=renderFrame(scene,1536,1152,overview,advance(9),null,true);
    const pauseStats=difference(pixels(before),pixels(paused)),holdStats=difference(pixels(paused),pixels(pausedAgain));
    assert.equal(pauseStats.changedPixels,0,'pause must preserve the displayed pose');
    assert.equal(holdStats.changedPixels,0,'paused frames must remain pixel-identical');
    assert.equal(R.snapshot().ambientTime,timeBefore,'pause must freeze the animation clock');
    const resumed=renderFrame(scene,1536,1152,overview,advance(2));
    const resumeStats=difference(pixels(pausedAgain),pixels(resumed));
    assert.equal(resumeStats.changedPixels,0,'the first resumed frame must not catch up paused time');
    assert.equal(R.snapshot().ambientTime,timeBefore,'resume starts at the frozen clock');
    const moving=renderFrame(scene,1536,1152,overview,advance(1));
    const movingStats=difference(pixels(resumed),pixels(moving));
    assert(movingStats.changedPixels>0,'animation must continue after resume');
    assert.equal(R.snapshot().ambientTime,timeBefore+1,'one active second advances by one second');
    report.checks.push({name:'pause-and-resume',pausedChangedPixels:pauseStats.changedPixels,heldChangedPixels:holdStats.changedPixels,
      firstResumedChangedPixels:resumeStats.changedPixels,nextActiveChangedPixels:movingStats.changedPixels,clockBefore:timeBefore,clockAfter:R.snapshot().ambientTime,passed:true});

    const fullCamera={x:0,y:0,width:scene.map.width,height:scene.map.height,zoom:1},t=advance(1);
    const full=renderFrame(scene,scene.map.width,scene.map.height,fullCamera,t);
    for(const [name,width,height,focus]of [['square',640,480,scene.source.districts.find(p=>p.id==='praca')],['gate-mobile',393,852,opening]]){
      const original=cameraFor(scene,width,height,focus,1),camera={...original,x:Math.floor(original.x),y:Math.floor(original.y),zoom:1};
      const crop=renderFrame(scene,width,height,camera,t),expected=full.getContext('2d').getImageData(camera.x,camera.y,width,height);
      const stats=difference(expected,pixels(crop));
      report.checks.push({name:'camera-crop-'+name,camera,...stats,passed:stats.changedPixels===0});
      assert.equal(stats.changedPixels,0,name+' camera must match the same region of the full world at 1x');
    }
    report.status='passed';report.snapshot=R.snapshot();write();
    console.log(JSON.stringify({status:report.status,checks:report.checks.length,report:path.relative(repo,destination),results:report.checks.map(c=>({name:c.name,changedPixels:c.changedPixels,passed:c.passed}))},null,2));
  }catch(error){report.status='failed';report.failure={message:error.message,name:error.name};write();console.error(error);process.exitCode=1;}
}
if(require.main===module)main();
module.exports={main,difference};
