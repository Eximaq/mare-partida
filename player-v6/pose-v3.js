/* Projection and bind-pose preserving transforms. No image-space leg IK.
 * Every point is the source bindpoint plus a projected 3D displacement.
 * A zero control pose produces identity matrices for every authored part.
 */
(function(root){
 'use strict';
 const RAD=Math.PI/180,DEG=180/Math.PI,I=[1,0,0,1,0,0];
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 const mul=(a,b)=>[a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];
 const point=(m,p)=>[m[0]*p[0]+m[2]*p[1]+m[4],m[1]*p[0]+m[3]*p[1]+m[5]];
 const translate=(x,y)=>[1,0,0,1,x,y];
 const rotate=a=>[Math.cos(a),Math.sin(a),-Math.sin(a),Math.cos(a),0,0];
 const add=(a,b)=>[a[0]+b[0],a[1]+b[1]];
 const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]];
 const length=a=>Math.hypot(a[0],a[1]);
 const angle=a=>Math.atan2(a[1],a[0]);
 function blendVector(a,b,t){
  if(t<=0)return a.slice();if(t>=1)return b.slice();
  const aa=angle(a),bb=angle(b);let delta=bb-aa;while(delta>Math.PI)delta-=Math.PI*2;while(delta< -Math.PI)delta+=Math.PI*2;
  const r=length(a)+(length(b)-length(a))*t,q=aa+delta*t;return[Math.cos(q)*r,Math.sin(q)*r];
 }
 function rigid(rest,posed,degrees=0){return mul(translate(...posed),mul(rotate(degrees*RAD),translate(-rest[0],-rest[1])));}
 function segment(restA,restB,posedA,posedB){
  const r=sub(restB,restA),v=sub(posedB,posedA),rl=length(r),vl=length(v);
  if(rl<1e-6||vl<1e-6)return{matrix:rigid(restA,posedA),scale:1,angle:0};
  const u=[r[0]/rl,r[1]/rl],n=[-u[1],u[0]],pv=[-v[1]/vl,v[0]/vl];
  // Only the longitudinal axis changes with foreshortening. Width remains 1:1.
  const a=v[0]/rl*u[0]+pv[0]*n[0],b=v[1]/rl*u[0]+pv[1]*n[0];
  const c=v[0]/rl*u[1]+pv[0]*n[1],d=v[1]/rl*u[1]+pv[1]*n[1];
  return{matrix:[a,b,c,d,posedA[0]-a*restA[0]-c*restA[1],posedA[1]-b*restA[0]-d*restA[1]],scale:vl/rl,angle:(angle(v)-angle(r))*DEG};
 }
 function makeProjection(view,elevationDegrees=20){
  const e=elevationDegrees*RAD,s=Math.sin(e),c=Math.cos(e);
  if(view==='east')return{screen:p=>[p[1],-p[0]*s-p[2]*c],depth:p=>-p[0]*c+p[2]*s,elevation:e,c,s};
  if(view==='north')return{screen:p=>[-p[0],-p[1]*s-p[2]*c],depth:p=>-p[1]*c+p[2]*s,elevation:e,c,s};
  return{screen:p=>[p[0],p[1]*s-p[2]*c],depth:p=>p[1]*c+p[2]*s,elevation:e,c,s};
 }
 // Sagittal IK: hip and ankle are [forward,height]. The knee pole is forward.
 // This remains forward for south/north too; it is never a lateral screen pole.
 function legKnee(hip,ankle,l1,l2){
  const dx=ankle[0]-hip[0],dz=ankle[1]-hip[1],distance=Math.hypot(dx,dz);
  const d=clamp(distance,Math.abs(l1-l2)+.0001,l1+l2-.0001),ux=distance>1e-8?dx/distance:0,uz=distance>1e-8?dz/distance:-1;
  const along=(l1*l1+d*d-l2*l2)/(2*d),out=Math.sqrt(Math.max(0,l1*l1-along*along));
  return{point:[hip[0]+ux*along-uz*out,hip[1]+uz*along+ux*out],reachRatio:distance/(l1+l2),flexion:180-Math.acos(clamp((l1*l1+l2*l2-d*d)/(2*l1*l2),-1,1))*DEG};
 }
 function unprojectRest(vector,view,projection){
  // The authored lateral splay/profile angle belongs to the rest shape. Rebuild
  // that vector, then rotate it; adding a second splay would lengthen the arm.
  if(view==='east')return[0,vector[0],-vector[1]/projection.c];
  return[(view==='north'?-1:1)*vector[0],0,-vector[1]/projection.c];
 }
 function armVector(rest,swing,abduct,side){
  const a=swing*RAD,b=abduct*RAD*(side==='R'?1:-1);
  const x=rest[0]*Math.cos(b)+rest[2]*Math.sin(b),z=-rest[0]*Math.sin(b)+rest[2]*Math.cos(b);
  return[x,rest[1]*Math.cos(a)-z*Math.sin(a),rest[1]*Math.sin(a)+z*Math.cos(a)];
 }
 // The elbow pole is fixed for the whole clip. Near extension, cubic softness
 // avoids an IK branch flip or a single-frame straight-arm snap.
 function armIK(shoulder,target,l1,l2,pole=1){
  const v=sub(target,shoulder),raw=length(v),sum=l1+l2,soft=sum*.055,limit=sum*.999;
  let d=raw;if(d>limit-soft)d=limit-soft+soft*(1-Math.exp(-(d-(limit-soft))/soft));
  d=clamp(d,Math.abs(l1-l2)+sum*.05,limit);
  const u=raw>1e-8?[v[0]/raw,v[1]/raw]:[0,1],along=(l1*l1+d*d-l2*l2)/(2*d),out=Math.sqrt(Math.max(0,l1*l1-along*along));
  return{elbow:[shoulder[0]+u[0]*along-u[1]*out*pole,shoulder[1]+u[1]*along+u[0]*out*pole],wrist:[shoulder[0]+u[0]*d,shoulder[1]+u[1]*d],requested:target.slice(),error:Math.abs(raw-d),reachRatio:raw/sum,pole};
 }
 function pose(skeleton,motion,view='south',options={}){
  const physicalView=view==='west'?'east':view;
  const projection=makeProjection(physicalView,options.elevationDegrees??20),c=motion.controls;
  const p=name=>skeleton[name]?.position||[0,0];
  const allNames=Object.keys(skeleton),transforms={},weaponTransforms={},joints={},depths={},boneScales={},projectedEnds={},rotations={},legMetrics={},armMetrics={};
  const legLengths=['R','L'].map(side=>length(sub(p('shin'+side),p('thigh'+side)))+length(sub(p('foot'+side),p('shin'+side))));
  const unit=(legLengths[0]+legLengths[1])/2/projection.c||200;
  const rootWorld=[c.root.lateral*unit,c.root.forward*unit,c.root.up*unit],rootDelta=projection.screen(rootWorld);
  const pelvis=p('pelvis'),pelvisPos=add(pelvis,rootDelta);
  const bodyAngle=physicalView==='east'?c.body.lean:physicalView==='north'?-c.body.roll:c.body.roll;
  // One stable trunk transform also carries the collar and the shoulder sockets.
  const yaw=c.body.yaw*RAD,turn=physicalView==='east'?1-.04*(1-Math.cos(yaw)):.30+.70*Math.cos(yaw),shear=Math.sin(yaw)*(physicalView==='east'?.025:.055);
  const bodyMatrix=mul(rigid(pelvis,pelvisPos,bodyAngle),mul(translate(...pelvis),mul([turn,0,shear,1,0,0],translate(-pelvis[0],-pelvis[1]))));
  for(const name of allNames){joints[name]=point(bodyMatrix,p(name));transforms[name]=bodyMatrix.slice();boneScales[name]=1;rotations[name]=bodyAngle;depths[name]=projection.depth(rootWorld);}
  transforms.pelvis=rigid(pelvis,pelvisPos);joints.pelvis=pelvisPos;rotations.pelvis=0;
  if(skeleton.head){
   // Eyes remain level. The head follows the neck position without pendulum motion.
   const hp=point(bodyMatrix,p('head'));joints.head=hp;transforms.head=rigid(p('head'),hp,0);rotations.head=0;
  }
  for(const side of ['R','L']){
   const hipName='thigh'+side,kneeName='shin'+side,footName='foot'+side;
   if(!skeleton[hipName]||!skeleton[kneeName]||!skeleton[footName])continue;
   const hipRest=p(hipName),kneeRest=p(kneeName),footRest=p(footName),leg=c.legs[side];
   const l1=length(sub(kneeRest,hipRest))/projection.c,l2=length(sub(footRest,kneeRest))/projection.c,total=l1+l2;
   const neutralHeight=total*.995;
   const base=legKnee([0,neutralHeight],[0,0],l1,l2);
   const ankle=[leg.forward*total,leg.lift*total],hip=[rootWorld[1],neutralHeight+rootWorld[2]];
   const solved=legKnee(hip,ankle,l1,l2);
   const hipDelta=projection.screen(rootWorld);
   const kneeWorld=[rootWorld[0]*.55,solved.point[0]-base.point[0],solved.point[1]-base.point[1]];
   const footWorld=[(leg.lateral||0)*total,ankle[0],ankle[1]];
   joints[hipName]=add(hipRest,hipDelta);joints[kneeName]=add(kneeRest,projection.screen(kneeWorld));joints[footName]=add(footRest,projection.screen(footWorld));
   for(const [name,next] of [[hipName,kneeName],[kneeName,footName]]){
    const result=segment(p(name),p(next),joints[name],joints[next]);transforms[name]=result.matrix;boneScales[name]=result.scale;rotations[name]=result.angle;projectedEnds[name]=joints[next].slice();
   }
   const footAngle=physicalView==='east'?leg.pitch||0:0;
   transforms[footName]=rigid(footRest,joints[footName],footAngle);boneScales[footName]=1;rotations[footName]=footAngle;
   const lateralBase=(side==='R'?-1:1)*unit*.075;
   const depth=projection.depth([lateralBase,(ankle[0]+solved.point[0]-base.point[0])*.5,0]);
   // All segments of a leg share one painter group, including the boot socket.
   depths[hipName]=depths[kneeName]=depths[footName]=depth;
   legMetrics[side]={stance:leg.stance,cycle:leg.phase??null,forward:ankle[0],lift:ankle[1],kneeForward:solved.point[0],flexionDegrees:solved.flexion,reachRatio:solved.reachRatio};
  }
  const frontSkeleton=options.allSkeletons?.south;
  for(const side of ['R','L']){
   const upper='upperArm'+side,fore='forearm'+side,hand='hand'+side;
   if(!skeleton[upper]||!skeleton[fore]||!skeleton[hand])continue;
   const arm=c.arms[side],shoulderRest=p(upper),elbowRest=p(fore),handRest=p(hand);
   const restU=unprojectRest(sub(elbowRest,shoulderRest),physicalView,projection),restV=unprojectRest(sub(handRest,elbowRest),physicalView,projection);
   let shoulder=point(bodyMatrix,shoulderRest);
   const lateralDistance=frontSkeleton?.[upper]?Math.abs(frontSkeleton[upper].position[0]-(frontSkeleton.chest?.position[0]||frontSkeleton.head.position[0])):unit*.21;
   const lateral=(side==='R'?-1:1)*lateralDistance;
   const yawWorld=[lateral*(Math.cos(yaw)-1),lateral*Math.sin(yaw),0];
   // The torso affine transform owns the shoulder socket. A second lateral
   // yaw offset would detach the sleeve from that exact socket.
   joints[upper]=shoulder;
   const u=armVector(restU,arm.swing,arm.abduct,side),v=armVector(restV,arm.swing+arm.elbow,arm.abduct*.6,side);
   joints[fore]=add(shoulder,projection.screen(u));
   joints[hand]=add(joints[fore],projection.screen(v));
   const l1=length(sub(elbowRest,shoulderRest)),l2=length(sub(handRest,elbowRest));
   const requestedMode=c.handTargetMode,mode=side==='L'&&['rifle','cannon'].includes(requestedMode)&&!['two_handed','dual'].includes(options.weapon?.gripMode)?null:requestedMode,aim=clamp(c.aim||0,0,1),kick=(side==='R'?c.kick:c.kickL)||0,frontSign=physicalView==='north'?-1:1;
   let target=joints[hand];
   if(mode==='rifle'||mode==='dual-gun'||mode==='cannon'){
    const along=physicalView==='east'?(.16+.19*aim-.045*kick):frontSign*(side==='R'?.15:-.15),down=.35-.25*aim+.035*kick;
    target=add(shoulder,[along*unit,down*unit]);
    if(mode==='dual-gun'){target[0]+=(physicalView==='east'?.12:frontSign*(side==='R'?-.10:.10))*unit;target[1]-=.06*unit*aim;}
    if(mode==='cannon'){target[0]+=(physicalView==='east'?.16:frontSign*-.05)*unit*aim;}
    if(c.fixedFirearmGuard){
     const x=physicalView==='east'?.085:frontSign*(side==='R'?.14:-.14),y=.22;
     target=add(shoulder,[(x-(physicalView==='east'?.018:0)*kick)*unit,(y+.010*kick)*unit]);
     if(mode==='rifle'&&options.weapon?.gripMode==='two_handed'&&physicalView!=='east'&&side==='R')target=add(shoulder,[-.18*frontSign*unit,(.22+.01*kick)*unit]);
     if(mode==='dual-gun'||mode==='cannon')target[0]+=(physicalView==='east'?.18:frontSign*(side==='R'?.03:-.03))*unit;
     if(mode==='dual-gun'){
      const dx=physicalView==='east'?(side==='R'?.23:.34):frontSign*(side==='R'?-.03:.03),dy=physicalView==='east'?(side==='R'?.29:.20):.32;
      target=add(shoulder,[(dx-(physicalView==='east'?.012:0)*kick)*unit,(dy+.006*kick)*unit]);
     }
    }
   }else if(mode==='focus'&&side==='R'){
    const emit=c.emit||0,charge=c.charge||0;
    target=add(shoulder,[(physicalView==='east'?.23+.17*emit-.04*charge:frontSign*.16)*unit,(.28-.11*emit-.08*charge)*unit]);
   }else if(options.weapon?.family==='staff'&&side==='R'){
    const shift=physicalView==='east'?[unit*.10,-unit*.035]:[(physicalView==='north'?1:-1)*unit*.055,-unit*.02];target=add(target,shift);
   }
   if(motion.kind!=='hurt'||c.v7ArmAnatomy){
    const pole=physicalView==='east'?1:(side==='R'?1:-1)*frontSign;
    const solved=armIK(shoulder,target,l1,l2,pole),mix=mode?1:clamp((Math.abs(arm.swing)+Math.abs(arm.elbow)*.8+Math.abs(arm.abduct))/28,0,1);
    // Rest pose fades continuously into the fixed-pole solve. In particular,
    // breathing must not trigger an IK snap after the exact source frame.
    joints[fore]=joints[fore].map((v,i)=>v+(solved.elbow[i]-v)*mix);joints[hand]=joints[hand].map((v,i)=>v+(solved.wrist[i]-v)*mix);armMetrics[side]={...solved,mix};
   }
   if(c.screenArms?.[side]){
    const fk=c.screenArms[side],upperAngle=(fk.upper+bodyAngle)*RAD,foreAngle=(fk.fore+bodyAngle)*RAD;
    joints[fore]=add(shoulder,point(rotate(upperAngle),sub(elbowRest,shoulderRest)));
    joints[hand]=add(joints[fore],point(rotate(foreAngle),sub(handRest,elbowRest)));
    armMetrics[side]={method:'authored-fk-v5',upperAngle:fk.upper,foreAngle:fk.fore};
   }
   if(c.screenPoints?.[side]){
    const authored=c.screenPoints[side];joints[fore]=add(shoulder,authored.elbow.map(v=>v*unit));joints[hand]=add(shoulder,authored.wrist.map(v=>v*unit));
    armMetrics[side]={method:'authored-projected-jab-v5'};
   }
   const forearmReferenceRotation=(angle(sub(joints[hand],joints[fore]))-angle(sub(handRest,elbowRest)))*DEG;
   // V6 authored targets blend from the existing approved pose. Width stays
   // unchanged; only the projected limb length changes with the viewing angle.
   if(c.screenTargets?.[side]){
    const authored=c.screenTargets[side],mix=clamp(authored.mix??1,0,1);
    let desiredElbow=authored.elbow?add(shoulder,authored.elbow.map(v=>v*unit)):null,desiredWrist=authored.wrist?add(shoulder,authored.wrist.map(v=>v*unit)):null;
    if(!authored.elbow&&authored.wrist){
     const pole=physicalView==='east'?1:(side==='R'?1:-1)*frontSign;
     const solved=armIK(shoulder,desiredWrist,l1,l2,pole);desiredElbow=solved.elbow;desiredWrist=solved.wrist;
    }
    if(desiredElbow&&desiredWrist){
     const upperVector=blendVector(sub(joints[fore],shoulder),sub(desiredElbow,shoulder),mix),foreVector=blendVector(sub(joints[hand],joints[fore]),sub(desiredWrist,desiredElbow),mix);
     joints[fore]=add(shoulder,upperVector);joints[hand]=add(joints[fore],foreVector);
    }
    armMetrics[side]={...armMetrics[side],method:'authored-projected-target-v6',mix};
   }
   for(const [name,next] of [[upper,fore],[fore,hand]]){
    const result=segment(p(name),p(next),joints[name],joints[next]);transforms[name]=result.matrix;boneScales[name]=result.scale;rotations[name]=result.angle;projectedEnds[name]=joints[next].slice();
   }
   let handAngle=c.handAngles[side];
   const weaponHand=options.weapon?.hands?.[side],absoluteAim=c.weaponAim?.[side];
   if(Number.isFinite(absoluteAim)&&Number.isFinite(weaponHand?.restAimAngle)&&!c.independentWeaponAim?.[side])handAngle=absoluteAim-weaponHand.restAimAngle;
   // An anatomical arm solve alone does not author a new palm orientation.
   // Keep the approved orb/relic guard on gait and neutral/hurt endpoints;
   // only an explicitly authored hand gesture replaces that calibration.
   if(options.weapon?.gripMode==='palm'&&side==='R'&&!c.v7HandAuthored?.[side])handAngle=physicalView==='east'?-82:physicalView==='north'?-75:75;
   if(c.handFollowsForearm?.[side]){
    const mix=c.handFollowsForearm[side]===true?1:clamp(c.handFollowsForearm[side],0,1);
    const baseAim=c.handBaseAim?.[side],baseAngle=Number.isFinite(baseAim)&&Number.isFinite(weaponHand?.restAimAngle)?baseAim-weaponHand.restAimAngle:(handAngle??0);
    let foreAngle=rotations[fore];while(foreAngle-forearmReferenceRotation>180)foreAngle-=360;while(foreAngle-forearmReferenceRotation< -180)foreAngle+=360;
    handAngle=baseAngle+(foreAngle-baseAngle)*mix;
   }
   if(handAngle==null)handAngle=['gauntlet','mechanical_fist','arm_cannon'].includes(options.weapon?.family)?rotations[fore]:clamp(rotations[fore]*.65,-48,48);
   transforms[hand]=rigid(handRest,joints[hand],handAngle);boneScales[hand]=1;rotations[hand]=handAngle;
   const armWorld=[lateral+yawWorld[0]+(u[0]+v[0])*.5,yawWorld[1]+(u[1]+v[1])*.5,(u[2]+v[2]-restU[2]-restV[2])*.5];
   depths[upper]=depths[fore]=depths[hand]=projection.depth(armWorld);
  }
  // A support grip is an authored point on the weapon. It is transformed by
  // the main hand, then the left wrist is solved after subtracting its palm
  // offset. Both fingers and weapon therefore meet at the same world point.
  const main=options.weapon?.hands?.R,support=main?.supportOffset;
  if(options.weapon?.gripMode==='palm'&&main){
   const anchor=add(p('handR'),main.offset),worldPalm=point(transforms.handR,anchor),weaponAngle=(c.weaponAim?.R??-90)-(main.restAimAngle??-90);
   weaponTransforms.R=rigid(anchor,worldPalm,weaponAngle);
  }
  for(const side of ['R','L']){
   const hand=options.weapon?.hands?.[side];if(!hand)continue;
   const anchor=add(p('hand'+side),hand.offset),worldPalm=point(transforms['hand'+side],anchor);
   if(c.independentWeaponAim?.[side]&&Number.isFinite(c.weaponAim?.[side])){
    weaponTransforms[side]=rigid(anchor,worldPalm,c.weaponAim[side]-(hand.restAimAngle??0));
   }
   const ratio=c.weaponForeshortening?.[side];
   const projectedAim=Number.isFinite(c.weaponAim?.[side])?c.weaponAim[side]:(hand.restAimAngle??0)+rotations['hand'+side];
   if(Number.isFinite(ratio)&&ratio!==1&&Number.isFinite(projectedAim)){
    const a=projectedAim*RAD,x=Math.cos(a),y=Math.sin(a),r=clamp(ratio,.60,1);
    const projection=[1+(r-1)*x*x,(r-1)*x*y,(r-1)*x*y,1+(r-1)*y*y,0,0];
    const atPalm=mul(translate(...worldPalm),mul(projection,translate(-worldPalm[0],-worldPalm[1])));
    weaponTransforms[side]=mul(atPalm,weaponTransforms[side]||transforms['hand'+side]);
   }
  }
  const supportMix=options.weapon?.gripMode==='two_handed'&&(!c.screenArms||c.supportEnabled===true)?clamp(1-(c.load||0)*1.5,0,1):0;
  let supportMetric=null;
  if(support&&supportMix>0&&skeleton.upperArmL){
   const sourcePalm=options.weapon?.hands?.L?.offset||(physicalView==='north'?[-8.36,31.16]:physicalView==='east'?[5.32,28.12]:[-3.8,30.4]);
   // The support hand wraps the stock / haft with its palm pointing toward the
   // dominant hand; its roll tracks the same weapon, with a natural 20° offset.
   const handAngle=c.fixedFirearmGuard?rotations.handR+(physicalView==='east'?-70:physicalView==='north'?-90:90):rotations.handR+(physicalView==='north'?-18:18),r=rotate(handAngle*RAD),palmOffset=point(r,sourcePalm);
   const mainOffset=point(rotate(rotations.handR*RAD),support),gripDelta=sub(mainOffset,palmOffset);
   const r1=length(sub(p('forearmR'),p('upperArmR'))),r2=length(sub(p('handR'),p('forearmR'))),l1=length(sub(p('forearmL'),p('upperArmL'))),l2=length(sub(p('handL'),p('forearmL')));
   const originalMain=joints.handR.slice(),adjusted=originalMain.slice(),centres=[joints.upperArmR,sub(joints.upperArmL,gripDelta)],radii=[(r1+r2)*.93,(l1+l2)*.93];
   // Position the whole weapon within the intersection of both arms' reach.
   // Merely clamping the supporting wrist would leave its fingers floating.
   for(let i=0;i<8;i++)for(let side=0;side<2;side++){const delta=sub(adjusted,centres[side]),d=length(delta),limit=radii[side];if(d>limit){adjusted[0]=centres[side][0]+delta[0]*limit/d;adjusted[1]=centres[side][1]+delta[1]*limit/d;}}
   const mainTarget=[originalMain[0]+(adjusted[0]-originalMain[0])*supportMix,originalMain[1]+(adjusted[1]-originalMain[1])*supportMix],rightPole=physicalView==='north'?-1:1;
   let rightSolved=armIK(joints.upperArmR,mainTarget,r1,r2,rightPole);
   if(c.fixedFirearmGuard&&physicalView!=='east'){if(c.v7ArmAnatomy)rightSolved=armIK(joints.upperArmR,mainTarget,r1,r2,physicalView==='north'?1:-1);else{const alternate=armIK(joints.upperArmR,mainTarget,r1,r2,-rightPole);if(alternate.elbow[1]>rightSolved.elbow[1])rightSolved=alternate;}}
   joints.forearmR=rightSolved.elbow;joints.handR=rightSolved.wrist;armMetrics.R=rightSolved;
   for(const [name,next]of [['upperArmR','forearmR'],['forearmR','handR']]){const result=segment(p(name),p(next),joints[name],joints[next]);transforms[name]=result.matrix;boneScales[name]=result.scale;rotations[name]=result.angle;projectedEnds[name]=joints[next].slice();}
   transforms.handR=rigid(p('handR'),joints.handR,rotations.handR);
   const targetPalm=point(transforms.handR,add(p('handR'),support));
   const desired=sub(targetPalm,palmOffset),old=joints.handL,target=[old[0]+(desired[0]-old[0])*supportMix,old[1]+(desired[1]-old[1])*supportMix];
   const sh=joints.upperArmL,pole=physicalView==='east'?1:(physicalView==='north'?1:-1);
   let solved=armIK(sh,target,l1,l2,pole);
   if(c.fixedFirearmGuard){if(c.v7ArmAnatomy)solved=armIK(sh,target,l1,l2,physicalView==='north'?1:physicalView==='east'?1:-1);else{const alternate=armIK(sh,target,l1,l2,-pole);if(alternate.elbow[1]>solved.elbow[1])solved=alternate;}}
   if(c.fixedFirearmGuard&&physicalView!=='east'){const legacyElbow=add(sh,[(physicalView==='north'?-1:1)*unit*.035,unit*.27]),weight=c.v7ArmAnatomy?clamp(c.v7ArmWeight||0,0,1):0;solved={...solved,elbow:legacyElbow.map((v,i)=>v+(solved.elbow[i]-v)*weight),method:weight?'v7-continuous-support-elbow':'rib-height-support-v5'};}
   joints.forearmL=solved.elbow;joints.handL=solved.wrist;armMetrics.L=solved;
   for(const [name,next]of [['upperArmL','forearmL'],['forearmL','handL']]){const result=segment(p(name),p(next),joints[name],joints[next]);transforms[name]=result.matrix;boneScales[name]=result.scale;rotations[name]=result.angle;projectedEnds[name]=joints[next].slice();}
   rotations.handL=rotations.handL+(handAngle-rotations.handL)*supportMix;transforms.handL=rigid(p('handL'),joints.handL,rotations.handL);
   const actualPalm=point(transforms.handL,add(p('handL'),sourcePalm));supportMetric={target:targetPalm,actual:actualPalm,error:length(sub(actualPalm,targetPalm)),mix:supportMix,reachable:solved.reachRatio<=1};
  }
  for(const [name,parent,secondary] of [['hairBack','head',c.secondary.hair],['hairFront','head',0],['coatTailR','pelvis',c.secondary.coatR],['coatTailL','pelvis',c.secondary.coatL]]){
   if(!skeleton[name]||!skeleton[parent])continue;
   const anchor=point(transforms[parent],p(name));joints[name]=anchor;transforms[name]=rigid(p(name),anchor,(rotations[parent]||0)+(secondary||0));boneScales[name]=1;rotations[name]=(rotations[parent]||0)+(secondary||0);depths[name]=depths[parent];
  }
  const neutralValues=[...Object.values(c.root),...Object.values(c.body),...Object.values(c.secondary),...Object.values(c.arms).flatMap(Object.values),...Object.values(c.legs).flatMap(l=>[l.forward,l.lift,l.lateral,l.pitch]),...Object.values(c.handAngles).map(a=>a==null?0:a%360)];
  if(!c.screenArms&&!c.screenPoints&&neutralValues.every(v=>Math.abs(v||0)<1e-10)){
   // Exact identity, including 0/360-degree return poses: no resampling drift is
   // introduced when the user compares the approved source with the rest pose.
   if(!c.handTargetMode&&!Number.isFinite(options.weapon?.hands?.R?.restAimAngle))for(const name of allNames){transforms[name]=I.slice();joints[name]=p(name).slice();boneScales[name]=1;rotations[name]=0;}
   for(const [a,b]of [['upperArmR','forearmR'],['forearmR','handR'],['upperArmL','forearmL'],['forearmL','handL'],['thighR','shinR'],['shinR','footR'],['thighL','shinL'],['shinL','footL']])if(skeleton[b])projectedEnds[a]=p(b).slice();
  }
  // Source-pixel overlap discs are carried by these rigid joint frames. They
  // seal the sleeve/trouser seam without painting new skin or changing art.
  for(const side of ['R','L'])for(const [bridge,joint,a,b]of [['shoulderBridge','upperArm','chest','upperArm'],['elbowBridge','forearm','upperArm','forearm'],['wristBridge','hand','forearm','hand'],['kneeBridge','shin','thigh','shin']]){
   const name=bridge+side,jointName=joint+side;if(!skeleton[jointName])continue;
   const parentRotation=rotations[a==='chest'?'chest':a+side]||0;
   let delta=(rotations[b+side]-parentRotation)%360;if(delta>180)delta-=360;if(delta< -180)delta+=360;
   let rot=c.v6JointContinuity&&bridge!=='kneeBridge'?parentRotation:parentRotation+delta*.5;if(c.v7ArmWeight>0&&bridge!=='kneeBridge')rot+=(parentRotation+delta*.45-rot)*c.v7ArmWeight;joints[name]=joints[jointName].slice();transforms[name]=rigid(p(jointName),joints[jointName],rot);rotations[name]=rot;boneScales[name]=1;depths[name]=depths[jointName];
  }
  const feet={};for(const side of ['R','L']){const d=sub(joints['foot'+side]||[0,0],p('foot'+side));feet[side]={x:d[0],y:d[1],angle:rotations['foot'+side]||0};}
  return{...motion,sourceView:physicalView,mirrored:view==='west',transforms,weaponTransforms,joints,depths,boneScales,projectedEnds,rotations,feet,root:{x:rootDelta[0],y:rootDelta[1]},legMetrics,armMetrics,supportMetric,projection:{elevationDegrees:projection.elevation*DEG,unit,coordinateSystem:'lateral / forward / up'}};
 }
 const api={pose,legKnee,armIK,makeProjection,segment,rigid,matrices:{multiply:mul,point,translate,rotate}};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 root.KaizokuProjectedPose=api;
})(typeof globalThis!=='undefined'?globalThis:this);
