'use strict';
const assert=require('node:assert/strict');
const {readFile}=require('node:fs/promises');
const {resolve}=require('node:path');
const {createHash}=require('node:crypto');
const vm=require('node:vm');

async function playerV6Evidence(){
 const raw=await readFile(resolve(__dirname,'../../assets/player-v6/manifest.json'),'utf8');
 const scope={};vm.runInNewContext(await readFile(resolve(__dirname,'../../player-v6-release.js'),'utf8'),scope);
 const manifest=JSON.parse(raw);
 return {revision:scope.MarePlayerV6Release.revision,manifestSha256:createHash('sha256').update(raw).digest('hex'),
  foot:manifest.anchors.foot,renderer:manifest.production.renderer};
}

// Follow the real rig's foot through Canvas cropping, resizing and world
// transforms. The probe never replaces pixels, geometry, equipment or clocks.
async function installPeerPixelProbe(context,{tracePreparation=false}={}){
 const approved=await playerV6Evidence();
 await context.addInitScript(({tracePreparation,approved})=>{
  const rasters=new WeakMap(),preparationIds=new WeakMap(),renderers=[];
  let frameId=0,preparationId=0,drawTrace=null,activeRenderer=null;
  window.peerProbes=[];window.peerCaptures={};window.peerProbeDiagnostics={};
  window.peerPreparationEvents=[];window.appliedPeerPositions=[];
  window.peerPositionCounters={configured:0,moved:0,dropped:0,preparedBundles:0,drawnBundles:0};
  const canonical=value=>JSON.stringify(value,(_key,v)=>v&&typeof v==='object'&&!Array.isArray(v)?
   Object.fromEntries(Object.keys(v).sort().map(key=>[key,v[key]])):v);
  const transform=(m,p)=>[m.a*p[0]+m.c*p[1]+m.e,m.b*p[0]+m.d*p[1]+m.f];
  const nativeFetch=window.fetch;
  window.fetch=async function(input,...args){
   const response=await nativeFetch.call(this,input,...args);
   if(new URL(typeof input==='string'?input:input.url,location.href).pathname.endsWith('/assets/player-v6/manifest.json')&&response.ok){
    const bytes=await response.clone().arrayBuffer(),digest=await crypto.subtle.digest('SHA-256',bytes);
    window.peerManifestEvidence={manifestSha256:[...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,'0')).join('')};
   }
   return response;
  };
  const nativeImage=CanvasRenderingContext2D.prototype.drawImage;
  CanvasRenderingContext2D.prototype.drawImage=function(image,...args){
   const geometry=rasters.get(image),matrix=geometry?this.getTransform():null;
   const result=nativeImage.call(this,image,...args);
   if(!geometry)return result;
   let sx=0,sy=0,sw=image.width,sh=image.height,dx,dy,dw,dh;
   if(args.length===2){[dx,dy]=args;dw=sw;dh=sh;}
   else if(args.length===4)[dx,dy,dw,dh]=args;
   else if(args.length===8)[sx,sy,sw,sh,dx,dy,dw,dh]=args;
   else return result;
   const painted={...geometry,foot:transform(matrix,[dx+(geometry.foot[0]-sx)*dw/sw,dy+(geometry.foot[1]-sy)*dh/sh])};
   rasters.set(this.canvas,painted);
   if(drawTrace?.ctx===this)drawTrace.draws.push(painted);
   return result;
  };
  let rig;
  Object.defineProperty(window,'KaizokuRigCompositor',{configurable:true,get:()=>rig,set(api){
   rig=api;const render=api.prototype.render;
   api.prototype.render=function(canvas,...args){
    rasters.delete(canvas);const report=render.call(this,canvas,...args);
    if(report.ok){
     const anchor=this.getFrameAnchor('foot'),origin=this.frameOrigin;
     rasters.set(canvas,{frameId:++frameId,foot:anchor.slice(),frameFoot:anchor.slice(),
      approvedFoot:[approved.foot[0]+origin[0],approved.foot[1]+origin[1]],
      selection:{...report.state.selection},palettes:report.state.palettes,hideHeadgear:!!report.state.hideHeadgear,
      direction:report.state.view,animation:{...report.animation},diagnostics:[...report.diagnostics]});
     window.peerPositionCounters.configured++;
    }
    return report;
   };
  }});
  const recordPreparation=(stage,entry)=>{
   if(!tracePreparation||window.peerPreparationEvents.length>=800)return;
   if(!preparationIds.has(entry))preparationIds.set(entry,++preparationId);
   window.peerPreparationEvents.push({stage,id:preparationIds.get(entry),at:performance.now(),timeOrigin:performance.timeOrigin,
    name:entry.player.name,action:entry.options.action,direction:entry.options.direction,
    hairColor:entry.player.appearance96?.hairColor,coat:entry.player.equipment?.coat?.def??null,state:entry.state});
  };
  let runtimeApi;
  Object.defineProperty(window,'MarePlayerV6Runtime',{configurable:true,get:()=>runtimeApi,set(api){
   runtimeApi=api;const create=api.create;
   api.create=function(...args){
    const runtime=create.apply(this,args),prepare=runtime.prepare;
    runtime.prepare=async function(player,options={}){
     const entry={player,options,state:'loading'};recordPreparation('start',entry);
     try{const ready=await prepare.call(this,player,options);entry.state=ready?'ready':'failed';
      if(ready)window.peerPositionCounters.preparedBundles++;return ready;}
     finally{recordPreparation('finish',entry);}
    };
    return runtime;
   };
  }});
  const capture=(ctx,player,options,draw)=>{
   const prior=drawTrace,trace={ctx,draws:[]};drawTrace=trace;
   const expected=transform(ctx.getTransform(),[options.x||0,options.y||0]);
   try{
    const drawn=draw(),release=window.MarePlayerV6Release;
    return {drawn,draws:trace.draws.map(geometry=>{
     const equipment=player.equipment||{},expectedSelection={};
     for(const slot of ['weapon','coat','legs','boots','gloves','head'])
      expectedSelection[slot]=slot==='weapon'&&(options.weaponless||options.freeHandPower)?'none':String(equipment[slot]?.def??equipment[slot]??'none');
     const identityMatches=Object.entries(expectedSelection).every(([slot,item])=>geometry.selection[slot]===item)&&
      geometry.selection.body===(['female','feminino'].includes(player.appearance96?.gender)?'female':'male')&&
      geometry.hideHeadgear===((player.preferences?.hideHeadgear??player.hideHeadgear)===true);
     const footError=Math.hypot(geometry.foot[0]-expected[0],geometry.foot[1]-expected[1]);
     const anchorMatches=geometry.frameFoot.every((n,i)=>Math.abs(n-geometry.approvedFoot[i])<1e-6);
     const manifestSha256=window.peerManifestEvidence?.manifestSha256;
     const proof={actorId:player.characterId??player.id,actorName:player.name,renderer:'player-v6',
      revision:release?.revision,manifestSha256,source:geometry.animation.id,direction:geometry.direction,
      frameId:geometry.frameId,frame:geometry.animation.frame,phase:geometry.animation.phase,
      selection:geometry.selection,palettes:geometry.palettes,identityMatches,
      expectedFoot:expected,paintedFoot:geometry.foot,frameFoot:geometry.frameFoot,anchorMatches,footError,
      diagnostics:geometry.diagnostics};
     proof.applied=drawn&&release?.renderer==='player-v6'&&release.revision===approved.revision&&
      manifestSha256===approved.manifestSha256&&identityMatches&&anchorMatches&&footError<1e-6&&!geometry.diagnostics.length;
     window.peerPositionCounters.drawnBundles++;
     if(proof.applied){
      window.peerPositionCounters.moved++;
      if(window.appliedPeerPositions.length<2000)window.appliedPeerPositions.push(proof);
      else window.peerPositionCounters.dropped++;
     }
     return proof;
    })};
   }finally{drawTrace=prior;}
  };
  const observe=(probe,side,player,options,direction,drawn,visual,pose,reason)=>{
   const at=performance.now(),state={at,side,reason,action:options.action,direction,time:options.time,x:options.x,y:options.y,
    progress:options.progress??null,drawn:!!drawn,exact:!!pose?.exact,requestedState:visual?.state??pose?.state??null,
    displayedAction:pose?.action??pose?.requested?.action??null,displayedDirection:pose?.direction??pose?.requested?.direction??null,
    coat:player.equipment.coat?.def??null};
   const report=window.peerProbeDiagnostics[probe.key]??={name:probe.name,side,
    requested:{action:probe.action,direction:probe.direction,coat:probe.coat},timeOrigin:performance.timeOrigin,firstAt:at,counts:{},transitions:[]};
   if(report.last&&Math.hypot(state.x-report.last.x,state.y-report.last.y)>.001){report.firstMovementAt??=at;report.lastMovementAt=at;
    report.firstPosition??={x:report.last.x,y:report.last.y};report.lastPosition={x:state.x,y:state.y};}
   report.lastAt=at;report.counts[reason]=(report.counts[reason]||0)+1;report.last=state;
   const signature=canonical([reason,state.action,direction,state.drawn,state.exact,state.requestedState,state.coat]);
   if(signature!==report.signature){report.signature=signature;report.transitions.push(state);if(report.transitions.length>64)report.transitions.splice(16,1);}
  };
  let visualApi;
  Object.defineProperty(window,'MarePlayerVisual',{configurable:true,get:()=>visualApi,set(api){
   visualApi=api;const create=api.create;
   api.create=function(...args){
    const renderer=create.apply(this,args);renderers.push(renderer);
    for(const [method,side]of [['draw','local'],['drawPeer','remote']]){
     const original=renderer[method];
     renderer[method]=function(ctx,player,options){
      const watching=ctx.canvas.id==='worldCanvas'&&(side!=='local'||options.consumer==='world');
      if(watching)activeRenderer=renderer;
      const candidates=watching?window.peerProbes.filter(p=>p.name===player.name&&p.side===side):[];
      if(!candidates.length)return original.call(this,ctx,player,options);
      const worldDraw=capture(ctx,player,options,()=>original.call(this,ctx,player,options)),drawn=worldDraw.drawn;
      const direction=api.directionOf(options.direction),visual=side==='local'?renderer.worldVisual():null;
      const pose=side==='local'?visual?.displayed:renderer.peerVisual().displayed.find(p=>p.id===String(player.characterId??player.id));
      if(!drawn||!pose?.exact){for(const probe of candidates)observe(probe,side,player,options,direction,drawn,visual,pose,!drawn?'not-drawn':'not-exact');return drawn;}
      const probe=candidates.find(p=>p.action===options.action&&p.direction===direction);
      for(const other of candidates)if(other!==probe)observe(other,side,player,options,direction,drawn,visual,pose,'different-pose');
      if(!probe)return drawn;
      if(probe.coat!==undefined&&(player.equipment.coat?.def??null)!==probe.coat){observe(probe,side,player,options,direction,drawn,visual,pose,'different-coat');return drawn;}
      const canvas=document.createElement('canvas');canvas.width=canvas.height=192;const pixels=canvas.getContext('2d');
      const normalized={...options,x:96,y:150,time:.22,timing:null,walkPhase:options.action==='walk'?.22:undefined,progress:options.action==='walk'?null:.42};
      const comparisonDraw=capture(pixels,player,normalized,()=>original.call(this,pixels,player,normalized));
      if(!comparisonDraw.drawn){observe(probe,side,player,options,direction,drawn,visual,pose,'comparison-draw-false');return drawn;}
      if(!pixels.getImageData(0,0,192,192).data.some((value,index)=>index%4===3&&value>0)){observe(probe,side,player,options,direction,drawn,visual,pose,'comparison-blank');return drawn;}
      window.peerCaptures[probe.key]={pixels:canvas.toDataURL(),direction,action:options.action,revision:window.MarePlayerV6Release?.revision,
       appearance:player.appearance96,weapon:player.equipment.weapon?.def??null,coat:player.equipment.coat?.def??null,
       actorId:player.characterId??player.id,actorName:player.name,source:worldDraw.draws[0]?.source,
       positions:{worldDraw:worldDraw.draws,comparisonDraw:comparisonDraw.draws}};
      observe(probe,side,player,options,direction,drawn,visual,pose,'captured');
      window.peerProbes=window.peerProbes.filter(p=>p!==probe);
      return drawn;
     };
    }
    return renderer;
   };
  }});
  window.preparePeerPixelProbe=async({player,action,direction,peer})=>{
   const renderer=activeRenderer||renderers[0];if(!renderer)return false;
   const entry=renderer.requestWorldVisual(player,{action,direction,weaponless:false,consumer:'world'},{publish:false,peer});
   await entry.promise;return entry.state==='ready';
  };
 },{tracePreparation,approved});
}
async function armPeerComparison(owner,observer,probe){
 await Promise.all([[owner,'local'],[observer,'remote']].map(([page,side])=>page.evaluate(spec=>window.peerProbes.push(spec),{...probe,side})));
}
async function preparePeerFrames(owner,observer,{name,action,direction}){
 const ready=await Promise.all([[owner,false],[observer,true]].map(([page,peer])=>page.evaluate(probe=>{
  const player=MareGameSession.data.online.party.group.members.find(member=>member.name===probe.name);
  return player&&window.preparePeerPixelProbe({...probe,player});
 },{name,action,direction,peer})));
 assert(ready.every(Boolean),name+': a pose V6 da ação deve estar disponível nas duas sessões');
}
async function comparePeerFrames(owner,observer,key,{timeout=90000}={}){
 let a,b;
 try{[a,b]=await Promise.all([owner,observer].map(page=>page.waitForFunction(key=>window.peerCaptures[key],key,{timeout}).then(h=>h.jsonValue())));}
 catch(error){
  const observations=await Promise.allSettled([owner,observer].map(page=>page.evaluate(key=>({
   captured:!!window.peerCaptures[key],pending:window.peerProbes.filter(p=>p.key===key),diagnostics:window.peerProbeDiagnostics[key]??null
  }),key)));
  console.error('peer-comparison-timeout',JSON.stringify({key,observations}));throw error;
 }
 assert.equal(a.pixels,b.pixels,key+': a mesma pose deve produzir os mesmos pixels');
 assert.deepEqual(a.appearance,b.appearance);assert.equal(a.weapon,b.weapon);assert.equal(a.coat,b.coat);
 return [a,b];
}
function assertAppliedPeerPosition(frame,{name,revision,manifestSha256}){
 assert.equal(frame.actorName,name);assert(frame.actorId,'the captured draw must identify the actor');
 for(const key of ['worldDraw','comparisonDraw']){
  const proofs=frame.positions?.[key];assert.equal(proofs?.length,1,name+': the exact world pose has one V6 raster');
  const proof=proofs[0];
  assert.equal(proof.applied,true,name+': real raster crop/scale must preserve the signed V6 foot anchor and identity');
  assert.equal(proof.actorId,frame.actorId);assert.equal(proof.actorName,name);assert.equal(proof.renderer,'player-v6');
  assert.equal(proof.direction,frame.direction);assert.equal(proof.revision,revision);assert.equal(proof.manifestSha256,manifestSha256);
  assert.equal(proof.identityMatches,true);assert.equal(proof.anchorMatches,true);assert.equal(proof.diagnostics.length,0);
  assert(proof.footError<1e-6);assert(proof.paintedFoot.every(Number.isFinite));
 }
 const real=frame.positions.worldDraw[0],normalized=frame.positions.comparisonDraw[0];
 assert.deepEqual(real.selection,normalized.selection);assert.deepEqual(real.palettes,normalized.palettes);return real;
}
module.exports={playerV6Evidence,installPeerPixelProbe,armPeerComparison,preparePeerFrames,comparePeerFrames,assertAppliedPeerPosition};
