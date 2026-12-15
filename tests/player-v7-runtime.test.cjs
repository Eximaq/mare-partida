'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const Runtime=require('../player-v6-runtime.js');

const classes=['sword','brawler','gunner','rogue','cyborg','strategist','healer'];

test('the production facade selects each V7 class skill and dodge without mutating the saved actor',()=>{
  for(const classId of classes){
    const actor={classId,equipment:{weapon:{def:0,durability:37}},appearance96:{version:1,gender:'feminino'}};
    const original=JSON.stringify(actor);
    for(const index of [0,1]){
      const id=`skill_${classId}_${index}`;
      assert.equal(Runtime.projectState(actor,{action:`skill-${index+1}`}).action,id);
      assert.equal(Runtime.projectState(actor,{action:'attack',skillIndex:index}).action,id);
      assert.equal(Runtime.projectState(actor,{action:id}).action,id);
    }
    const dodge=Runtime.projectState(actor,{action:'dodge'});
    assert.equal(dodge.action,`dodge_${classId}`);
    assert.equal(dodge.presentationAction,'dodge');
    assert.equal(dodge.anatomyRevision,'v7');
    assert.equal(JSON.stringify(actor),original);
  }
});

test('the runtime exposes the authored reload and articulated death clocks to its consumers',async()=>{
  assert.equal(Runtime.projectState({classId:'gunner'},{action:'reload'}).action,'reload');
  assert.equal(Runtime.projectState({classId:'rogue'},{action:'dead'}).action,'death');
  assert.equal(typeof Runtime.actionMeta,'function','The shared timing API must expose the authored V7 clip.');
  const meta=Runtime.actionMeta('death',{classId:'rogue'});
  assert.equal(meta.kind,'death');
  assert.equal(meta.durationMs,1440);
  assert.equal(meta.frameCount,72);
  assert.equal(meta.loop,false);
  assert.equal(Runtime.sampleClock(meta,{time:.9}).phase,.625,'The old 900ms cutoff must not prematurely finish V7 death.');
  assert.equal(Runtime.sampleClock(meta,{time:8}).phase,1,'The fallen character must remain in the final pose.');
});

test('a cosmetic hat follows the neck release as well as the final fall',async()=>{
  const {createCanvas}=require('@napi-rs/canvas');
  const manifest=require('../assets/player-v6/manifest.json');
  const Base=require('../player-v6/compositor.js'),Rig=require('../player-v6/rig-engine.js');
  const Bodies=require('../player-v6/base-body-refinement.js'),Fit=require('../player-v6/fit/fit-adapter.js');
  const Proportions=require('../player-v6/v7-body-proportions.js'),Life=require('../player-v6/v7-lifecycle.js');
  const Presentation=Life.decorateRenderer(Proportions.decorateRenderer(Bodies.decorateRenderer(Fit.decorateRenderer(Rig,Base))));
  class PoseRig extends Presentation{load(){return Promise.resolve({loaded:0,failed:[]});}}
  global.MareCosmetics=require('../cosmetics.js');require('../headgear-visibility.js');require('../cosmetic-art.js');
  const directions=Object.fromEntries(['south','north','east'].map(view=>[view,{layers:[{source:'body',rect:[0,0,24,64],sourceAnchor:[12,0],anchor:[448,440],scale:3,bone:'torso'}]}]));
  const m={schema:manifest.schema,version:7,width:896,height:1024,anchors:manifest.anchors,rig:manifest.rig,
    sources:{body:{url:'body.webp',width:64,height:64}},slots:[{id:'body',required:true,default:'male',options:{male:{directions},female:{directions}}}]};
  const engine=new PoseRig(m,{createCanvas}),runtime=Runtime.create({manifest:m,profile:'desktop',createCanvas,
    loadImage:async url=>{const hat=url.includes('/player-cosmetics/'),c=createCanvas(hat?512:64,hat?512:64),ctx=c.getContext('2d');ctx.fillStyle=hat?'#00ff80':'#000000';ctx.fillRect(hat?196:0,hat?80:0,hat?120:64,hat?18:64);return c;}});
  const actor={classId:'sword',equipment:{},cosmetics:{equipped:{head:'straw-hat-v3'}}};
  const near=(a,b)=>{let d=(b-a)%180;if(d>90)d-=180;if(d< -90)d+=180;return d;};
  for(const direction of ['south','north','east','west']){
    await runtime.prepare(actor,{direction,action:'death'});
    for(const phase of [.25,1]){
      const target=createCanvas(800,600),ctx=target.getContext('2d');
      assert.equal(runtime.draw(ctx,actor,{direction,action:'death',progress:phase,x:400,y:420,scale:3.5}),true,runtime.snapshot().error);
      const pixels=ctx.getImageData(0,0,800,600).data,points=[];
      for(let y=0;y<600;y++)for(let x=0;x<800;x++){const i=(y*800+x)*4;if(pixels[i]<20&&pixels[i+1]>220&&pixels[i+2]>90&&pixels[i+2]<160&&pixels[i+3]>200)points.push([x,y]);}
      assert.ok(points.length>80,'The mounted hat remains visible.');
      const mean=points.reduce((a,p)=>[a[0]+p[0]/points.length,a[1]+p[1]/points.length],[0,0]);
      const [xx,xy,yy]=points.reduce((a,p)=>{const x=p[0]-mean[0],y=p[1]-mean[1];return[a[0]+x*x,a[1]+x*y,a[2]+y*y];},[0,0,0]);
      const observed=.5*Math.atan2(2*xy,xx-yy)*180/Math.PI;
      const state=engine.normalizeState({...Runtime.projectState(actor,{direction,action:'death'}),timeMs:phase*1440});
      const head=engine._pose(state).transforms.head,expected=Math.atan2(head[1],head[0])*180/Math.PI*(direction==='west'?-1:1);
      assert.ok(Math.abs(near(observed,expected))<3,`${direction}/${phase}: hat ${observed.toFixed(1)}° must follow head ${expected.toFixed(1)}°`);
    }
  }
});
