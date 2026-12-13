/* V7 — articulated arm choreography over the approved V6 artwork.
 * All keys describe shoulder/elbow/wrist motion, never replacement pixels.
 * Bone lengths are bounded in source space; perspective can shorten a limb.
 * The approved V6 is retained verbatim for side-by-side inspection.
 */
(function(root){
  'use strict';
  const node=typeof module!=='undefined'&&module.exports;
  const T=node?require('./timelines.js'):root.KaizokuTimelines,P=node?require('./pose-v3.js'):root.KaizokuProjectedPose;
  if(node)require('./motion-expansion.js');
  if(!T||!P)throw Error('V7 requires the approved V6 timelines and articulated renderer.');
  if(T.__v7Arms){if(node)module.exports=root.KaizokuV7Arms;return;}
  const V6={sample:T.sample,meta:T.meta,resolve:T.resolve,actionsForClass:T.actionsForClass,actions:T.actions.slice()};
  const RAD=Math.PI/180,DEG=180/Math.PI;
  const clone=v=>JSON.parse(JSON.stringify(v));
  const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
  const mix=(a,b,t)=>a+(b-a)*t;
  const ease=t=>{t=clamp(t);return t*t*t*(t*(t*6-15)+10);};
  const near=(a,b)=>{let d=(b-a)%360;if(d>180)d-=360;if(d< -180)d+=360;return a+d;};
  const delta=(a,b)=>near(a,b)-a;
  const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]];
  const add=(a,b)=>[a[0]+b[0],a[1]+b[1]];
  const len=v=>Math.hypot(...v),angle=v=>Math.atan2(v[1],v[0])*DEG;
  const polar=(a,l)=>[Math.cos(a*RAD)*l,Math.sin(a*RAD)*l];
  const envelope=p=>ease(p/.14)*(1-ease((p-.84)/.16));
  const pulse=(p,a,b,c,d)=>ease((p-a)/(b-a))*(1-ease((p-c)/(d-c)));
  const restCache=new WeakMap();
  const fallbackCache=new Map();
  const isV7=co=>co?.anatomyRevision==='v7';
  function rest(co,view){
    const m=co.rigManifest||root.WORKBENCH_DATA?.manifest;
    let cache=fallbackCache;
    if(m){if(!restCache.has(m))restCache.set(m,new Map());cache=restCache.get(m);}
    const key=JSON.stringify([co.classId,co.weaponFamily,co.gripMode,view,co.weaponGeometry,co.carryAimByView,co.carryAimByHand]);
    if(cache.has(key))return cache.get(key);
    const skeleton=m.rig.skeletons[view].bones,all=Object.fromEntries(Object.entries(m.rig.skeletons).map(([v,s])=>[v,s.bones]));
    const idle=V6.sample('idle',0,view,{...co,anatomyRevision:'v6'});
    const pose=P.pose(skeleton,idle,view,{allSkeletons:all,weapon:co.weaponGeometry||{family:co.weaponFamily,gripMode:co.gripMode,hands:{}},elevationDegrees:m.rig.projection?.elevationDegrees??20});
    const unit=pose.projection.unit,result={idle,pose,unit};
    for(const side of ['R','L']){
      const [sh,el,wr]=['upperArm','forearm','hand'].map(n=>pose.joints[n+side]);
      const ru=sub(skeleton['forearm'+side].position,skeleton['upperArm'+side].position),rf=sub(skeleton['hand'+side].position,skeleton['forearm'+side].position);
      const u=sub(el,sh),f=sub(wr,el),g=co.weaponGeometry?.hands?.[side];
      result[side]={upper:angle(u),fore:angle(f),upperLength:len(u)/unit,foreLength:len(f)/unit,
        bindUpper:len(ru)/unit,bindFore:len(rf)/unit,restForeAngle:angle(rf),hand:pose.rotations['hand'+side]||0,
        aim:Number.isFinite(idle.controls.weaponAim?.[side])?idle.controls.weaponAim[side]:(Number.isFinite(g?.restAimAngle)?g.restAimAngle+(pose.rotations['hand'+side]||0):null),
        weaponRestAim:g?.restAimAngle};
    }
    cache.set(key,result);return result;
  }
  // A row is [phase, upper angle, forearm angle, upper length ratio, forearm length ratio].
  // Angles interpolate on the shortest continuous arc with C2 endpoints.
  function sampleKeys(base,rows,p){
    const origin=[0,base.upper,base.fore,base.upperLength/base.bindUpper,base.foreLength/base.bindFore];
    const keys=[origin,...rows,[1,base.upper,base.fore,origin[3],origin[4]]];
    let i=1;while(i<keys.length-1&&p>keys[i][0])i++;
    const a=keys[i-1],b=keys[i],t=ease((p-a[0])/Math.max(.00001,b[0]-a[0]));
    return {upper:mix(a[1],near(a[1],b[1]),t),fore:mix(a[2],near(a[2],b[2]),t),
      upperLength:base.bindUpper*mix(a[3]??.98,b[3]??.98,t),foreLength:base.bindFore*mix(a[4]??.96,b[4]??.96,t)};
  }
  function arm(c,bases,side,rows,p){
    const b=bases[side],sample=sampleKeys(b,rows,p);
    const elbow=polar(sample.upper,sample.upperLength),wrist=add(elbow,polar(sample.fore,sample.foreLength));
    (c.screenTargets||(c.screenTargets={}))[side]={elbow,wrist,mix:1};
    return sample;
  }
  function mirroredRows(rows,view,side='R'){
    // South R lies on screen-left. North and L use the matching handedness.
    const mirror=(view==='north')!==(side==='L');
    return rows.map(r=>mirror?[r[0],180-r[1],180-r[2],r[3],r[4]]:r.slice());
  }
  function selected(front,east,view,side='R',north){
    if(view==='east')return east.map(r=>r.slice());
    if(view==='north'&&north)return mirroredRows(north,view,side);
    return mirroredRows(front,view,side);
  }
  function scalar(rows,p,initial){
    const keys=[[0,initial],...rows,[1,initial]];let i=1;while(i<keys.length-1&&p>keys[i][0])i++;
    const a=keys[i-1],b=keys[i],t=ease((p-a[0])/Math.max(.0001,b[0]-a[0]));
    return mix(a[1],near(a[1],b[1]),t);
  }
  function heldHand(c,bases,side,limb,p,desiredAim){
    const b=bases[side],w=envelope(p),mounted=['gauntlet','mechanical_fist','arm_cannon'].includes(c.v7WeaponFamily);
    (c.v7HandAuthored||(c.v7HandAuthored={}))[side]=true;
    const natural=b.hand+delta(b.fore,limb.fore);
    if(c.v7WeaponFamily==='dagger'){
      // The dagger and fist are one calibrated grip. Sword aim keys previously
      // traced -151 -> -128 -> 32 -> 48 -> -151 in the south view: each local
      // shortest arc was valid, but the whole action made a full 360° turn.
      // Follow the forearm instead, with only a small authored wrist flick.
      const wrist=clamp(c.v7DaggerWrist?.[side]||0,-8,8),hand=natural+wrist;
      c.handAngles[side]=hand;
      (c.handFollowsForearm||(c.handFollowsForearm={}))[side]=0;
      const calibrated=Number.isFinite(b.aim);
      (c.independentWeaponAim||(c.independentWeaponAim={}))[side]=calibrated;
      (c.weaponAim||(c.weaponAim={}))[side]=calibrated?b.aim+(hand-b.hand):null;
      return;
    }
    let hand=natural;
    if(Number.isFinite(desiredAim)&&Number.isFinite(b.aim)&&!mounted){
      // Weapon atlases have different authored axes. Keep their optical grip
      // offset: the palm and handle share one point, while the wrist follows
      // the forearm and contributes a bounded turn to the blade's trajectory.
      const desired=near(natural,b.hand+delta(b.aim,desiredAim));
      hand=mix(natural,clamp(desired,natural-50,natural+50),w*.55);
    }
    c.handAngles[side]=hand;
    (c.handFollowsForearm||(c.handFollowsForearm={}))[side]=0;
    const aimed=Number.isFinite(desiredAim)&&!mounted;
    (c.independentWeaponAim||(c.independentWeaponAim={}))[side]=aimed;
    (c.weaponAim||(c.weaponAim={}))[side]=aimed?desiredAim:null;
  }
  function guardKeys(view,side,raised=false){
    const front=raised?[[.24,125,-30,.98,.9],[.70,120,-22,.98,.9]]:[[.24,112,78,.98,.96],[.70,108,82,.98,.96]];
    const east=raised?[[.24,88,-48,.98,.94],[.70,84,-40,.98,.94]]:[[.24,119,82,.98,.96],[.70,116,79,.98,.96]];
    return selected(front,east,view,side);
  }
  function writeArms(out,co,view,p,meta){
    const c=out.controls,b=rest(co,view),classId=co.classId;
    const skill=/^skill_/.test(meta.id),index=skill?Number(meta.id.slice(-1)):0,kind=meta.kind;
    const family=!co.weaponGeometry&&!skill&&kind==='attack'?'gauntlet':co.weaponFamily;
    const active=envelope(p),two=co.gripMode==='two_handed';
    c.v7ArmAnatomy=true;c.v7ArmWeight=active;c.v7WeaponFamily=family;
    // Rifles keep the authored stock and supporting socket. Their solve now
    // uses actual upper/forearm lengths instead of a hard-coded elbow pixel.
    if(two&&classId==='gunner'){
      c.supportEnabled=true;c.fixedFirearmGuard=true;
      c.v7ArmWeight=active;
      if(kind==='attack'||skill){
        const contacts=meta.contactPhases?.length?meta.contactPhases:[.34];
        const recoil=contacts.reduce((v,q)=>v+pulse(p,q-.025,q+.018,q+.035,q+.13),0);
        c.kick=c.kickL=recoil*1.15;
        c.body.lean+=-1.8*recoil;
      }
      return out;
    }
    delete c.screenArms;delete c.screenPoints;c.screenTargets={};
    const results={},aims={};
    const basicScale=skill?1:.80;
    const q=meta.contactPhases?.[0]??((meta.contactFrame??20)/(meta.frameCount??60));
    const contact=clamp(q,.25,.60),ready=Math.max(.10,contact-.24),hold=contact-.12;
    const keys=(front,east,side='R',north)=>selected(front,east,view,side,north);
    const set=(side,rows)=>results[side]=arm(c,b,side,rows,p);
    if(kind==='dodge'){
      for(const side of ['R','L']){
        const fist=['brawler','cyborg'].includes(classId);
        set(side,guardKeys(view,side,fist));
      }
    }else if((family==='sword'||family==='dagger')&&(kind==='attack'||kind==='special'||kind==='special2')){
      const dagger=family==='dagger',wide=skill&&index===1;
      const contacts=wide&&dagger?[.28,.44,.60]:[contact];
      const sides=co.gripMode==='dual'?['R','L']:['R'];
      for(const side of sides){
        const offset=side==='L'?.075:0;
        let front=[],east=[],north=[];
        if(wide&&dagger){
          const phases=[.16,.28,.36,.44,.52,.60,.73,.85].map(v=>Math.min(.94,v+offset));
          const posesF=[[124,24],[69,9],[118,13],[77,36],[122,27],[72,6],[88,48],[102,72]];
          const posesE=[[108,-14],[28,3],[96,-12],[34,24],[103,-8],[20,1],[54,39],[78,63]];
          // Viewed from behind, use compact cuts on one side of the elbow.
          // Alternating 5°/220° made the forearm itself wind around a circle.
          const posesN=[[122,80],[145,135],[124,85],[140,124],[125,84],[148,138],[126,112],[112,104]];
          front=phases.map((t,i)=>[t,...posesF[i],.98,.94]);
          east=phases.map((t,i)=>[t,...posesE[i],.98,.96]);
          north=phases.map((t,i)=>[t,...posesN[i],.96,.88]);
        }else if(wide){
          front=[[ready,155,-48],[hold,150,-45],[contact,43,15,.98,.96],[contact+.12,54,40,.98,.96],[.79,96,62]];
          east=[[ready,124,-28],[hold,120,-26],[contact,10,43,.98,.96],[contact+.12,24,63,.98,.96],[.79,65,67]];
          north=[[ready,132,-30],[hold,132,-30],[contact,115,180,.96,.85],[contact+.12,118,205,.96,.9],[.79,102,115]];
        }else{
          front=[[ready,140,-65],[hold,140,-65],[contact,70,20,.98,.93],[contact+.11,64,45,.98,.95],[.78,99,56]];
          east=[[ready,100,-55],[hold,100,-55],[contact,12,48,.98,.97],[contact+.11,30,65,.98,.96],[.78,71,69]];
          north=[[ready,135,-65],[hold,135,-65],[contact,150,235,.96,.82],[contact+.11,140,210,.96,.9],[.78,115,112]];
        }
        // A dagger uses a compact low chamber and a short thrust, rather
        // than inheriting the overhead sword wind-up.
        if(dagger&&!wide){
          front=[[ready,124,66,.98,.94],[hold,124,62,.98,.94],[contact,83,8,.94,.79],[contact+.12,90,32,.96,.86],[.80,109,70,.98,.94]];
          east=[[ready,117,16,.98,.96],[hold,117,13,.98,.96],[contact,29,-8,.98,.98],[contact+.12,43,12,.98,.98],[.80,84,52,.98,.96]];
          north=[[ready,115,82,.98,.94],[hold,115,82,.98,.94],[contact,145,132,.94,.83],[contact+.12,136,121,.96,.87],[.80,112,106,.98,.94]];
        }
        set(side,keys(front,east,side,north));
        if(dagger){
          const hits=(wide?[.28,.44,.60]:[contact]).map(t=>t+(wide?offset:0));
          const flick=clamp(hits.reduce((v,t)=>v+pulse(p,t-.06,t,t+.025,t+.12),0));
          const sign=view!=='east'&&side==='L'?1:-1;
          (c.v7DaggerWrist||(c.v7DaggerWrist={}))[side]=sign*8*flick;
        }else{
          const baseAim=b[side].aim??-25;
          const target=view==='east'?(wide?8:34):view==='north'?-88:(wide?-3:32);
          aims[side]=scalar([[ready,view==='east'?-115:view==='north'?-105:-128],[hold,view==='east'?-115:view==='north'?-105:-128],[contact,target],[Math.min(.84,contact+.15),target+16]],p,baseAim);
        }
      }
      if(!results.L)set('L',keys([[.24,135,110,.98,.96],[.70,133,108,.98,.96]],[[.24,126,100,.98,.96],[.70,122,96,.98,.96]],'L'));
    }else if(family==='dagger'&&kind==='cast'){
      // A rogue keeps the dagger ready while concentrating. Reusing the mage
      // projection here sent the rear-view forearm through another full turn.
      const front=[[.22,120,60,.98,.94],[.46,102,35,.96,.88],[.70,104,42,.97,.9],[.86,112,67,.98,.94]];
      const east=[[.22,108,28,.98,.96],[.46,58,20,.98,.95],[.70,66,31,.98,.96],[.86,86,55,.98,.96]];
      const north=[[.22,115,82,.98,.94],[.46,138,128,.96,.84],[.70,132,119,.97,.88],[.86,115,105,.98,.94]];
      set('R',keys(front,east,'R',north));
      set('L',co.gripMode==='dual'?keys(front,east,'L',north):guardKeys(view,'L',false));
      c.handTargetMode=null;
      out.handPoses={R:'grip',L:co.gripMode==='dual'?'grip':'open'};out.handPose=out.handPoses.L;
    }else if((['gauntlet','mechanical_fist'].includes(family)||classId==='brawler'||classId==='cyborg')&&(kind==='attack'||skill)){
      if(skill&&((classId==='brawler'&&index===1)||classId==='cyborg')){
        const open=classId==='cyborg'&&index===0;
        for(const side of ['R','L']){
          const front=open?[[.26,125,-15,.98,.92],[.50,160,205,.98,.96],[.70,150,192,.98,.96]]:[[.28,120,-30,.98,.92],[.53,118,-22,.98,.92],[.75,122,-28,.98,.92]];
          const east=open?[[.26,100,-30,.98,.94],[.50,65,-10,.98,.96],[.70,70,-4,.98,.96]]:[[.28,83,-52,.98,.94],[.53,78,-44,.98,.94],[.75,84,-50,.98,.94]];
          set(side,keys(front,east,side));
        }
      }else{
        const bareRogue=classId==='rogue'&&!co.weaponGeometry;
        const punchNorth=bareRogue?[[ready,122,82,.98,.9],[hold,122,82,.98,.9],[contact,144,135,.91,.72],[contact+.10,140,128,.93,.8],[.76,120,104,.98,.9]]:[[ready,122,-22,.98,.9],[hold,122,-22,.98,.9],[contact,144,236,.91,.84],[contact+.10,140,227,.93,.86],[.76,120,-26,.98,.9]];
        set('R',keys([[ready,125,-28,.98,.88],[hold,125,-28,.98,.88],[contact,66,-18,.83,.72],[contact+.10,72,-10,.86,.76],[.76,115,-29,.98,.9]],[[ready,109,-42],[hold,109,-42],[contact,13,-6,.98,.99],[contact+.10,20,0,.98,.99],[.76,85,-37]],'R',punchNorth));
        set('L',guardKeys(view,'L',true));
        if(view==='south')c.weaponForeshortening={R:1-.24*pulse(p,hold,contact,contact+.10,.78)};
      }
    }else if(['musket','dual_pistol','arm_cannon'].includes(family)){
      const contacts=meta.contactPhases?.length?meta.contactPhases:[contact];
      const recoil=contacts.reduce((v,q)=>v+pulse(p,q-.025,q+.014,q+.03,q+.12),0);
      const sides=co.gripMode==='dual'?['R','L']:['R'];
      for(const side of sides){
        const front=[[.23,112,-24,.94,.83],[.35,100,-10,.94,.83],[.70,100,-10,.94,.83],[.83,110,-20,.96,.9]];
        const east=[[.23,40,-18,.98,.97],[.35,22,-5,.98,.98],[.70,22,-5,.98,.98],[.83,65,-18,.98,.96]];
        const north=[[.23,120,195,.94,.84],[.35,145,235,.94,.8],[.70,145,235,.94,.8],[.83,120,180,.94,.88]];
        const rows=keys(front,east,side,north).map(r=>[r[0],r[1]+(view==='east'?6:2)*recoil,r[2]-(view==='east'?3:1.5)*recoil,r[3],r[4]]);
        set(side,rows);
        const base=b[side].aim??(view==='east'?0:view==='north'?-90:90),target=view==='east'?-2:view==='north'?-90:side==='R'?72:108;
        aims[side]=scalar([[.24,target],[.73,target]],p,base);
      }
      if(!results.L)set('L',guardKeys(view,'L',false));
      c.fixedFirearmGuard=false;c.handTargetMode=null;c.kick=c.kickL=recoil;
      c.body.lean-=1.5*recoil;
    }else if(['orb','relic','staff'].includes(family)||kind==='cast'){
      const support=classId==='healer',raised=skill&&index===1;
      if(raised){
        set('R',keys([[.24,132,-35],[.48,158,-65,.98,.95],[.71,155,-61,.98,.95],[.86,120,12]],[[.24,95,-38],[.48,32,-66,.98,.96],[.71,35,-62,.98,.96],[.86,75,5]]));
        set('L',keys([[.23,115,15],[.54,148,-70,.98,.94],[.73,145,-65,.98,.94],[.88,111,32]],[[.23,87,15],[.54,18,-18,.98,.96],[.73,24,-16,.98,.96],[.88,77,32]],'L'));
      }else{
        // Project with separated palms: each front-view wrist stays on its
        // own side, while the profile presents one palm above the other.
        // Rear preparation approaches emission through the same angle sector,
        // instead of taking a second shortest arc all the way around the elbow.
        set('R',keys([[ready,132,35],[hold,132,35],[contact,140,50,.97,.89],[contact+.17,137,55,.97,.9],[.83,120,62]],[[ready,105,30],[hold,103,28],[contact,55,25,.98,.98],[contact+.17,59,31,.98,.98],[.83,82,46]],'R',[[ready,122,130],[hold,122,130],[contact,145,210,.96,.84],[contact+.17,140,200,.96,.9],[.83,112,110]]));
        set('L',keys([[.22,132,45],[contact,140,50,.94,.82],[.73,136,57,.95,.86],[.87,120,65]],[[.22,92,-5],[contact,45,-28,.98,.96],[.73,50,-22,.98,.96],[.87,78,25]],'L',[[.22,124,130],[contact,146,210,.94,.82],[.73,140,205,.94,.86],[.87,112,115]]));
      }
      if(support&&skill&&index===0){
        // The healer offers the free palm while the staff hand stays low;
        // the mage projects both hands, giving the classes distinct silhouettes.
        set('R',keys([[.25,119,56,.98,.96],[.51,115,48,.98,.94],[.76,117,53,.98,.96]],[[.25,82,34,.98,.96],[.51,73,28,.98,.96],[.76,78,32,.98,.96]]));
        set('L',keys([[.22,119,100,.98,.92],[.50,95,240,.90,.82],[.73,96,245,.92,.84],[.87,108,115,.98,.94]],[[.22,92,-16],[.50,32,-8,.98,.97],[.73,37,-2,.98,.96],[.87,76,34]],'L',[[.22,119,130],[.50,145,218,.94,.85],[.73,140,210,.94,.88],[.87,110,125]]));
      }else if(support&&skill&&index===1){
        set('R',keys([[.25,129,-24],[.51,132,-67,.98,.94],[.73,130,-60,.98,.94],[.87,116,16]],[[.25,88,-32],[.51,54,-63,.98,.96],[.73,56,-58,.98,.96],[.87,77,7]]));
        set('L',keys([[.25,118,15],[.54,151,-70,.98,.94],[.75,147,-66,.98,.94],[.89,110,39]],[[.25,85,-2],[.54,25,-25,.98,.96],[.75,29,-22,.98,.96],[.89,75,19]],'L'));
      }
      if(family==='staff')aims.R=scalar([[.27,view==='east'?-58:view==='north'?-87:-118],[raised?.53:contact,view==='east'?(raised?-88:-28):view==='north'?-90:(raised?-100:-116)],[.76,view==='east'?(raised?-84:-35):view==='north'?-90:-112]],p,b.R.aim??-90);
      out.handPoses={R:['orb','relic'].includes(family)?'open':'grip',L:active>.08?'open':'grip'};out.handPose=out.handPoses.L;
      c.handTargetMode=null;
    }else{
      for(const side of ['R','L'])set(side,guardKeys(view,side,false));
    }
    for(const side of ['R','L'])if(results[side])heldHand(c,b,side,results[side],p,aims[side]);
    if(view==='north'){
      // Forward-reaching hands belong in front of the torso when seen from
      // behind. The shoulder/sleeve remains visible at its own socket.
      c.northForearmOcclusion=kind==='attack'||kind==='cast'||skill;
    }
    return out;
  }
  function reload(id,time,view,co){
    const idle=clone(V6.sample('idle',0,view,co));
    const durationMs=1000,p=clamp(Number(time)||0,0,durationMs)/durationMs;
    const out={...idle,...reloadMeta,id,requestedId:id,timeMs:p*durationMs,phase:p,contact:false,visualOnly:true};
    if(!isV7(co)||p<=0||p>=1)return out;
    const c=out.controls,b=rest(co,view),active=envelope(p);
    c.v7ArmAnatomy=true;c.v7ArmWeight=active;c.v7WeaponFamily=co.weaponFamily;
    if(co.gripMode==='two_handed'){
      c.fixedFirearmGuard=true;c.supportEnabled=true;c.body.lean=-2.2*active;c.body.yaw=(view==='north'?-1:1)*2*active;c.load=0;
      c.root.up=-.025*active;return out;
    }
    delete c.screenPoints;delete c.screenArms;c.screenTargets={};
    for(const side of ['R','L']){
      const rows=side==='R'?selected([[.28,126,-5],[.72,124,5]],[[.28,106,-24],[.72,102,-16]],view,side):selected([[.28,120,3],[.48,132,-12],[.62,122,-3],[.75,114,15]],[[.28,83,-12],[.48,76,-29],[.62,81,-18],[.75,90,10]],view,side);
      const limb=arm(c,b,side,rows,p);heldHand(c,b,side,limb,p,null);
    }
    c.root.up=-.024*active;return out;
  }
  const reloadMeta={id:'reload',kind:'reload',label:'Recarga / recompor guarda',durationMs:1000,frameCount:60,loop:false,contactFrame:null,contactPhases:[],method:'v7-anatomical-choreography',visualOnly:true};
  function metadata(id,co){
    if(id==='reload')return {...reloadMeta,method:isV7(co)?reloadMeta.method:'v6-idle-reload',anatomyRevision:co?.anatomyRevision||'v6'};
    const m=V6.meta(id,co);if(!m||!isV7(co))return m;
    return {...m,frameCount:m.kind==='idle'?m.frameCount:Math.max(m.frameCount||0,m.kind==='walk'||m.kind==='run'?48:60),method:'v7-anatomical-choreography',anatomyRevision:'v7'};
  }
  function sample(id,time,view='south',value){
    const co=T.context(value),physical=view==='west'?'east':view;
    if(id==='reload')return reload(id,time,physical,co);
    const source=V6.sample(id,time,physical,co);
    if(!isV7(co))return source;
    const meta=metadata(id,co),p=source.phase;
    if(meta.kind==='idle'){
      return {...source,anatomyRevision:'v7'};
    }
    const out=clone(source);
    // The exact first and last neutral pose are shared with the approved art.
    if(!meta.loop&&(p<=0||p>=1)){const neutral=['hurt','cast'].includes(meta.kind)?clone(V6.sample('idle',0,physical,co)):out;if(meta.kind==='hurt'){neutral.controls.v7ArmAnatomy=true;neutral.controls.v7ArmWeight=0;}return {...neutral,...meta,phase:p,timeMs:source.timeMs,controls:neutral.controls};}
    if(['hurt','cast'].includes(meta.kind)){const idle=clone(V6.sample('idle',0,physical,co));out.controls={...idle.controls,root:out.controls.root,body:out.controls.body,secondary:out.controls.secondary,legs:out.controls.legs};}
    if(meta.kind==='walk'||meta.kind==='run'){
      // Preserve foot timing and weapon guard; remove only the artificial
      // support-elbow override. Secondary motion follows a continuous cycle.
      out.controls.v7ArmAnatomy=true;out.controls.v7ArmWeight=.42;
      const w=Math.sin(p*Math.PI*2),run=meta.kind==='run';
      out.controls.body.roll*=.68;
      out.controls.secondary.hair=(out.controls.secondary.hair||0)*.85;
      if(!['musket','dual_pistol','arm_cannon'].includes(co.weaponFamily)){
        out.controls.body.yaw+=w*(run?1.1:.6);
      }
    }else writeArms(out,co,physical,p,meta);
    return {...out,...meta,phase:p,timeMs:source.timeMs,controls:out.controls,contact:source.contact,
      method:'v7-anatomical-choreography',anatomyRevision:'v7',v7ArtPreserved:true};
  }
  T.resolve=id=>id==='reload'?'reload':V6.resolve(id);
  T.meta=(id,value)=>metadata(id,T.context(value));
  T.sample=sample;
  T.actionsForClass=(value,family)=>{const co=T.context(typeof value==='string'?{classId:value,weaponFamily:family}:value);return V6.actionsForClass(value,family).map(a=>metadata(a.id,co)).concat(metadata('reload',co));};
  T.actions=V6.actions.concat(reloadMeta);T.__v7Arms=true;
  root.KaizokuV7Arms={version:'v7-anatomy-1',baseline:V6,sample,metadata,rest,sourceArt:'Approved V6 pixels preserved',principles:['continuous angular arcs','bounded segment lengths','fixed grip sockets','two-handed reach solve','neutral-frame identity']};
  if(node)module.exports=root.KaizokuV7Arms;
})(typeof globalThis!=='undefined'?globalThis:this);
