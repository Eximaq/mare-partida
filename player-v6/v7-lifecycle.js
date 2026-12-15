/* Approved lifecycle motion, carried by the articulated equipment rig.
 * A death is a one-shot loss of support, knee collapse, fall and grounded hold.
 * The same clip serves both proportional bodies in the V6/V7 comparison.
 */
(function(root){
  'use strict';
  const node=typeof module!=='undefined'&&module.exports;
  const timeline=node?require('./timelines.js'):root.KaizokuTimelines;
  const Arms=node?require('./v7-arm-motion.js'):root.KaizokuV7Arms;
  const ProjectedPose=node?require('./pose-v3.js'):root.KaizokuProjectedPose;
  if(!timeline||!ProjectedPose)throw new Error('A sequência do personagem não foi carregada.');
  const prior={sample:timeline.sample,meta:timeline.meta,resolve:timeline.resolve};
  const DURATION=1440,FRAME_COUNT=72,RAD=Math.PI/180;
  const clamp=v=>Math.max(0,Math.min(1,v)),smooth=v=>{v=clamp(v);return v*v*v*(v*(v*6-15)+10);};
  const mix=(a,b,t)=>a+(b-a)*t;
  const near=(a,b)=>{let d=(b-a)%360;if(d>180)d-=360;if(d< -180)d+=360;return a+d;};
  const polar=(a,length)=>[Math.cos(a*RAD)*length,Math.sin(a*RAD)*length];
  const deathId=id=>['death','dead','dying'].includes(id);
  const deathMeta=co=>({id:'death',label:'Morte',kind:'death',category:'basic',classId:co?.classId||'sword',durationMs:DURATION,frameCount:FRAME_COUNT,loop:false,contactFrame:null,contactPhases:[],stages:[
    {label:'Perda de força',from:0,to:.18},
    {label:'Joelhos cedem',from:.18,to:.40},
    {label:'Tombamento',from:.40,to:.82},
    {label:'Acomodação no chão',from:.82,to:.94},
    {label:'Pose final',from:.94,to:1}
  ]});
  function progress(timeMs){
    const phase=clamp((Number(timeMs)||0)/DURATION);
    return {phase,weak:smooth(phase/.23),buckle:smooth((phase-.10)/.34),
      fall:smooth((phase-.32)/.50),settle:smooth((phase-.76)/.18),
      stage:phase<.18?'Perda de força':phase<.40?'Joelhos cedem':phase<.82?'Tombamento':phase<.94?'Acomodação no chão':'Pose final'};
  }
  function fallTransform(renderer,state,p,frame=false){
    const M=ProjectedPose.matrices,view=state.view==='west'?'east':state.view;
    const sign=(view==='north'?-1:1)*(frame&&state.view==='west'?-1:1);
    const impact=Math.sin(Math.PI*clamp((p.phase-.72)/.22))**2;
    const angle=sign*(88*p.fall-2*p.settle+2*impact);
    const foot=frame?renderer.getFrameAnchor('foot'):(renderer.manifest.anchors?.foot||[renderer.bindFrame.width/2,858]);
    return M.multiply(M.translate(foot[0]+sign*12*p.settle,foot[1]-28*p.fall-3*impact),M.multiply(M.rotate(angle*RAD),M.translate(-foot[0],-foot[1])));
  }
  function relaxArms(c,co,view,p){
    const bases=Arms?.rest(co,view);
    if(!bases||p.phase<=0)return;
    const droop=smooth((p.phase-.015)/.28),ground=smooth((p.phase-.40)/.46);
    const finalRoll=view==='north'?-86:86;
    const longWeapon=['sword','staff','musket'].includes(co.weaponFamily);
    delete c.screenArms;delete c.screenPoints;delete c.weaponForeshortening;
    c.screenTargets={};c.handTargetMode=null;c.supportEnabled=co.gripMode==='two_handed';
    c.v7ArmAnatomy=true;c.v7ArmWeight=smooth(p.phase/.28);c.v7WeaponFamily=co.weaponFamily;
    c.handFollowsForearm={R:0,L:0};c.independentWeaponAim={};
    c.kick=c.kickL=c.load=c.charge=c.emit=0;
    for(const side of ['R','L']){
      const b=bases[side],mirror=view!=='east'&&((view==='north')!==(side==='L'));
      const targetUpper=view==='east'?(side==='R'?104:111):(side==='R'?112:118);
      const targetFore=view==='east'?(side==='R'?70:49):(side==='R'?70:72);
      let upper=mix(b.upper,near(b.upper,mirror?180-targetUpper:targetUpper),droop);
      const lowered=near(b.fore,mirror?180-targetFore:targetFore);
      let terminalFore=lowered,floorAim=null;
      if(longWeapon&&Number.isFinite(b.aim)&&(side==='R'||co.gripMode==='dual')){
        // Let the long blade/stock/shaft settle along the floor. The wrist
        // and optical weapon axis turn together, retaining their calibration.
        const a=near(b.aim,-finalRoll),other=near(b.aim,180-finalRoll);
        floorAim=Math.abs(a-b.aim)<Math.abs(other-b.aim)?a:other;
        terminalFore=near(lowered,b.fore+(floorAim-b.aim));
      }
      if(co.weaponFamily==='sword'&&side==='R'&&Number.isFinite(floorAim)){
        // In the back view, a limp arm must settle beside the torso rather
        // than keep the blade lifted above it. A small wrist flexion allows
        // the elbow to rest lower while the long blade remains horizontal.
        const settledUpper=view==='north'?140:view==='east'?104:90;
        terminalFore=view==='north'?40:view==='east'?Math.max(10,terminalFore):20;
        upper=mix(upper,near(upper,settledUpper),ground);
      }
      let fore=mix(mix(b.fore,lowered,droop),terminalFore,ground);
      if(co.gripMode==='two_handed'&&side==='R'&&Number.isFinite(floorAim)){
        // The rifle lowers as one weight held by both palms. Passing its
        // cross-body forearm through a generic hanging pose made the stock
        // swing upright before the fall, instead of simply losing support.
        fore=b.fore+(floorAim-b.aim)*smooth((p.phase-.10)/.74);
      }
      const ul=mix(b.upperLength,b.bindUpper*.98,droop),fl=mix(b.foreLength,b.bindFore*.96,droop);
      const elbow=polar(upper,ul),foreVector=polar(fore,fl);
      c.screenTargets[side]={elbow,wrist:[elbow[0]+foreVector[0],elbow[1]+foreVector[1]],mix:1};
      let hand=b.hand+(fore-b.fore);
      if(co.weaponFamily==='sword'&&side==='R'&&Number.isFinite(floorAim))hand=mix(hand,b.hand+(floorAim-b.aim),ground);
      c.handAngles[side]=hand;
      const calibrated=Number.isFinite(b.aim);
      (c.weaponAim||(c.weaponAim={}))[side]=calibrated?b.aim+(hand-b.hand):null;
      // The two-hand solver owns the support socket; single/dual weapons
      // retain their authored optical offset while sharing the exact palm.
      c.independentWeaponAim[side]=calibrated&&co.gripMode!=='two_handed';
    }
  }
  timeline.resolve=function(id){return deathId(id)?'death':prior.resolve(id);};
  timeline.meta=function(id,co){return deathId(id)?deathMeta(co):prior.meta(id,co);};
  timeline.sample=function(id,timeMs,view,co){
    if(!deathId(id))return prior.sample(id,timeMs,view,co);
    co=timeline.context(co);view=view==='west'?'east':view;
    const p=progress(timeMs),motion=JSON.parse(JSON.stringify(prior.sample('idle',0,view,co))),c=motion.controls;
    // First lose height while the feet still carry the body. A staggered
    // knee collapse then shortens the silhouette before the torso tips over.
    c.root.up-=.26*p.buckle+.09*p.fall+.015*p.settle;
    c.root.forward+=.06*p.buckle-.03*p.settle;
    c.body.lean+=20*p.buckle-5*p.settle;
    c.body.roll+=4*p.weak+3*p.buckle;
    c.body.yaw+=2*p.buckle*(1-p.settle);
    c.legs.R.forward+=.08*p.buckle-.02*p.settle;
    c.legs.L.forward-=.05*p.buckle+.02*p.fall;
    c.legs.R.lateral+=.13*p.fall;c.legs.L.lateral-=.13*p.fall;
    c.legs.R.lift+=.018*p.fall*(1-p.settle);c.legs.L.lift+=.035*p.fall*(1-p.settle);
    c.legs.R.pitch+=8*p.fall-5*p.settle;c.legs.L.pitch-=5*p.fall;
    c.legs.R.stance=c.legs.L.stance=p.phase<.48;
    relaxArms(c,co,view,p);
    c.secondary.hair=3*p.fall*(1-p.settle);
    c.secondary.coatR=5*p.fall*(1-p.settle);c.secondary.coatL=-3*p.fall*(1-p.settle);
    c.v6JointContinuity=true;
    return {...motion,...deathMeta(co),phase:p.phase,timeMs:p.phase*DURATION,controls:c,contact:false,
      deathProgress:p.phase,deathCameraProgress:p.fall,deathStage:p.stage,deathTerminal:p.phase===1,
      method:'v7-articulated-death'};
  };
  function decorateRenderer(Rig){
   if(Rig.v7Lifecycle)return Rig;
   class LifecycleRig extends Rig{
    render(canvas,state={},options={}){
      if(!deathId(state.action))return super.render(canvas,state,options);
      // The horizontal fall needs a little more room than an upright avatar.
      // This padding belongs to the raster, not the character scale. Expose
      // the padded foot anchor before restoring the reusable renderer state.
      const originalOrigin=this.frameOrigin,originalWidth=this.width,originalHeight=this.height;
      this.frameOrigin=[originalOrigin[0]+180,originalOrigin[1]];this.width+=360;this.height+=300;
      try{const p=progress(state.timeMs);return {...super.render(canvas,state,options),reviewCanvasPadding:180,
        frameFootAnchor:this.getFrameAnchor('foot'),deathFrameTransform:fallTransform(this,state,p,true),
        deathProgress:p.phase,deathCameraProgress:p.fall,deathStage:p.stage,deathTerminal:p.phase===1};}
      finally{this.frameOrigin=originalOrigin;this.width=originalWidth;this.height=originalHeight;}
    }
    _pose(state){
      const pose=super._pose(state);
      if(!deathId(state.action))return pose;
      const p=progress(state.timeMs),fall=p.fall,sign=pose.sourceView==='north'?-1:1;
      const M=ProjectedPose.matrices;
      // A small neck release precedes the torso landing. Head, face, hair and
      // headgear share this joint, so no part drifts away from the neck.
      const neck=pose.joints.head,headAngle=sign*(8*p.weak+3*p.settle);
      const headTurn=M.multiply(M.translate(...neck),M.multiply(M.rotate(headAngle*RAD),M.translate(-neck[0],-neck[1])));
      for(const name of ['head','hairFront','hairBack'])if(pose.transforms[name]){
        pose.transforms[name]=M.multiply(headTurn,pose.transforms[name]);
        pose.joints[name]=M.point(headTurn,pose.joints[name]);pose.rotations[name]+=headAngle;
      }
      if(state.cosmeticUnfallen)return pose;
      const impact=Math.sin(Math.PI*clamp((p.phase-.72)/.22))**2;
      const angle=sign*(88*fall-2*p.settle+2*impact);
      const transform=fallTransform(this,state,p);
      for(const map of [pose.transforms,pose.weaponTransforms])for(const key of Object.keys(map||{}))map[key]=M.multiply(transform,map[key]);
      for(const map of [pose.joints,pose.projectedEnds])for(const key of Object.keys(map||{}))map[key]=M.point(transform,map[key]);
      for(const key of Object.keys(pose.rotations))pose.rotations[key]+=angle;
      for(const metric of Object.values(pose.armMetrics||{}))for(const key of ['elbow','wrist','requested'])if(Array.isArray(metric[key]))metric[key]=M.point(transform,metric[key]);
      if(pose.supportMetric){pose.supportMetric.target=M.point(transform,pose.supportMetric.target);pose.supportMetric.actual=M.point(transform,pose.supportMetric.actual);}
      // The legacy zero-time rifle guard resets these diagnostic endpoints
      // to bind even though its support solver has already moved the arms.
      // Keep death's endpoint data aligned with the actual solved matrices.
      for(const [a,b]of [['upperArmR','forearmR'],['forearmR','handR'],['upperArmL','forearmL'],['forearmL','handL'],['thighR','shinR'],['shinR','footR'],['thighL','shinL'],['shinL','footL']])pose.projectedEnds[a]=pose.joints[b].slice();
      pose.deathProgress=p.phase;pose.deathCameraProgress=fall;pose.deathStage=p.stage;pose.deathTerminal=p.phase===1;
      return pose;
    }
  }
   LifecycleRig.v7Lifecycle=true;return LifecycleRig;
  }
  root.KaizokuV7Lifecycle={deathMeta,progress,decorateRenderer,version:'v7-articulated-death-1'};
  if(node)module.exports=root.KaizokuV7Lifecycle;
})(typeof globalThis!=='undefined'?globalThis:this);
