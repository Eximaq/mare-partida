/* Liga do Coliseu: presentation of an immutable server replay. No combat inputs. */
(function expose(root,factory){
  const api=factory(root);
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.MareColiseuArena=api;
})(globalThis,function(root){
  'use strict';
  const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
  const finite=(value,fallback=0)=>Number.isFinite(value)?value:fallback;
  const direction=value=>({left:'west',right:'east',back:'north',front:'south'})[value]||value||'south';
  const feedback=root.MareCombatFeedback||(typeof module==='object'&&module.exports?require('./combat-feedback.js'):null);
  const talentNotices={energyShield:['shield','ESCUDO DE ENERGIA'],immortal:['status','IMORTAL'],guardianAngel:['status','ANJO GUARDIÃO'],emp:['status','PULSO EMP']};
  const MAP_ID='dressrosa-colosseum';

  function formFor(actor){
    if(!actor.transformed)return null;
    const key=root.MareSpriteCombatV2?.fruits?.[actor.fruitId],entry=root.MareSpriteCombatV2Data?.[key];
    return key&&entry?{key,entry}:null;
  }
  function formScale(key,entry){
    // These are the approved world proportions used by drawUpdatedZoan.
    const base=key==='tori'?104/64:['uma','inu'].includes(key)?74/48:
      key==='neko'?root.MareNeko?.visuals?.worldScale:
      key==='ushi'?root.MareUshi?.visuals?.worldScale:
      key==='wolf'?root.MareWolf?.visuals?.worldScale:
      key==='bison'?(root.MareRankCExpansion?.rules?.bison?.visuals?.worldSize??64)/64:1;
    return finite(base,1)*(entry.world_scale??1);
  }
  function actorAction(actor){
    if(actor.hp<=0)return 'death';
    const pose=actor.pose;if(!pose)return actor.hero.moving?'walk':'idle';
    if(pose.action==='hurt')return 'hurt';
    if(pose.weaponless)return 'attack-unarmed';
    if(pose.skillIndex!=null){
      if(actor.classId==='sword'&&root.MareVisualCompletoRenderer?.skinId?.(actor)==='visual_completo_zoro')
        return ({0:'specialTide',1:'specialHorizon'})[pose.skillIndex]||'attack';
      return 'skill';
    }
    return 'attack';
  }

  function validateReplay(replay){
    if(!replay||replay.mapId!==MAP_ID)throw Error('Mapa do combate indisponível.');
    if(!Number.isFinite(replay.durationMs)||replay.durationMs<0||replay.durationMs>180000||
      !Array.isArray(replay.frames)||!replay.frames.length||replay.frames.length>2000)
      throw Error('Tempo ou quadros do combate inválidos.');
    if(!Array.isArray(replay.actors)||replay.actors.length!==2||new Set(replay.actors.map(a=>a?.id)).size!==2)
      throw Error('Personagens do combate indisponíveis.');
    const ids=new Set(replay.actors.map(a=>a.id));
    let previous=-1;
    for(const frame of replay.frames){
      if(!Number.isFinite(frame.atMs)||frame.atMs<=previous||frame.atMs<0||frame.atMs>replay.durationMs)
        throw Error('Quadros do combate fora de ordem.');
      if(!Array.isArray(frame.actors)||frame.actors.length!==2||new Set(frame.actors.map(a=>a?.id)).size!==2)
        throw Error('Personagens do quadro indisponíveis.');
      for(const actor of frame.actors){
        if(!ids.has(actor?.id)||![actor.hp,actor.maxHP,actor.hero?.x,actor.hero?.y].every(Number.isFinite)||
          actor.maxHP<=0||actor.hp<0||actor.hp>actor.maxHP||actor.hero.x<0||actor.hero.x>3072||actor.hero.y<0||actor.hero.y>2304)
          throw Error('Personagem ou posição do combate inválidos.');
      }
      previous=frame.atMs;
    }
    if(replay.frames[0].atMs!==0||previous!==replay.durationMs)throw Error('Quadros do combate incompletos.');
    return replay;
  }

  function relativeTime(replay,value,fallback){
    if(!Number.isFinite(value))return fallback;
    const epoch=Date.parse(replay.startedAt);
    return Number.isFinite(epoch)&&value>=epoch?value-epoch:value;
  }

  function sampleReplay(replay,requestedMs){
    const time=clamp(finite(requestedMs),0,replay.durationMs),frames=replay.frames;
    let low=0,high=frames.length-1;
    while(low<high){const mid=Math.ceil((low+high)/2);if(frames[mid].atMs<=time)low=mid;else high=mid-1;}
    const a=frames[low],b=frames[Math.min(low+1,frames.length-1)],mix=b.atMs>a.atMs?(time-a.atMs)/(b.atMs-a.atMs):0;
    const actors=a.actors.map(state=>{
      const identity=replay.actors.find(actor=>actor.id===state.id),next=b.actors.find(actor=>actor.id===state.id);
      const hero={...state.hero};
      if(next&&state.hp>0){hero.x+=(next.hero.x-hero.x)*mix;hero.y+=(next.hero.y-hero.y)*mix;}
      let pose=null;
      if(state.pose){
        const start=relativeTime(replay,state.pose.startedAt,a.atMs),duration=state.pose.duration*1000;
        if(Number.isFinite(duration)&&duration>0&&time>=start&&time<start+duration){
          let progress=(time-start)/duration;
          if(Number.isFinite(state.pose.progress)){
            progress=state.pose.progress;
            const following=next?.pose;
            // Collision-timed Zoans pin their hit to the server's actual contact.
            // Interpolate that progress only within the same recorded action.
            if(following&&Number.isFinite(following.progress)&&
              ['startedAt','duration','action','direction'].every(key=>following[key]===state.pose[key])){
              const wrap=state.pose.special&&state.pose.fruitId==='akuma_neko_leopard'&&state.pose.action==='attack'&&following.progress<progress;
              progress+=(following.progress+(wrap?1:0)-progress)*mix;
              if(wrap)progress%=1;
            }
          }
          pose={...state.pose,startedAt:start,progress:clamp(progress,0,.999)};
        }
      }
      let defeatStartedAt=null,defeatProgress=null;
      if(state.hp<=0){
        // Derive the fall from the recorded zero-health interval so seeking or
        // replaying cannot restart it, and a later revival starts a new interval.
        let first=low;
        while(first>0&&frames[first-1].actors.some(actor=>actor.id===state.id&&actor.hp<=0))first--;
        defeatStartedAt=frames[first].atMs;
        defeatProgress=time>=replay.durationMs?1:clamp((time-defeatStartedAt)/900,0,1);
      }
      return {...identity,...state,hero,pose,defeatStartedAt,defeatProgress};
    });
    const events=[];
    // Keep the full critical fade (1.35s); individual effects own their expiry.
    for(let index=low;index>=0&&frames[index].atMs>=time-1500;index--){
      for(const event of frames[index].events||[]){
        const atMs=relativeTime(replay,event.atMs??event.at,frames[index].atMs);
        if(atMs<=time&&atMs>=time-1400)events.push({...event,atMs,frameAtMs:frames[index].atMs,ageMs:time-atMs});
      }
    }
    const complete=time>=replay.durationMs;
    return {elapsedMs:time,durationMs:replay.durationMs,actors,events,complete,result:complete?replay.result:null};
  }

  function cameraFor(map,viewport,actors){
    const width=Math.max(1,finite(viewport.width,1)),height=Math.max(1,finite(viewport.height,1));
    const fit=Math.min(width/map.width,height/map.height);
    const xs=actors.map(a=>a.hero.x),ys=actors.map(a=>a.hero.y);
    // Follow the duel immediately. Distant architecture never dictates the zoom;
    // the safety margin still includes both fighters, nameplates and effects.
    const left=xs.length?Math.min(...xs):map.width/2,right=xs.length?Math.max(...xs):left;
    const top=ys.length?Math.min(...ys):map.height/2,bottom=ys.length?Math.max(...ys):top;
    const frameWidth=Math.max(420,right-left+240),frameHeight=Math.max(360,bottom-top+300);
    const scale=Math.max(fit,Math.min(width/frameWidth,height/frameHeight,1.5*(viewport.pixelRatio||1)));
    const cx=(left+right)/2,cy=(top+bottom)/2-40;
    const w=Math.min(map.width,width/scale),h=Math.min(map.height,height/scale);
    const x=clamp(cx-w/2,0,map.width-w),y=clamp(cy-h/2,0,map.height-h);
    return {x,y,width:w,height:h,scale,tx:(width-w*scale)/2-x*scale,ty:(height-h*scale)/2-y*scale};
  }

  function create(options={}){
    const canvas=options.canvas,ctx=canvas?.getContext?.('2d');
    if(!ctx)throw Error('Canvas do Coliseu indisponível.');
    const document=options.document||root.document;
    const requestFrame=options.requestFrame||root.requestAnimationFrame?.bind(root);
    const cancelFrame=options.cancelFrame||root.cancelAnimationFrame?.bind(root);
    const loadMap=options.loadMap||(()=>root.MareDressrosaColosseum?.load());
    let battle=null,renderer=null,layout=null,doll=null,frameHandle=null,lastTime=null,elapsedMs=0,speed=1,lastSample=null;
    let living=null,environmentMap=null,lastEnvironmentSeconds=null;
    const actorLabels=[];
    const fruitStates=new Map();let fruitClock=-Infinity;
    let ready=false,loading=false,playing=false,error=null,disposed=false,generation=0,ended=false,painted=0,notificationAt=-Infinity;
    const snapshot=()=>({ready,loading,playing,error,elapsedMs,durationMs:battle?.durationMs||0,speed,
      battleId:battle?.id||null,complete:!!battle&&elapsedMs>=battle.durationMs,paintedActors:painted,
      fighters:lastSample?.actors.map(({id,name,factionId,hp,maxHP})=>({id,name,factionId,hp,maxHP}))||[],
      renderer:renderer?.snapshot?.()||null});
    function notify(){options.onState?.(snapshot());}
    function cancel(){if(frameHandle!=null)cancelFrame?.(frameHandle);frameHandle=null;lastTime=null;}
    function request(){if(frameHandle==null&&!disposed&&ready&&playing&&requestFrame)frameHandle=requestFrame(tick);}
    function size(){
      const bounds=canvas.getBoundingClientRect?.(),ratio=clamp(finite(root.devicePixelRatio,1),1,2);
      if(bounds?.width>0&&bounds?.height>0){
        const width=Math.max(1,Math.round(bounds.width*ratio)),height=Math.max(1,Math.round(bounds.height*ratio));
        if(canvas.width!==width)canvas.width=width;
        if(canvas.height!==height)canvas.height=height;
      }
      return {width:canvas.width,height:canvas.height,pixelRatio:ratio};
    }
    function actorPlayer(actor){return {...actor,id:battle.id+':'+actor.id,zoanTransformed:!!actor.transformed,
      preferences:{...actor.preferences,hideHeadgear:!!actor.hideHeadgear}};}
    function paintActor(actor,sample){
      if(options.drawActor)return options.drawActor(ctx,actor,sample)!==false;
      const player=actorPlayer(actor),pose=actor.pose,hero=actor.hero,form=formFor(actor);
      const action=actorAction(actor);
      const facing=direction(pose?.direction||hero.direction),progress=pose?.progress||0;
      const next=battle.frames.find(f=>f.atMs>sample.elapsedMs&&f.atMs<=sample.elapsedMs+700&&f.actors.some(a=>a.id===actor.id&&a.pose));
      const upcoming=next?.actors.find(a=>a.id===actor.id)?.pose;
      const body=(context,x,y)=>{
        if(form){
          const {key,entry}=form,visual={action:pose?(pose.action||(pose.special&&key==='uma'?'special':'attack')):hero.moving?'walk':'idle',
            direction:facing,time:sample.elapsedMs/1000,progress:pose?progress:null,hitRatio:pose?.hitRatio??null,
            scale:formScale(key,entry),height:key==='ryu'?entry.worldHeight:null};
          return !!root.MareSpriteCombatV2.draw(context,key,x,y,visual);
        }
        // A transformed actor must never flash a human fallback while loading.
        if(actor.transformed)return false;
        return !!doll?.drawPeer(context,player,{scene:'hunt',action,direction:facing,time:sample.elapsedMs/1000,
          progress:action==='death'?actor.defeatProgress:pose?progress:null,
          clipStartedAt:action==='death'?actor.defeatStartedAt:pose?.startedAt,
          weaponless:pose?.weaponless,freeHandPower:pose?.weaponless,
          skillIndex:pose?.skillIndex,classId:actor.classId,x,y,upcoming});
      };
      ctx.save();
      if(actor.hp<=0)ctx.globalAlpha=.42;
      const visual=actor.fruitVisual?{...actor.fruitVisual,fruitId:actor.fruitId,now:sample.elapsedMs/1000}:null;
      const shownBody=(c,x,y)=>root.MarePeerFruitArt?.drawBody?root.MarePeerFruitArt.drawBody(c,visual,{...actor,...hero},body,x,y):body(c,x,y);
      const drawn=shownBody(ctx,hero.x,hero.y),height=form?(form.entry.world_header_height||form.entry.worldHeight*(form.entry.world_scale??1)):96;
      if(drawn&&actor.hp>0)root.MareFruitBodyAura?.draw(ctx,actor.fruitId,hero.x,hero.y,sample.elapsedMs/1000,
        clamp(height/96,.65,2.5),shownBody,{reduced:!!root.matchMedia?.('(prefers-reduced-motion: reduce)').matches});
      ctx.restore();
      actorLabels.push({actor,drawn,height});return drawn;
    }
    function paintActorLabel({actor,drawn,height},sample,cam,viewport){
      const hero=actor.hero;
      const scale=cam.scale/viewport.pixelRatio;
      const color=({pirate:'#ff7979',marine:'#7abbff',revolutionary:'#78dca2',government:'#e9e7dc'})[actor.factionId]||'#e4ce96';
      const other=sample.actors.find(a=>a.id!==actor.id),distance=other?Math.abs(hero.x-other.hero.x):Infinity;
      const side=other&&(hero.x!==other.hero.x?hero.x<other.hero.x:sample.actors[0].id===actor.id)?-1:1;
      const labelX=clamp(hero.x+(other&&Math.abs(hero.y-other.hero.y)<160?side*Math.max(0,(160/scale-distance)/2):0),
        -cam.tx/cam.scale+80/scale,(viewport.width-cam.tx)/cam.scale-80/scale);
      const nameY=hero.y-Math.max(110,height)-28;
      // The two authoritative health meters live in the DOM header; duplicating
      // them above sprites obscured the damage and made a close duel unreadable.
      ctx.save();ctx.font='700 '+14/scale+'px "Kaizoku Inter", sans-serif';ctx.textAlign='center';ctx.strokeStyle='#101115';ctx.lineWidth=3/scale;
      ctx.fillStyle=color;ctx.strokeText(actor.name||'Gladiador',labelX,nameY,140/scale);ctx.fillText(actor.name||'Gladiador',labelX,nameY,140/scale);
      if(!drawn||actor.hp<=0){const label=actor.hp<=0?'K.O.':'Carregando aparência';
        ctx.font='700 '+14/scale+'px "Kaizoku Inter", sans-serif';ctx.strokeText(label,hero.x,hero.y-30);ctx.fillText(label,hero.x,hero.y-30);}
      ctx.restore();
    }
    function paintImpacts(sample,cam,viewport){
      const scale=cam.scale/viewport.pixelRatio,labels=[],outcomes=new Map(),paired=new Set(),amounts=new Map();
      const events=sample.events.slice().sort((a,b)=>a.atMs-b.atMs);
      const key=(event,id)=>String(event.frameAtMs??event.atMs)+':'+id;
      for(const event of events)if(['hurt','block'].includes(event.type)){
        const k=key(event,event.targetId||event.id||event.actorId),queue=outcomes.get(k)||[];
        queue.push(event);outcomes.set(k,queue);
      }
      // A hit is recorded by its source and, usually, as hurt by its recipient.
      // Recipient health loss includes defense and the remaining HP at a KO.
      // Pair in order within each captured frame; an unmatched hurt stays visible.
      for(const event of events)if(['damage','hit'].includes(event.type)){
        const received=outcomes.get(key(event,event.targetId||event.id))?.shift();
        if(received){paired.add(received);amounts.set(event,received.type==='block'?0:received.amount);}
      }
      for(const event of events){
        const target=sample.actors.find(a=>a.id===(event.targetId||event.id));
        const origin=sample.actors.find(a=>a.id===event.actorId);
        const recipient=target||origin,location=recipient?.hero;
        if(!location)continue;
        const age=event.ageMs/1000,fade=clamp(1-age/1.1,0,1);
        let type=null;
        if(['damage','hit','hurt'].includes(event.type)){
          if(!paired.has(event))type=recipient.id===sample.actors[0].id?'incoming':event.critical?'critical':'normal';
        }else type=({heal:'heal',energy:'energy',miss:target?'dodge':'miss',dodge:'dodge',block:'block',shield:'shield',status:'status'})[event.type];
        const notice=event.type==='talent'&&Object.hasOwn(talentNotices,event.kind)?talentNotices[event.kind]:null;
        if(notice)type=notice[0];
        if(type&&feedback){
          const descriptor={type,critical:event.critical,amount:amounts.has(event)?amounts.get(event):event.amount,text:notice?.[1]||event.text||event.name,
            x:location.x,y:location.y+14/scale,targetId:recipient.id,continuous:event.continuous,
            eventId:event.seq==null?null:event.actorId+':'+event.seq};
          const label=feedback.enqueue(labels,descriptor);
          if(label)label.life=Math.min(label.life,label.max-age);
        }
        ctx.save();ctx.globalAlpha=fade;ctx.textAlign='center';
        if(['damage','hit'].includes(event.type)&&event.amount>0&&origin){
          const vfx=root.MareCombatVfx,kind=vfx?.classify({source:event.source==='fruit'?'fruit':'class',classId:origin.classId,
            fruitId:event.fruitId||origin.fruitId,skillKey:event.skillKey,category:event.category,damageType:event.damageType});
          if(kind)vfx.draw(ctx,kind,location.x,location.y-50,event.ageMs,{width:70});
        }
        if(event.type==='fruit'&&origin?.transformed&&['akuma_tori_albatroz','akuma_uma_uma','akuma_inu_dachshund'].includes(origin.fruitId))
          root.MareZoanArt?.drawVfx?.(ctx,origin.fruitId,location.x,location.y,
          {time:age,scale:1.6,direction:event.direction||origin.hero.direction});
        ctx.restore();
      }
      const width=viewport.width/viewport.pixelRatio,maxWidth=Math.min(176,(width-36)/2);
      const reducedMotion=!!root.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      for(const label of labels){
        const actor=sample.actors.find(a=>a.id===label.targetId),other=sample.actors.find(a=>a.id!==label.targetId);
        const left=actor.hero.x<other.hero.x||actor.hero.x===other.hero.x&&actor===sample.actors[0];
        const middle=(viewport.width/2-cam.tx)/cam.scale,half=(maxWidth+3)/2/scale;
        const minimum=left?-cam.tx/cam.scale+8/scale:middle+6/scale;
        const maximum=left?middle-6/scale:(viewport.width-cam.tx)/cam.scale-8/scale;
        label.x=clamp(actor.hero.x+(left?-84:84)/scale,minimum+half,maximum-half);
        feedback.draw(ctx,label,{scale,maxWidth,reducedMotion});
      }
    }
    function fruitState(actor,now){
      const current=actor.fruitVisual?.advanced;let cached=fruitStates.get(actor.id);
      if(actor.hp<=0||cached&&cached.fruitId!==actor.fruitId){fruitStates.delete(actor.id);cached=null;}
      if(actor.hp<=0)return null;
      if(current?.rankS){
        cached??={fruitId:actor.fruitId,rankS:{},tailUntil:0};
        Object.assign(cached.rankS,current.rankS);
        for(const job of current.rankS.jobs||[])if(['phoenixDash','phoenixEnergy','phoenixTotem'].includes(job.kind))
          cached.tailUntil=Math.max(cached.tailUntil,finite(job.started)+finite(job.duration)+.5);
        fruitStates.set(actor.id,cached);
      }else if(cached&&now<=cached.tailUntil){
        Object.assign(cached.rankS,{time:now,jobs:[],burns:[]});
      }else {fruitStates.delete(actor.id);cached=null;}
      // RankS stores the brief finishing art in a WeakMap. A stable visual-only
      // shell preserves it across snapshots without retaining any combat jobs.
      return current?{...current,...(cached?{rankS:cached.rankS}:{})}:
        cached?{room:null,jobs:[],trails:[],rankS:cached.rankS}:null;
    }
    function paintFruitEffects(sample,layer){
      const art=root.MareRankA,now=sample.elapsedMs/1000;
      for(const actor of sample.actors){
        if(actor.hp<=0)continue;const state=fruitState(actor,now);
        const enemies=sample.actors.filter(other=>other.id!==actor.id).map(other=>
          ({id:other.id,...other.hero,hp:other.hp,maxHP:other.maxHP,alive:other.hp>0,rankSFreezeUntil:finite(other.rankSFreezeUntil)}));
        // These are the server's visual-only jobs, already shifted to the replay
        // clock. Rendering never calls cast/step or applies a hit a second time.
        if(state)art?.draw?.(ctx,state,now,enemies,layer,actor.hero);
        if(actor.fruitVisual?.effects)root.MarePeerFruitArt?.draw(ctx,{...actor.fruitVisual,fruitId:actor.fruitId,now},{...actor,...actor.hero},enemies,layer);
      }
    }
    function paintTalentEffects(sample,layer,quality){
      for(const actor of sample.actors)root.MareExtraCombatVfx?.drawPresentation?.(ctx,actor.talentVisual,sample.elapsedMs,{layer,quality});
    }
    function draw(){
      if(!ready||!battle||!renderer||disposed)return null;
      const viewport=size(),sample=sampleReplay(battle,elapsedMs);lastSample=sample;
      if(sample.elapsedMs<fruitClock)fruitStates.clear();fruitClock=sample.elapsedMs;
      const cam=cameraFor(layout,viewport,sample.actors);
      const seconds=elapsedMs/1000,dt=lastEnvironmentSeconds===null?0:clamp(seconds-lastEnvironmentSeconds,0,.1);
      lastEnvironmentSeconds=seconds;
      living??=root.MareWorldDetailLoader?.createScene({audio:false,actors:false,wind:false});
      living?.update(environmentMap,dt,{seconds,paused:!playing,hidden:!!document?.hidden,
        reduced:!!root.matchMedia?.('(prefers-reduced-motion: reduce)').matches,combat:true,quality:'low',
        camera:cam,width:cam.width,height:cam.height,actorCount:sample.actors.length});
      ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,viewport.width,viewport.height);
      ctx.fillStyle='#111c21';ctx.fillRect(0,0,viewport.width,viewport.height);
      ctx.setTransform(cam.scale,0,0,cam.scale,cam.tx,cam.ty);
      renderer.ground(ctx,cam,cam.width,cam.height,elapsedMs/1000,!playing);
      living?.ground(ctx,environmentMap,cam,cam.width,cam.height);
      const skillLight=root.MareSkillRemakeScene,reduced=!!root.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const effectQuality=reduced?'economico':viewport.width/(viewport.pixelRatio||1)<720?'mobile':'desktop';
      if(skillLight){skillLight.begin({frameId:sample.elapsedMs,dtMs:dt*1000,viewport:cam,quality:effectQuality});skillLight.actors(sample.actors,sample.elapsedMs/1000,'coliseu:'+battle.id);skillLight.events(sample.events,sample.actors,'coliseu:'+battle.id);skillLight.draw(ctx,sample.actors.map(a=>({...a.hero,id:a.id,hp:a.hp})),cam);}
      else root.MareSkillRemake?.beginFrame({quality:effectQuality});
      paintFruitEffects(sample,'back');paintTalentEffects(sample,'back',effectQuality);
      const entries=(renderer.props?.()||[]).map(prop=>({base:prop.base??prop.y+prop.h,prop}));
      for(const actor of sample.actors)entries.push({base:actor.hero.y,actor});
      entries.sort((a,b)=>a.base-b.base);painted=0;actorLabels.length=0;
      for(const entry of entries){
        if(entry.prop)renderer.prop(ctx,entry.prop,elapsedMs/1000,!playing);
        else if(paintActor(entry.actor,sample))painted++;
      }
      renderer.foreground?.(ctx,cam,cam.width,cam.height,elapsedMs/1000,!playing);
      living?.lighting(ctx,environmentMap,cam,cam.width,cam.height);
      living?.foreground(ctx,environmentMap,cam,cam.width,cam.height);
      for(const label of actorLabels)paintActorLabel(label,sample,cam,viewport);
      paintFruitEffects(sample,'front');paintTalentEffects(sample,'front',effectQuality);
      paintImpacts(sample,cam,viewport);
      ctx.restore();living?.presented();
      return sample;
    }
    function tick(now){
      frameHandle=null;if(disposed||!playing||!ready)return;
      if(document?.hidden){lastTime=null;request();return;}
      if(lastTime!=null)elapsedMs=Math.min(battle.durationMs,elapsedMs+clamp(now-lastTime,0,500)*speed);
      lastTime=now;draw();
      if(elapsedMs>=battle.durationMs){playing=false;lastTime=null;notify();if(!ended){ended=true;options.onEnded?.(snapshot());}return;}
      if(now-notificationAt>=100){notificationAt=now;notify();}
      request();
    }
    async function load(replay){
      if(disposed)throw Error('Visualizador do Coliseu descartado.');
      validateReplay(replay);const token=++generation;
      cancel();playing=false;ready=false;loading=true;error=null;elapsedMs=0;ended=false;painted=0;lastSample=null;
      lastEnvironmentSeconds=null;
      fruitStates.clear();fruitClock=-Infinity;
      renderer?.dispose?.();renderer=null;doll?.retainPeers?.(new Set());
      battle=structuredClone(replay);notify();
      let stage;
      try{
        const bundle=await loadMap();
        if(!bundle?.layout||typeof bundle.createRenderer!=='function')throw Error('Mapa do Coliseu indisponível.');
        if(disposed||generation!==token)return false;
        stage=bundle.createRenderer();await stage.prepare();
        if(disposed||generation!==token){stage.dispose?.();return false;}
        const effectFruits=new Set(),lowerFruits=new Set(),bodyAuras=new Set(battle.actors.map(actor=>actor.fruitId));
        for(const frame of battle.frames)for(const actor of frame.actors)if(actor.fruitId){
          if(actor.fruitVisual?.advanced)effectFruits.add(actor.fruitId);
          if(actor.fruitVisual?.effects)lowerFruits.add(actor.fruitId);
          bodyAuras.add(actor.fruitId);
        }
        // Cosmetic material loading never delays the replay; the renderer keeps its fallback.
        for(const fruitId of bodyAuras)if(root.MareFruitBodyAura?.has?.(fruitId))void root.MareFruitBodyAura.preload?.(fruitId);
        for(const fruitId of effectFruits){
          if(!root.MareRankA?.has?.(fruitId)||!await root.MareRankA.preload(fruitId))
            throw Error('Não foi possível preparar os efeitos da Akuma no Mi.');
          if(disposed||generation!==token){stage.dispose?.();return false;}
        }
        for(const fruitId of lowerFruits){
          await root.MarePeerFruitArt?.preload(fruitId);
          if(disposed||generation!==token){stage.dispose?.();return false;}
        }
        if(!options.drawActor){
          const forms=new Set();
          for(const frame of battle.frames)for(const actor of frame.actors)if(actor.transformed){
            const form=formFor(actor);
            if(!form||!root.MareSpriteCombatV2?.prepare)throw Error('Transformação de Akuma no Mi indisponível.');
            forms.add(form.key);
          }
          for(const key of forms){
            if(!await root.MareSpriteCombatV2.prepare(key))throw Error('Não foi possível preparar a transformação de Akuma no Mi.');
            if(disposed||generation!==token){stage.dispose?.();return false;}
          }
          if(battle.frames.some(frame=>frame.actors.some(actor=>!actor.transformed))){
            if(!root.MarePlayerVisual?.create)throw Error('Aparências dos personagens indisponíveis.');
            doll??=root.MarePlayerVisual.create({onChange:()=>{if(ready&&!playing)draw();}});
            await doll.ready;
          }
          const preparations=[];
          for(const actor of battle.actors){
            const initial=battle.frames[0].actors.find(a=>a.id===actor.id),player=actorPlayer({...actor,...initial,transformed:false});
            const clips=new Map();
            // This is a saved replay: its exact locomotion/attack poses are known
            // before playback. Prepare them now so a short duel or a paused seek
            // cannot hold an idle image while an authoritative attack is shown.
            for(const frame of battle.frames){
              const state=frame.actors.find(a=>a.id===actor.id);if(state.transformed)continue;
              const pose=state.pose,options={action:actorAction({...actor,...state}),
                direction:direction(pose?.direction||state.hero.direction),weaponless:!!pose?.weaponless,
                freeHandPower:!!pose?.weaponless,...(pose?.skillIndex!=null?{skillIndex:pose.skillIndex}:{})};
              const key=[options.action,options.direction,options.weaponless,options.skillIndex??''].join(':');
              if(!clips.has(key))clips.set(key,options);
            }
            for(const clip of clips.values())preparations.push(async()=>{
              const prepared=await doll.prepareVisual?.(player,{...clip,consumer:'shared-lobby'});
              if(!prepared)throw Error('Não foi possível preparar a aparência de '+(actor.name||'um personagem')+'.');
            });
            const hit=root.MareCombatVfx?.classify({source:'class',classId:actor.classId});
            if(hit)root.MareCombatVfx.ready(hit);
          }
          // Poses have independent asset requests. Limit concurrency while
          // keeping every required clip ready before the recorded fight starts.
          let nextPreparation=0,preparationFailed=false;
          await Promise.all(Array.from({length:Math.min(4,preparations.length)},async()=>{
            while(nextPreparation<preparations.length&&!preparationFailed&&!disposed&&generation===token){
              const prepare=preparations[nextPreparation++];
              try{await prepare();}catch(failure){preparationFailed=true;throw failure;}
            }
          }));
        }
        if(disposed||generation!==token){stage.dispose?.();return false;}
        renderer=stage;layout=bundle.layout;environmentMap={...layout,id:MAP_ID};ready=true;loading=false;draw();notify();return true;
      }catch(failure){
        stage?.dispose?.();if(disposed||generation!==token)return false;
        renderer=null;loading=false;error=failure?.message||'Não foi possível carregar o combate.';notify();throw failure;
      }
    }
    function play(){if(!ready||disposed||elapsedMs>=battle.durationMs)return false;playing=true;lastTime=null;notify();request();return true;}
    function pause(){playing=false;cancel();draw();notify();}
    function seek(value){if(!ready||disposed)return;elapsedMs=clamp(finite(value),0,battle.durationMs);lastTime=null;ended=false;draw();notify();}
    function setSpeed(value){if(value!==1&&value!==2)return;speed=value;lastTime=null;notify();}
    function visibility(){lastTime=null;}
    function resize(){draw();}
    const observer=typeof root.ResizeObserver==='function'?new root.ResizeObserver(resize):null;
    observer?.observe(canvas);document?.addEventListener?.('visibilitychange',visibility);
    if(!observer)root.addEventListener?.('resize',resize);
    function dispose(){
      if(disposed)return;disposed=true;generation++;cancel();playing=false;ready=false;loading=false;
      observer?.disconnect();document?.removeEventListener?.('visibilitychange',visibility);root.removeEventListener?.('resize',resize);
      renderer?.dispose?.();renderer=null;doll?.retainPeers?.(new Set());doll?.clearWorldVisual?.();doll=null;battle=null;lastSample=null;
      fruitStates.clear();actorLabels.length=0;living?.dispose();living=null;environmentMap=null;
      ctx.clearRect(0,0,canvas.width,canvas.height);notify();
    }
    return {load,play,pause,seek,setSpeed,dispose,snapshot,draw};
  }

  return {validateReplay,sampleReplay,cameraFor,create};
});
