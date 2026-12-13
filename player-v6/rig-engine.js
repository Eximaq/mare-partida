/* V3 approved-source compositor. Sagittal 3D motion projected into source bindpoints. */
(function(root){
 'use strict';
 const Base=typeof module!=='undefined'&&module.exports?require('./compositor.js'):root.KaizokuCompositor;
 const Motion=typeof module!=='undefined'&&module.exports?require('./timelines.js'):root.KaizokuTimelines;
 const ProjectedPose=typeof module!=='undefined'&&module.exports?require('./pose-v3.js'):root.KaizokuProjectedPose;
 const WeaponEffects=typeof module!=='undefined'&&module.exports?require('./weapon-effects-v6.js'):root.KaizokuWeaponEffectsV6;
 const RAD=Math.PI/180,DEG=180/Math.PI,NONE=new Set(['none','', 'null','undefined']);
 const clone=v=>JSON.parse(JSON.stringify(v));
 const I=[1,0,0,1,0,0];
 const mul=(a,b)=>[a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];
 const translate=(x,y)=>[1,0,0,1,x,y];
 const rotate=r=>[Math.cos(r),Math.sin(r),-Math.sin(r),Math.cos(r),0,0];
 const point=(m,p)=>[m[0]*p[0]+m[2]*p[1]+m[4],m[1]*p[0]+m[3]*p[1]+m[5]];
 const inverse=m=>{const d=m[0]*m[3]-m[1]*m[2];return[m[3]/d,-m[1]/d,-m[2]/d,m[0]/d,(m[2]*m[5]-m[3]*m[4])/d,(m[1]*m[4]-m[0]*m[5])/d];};
 const rotationOf=m=>Math.atan2(m[1],m[0]);
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const wrap=a=>{while(a>Math.PI)a-=2*Math.PI;while(a< -Math.PI)a+=2*Math.PI;return a;};
 const parents={pelvis:null,torso:'pelvis',chest:'torso',head:'chest',upperArmR:'chest',forearmR:'upperArmR',handR:'forearmR',upperArmL:'chest',forearmL:'upperArmL',handL:'forearmL',thighR:'pelvis',shinR:'thighR',footR:'shinR',thighL:'pelvis',shinL:'thighL',footL:'shinL',hairBack:'head',hairFront:'head',coatTailR:'pelvis',coatTailL:'pelvis'};
 const defaultPoints={
  south:{pelvis:[288,432],torso:[288,425],chest:[288,284],head:[288,240],upperArmR:[211,284],forearmR:[189,363],handR:[181,442],upperArmL:[365,284],forearmL:[387,363],handL:[395,442],thighR:[254,442],shinR:[246,564],footR:[235,688],thighL:[322,442],shinL:[330,564],footL:[341,688]},
  east:{pelvis:[288,432],torso:[288,425],chest:[285,284],head:[301,240],upperArmR:[306,290],forearmR:[321,367],handR:[337,442],upperArmL:[272,284],forearmL:[285,361],handL:[298,435],thighR:[300,442],shinR:[299,564],footR:[303,688],thighL:[277,442],shinL:[275,564],footL:[277,685]}
 };
 defaultPoints.north=Object.fromEntries(Object.entries(defaultPoints.south).map(([k,v])=>[k,[576-v[0],v[1]]]));
 function skeletonFrom(manifest,view){
  const supplied=manifest.rig?.skeletons?.[view]||manifest.skeletons?.[view];
  const table=supplied?.bones||supplied||defaultPoints[view]||defaultPoints.south;
  const bones={};
  for(const [name,value]of Object.entries(table)){
   if(name==='groundY'||name==='notes')continue;
   const p=Array.isArray(value)?value:value.position||value.rest||[value.x,value.y];
   if(!Array.isArray(p)||p.length<2||!p.every(Number.isFinite))continue;
   bones[name]={name,parent:Array.isArray(value)?parents[name]??null:value.parent??parents[name]??null,position:p.slice(0,2),bend:Array.isArray(value)?null:value.bend};
  }
  for(const [name,parent]of [['hairBack','head'],['hairFront','head'],['coatTailR','pelvis'],['coatTailL','pelvis']])if(!bones[name]&&bones[parent])bones[name]={name,parent,position:bones[parent].position.slice()};
  return bones;
 }
 class KaizokuRigCompositor extends Base{
  constructor(manifest,options={}){
   super(manifest,options);
   this.bindFrame={width:this.width,height:this.height};
   this.frameOrigin=[160,64];this.width+=this.frameOrigin[0]*2;this.height+=this.frameOrigin[1]*2;
   this.partCache=new Map();this.partCachePixels=0;this.partCachePixelLimit=options.partCachePixelLimit??options.cachePixelLimit??16*1024*1024;
   this.rigSkeletons={south:skeletonFrom(manifest,'south'),east:skeletonFrom(manifest,'east'),north:skeletonFrom(manifest,'north')};
   this.motionManifest=manifest.rig?.skeletons?manifest:{...manifest,rig:{...manifest.rig,skeletons:Object.fromEntries(Object.entries(this.rigSkeletons).map(([view,bones])=>[view,{bones}]))}};
  }
  getFrameAnchor(name='ground'){const p=this.manifest.anchors?.[name]||[this.bindFrame.width/2,this.manifest.rig?.skeletons?.south?.groundY||858];return[p[0]+this.frameOrigin[0],p[1]+this.frameOrigin[1]];}
  normalizeState(state={}){const s=super.normalizeState(state);s.action=Motion.resolve(s.action);s.classId=Motion.classes?.[state.classId]?state.classId:'sword';return s;}
  _motionContext(state={}){const slot=this.slotMap.get('weapon'),weapon=slot?this.optionFor(slot,state).option:null;return Motion.context({classId:state.classId,weaponFamily:weapon?.weaponFamily,gripMode:weapon?.gripMode,carryAimByView:weapon?.carryAimByView,fireAimByView:weapon?.fireAimByView,carryAimByHand:weapon?.carryAimByHand,fireAimByHand:weapon?.fireAimByHand,supportHandPolicy:weapon?.supportHandPolicy,anatomyRevision:state.anatomyRevision,rigManifest:this.motionManifest,weaponGeometry:this._weaponGeometry(state,state.view==='west'?'east':(state.view||'south'))});}
  getActions(state={}){return Motion.actionsForClass(this._motionContext(this.normalizeState(state))).map(clone);}
  getActionMeta(id,state={}){const a=Motion.meta(id,this._motionContext(this.normalizeState(state)));return a?clone(a):null;}
  getDirections(){return ['south','east','north','west'];}
  optionFor(slot,state){
   const selected=super.optionFor(slot,state);if(!selected.option)return selected;
   const original=selected.option,view=state.view==='west'?'east':state.view;
   if(!original.directions&&!original.views)return selected;
   const directions=original.directions||original.views,entry=directions[view];
   if(!entry)return{...selected,option:{...original,_missingDirection:view}};
   if(entry.hidden===true)return{...selected,option:null,empty:true};
   const action=Motion.resolve(state.action);
   const override=entry.actions?.[action]||original.actions?.[action]||{};
   return{...selected,option:{...original,...entry,...override,_sourceView:view,_coverageViews:Object.keys(directions).filter(v=>!directions[v]?.hidden),_rigged:true}};
  }
  clipFor(option,state){
   if(!option||option._missingDirection||!Motion.meta(state.action))return null;
   const view=state.view==='west'?'east':state.view;
   if(option._rigged||option.bone||option.layers?.some(x=>x.bone))return{frames:[option],loop:false,static:true};
   if(view!==(option.view||this.defaultView))return null;
   return{frames:[option],loop:false,static:true};
  }
  coverageFor(option){
   if(!option||option._missingDirection)return[];
   const views=option._coverageViews||Object.keys(option.directions||option.views||{});
   if(!views.length)views.push(option.view||this.defaultView);
   if(views.includes('east')&&!views.includes('west'))views.push('west');
   return views.flatMap(view=>Motion.actions.map(a=>({view,action:a.id,frames:a.frameCount,method:'projected-sagittal-rig'})));
  }
  hiddenSlots(state,onlySlots){
   // A tiara is an overlay; generic v1 hideHair flags must not win over its policy.
   const hidden=new Set();
   if(state.hideHeadgear||state.hideHelmet)hidden.add('head');
   if(state.view==='north')hidden.add('face');
   for(const slot of this.slots){
    if(hidden.has(slot.id)||(onlySlots&&!onlySlots.has(slot.id)))continue;
    const {option}=this.optionFor(slot,state);if(!option)continue;
    for(const id of option.hides||[])hidden.add(id);
    if(slot.id==='head'){
     const policy=option.hairPolicy;
     if(policy==='all'||(!policy&&option.hideHair))hidden.add('hair');
    }else if(option.hideHair)hidden.add('hair');
   }
   return hidden;
  }
  _time(state){const a=Motion.meta(state.action,this._motionContext(state));if(!a)return 0;if(Number.isFinite(Number(state.timeMs)))return Math.max(0,Number(state.timeMs));return Math.max(0,Number(state.frame)||0)*a.durationMs/a.frameCount;}
  _motion(state,view){
   const to=Motion.sample(state.action,this._time(state),view,this._motionContext(state)),transition=state.transition;
   if(!transition?.from||!Motion.meta(transition.from.action))return to;
   const duration=Math.max(1,Number(transition.durationMs)||140),elapsed=Math.max(0,Number(transition.elapsedMs)||0);
   if(elapsed>=duration)return to;
   const fromState=this.normalizeState({...state,...transition.from,transition:null});
   const from=Motion.sample(fromState.action,Math.max(0,Number(fromState.timeMs)||0)+elapsed,view,this._motionContext(fromState));
   return Motion.blend(from,to,elapsed/duration);
  }
  _weaponGeometry(state,view){
   const slot=this.slotMap.get('weapon'),option=slot?this.optionFor(slot,state).option:null;if(!option)return null;
   const result={family:option.weaponFamily,gripMode:option.gripMode,hands:{}};
   for(const d of option.layers||[option]){
    const bone=d.mountBone||d.bone||option.mountBone||'handR';if(!/^hand[RL]$/.test(bone)||!d.rect)continue;
    const side=bone.slice(-1),wrist=this.rigSkeletons[view][bone]?.position;if(!wrist)continue;
    const sourceAnchor=d.sourceAnchor||[0,0],anchor=d.anchor||wrist,scale=d.scale??1,angle=(d.restRotation??option.restRotation??0)*RAD;
    const axis=d.aimAxis||option.aimAxis;
    const restAimAngle=d.restAimAngle??(axis?Math.atan2(axis[1],d.flipX?-axis[0]:axis[0])*DEG+angle*DEG:null);
    const offset=[anchor[0]-wrist[0],anchor[1]-wrist[1]],support=d.supportGrip||option.supportGrip;
    let supportOffset=null;
    if(support){const dx=(support[0]-sourceAnchor[0])*scale*(d.flipX?-1:1),dy=(support[1]-sourceAnchor[1])*scale;supportOffset=[offset[0]+dx*Math.cos(angle)-dy*Math.sin(angle),offset[1]+dx*Math.sin(angle)+dy*Math.cos(angle)];}
    result.hands[side]={restAimAngle,offset,supportOffset,restRotation:angle*DEG,occludesHand:(option.occludesHand||d.occludesHand||[]).includes?.(bone)||false};
   }
   return result;
  }
  _applyDaggerGrip(pose,state,geometry,skeleton){
   if(state.anatomyRevision!=='v7'||state.view!=='south'||geometry?.family!=='dagger')return pose;
   const weaponTransforms={...pose.weaponTransforms},weaponGripRotation={};
   for(const [side,g]of Object.entries(geometry.hands||{})){
    const bone='hand'+side,hand=pose.transforms[bone],rest=skeleton[bone]?.position;
    if(!hand||!rest)continue;
    const anchor=[rest[0]+g.offset[0],rest[1]+g.offset[1]],palm=point(hand,anchor);
    // Only the requested south view needs the reverse grip. Other directions
    // retain their approved orientation, including west's mirrored east art.
    // Reverse the blade around the existing palm socket, not around the wrist
    // or artwork centre. The hand and its animation remain exactly unchanged.
    // A fixed half-turn also preserves the corrected short dagger trajectories.
    const halfTurn=[-1,0,0,-1,2*palm[0],2*palm[1]];
    weaponTransforms[side]=mul(halfTurn,weaponTransforms[side]||hand);
    weaponGripRotation[side]=180;
   }
   return {...pose,weaponTransforms,weaponGripRotation};
  }
  _pose(state){
   const view=state.view==='west'?'east':state.view,skeleton=this.rigSkeletons[view]||this.rigSkeletons.south;
   const geometry=this._weaponGeometry(state,view),options={allSkeletons:this.rigSkeletons,weapon:geometry,elevationDegrees:this.manifest.rig?.projection?.elevationDegrees??20},transition=state.transition;
   const motion=Motion.sample(state.action,this._time(state),view,this._motionContext(state)),to=ProjectedPose.pose(skeleton,motion,state.view,options);
   if(!transition?.from)return this._applyDaggerGrip(to,state,geometry,skeleton);
   const duration=Math.max(1,Number(transition.durationMs)||160),elapsed=Math.max(0,Number(transition.elapsedMs)||0);if(elapsed>=duration)return this._applyDaggerGrip(to,state,geometry,skeleton);
   const prior=this.normalizeState({...state,...transition.from,transition:null}),fromMotion=Motion.sample(prior.action,this._time(prior)+elapsed,view,this._motionContext(prior));
   const from=ProjectedPose.pose(skeleton,fromMotion,state.view,{...options,weapon:this._weaponGeometry(prior,view)}),u=clamp(elapsed/duration,0,1),t=u*u*(3-2*u),mix=(x,y)=>x+(y-x)*t;
   // Blend complete solved poses, not discrete IK mode strings. Switching from
   // sword to rifle therefore cannot jump when the blend passes its midpoint.
   const result={...to,transitionWeight:t,transforms:{},joints:{},rotations:{},depths:{},boneScales:{...to.boneScales},projectedEnds:{},weaponTransforms:{},contact:t===1&&to.contact};
   for(const name of Object.keys(to.joints)){const a=from.joints[name]||to.joints[name],b=to.joints[name];result.joints[name]=a.map((v,i)=>mix(v,b[i]));const x=from.rotations[name]||0,y=to.rotations[name]||0;let d=(y-x)%360;if(d>180)d-=360;if(d< -180)d+=360;result.rotations[name]=x+d*t;result.depths[name]=mix(from.depths[name]||0,to.depths[name]||0);}
   for(const side of ['R','L']){
    const sh='upperArm'+side,el='forearm'+side,wr='hand'+side,l1=Math.hypot(skeleton[el].position[0]-skeleton[sh].position[0],skeleton[el].position[1]-skeleton[sh].position[1]),l2=Math.hypot(skeleton[wr].position[0]-skeleton[el].position[0],skeleton[wr].position[1]-skeleton[el].position[1]),pole=view==='east'?1:(side==='R'?1:-1)*(view==='north'?-1:1);
    const a=ProjectedPose.armIK(from.joints[sh],from.joints[wr],l1,l2,pole),b=ProjectedPose.armIK(to.joints[sh],to.joints[wr],l1,l2,pole),solved=ProjectedPose.armIK(result.joints[sh],result.joints[wr],l1,l2,pole);
    // Keep the elbow on its natural arc while the wrist changes mode. Linear
    // elbow interpolation could collapse a forearm through its own wrist.
    result.joints[el]=solved.elbow.map((v,i)=>v+mix(from.joints[el][i]-a.elbow[i],to.joints[el][i]-b.elbow[i]));
    result.joints['elbowBridge'+side]=result.joints[el].slice();
   }
   for(const name of Object.keys(to.transforms)){const a=from.transforms[name]||to.transforms[name],b=to.transforms[name];result.transforms[name]=a.map((v,i)=>mix(v,b[i]));const jointName=name.replace(/^shoulderBridge/,'upperArm').replace(/^elbowBridge/,'forearm').replace(/^wristBridge/,'hand').replace(/^kneeBridge/,'shin');if(/^(hand|foot|head|hair|coatTail|shoulderBridge|elbowBridge|wristBridge|kneeBridge)/.test(name)&&skeleton[jointName])result.transforms[name]=ProjectedPose.rigid(skeleton[jointName].position,result.joints[name],result.rotations[name]);}
   for(const side of ['R','L'])for(const [bone,next]of [['upperArm','forearm'],['forearm','hand'],['thigh','shin'],['shin','foot']]){const name=bone+side,end=next+side;if(!skeleton[name]||!skeleton[end])continue;const segment=ProjectedPose.segment(skeleton[name].position,skeleton[end].position,result.joints[name],result.joints[end]);result.transforms[name]=segment.matrix;result.boneScales[name]=segment.scale;result.projectedEnds[name]=result.joints[end].slice();}
   if(geometry?.gripMode==='palm'&&geometry.hands.R){const g=geometry.hands.R,rest=skeleton.handR.position,anchor=[rest[0]+g.offset[0],rest[1]+g.offset[1]],palm=point(result.transforms.handR,anchor);result.weaponTransforms.R=ProjectedPose.rigid(anchor,palm,(motion.controls.weaponAim?.R??-90)-(g.restAimAngle??-90));}
   // V6 independent weapon aim must survive action transitions. Interpolate its
   // direction and longitudinal projection, then rebuild at the blended palm.
   // Interpolating affine coefficients directly would pinch a rotating blade.
   if(geometry?.gripMode!=='palm')for(const side of ['R','L']){
    const g=geometry?.hands?.[side],bone='hand'+side;
    if(!g||(!from.weaponTransforms?.[side]&&!to.weaponTransforms?.[side]))continue;
    const rest=skeleton[bone].position,anchor=[rest[0]+g.offset[0],rest[1]+g.offset[1]],palm=point(result.transforms[bone],anchor),base=(g.restAimAngle??0)*RAD;
    const axis=m=>[m[0]*Math.cos(base)+m[2]*Math.sin(base),m[1]*Math.cos(base)+m[3]*Math.sin(base)];
    const av=axis(from.weaponTransforms?.[side]||from.transforms[bone]),bv=axis(to.weaponTransforms?.[side]||to.transforms[bone]);
    const aa=Math.atan2(av[1],av[0]),ba=Math.atan2(bv[1],bv[0]),angle=aa+wrap(ba-aa)*t,ratio=mix(Math.hypot(...av),Math.hypot(...bv));
    const x=Math.cos(angle),y=Math.sin(angle),projection=[1+(ratio-1)*x*x,(ratio-1)*x*y,(ratio-1)*x*y,1+(ratio-1)*y*y,0,0];
    const atPalm=mul(translate(...palm),mul(projection,translate(-palm[0],-palm[1])));
    result.weaponTransforms[side]=mul(atPalm,ProjectedPose.rigid(anchor,palm,(angle-base)*DEG));
   }
   result.root={x:mix(from.root.x,to.root.x),y:mix(from.root.y,to.root.y)};
   if(to.supportMetric&&geometry?.hands.R?.supportOffset){const rest=skeleton.handR.position,g=geometry.hands.R,lp=geometry.hands.L?.offset||(view==='north'?[-8.36,31.16]:view==='east'?[5.32,28.12]:[-3.8,30.4]),target=point(result.transforms.handR,[rest[0]+g.supportOffset[0],rest[1]+g.supportOffset[1]]),leftRest=skeleton.handL.position,actual=point(result.transforms.handL,[leftRest[0]+lp[0],leftRest[1]+lp[1]]);result.supportMetric={...to.supportMetric,target,actual,error:Math.hypot(actual[0]-target[0],actual[1]-target[1]),mix:to.supportMetric.mix*t};}
   return this._applyDaggerGrip(result,state,geometry,skeleton);
  }
  _sortFitLayers(plan){
   const pose=plan.pose;if(!pose)return plan;
   const roles={'rear-rim':0,'skin-continuity':1,'trouser-thigh':2,'trouser-shin':3,'front-rim':4,'foot-skin':5,'foot':6};
   const nearLeg=pose.sourceView==='north'?'L':'R';
   // A firearm carried in front is occluded by the back in the north view.
   // Keep the lateral sleeves visible; draw the forearms, grips and receiver
   // before the actual equipped torso, including when that torso is bare skin.
   const northFirearm=pose.sourceView==='north'&&pose.controls.fixedFirearmGuard;
   const northForearmOcclusion=pose.sourceView==='north'&&(northFirearm||pose.controls.northForearmOcclusion===true);
   const torsoOrders=plan.layers.filter(l=>['body','coat'].includes(l.slot)&&['torso','chest'].includes(l.descriptor.bone)).map(l=>l.descriptor.zByAction?.[plan.state.action]??l.descriptor.zByView?.north??l._v3BaseOrder??l.order);
   const torsoOrder=torsoOrders.length?Math.min(...torsoOrders):42;
   for(const layer of plan.layers){
    const d=layer.descriptor,bone=d.sortBone||d.bone||'';
    if(layer._v3BaseOrder==null)layer._v3BaseOrder=layer.order;
    layer.order=layer._v3BaseOrder;
    if(d.zByView?.[pose.sourceView]!=null)layer.order=d.zByView[pose.sourceView];
    if(d.zByAction?.[plan.state.action]!=null)layer.order=d.zByAction[plan.state.action];
    const legMatch=/^(thigh|shin|foot)([RL])$/.exec(bone);
    if(legMatch||d.fitSide||layer.fitSide){
     const side=d.fitSide||layer.fitSide||legMatch[2];
     let role=d.fitOrderRole||layer.fitOrderRole;
     if(!role){
      if(layer.slot==='boots')role=legMatch?.[1]==='foot'?'foot':'front-rim';
      else if(layer.slot==='legs')role=legMatch?.[1]==='thigh'?'trouser-thigh':'trouser-shin';
      else role=legMatch?.[1]==='foot'?'foot-skin':'skin-continuity';
     }
     layer.order=(side===nearLeg?26:20)+(roles[role]??3)*.13;
     layer.depthGroup='leg-'+side;layer.fitSide=side;layer.fitOrderRole=role;
    }else if(/^(upperArm|forearm|hand)[RL]$/.test(bone)){
     const side=bone.slice(-1),behind=pose.sourceView==='east'&&side==='L';
     const rank=bone.startsWith('upperArm')?0:bone.startsWith('forearm')?1:3;
     if(behind)layer.order=35+rank*.3+(layer.slot==='gloves'?.15:layer.slot==='weapon'?-.1:0);
     else layer.order=(rank===3?74:46+rank)+(layer.slot==='gloves'?.2:layer.slot==='weapon'?-1:0);
     if(behind&&side==='L'&&pose.supportMetric&&pose.controls.fixedFirearmGuard){if(rank===3)layer.order=74.4+(layer.slot==='gloves'?.1:0);else if(rank===1)layer.order=47.15;}
     if(northForearmOcclusion&&rank>0)layer.order=torsoOrder-(layer.slot==='weapon'?1.4:rank===3?1.1:1.8)+(layer.slot==='gloves'?.1:0);
     if(d.jointBridge)layer.order-=.25;
     layer.depthGroup='arm-'+side;
    }
   }
   plan.layers.sort((a,b)=>a.order-b.order||a.insertion-b.insertion);
   return plan;
  }
  _trimPolygon(layer){
   const d=layer.descriptor,poly=d.clipPolygon;
   if(!Array.isArray(poly)||poly.length<3)return layer;
   const xs=poly.map(p=>p[0]),ys=poly.map(p=>p[1]);
   const x=clamp(Math.floor(Math.min(...xs)),0,layer.rect[2]),y=clamp(Math.floor(Math.min(...ys)),0,layer.rect[3]);
   const right=clamp(Math.ceil(Math.max(...xs)),0,layer.rect[2]),bottom=clamp(Math.ceil(Math.max(...ys)),0,layer.rect[3]);
   if(right<=x||bottom<=y)return layer;
   const descriptor={...d,rect:[layer.rect[0]+x,layer.rect[1]+y,right-x,bottom-y],clipPolygon:poly.map(p=>[p[0]-x,p[1]-y])};
   if(d.sourceAnchor)descriptor.sourceAnchor=[d.sourceAnchor[0]-x,d.sourceAnchor[1]-y];
   if(d.tint||d.tints){
    const tints=clone(d.tints||(d.tint?[d.tint]:[]));
    for(const tint of tints)for(const key of ['includeRects','excludeRects'])if(tint[key])tint[key]=tint[key].map(r=>[r[0]-x,r[1]-y,r[2],r[3]]);
    descriptor.tints=tints;delete descriptor.tint;
   }
   return{...layer,descriptor,rect:descriptor.rect};
  }
  _clipBodyAtJoint(layer,view,jointName,overlap=3){
   const d=layer.descriptor,skeleton=this.rigSkeletons[view],start=skeleton[d.bone]?.position,end=skeleton[jointName]?.position;
   if(!start||!end)return layer;
   const length=Math.hypot(end[0]-start[0],end[1]-start[1]);if(length<.001)return layer;
   const normal=[(end[0]-start[0])/length,(end[1]-start[1])/length],dest=this._destination(d,layer.rect),anchor=d.anchor||start,angle=(d.restRotation||0)*RAD;
   const localToWorld=p=>{
    const x=dest[0]+dest[2]*(d.flipX?1-p[0]/layer.rect[2]:p[0]/layer.rect[2]),y=dest[1]+dest[3]*p[1]/layer.rect[3];
    const dx=x-anchor[0],dy=y-anchor[1];return[anchor[0]+dx*Math.cos(angle)-dy*Math.sin(angle),anchor[1]+dx*Math.sin(angle)+dy*Math.cos(angle)];
   };
   const distance=p=>{const q=localToWorld(p);return(q[0]-end[0])*normal[0]+(q[1]-end[1])*normal[1]-overlap;};
   const poly=d.clipPolygon||[[0,0],[layer.rect[2],0],[layer.rect[2],layer.rect[3]],[0,layer.rect[3]]],clipped=[];
   for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length],da=distance(a),db=distance(b),insideA=da<=0,insideB=db<=0;
    if(insideA)clipped.push(a.slice());
    if(insideA!==insideB){const t=da/(da-db);clipped.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);}
   }
   return clipped.length>=3?{...layer,descriptor:{...d,clipPolygon:clipped}}:layer;
  }
  _applyReferenceHead(plan,options={}){
   if(options.onlySlots!=null)return plan;
   const s=plan.state,selection=s.selection||{};
   if(String(selection.body)!=='male'||String(selection.face)!=='original'||String(selection.hair)!=='original'||String(selection.head)!=='18'||s.hideHeadgear||s.hideHelmet||plan.hidden.includes('head'))return plan;
   const view=s.view==='west'?'east':s.view,d=this.manifest.referenceHeadGroups?.[view];
   if(!d||!this.images.has(d.source))return plan;
   plan.layers=plan.layers.filter(l=>!['face','hair','head'].includes(l.slot)&&!(l.slot==='body'&&l.descriptor.bone==='head'));
   const insertion=plan.layers.reduce((max,l)=>Math.max(max,l.insertion||0),0)+1;
   plan.layers.push(this._trimPolygon({descriptor:d,rect:d.rect.slice(),image:this.images.get(d.source),slot:'head',item:'18',order:d.z??72,insertion}));
   plan.referenceHead=true;plan.hairClips=[];plan.hairOcclusions=[];
   return plan;
  }
  _synthesizeProfileLimbs(plan,pose){
   if(pose.sourceView!=='east')return plan;
   const ease=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
   let amount;
   if(pose.classId!=='sword'||['two_handed','dual','forearm','palm'].includes(pose.gripMode))amount=1;
   else if(pose.id==='idle_sword_sabre')amount=plan.state.transition?.from?.action&&plan.state.transition.from.action!=='idle_sword_sabre'?1-(pose.transitionWeight??1):0;
   else if(plan.state.transition?.from?.action==='idle_sword_sabre')amount=pose.transitionWeight??1;
   else amount=pose.isGait?1:ease(pose.phase/.10)*(1-ease((pose.phase-.85)/.15));
   if(amount<=.000001)return plan;
   const isAuxiliary=l=>String(l.descriptor.part||'').startsWith('hidden-fabric')||l.descriptor.requiresSlot==='_fit-input';
   const skeleton=this.rigSkeletons.east,existing=new Set(plan.layers.filter(l=>!isAuxiliary(l)).map(l=>[l.slot,l.descriptor.bone,l.descriptor.handPose||''].join('|'))),extra=[];
   for(const layer of plan.layers){
    const d=layer.descriptor,bone=d.bone||'';
    if(layer.slot==='weapon'||! /^(upperArm|forearm|hand|thigh|shin|foot)R$/.test(bone))continue;
    if(isAuxiliary(layer)&&plan.layers.some(l=>l.slot===layer.slot&&l.descriptor.bone===bone&&!isAuxiliary(l)))continue;
    const other=bone.slice(0,-1)+'L',key=[layer.slot,other,d.handPose||''].join('|');
    if(existing.has(key)||!skeleton[other]||!skeleton[bone])continue;
    const from=skeleton[bone].position,to=skeleton[other].position,delta=[to[0]-from[0],to[1]-from[1]];
    const part=String(d.part||bone).replace(/R(?=$|[-_])/g,'L');
    const descriptor={...d,bone:other,part,anchor:d.anchor?[d.anchor[0]+delta[0],d.anchor[1]+delta[1]]:to.slice(),opacity:(d.opacity??1)*amount,synthesizedFarLimb:true};
    if(d.dest)descriptor.dest=[d.dest[0]+delta[0],d.dest[1]+delta[1],d.dest[2],d.dest[3]];
    if(/^(thigh|shin|foot)/.test(other)){descriptor.fitSide='L';if(layer.slot==='legs'&&other==='shinL')descriptor.fitPart='full-shin';}
    extra.push({...layer,descriptor,rect:layer.rect.slice(),insertion:plan.layers.length+extra.length,synthesizedFarLimb:true});
   }
   plan.layers.push(...extra);plan.synthesizedProfileLayers=extra.length;
   return plan;
  }
  _jointBridges(plan,pose){
   const dynamic=pose.kind!=='idle'||pose.phase>0||pose.classId!=='sword';if(!dynamic||pose.kind==='hurt')return;
   const extra=[],skeleton=this.rigSkeletons[pose.sourceView];
   for(const side of ['R','L'])for(const [prefix,joint,bone,slot,radius]of [['shoulderBridge','upperArm','upperArm','coat',17],['elbowBridge','forearm','forearm','coat',17],['wristBridge','hand','forearm','coat',10],['kneeBridge','shin','shin','legs',19]]){
    const boneName=bone+side,jointName=joint+side,source=plan.layers.filter(l=>l.descriptor.bone===boneName&&(l.slot===slot||l.slot==='body')&&!l.descriptor.handPose&&!l.descriptor.part?.startsWith('hidden-fabric')).sort((a,b)=>(b.slot===slot)-(a.slot===slot))[0];
    if(!source)continue;
    const d=source.descriptor,rest=skeleton[jointName]?.position;if(!rest)continue;
    const dest=this._destination(d,source.rect),anchor=d.anchor||rest,angle=(d.restRotation||0)*RAD;
    const local=point(inverse(mul(translate(...anchor),mul(rotate(angle),translate(-anchor[0],-anchor[1])))),rest);
    const sx=dest[2]/source.rect[2],sy=dest[3]/source.rect[3],cx=d.flipX?source.rect[2]-(local[0]-dest[0])/sx:(local[0]-dest[0])/sx,cy=(local[1]-dest[1])/sy;
    const rr=radius/Math.min(sx,sy),x=Math.floor(source.rect[0]+cx-rr),y=Math.floor(source.rect[1]+cy-rr),size=Math.ceil(rr*2),ax=source.rect[0]+cx-x,ay=source.rect[1]+cy-y;
    const poly=Array.from({length:24},(_,i)=>[ax+rr*Math.cos(i*Math.PI/12),ay+rr*Math.sin(i*Math.PI/12)]);
    const descriptor={...d,rect:[x,y,size,size],sourceAnchor:[ax,ay],anchor:rest.slice(),scale:sx,bone:prefix+side,sortBone:boneName,part:'source-pixel-'+prefix+'-'+side,jointBridge:true,clipPolygon:poly};
    delete descriptor.dest;delete descriptor.fitPart;delete descriptor.requiresSlot;delete descriptor.requiresEmptySlot;
    if(d.tint||d.tints){const tints=clone(d.tints||(d.tint?[d.tint]:[]));for(const tint of tints)for(const key of ['includeRects','excludeRects'])if(tint[key])tint[key]=tint[key].map(r=>[r[0]+source.rect[0]-x,r[1]+source.rect[1]-y,r[2],r[3]]);descriptor.tints=tints;delete descriptor.tint;}
    if(prefix==='kneeBridge'){descriptor.fitSide=side;descriptor.fitOrderRole='skin-continuity';}
    extra.push({...source,descriptor,rect:descriptor.rect,insertion:plan.layers.length+extra.length,order:source.order-.25});
   }
   plan.layers.push(...extra);plan.jointBridges=extra.length;
  }
  buildPlan(input,options={}){
   const plan=super.buildPlan(input,options),pose=this._pose(plan.state),only=options.onlySlots?new Set(options.onlySlots):null;
   const hiddenBody=new Set(),activeSlots=new Set();
   for(const slot of this.slots){
    if(plan.hidden.includes(slot.id)||(only&&!only.has(slot.id)))continue;
    const selected=this.optionFor(slot,plan.state);if(!selected.option||selected.option._missingDirection)continue;
    activeSlots.add(slot.id);
    const explicit=selected.option.hideBodyBones||selected.option.hidesBodyBones;
    if(explicit){explicit.forEach(x=>hiddenBody.add(x));continue;}
    if(slot.id==='coat')['torso','chest','upperArmR','forearmR','upperArmL','forearmL'].forEach(x=>hiddenBody.add(x));
    if(slot.id==='legs')['pelvis','thighR','shinR','thighL','shinL'].forEach(x=>hiddenBody.add(x));
    if(slot.id==='gloves')['handR','handL'].forEach(x=>hiddenBody.add(x));
    if(slot.id==='boots'&&!selected.option.openToes&&!['141','169'].includes(String(selected.id)))['footR','footL'].forEach(x=>hiddenBody.add(x));
   }
   const headSlot=this.slotMap.get('head'),head=activeSlots.has('head')&&!plan.hidden.includes('head')&&headSlot?this.optionFor(headSlot,plan.state).option:null;
   const hairPolicy=head?.hairPolicy,weaponSlot=this.slotMap.get('weapon'),weapon=activeSlots.has('weapon')&&weaponSlot?this.optionFor(weaponSlot,plan.state).option:null;
   const coveredHands=new Set(weapon?.occludesHand||[]),replaceGlove=new Set(weapon?.replaceGlove||[]);
   plan.warnings=[];
   this._synthesizeProfileLimbs(plan,pose);
   const openHands=new Set(plan.layers.filter(l=>l.descriptor.handPose==='open').map(l=>l.slot+'/'+l.descriptor.bone));
   const handChoice=layer=>{
    const d=layer.descriptor,side=/[RL]$/.test(d.bone||'')?d.bone.slice(-1):'L';
    const wanted=pose.handPoses?.[side]||pose.handPose;
    if(wanted==='open'&&!openHands.has(layer.slot+'/'+d.bone)){
     if(d.handPose==='grip')plan.warnings.push({code:'missing-open-hand',slot:layer.slot,item:layer.item,bone:d.bone,message:'Palma aberta ausente; a empunhadura foi preservada.'});
     return'grip';
    }
    return wanted;
   };
   plan.layers=plan.layers.filter(layer=>{
    const d=layer.descriptor;
    if(layer.slot==='body'&&coveredHands.has(d.bone))return false;
    if(layer.slot==='gloves'&&replaceGlove.has(d.bone))return false;
    if(layer.slot==='body'&&hiddenBody.has(d.bone))return false;
    if(d.requiresSlot&&!(Array.isArray(d.requiresSlot)?d.requiresSlot:[d.requiresSlot]).every(id=>activeSlots.has(id)))return false;
    if(d.requiresEmptySlot&&(Array.isArray(d.requiresEmptySlot)?d.requiresEmptySlot:[d.requiresEmptySlot]).some(id=>activeSlots.has(id)))return false;
    if(d.visibleActions&&!d.visibleActions.includes(plan.state.action))return false;
    if(d.hiddenActions?.includes(plan.state.action))return false;
    if(d.handPose&&d.handPose!==handChoice(layer))return false;
    if(layer.slot==='hair'&&hairPolicy==='crown'&&['crown','front-crown'].includes(d.part))return false;
    return true;
   });
   this._jointBridges(plan,pose);
   plan.layers=plan.layers.map(layer=>{
    if(layer.slot==='body'){
     if(activeSlots.has('gloves')&&/^forearm[RL]$/.test(layer.descriptor.bone||''))layer=this._clipBodyAtJoint(layer,pose.sourceView,'hand'+layer.descriptor.bone.slice(-1));
     if(activeSlots.has('boots')&&/^shin[RL]$/.test(layer.descriptor.bone||''))layer=this._clipBodyAtJoint(layer,pose.sourceView,'foot'+layer.descriptor.bone.slice(-1));
    }
    return this._trimPolygon(layer);
   });
   // Tight cap regions are head-local and follow the head, unlike an axis-aligned screen mask.
   plan.hairClips=hairPolicy==='overlay'||(only&&!only.has('head'))?[]:plan.hairClips;
   plan.hairOcclusions=hairPolicy==='overlay'||(only&&!only.has('head'))?[]:plan.hairOcclusions;
   plan.pose=pose;plan.hiddenBodyBones=[...hiddenBody];
   this._applyReferenceHead(plan,options);
   this._sortFitLayers(plan);
   return plan;
  }
  _preparedLayer(layer,state){
   const poly=layer.descriptor.clipPolygon;if(!poly?.length)return super._preparedLayer(layer,state);
   const d=layer.descriptor,tints=d.tints||(d.tint?[d.tint]:[]),colors={};for(const tint of tints)colors[tint.group]=state.palettes[tint.group]||state.colors[tint.group];
   const key=JSON.stringify([d.source,layer.rect,poly,tints,colors]);
   if(this.partCache.has(key)){const item=this.partCache.get(key);this.partCache.delete(key);this.partCache.set(key,item);return{image:item.canvas,rect:[0,0,item.canvas.width,item.canvas.height]};}
   const source=super._preparedLayer(layer,state),w=Math.ceil(layer.rect[2]),h=Math.ceil(layer.rect[3]),canvas=this.createCanvas(w,h),ctx=canvas.getContext('2d');
   ctx.imageSmoothingEnabled=false;ctx.beginPath();poly.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.closePath();ctx.clip();ctx.drawImage(source.image,...source.rect,0,0,w,h);
   const pixels=w*h;if(pixels<=this.partCachePixelLimit){this.partCache.set(key,{canvas,pixels});this.partCachePixels+=pixels;while(this.partCachePixels>this.partCachePixelLimit||this.partCache.size>192){const oldest=this.partCache.keys().next().value;this.partCachePixels-=this.partCache.get(oldest).pixels;this.partCache.delete(oldest);}}
   return{image:canvas,rect:[0,0,w,h]};
  }
  _destination(descriptor,rect){
   // A reflected part retains its authored pivot, rather than reflecting around its box centre.
   if(descriptor.flipX&&descriptor.sourceAnchor)return super._destination({...descriptor,sourceAnchor:[rect[2]-descriptor.sourceAnchor[0],descriptor.sourceAnchor[1]]},rect);
   return super._destination(descriptor,rect);
  }
  render(canvas,input={},options={}){
   if(!canvas?.getContext)throw new TypeError('Canvas de destino inválido.');
   let plan;try{plan=this.buildPlan(input,options);}catch(error){return{ok:false,drawn:[],diagnostics:[{code:'invalid-rig-state',message:error.message}],hidden:[],coverage:[],state:this.normalizeState(input)};}
   if(canvas.width!==this.width)canvas.width=this.width;if(canvas.height!==this.height)canvas.height=this.height;
   const ctx=canvas.getContext('2d');ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,this.width,this.height);ctx.imageSmoothingEnabled=options.pixelArt!==true;ctx.imageSmoothingQuality=options.smoothingQuality||'medium';
   if(options.background){ctx.fillStyle=options.background;ctx.fillRect(0,0,this.width,this.height);}
   const viewMirror=plan.pose.mirrored?[-1,0,0,1,this.bindFrame.width,0]:I,mirror=mul(translate(...this.frameOrigin),viewMirror),drawn=[],weaponEffects=[];
   for(const layer of plan.layers){
    try{
     const d=layer.descriptor,prepared=this._preparedLayer(layer,plan.state),dest=this._destination(d,prepared.rect);
     const pivot=d.anchor||[dest[0]+dest[2]/2,dest[1]+dest[3]/2];
     const rest=d.restRotation?mul(translate(...pivot),mul(rotate(d.restRotation*RAD),translate(-pivot[0],-pivot[1]))):I;
     const side=/^hand[RL]$/.test(d.bone||'')?d.bone.slice(-1):null;
     const boneTransform=layer.slot==='weapon'&&side?plan.pose.weaponTransforms?.[side]||plan.pose.transforms[d.bone]||I:plan.pose.transforms[d.bone]||I;
     const transform=mul(mirror,mul(boneTransform,rest));
     ctx.save();
     try{
      ctx.setTransform(...transform);
      if(layer.slot==='hair'){
       for(const clip of plan.hairClips){ctx.beginPath();ctx.rect(...clip);ctx.clip();}
       for(const clip of plan.hairOcclusions){ctx.beginPath();ctx.rect(0,0,this.width,this.height);ctx.rect(...clip);ctx.clip('evenodd');}
      }
      if(d.opacity!=null)ctx.globalAlpha=clamp(d.opacity,0,1);
      if(d.flipX){ctx.translate(dest[0]+dest[2],dest[1]);ctx.scale(-1,1);ctx.drawImage(prepared.image,...prepared.rect,0,0,dest[2],dest[3]);}
      else ctx.drawImage(prepared.image,...prepared.rect,...dest);
     }finally{ctx.restore();}
     const corners=[[dest[0],dest[1]],[dest[0]+dest[2],dest[1]],[dest[0]+dest[2],dest[1]+dest[3]],[dest[0],dest[1]+dest[3]]].map(p=>point(transform,p));
     const gripSource=d.sourceAnchor,sourceGrip=layer.slot==='weapon'&&gripSource?point(transform,[dest[0]+dest[2]*(d.flipX?1-gripSource[0]/prepared.rect[2]:gripSource[0]/prepared.rect[2]),dest[1]+dest[3]*gripSource[1]/prepared.rect[3]]):null;
     drawn.push({slot:layer.slot,item:layer.item,bone:d.bone||null,part:d.part||null,source:d.source,rect:layer.rect,dest,transform,sourceGrip,bounds:[Math.min(...corners.map(p=>p[0])),Math.min(...corners.map(p=>p[1])),Math.max(...corners.map(p=>p[0])),Math.max(...corners.map(p=>p[1]))]});
     // Cosmetic, sampled from the same clock as the pose. Drawing here lets
     // later torso/head layers retain the approved north-view occlusion.
     if(!options.onlySlots&&WeaponEffects){const flash=WeaponEffects.sampleLayer({layer,pose:plan.pose,state:plan.state,transform,dest,options});if(flash){weaponEffects.push(flash);WeaponEffects.drawFlash(ctx,flash);}}
    }catch(error){plan.diagnostics.push({code:'render-error',slot:layer.slot,item:layer.item,message:error.message});}
   }
   if(options.showSkeleton){ctx.setTransform(...mirror);ctx.lineWidth=1;ctx.strokeStyle='#6fffe2';ctx.fillStyle='#6fffe2';const skeleton=this.rigSkeletons[plan.pose.sourceView];for(const[name,bone]of Object.entries(skeleton)){const p=plan.pose.joints[name];if(bone.parent){const q=plan.pose.joints[bone.parent];ctx.beginPath();ctx.moveTo(...q);ctx.lineTo(...p);ctx.stroke();}ctx.beginPath();ctx.arc(...p,2,0,Math.PI*2);ctx.fill();}}
   ctx.restore();
   const a=Motion.meta(plan.state.action,this._motionContext(plan.state)),geometry=this._weaponGeometry(plan.state,plan.pose.sourceView),weaponGrips={};
   for(const [side,g]of Object.entries(geometry?.hands||{})){const bone='hand'+side,rest=this.rigSkeletons[plan.pose.sourceView][bone].position,palm=point(mirror,point(plan.pose.transforms[bone],[rest[0]+g.offset[0],rest[1]+g.offset[1]])),grip=drawn.find(l=>l.slot==='weapon'&&l.bone===bone)?.sourceGrip;weaponGrips[side]={wrist:point(mirror,plan.pose.joints[bone]),palm,grip:grip||null,error:grip?Math.hypot(grip[0]-palm[0],grip[1]-palm[1]):null,method:'rendered-sourceAnchor versus posed-hand-palm'};}
   const supportGrip=plan.pose.supportMetric?{...plan.pose.supportMetric,target:point(mirror,plan.pose.supportMetric.target),actual:point(mirror,plan.pose.supportMetric.actual)}:null;
   return{ok:!plan.diagnostics.length,diagnostics:plan.diagnostics,warnings:plan.warnings,hidden:plan.hidden,hiddenBodyBones:plan.hiddenBodyBones,drawn,coverage:plan.coverage,state:plan.state,frameOrigin:this.frameOrigin.slice(),frameAnchor:this.getFrameAnchor(),bindFrame:{...this.bindFrame},animation:{id:a.id,kind:a.kind,classId:a.classId,weaponFamily:a.weaponFamily,durationMs:a.durationMs,timeMs:plan.pose.timeMs,phase:plan.pose.phase,phaseLabel:plan.pose.phaseLabel,frame:Math.min(a.frameCount-1,Math.floor(plan.pose.phase*a.frameCount)),method:plan.pose.method,contact:plan.pose.contact,effect:weaponEffects.some(e=>e.active)?'muzzle-flash':plan.pose.effect,muzzleFlashes:weaponEffects,handPose:plan.pose.handPose,handPoses:plan.pose.handPoses,transitionWeight:plan.pose.transitionWeight??1},joints:plan.pose.joints,boneRotations:{...plan.pose.rotations},frameJoints:Object.fromEntries(Object.entries(plan.pose.joints).map(([k,v])=>[k,point(mirror,v)])),depths:plan.pose.depths,boneScales:plan.pose.boneScales,legMetrics:plan.pose.legMetrics,armMetrics:plan.pose.armMetrics,weaponGrips,supportGrip,jointBridges:plan.jointBridges||0};
  }
  exportConfiguration(input={}){const config=super.exportConfiguration(input);config.animationMethod='directional-refinement-v6';config.cosmeticEffects={muzzleFlash:input.showMuzzleFlash!==false,projectileSpawned:false};config.classId=this.normalizeState(input).classId;config.actions=this.getActions(input);config.bindFrame={...this.bindFrame};config.frameOrigin=this.frameOrigin.slice();config.frameAnchor=this.getFrameAnchor();return config;}
  clearCache(){super.clearCache();if(this.partCache)this.partCache.clear();this.partCachePixels=0;}
  dispose(){this.clearCache();super.dispose();}
 }
 KaizokuRigCompositor.skeletonFrom=skeletonFrom;
 KaizokuRigCompositor.matrices={multiply:mul,inverse,point};
 KaizokuRigCompositor.ProjectedPose=ProjectedPose;
 if(typeof module!=='undefined'&&module.exports)module.exports=KaizokuRigCompositor;
 root.KaizokuRigCompositor=KaizokuRigCompositor;
})(typeof globalThis!=='undefined'?globalThis:this);
