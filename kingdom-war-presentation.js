(function(root,factory){
  const api=factory(root,typeof module==='object'&&module.exports?require('./world-ambient-motion.js'):root.MareAmbientMotion);
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.MareKingdomWarPresentation=api;
})(globalThis,function(root,motion){
  'use strict';
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const alive=a=>a?.hp>0&&Number.isFinite(a.hero?.x)&&Number.isFinite(a.hero?.y);
  let legacySource,legacyStage;
  // Only presentation is buffered. HP, eligibility and combat remain the server's
  // latest snapshot; positions converge to confirmed points without extrapolation.
  function createActors({ui=root.MareOnlineGameUI}={}){
    if(!ui?.createWorldPresentation||!ui?.createPeerAttackPresentation)return null;
    let snapshot=null,received=0,states=new Map();
    return {
      update(next,at,serverNow){
        if(next===snapshot)return;
        if(!next||next.id!==snapshot?.id||next.mapId!==snapshot?.mapId||at-received>2000)states.clear();
        const epoch=Date.parse(next?.serverNow);
        const stamp=Number.isFinite(epoch)?epoch:Number.isFinite(serverNow)?serverNow:0;
        const iso=new Date(stamp).toISOString(),nextStates=new Map();
        for(const actor of next?.actors??[]){
          if(!Number.isFinite(actor.hero?.x)||!Number.isFinite(actor.hero?.y))continue;
          const prior=states.get(actor.id);
          const state=prior&&(prior.actor.hp>0)===(actor.hp>0)?prior:{movement:ui.createWorldPresentation(),attack:ui.createPeerAttackPresentation(),fruit:ui.createPeerFruitPresentation?.()};
          state.actor=actor;
          state.movement.update({mapId:next.mapId,position:{x:actor.hero.x,y:actor.hero.y},
            direction:actor.hero.direction,path:[],speed:0,serverNow:iso,motionUntil:iso},at,{buffered:true});
          const poses=actor.hp>0?(Array.isArray(actor.attackPoses)?actor.attackPoses:actor.pose?[actor.pose]:[]):[];
          state.attack.update(poses,iso,at,actor.impacts);
          state.fruit?.update(actor.hp>0?actor.fruitVisual:null,iso,at);
          nextStates.set(actor.id,state);
        }
        states=nextStates;snapshot=next;received=at;
      },
      sample(at){
        if(!snapshot||at-received>5000)return [];
        return [...states.values()].map(({actor,movement,attack,fruit})=>({...actor,
          hero:{...actor.hero,...movement.sample(at)},pose:actor.hp>0?attack.sample(at):null,
          nextAttack:actor.hp>0?attack.upcoming(at):null,sampledFruit:actor.hp>0?fruit?.sample(at)??null:null,
          talentVisualTime:attack.serverTime?.(at)}));
      }
    };
  }
  function resolve(id){
    if(id==='kingdom-war-bastion')return root.MareKingdomWarArena??null;
    if(id!=='impel-down'||!root.MareImpel)return null;
    const source=root.MareImpel;
    if(legacySource===source)return legacyStage;
    legacySource=source;
    legacyStage={name:'Impel Down',map:source.map,prepare:()=>Promise.resolve(),
      state:()=>source.image?.complete?(source.image.naturalWidth>0?'ready':'failed'):'loading',
      ground:(...args)=>source.ground(...args),props:()=>source.props??[],
      drawProp:(ctx,p)=>source.drawProp(ctx,p),foreground(){}};
    return legacyStage;
  }
  function camera(map,viewport,options={}){
    const width=Math.max(1,viewport.width),height=Math.max(1,viewport.height);
    const fit=Math.min(width/map.width,height/map.height);
    let scale=fit,x=0,y=0,w=map.width,h=map.height;
    if(options.mode==='follow'){
      const actors=(options.actors??[]).filter(alive),self=actors.find(a=>a.id===options.selfId);
      const focus=self?.hero??(actors.length?{x:actors.reduce((n,a)=>n+a.hero.x,0)/actors.length,
        y:actors.reduce((n,a)=>n+a.hero.y,0)/actors.length}:{x:map.width/2,y:map.height/2});
      // Keep a normal 110-unit character at least 35 CSS pixels tall on mobile.
      scale=Math.max(fit,Math.min(2,Math.max(fit*1.55,.32*width/Math.max(1,viewport.cssWidth||width))));
      w=Math.min(map.width,width/scale);h=Math.min(map.height,height/scale);
      x=clamp(focus.x-w/2,0,map.width-w);y=clamp(focus.y-h/2,0,map.height-h);
    }
    return {x,y,width:w,height:h,scale,tx:(width-w*scale)/2-x*scale,ty:(height-h*scale)/2-y*scale};
  }
  function create(options={}){
    const getStage=options.getStage??resolve,pending=new Map(),errors=new Set(),clock=motion.createClock();
    const visibleActors=[];let living=null,lastEnvironmentSeconds=null;
    function state(id){
      const s=getStage(id);
      return !s?'unsupported':errors.has(id)?'failed':s.state?.()??'loading';
    }
    function name(id){const s=getStage(id);return s?.name??s?.map?.name??(id==='impel-down'?'Impel Down':'Arena indisponível');}
    function prepare(id){
      const s=getStage(id);
      if(!s)return Promise.resolve(false);
      if(state(id)==='ready')return Promise.resolve(true);
      if(!pending.has(id))pending.set(id,Promise.resolve().then(()=>s.prepare?.()).then(()=>state(id)==='ready').catch(()=>{errors.add(id);return false;}));
      return pending.get(id);
    }
    function pause(seconds){clock.sample(seconds,true);}
    function draw(ctx,arena,seconds,view={}){
      const width=Math.max(1,view.width||ctx.canvas.width),height=Math.max(1,view.height||ctx.canvas.height);
      ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,width,height);ctx.fillStyle='#15313a';ctx.fillRect(0,0,width,height);
      const id=arena?.mapId,s=getStage(id),status=state(id);
      if(status!=='ready'||!s?.map){ctx.restore();return {ready:false,status};}
      const actors=(arena.actors??[]).filter(alive);
      const cam=camera(s.map,{width,height,cssWidth:view.cssWidth},{...view,actors});
      const reduced=view.reduced??!!root.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const hidden=view.hidden??!!root.document?.hidden;
      const secondsAmbient=clock.sample(seconds,!!view.paused||hidden||reduced);
      const dt=lastEnvironmentSeconds===null?0:clamp(secondsAmbient-lastEnvironmentSeconds,0,.1);
      lastEnvironmentSeconds=secondsAmbient;
      living??=root.MareWorldDetailLoader?.createScene({audio:false,actors:false,wind:false});
      living?.update(s.map,dt,{seconds:secondsAmbient,paused:!!view.paused,hidden,reduced,
        combat:true,quality:'low',camera:cam,width:cam.width,height:cam.height,actorCount:actors.length});
      ctx.setTransform(cam.scale,0,0,cam.scale,cam.tx,cam.ty);
      s.ground(ctx,cam,cam.width,cam.height,secondsAmbient,!!view.paused);
      living?.ground(ctx,s.map,cam,cam.width,cam.height);
      const skillLight=root.MareSkillRemakeScene,effectQuality=reduced?'economico':(view.cssWidth||width)<720?'mobile':'desktop';
      if(skillLight){skillLight.begin({frameId:seconds,dtMs:dt*1000,viewport:cam,quality:effectQuality});skillLight.actors(actors,seconds,'war:'+arena.id);view.collectLights?.(actors,seconds);skillLight.draw(ctx,actors.map(a=>({...a.hero,id:a.id,hp:a.hp})),cam);}
      else root.MareSkillRemake?.beginFrame({quality:effectQuality});
      view.drawEffects?.(ctx,'back',actors);
      for(const actor of arena.actors??[])root.MareExtraCombatVfx?.drawPresentation?.(ctx,actor.talentVisual,Number.isFinite(actor.talentVisualTime)?actor.talentVisualTime:seconds*1000,{layer:'back',quality:effectQuality});
      const props=typeof s.props==='function'?s.props():s.props??[];
      const entries=props.map(p=>({base:p.base??p.y+p.h,object:p}));
      for(const actor of actors)entries.push({base:actor.hero.y,actor});
      entries.sort((a,b)=>a.base-b.base);
      const paint=view.drawActor??options.drawActor,paintLabels=view.drawLabels??options.drawLabels;
      visibleActors.length=0;
      for(const e of entries){
        if(e.object)(s.drawProp??s.prop)?.call(s,ctx,e.object,secondsAmbient,!!view.paused);
        else{
          const p=e.actor.hero;
          if(p.x+160>=cam.x&&p.x-160<=cam.x+cam.width&&p.y+32>=cam.y&&p.y-260<=cam.y+cam.height){
            paint?.(ctx,e.actor,cam);if(paintLabels)visibleActors.push(e.actor);
          }
        }
      }
      s.foreground?.(ctx,cam,cam.width,cam.height,secondsAmbient,!!view.paused);
      living?.lighting(ctx,s.map,cam,cam.width,cam.height);
      living?.foreground(ctx,s.map,cam,cam.width,cam.height);
      for(const actor of visibleActors)paintLabels(ctx,actor,cam);
      view.drawEffects?.(ctx,'front',actors);
      for(const actor of arena.actors??[])root.MareExtraCombatVfx?.drawPresentation?.(ctx,actor.talentVisual,Number.isFinite(actor.talentVisualTime)?actor.talentVisualTime:seconds*1000,{layer:'front',quality:effectQuality});
      ctx.restore();living?.presented();return {ready:true,status,cam,actors:actors.length};
    }
    // The UI keeps this controller and its prepared stage when the dialog closes.
    // Release only optional scene resources; the next ready draw can reopen it.
    function dispose(){living?.dispose();living=null;lastEnvironmentSeconds=null;visibleActors.length=0;}
    return {prepare,state,name,draw,pause,dispose};
  }
  return {create,camera,createActors};
});
