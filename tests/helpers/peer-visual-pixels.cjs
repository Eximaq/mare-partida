'use strict';
const assert=require('node:assert/strict');
const {readFile}=require('node:fs/promises');
const {resolve}=require('node:path');
const {createHash}=require('node:crypto');

// Render the pose requested by the real map at a common phase and anchor.
// Calling the same map entry point preserves its draw scale, pivot and layers.
async function installPeerPixelProbe(context,{tracePreparation=false,approvedManifest}={}){
 const approvedText=approvedManifest?JSON.stringify(approvedManifest):await readFile(resolve(__dirname,'../../hd-position-approved.json'),'utf8');
 const approved={manifest:JSON.parse(approvedText),sha256:createHash('sha256').update(approvedText).digest('hex')};
 await context.addInitScript(({tracePreparation,approved})=>{
  let lobby;
  window.peerProbes=[];
  window.peerCaptures={};
  window.peerProbeDiagnostics={};
  window.peerPreparationEvents=[];
  const preparationIds=new WeakMap();let nextPreparationId=0;
  if(tracePreparation)window.recordPeerPreparation=(stage,entry)=>{
   if(window.peerPreparationEvents.length>=800)return;
   if(!preparationIds.has(entry))preparationIds.set(entry,++nextPreparationId);
   window.peerPreparationEvents.push({stage,id:preparationIds.get(entry),at:performance.now(),timeOrigin:performance.timeOrigin,
    name:entry.player?.name,peer:!!entry.peer,action:entry.options?.action,direction:entry.options?.direction,
    hairColor:entry.player?.appearance96?.hairColor,coat:entry.player?.equipment?.coat?.def??null,
    state:entry.state,aborted:!!entry.controller?.signal?.aborted,preparedAt:entry.preparedAt??null,error:entry.error??null,
    source:entry.bundle?.coverage?.[0]?.source??null});
  };
  window.appliedPeerPositions=[];
  window.peerPositionCounters={configured:0,moved:0,dropped:0,preparedBundles:0,drawnBundles:0};
  // A configure call belongs to a physical source, not to every actor/action
  // that may later consume that immutable raster. Follow the prepared bundle
  // through the real world draw, including retainWorldBundle's action aliases.
  const canonical=value=>JSON.stringify(value,(_key,v)=>v&&typeof v==='object'&&!Array.isArray(v)?
   Object.fromEntries(Object.keys(v).sort().map(key=>[key,v[key]])):v);
  const routeKey=o=>JSON.stringify([o.action,o.direction,!!o.weaponless]);
  const resolutions=new WeakMap();let nextBundle=0,drawTrace=null,approvedSignature;
  const capturePositionDraw=(ctx,draw)=>{
   const previous=drawTrace,trace={ctx,draws:[]};drawTrace=trace;
   try{return {drawn:draw(),draws:trace.draws};}finally{drawTrace=previous;}
  };
  const actorSignature=(player,options)=>canonical([player.appearance96||{},
   positions.gearOf(player,!!options.weaponless),!!player.preferences?.hideHeadgear]);
  const oriented=style=>!!(style?.angle||style?.flip||style?.size!==undefined&&style.size!==100);
  const observe=(probe,side,player,options,direction,drawn,visual,pose,reason)=>{
   const at=performance.now(),state={at,side,reason,action:options.action,direction,time:options.time,x:options.x,y:options.y,
    progress:options.progress??null,drawn:!!drawn,exact:!!pose?.exact,
    requestedState:visual?.state??pose?.state??null,displayedAction:pose?.action??pose?.coverage?.[0]?.action??null,
    displayedDirection:pose?.direction??pose?.coverage?.[0]?.direction??null,
    source:pose?.source??pose?.coverage?.[0]?.source??null,coat:player.equipment.coat?.def??null,
    readyWalks:visual?.preparation?.readyWalks??null,
    preparedAt:visual?.preparedAt??null,firstDrawAt:visual?.firstDrawAt??null};
   const report=window.peerProbeDiagnostics[probe.key]??={name:probe.name,side,
    requested:{action:probe.action,direction:probe.direction,coat:probe.coat},timeOrigin:performance.timeOrigin,firstAt:at,counts:{},transitions:[]};
   if(report.last&&Math.hypot(state.x-report.last.x,state.y-report.last.y)>.001){
    report.firstMovementAt??=at;report.lastMovementAt=at;
    report.firstPosition??={x:report.last.x,y:report.last.y};report.lastPosition={x:state.x,y:state.y};
   }
   report.lastAt=at;report.counts[reason]=(report.counts[reason]||0)+1;report.last=state;
   const signature=JSON.stringify([reason,state.action,direction,state.drawn,state.exact,state.requestedState,
    state.displayedAction,state.displayedDirection,state.source,state.coat,state.readyWalks]);
   if(signature!==report.signature){
    report.signature=signature;report.transitions.push(state);
    // Keep the initial transition as well as recent state without growing per RAF.
    if(report.transitions.length>64)report.transitions.splice(16,1);
   }
  };
  let positions;
  Object.defineProperty(window,'MareHDPosition',{configurable:true,get:()=>positions,set(api){
   positions=api;
   approvedSignature=canonical(api.validate(approved.manifest));
   const session=api.session;
   api.session=function(record,player,options,...rest){
    const editor=session.call(this,record,player,options,...rest),configure=editor.configure,visit=editor.visit;
    // resolve() and session() are synchronous neighbours inside the native
    // preparation. Object identity keeps concurrent preparations separate.
    const row=resolutions.get(options)?.find(v=>v.record===record&&v.player===player&&!v.hasEditor);
    if(row)row.hasEditor=true;
    editor.configure=function(...args){
     const result=configure.apply(editor,args);
     window.peerPositionCounters.configured++;
     if(editor.moved){
      window.peerPositionCounters.moved++;
      if(window.appliedPeerPositions.length<2000)window.appliedPeerPositions.push({name:player.name,source:record.id,action:options.action,direction:options.direction});
      else window.peerPositionCounters.dropped++;
     }
     if(row){
      // Reconfiguration cannot certify pixels baked under an earlier manifest.
      row.bakedPhases.clear();row.offsets.length=0;
      row.configuredManifest=args[0];row.revision=args[0]?.revision;
      row.approved=canonical(args[0])===approvedSignature;
      row.diagnostics=Array.isArray(result)?[...result]:['position diagnostics unavailable'];
      row.moved=!!editor.moved;
     }
     return result;
    };
    editor.visit=function(phase,capture,paint){
     let applied=[];
     const rendered=visit.call(editor,phase,capture,()=>{
      if(row&&!capture)for(const target of editor.targets){
       if(target.part==='*'||Object.hasOwn(api.footLabels,target.part))continue;
       const offset=api.offset(target.slot,target.part);
       if(offset[0]||offset[1]||oriented(offset.whole)||oriented(offset.foot)||oriented(offset.local)||offset.layer&&offset.layer!=='native')
        applied.push({slot:target.slot,item:target.item,part:target.part,phase,xy:[offset[0],offset[1]],
         whole:offset.whole,foot:offset.foot,local:offset.local,layer:offset.layer});
      }
      return paint();
     });
     if(row&&!capture&&rendered?.canvas?.width>0&&rendered.canvas.height>0){
      row.bakedPhases.add(phase);row.offsets.push(...applied);
     }
     return rendered;
    };
    return editor;
   };
  }});
  let native;
  Object.defineProperty(window,'MareReworkNativeHD',{configurable:true,get:()=>native,set(api){
   native=api;const create=api.create;
   api.create=function(...args){
    const hd=create.apply(this,args),prepare=hd.prepareConfiguration;
    hd.prepareConfiguration=async function(poses,configuration={}){
     if(!configuration.bakePositions||configuration.inspectPositions||typeof configuration.resolve!=='function')
      return prepare.call(this,poses,configuration);
     const bundleId=++nextBundle,rows=[];
     const resolvePose=(...args)=>{
      const resolved=configuration.resolve(...args);
      if(resolved?.source&&resolved.player&&resolved.options){
       const row={record:resolved.source,player:resolved.player,options:resolved.options,
        requested:args[0].options,identity:actorSignature(resolved.player,resolved.options),
        physicalKey:hd.bakedSourceKeyFor(resolved.source,resolved.player,configuration.positions),
        bakedPhases:new Set(),offsets:[]};
       rows.push(row);
       const sameOptions=resolutions.get(resolved.options)||[];sameOptions.unshift(row);resolutions.set(resolved.options,sameOptions);
      }
      return resolved;
     };
     let bundle;
     try{bundle=await prepare.call(this,poses,{...configuration,resolve:resolvePose});}
     finally{for(const row of rows){const pending=resolutions.get(row.options)?.filter(v=>v!==row)||[];
      if(pending.length)resolutions.set(row.options,pending);else resolutions.delete(row.options);}}
     window.peerPositionCounters.preparedBundles++;
     const draw=bundle.draw;
     bundle.draw=function(ctx,player,options){
      const drawn=draw.call(this,ctx,player,options);
      if(!drawn||drawTrace?.ctx!==ctx)return drawn;
      window.peerPositionCounters.drawnBundles++;
      const coverage=bundle.coverage?.find(pose=>routeKey(pose)===routeKey(options));
      const row=rows.find(v=>routeKey(v.requested)===routeKey(options)&&v.record.id===coverage?.source);
      const diagnostics=bundle.positionView?.(options)?.diagnostics;
      const identityMatches=!!row&&row.identity===actorSignature(player,options)&&
       row.physicalKey===hd.bakedSourceKeyFor(row.record,player,configuration.positions);
      const applied=!!(row?.approved&&row.moved&&row.bakedPhases.size&&row.offsets.length&&
       row.diagnostics?.length===0&&Array.isArray(diagnostics)&&diagnostics.length===0&&identityMatches);
      drawTrace.draws.push({bundleId,actorId:player.characterId??player.id,actorName:player.name,source:coverage?.source,
       preparedAction:row?.requested.action,resolvedAction:coverage?.resolvedAction,
       direction:options.direction,weaponless:!!options.weaponless,revision:row?.revision,
       manifestSha256:row?.approved?approved.sha256:null,applied,identityMatches,
       physicalKey:row?.physicalKey,bakedPhases:row?[...row.bakedPhases]:[],offsets:row?.offsets??[],
       diagnostics:diagnostics??null});
      return drawn;
     };
     return bundle;
    };
    return hd;
   };
  }});
  Object.defineProperty(window,'MarePaperDoll96Lobby',{configurable:true,get:()=>lobby,set(value){
   lobby=value;
   const create=lobby.create;
   lobby.create=function(...args){
    const renderer=create(...args);
    window.preparePeerPixelProbe=async ({player,action,direction,peer})=>{
     const entry=renderer.requestWorldVisual(player,{action,direction,weaponless:false,consumer:'world'},{publish:false,peer});
     await entry.promise;
     return entry.state==='ready';
    };
    for(const [method,side] of [['draw','local'],['drawPeer','remote']]){
     const original=renderer[method];
     if(!original)continue;
     renderer[method]=function(ctx,player,options){
      const watching=ctx.canvas.id==='worldCanvas'&&(side!=='local'||options.consumer==='world');
      const candidates=watching?window.peerProbes.filter(p=>p.name===player.name&&p.side===side):[];
      if(!candidates.length)return original.call(this,ctx,player,options);
      const worldDraw=capturePositionDraw(ctx,()=>original.call(this,ctx,player,options)),drawn=worldDraw.drawn;
      const direction=lobby.directionOf(options.direction);
      const visual=side==='local'?renderer.worldVisual():null;
      const pose=side==='local'?visual?.displayed:renderer.peerVisual()?.displayed.find(p=>p.id===player.id);
      if(!drawn||!pose?.exact){for(const probe of candidates)observe(probe,side,player,options,direction,drawn,visual,pose,!drawn?'not-drawn':'not-exact');return drawn;}
      const probe=candidates.find(p=>p.action===options.action&&p.direction===direction);
      for(const candidate of candidates)if(candidate!==probe)observe(candidate,side,player,options,direction,drawn,visual,pose,'different-pose');
      if(!probe)return drawn;
      if(probe.coat!==undefined&&(player.equipment.coat?.def??null)!==probe.coat){observe(probe,side,player,options,direction,drawn,visual,pose,'different-coat');return drawn;}
      const canvas=document.createElement('canvas');canvas.width=canvas.height=192;
      const pixels=canvas.getContext('2d');
      const comparisonDraw=capturePositionDraw(pixels,()=>original.call(this,pixels,player,{...options,x:96,y:150,time:.22,timing:null,progress:options.action==='walk'?null:.42}));
      if(!comparisonDraw.drawn){observe(probe,side,player,options,direction,drawn,visual,pose,'comparison-draw-false');return drawn;}
      if(!pixels.getImageData(0,0,192,192).data.some((value,index)=>index%4===3&&value>0)){observe(probe,side,player,options,direction,drawn,visual,pose,'comparison-blank');return drawn;}
      window.peerCaptures[probe.key]={pixels:canvas.toDataURL(),direction,action:options.action,revision:pose.positionRevision,appearance:player.appearance96,weapon:player.equipment.weapon?.def??null,coat:player.equipment.coat?.def??null,
       actorId:player.characterId??player.id,actorName:player.name,source:pose.source??pose.coverage?.[0]?.source,
       positions:{worldDraw:worldDraw.draws,comparisonDraw:comparisonDraw.draws}};
      observe(probe,side,player,options,direction,drawn,visual,pose,'captured');
      window.peerProbes=window.peerProbes.filter(p=>p!==probe);
      return drawn;
     };
    }
    return renderer;
   };
  }});
 },{tracePreparation,approved});
 if(tracePreparation)await context.route(/\/paper-doll-96-lobby\.js(?:\?|$)/,async route=>{
  // Read the same published file as the local gateway, keeping the fixture's
  // trusted browser TLS policy separate from Playwright's API request client.
  const source=await readFile(process.env.MARE_QA_LOBBY_SOURCE||resolve(process.env.MARE_QA_STATIC_ROOT||'dist','paper-doll-96-lobby.js'),'utf8');
  const anchors=[
   ["if(!entry.bundle)entry.state='loading';\n      let bundle;","if(!entry.bundle)entry.state='loading';\n      globalThis.recordPeerPreparation?.('start',entry);\n      let bundle;"],
   ["}finally{bundle?.release();}\n    }\n    function requestWorldVisual", "}finally{globalThis.recordPeerPreparation?.('finish',entry);bundle?.release();}\n    }\n    function requestWorldVisual"],
   ["cache.set(key,entry);\n      if(peer){", "cache.set(key,entry);\n      globalThis.recordPeerPreparation?.('scheduled',entry);\n      if(peer){"]
  ];
  let body=source;
  for(const [before,after]of anchors){assert.equal(body.split(before).length,2,'Unique preparation diagnostic anchor');body=body.replace(before,after);}
  await route.fulfill({status:200,contentType:'application/javascript; charset=utf-8',body});
 });
}

async function armPeerComparison(owner,observer,probe){
 await Promise.all([[owner,'local'],[observer,'remote']].map(([page,side])=>page.evaluate(spec=>window.peerProbes.push(spec),{...probe,side})));
}

async function preparePeerFrames(owner,observer,{name,action,direction}){
 const ready=await Promise.all([[owner,false],[observer,true]].map(([page,peer])=>page.evaluate(probe=>{
  const player=MareGameSession.data.online.party.group.members.find(member=>member.name===probe.name);
  return player&&window.preparePeerPixelProbe({...probe,player});
 },{name,action,direction,peer})));
 assert(ready.every(Boolean),name+': a pose HD da ação deve estar disponível nas duas sessões');
}

async function comparePeerFrames(owner,observer,key,{timeout=90000}={}){
 let a,b;
 try{[a,b]=await Promise.all([owner,observer].map(page=>page.waitForFunction(key=>window.peerCaptures[key],key,{timeout}).then(h=>h.jsonValue())));}
 catch(error){
  const observations=await Promise.allSettled([owner,observer].map(page=>page.evaluate(key=>({
   captured:!!window.peerCaptures[key],pending:window.peerProbes.filter(p=>p.key===key),diagnostics:window.peerProbeDiagnostics[key]??null
  }),key)));
  console.error('peer-comparison-timeout',JSON.stringify({key,observations}));
  throw error;
 }
 assert.equal(a.pixels,b.pixels,`${key}: a mesma pose deve produzir os mesmos pixels`);
 assert.deepEqual(a.appearance,b.appearance);
 assert.equal(a.weapon,b.weapon);
 assert.equal(a.coat,b.coat);
 return [a,b];
}

function assertAppliedPeerPosition(frame,{name,revision,manifestSha256}){
 assert.equal(frame.actorName,name,'the captured draw must belong to the expected actor');
 assert(frame.actorId,'the captured draw must identify the actor');
 const proofs=frame.positions?.worldDraw;
 assert.equal(proofs?.length,1,`${name}: the displayed raster must have one native bundle proof`);
 const proof=proofs[0];
 assert.equal(proof.applied,true,`${name}: the displayed bundle must contain approved, actually baked offsets`);
 assert.equal(proof.actorId,frame.actorId);assert.equal(proof.actorName,name);
 assert.equal(proof.source,frame.source);assert.equal(proof.direction,frame.direction);
 assert.equal(proof.revision,revision);assert.equal(proof.manifestSha256,manifestSha256);
 assert.equal(proof.identityMatches,true);assert.equal(proof.diagnostics?.length,0);
 assert(proof.bakedPhases.length>0&&proof.offsets.length>0);
 assert.deepEqual(frame.positions.comparisonDraw,proofs,
  `${name}: the normalized pixels must come from the same approved bundle as the real world draw`);
 return proof;
}

module.exports={installPeerPixelProbe,armPeerComparison,preparePeerFrames,comparePeerFrames,assertAppliedPeerPosition};
