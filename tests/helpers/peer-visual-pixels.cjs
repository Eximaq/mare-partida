'use strict';
const assert=require('node:assert/strict');
const {readFile}=require('node:fs/promises');
const {resolve}=require('node:path');

// Render the pose requested by the real map at a common phase and anchor.
// Calling the same map entry point preserves its draw scale, pivot and layers.
async function installPeerPixelProbe(context,{tracePreparation=false}={}){
 await context.addInitScript(({tracePreparation})=>{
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
   const session=api.session;
   api.session=function(record,player,options,...rest){
    const editor=session.call(this,record,player,options,...rest),configure=editor.configure;
    editor.configure=function(...args){
     const result=configure.apply(editor,args);
     if(editor.moved&&window.appliedPeerPositions.length<2000)window.appliedPeerPositions.push({name:player.name,source:record.id,action:options.action,direction:options.direction});
     return result;
    };
    return editor;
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
      const drawn=original.call(this,ctx,player,options);
      if(ctx.canvas.id!=='worldCanvas'||(side==='local'&&options.consumer!=='world')||!window.peerProbes.length)return drawn;
      const candidates=window.peerProbes.filter(p=>p.name===player.name&&p.side===side);
      if(!candidates.length)return drawn;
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
      if(!original.call(this,pixels,player,{...options,x:96,y:150,time:.22,timing:null,progress:options.action==='walk'?null:.42})){observe(probe,side,player,options,direction,drawn,visual,pose,'comparison-draw-false');return drawn;}
      if(!pixels.getImageData(0,0,192,192).data.some((value,index)=>index%4===3&&value>0)){observe(probe,side,player,options,direction,drawn,visual,pose,'comparison-blank');return drawn;}
      window.peerCaptures[probe.key]={pixels:canvas.toDataURL(),direction,action:options.action,revision:pose.positionRevision,appearance:player.appearance96,weapon:player.equipment.weapon?.def??null,coat:player.equipment.coat?.def??null};
      observe(probe,side,player,options,direction,drawn,visual,pose,'captured');
      window.peerProbes=window.peerProbes.filter(p=>p!==probe);
      return drawn;
     };
    }
    return renderer;
   };
  }});
 },{tracePreparation});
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

module.exports={installPeerPixelProbe,armPeerComparison,preparePeerFrames,comparePeerFrames};
