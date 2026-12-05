(function(root,factory){
  const api=factory(root,typeof module==='object'&&module.exports?require('./world-ambient-motion.js'):root.MareAmbientMotion);
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.MareKingdomWarPresentation=api;
})(globalThis,function(root,motion){
  'use strict';
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const alive=a=>a?.hp>0&&Number.isFinite(a.hero?.x)&&Number.isFinite(a.hero?.y);
  let legacySource,legacyStage;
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
      const secondsAmbient=clock.sample(seconds,!!view.paused);
      ctx.setTransform(cam.scale,0,0,cam.scale,cam.tx,cam.ty);
      s.ground(ctx,cam,cam.width,cam.height,secondsAmbient,!!view.paused);
      const props=typeof s.props==='function'?s.props():s.props??[];
      const entries=props.map(p=>({base:p.base??p.y+p.h,object:p}));
      for(const actor of actors)entries.push({base:actor.hero.y,actor});
      entries.sort((a,b)=>a.base-b.base);
      const paint=view.drawActor??options.drawActor;
      for(const e of entries){
        if(e.object)(s.drawProp??s.prop)?.call(s,ctx,e.object,secondsAmbient,!!view.paused);
        else if(paint){
          const p=e.actor.hero;
          if(p.x+160>=cam.x&&p.x-160<=cam.x+cam.width&&p.y+32>=cam.y&&p.y-260<=cam.y+cam.height)paint(ctx,e.actor,cam);
        }
      }
      s.foreground?.(ctx,cam,cam.width,cam.height,secondsAmbient,!!view.paused);
      ctx.restore();return {ready:true,status,cam,actors:actors.length};
    }
    return {prepare,state,name,draw,pause};
  }
  return {create,camera};
});
