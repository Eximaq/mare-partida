'use strict';
// Presentation only. These records never apply damage, authorize attacks or
// advance gameplay. The peer's existing buffered clock owns their timing.
((root)=>{
 const V=root.MareCombatVfx||(typeof module!=='undefined'?require('./combat-vfx.js'):null);
 const point=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)?{x:p.x,y:p.y}:null;
 const finite=n=>Number.isFinite(n);
 const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
 const selfKinds=new Set(['folegoFerro','blindagemAtiva','mareRestauradora','bencaoFarol']);
 const casterKinds=new Set(['dancaAdagas','protocoloProvocacao']);
 const areaKinds=new Set(['arcoHorizonte','dancaAdagas','rajadaEstilhacos','tempestadeCorrentes']);
 function create(){
  const peers=new Map();
  const key=peer=>String(peer.id)+':'+String(peer.instanceId??peer.world?.mapId??'');
  function update(peer,received){
   if(!peer?.id||!finite(received))return;
   const epoch=Date.parse(peer.world?.serverNow);if(!finite(epoch))return;
   const identity=key(peer);let state=peers.get(identity);
   if(!state){
    for(const [id,s] of peers)if(s.id===peer.id)peers.delete(id);
    state={id:peer.id,received:-Infinity,lastTime:-Infinity,seen:new Map(),shots:new Map(),impacts:new Map(),projectileKeys:new Map(),effects:new Map(),freeAreas:new Map()};
    peers.set(identity,state);while(peers.size>4)peers.delete(peers.keys().next().value);
   }
   if(received<state.received)return;state.received=received;
   const warming=new Set(),records=(peer.combatEvents||[]).filter(e=>Number.isInteger(e.seq)&&finite(e.at)&&e.at>=epoch-2000&&e.at<=epoch+100&&typeof e.id==='string')
    .sort((a,b)=>a.seq-b.seq).slice(-64);
   for(const e of records){
    if(state.seen.has(e.seq))continue;
    state.seen.set(e.seq,e.at);
    const correlation=Number.isInteger(e.attackSeq)?e.attackSeq+':'+e.id:null;
    if(e.type==='projectile'&&V.data.flightEnds[e.kind]&&finite(e.x)&&finite(e.y)){
     if(correlation)state.projectileKeys.set(correlation,e.at);
     const shotKey=correlation??'event:'+e.seq;
     const skill=Number.isInteger(e.skillIndex)?V.data.classSkills[peer.classId]?.[e.skillIndex]:null;
     const kind=V.data.effects[skill]?.flightOnly?skill:e.kind;
     state.shots.set(shotKey,{key:shotKey,event:{seq:e.seq,at:e.at,attackSeq:e.attackSeq,id:e.id,kind,
      x:e.x,y:e.y,source:e.source,weaponStyle:e.weaponStyle,skillIndex:e.skillIndex},impact:state.impacts.get(shotKey)||null,started:false});
     warming.add(kind);
    }else if(correlation&&(e.type==='damage'||e.type==='miss')){
     const impact={at:e.at,type:e.type};state.impacts.set(correlation,impact);
     const shot=state.shots.get(correlation);if(shot)shot.impact=impact;
    }
    const skill=Number.isInteger(e.skillIndex)?V.data.classSkills[peer.classId]?.[e.skillIndex]:null;
    const self=e.type==='skillEffect'&&e.id===peer.id&&e.source==='class'&&selfKinds.has(skill);
    const freeArea=e.type==='skillEffect'&&e.id===peer.id&&e.source==='class'&&e.skillIndex===1&&areaKinds.has(skill)&&point(e)&&Number.isInteger(e.attackSeq);
    if(freeArea)state.freeAreas.set(e.attackSeq,e.at);
    const kind=self||freeArea?skill:e.type==='damage'&&e.amount>0&&e.source==='class'&&!state.freeAreas.has(e.attackSeq)?skill:
     e.type==='damage'&&e.amount>0&&e.source==='basic'&&!peer.zoanTransformed?V.data.classHits[peer.classId]:null;
    if(kind&&V.data.effects[kind]&&!V.data.effects[kind].flightOnly&&!V.data.flightEnds[kind]&&
     (self||!correlation||!state.projectileKeys.has(correlation))){
     const effectKey=(self||freeArea||casterKinds.has(kind))&&Number.isInteger(e.attackSeq)?'cast:'+e.attackSeq+':'+kind:'hit:'+e.seq;
     if(!state.effects.has(effectKey))state.effects.set(effectKey,{seq:e.seq,at:e.at,id:e.id,attackSeq:e.attackSeq,kind,self:self||!!freeArea||casterKinds.has(kind),origin:freeArea?point(e):null,correlation,started:null});
     warming.add(kind);
    }
   }
   // Rejoining may happen after a launch leaves the two-second event window.
   // A public live projectile is also confirmed visual evidence, without its
   // private damage/contact payload.
   for(const p of (peer.projectiles||[]).slice(-16)){
    if(!V.data.flightEnds[p.kind]||!['flight','waiting','impact'].includes(p.phase)||!finite(p.age)||!point(p.origin)||typeof p.targetId!=='string')continue;
    const at=epoch-p.age*1000;
    const id=Number.isInteger(p.attackSeq)?p.attackSeq+':'+p.targetId:'live:'+p.kind+':'+p.targetId+':'+Math.round(at/50);
    state.projectileKeys.set(id,at);
    const existing=state.shots.get(id)||[...state.shots.values()].find(s=>s.event.id===p.targetId&&Math.abs(s.event.at-at)<100);
    const impact=state.impacts.get(id)||(p.phase==='impact'?{at:epoch-p.elapsed/(p.playbackRate||V.data.impactPlaybackRate),type:'damage'}:null);
    if(existing){if(impact)existing.impact=impact;continue;}
    if(state.seen.has(id))continue;state.seen.set(id,epoch);
    state.shots.set(id,{key:id,event:{at,id:p.targetId,kind:p.kind,x:p.origin.x,y:p.origin.y,weaponStyle:p.weaponStyle,attackSeq:p.attackSeq,source:p.source},started:false,impact});
   }
   for(const [id,s] of state.shots)if((s.impact?.at??s.event.at)<epoch-3500)state.shots.delete(id);
   for(const [id,e] of state.effects)if(e.at<epoch-12000||e.correlation&&state.projectileKeys.has(e.correlation))state.effects.delete(id);
   while(state.shots.size>32)state.shots.delete(state.shots.keys().next().value);
   while(state.effects.size>32)state.effects.delete(state.effects.keys().next().value);
   for(const [id,at] of state.freeAreas)if(at<epoch-12000)state.freeAreas.delete(id);
   while(state.freeAreas.size>32)state.freeAreas.delete(state.freeAreas.keys().next().value);
   while(state.seen.size>128)state.seen.delete(state.seen.keys().next().value);
   while(state.impacts.size>64)state.impacts.delete(state.impacts.keys().next().value);
   while(state.projectileKeys.size>64)state.projectileKeys.delete(state.projectileKeys.keys().next().value);
   if(warming.size)V.preload([...warming]);
  }
  function sample(peer,serverNow,targetLookup,options={}){
   const state=peers.get(key(peer));if(!state||!finite(serverNow))return [];
   const now=state.lastTime=Math.max(state.lastTime,serverNow),result=[];
   for(const [id,shot] of state.shots){
    const e=shot.event;if(now<e.at)continue;
    const target=typeof targetLookup==='function'?targetLookup(e.id):targetLookup?.get?.(e.id);
    const destination=point(target&&options.targetPoint?.(target,e))||point(target&&{x:target.x,y:target.y-(target.visualHeight||96)*.45})||shot.target;
    if(!destination)continue;
    shot.target=destination;
    if(!shot.started){
     shot.started=true;shot.origin=point(e.source!=='talent'&&options.origin?.(peer,e))||{x:e.x,y:e.y-27};
     shot.shift=0;
     // Recover a complete short flight missed between polls once, keeping its
     // confirmed impact after the launch. No local hit is synthesized.
     if(shot.impact&&now>shot.impact.at){
      shot.shift=now-e.at;shot.recoveredFlight=clamp(shot.impact.at-e.at,80,350);
     }
     const style=e.weaponStyle??options.weaponStyle?.(peer,e)??null;
     shot.weaponStyle=V.data.effects[e.kind]?.fixedPalette?null:style;
    }
    const start=e.at+shot.shift,age=Math.max(0,(now-start)/1000);
    const impactAt=shot.impact?(shot.recoveredFlight!=null?start+shot.recoveredFlight:shot.impact.at+shot.shift):Infinity;
    const origin=shot.origin,dx=destination.x-origin.x,dy=destination.y-origin.y,distance=Math.hypot(dx,dy);
    const beam=e.kind==='cyborg';let phase='flight',elapsed=age*1000,x,y;
    if(now>=impactAt){
     if(shot.impact.type==='miss'){state.shots.delete(id);continue;}
     phase='impact';elapsed=(now-impactAt)*V.data.impactPlaybackRate;
     const duration=V.impactDuration({kind:e.kind});
     if(V.data.effects[e.kind]?.flightOnly||elapsed>=duration){state.shots.delete(id);continue;}
     shot.impactPoint??={...destination};({x,y}=shot.impactPoint);
    }else{
     if(age>V.data.maxFlight){state.shots.delete(id);continue;}
     const travel=finite(impactAt)?distance*clamp((now-start)/Math.max(1,impactAt-start),0,1):Math.min(distance,age*V.data.projectileSpeed);
     if(beam){x=destination.x;y=destination.y;}
     else {x=origin.x+(distance?dx/distance*travel:0);y=origin.y+(distance?dy/distance*travel:0);}
     if(!finite(impactAt)&&(beam?age>=V.data.cyborgBeamWarmup:distance-travel<=V.data.hitRadius))phase='waiting';
    }
    result.push({kind:e.kind,mode:beam?'beam':'projectile',x,y,origin:{...origin},targetId:e.id,phase,elapsed,age,
     angle:Math.atan2(dy,dx),attackSeq:e.attackSeq,weaponStyle:shot.weaponStyle,serverImpact:true});
   }
   return result;
  }
  function draw(ctx,peer,serverNow,targetLookup,options){
   const shots=sample(peer,serverNow,targetLookup,options);
   for(const p of shots)if(!root.MareClassWeaponVfx?.projectile(ctx,p,{origin:p.origin}))V.drawProjectile(ctx,p,{origin:p.origin});
   return shots.length;
  }
  function sampleEffects(peer,serverNow,targetLookup,options={}){
   const state=peers.get(key(peer));if(!state||!finite(serverNow))return [];
   const now=state.lastTime=Math.max(state.lastTime,serverNow),result=[];
   for(const [id,e] of state.effects){
    if(now<e.at)continue;
    const actor=e.origin?{...peer,...e.origin}:e.self?peer:typeof targetLookup==='function'?targetLookup(e.id):targetLookup?.get?.(e.id);
    if(!actor||e.self&&peer.hp<=0)continue;
    const effect=V.data.effects[e.kind],start=V.impactStart(e.kind),rate=effect.playbackRate??V.data.impactPlaybackRate;
    const clipMs=V.duration(e.kind,start),lifeMs=(effect.activeSeconds?effect.activeSeconds*1000+V.duration(e.kind,effect.loopFrames):clipMs/rate)+(effect.impactTailMs??83);
    if(e.started===null)e.started=now>e.at+lifeMs?now:e.at;
    const age=now-e.started;if(age>=lifeMs){state.effects.delete(id);continue;}
    const bodyHeight=effect.bodyScale?(options.actorHeight?.(actor)||actor.visualHeight||96):0;
    const anchor=effect.rangeBound?point(actor):bodyHeight?point({x:actor.x,y:actor.y-bodyHeight/2}):
     point(options.targetPoint?.(actor,e))||point({x:actor.x,y:actor.y-(actor.visualHeight||96)*.45});
    if(!anchor)continue;
    // Protocolo's public base radius is 70 + 125; this art never determines hits.
    const radius=effect.rangeBound?(options.radius?.(peer,e)||195):null;
    const width=radius?radius*2:bodyHeight?bodyHeight*effect.bodyScale:effect.worldWidth??64;
    let elapsed=Math.min(age*rate,clipMs-.001),drawOptions={width,start};
    if(effect.activeSeconds){
     if(age<effect.activeSeconds*1000){elapsed=age;drawOptions.loop=true;drawOptions.end=effect.loopFrames-1;}
     else {elapsed=age-effect.activeSeconds*1000;drawOptions.start=effect.loopFrames;}
    }
    result.push({seq:e.seq,attackSeq:e.attackSeq,kind:e.kind,actor,x:anchor.x+(effect.offsetX||0),y:anchor.y,
     elapsed,rate,width,radius,layer:effect.layer||'front',options:drawOptions,weaponStyle:effect.fixedPalette?null:options.weaponStyle?.(peer,e)??null});
   }
   return result;
  }
  function drawEffects(ctx,peer,serverNow,targetLookup,options={}){
   const effects=sampleEffects(peer,serverNow,targetLookup,options).filter(e=>e.layer===(options.layer||'front')||e.kind==='mareRestauradora'&&V.hasTide(e.actor?.direction));
   for(const e of effects){
    if(e.kind==='mareRestauradora'&&V.drawTide(ctx,e.actor,e.elapsed/e.rate,{height:options.actorHeight?.(e.actor)||e.actor.visualHeight||107,layer:options.layer||'front'}))continue;
    if(e.radius){ctx.save();ctx.beginPath();ctx.arc(e.x,e.y,e.radius,0,Math.PI*2);ctx.clip();}
    if(!options.drawClassSkillArt?.(ctx,e.kind,e.x,e.y,e.elapsed,e.rate,e.options)&&
     !root.MareClassWeaponVfx?.hit(ctx,e.weaponStyle,e.kind,e.x,e.y,e.elapsed,e.options))V.draw(ctx,e.kind,e.x,e.y,e.elapsed,e.options);
    if(e.radius)ctx.restore();
   }
   return effects.length;
  }
  function collectLights(peer,serverNow,targetLookup,options={}){
   const state=peers.get(key(peer)),remake=root.MareSkillRemake;if(!state||!finite(serverNow))return;
   const target=id=>typeof targetLookup==='function'?targetLookup(id):targetLookup?.get?.(id),now=Math.max(state.lastTime,serverNow);
   for(const [id,e]of state.effects){
    if(now<e.at)continue;const actor=e.self?peer:target(e.id),effect=V.data.effects[e.kind];if(!actor||e.self&&peer.hp<=0||!effect)continue;
    const rate=effect.playbackRate??V.data.impactPlaybackRate,start=V.impactStart(e.kind),life=(effect.activeSeconds?effect.activeSeconds*1000+V.duration(e.kind,effect.loopFrames):V.duration(e.kind,start)/rate)+(effect.impactTailMs??83);
    const started=e.started??(now>e.at+life?now:e.at),age=now-started;if(age<0||age>=life)continue;
    const binding=e.kind==='mareRestauradora'&&V.hasTide(actor.direction)?V.tideBindings(actor.direction)[1]:remake?.has('class:'+e.kind)?'class:'+e.kind:'combat:'+e.kind;
    remake?.submitEffectLight(binding,{id:'duel:'+key(peer)+':effect:'+id,x:actor.x,y:actor.y,elapsedMs:age,durationMs:life,mode:'loop',width:effect.worldWidth||96});
   }
   for(const [id,shot]of state.shots){
    const e=shot.event;if(now<e.at)continue;const actor=target(e.id),destination=point(actor&&options.targetPoint?.(actor,e))||point(actor&&{x:actor.x,y:actor.y-(actor.visualHeight||96)*.45})||shot.target;if(!destination)continue;
    const origin=shot.origin||point(e.source!=='talent'&&options.origin?.(peer,e))||{x:e.x,y:e.y-27};
    const shift=shot.started?shot.shift||0:shot.impact&&now>shot.impact.at?now-e.at:0,recovered=shot.recoveredFlight??(!shot.started&&shot.impact&&now>shot.impact.at?clamp(shot.impact.at-e.at,80,350):null);
    const start=e.at+shift,age=(now-start)/1000,impactAt=shot.impact?(recovered!=null?start+recovered:shot.impact.at+shift):Infinity;
    let position,elapsedMs=age*1000,durationMs,phase='flight';
    if(now>=impactAt){if(shot.impact.type==='miss'||V.data.effects[e.kind]?.flightOnly)continue;phase='impact';elapsedMs=(now-impactAt)*V.data.impactPlaybackRate;durationMs=V.impactDuration({kind:e.kind});if(elapsedMs>=durationMs)continue;position=shot.impactPoint||destination;}
    else{if(age<0||age>V.data.maxFlight)continue;const dx=destination.x-origin.x,dy=destination.y-origin.y,d=Math.hypot(dx,dy),travel=finite(impactAt)?d*clamp((now-start)/Math.max(1,impactAt-start),0,1):Math.min(d,age*V.data.projectileSpeed);position=e.kind==='cyborg'?destination:{x:origin.x+(d?dx/d*travel:0),y:origin.y+(d?dy/d*travel:0)};}
    remake?.submitEffectLight('combat:'+e.kind,{id:'duel:'+key(peer)+':projectile:'+id,...position,elapsedMs,durationMs,phase,mode:phase==='flight'?'loop':'once',width:80});
   }
  }
  function clear(id){if(id==null)peers.clear();else for(const [key,state] of peers)if(state.id===id)peers.delete(key);}
  return {update,sample,draw,sampleEffects,drawEffects,collectLights,clear};
 }
 const api={create};root.MareDuelPeerCombat=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
