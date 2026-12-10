/* Authored, client-only occupational clips. Pixels use one neutral-body scale;
 * pose registration moves the foot, never stretches a crouch or a raised tool. */
'use strict';
((root)=>{
  const scriptBase=typeof document==='undefined'?null:document.currentScript?.src;
  const finite=(v,f=0)=>Number.isFinite(v)?v:f;
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const waterProbes=[[0,0],[-18,0],[18,0],[0,-8],[0,8]];
  // Native Image instances decode once per URL; only two optional revisions are
  // retained here. Active consumers keep their own reference until dispose().
  const sharedAtlases=new Map();
  function sharedImage(url,load){
    let entry=sharedAtlases.get(url);
    if(entry){sharedAtlases.delete(url);sharedAtlases.set(url,entry);return entry;}
    entry={promise:null};
    entry.promise=Promise.resolve().then(()=>load(url)).catch(error=>{if(sharedAtlases.get(url)===entry)sharedAtlases.delete(url);throw error;});
    sharedAtlases.set(url,entry);while(sharedAtlases.size>2)sharedAtlases.delete(sharedAtlases.keys().next().value);
    return entry;
  }
  function seed(value){let h=2166136261;for(const c of String(value))h=Math.imul(h^c.charCodeAt(0),16777619);h=Math.imul(h^(h>>>16),0x85ebca6b);h=Math.imul(h^(h>>>13),0xc2b2ae35);return((h^(h>>>16))>>>0)/4294967296;}
  const point=p=>Array.isArray(p)&&p.length>=2&&Number.isFinite(p[0])&&Number.isFinite(p[1]);
  function compile(data){
    const clips=new Map();
    for(const [id,source]of Object.entries(data?.clips||{})){
      if(!(source.neutralHeight>0)||!Array.isArray(source.frames)||source.frames.length<8||source.frames.length>16)continue;
      let at=0,valid=true;const contactNames=new Set(),frames=source.frames.map(frame=>{
        const r=frame.rect;
        if(!Array.isArray(r)||r.length!==4||!r.every(Number.isFinite)||r[0]<0||r[1]<0||r[2]<=0||r[3]<=0||!point(frame.foot)||!(frame.ms>0)||
          (data.width&&r[0]+r[2]>data.width)||(data.height&&r[1]+r[3]>data.height))valid=false;
        const contacts={};
        for(const [name,p]of Object.entries(frame.contacts||{}))if(point(p)){contacts[name]=p;contactNames.add(name);}
        const result={...frame,contacts,at,duration:clamp(finite(frame.ms,120),16,2000)/1000};at+=result.duration;return result;
      });
      if(!valid)continue;
      const events=(source.events||[]).map((event,i)=>({...event,key:event.id??i,at:frames[event.frame]?.at})).filter(e=>typeof e.kind==='string'&&Number.isInteger(e.frame)&&frames[e.frame]).sort((a,b)=>a.at-b.at);
      const restMin=clamp(finite(source.rest?.[0],2),2,5),restMax=clamp(finite(source.rest?.[1],5),restMin,5);
      clips.set(id,{id,frames,events,contactNames:[...contactNames],duration:at,neutralHeight:source.neutralHeight,idleFrame:clamp(Math.floor(finite(source.idleFrame)),0,frames.length-1),restMin,restMax,needsWater:source.requiresWater===true||id==='fisher'});
    }
    return clips;
  }
  function create(options={}){
    const data=options.data||root.MareAmbientActionData,clips=compile(data),base=options.scriptBase||scriptBase;
    const states=new Map(),onEvent=typeof options.onEvent==='function'?options.onEvent:()=>{};
    let image=options.image||null,status=image?'ready':'idle',pending=null,disposed=false;
    function usable(value){return !!value&&(value.naturalWidth||value.width)>0&&(value.naturalHeight||value.height)>0&&(!data?.width||(value.naturalWidth||value.width)===data.width)&&(!data?.height||(value.naturalHeight||value.height)===data.height);}
    if(image&&!usable(image)){image=null;status='failed';}
    function prepare(config={}){
      if(disposed)return Promise.resolve(false);
      if(status==='ready')return Promise.resolve(true);
      if(status==='failed'&&config.retry===true){status='idle';pending=null;}
      if(pending)return pending;
      if(status==='failed'||!data?.image||!clips.size)return Promise.resolve(false);
      status='loading';let url=data.image;
      if(base){const target=new URL(url,base),version=new URL(base).searchParams.get('v');if(version)target.searchParams.set('v',version);url=target.href;}
      const load=options.loadImage||(src=>new Promise((resolve,reject)=>{
        const ImageClass=options.Image||root.Image;if(typeof ImageClass!=='function'){reject(Error('image unavailable'));return;}
        const result=new ImageClass();result.decoding='async';result.onload=()=>resolve(result);result.onerror=reject;result.src=src;
      }));
      const shared=options.loadImage?null:sharedImage(url,load),loading=shared?shared.promise:Promise.resolve().then(()=>load(url));
      pending=loading.then(value=>{if(disposed)return false;if(!usable(value))throw Error('action atlas dimensions');image=value;status='ready';return true;}).catch(()=>{
        if(shared&&sharedAtlases.get(url)===shared)sharedAtlases.delete(url);
        if(!disposed)status='failed';return false;
      });
      return pending;
    }
    function restFor(state,clip){return clip.restMin+(clip.restMax-clip.restMin)*seed(state.id+':'+state.cycle);}
    function stateFor(id,clip){
      let state=states.get(id);
      if(state?.clip===clip)return state;
      // Only decorative occupants are retained; changing a map clears the pool.
      if(states.size>=128)states.delete(states.keys().next().value);
      const contacts={};for(const name of clip.contactNames)contacts[name]={x:0,y:0,base:0};
      state={id,clip,cycle:0,elapsed:0,active:false,rest:0,contacts,pose:{index:clip.idleFrame,active:false,phase:'rest',frame:clip.frames[clip.idleFrame],scale:1,humanHeight:105}};
      state.rest=options.immediate?0:restFor(state,clip);states.set(id,state);return state;
    }
    function register(state,index,opts){
      const pose=state.pose,clip=state.clip,frame=clip.frames[index],actor=opts.actor||{},humanHeight=clamp(finite(opts.height,finite(actor.h,105)),20,300),scale=humanHeight/clip.neutralHeight;
      const x=finite(actor.x),y=finite(actor.base,finite(actor.y)),direction=actor.flip?-1:1;
      pose.index=index;pose.active=state.active;pose.phase=state.active?(frame.phase||'action'):'rest';pose.frame=frame;pose.scale=scale;pose.humanHeight=humanHeight;pose.x=x;pose.base=y;pose.direction=direction;
      for(const name of clip.contactNames){
        const p=frame.contacts[name]||clip.frames[clip.idleFrame].contacts[name];if(!p)continue;
        const anchor=state.contacts[name];anchor.x=x+(p[0]-frame.foot[0])*scale*direction;anchor.y=y+(p[1]-frame.foot[1])*scale;anchor.base=y;
      }
      return pose;
    }
    function waterValid(opts){
      const target=opts.target,isWater=opts.environment?.waterAt;
      return !!target&&Number.isFinite(target.x)&&Number.isFinite(target.y)&&typeof isWater==='function'&&waterProbes.every(([dx,dy])=>isWater(target.x+dx,target.y+dy));
    }
    function emit(state,event,opts){
      const frame=state.clip.frames[event.frame],pose=register(state,event.frame,opts),anchor=state.contacts[event.contact];
      // A missing registration is an art/data defect, never permission to fake a hit.
      if(event.contact&&!anchor)return;
      const eventPoint=anchor||{x:pose.x,y:pose.base,base:pose.base},target=opts.target;
      let duration=finite(event.duration,0);
      if(!duration&&state.clip.needsWater){const next=state.clip.events.find(e=>e.at>event.at);duration=next?next.at-event.at:Math.max(.3,state.clip.duration-event.at);}
      if(state.clip.needsWater){
        const next=state.clip.events.find(e=>e.at>event.at);
        if(event.kind==='fisher-cast'&&!next)duration=state.clip.duration-event.at+restFor(state,state.clip)+(state.clip.events[0]?.at||0)+.1;
        else if(next&&duration>next.at-event.at)duration=next.at-event.at;
      }
      onEvent({id:state.id+'/'+state.clip.id+'/'+state.cycle+'/'+event.key,kind:event.kind,sourceId:state.id,action:state.clip.id,cycle:state.cycle,event:event.key,x:eventPoint.x,y:eventPoint.y,base:pose.base,direction:pose.direction,scale:pose.scale,humanHeight:pose.humanHeight,anchor,duration,
        ...(state.clip.needsWater?{targetX:target.x,targetY:target.y}:{}),phase:frame.phase||'action'});
    }
    function update(sourceId,clipId,dt,opts={}){
      const clip=clips.get(clipId);if(disposed||status!=='ready'||!image||!clip)return null;
      const state=stateFor(String(sourceId),clip);
      if(opts.reduced){state.active=false;state.elapsed=0;state.rest=restFor(state,clip);return register(state,clip.idleFrame,opts);}
      if(opts.paused||opts.hidden||opts.visible===false)return register(state,state.pose.index,opts);
      if(clip.needsWater&&!waterValid(opts)){state.active=false;state.elapsed=0;return register(state,clip.idleFrame,opts);}
      let delta=clamp(finite(dt),0,.1),from=state.elapsed;
      if(!state.active){
        // A route or a greeting may hold the neutral pose without losing its rest.
        if(opts.allowStart===false)return register(state,clip.idleFrame,opts);
        state.rest-=delta;if(state.rest>0)return register(state,clip.idleFrame,opts);
        delta=-state.rest;state.elapsed=0;from=-Number.EPSILON;state.active=true;state.cycle++;
      }
      state.elapsed=Math.min(clip.duration,state.elapsed+delta);
      for(const event of clip.events)if(event.at>from&&event.at<=state.elapsed)emit(state,event,opts);
      if(state.elapsed>=clip.duration){state.active=false;state.elapsed=0;state.rest=restFor(state,clip);return register(state,clip.idleFrame,opts);}
      let index=0;for(let i=1;i<clip.frames.length&&clip.frames[i].at<=state.elapsed;i++)index=i;
      return register(state,index,opts);
    }
    function draw(ctx,pose,actor){
      if(!image||status!=='ready'||!pose?.frame)return false;
      const f=pose.frame,r=f.rect,s=pose.scale,x=finite(actor?.x,pose.x),y=finite(actor?.base,finite(actor?.y,pose.base)),direction=actor?(actor.flip?-1:1):pose.direction;
      ctx.save();ctx.translate(x,y);ctx.scale(direction,1);ctx.imageSmoothingEnabled=false;
      ctx.drawImage(image,r[0],r[1],r[2],r[3],-f.foot[0]*s,-f.foot[1]*s,r[2]*s,r[3]*s);ctx.restore();return true;
    }
    function dispose(){disposed=true;image=null;status='disposed';pending=null;states.clear();}
    return{prepare,update,draw,dispose,status:()=>status,has:clip=>clips.has(clip),reset:()=>states.clear(),snapshot:()=>({status,sources:states.size,active:[...states.values()].filter(s=>s.active).length})};
  }
  root.MareAmbientActions={create};if(typeof module!=='undefined')module.exports=root.MareAmbientActions;
})(globalThis);
