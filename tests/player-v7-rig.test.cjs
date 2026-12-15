'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const Runtime=require('../player-v6-runtime.js');
const Base=require('../player-v6/compositor.js'),Rig=require('../player-v6/rig-engine.js');
const Fit=require('../player-v6/fit/fit-adapter.js'),Bodies=require('../player-v6/base-body-refinement.js');
const Proportions=require('../player-v6/v7-body-proportions.js'),Lifecycle=require('../player-v6/v7-lifecycle.js');
const {fixture,alphaBounds,master,canvas}=require('./helpers/player-v6-fixture.cjs');
const Presentation=Lifecycle.decorateRenderer(Proportions.decorateRenderer(Bodies.decorateRenderer(Fit.decorateRenderer(Rig,Base))));
class PoseRig extends Presentation{load(){return Promise.resolve({loaded:0,failed:[]});}}
const point=(m,p)=>[m[0]*p[0]+m[2]*p[1]+m[4],m[1]*p[0]+m[3]*p[1]+m[5]];
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const near=(a,b)=>{let d=(b-a)%360;if(d>180)d-=360;if(d< -180)d+=360;return a+d;};
const views=['south','north','east','west'];
const createRig=(profile='mobile',options={})=>new PoseRig(Bodies.prepareManifest(master,profile),{createCanvas:canvas.createCanvas,...options});
const stateFor=(engine,classId,weapon,view,action,phase,extra={})=>{
  const state=engine.normalizeState({...Runtime.projectState({classId,equipment:{weapon:{def:weapon}},...extra},{direction:view,action}),...extra.state});
  return {...state,timeMs:engine.getActionMeta(state.action,state).durationMs*phase};
};

test('all six dagger grips reverse only in south, stay on the palm, and return without a wrist revolution',()=>{
  const engine=createRig(),daggers=Object.entries(engine.slotMap.get('weapon').options).filter(([,o])=>o.weaponFamily==='dagger');
  assert.equal(daggers.length,6);
  for(const [id]of daggers)for(const view of views)for(const action of ['attack','skill-1','skill-2','dodge','death']){
    const wrists={R:[],L:[]};
    for(let step=0;step<=32;step++){
      const state=stateFor(engine,'rogue',id,view,action,step/32),pose=engine._pose(state);
      const geometry=engine._weaponGeometry(state,pose.sourceView),skeleton=engine.rigSkeletons[pose.sourceView];
      for(const [side,g]of Object.entries(geometry.hands)){
        const hand=pose.transforms['hand'+side],weapon=pose.weaponTransforms[side]||hand;
        const anchor=skeleton['hand'+side].position.map((v,i)=>v+g.offset[i]);
        assert.ok(distance(point(hand,anchor),point(weapon,anchor))<1e-7,`${id}/${view}/${action}: handle must meet ${side} palm`);
        const dot=(hand[0]*weapon[0]+hand[1]*weapon[1])/(Math.hypot(hand[0],hand[1])*Math.hypot(weapon[0],weapon[1]));
        assert.ok(Math.abs(dot-(view==='south'?-1:1))<1e-9,`${id}/${view}/${action}: direction-specific grip`);
        const angle=Math.atan2(hand[1],hand[0])*180/Math.PI;
        wrists[side].push(wrists[side].length?near(wrists[side].at(-1),angle):angle);
      }
    }
    if(action!=='death')for(const angles of Object.values(wrists))if(angles.length){
      assert.ok(Math.abs(angles.at(-1)-angles[0])<1e-7,`${id}/${view}/${action}: wrist must return without a full turn`);
      assert.ok(Math.max(...angles)-Math.min(...angles)<300,`${id}/${view}/${action}: wrist follows a bounded arc`);
    }
  }
});

test('every equipped weapon keeps its authored handle attached during skills, dodge and death',()=>{
  const engine=createRig(),weapons=Object.entries(engine.slotMap.get('weapon').options).filter(([id])=>/^\d+$/.test(id));
  const classes={sword:'sword',dagger:'rogue',gauntlet:'brawler',mechanical_fist:'cyborg',musket:'gunner',dual_pistol:'gunner',arm_cannon:'cyborg',staff:'healer',orb:'strategist',relic:'healer'};
  assert.equal(weapons.length,42);
  for(const [id,option]of weapons)for(const view of views)for(const action of ['skill-1','skill-2','dodge','death'])for(const phase of [.24,.53,1]){
    const state=stateFor(engine,classes[option.weaponFamily],id,view,action,phase),pose=engine._pose(state);
    const geometry=engine._weaponGeometry(state,pose.sourceView),skeleton=engine.rigSkeletons[pose.sourceView];
    for(const values of Object.values(pose.transforms))assert.ok(values.every(Number.isFinite),`${id}/${view}/${action}: finite articulation`);
    for(const [side,g]of Object.entries(geometry.hands)){
      const hand=pose.transforms['hand'+side],weapon=pose.weaponTransforms[side]||hand,anchor=skeleton['hand'+side].position.map((v,i)=>v+g.offset[i]);
      assert.ok(distance(point(hand,anchor),point(weapon,anchor))<1e-6,`${id}/${view}/${action}: ${side} socket separates`);
    }
  }
});

test('the base and equipped silhouette share shortened legs; the calf reduction preserves joint centers and feet at every LOD',()=>{
  for(const profile of ['desktop','mobile','economy']){
    const narrow=createRig(profile),wide=createRig(profile,{baseBodyProportions:{calfWidthScale:1}});
    for(const view of views)for(const action of ['idle','walk','attack','skill-1','dodge','death']){
      const bare=stateFor(narrow,'sword','0',view,action,.47),equipped={...bare,selection:{...bare.selection,coat:'151',legs:'21',boots:'8'}};
      const basePose=narrow._pose(bare),pose=narrow._pose(equipped),reference=wide._pose(equipped),skeleton=narrow.rigSkeletons[pose.sourceView];
      for(const bone of ['pelvis','thighR','thighL','shinR','shinL','footR','footL'])assert.ok(distance(basePose.joints[bone],pose.joints[bone])<1e-7,`${profile}/${view}/${action}: equipment must not restore oversized legs`);
      for(const side of ['R','L']){
        const knee=skeleton['shin'+side].position,ankle=skeleton['foot'+side].position;
        for(const rest of [knee,ankle])assert.ok(distance(point(pose.transforms['shin'+side],rest),point(reference.transforms['shin'+side],rest))<1e-7,'Calf narrowing must retain both joint centers.');
        assert.deepEqual(pose.transforms['foot'+side],reference.transforms['foot'+side],'Feet keep their approved shape.');
        const length=distance(knee,ankle),sample=[knee[0]-(ankle[1]-knee[1])/length*20,knee[1]+(ankle[0]-knee[0])/length*20];
        const width=distance(point(pose.transforms['shin'+side],sample),point(pose.transforms['shin'+side],knee));
        const oldWidth=distance(point(reference.transforms['shin'+side],sample),point(reference.transforms['shin'+side],knee));
        assert.ok(Math.abs(width/oldWidth-.94)<1e-9,'The requested fine reduction is six percent across the calf.');
      }
    }
  }
});

test('the approved female base is discovered before decoding and equipment restores the existing modular body',async()=>{
  const f=fixture({profile:'mobile'}),runtime=f.createRuntime();
  const actor={classId:'rogue',appearance96:{gender:'feminino',hairStyle:'female-bob'},equipment:{weapon:{def:12}}},saved=JSON.stringify(actor);
  assert.equal(await runtime.prepare(actor,{direction:'east'}),true,runtime.snapshot().error);
  assert.ok(f.loads.some(url=>/baseFemaleRefined\.[a-f0-9]+\.webp$/.test(url)));
  assert.ok(!f.loads.some(url=>/baseMaleRefined\./.test(url)));
  const engine=createRig(),state=Runtime.projectState(actor,{direction:'east'}),slot=engine.slotMap.get('body');
  const base=engine.optionFor(slot,state).option;
  assert.equal(base.baseBodySource,'baseFemaleRefined');
  const equipped=engine.optionFor(slot,{...state,selection:{...state.selection,coat:'151'}}).option;
  assert.ok(equipped.layers.some(layer=>layer.source==='pirateBase'));
  assert.ok(!equipped.layers.some(layer=>layer.source==='baseFemaleRefined'));
  assert.equal(JSON.stringify(actor),saved);
});

test('the live facade holds the articulated terminal death and padding does not shift its world anchor',async()=>{
  const f=fixture({profile:'economy'}),runtime=f.createRuntime(),actor={classId:'sword',equipment:{weapon:{def:0},coat:{def:151},boots:{def:8}}};
  await runtime.prepare(actor,{direction:'south'});
  assert.equal(runtime.getActionMeta(actor,{action:'death'}).durationMs,1440);
  const render=(time,x=340,y=240)=>{
    const target=canvas.createCanvas(680,420);
    assert.equal(runtime.draw(target.getContext('2d'),actor,{x,y,action:'death',direction:'south',time}),true,runtime.snapshot().error);
    return target;
  };
  const falling=render(.9),terminal=render(1.44),held=render(9),moved=render(1.44,380,260);
  assert.notDeepEqual(falling.toBuffer('image/png'),terminal.toBuffer('image/png'),'The authored fall continues after the former 900ms cutoff.');
  assert.deepEqual(terminal.toBuffer('image/png'),held.toBuffer('image/png'),'Death holds its final pose.');
  const a=alphaBounds(terminal),b=alphaBounds(moved);
  assert.ok(a.pixels>100&&a.width>a.height,'The terminal equipped body is visible and grounded.');
  assert.equal(b.left-a.left,40);assert.equal(b.top-a.top,20);
  const engine=createRig(),before=engine.getFrameAnchor('foot'),state=stateFor(engine,'sword','0','south','death',1);
  // A geometry-only plan observes the same lifecycle transforms as the raster.
  const pose=engine._pose(state),ground=master.anchors.foot;
  assert.ok(distance(pose.joints.footR,ground)<155,'The fall stays near the original planted foot.');
  assert.deepEqual(engine.getFrameAnchor('foot'),before,'One-shot padding must not leak into the next cached actor.');
});
