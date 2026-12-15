/* Adapter for the existing HUD/dialogs. The offline economy is never executed here. */
(function (root) {
  "use strict";
  const attrs = ["strength", "dexterity", "vitality", "intelligence", "spirit"],
    names = ["Força", "Destreza", "Vitalidade", "Inteligência", "Espírito"];
  const escape = (v) =>
    String(v ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const safe = (n) =>
    Number(
      BigInt(n) > BigInt(Number.MAX_SAFE_INTEGER)
        ? BigInt(Number.MAX_SAFE_INTEGER)
        : BigInt(n),
    );
  // Presentation extrapolates a server-approved polyline; it never posts its result.
  function worldPosition(w, elapsedMs) {
    const duration=Math.max(0,Date.parse(w.motionUntil)-Date.parse(w.serverNow));
    let budget=w.speed*Math.max(0,Math.min(duration,Number.isFinite(elapsedMs)?elapsedMs:0))/1000;
    let {x,y}=w.position,direction=w.direction,moving=false;
    for(const p of w.path){const dx=p.x-x,dy=p.y-y,d=Math.hypot(dx,dy);if(!d)continue;if(budget<=0)break;
      direction=Math.abs(dx)>Math.abs(dy)?(dx<0?'left':'right'):(dy<0?'back':'front');const step=Math.min(d,budget);x+=dx/d*step;y+=dy/d*step;budget-=step;
      moving=step<d;if(moving)break;
    }
    return {x,y,direction,moving:moving&&elapsedMs<duration};
  }
  // Cosmetic correction only. Commands/collisions keep using worldPosition directly.
  // Manual correction is short; sampled combat spans its observed update cadence.
  // Neither mode extends the approved path or extrapolates unseen combat positions.
  function createWorldPresentation({walk=false,route,predict=false,predictRoute}={}) {
    if(walk&&predict&&typeof route==='function')return createPredictedWalkingPresentation(route);
    if(walk&&predictRoute)return createLocalWalkingPresentation(route,predictRoute);
    if(walk)return createWalkingPresentation(route);
    let snapshot=null,received=0,offset={x:0,y:0},duration=200;
    function sample(now){
      if(!snapshot)return null;
      const elapsed=Math.max(0,now-received),pose=worldPosition(snapshot,elapsed);
      const weight=Math.max(0,1-elapsed/duration);
      return {...pose,x:pose.x+offset.x*weight,y:pose.y+offset.y*weight,
        moving:pose.moving||(weight>0&&Math.hypot(offset.x,offset.y)>.1)};
    }
    return {sample,update(next,now,{buffered=false}={}){
      if(next===snapshot)return false;
      const previous=sample(now),target=worldPosition(next,0);
      // A peer can start moving between polls. Allow that observed progress,
      // while still snapping large teleports and never retaining stale offsets.
      const limit=Math.min(512,Math.max(128,next.speed*Math.min(3,Math.max(0,now-received)/1000)+32));
      const snap=!previous||snapshot.mapId!==next.mapId||now-received>5000||Math.hypot(previous.x-target.x,previous.y-target.y)>limit;
      offset=snap?{x:0,y:0}:{x:previous.x-target.x,y:previous.y-target.y};
      duration=buffered?Math.max(250,Math.min(1250,now-received+100)):200;
      snapshot=next;received=now;return snap;
    }};
  }
  // Walking may remain behind a late server sample, but must never sprint to catch
  // it. Bridge only through the same collision map, then follow the approved path.
  function createWalkingPresentation(route=(from,to)=>[{x:to.x,y:to.y}]) {
    let snapshot=null,received=0,state=null;
    const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
    const length=(from,points)=>{let n=0;for(const p of points){n+=distance(from,p);from=p;}return n;};
    function sample(now){
      if(!state)return null;
      const elapsed=Math.max(0,now-received),dt=Math.max(0,Math.min(100,now-state.last));state.last=Math.max(state.last,now);
      const lease=Math.max(0,Date.parse(snapshot.motionUntil)-Date.parse(snapshot.serverNow));
      const bridge=state.buffered?state.bridge*Math.min(1,elapsed/state.duration):state.bridge;
      const allowed=bridge+Math.min(state.pathLength,snapshot.speed*Math.min(elapsed,lease)/1000);
      let budget=Math.max(0,Math.min(snapshot.speed*dt/1000,allowed-state.travel)),moved=0;
      while(budget>1e-9&&state.points.length){
        const p=state.points[0],dx=p.x-state.x,dy=p.y-state.y,d=Math.hypot(dx,dy);
        if(d<1e-8){state.points.shift();continue;}
        const step=Math.min(d,budget);state.x+=dx/d*step;state.y+=dy/d*step;state.travel+=step;budget-=step;moved+=step;
        state.direction=Math.abs(dx)>Math.abs(dy)?(dx<0?'left':'right'):(dy<0?'back':'front');
        if(step>=d-1e-8){state.x=p.x;state.y=p.y;state.points.shift();}
      }
      if(dt>0)state.moving=moved>1e-8;
      return {x:state.x,y:state.y,direction:state.direction,moving:state.moving};
    }
    return {sample,update(next,now,{buffered=false,reset=false}={}){
      if(next===snapshot&&!reset)return false;
      const previous=sample(now),resetPose=!previous||snapshot.mapId!==next.mapId||reset||now-received>5000;
      const separated=!resetPose&&distance(previous,next.position)>1e-8;
      const routeToServer=separated&&next.speed>0?route(previous,next.position):[];
      const snap=resetPose||separated&&(!routeToServer.length||distance(routeToServer.at(-1),next.position)>=1e-6);
      // A relocation with no valid bridge must start at the server's position.
      const origin=snap?next.position:previous,bridge=snap?[]:routeToServer;
      const points=[...bridge,...next.path].map(p=>({x:p.x,y:p.y}));
      state={x:origin.x,y:origin.y,direction:next.direction,moving:false,last:now,points,travel:0,
        bridge:length(origin,bridge),pathLength:length(next.position,next.path),
        buffered:buffered&&!next.path.length,duration:Math.max(250,Math.min(1250,now-received+100))};
      snapshot=next;received=now;return snap;
    }};
  }
  // Manual prediction is opt-in for the local player only. Peers and arena
  // reconciliation continue using the confirmed walking sampler above.
  function createLocalWalkingPresentation(route,predictRoute) {
    let snapshot=null,received=0,observed=0,state=null;
    const sameCombatPoint=(a,b)=>a&&a.mapId===b.mapId&&!a.path.length&&!b.path.length&&
      a.position.x===b.position.x&&a.position.y===b.position.y;
    const combatBlendDuration=gap=>Math.max(250,Math.min(1250,gap+100));
    let confirmed=null,confirmedOptions={},prediction=null,intentGoal=null,serial=0,settledSerial=0,windowUntil=null,latestTicket=null;
    const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
    const length=(from,points)=>{let n=0;for(const p of points){n+=distance(from,p);from=p;}return n;};
    function sample(now){
      if(!state)return null;
      if(prediction&&now>=prediction.until){
        // Stop predicting after 750 ms. While the command is still awaiting
        // its ACK, do not walk back along a superseded server path. Fall back
        // to the latest authority at the 2500 ms transport timeout.
        if(now<prediction.until+1750){
          state.last=Math.max(state.last,now);state.moving=false;
          return {x:state.x,y:state.y,direction:state.direction,moving:false};
        }
        cancel(now,true);
      }
      const elapsed=Math.max(0,now-received),dt=Math.max(0,Math.min(100,now-state.last));state.last=Math.max(state.last,now);
      const lease=Math.max(0,Date.parse(snapshot.motionUntil)-Date.parse(snapshot.serverNow));
      const bridge=state.buffered?state.bridge*Math.min(1,elapsed/state.duration):state.bridge;
      const allowed=bridge+Math.min(state.pathLength,snapshot.speed*Math.min(elapsed,lease)/1000);
      let budget=Math.max(0,Math.min(snapshot.speed*dt/1000,allowed-state.travel)),moved=0;
      while(budget>1e-9&&state.points.length){
        const p=state.points[0],dx=p.x-state.x,dy=p.y-state.y,d=Math.hypot(dx,dy);
        if(d<1e-8){state.points.shift();continue;}
        const step=Math.min(d,budget);state.x+=dx/d*step;state.y+=dy/d*step;state.travel+=step;budget-=step;moved+=step;
        if(!state.stationaryCorrection)state.direction=Math.abs(dx)>Math.abs(dy)?(dx<0?'left':'right'):(dy<0?'back':'front');
        if(step>=d-1e-8){state.x=p.x;state.y=p.y;state.points.shift();}
      }
      if(dt>0)state.moving=!state.stationaryCorrection&&moved>1e-8;
      return {x:state.x,y:state.y,direction:state.direction,moving:state.moving};
    }
    function update(next,now,{buffered=false,reset=false,quickHunt=false,realtime=false,preview=false,force=false}={}){
      if(!preview){
        confirmed=next;confirmedOptions={buffered,reset,quickHunt,realtime};
        if(prediction&&snapshot.mapId===next.mapId&&!reset)return false;
        if(reset||snapshot&&snapshot.mapId!==next.mapId){windowUntil=null;latestTicket=null;settledSerial=serial;intentGoal=null;}
        prediction=null;
      }
      if(next===snapshot&&!reset&&!force)return false;
      const gap=now-observed;
      if(!reset&&buffered&&state?.buffered&&sameCombatPoint(snapshot,next)&&snapshot.speed===next.speed){
        snapshot=next;
        if(!state.points.length){
          state.direction=next.direction;
          if(now-received>Math.max(750,2*state.duration))observed=now;
        }
        return false;
      }
      observed=now;
      const previous=sample(now),snap=!previous||snapshot.mapId!==next.mapId||reset;
      const origin=snap?next.position:previous;
      const connect=point=>{
        if(distance(origin,point)<1e-8)return [];
        const points=route(origin,point);
        return points.length&&distance(points.at(-1),point)<1e-6?points:null;
      };
      let join=next.position,bridge=null;
      const goal=next.path.at(-1);
      if(!preview&&intentGoal&&(intentGoal.mapId!==next.mapId||!goal||distance(intentGoal,goal)>1e-6))intentGoal=null;
      // A move receipt carries the heading at the start of its route. If the
      // accepted local walk already finished at this exact goal, do not replay
      // its waypoints or display that old heading while waiting for the idle pose.
      if(!preview&&!snap&&intentGoal&&goal&&!state.points.length&&distance(origin,goal)<1e-6){
        state.moving=false;
        snapshot=next;received=now;
        return false;
      }
      // A confirmed local turn can start from a different point than the
      // predicted turn. Do not insert an old lateral segment if navigation
      // proves a straight, unobstructed continuation to the next waypoint.
      // Only skip a prefix if the local path is the exact remaining suffix
      // of this accepted route. A delayed frame may still contain a corner
      // already walked past. Keep all new turns, stops and server reroutes.
      let remaining=next.path;
      if(!preview&&!snap&&intentGoal&&state.points.length&&state.points.length<remaining.length){
        const offset=remaining.length-state.points.length;
        if(state.points.every((point,i)=>distance(point,remaining[offset+i])<1e-6))
          remaining=remaining.slice(offset);
      }
      const first=remaining[0];
      const continuation=!preview&&!snap&&intentGoal&&first?connect(first):null;
      const directIntent=continuation?.length===1;
      if(!directIntent&&!snap&&first){
        const dx=first.x-join.x,dy=first.y-join.y;
        const along=((origin.x-join.x)*dx+(origin.y-join.y)*dy)/(dx*dx+dy*dy);
        // Join the confirmed segment ahead instead of continuing in the old direction.
        if(along>0&&along<=1){
          const point={x:join.x+dx*along,y:join.y+dy*along};
          const shortcut=connect(point);
          if(shortcut&&length(origin,shortcut)<=distance(origin,join)){
            join=point;
            bridge=shortcut;
          }
        }
      }
      if(!directIntent)bridge??=connect(join);
      // Restore the authoritative relocation only if walking there is impossible.
      // Delayed but reachable positions still use the normal speed-limited bridge.
      if(!preview&&!snap&&!directIntent&&distance(origin,next.position)>1e-8&&
         (bridge===null||next.speed===0)){
        return update(next,now,{buffered,reset:true,quickHunt,realtime});
      }
      const points=(directIntent?[...continuation,...remaining.slice(1)]:bridge?[...bridge,...next.path]:[]).map(p=>({x:p.x,y:p.y}));
      state={x:origin.x,y:origin.y,direction:directIntent?origin.direction:next.direction,moving:Boolean((preview||directIntent)&&origin.moving&&points.length),last:now,points,travel:0,
        bridge:directIntent?0:bridge?length(origin,bridge):0,pathLength:directIntent?length(origin,points):bridge?length(join,next.path):0,
        // An idle authoritative pose may need positional reconciliation, but
        // that correction is not an instruction to turn and walk backwards.
        stationaryCorrection:!buffered&&!next.path.length,
        buffered:buffered&&!next.path.length,duration:combatBlendDuration(gap,quickHunt,realtime)};
      snapshot=next;received=now;return snap;
    }
    function cancel(now,expired=false,acceptedIntent=false){
      intentGoal=acceptedIntent&&confirmed?.path.length?{...confirmed.path.at(-1),mapId:confirmed.mapId}:null;
      if(!expired){windowUntil=null;latestTicket=null;settledSerial=serial;}
      if(!prediction)return;
      prediction=null;
      update(confirmed,now,{...confirmedOptions,force:true});
    }
    return {sample,update,cancel,
      predict(target,now,{speed=confirmed?.speed,stop=false}={}){
        if(!confirmed||!state||!Number.isFinite(speed)||speed<=0||(!stop&&(!Number.isFinite(target?.x)||!Number.isFinite(target?.y))))return null;
        // A click during the hold gets its own ticket, not the one due to
        // settle. It inherits the expired window and cannot restart motion.
        if(windowUntil!==null&&now>=windowUntil+1750){sample(now);return latestTicket;}
        // Stop at this sample, not at a position sampled by the caller earlier.
        // Even a subpixel backward route flips the walk animation for one frame.
        const origin=sample(now),points=stop||distance(origin,target)<1e-8?[]:predictRoute(origin,target);
        if(!stop&&distance(origin,target)>=1e-8&&!points.length)return null;
        // Local presentation only. Never send this pose or mutate the confirmed
        // snapshot. Repeated clicks cannot extend an unacknowledged window.
        const until=windowUntil??now+750,id=++serial;
        const first=points.find(p=>distance(origin,p)>1e-8),dx=first?first.x-origin.x:0,dy=first?first.y-origin.y:0;
        const direction=first?(Math.abs(dx)>Math.abs(dy)?(dx<0?'left':'right'):(dy<0?'back':'front')):origin.direction;
        const next={...confirmed,position:{x:origin.x,y:origin.y},path:points.map(p=>({x:p.x,y:p.y})),speed,direction,
          motionUntil:new Date(Date.parse(confirmed.serverNow)+Math.max(0,until-now)).toISOString()};
        update(next,now,{preview:true,force:true});
        prediction={id,until};windowUntil=until;latestTicket=id;return id;
      },
      settle(id,now,{accepted=true}={}){
        if(latestTicket===null||id<=settledSerial||id>latestTicket)return;
        settledSerial=id;
        if(!accepted||latestTicket===id){cancel(now,false,accepted);return;}
        // An earlier acknowledged command proves the connection is progressing.
        // Keep the newer queued intent, without letting clicks alone renew it.
        if(prediction&&now>=prediction.until)state.last=Math.max(state.last,now);
        windowUntil=now+750;
        if(prediction){prediction.until=windowUntil;snapshot={...snapshot,
          motionUntil:new Date(Date.parse(snapshot.serverNow)+windowUntil-received).toISOString()};}
      }
    };
  }
  // The local arena actor may display a short, collision-routed response while
  // its input is in flight. This owns no game state and never posts a position.
  // Peers keep the confirmed-only presentation above.
  function createPredictedWalkingPresentation(route){
    let confirmed=createWalkingPresentation(route),snapshot=null,prediction=null,correction=null;
    const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),horizon=300;
    function correct(from,now,speed){
      const target=confirmed.sample(now);
      correction=from&&target&&distance(from,target)>.05?{position:{...from},offset:{x:from.x-target.x,y:from.y-target.y},started:now,last:now,speed}:null;
    }
    function sample(now){
      if(!snapshot)return null;
      if(prediction){
        confirmed.sample(now);
        const pose=worldPosition(prediction.world,Math.max(0,Math.min(horizon,now-prediction.started)));
        if(now<prediction.started+horizon)return pose;
        const speed=prediction.speed;prediction=null;correct(pose,now,speed);
      }
      const target=confirmed.sample(now);if(!correction)return target;
      const c=correction,dt=Math.max(0,Math.min(100,now-c.last));c.last=Math.max(c.last,now);
      const weight=Math.max(0,1-(now-c.started)/120),goal={x:target.x+c.offset.x*weight,y:target.y+c.offset.y*weight};
      const points=distance(c.position,goal)<1e-8?[]:route(c.position,goal);
      // A correction cannot draw a straight shortcut across a wall. Route it
      // through the same map and cap its cosmetic catch-up to twice walk speed.
      let budget=Math.max(1,c.speed,snapshot.speed||0)*2*dt/1000,moved=0;
      for(const point of points){
        const dx=point.x-c.position.x,dy=point.y-c.position.y,d=Math.hypot(dx,dy);if(d<1e-8)continue;
        const step=Math.min(d,budget);c.position.x+=dx/d*step;c.position.y+=dy/d*step;budget-=step;moved+=step;
        if(step>0)c.position.direction=Math.abs(dx)>Math.abs(dy)?(dx<0?'left':'right'):(dy<0?'back':'front');
        if(step<d||budget<=0)break;
      }
      if(weight===0&&(!points.length||distance(c.position,target)<.01)){correction=null;return target;}
      return {...c.position,moving:moved>1e-8};
    }
    return {
      sample,
      update(next,now,options={}){
        const previous=sample(now),reset=!snapshot||snapshot.mapId!==next.mapId||options.reset||options.blocked;
        const accepted=prediction?.accepted,speed=prediction?.speed||correction?.speed||next.speed||1;
        const effective=options.blocked?{...next,path:[],speed:0,motionUntil:next.serverNow}:next;
        const changed=confirmed.update(effective,now,{...options,reset:!!reset});
        const elapsed=snapshot?Math.max(0,Math.min(.5,(Date.parse(next.serverNow)-Date.parse(snapshot.serverNow))/1000)):0;
        const relocated=previous&&snapshot&&(distance(snapshot.position,next.position)>Math.max(speed,snapshot.speed||0,next.speed||0)*elapsed+32||
          distance(previous,next.position)>.01&&!route(previous,next.position).length);
        snapshot=next;
        // A same-room teleport/knockback owns the display immediately. Small
        // stopped snapshots can still belong to an older unacknowledged input.
        if(reset||relocated){if(relocated&&!reset)confirmed.update(effective,now,{...options,reset:true});prediction=null;correction=null;return true;}
        if(accepted){
          prediction=null;
          // Use the new confirmed point as the reconciliation target, rather
          // than the older walking bridge that existed before the command.
          confirmed=createWalkingPresentation(route);confirmed.update(effective,now);
          correct(previous,now,speed);
        }else if(correction)correct(previous,now,speed);
        return prediction||correction?false:changed;
      },
      predict(point,now,{token,speed,blocked=false,stopRange=0}={}){
        if(blocked){prediction=null;correction=null;return false;}
        if(!snapshot||token==null||!Number.isFinite(speed)||speed<=0||!Number.isFinite(now))return false;
        const origin=sample(now);if(!origin)return false;
        if(point&&(!Number.isFinite(point.x)||!Number.isFinite(point.y)))return false;
        let points=point?route(origin,point):[];
        if(point&&!points.length)return false;
        if(Number.isFinite(stopRange)&&stopRange>0){
          let from=origin,total=0;for(const next of points){total+=distance(from,next);from=next;}
          let remaining=Math.max(0,total-stopRange);const clipped=[];from=origin;
          for(const next of points){
            const length=distance(from,next);if(remaining<=0)break;
            if(length>remaining){clipped.push({x:from.x+(next.x-from.x)*remaining/length,y:from.y+(next.y-from.y)*remaining/length});break;}
            clipped.push(next);remaining-=length;from=next;
          }
          points=clipped;
        }
        prediction={token,started:now,speed,accepted:false,world:{mapId:snapshot.mapId,position:{x:origin.x,y:origin.y},
          path:points.map(p=>({x:p.x,y:p.y})),speed:point?speed:0,direction:origin.direction,
          serverNow:'1970-01-01T00:00:00.000Z',motionUntil:'1970-01-01T00:00:00.300Z'}};
        correction=null;return true;
      },
      settlePrediction(token,now,{accepted=false}={}){
        if(!prediction||prediction.token!==token)return false;
        if(accepted){prediction.accepted=true;return true;}
        const pose=sample(now),speed=prediction?.speed||snapshot.speed||1;prediction=null;correct(pose,now,speed);return true;
      },
      cancelPrediction(now){
        if(!prediction)return;
        const pose=sample(now),speed=prediction?.speed||snapshot.speed||1;prediction=null;correct(pose,now,speed);
      }
    };
  }
  function attackVisualTiming(event,serverNow,fallbackDuration){
    const duration=Number.isFinite(event.duration)&&event.duration>0?event.duration:fallbackDuration;
    const elapsed=Number.isFinite(event.startedAt)&&Number.isFinite(serverNow)
      ?Math.max(0,(serverNow-event.startedAt)/1000):0;
    return elapsed<duration?{duration,elapsed}:null;
  }

  // The snapshot owns HP. This queue synchronizes presentation with the
  // visual clock of the confirmed swing that released each strike or projectile.
  function createImpactTimeline(){
    const actions=new Map(),pending=[];
    return {
      remember(seq,serverEpoch,localTime){
        actions.set(seq,{serverEpoch,localTime});
        if(actions.size>24)actions.delete(actions.keys().next().value);
      },
      schedule(event,localTime){
        const action=actions.get(event.attackSeq);
        if(!action||!Number.isFinite(event.at))return false;
        const due=action.localTime+(event.at-action.serverEpoch)/1000;
        if(due<=localTime||due-localTime>3)return false;
        if(!pending.some(q=>q.event.seq===event.seq))pending.push({event,due});
        return true;
      },
      take(localTime){
        const ready=[];
        for(let i=pending.length-1;i>=0;i--)if(pending[i].due<=localTime)ready.push(pending.splice(i,1)[0]);
        return ready.sort((a,b)=>a.due-b.due||a.event.seq-b.event.seq).map(q=>q.event);
      },
      hp(id,fallback){
        const impact=pending.find(q=>q.event.type==='damage'&&q.event.id===id&&Number.isFinite(q.event.hpBefore));
        return impact?.event.hpBefore??fallback;
      }
    };
  }

 function onlineKind(event,classId){
  const {data}=root.MareCombatVfx;
  const skill=data.classSkills?.[classId]?.[event.skillIndex??event.index];
  if(skill&&data.effects[skill]?.flightOnly)return skill;
  return data.flightEnds[event.kind]?event.kind:data.classHits[classId];
 }
 function onlineFlight(p,target){
  const {data}=root.MareCombatVfx;
  return p.mode==='beam'?data.cyborgBeamWarmup:
   Math.max(.12,Math.min(.85,Math.hypot(target.x-p.origin.x,target.y-p.origin.y)/data.projectileSpeed));
 }
 function setOnlineFlight(p,target,elapsed,duration){
  const dx=target.x-p.origin.x,dy=target.y-p.origin.y,ratio=p.mode==='beam'?1:Math.min(1,elapsed/duration);
  p.x=p.origin.x+dx*ratio;p.y=p.origin.y+dy*ratio;p.angle=Math.atan2(dy,dx);
  p.elapsed=elapsed*1000;
 }
 function stepOnlineProjectile(p,dt,target){
  const {data,step,finishImpact}=root.MareCombatVfx;
  if(p.phase==='impact'){step(p,dt);return;}
  if(p.phase==='done')return;
  p.age+=dt;
  const duration=p.onlineFlight??=onlineFlight(p,target);
  setOnlineFlight(p,target,p.age,duration);
  if(p.age<duration)return;
  if(p.onlineOutcome==='damage')finishImpact(p,target);
  else if(p.onlineOutcome==='miss'||p.age>=data.maxFlight)p.phase='done';
  else p.phase='waiting';
 }
 function sameOnlineStrike(launch,hit){
  if(Number.isInteger(launch.attackSeq)&&Number.isInteger(hit.attackSeq))return launch.attackSeq===hit.attackSeq;
  return (launch.source==='basic'||launch.source==='class')&&launch.source===hit.source&&
   (launch.skillIndex??launch.index)===(hit.skillIndex??hit.index);
 }
 // Merge once per received snapshot, before sequence-based consumption. The
 // separate bounded history recovers area releases evicted by their own hits.
 function battlePresentationEvents(b,now){
  const events=b.events||[],history=b.projectileVisuals;
  if(b.area!=='good-valley'||!b.godValleyInstanceId||history?.instanceId!==b.godValleyInstanceId||
   history.area!==b.area||!Number.isFinite(now)||!Array.isArray(history.shots))return events;
  const retained=[],actions=new Set(),floor=b.peerPoseFloor??0;
  for(const shot of history.shots.slice(-32)){
   const launch=shot?.launch,hit=shot?.outcome;
   if(launch?.type!=='projectile'||!Number.isInteger(launch.seq)||launch.seq<=floor||launch.seq>b.seq||
    !Number.isFinite(launch.at)||launch.at<=now-3500||launch.at>now)continue;
   retained.push(launch);actions.add(launch.attackSeq);
   if(['damage','miss'].includes(hit?.type)&&hit.seq>launch.seq&&hit.seq<=b.seq&&hit.id===launch.id&&
    sameOnlineStrike(launch,hit)&&hit.at>=launch.at&&hit.at<=now)retained.push(hit);
  }
  if(!retained.length)return events;
  for(const pose of (history.poses||[]).slice(-4))if(actions.has(pose.seq)&&pose.seq>floor)retained.push(pose);
  return [...new Map([...retained,...events].map(e=>[e.seq,e])).values()].sort((a,b)=>a.seq-b.seq);
 }
 function onlineProjectileEvents(events,timeKey,sourceId){
  const {data}=root.MareCombatVfx,pending=[],outcomes=new Map();
  const ordered=(events||[]).filter(e=>Number.isFinite(e[timeKey])).sort((a,b)=>a[timeKey]-b[timeKey]||a.seq-b.seq);
  for(const e of ordered){
   if(e.type==='projectile'){pending.push(e);continue;}
   if(!['damage','miss','hit'].includes(e.type))continue;
   const index=pending.findIndex(shot=>(shot.actorId??sourceId)===(e.actorId??sourceId)&&
    (shot.targetId??shot.id)===(e.targetId??e.id)&&e[timeKey]-shot[timeKey]<=data.maxFlight*1000&&sameOnlineStrike(shot,e));
   if(index>=0)outcomes.set(pending.splice(index,1)[0],e);
  }
  return {ordered,outcomes};
 }
 function onlineProjectileGeometry(e,actors,sourceId){
  const {data,projectile}=root.MareCombatVfx;
  const actorId=e.actorId??sourceId,source=actors.get(actorId),target=actors.get(e.targetId??e.id);
  if(!source||!target)return null;
  const from=source.hero??source,to=target.hero??target,kind=onlineKind(e,source.classId);
  if(!data.flightEnds[kind])return null;
  const origin={x:Number.isFinite(e.x)?e.x:from.x,y:(Number.isFinite(e.y)?e.y:from.y)-27},end={x:to.x,y:to.y-30};
  if(![origin.x,origin.y,end.x,end.y].every(Number.isFinite))return null;
  const p=projectile(kind,origin,target.id);
  return {p,end,duration:onlineFlight(p,end)};
 }
 function createOnlineImpactClock(events,actors,{timeKey='at',sourceId=null}={}){
  let times=null;
  const key=e=>[e.seq,e.actorId??sourceId,e.targetId??e.id].join('|');
  return event=>{
   if(!actors||!['damage','miss','hit'].includes(event.type))return event[timeKey];
   if(!times){
    times=new Map();
    for(const [launch,hit]of onlineProjectileEvents(events,timeKey,sourceId).outcomes){
     const geometry=onlineProjectileGeometry(launch,actors,sourceId);
     if(geometry)times.set(key(hit),Math.max(hit[timeKey],launch[timeKey]+geometry.duration*1000));
    }
   }
   return times.get(key(event))??event[timeKey];
  };
 }
 function onlineImpactTime(event,events,actors,options){
  return createOnlineImpactClock(events,actors,options)(event);
 }
 function recordedProjectiles(events,actors,now,{timeKey='at',sourceId=null}={}){
  if(!events?.length)return [];
  const {data,finishImpact,impactDuration}=root.MareCombatVfx;
  const results=[],{ordered,outcomes}=onlineProjectileEvents(events,timeKey,sourceId);
  for(const e of ordered){
   if(e.type!=='projectile')continue;
   const at=e[timeKey],elapsed=(now-at)/1000;
   if(!Number.isFinite(elapsed)||elapsed<0||elapsed>data.maxFlight)continue;
   const geometry=onlineProjectileGeometry(e,actors,sourceId);if(!geometry)continue;
   const {p,end,duration}=geometry,kind=p.kind;
   const outcome=outcomes.get(e);
   const outcomeAge=outcome&&Number.isFinite(outcome[timeKey])?Math.max(duration,(outcome[timeKey]-at)/1000):Infinity;
   p.age=elapsed;
   if(elapsed>=outcomeAge){
    if(outcome.type==='miss'||data.effects[kind].flightOnly)continue;
    finishImpact(p,end);p.elapsed=(elapsed-outcomeAge)*1000*data.impactPlaybackRate;
    if(p.elapsed>=impactDuration(p))continue;
   }else{
    if(!outcome&&elapsed>=duration+.15)continue;
    setOnlineFlight(p,end,elapsed,duration);
    if(elapsed>=duration)p.phase='waiting';
   }
   results.push(p);
  }
  return results;
 }

  // Keep one monotonic playback clock per peer. Party frames arrive less often
  // than some swings last, so present the recent timeline on a short buffer.
  function createPeerAttackPresentation(delay=850){
    let origin=null,joinedAt=0,lastReceived=null,lastSample=0,poses=[],pending=new Map(),shown=0;
    return {
      serverTime(at){return origin===null?null:Math.max(lastSample,at+origin-delay);},
      update(next,serverNow,received,impacts=[]){
        const epoch=Date.parse(serverNow);
        if(!Number.isFinite(epoch))return;
        if(lastReceived!==null&&received<lastReceived)return;
        if(origin===null||received-lastReceived>2000){
          origin=epoch-received;
          joinedAt=epoch;
          lastSample=epoch;
          pending.clear();shown=impacts.reduce((max,e)=>Math.max(max,e.seq),0);
        }else origin=Math.max(origin,epoch-received);
        lastReceived=received;
        poses=(next||[]).filter(p=>p.startedAt+p.duration*1000>joinedAt);
        for(const impact of impacts)if(impact.at>joinedAt&&impact.seq>shown)pending.set(impact.seq,impact);
      },
      takeImpacts(at,readyAt=impact=>impact.at){
        if(origin===null||!pending.size)return [];
        const now=Math.max(lastSample,at+origin-delay);
        const ready=[];
        for(const [seq,impact] of pending)if(readyAt(impact)<=now){
          pending.delete(seq);
          // A later instant hit may precede a projectile still in flight.
          // Pending entries were accepted once; shown only rejects replays.
          if(impact.at>=now-1200)ready.push(impact);
          shown=Math.max(shown,seq);
        }
        return ready;
      },
      upcoming(at){
        if(origin===null)return null;
        const now=Math.max(lastSample,at+origin-delay);
        return poses.find(p=>p.startedAt>now&&p.startedAt<=now+delay)||null;
      },
      sample(at){
        if(origin===null)return null;
        const now=lastSample=Math.max(lastSample,at+origin-delay);
        const pose=poses.findLast(p=>p.startedAt<=now&&now<p.startedAt+p.duration*1000);
        return pose?{...pose,elapsed:(now-pose.startedAt)/1000}:null;
      },
    };
  }
  // The owner's snapshot contains the same bounded presentation history as a
  // peer. Missing history means an older server; an empty history means clear.
  function advancedFruitHistory(battle){
    const fruit=battle?.fruit;
    if(!fruit?.id||battle.hp<=0||battle.respawn>0||!Array.isArray(fruit.visualHistory))return null;
    const advanced={room:null,jobs:[],trails:[],expansion:{dome:null,jobs:[],fields:[],dots:[]},rankS:{jobs:[],burns:[]}};
    for(const record of fruit.visualHistory.slice(-48)){
      const effect=record?.effect,lane=record?.lane;
      if(!effect||!Number.isFinite(effect.started)||!Number.isFinite(effect.until))continue;
      if(lane==='room')advanced.room=effect;
      else if(lane==='dome')advanced.expansion.dome=effect;
      else if(lane==='expansionJobs')advanced.expansion.jobs.push(effect);
      else if(lane==='rankSJobs')advanced.rankS.jobs.push(effect);
      else if(lane==='burns')advanced.rankS.burns.push(effect);
      else if(lane==='fields'||lane==='dots')advanced.expansion[lane].push(effect);
      else if(lane==='jobs'||lane==='trails')advanced[lane].push(effect);
    }
    return {fruitId:fruit.id,advanced};
  }
  // Reuse the swing clock for confirmed fruit artwork. Only positions between
  // server samples are interpolated; hits, phases and lifetimes remain discrete.
  function createPeerFruitPresentation(delay=850){
    const clock=createPeerAttackPresentation(delay);let value=null,rankS=null;
    return {
      update(next,serverNow,received){if(!next||next.fruitId!==value?.fruitId)rankS=null;value=next;clock.update([],serverNow,received);},
      sample(at){
        const epoch=clock.serverTime(at);if((!value?.advanced&&!value?.effects)||epoch===null)return null;
        clock.sample(at);const now=epoch/1000,source=value.advanced;
        const active=item=>item&&Number.isFinite(item.started)&&Number.isFinite(item.until)&&item.started<=now&&now<(Number.isFinite(item.visualUntil)?item.visualUntil:item.until);
        const sample=(item,lower=false)=>{
          const {samples,...visual}=item;
          if(!samples?.length)return visual;
          const index=samples.findLastIndex(s=>s.at<=now);if(index<0)return null;
          const left=samples[index],right=samples[index+1];
          const shown=lower?{visualId:visual.visualId,kind:visual.kind,started:visual.started,until:visual.until,...left}:{...visual,...left};
          if(right&&right.at>left.at&&now>=left.at&&now<right.at&&[left.x,left.y,right.x,right.y].every(Number.isFinite)){
            const weight=(now-left.at)/(right.at-left.at);
            shown.x=left.x+(right.x-left.x)*weight;shown.y=left.y+(right.y-left.y)*weight;
          }
          return shown;
        };
        const list=(items,lower=false)=>(items||[]).filter(active).map(item=>sample(item,lower)).filter(Boolean);
        const result={fruitId:value.fruitId,now};
        if(source)result.advanced={room:active(source.room)?sample(source.room):null,
          jobs:list(source.jobs),trails:list(source.trails),
          expansion:{dome:active(source.expansion?.dome)?sample(source.expansion.dome):null,
            jobs:list(source.expansion?.jobs),fields:list(source.expansion?.fields),dots:list(source.expansion?.dots)},
          rankS:rankS??={time:now,jobs:[],burns:[],presentationTails:[]}};
        if(source){
          const jobs=list(source.rankS?.jobs);
          Object.assign(rankS,{time:now,jobs:jobs.filter(j=>now<j.until),burns:list(source.rankS?.burns),presentationTails:jobs.filter(j=>now>=j.until)});
        }
        if(value.effects){
          result.effects={};
          for(const key of ['shots','jobs','flags','buffs','actions','jikiShots','bursts','food','marks'])result.effects[key]=list(value.effects[key],true);
          for(const key of ['jikiCharge','genie'])result.effects[key]=active(value.effects[key])?sample(value.effects[key],true):null;
        }
        return result;
      }
    };
  }
  // Local render diagnostics only: no timer or network request per frame.
  function createFrameMeter(){
    let frames=[];
    return {reset(){frames=[];},frame(t){if(!Number.isFinite(t))return;frames.push(t);while(frames.length>2&&frames[1]<t-1000)frames.shift();},sample(){
      if(frames.length<2)return {fps:null,maxFrameMs:null};
      let max=0;for(let i=1;i<frames.length;i++)max=Math.max(max,frames[i]-frames[i-1]);
      const span=frames.at(-1)-frames[0];return {fps:span>0?Math.round((frames.length-1)*1000/span):null,maxFrameMs:Math.round(max)};
    }};
  }
  function stepMonsterVisual(m,pose,dt,frameId){
    if(frameId===undefined||m.onlineVisualFrame!==frameId){m.onlineVisualFrame=frameId;m.onlineVisualOrigin={x:m.x,y:m.y};}
    const dx=pose.x-m.onlineVisualOrigin.x,dy=pose.y-m.onlineVisualOrigin.y,moving=Math.hypot(dx,dy)>1e-8;
    m.x=pose.x;m.y=pose.y;m.moving=moving?1:0;
    if(moving&&!(m.attackAnim>0)&&!m.action)m.emberFacing=Math.abs(dx)>Math.abs(dy)?(dx<0?'west':'east'):(dy<0?'north':'south');
    m.emberElapsed=(m.emberElapsed||0)+dt;m.attackAnim=Math.max(0,m.attackAnim-dt);m.hit=Math.max(0,m.hit-dt);
  }
  // Polling can miss an entire cast. Use recent confirmed events to recover its direction and clip.
  const fruitPoseGraceMs=1800;
  function fruitCastPose(b,epoch,{liveOnly=false}={}){
    const fruit=b.fruit;
    if(!fruit?.id||!(b.hp>0)||b.respawn>0)return null;
    const latest=b.events?.findLast(e=>e.seq>(b.peerPoseFloor??0)&&
      (liveOnly&&(e.type==='attack'||e.type==='skill')||e.type==='fruitPose'||e.type==='fruit'&&e.duration>0));
    const pose=latest?.type==='fruitPose'||latest?.type==='fruit'?latest:null;
    if(Number.isFinite(pose?.duration)&&pose.duration>0&&pose.duration<=10&&(pose.fruitId||fruit.id)===fruit.id&&(pose.area??b.area)===b.area){
      const weaponless=pose.type==='fruitPose',end=pose.startedAt+pose.duration*1000;
      if((weaponless||fruit.transformed)&&pose.startedAt<=epoch&&epoch<end+(liveOnly?0:fruitPoseGraceMs)&&
          ['front','back','left','right'].includes(pose.direction)){
        return {fruitId:fruit.id,direction:pose.direction,startedAt:pose.startedAt,duration:pose.duration,weaponless,
          ...(pose.action?{action:pose.action}:{})};
      }
    }
    // A live pose is still usable while the game server is on the previous version.
    const cast=fruit.castVisual;
    if(cast?.id===fruit.id&&cast.area===b.area&&cast.started<=epoch&&epoch<cast.until&&
       (!latest||pose||cast.started>latest.startedAt))
      return {fruitId:fruit.id,direction:cast.direction,startedAt:cast.started,duration:(cast.until-cast.started)/1000,weaponless:true};
    return null;
  }
  function fruitTimeline(value,epoch,time){
    if(!value)return null;const shift=time-(epoch||Date.now())/1000;
    const times=new Set(['started','until','last','time','impact','launch','launched','released','finished','ready','next']);
    const walk=(v,key='')=>{if(typeof v==='number')return v>1e8&&v<1e11&&(times.has(key)||(key.endsWith('Until')||key==='hanaStunFrom'))?v+shift:v;if(!v||typeof v!=='object')return v;if(v.serverSet)return new Set(v.serverSet.map(x=>walk(x)));if(v.serverMap)return new Map(v.serverMap.map(x=>[x[0],walk(x[1],'last')]));if(Array.isArray(v))return v.map(x=>walk(x));return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,walk(x,k)]));};
    return walk(value);
  }
  function fruitView(b,time){const f=b?.fruit;return f?{...fruitTimeline(f,f.time,time),cooldowns:{...f.cooldowns}}:null;}
  function project(base, data, previous = null) {
    const o = data.online,
      sameCharacter = !!data.character.id && previous?.character.id === data.character.id,
      reuseInventory = sameCharacter && o.originalInventory && o.originalInventory === previous.online.originalInventory,
      reuseBag = reuseInventory || (sameCharacter && o.originalInventory && previous.online.originalInventory &&
        Object.keys(o.originalInventory).every(key => key === 'equipment' ||
          o.originalInventory[key] === previous.online.originalInventory[key])),
      frozen = !o.battle&&['active','won','lost'].includes(o.combat?.status),
      f = frozen ? o.combat.fighter ?? o.combatPreview : o.combatPreview;
    if (!f || !Number.isFinite(f.maxHp) || f.maxHp < 1)
      throw new Error("invalid_server_state");
    return {
      ...base,
      characterId:data.character.id,onlineFruits:!!o.fruits,akumaCompendium:[...(o.fruits?.registered||[])],zoanTransformed:!!o.battle?.fruit?.transformed,fruitCooldowns:{...o.battle?.fruit?.cooldowns},
      name:o.profile?.identity.name??data.character.name,
      classId:o.profile?.identity.classId??data.character.classId,
      factionId:o.profile?.identity.factionId??data.character.factionId,
      potionReadyAt:o.battle?.potionReadyAt||0,
      manaPotionReadyAt:o.battle?.manaPotionReadyAt||0,
      ...(o.profile?{appearance96:sameCharacter&&o.profile===previous.online.profile?base.appearance96:structuredClone(o.profile.appearance),preferences:sameCharacter&&o.profile===previous.online.profile?base.preferences:structuredClone(o.profile.preferences),created:Date.parse(o.profile.createdAt),totalPlay:o.battle?.metrics?.seconds??0,onlineMetrics:!!o.battle?.metrics}:{}),
      level: o.state.level,
      xp: safe(o.progression.xpIntoLevel),
      gold: safe(o.state.gold),
      hp: o.battle?.hp ?? (frozen && o.combat?.encounterId ? o.combat.playerHp : f.maxHp),
      energy: o.battle?.energy ?? 0,
      displayTitles:o.profile?.titles,hierarchyPlayerId:data.character.id,hierarchyFaction:data.character.factionId,hierarchyTier:o.hierarchy?.tier||1,
      swords:structuredClone(o.state?.swords??{}),
      ...(o.cosmetics ? {cosmetics:structuredClone(o.cosmetics)} : {}),
      ...(o.haki?{has_haki_unlocked:o.haki.state.unlocked,haki:structuredClone(o.haki.state)}:{}),
      ...(o.dungeons?{bossDungeons:structuredClone(o.dungeons)}:{}),
      ...(o.prison?{impelDown:structuredClone(o.prison)}:{}),
      claimed: [...(o.contracts?.claimed||[])],
      talentVersion:3,talentLegacyBudget:Math.max(0,(o.talents?.earned||0)-(globalThis.MareAchievements?.bonus({achievements:o.achievements})||0)),talentSeq:o.talents?.revision||0,talentBuilds:{[data.character.classId]:structuredClone(o.talents?.build||{nodes:{},keystone:null,ultimate:null})},
      talentCooldowns:structuredClone(o.battle?.talentCooldowns||{}),achievements:{version:1,claimed:[...(o.achievements?.claimed||[])],records:structuredClone(o.achievements?.records||{})},onlineAchievements:o.achievements?structuredClone(o.achievements):null,
      potions: 0,
      materials: 0,
      inventory: [],
      warehouse: [],
      equipment: Object.fromEntries(
        Object.keys(base.equipment).map((k) => [k, null]),
      ),
      attributes: { ...o.attributes.allocated },
      attributePoints: o.attributes.available,
      attributeBuild: o.attributes.build?structuredClone(o.attributes.build):null,
      stats: Object.fromEntries(Object.keys(base.stats).map((k) => [k, 0])),
      // A wear frame replaces equipment only. Reuse the local bag and stores
      // while keeping editable UI items separate from the server snapshot.
      ...(reuseBag ? {
        inventory: base.inventory, warehouse: base.warehouse || [],
        potions: base.potions, manaPotions: base.manaPotions, services: base.services, materials: base.materials,
        equipment: reuseInventory ? base.equipment : structuredClone(o.originalInventory.equipment),
      } : o.originalInventory ? structuredClone(o.originalInventory) : {}),
      ...(o.battle?{hunts:structuredClone(o.battle.hunts),stats:{...Object.fromEntries(Object.keys(base.stats).map(k=>[k,0])),damage:o.battle.metrics?.damage??0,goldEarned:o.dungeonGoldEarned||0,kills:o.achievements?.kills??Object.values(o.battle.hunts.areas).reduce((n,a)=>n+a.kills,0),boss:Object.values(o.battle.hunts.areas).reduce((n,a)=>n+a.bosses,0)}}:{}),
    };
  }
  function derived(base, data) {
    const duel=data.online.duel,valley=data.online.godValley,battle=data.online.battle;
    if(battle?.duelInstanceId&&duel?.arena?.id===battle.duelInstanceId&&duel.self?.id===data.character.id&&duel.self.stats){
      const stats=duel.self.stats;return {...base,...structuredClone(stats),magicDefense:stats.defense};
    }
    if(battle?.godValleyInstanceId&&valley?.arena?.id===battle.godValleyInstanceId&&valley.self?.id===data.character.id&&valley.self.stats){
      // Arena frames include live buffs and the PvP scale exactly once.
      const stats=valley.self.stats;return {...base,...structuredClone(stats),magicDefense:stats.defense};
    }
    const f = !data.online.battle&&['active','won','lost'].includes(data.online.combat?.status)?data.online.combat.fighter??data.online.combatPreview:data.online.combatPreview;
    if(f.rulesetId==='original-character-v1'){
      const condition=data.online.battle?.equipmentCondition;
      const stats=condition&&condition.version===data.online.state?.version&&condition.forgeSeq===data.online.originalInventory?.forgeSeq&&condition.stats?condition.stats:f.stats;
      const balance=root.MareCombatBalance||(typeof require==='function'?require('../../combat-balance.js'):null);
      const contextual=balance.combatStats(stats,{classId:f.classId,level:f.level,
        combatMode:data.online.battle?.godValleyInstanceId?'pvp':'pve'},data.online.battle);
      return {...base,...structuredClone(contextual),magicDefense:contextual.defense};
    }
    return {
      ...base,
      maxHP: f.maxHp,
      maxEnergy: 0,
      attack: f.attackMin,
      physical: f.attackMin,
      elemental: f.attackMin,
      defense: f.armor,
      magicDefense: f.armor,
      speed: 1000 / f.cooldownMs,
      crit: 0,
      moveSpeed: 150,
      healthRegen: 0,
      energyRegen: 0,
      power: f.attackMin + f.armor + f.maxHp,
    };
  }
  const labels = {
    coliseu_combat_locked:'Aguarde o término do combate do Coliseu para usar itens ou alterar seu personagem.',
    party_prison_individual:'Impel Down é uma atividade individual. Saia da Party para participar.',
    party_not_joined:'Você não está em uma Party.',party_already_joined:'Este personagem já participa de uma Party.',party_full:'O grupo já tem quatro membros.',party_leader_required:'Esta ação é exclusiva do líder.',party_self_invite:'Você não pode convidar a si mesmo.',party_player_unavailable:'Não encontrei um único personagem online com esse nome.',party_invite_missing:'Este convite não está disponível.',party_invite_expired:'Este convite expirou.',party_activity_active:'A atividade já começou. Aguarde o grupo encerrar.',party_member_busy:'Um membro está terminando outra ação. Tente novamente.',party_member_unavailable:'Todos precisam estar conectados, vivos e disponíveis.',party_member_in_dungeon:'Um membro precisa retornar da masmorra antes da preparação.',party_destination_locked:'O destino exige um nível que nem todos os membros possuem.',party_dungeon_already_completed:'Um membro já concluiu essa masmorra ou tem um baú pendente.',party_preparation_expired:'A preparação expirou. O líder pode preparar novamente.',party_not_ready:'Todos os membros precisam confirmar prontidão.',party_collective_navigation_required:'Gerencie a viagem em SOCIAL → Grupo. Voltar ao porto mantém sua participação no grupo.',
    party_member_missing:'Esse membro não está mais no grupo.',party_rejoin_unavailable:'Não é possível retornar à atividade. Na masmorra, você precisa ter participado da entrada original.',party_dungeon_reward_pending:'Resgate seu baú da masmorra antes de sair ou trocar de atividade.',party_dungeon_finished:'O combate da masmorra terminou enquanto você estava fora. Não há um baú retroativo; o grupo continua disponível.',

    appearance_temporarily_unavailable:'Personalização · Temporariamente indisponível',profile_port_only:'Volte ao Lobby para editar a aparência do personagem.',profile_vip_required:'A personalização de aparência exige VIP ativo.',profile_unavailable:'O perfil está temporariamente indisponível.',
    fruit_cast_unavailable:'Confira sua fruta equipada, energia, recarga e alvo.',fruit_transform_unavailable:'A transformação exige uma fruta Zoan equipada.',fruit_required:'Você precisa possuir essa fruta para registrá-la.',fruit_already_registered:'Essa fruta já está registrada.',fruit_move_unavailable:'O Gênio não pode alcançar esse destino.',
    dungeon_level_required:'Seu nível ainda não permite esta masmorra.',
    dungeon_already_claimed:'Esta masmorra já foi concluída.',
    dungeon_reward_unavailable:'A recompensa está indisponível ou já foi recebida.',
    dungeon_chest_out_of_range:'Aproxime-se do baú desta masmorra para receber.',
    dungeon_inventory_full:'Libere espaço na mochila. A recompensa permanece pendente.',
    dungeon_craft_unavailable:'Confira a quantidade de fragmentos desbloqueados do rank selecionado e o espaço na mochila.',
    dungeon_craft_rank_unavailable:'Não há Akuma no Mi elegível para o rank selecionado. Seus fragmentos foram preservados.',
    dungeon_reveal_unavailable:'Esta revelação já foi encerrada.',
    character_dead:'Aguarde seu personagem retornar para iniciar outra tentativa.',

    display_title_locked:'Este título ainda não foi conquistado.',
    prison_floor_locked:'Somente o próximo andar pode ser iniciado.',
    prison_already_active:'Você já está em uma expedição de Impel Down.',
    prison_milestone_unavailable:'Este marco ainda não está disponível ou já foi resgatado.',
    box_unavailable:'Esta caixa não pode ser aberta.',
    achievement_incomplete:'A meta desta conquista ainda não foi alcançada.',
    achievement_unavailable:'Esta conquista depende de um sistema ainda indisponível online.',
    achievement_already_claimed:'A recompensa desta conquista já foi resgatada.',
    talent_build_invalid:'A árvore não atende aos pontos ou requisitos confirmados pelo servidor.',
    talent_build_unchanged:'Essa árvore já está vazia ou não contém novos investimentos.',
    talent_reset_port_only:'Retorne ao porto para redefinir seus talentos.',
    attribute_reset_port_only:'Retorne ao porto para redistribuir seus atributos.',
    attribute_build_unchanged:'Não há pontos de atributos investidos. O item foi preservado.',
    attribute_reset_unavailable:'A redistribuição de atributos está temporariamente indisponível.',
    talents_unavailable:'Os talentos estão temporariamente indisponíveis.',
    inventory: "Inventário",
    shop: "Loja de Poções",
    character: "Personagem",
    modes: "Expedições",
    map: "Expedições",
    hunt: "Caçadas",
    contracts: "Caçadas",
    settings: "Configurações",
    myprofile: "Meu Perfil",
    help: "Guia do Navegante",
  };
  const errors = {
    coliseu_combat_locked:labels.coliseu_combat_locked,
    hierarchy_tier_conflict:'O cargo mudou. Consulte novamente antes de promover.',
    hierarchy_level_required:'Alcance o nível necessário para a próxima promoção.',
    hierarchy_locked:'A próxima promoção aguarda um item futuro.',
    hierarchy_items_required:'Você precisa de mais Moedas do Comandante disponíveis para promover.',
    haki_unlock_unavailable:'Confira o nível50 e um Livro da Vontade desbloqueado na mochila.',
    haki_invest_unavailable:'Confira os pré-requisitos, a graduação e os fragmentos disponíveis.',
    haki_unlearned:'Conclua o ramo antes de ativar a habilidade.',
    haki_toggle_unavailable:'Ative um Haki aprendido durante uma expedição, com Vontade disponível.',
    haki_cast_unavailable:'Confira a Vontade, o desbloqueio do Conquistador e sua recarga.',

    battle_target_missing:'Esse alvo não está mais disponível.',
    battle_skill_unavailable:'A habilidade precisa de energia, recarga e um alvo ao alcance.',
    battle_rules_changed:'As regras de combate foram atualizadas. Aguarde a atualização do servidor.',
    battle_original_active:'A caçada já usa os monstros da ilha. Escolha sua rota no mapa.',
    battle_unavailable:'Entre em uma ilha e aguarde seu personagem renascer para caçar.',
    xp_boost_active:'Já existe um Boost de XP de outra intensidade ativo neste personagem.',
    profile_identity_unchanged:'Escolha uma opção diferente da atual.',
    character_name_taken:'Este nick já está em uso. Escolha outro nome.',
    drop_boost_active:'Já há um Boost de Drop ativo neste personagem.',
    contract_incomplete:'O objetivo deste contrato ainda não foi concluído.',
    contract_already_claimed:'A recompensa deste contrato já foi recebida.',
    contracts_unavailable:'Os contratos estão temporariamente indisponíveis.',
    battle_first_unavailable:'A primeira vitória ainda não pode ser resgatada.',
    world_destination_blocked:'Esse destino não tem passagem livre.',
    world_route_unavailable:'Não há uma rota livre até esse ponto.',
    world_level_required:'Seu nível ainda não permite viajar para essa ilha.',
    world_combat_pending:'Conclua o encontro e receba a recompensa antes de viajar.',
    world_rules_changed:'O mapa foi atualizado. Aguarde a atualização do servidor.',
    control_required: "Assuma o controle deste personagem para agir.",
    control_conflict:
      "Outra aba está controlando seu personagem. Assuma o controle se quiser continuar aqui.",
    inventory_preview_changed:'A quantidade ou o preço mudou. Confira a prévia atualizada antes de confirmar.',
    attribute_build_class_mismatch:'Escolha uma build disponível antes de distribuir.',
    state_version_conflict: "O progresso mudou. Confira os dados atualizados.",
    gold_insufficient: "Ouro insuficiente.",
    item_equipped: "Desequipe antes de vender a última unidade.",
    item_quantity_insufficient: "Quantidade insuficiente.",
    attribute_points_insufficient: "Pontos insuficientes.",
    combat_out_of_range:'Aproxime-se do adversário para atacar.',
    combat_line_blocked:'Há um obstáculo entre você e o adversário.',
    combat_cooldown: "Aguarde a recarga do ataque.",
    combat_rest: "Aguarde o descanso antes do próximo encontro.",
    combat_daily_limit: "O limite de encontros em 24 horas foi atingido.",
    pending_command: "O servidor está confirmando a ação anterior.",
    authentication_required: "Sua sessão terminou.",
    service_close_first: 'Encerre o ajuste em Minha Profissão → Serviços para devolver a pérola antes de transferir ou remover a arma.',
    service_stock_changed: 'O estoque mudou. Confira a quantidade disponível na loja.',
    equipment_impact_pending: 'Aguarde a conclusão do ataque antes de mover esta peça.',
    repair_quote_changed: 'O custo do reparo mudou. Confira o novo orçamento e confirme novamente.',
    sword_activation_unavailable:'Esta espada já foi ativada ou ainda precisa de fragmentos.',
    forge_operation_rejected: 'Operação recusada. Confira custos, bloqueios, sockets e materiais.',
    equipment_during_combat: 'Conclua o combate antes de trocar equipamentos ou usar a forja.',
    inventory_conversion_capacity: 'Libere espaço no inventário anterior antes da conversão. Seus itens foram preservados.',
    item_not_found: 'Este item não está disponível no seu inventário.',
    item_protected: 'Desbloqueie o item antes de vender ou modificar.',
    item_class_mismatch: 'Essa arma não pertence à sua classe.',
    item_level_required: 'Seu nível é insuficiente para usar este equipamento.',
    inventory_sale_limit: 'É possível vender até 50 itens por vez.',
    inventory_full: 'Libere um espaço na mochila.',
    warehouse_full: 'O armazém está cheio. Retire um item para liberar espaço.',
    warehouse_unavailable: 'O armazém está temporariamente indisponível. Tente novamente em instantes.',
    item_equipped: 'Retire o equipamento antes de guardá-lo.',
    warehouse_duplicate_item: 'Não foi possível validar este item. Atualize o jogo e tente novamente.',
    potion_not_needed: 'A poção exige um personagem vivo com Vida ou Energia abaixo do máximo.',
    potion_cooldown: 'Aguarde a recarga indicada nas poções: 9 segundos, ou 15 na Masmorra de Chefes e nas Crônicas do Século Perdido.',
    merchant_out_of_range: 'Aproxime-se do Mercador Donquixote no porto.',
    merchant_stock_unavailable: 'A Porção de Energia ainda não está disponível neste servidor.',
    inventory_stock_full: 'A pilha de itens já atingiu seu limite.',
    potion_insufficient: 'Você não possui poções.',
    invalid_server_state: "Não foi possível validar os dados do personagem.",
  };
  function mountOfferDock(anchorProfile,neighbors) {
    const dock = document.getElementById('cobyOfferDock') || document.createElement('div');
    const originalInlineStyle = dock.style.cssText;
    if(!dock.isConnected)anchorProfile.after(dock);
    dock.classList.add('beta-offer-dock');
    const intersects = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    function position() {
      const anchor = anchorProfile.getBoundingClientRect(), size = dock.getBoundingClientRect();
      const obstacles = neighbors.filter(el => el?.getClientRects().length && getComputedStyle(el).visibility === 'visible')
        .map(el => el.getBoundingClientRect()).sort((a, b) => a.top - b.top);
      const gutter = 4;
      const edge = document.documentElement.clientWidth - gutter;
      const floor = document.documentElement.clientHeight - gutter;
      const rect = (left, top) => ({left, top, right: left + size.width, bottom: top + size.height});
      function belowObstacles(left, top) {
        let candidate = rect(left, top);
        for (const other of obstacles) {
          if (intersects(candidate, other)) candidate = rect(left, other.bottom + gutter);
        }
        return candidate;
      }

      const side = belowObstacles(anchor.right + 8, anchor.top);
      const below = anchor.bottom + gutter;
      const lanes = [anchor.left, Math.min(anchor.right, edge) - size.width, gutter, edge - size.width];
      const options = lanes.filter(left => left >= gutter && left < anchor.right)
        .map(left => belowObstacles(left, below)).sort((a, b) => a.top - b.top);
      options.unshift(side);
      const fit = options.find(p => p.left >= gutter && p.top >= gutter && p.right <= edge && p.bottom <= floor);
      dock.classList.toggle('beta-unplaced', !fit);
      if (fit) {
        // The collision checks use viewport pixels, while CSS offsets inherit HUD zoom.
        const scale = globalThis.MareUI?.hudScaleFor(dock) || 1;
        dock.style.left = fit.left / scale + 'px';
        dock.style.top = fit.top / scale + 'px';
      }
    }
    const observer = new ResizeObserver(position);
    for (const el of [anchorProfile,dock,...neighbors]) if (el) observer.observe(el);
    window.addEventListener('resize', position, {passive:true});
    position();

    return {dock,dispose(){
      observer.disconnect();
      window.removeEventListener('resize',position);
      dock.classList.remove('beta-offer-dock','beta-unplaced');
      dock.style.cssText=originalInlineStyle;
      if(!dock.childElementCount)dock.remove();
    }};
  }
  function mountReferrals(dock, releaseKeys, client) {
    const rewards = [
      {milestone:5, name:'VIP por 7 dias', icon:'assets/ui/character-hud/hd/vip-crown.webp', details:'Os sete dias são acrescentados ao VIP ativo.'},
      {milestone:10, name:'20× Fragmento de Arma Épica Aleatória', icon:root.MareItemArt?.path({id:185})||'assets/ui/items-hd/epic-weapon-fragment.png', details:'Use os fragmentos na Forja para formar a arma.'},
      {milestone:20, name:'20× Fragmento de Akuma no Mi — Rank C', icon:root.MareItemArt?.path({id:105})||'assets/quest-dungeons/akuma-fragment.png', details:'Use os fragmentos para formar uma fruta Rank C.'},
    ];
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.id = 'referralToggle';
    trigger.setAttribute('aria-haspopup','dialog');
    trigger.setAttribute('aria-controls','referralDialog');
    trigger.innerHTML = '<span class="referral-label">Indicar</span><span class="hud-notification-badge referral-badge" aria-hidden="true" hidden></span>';
    const badge = trigger.querySelector('.referral-badge');
    dock.append(trigger);

    const dialog = document.createElement('dialog');
    dialog.id = 'referralDialog';
    dialog.setAttribute('aria-labelledby','referralTitle');
    dialog.innerHTML = `<header class="referral-heading">
      <h2 id="referralTitle">Indique amigos e ganhe recompensas</h2>
      <button class="referral-close" type="button" aria-label="Fechar indicações" autofocus>×</button>
    </header>
    <nav class="referral-tabs" aria-label="Indicações">
      <button type="button" class="dialog-button" data-referral-view="links" aria-pressed="true">Indicar amigos <span class="reward-pending-dot" role="img" aria-label="Recompensa disponível" title="Recompensa disponível" hidden></span></button>
      <button type="button" class="dialog-button" data-referral-view="purchases" aria-pressed="false">Indicações e Compras</button>
    </nav>
    <section data-referral-pane="links">
    <p>Compartilhe seu link. Seus amigos recebem um Boost de Drop de 1 hora ao se cadastrar, e você desbloqueia recompensas quando eles chegam ao nível 50.</p>
    <label for="referralLink">Seu link de indicação</label>
    <div class="referral-share">
      <input id="referralLink" type="url" readonly>
      <button type="button" class="dialog-button referral-copy" disabled>Copiar link</button>
    </div>
    <p class="referral-status" role="status"></p>
    <dl class="referral-counts">
      <div><dt>Amigos cadastrados</dt><dd data-count="registered">—</dd></div>
      <div><dt>Amigos que atingiram o nível 50</dt><dd data-count="qualified">—</dd></div>
    </dl>
    <div class="referral-scale">
      <div class="referral-track">
        <progress max="20" value="0" aria-label="Amigos que atingiram o nível 50"></progress>
        ${rewards.map(({milestone})=>`<span data-point="${milestone}" aria-hidden="true">${milestone}</span>`).join('')}
      </div>
    </div>
    <ol class="referral-rewards">
      ${rewards.map(({milestone,name,icon,details})=>`<li data-reward="${milestone}">
        <img width="36" height="36" alt="" src="${icon}" title="${details}">
        <strong>${name} <span class="reward-pending-dot" role="img" aria-label="Recompensa disponível" title="Recompensa disponível" hidden></span></strong>
        <span class="referral-reward-state">—</span>
        <button type="button" class="dialog-button" hidden>Resgatar</button>
      </li>`).join('')}
    </ol><button type="button" class="dialog-button" data-referral-claim-all disabled>Resgatar tudo</button></section>
    <section class="referral-purchases" data-referral-pane="purchases" hidden>
      <h3>Minhas indicações e compras</h3>
      <strong data-referral-creator hidden>Criador de conteúdo</strong>
      <p data-referral-purchases-status role="status"></p>
      <div data-referral-purchases-results hidden>
        <dl class="referral-counts referral-purchases-summary">
          <div><dt>Porcentagem de comissão</dt><dd data-referral-rate></dd></div>
          <div><dt>Valor a resgatar</dt><dd data-referral-balance></dd></div>
        </dl>
        <h4>Primeiras compras confirmadas</h4>
        <p data-referral-empty hidden>Seus indicados ainda não possuem uma primeira compra confirmada.</p>
        <table data-referral-purchases-table hidden><thead><tr><th>Jogador indicado</th><th>Valor da primeira compra</th></tr></thead><tbody></tbody></table>
      </div>
      <p>As comissões são resgatadas junto à administração todos os domingos.</p>
    </section>`;
    document.body.append(dialog);
    const status = dialog.querySelector('.referral-status');
    const link = dialog.querySelector('#referralLink');
    const copy = dialog.querySelector('.referral-copy');
    const claimAll = dialog.querySelector('[data-referral-claim-all]');
    const rewardTabBadge = dialog.querySelector('[data-referral-view="links"] .reward-pending-dot');
    const track = dialog.querySelector('progress');
    const registered = dialog.querySelector('[data-count="registered"]');
    const qualified = dialog.querySelector('[data-count="qualified"]');
    const milestones = rewards.map(({milestone})=>{
      const card = dialog.querySelector('[data-reward="'+milestone+'"]');
      return {milestone,card,label:card.querySelector('.referral-reward-state'),button:card.querySelector('button')};
    });
    const purchasePane=dialog.querySelector('[data-referral-pane="purchases"]');
    const purchaseStatus=purchasePane.querySelector('[data-referral-purchases-status]');
    const purchaseResult=purchasePane.querySelector('[data-referral-purchases-results]');
    const creator=purchasePane.querySelector('[data-referral-creator]');
    const table=purchasePane.querySelector('table'),rows=table.tBodies[0];
    const money=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
    const reais=value=>{
      const amount=BigInt(value);
      return money.formatToParts(amount/100n).map(part=>part.type==='fraction'?String(amount%100n).padStart(2,'0'):part.value).join('');
    };
    let purchaseRequest=0;
    async function refreshPurchases(){
      const token=++purchaseRequest;
      const character=client.data?.character?.id;
      purchaseStatus.textContent='Consultando primeiras compras…';
      purchaseResult.hidden=creator.hidden=true;
      rows.replaceChildren();
      const current=()=>token===purchaseRequest&&!disposed&&dialog.open&&!purchasePane.hidden&&client.data?.character?.id===character;
      try{
        const next=await client.api('/v1/referrals/purchases');
        if(!current())return;
        creator.hidden=!next.creator;
        purchasePane.querySelector('[data-referral-rate]').textContent=next.commissionPercent+'%';
        purchasePane.querySelector('[data-referral-balance]').textContent=reais(next.redeemableMinor);
        table.hidden=next.firstPurchases.length===0;
        purchasePane.querySelector('[data-referral-empty]').hidden=!table.hidden;
        for(const purchase of next.firstPurchases){
          const tr=rows.insertRow();
          tr.insertCell().textContent=purchase.name;
          tr.insertCell().textContent=reais(purchase.amountMinor);
        }
        purchaseStatus.textContent='';
        purchaseResult.hidden=false;
      }catch{
        if(current())purchaseStatus.textContent='Histórico financeiro indisponível. Selecione a aba novamente para tentar.';
      }
    }
    function chooseReferralView(view){
      for(const button of dialog.querySelectorAll('[data-referral-view]'))
        button.setAttribute('aria-pressed',String(button.dataset.referralView===view));
      for(const pane of dialog.querySelectorAll('[data-referral-pane]'))
        pane.hidden=pane.dataset.referralPane!==view;
      if(view==='purchases')void refreshPurchases();
      else purchaseRequest++;
    }
    dialog.querySelector('.referral-tabs').addEventListener('click',event=>{
      const button=event.target.closest('[data-referral-view]');
      if(button)chooseReferralView(button.dataset.referralView);
    });
    let progress, flight, claiming=false, disposed=false, characterId;
    function render() {
      link.value = progress?.link ?? '';
      copy.disabled = !progress;
      registered.textContent = progress?.registered ?? '—';
      qualified.textContent = progress?.qualified ?? '—';
      track.value = Math.min(progress?.qualified ?? 0,20);
      let attention = false, pendingRewards = 0;
      for (const {milestone,card,label,button} of milestones) {
        const count = progress?.qualified ?? 0;
        const claimed = progress?.claimed.includes(milestone);
        const available = count>=milestone&&!claimed;
        attention ||= available;
        if (available) pendingRewards++;
        card.querySelector('.reward-pending-dot').hidden = !available;
        card.dataset.state = claimed?'claimed':available?'available':'progress';
        const remaining = milestone-count;
        label.textContent = claimed?'✓ Resgatado':available?'Disponível':progress
          ? count+'/'+milestone+' · '+(remaining===1?'Falta 1':'Faltam '+remaining)
          : '—';
        button.hidden = !available;
        button.disabled = claiming||!client.controlled||client.busy||!!client.pending;
      }
      badge.hidden = rewardTabBadge.hidden = !attention;
      claimAll.disabled = !pendingRewards||claiming||!client.controlled||client.busy||!!client.pending;
      claimAll.textContent = claiming?'Resgatando…':'Resgatar tudo'+(pendingRewards?' ('+pendingRewards+')':'');
      trigger.setAttribute('aria-label',attention?'Indicar — recompensa disponível':'Indicar');
    }
    function refresh() {
      if (disposed||document.hidden||!client.data?.character) return;
      if (flight) return flight;
      const id = client.data.character.id;
      flight = (async()=>{
        try {
          const next = await client.api('/v1/referrals');
          if (disposed||client.data?.character?.id!==id) return;
          progress = next;
          if (status.dataset.loading==='true') status.textContent = '';
          status.dataset.loading = 'false';
          render();
          return true;
        } catch {
          if (!disposed&&dialog.open&&status.dataset.loading==='true')
            status.textContent = 'Não foi possível consultar as indicações. Tente novamente em instantes.';
          return false;
        }
      })().finally(()=>{flight=undefined;});
      return flight;
    }
    const unsubscribe = client.subscribe(()=>{
      const next = client.data?.character?.id;
      if (next===characterId) {render();return;}
      characterId = next;
      if(dialog.open&&!purchasePane.hidden)void refreshPurchases();
      progress = undefined;
      render();
      void refresh();
    });
    trigger.addEventListener('click',()=>{
      releaseKeys?.();
      dialog.showModal();
      chooseReferralView('links');
      if (!progress) {
        status.textContent = 'Consultando indicações…';
        status.dataset.loading = 'true';
      }
      void refresh();
    });
    dialog.querySelector('.referral-close').addEventListener('click',()=>dialog.close());
    dialog.addEventListener('close',()=>{
      purchaseRequest++;
      status.textContent = '';
      trigger.focus({preventScroll:true});
    });
    dialog.addEventListener('keydown',event=>event.stopPropagation());
    copy.addEventListener('click',async()=>{
      if (!link.value) return;
      try {
        await navigator.clipboard.writeText(link.value);
        status.textContent = 'Link copiado!';
      } catch {
        link.focus();
        link.select();
        status.textContent = 'Link selecionado. Use Copiar no seu dispositivo.';
      }
    });
    async function claimRewards(ids,button){
      if (claiming||disposed||!client.controlled||client.busy||client.pending||!ids.length) return;
      const owner=client.data?.character?.id;
      if(!owner)return;
      claiming = true;
      status.textContent = 'Resgatando…';
      render();
      try {
        for(const milestone of ids){
          if(disposed||client.data?.character?.id!==owner)return;
          if(!client.controlled||client.busy||client.pending){status.textContent='Resgate interrompido. As recompensas restantes continuam disponíveis.';return;}
          if(!progress||progress.qualified<milestone||progress.claimed.includes(milestone))continue;
          await client.command('referral.claim',{milestone});
          if(disposed||client.data?.character?.id!==owner)break;
          await flight;
          if(!await refresh()){
            status.textContent='Resgate confirmado. Atualize as indicações para conferir as recompensas restantes.';
            return;
          }
        }
        if(!disposed&&client.data?.character?.id===owner)status.textContent = 'Recompensas resgatadas!';
      } catch (error) {
        if(!disposed&&client.data?.character?.id===owner)status.textContent = labels[error.code] || 'Não foi possível resgatar tudo. As recompensas restantes continuam disponíveis.';
      } finally {
        claiming = false;
        if(!disposed){
          render();
          if (dialog.open&&button.hidden) dialog.querySelector('.referral-close').focus({preventScroll:true});
        }
      }
    }
    for (const {milestone,button} of milestones) button.addEventListener('click',()=>void claimRewards([milestone],button));
    claimAll.addEventListener('click',()=>void claimRewards(milestones.filter(({milestone})=>progress&&progress.qualified>=milestone&&!progress.claimed.includes(milestone)).map(({milestone})=>milestone),claimAll));
    const timer = setInterval(refresh,30000);
    document.addEventListener('visibilitychange',refresh);
    void refresh();
    return ()=>{
      disposed = true;
      unsubscribe();
      clearInterval(timer);
      document.removeEventListener('visibilitychange',refresh);
      dialog.remove();
      trigger.remove();
    };
  }
  function mountBetaAnnouncement(dock, releaseKeys, client) {
    const trigger = document.createElement('button');
    trigger.id = 'betaAnnouncementToggle';
    trigger.type = 'button';
    trigger.setAttribute('aria-label', 'BETA — benefícios para doadores');
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-controls', 'betaAnnouncementDialog');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.innerHTML = '<img src="/online/art/beta-button.png" alt="" width="2172" height="724" decoding="async" draggable="false">';
    dock.prepend(trigger);

    const dialog = document.createElement('dialog');
    dialog.id = 'betaAnnouncementDialog';
    dialog.setAttribute('aria-label', 'Benefícios para doadores do BETA');
    dialog.innerHTML = `<button type="button" class="beta-close" aria-label="Fechar divulgação do BETA" autofocus>×</button>
      <div class="beta-art">
        <header class="v4-offer-header"><h2>Apoie o BETA</h2></header>
        <h3 class="beta-banner">Apoie o Kaizoku Idle e ganhe recompensas!</h3>
        <div class="beta-benefits"><figure><img data-src="assets/ui/rebrand-v4/luffy-portrait.webp" alt="Luffy com seu chapéu de palha"><figcaption>Visual Completo do Luffy</figcaption></figure>
          <ul>${[['boost-xp','10 boosts de XP','1 hora cada'],['boost-drop','10 boosts de Drop','1 hora cada'],['title','Título: Membro da Era de Ouro','Exclusivo e permanente'],['vip','VIP por 30 dias','']].map(([icon,title,note])=>`<li><img loading="lazy" src="assets/ui/rebrand-v4/${icon}.webp" alt=""><span><strong>${title}</strong><small>${note}</small></span></li>`).join('')}</ul>
        </div>
        <footer><span data-beta-name></span><strong data-beta-price></strong><button type="button" class="beta-donate" aria-label="Doar agora">Doar agora</button></footer>
      </div>
      <section class="beta-checkout" hidden></section>
      <p class="beta-status" role="status"></p>`;
    document.body.append(dialog);
    const poster = dialog.querySelector('.beta-art img');
    const status = dialog.querySelector('.beta-status');

    const checkout=dialog.querySelector('.beta-checkout'),art=dialog.querySelector('.beta-art');
    const thanks=document.createElement('img');thanks.className='beta-delivered-art';thanks.width=1254;thanks.height=1254;thanks.alt='Obrigado pela sua doação! Você faz parte desta tripulação.';thanks.hidden=true;checkout.before(thanks);
    const donate=dialog.querySelector('.beta-donate');
    const endpoint='/v1/beta-supporter', money=cents=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(cents/100);
    const benefits='O pacote inclui o Visual Completo do Luffy, o título exclusivo e permanente Membro da Era de Ouro, 10 boosters de XP e 10 de drop de uma hora cada, e 30 dias de VIP. O visual do Luffy também pode ser obtido fora deste pacote.';
    const launch='No lançamento, você mantém o visual, o título, os boosters restantes e o tempo de VIP que ainda tiver.';
    let offer=null,order=null,lastMarkup=null;
    let timer=0,generation=0,busy=false,creating=false,details=false,failure='',disposed=false;
    const character=()=>client.data?.character;
    const shown=()=>dialog.open&&!document.hidden&&!disposed;
    const identity=()=>character()?.id;
    const action=(id,label)=>'<button type="button" class="dialog-button" data-beta-action="'+id+'">'+label+'</button>';
    const validPrice=cents=>Number.isSafeInteger(cents)&&cents>0;
    const canCreate=()=>offer?.enabled&&validPrice(offer.amountCents)&&(!order||order.status==='expired');
    function render(){
      const pending=order?.status==='pending';
      const showDetails=details||!!order||!!failure||offer?.enabled===false;
      const delivered=order?.status==='delivered'&&order.characterId===identity();
      art.hidden=showDetails;checkout.hidden=!showDetails||delivered;thanks.hidden=!delivered;
      dialog.classList.toggle('beta-checkout-open',showDetails&&!delivered);
      if(delivered&&!thanks.hasAttribute('src'))thanks.src='/online/art/beta-thanks.png';
      donate.disabled=busy||creating||!canCreate();
      const name=character()?.name||'Personagem',cents=order?.status==='expired'?offer?.amountCents:order?.amountCents??offer?.amountCents;
      const price=validPrice(cents)?money(cents):null;
      art.querySelector('[data-beta-name]').textContent=name;
      art.querySelector('[data-beta-price]').textContent=price||'';
      status.textContent=creating?'Preparando seu Pix…':busy?'Consultando a situação…':'';
      if(!showDetails||delivered)return;
      const labels={creating:'Preparando seu Pix',pending:'Pague com Pix',delivered:'Benefícios entregues',expired:'Pix expirado',review:'Pagamento em análise'};
      const heading=creating?labels.creating:failure?'Não foi possível confirmar a situação':labels[order?.status]||(offer?.enabled?'Apoiar o beta':'Apoio indisponível');
      let html='<h2 tabindex="-1">'+heading+'</h2><p class="beta-character">'+escape(name)+(price?' · <strong>'+escape(price)+'</strong>':'')+'</p>';
      if(creating){html+='<p>Aguarde a confirmação do serviço de pagamento.</p>';}
      else if(failure){html+='<p>'+escape(failure)+'</p>'+action('refresh','Atualizar situação');}
      else if(order?.status==='review'){
        html+='<p>Aguarde a conferência deste pagamento antes de fazer outro Pix.</p>'+action('refresh','Atualizar situação');
      }else if(order?.status==='creating'){
        html+='<p>Seu pedido foi recebido. O código aparecerá aqui quando ficar pronto.</p>'+action('refresh','Atualizar situação');
      }else if(pending){
        const png=typeof order.qrCodeBase64==='string'?order.qrCodeBase64.replace(/^data:image\/png;base64,/,''):'';
        if(/^iVBORw0KGgo[A-Za-z0-9+/=]+$/.test(png))html+='<img class="beta-qr" alt="QR Code Pix" src="data:image/png;base64,'+png+'">';
        if(order.qrCode)html+='<label>Pix Copia e Cola<textarea rows="2" readonly>'+escape(order.qrCode)+'</textarea></label>'+action('copy','Copiar código Pix');
        if(!order.qrCode&&!png)html+='<p>O código ainda está sendo preparado.</p>';
        const end=Date.parse(order.expiresAt);if(Number.isFinite(end))html+='<p>Válido até '+escape(new Date(end).toLocaleString('pt-BR'))+'.</p>';
        html+='<p>Aguardando pagamento. Depois de pagar, acompanhe a entrega aqui.</p>'+action('refresh','Atualizar situação');
      }else if(offer?.enabled&&price){
        if(order?.status==='expired')html+='<p>O prazo do Pix anterior terminou. Você pode gerar um novo código.</p>';
        html+='<p>'+benefits+'</p><p>'+launch+'</p>'+action('create','Gerar Pix de '+escape(price));
      }else{html+='<p>As contribuições estão fechadas no momento.</p>'+action('refresh','Atualizar situação');}
      // Preserve focus and selected Pix text during identical status polls.
      if(lastMarkup!==html){
        const hadFocus=checkout.contains(document.activeElement);
        checkout.innerHTML=html;
        lastMarkup=html;
        if(hadFocus)checkout.querySelector('h2')?.focus({preventScroll:true});
      }
      checkout.querySelectorAll('button').forEach(b=>{b.disabled=busy&&b.dataset.betaAction!=='copy';});
    }
    function schedule(){
      clearTimeout(timer);
      if(shown()&&!failure&&['creating','pending'].includes(order?.status))timer=setTimeout(()=>load(),5000);
    }
    async function load(post=false){
      if(!shown()||busy||creating)return;
      if(post&&!canCreate())return;
      const gen=generation,id=identity();if(!id)return;
      busy=true;failure='';if(post)creating=true;clearTimeout(timer);render();
      try{
        const data=post?await client.api(endpoint+'/order',{characterId:id}):await client.api(endpoint);
        if(gen!==generation||identity()!==id)return;
        if(!data||(!post&&typeof data.enabled!=='boolean')||(post&&!data.order))throw Error('Invalid checkout response');
        if(!post&&data.enabled&&(!data.order||data.order.status==='expired')&&!validPrice(data.amountCents))throw Error('Invalid offer amount');
        if(!post)offer=data;
        if(data.order&&data.order.characterId!==id)throw Error('Character changed');
        const before=order?.status;order=data.order||null;
        if(order?.status==='delivered'&&before!==order.status)void client.read(true).catch(()=>{});
      }catch(error){if(gen===generation){
        details=true;
        failure=error.status===401||error.code==='session_expired'
          ?'Entre novamente no jogo e consulte seu pedido.'
          :post
            ?'A resposta do Pix não chegou. Atualize a situação para recuperar a cobrança antes de tentar gerar outra.'
            :'O serviço de pagamento não respondeu. Atualize a situação para tentar de novo.';
      }}
      finally{
        if(post)creating=false;
        if(gen===generation){busy=false;render();schedule();}
        else if(post&&shown())void load();
      }
    }
    function resume(){if(shown())void load();else clearTimeout(timer);}
    function hide(){generation++;busy=false;clearTimeout(timer);}
    trigger.addEventListener('click',()=>{
      if(dialog.open||disposed)return;
      details=false;failure='';offer=null;order=null;generation++;
      if(!poster.hasAttribute('src'))poster.src=poster.dataset.src;
      releaseKeys?.();dialog.showModal();trigger.setAttribute('aria-expanded','true');render();void load();
    });
    donate.addEventListener('click',()=>{
      if(donate.disabled)return;
      details=true;
      void load(true);
      checkout.querySelector('h2')?.focus({preventScroll:true});
    });
    checkout.addEventListener('click',async event=>{
      const button=event.target.closest('[data-beta-action]');if(!button||button.disabled)return;
      if(button.dataset.betaAction==='refresh'){await load();return;}
      if(button.dataset.betaAction==='create'){await load(true);return;}
      if(button.dataset.betaAction==='copy'&&order?.qrCode){
        try{await navigator.clipboard.writeText(order.qrCode);status.textContent='Código Pix copiado.';}
        catch{const input=checkout.querySelector('textarea');input?.focus();input?.select();status.textContent='Código selecionado. Use a opção Copiar do dispositivo.';}
      }
    });
    dialog.addEventListener('keydown',event=>event.stopPropagation());
    dialog.querySelector('.beta-close').addEventListener('click',()=>dialog.close());
    dialog.addEventListener('close',()=>{hide();trigger.setAttribute('aria-expanded','false');trigger.focus({preventScroll:true});});
    document.addEventListener('visibilitychange',resume);window.addEventListener('focus',resume);window.addEventListener('pageshow',resume);
    return {suspend:hide,dispose(){disposed=true;hide();window.removeEventListener('focus',resume);window.removeEventListener('pageshow',resume);document.removeEventListener('visibilitychange',resume);dialog.remove();trigger.remove();}};
  }
  function createGameRefresh(client,{hidden,now=()=>Date.now(),onError}){
    let flight=null,visibilityPending=false,disposed=false;
    let lastRead=-Infinity,lastFull=-Infinity,lastRenew=now();
    const hunting=()=>Boolean(client.data?.online.battle?.area);
    const realtime=()=>{
      const online=client.data?.online,battle=online?.battle,duel=online?.duel?.arena,valley=online?.godValley;
      return !!(client.controlled&&battle&&((battle.duelInstanceId&&duel?.id===battle.duelInstanceId&&duel.phase==='active')
        ||(battle.godValleyInstanceId&&valley?.arena?.id===battle.godValleyInstanceId&&valley.event?.status==='active')));
    };
    async function refresh(transition){
      const at=now(),background=hidden();
      if(background){
        if(client.controlled&&hunting()&&(transition||at-lastRenew>=30000)){
          lastRenew=at;
          await client.renew(true);
        }
        return;
      }
      if(transition){
        const needsSnapshot=client.available;
        if(!needsSnapshot){lastRead=lastFull=at;await client.read(true);}
        await client.renew(false);
        lastRenew=now();
        if(needsSnapshot){lastRead=lastFull=now();await client.read(true);}
        return;
      }
      if(at-lastRenew>=30000&&client.available){
        lastRenew=at;
        await client.renew(false);
      }
      const pvp=realtime(),period=pvp?100:client.data?.online.battle&&client.controlled?750:3000;
      if(at-lastRead<period)return;
      lastRead=at;
      // Active arenas use frames; their reader already escalates to full state
      // when a server version/reset changes. Periodic inventory reads must not
      // interrupt the short movement lease or contend with combat commands.
      const full=!client.available||!client.readFrame||!pvp&&at-lastFull>=(client.data?.online.sync?.protocol===2&&hunting()?10000:3000);
      if(full)lastFull=at;
      await (full?client.read(true):client.readFrame());
    }
    function run(){
      if(disposed||flight)return flight;
      if(client.busy&&!hidden()&&!realtime())return;
      flight=(async()=>{
        do{
          const transition=visibilityPending;
          visibilityPending=false;
          try{await refresh(transition);}catch(error){if(!hidden()&&!disposed)onError(error);}
        }while(visibilityPending&&!disposed);
      })().finally(()=>{flight=null;});
      return flight;
    }
    return {poll:run,interval:()=>realtime()?50:250,visibilityChanged(){visibilityPending=true;return run();},dispose(){disposed=true;}};
  }

  function mount(client, hooks) {
    const $ = (id) => document.getElementById(id);
    const frameMeter=createFrameMeter(),meter=document.createElement('div');
    meter.id='onlinePerformance';meter.setAttribute('aria-label','Conexão e desempenho');
    const ping=document.createElement('strong'),stats=document.createElement('span');
    meter.append(ping,stats);(document.getElementById('app')||document.body).append(meter);
    const profile = document.querySelector?.('.topbar.nautical-profile');
    const betaMode=document.documentElement?.dataset?.betaSupporter;
    const offers=profile&&mountOfferDock(profile,[$('mainMenu'), meter, $('targetHud'), $('huntXpTracker'), $('floatingChat'), $('hudUtilities'), $('chatCornerToggle'), $('floatingExpedition'), $('journeyToggle'), document.querySelector('.map-label'), document.querySelector('.action-panel')]);
    const disposeReferrals=offers&&mountReferrals(offers.dock,hooks.releaseKeys,client);
    const dailyLogin=offers&&root.MareDailyLoginUI?.mount(offers.dock,hooks.releaseKeys,client);
    const chronicles=root.MareChroniclesUI?.mount(client,hooks);
    const attachBeta=()=>offers&&mountBetaAnnouncement(offers.dock,hooks.releaseKeys,client);
    let beta,disposed=false;
    if(betaMode==='eligible')client.api('/v1/beta-supporter').then(offer=>{if((offer?.enabled||offer?.order)&&!disposed)beta=attachBeta();}).catch(()=>{if(!disposed)beta=attachBeta();});
    else if(betaMode!=='0')beta=attachBeta();
    root.addEventListener('pagehide',event=>{
      if(event.persisted){beta?.suspend();return;}
      disposed=true;
      beta?.dispose();
      disposeReferrals?.();
      dailyLogin?.dispose();
      chronicles?.dispose();
      offers?.dispose();
    });
    let channelLabel;
    function renderChannel(){
      const channel=client.available && (!hooks.inLobby || hooks.inLobby()) && client.data?.online?.lobby?.channel;
      if(!channel){
        if(channelLabel && !channelLabel.hidden)channelLabel.hidden=true;
        return;
      }
      if(!channelLabel){
        channelLabel=document.createElement(hooks.openLobbyChannels?'button':'span');
        channelLabel.id='lobbyChannel';
        if(hooks.openLobbyChannels){
          channelLabel.type='button';
          channelLabel.onclick=hooks.openLobbyChannels;
          channelLabel.setAttribute('aria-haspopup','dialog');
        }
        meter.append(channelLabel);
      }
      const label='Canal '+channel.id;
      if(channelLabel.textContent!==label)channelLabel.textContent=label;
      const hint=label+' · '+channel.occupancy+'/'+channel.capacity+(hooks.openLobbyChannels?' · Escolher canal':'');
      if(channelLabel.title!==hint){
        channelLabel.title=hint;
        channelLabel.setAttribute('aria-label',hint);
      }
      if(channelLabel.hidden)channelLabel.hidden=false;
    }
    function renderPerformance(){
      renderChannel();
      const sample=client.network||{},stale=!client.available||!Number.isFinite(sample.ageMs)||sample.ageMs>5000;
      const rtt=!document.hidden&&!stale?Math.round(sample.rttMs):'—';
      ping.textContent=rtt+' ms';
      const format=value=>Number.isFinite(value)?Math.round(value)+' ms':'—';
      ping.title='Resposta HTTP: '+format(sample.rttMs)+' · Até os cabeçalhos: '+format(sample.headersMs)
        +' · Servidor: '+format(sample.serverMs)+' · Corpo e leitura: '+format(sample.bodyMs)
        +' · Defasagem da simulação: '+format(sample.simulationAgeMs);
      stats.textContent=(document.hidden?'—':frameMeter.sample().fps??'—')+' FPS';
      meter.setAttribute('aria-label',ping.textContent+' · '+stats.textContent);
      meter.dataset.stale=String(stale);
    }
    renderPerformance();
    const performanceTimer=setInterval(()=>{if(!document.hidden)renderPerformance();},1000);
    const resetPerformance=()=>{frameMeter.reset();renderPerformance();};
    document.addEventListener('visibilitychange',resetPerformance);
    let lastContent, panel = null,
      section = null,
      error = "",
      reading = false,
      redirecting = false;
    const redirectToLogin = () => {
      if (redirecting) return;
      redirecting = true;
      location.replace("/online/");
    };
    const button = (text, action, disabled = false, extra = "") =>
      `<button type="button" class="dialog-button" data-online-action="${action}" ${disabled ? "disabled" : ""} ${extra}>${text}</button>`;
    const locked = () =>
      !client.available ||
      !client.controlled ||
      client.busy ||
      !!client.pending;
    const message = (e) => {
      const next=errors[e.code]||root.GameDuel?.errors?.[e.code]||(!client.available?"Conexão interrompida. Aguardando reconexão.":"Não foi possível concluir a ação. Tente novamente.");
      if(next!==error)hooks.message(next);
      error=next;
      render();
    };
    const run = async (fn) => {
      try {
        error = "";
        await fn();
      } catch (e) {
        message(e);
      } finally {
        render();
      }
    };
    function content() {
      const d = client.data,
        o = d?.online;
      if (!o) return "<p>Conferindo sua sessão…</p>";
      const head = `<p class="online-state-note">${client.available ? (client.controlled ? "Personagem sob seu controle." : "Outra aba pode estar controlando este personagem.") : "Conexão interrompida. As ações estão pausadas."}</p>${error ? `<p role="alert">${escape(error)}</p>` : ""}${!client.controlled ? button("Assumir controle", "control", client.busy) : ""}`;
      if (["inventory", "shop"].includes(panel)) {
        const inventory = o.inventory,
          catalog = o.itemCatalog;
        return (
          head +
          `<p>Ouro: <strong>${escape(o.state.gold)}</strong></p><div class="online-item-list">` +
          catalog
            .map((item) => {
              const quantity =
                  inventory.items.find((i) => i.itemId === item.itemId)
                    ?.quantity ?? 0,
                equipped = Object.values(inventory.equipped).includes(
                  item.itemId,
                );
              return `<article class="online-item"><h3>${escape(item.name)}</h3><p>Na mochila: ${quantity}${equipped ? " · Equipado" : ""}</p><p>Compra ${escape(item.buyPrice)} · Venda ${escape(item.sellPrice)} ouro</p><div>${button("Comprar 1", "inventory.buy", locked(), `data-item="${item.itemId}"`)}${button("Vender 1", "inventory.sell", locked() || quantity < 1, `data-item="${item.itemId}"`)}${item.slot === "material" ? "" : button(equipped ? "Desequipar" : "Equipar", equipped ? "equipment.unequip" : "equipment.equip", locked() || quantity < 1, `data-item="${item.itemId}" data-slot="${item.slot}"`)}</div></article>`;
            })
            .join("") +
          "</div>"
        );
      }
      if (["character", "myprofile"].includes(panel)) {
        if (section && section !== "status")
          return (
            head +
            "<p>Este recurso ainda não está disponível no modo online.</p>"
          );
        return (
          head +
          `<h3>${escape(d.character.name)} · Nível ${o.state.level}</h3><p>XP total ${escape(o.state.experience)} · Ouro ${escape(o.state.gold)}</p><p>Pontos disponíveis: <strong>${o.attributes.available}</strong></p><form id="online-attributes">` +
          attrs
            .map(
              (a, i) =>
                `<label>${names[i]} · investidos ${o.attributes.allocated[a]}<input name="${a}" type="number" min="0" max="${o.attributes.available}" step="1" value="0" ${locked() ? "disabled" : ""}></label>`,
            )
            .join("") +
          `<button class="dialog-button" ${locked() ? "disabled" : ""}>Confirmar distribuição</button></form><p>A distribuição vale para o próximo encontro.</p>`
        );
      }
      if (["modes", "map", "hunt", "contracts"].includes(panel)) {
        if(o.battle)return head+'<p>Explore as ilhas pelo mapa e use a caçada na HUD. Os contratos serão integrados em outra etapa.</p>';
        const h = o.hunt,
          c = o.combat;
        return (
          head +
          `<h3>Ronda do cais</h3><p>${escape({ locked: "Inicie sua jornada para liberar a ronda.", available: "Ronda disponível: 30 segundos, 20 XP e 8 ouro.", active: "Ronda em andamento. O servidor está contando o prazo.", ready: "Ronda concluída. A recompensa está disponível.", claimed: "Recompensa da ronda recebida." }[h.status])}</p>` +
          (!o.journey.started
            ? button("Iniciar jornada", "journey.begin", locked())
            : "") +
          (h.status === "available"
            ? button("Iniciar ronda", "hunt.begin", locked())
            : h.status === "ready"
              ? button("Receber recompensa", "hunt.claim", locked())
              : "") +
          `<h3>Saqueador do cais</h3><p>${escape({ locked: "Conclua a ronda para liberar o encontro.", available: "Encontro disponível.", active: "Combate em andamento.", won: "Vitória confirmada. Receba seu prêmio.", lost: "Derrota registrada. Aguarde o descanso para tentar novamente.", claimed: "Prêmio recebido. Aguarde o descanso para um novo encontro." }[c.status])}</p>` +
          (c.canBegin
            ? button("Enfrentar saqueador", "combat.begin", locked())
            : "") +
          (c.status === "active"
            ? button("Voltar ao combate", "view-combat") +
              button("Atacar", "combat.attack", locked() || !c.attackReady)
            : "") +
          (c.status === "won"
            ? button("Receber prêmio", "combat.claim", locked())
            : "") +
          button("Atualizar", "refresh", client.busy)
        );
      }
      if (panel === "settings")
        return (
          head +
          button("Atualizar progresso", "refresh", client.busy) +
          button("Sair da conta", "logout", client.busy) +
          "<p>Os dados confirmados pelo servidor permanecem salvos.</p>"
        );
      if (panel === "help")
        return (
          head +
          "<p>Use as setas ou clique no chão para caminhar. Use os NPCs e menus para abrir caçadas, inventário, mercador e personagem. As ações confirmadas permanecem salvas no servidor.</p><p>Presença de outros jogadores, habilidades, frutas e mapas adicionais ainda estão em desenvolvimento.</p>"
        );
      return (
        head + "<p>Este recurso ainda não está disponível no modo online.</p>"
      );
    }
    function render() {
      if (!panel) return;
      $("dialogTitle").textContent = labels[panel] || "Em preparação";
      const next = content();
      if (next !== lastContent) {
        $("dialogBody").innerHTML = next;
        lastContent = next;
      }
    }
    function open(name, tab = null) {
      lastContent = undefined;
      panel = name;
      section = tab;
      render();
    }
    async function action(action, el) {
      if (action === "refresh") return client.read();
      if (action === "control") {
        if (
          !confirm(
            "Assumir o controle neste dispositivo? O controle anterior será encerrado.",
          )
        )
          return;
        return client.acquire(true);
      }
      if (action === "logout") {
        await client.logout();
        redirectToLogin();
        return;
      }
      if (action === "view-combat") {
        hooks.combat();
        hooks.close();
        return;
      }
      let payload = {};
      if (action.startsWith("inventory."))
        payload = { itemId: el.dataset.item, quantity: 1 };
      if (action === "equipment.equip") payload = { itemId: el.dataset.item };
      if (action === "equipment.unequip") payload = { slot: el.dataset.slot };
      if (
        [
          "inventory.buy",
          "inventory.sell",
          "equipment.equip",
          "equipment.unequip",
        ].includes(action) &&
        !confirm("Confirmar esta alteração no personagem?")
      )
        return;
      await client.command(action, payload);
      if (action === "combat.begin") {
        hooks.combat();
        hooks.close();
      }
    }
    document.addEventListener(
      "click",
      (event) => {
        const b = event.target.closest("[data-online-action]");
        if (b) {
          event.preventDefault();
          event.stopImmediatePropagation();
          void run(() => action(b.dataset.onlineAction, b));
          return;
        }
        if (client.data?.online.originalInventory && event.target.closest("#usePotion,#useManaPotion"))return;
        if (client.data?.online.battle && event.target.closest('#skill1,#skill2'))return;
        if (client.data?.online.haki && event.target.closest('#hakiKing'))return;
        if (client.data?.online.fruits && event.target.closest('#skill3,#zoanTransform'))return;
        if(client.data?.online.profile&&event.target.closest('#changePath'))return;
        if (
          event.target.closest(
            "#skill1,#skill2,#skill3,#usePotion,#useManaPotion,#zoanTransform,#hakiKing,#changePath",
          )
        ) {
          event.preventDefault();
          event.stopImmediatePropagation();
          hooks.message(
            "Este recurso ainda não está disponível no modo online.",
          );
        }
      },
      true,
    );
    document.addEventListener(
      "submit",
      (event) => {
        if (event.target.id !== "online-attributes") return;
        event.preventDefault();
        event.stopImmediatePropagation();
        const allocation = Object.fromEntries(
          attrs.map((k) => [k, Number(event.target.elements[k].value)]),
        );
        if (
          !confirm(
            "Investir estes pontos? A distribuição é permanente nesta etapa.",
          )
        )
          return;
        void run(() => client.command("attributes.allocate", { allocation }));
      },
      true,
    );
    client.subscribe(() => {
      hooks.sync();
      if(client.available&&error==="Conexão interrompida. Aguardando reconexão.")error="";
      const recoveredError=client.takeRecoveryError?.();
      if(recoveredError)message(recoveredError);
      renderChannel();
      if (!client.data) redirectToLogin();
      render();
    });
    const refresh=createGameRefresh(client,{hidden:()=>document.hidden,onError:message});
    let poll;
    function scheduleRefresh(){
      clearTimeout(poll);
      if(redirecting)return;
      poll=setTimeout(()=>{
        void refresh.poll();
        scheduleRefresh();
      },document.hidden?30000:refresh.interval());
    }
    scheduleRefresh();
    const resumePresence=()=>{
      if(!redirecting)void refresh.visibilityChanged();
      scheduleRefresh();
    };
    const restorePresence=event=>{if(event.persisted)resumePresence();};
    document.addEventListener('visibilitychange',resumePresence);
    root.addEventListener('pageshow',restorePresence);
    root.addEventListener('pagehide',event=>{
      if(event.persisted)return;
      refresh.dispose();
      clearInterval(performanceTimer);
      clearTimeout(poll);
      meter.remove();
      document.removeEventListener('visibilitychange',resetPerformance);
      document.removeEventListener('visibilitychange',resumePresence);
      root.removeEventListener('pageshow',restorePresence);
    });
    return {
      frame:t=>{if(!document.hidden)frameMeter.frame(t);},
      open,
      render,
      close() {
        panel = null;
      },
      error: message,
      run,
    };
  }
  function chroniclesPeers(online,selfId){
    const snapshot=online?.chronicles,encounter=snapshot?.encounter,id=online?.battle?.chroniclesInstanceId;
    if(!id||encounter?.id!==id)return [];
    const members=new Set((encounter.members||[]).map(member=>member.id));
    return (snapshot.players||snapshot.peers||[]).filter(peer=>peer.id!==selfId&&members.has(peer.id)&&peer.connected&&peer.instanceId===id&&peer.world?.mapId==='santuario-poneglyphs').slice(0,3);
  }
  function godValleyPresentation(online,selfId,factionId){
    const arena=online?.godValley?.arena,id=online?.battle?.godValleyInstanceId;
    if(!arena||!id||arena.id!==id)return null;
    const capacity=Math.min(20,Math.max(1,Number(online.godValley.policy?.maxParticipants)||20));
    const peers=(online.godValley.peers||[]).filter(p=>p.id!==selfId&&p.connected&&p.instanceId===id&&p.world?.mapId==='good-valley').slice(0,capacity-1);
    const now=Date.parse(online.godValley.serverNow)||0;
    const targets=peers.filter(p=>p.factionId!==factionId&&p.hp>0&&!(p.protectedUntil>now)).map(p=>({id:p.id,name:p.name,level:p.level,classId:p.classId,factionId:p.factionId,source:'god-valley',type:'player',alive:true,hp:p.hp,maxHP:p.maxHp,x:p.world.position.x,y:p.world.position.y,visualHeight:96,visualWidth:48}));
    return {instanceId:id,limit:capacity,peers,targets};
  }
  root.MareOnlineGameUI = { project, derived, mount, worldPosition, createWorldPresentation, createPeerAttackPresentation, createPeerFruitPresentation, advancedFruitHistory, createImpactTimeline, onlineKind, stepOnlineProjectile, sameOnlineStrike, battlePresentationEvents, createOnlineImpactClock, onlineImpactTime, recordedProjectiles, attackVisualTiming, createGameRefresh, createFrameMeter, stepMonsterVisual, fruitView, fruitTimeline, fruitCastPose, fruitPoseGraceMs, chroniclesPeers, godValleyPresentation, message:e=>labels[e.code]||"Não foi possível concluir. Confira a sessão e tente novamente." };
  if (typeof module !== "undefined") module.exports = { project, derived, worldPosition, createWorldPresentation, createPeerAttackPresentation, createPeerFruitPresentation, advancedFruitHistory, createImpactTimeline, onlineKind, stepOnlineProjectile, sameOnlineStrike, battlePresentationEvents, createOnlineImpactClock, onlineImpactTime, recordedProjectiles, attackVisualTiming, createGameRefresh, createFrameMeter, stepMonsterVisual, fruitView, fruitTimeline, fruitCastPose, fruitPoseGraceMs, chroniclesPeers, godValleyPresentation };
})(globalThis);
