/* One presentation boundary for V6 humans and the existing complete skins.
 * This module reads appearances and combat clocks; it never writes a save,
 * equipment, actor position, damage, cooldown or resurrection timer. */
(function(root){
  'use strict';
  const directions=Object.freeze(['south','north','east','west']);
  const directionOf=value=>({front:'south',back:'north',left:'west',right:'east'})[value]||
    (directions.includes(value)?value:'south');
  const worldConsumers=new Set(['world','world-silhouette','shared-lobby']);
  const nonVisualSlots=new Set(['necklace','ring','belt','charm','akuma_no_mi']);
  const clamp=n=>Math.max(0,Math.min(1,n));
  const cosmeticArt=()=>root.MareCosmeticArt;
  const complete=()=>root.MareVisualCompletoRenderer;
  const appearance=()=>root.MareCharacterAppearance;
  const completePreparations=new WeakMap();
  function prepareComplete(player,options){
    const renderer=complete();
    // Complete skins share a bounded loader with their background class
    // warmup. Queue explicit preparation across all facades, so a full combat
    // plan does not turn temporary loader saturation into failed appearances.
    const task=(completePreparations.get(renderer)||Promise.resolve())
      .then(()=>renderer.prepare(player,options));
    completePreparations.set(renderer,task.catch(()=>{}));
    return task;
  }
  function portraitPlayer(player){
    // Full skins own their authored weapons and must keep their identity.
    if(!player?.equipment?.weapon||complete()?.equipped(player))return player;
    const equipment={...player.equipment};delete equipment.weapon;
    return {...player,equipment};
  }
  function visualCopy(player){
    return {...player,appearance96:{...appearance()?.read(player)||player.appearance96},
      equipment:Object.fromEntries(Object.entries(player.equipment||{}).map(([k,v])=>[k,v&&typeof v==='object'?{...v}:v])),
      preferences:{...player.preferences},paperDollLook:{...player.paperDollLook},
      cosmetics:player.cosmetics?{...player.cosmetics,equipped:{...player.cosmetics.equipped}}:player.cosmetics};
  }
  function identity(player){
    const look=appearance()?.read(player)||player.appearance96||{};
    return JSON.stringify([player.classId,look,
      Object.entries(player.equipment||{}).filter(([slot,item])=>item!=null&&!nonVisualSlots.has(slot))
        .sort(([a],[b])=>a.localeCompare(b)).map(([slot,item])=>[slot,item?.def??item,item?.variant,item?.variantId,item?.appearanceVariant]),
      (player.preferences?.hideHeadgear??player.hideHeadgear)===true,cosmeticArt()?.selection(player)||null,
      !!player.zoanTransformed]);
  }
  const actorId=player=>String(player.characterId??player.id??player.name??'local');
  const gaitStates=new WeakMap();
  function walkPose(actor){return {...(gaitStates.get(actor)?.pose||{moving:false,time:0,phase:0,distance:0,speed:0,stepDistance:0,timestamp:0})};}
  function stepWalk(actor,time,active,{from=null,dt=null,context=null}={}){
    const previous=gaitStates.get(actor);
    if(!Number.isFinite(time)||!Number.isFinite(actor.x)||!Number.isFinite(actor.y))return walkPose(actor);
    if(previous&&time===previous.time&&!from)return walkPose(actor);
    const origin=from||previous,elapsed=dt??(previous?time-previous.time:0);
    const distance=origin?Math.hypot(actor.x-origin.x,actor.y-origin.y):0;
    const moving=!!active&&elapsed>0&&Number.isFinite(elapsed)&&distance>.001&&distance<160&&
      (!previous||previous.context===context)&&(!previous||time>=previous.time);
    const phase=((previous?.pose.phase||0)+(moving?distance/80:0))%1;
    const pose={moving,time:phase,phase,distance:(previous?.pose.distance||0)+(moving?distance:0),
      speed:moving?distance/elapsed:0,stepDistance:moving?distance:0,timestamp:time};
    gaitStates.set(actor,{x:actor.x,y:actor.y,time,context,pose});return {...pose};
  }

  const inventoryBounds=new WeakMap(),fittedBounds=new WeakMap();
  function rasterBounds(pixels,width,height,minAlpha=1){
    let left=width,top=height,right=-1,bottom=-1;
    for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(pixels[(y*width+x)*4+3]>=minAlpha){
      left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=y;
    }
    return right<left?null:{left,top,width:right-left+1,height:bottom-top+1};
  }
  function fitInventoryAvatar(ctx,source,referenceScale=1,{cache=true,zoom=3,footAnchor=null}={}){
    const width=source.width,height=source.height;if(!width||!height)return null;
    const boundsCache=zoom===null?fittedBounds:inventoryBounds;
    let bounds=cache&&boundsCache.get(source);
    if(!bounds){
      bounds=rasterBounds(source.getContext('2d',{willReadFrequently:true}).getImageData(0,0,width,height).data,width,height,zoom===null?16:1);
      if(!bounds)return null;if(cache)boundsCache.set(source,bounds);
    }
    if((zoom!==null&&(!Number.isFinite(zoom)||zoom<=0))||!Number.isFinite(referenceScale)||referenceScale<=0)return null;
    const cw=ctx.canvas.width,ch=ctx.canvas.height,margin=10;if(cw<=margin*2||ch<=margin*2)return null;
    const anchored=footAnchor&&Number.isFinite(footAnchor.x)&&Number.isFinite(footAnchor.y),x=cw/2,y=ch-24;
    const available=(space,extent)=>extent>0?space/extent:Infinity;
    const availableScale=anchored?Math.min(available(x-margin,footAnchor.x-bounds.left),
      available(cw-x-margin,bounds.left+bounds.width-footAnchor.x),available(y-margin,footAnchor.y-bounds.top),
      available(ch-y-margin,bounds.top+bounds.height-footAnchor.y)):
      Math.min((cw-margin*2)/bounds.width,(ch-margin*2)/bounds.height);
    const target=zoom===null?availableScale:referenceScale*zoom,physicalScale=Math.min(target,availableScale);
    if(!(physicalScale>0))return null;
    const dw=bounds.width*physicalScale,dh=bounds.height*physicalScale;
    const dx=anchored?x-(footAnchor.x-bounds.left)*physicalScale:Math.floor((cw-dw)/2);
    const dy=anchored?y-(footAnchor.y-bounds.top)*physicalScale:Math.floor((ch-dh)/2);
    ctx.save();try{
      ctx.imageSmoothingEnabled=false;ctx.clearRect(0,0,cw,ch);
      ctx.drawImage(source,bounds.left,bounds.top,bounds.width,bounds.height,dx,dy,dw,dh);
    }finally{ctx.restore();}
    return {physicalScale,requestedScale:target,multiplier:physicalScale/referenceScale,limited:physicalScale<target,
      bounds,...(anchored?{footAnchor:{x,y}}:{})};
  }

  function create({baseURL=root.location?.href,manifestURL=root.MarePlayerV6Release?.manifestURL||'assets/player-v6/manifest.json',loadImage,
    onChange=()=>{},profile,createCanvas}={}){
    let state='loading',message='',last=null,draws=0,worldRequest=null,worldDrawn=null,prime=null,inventoryPreview=null;
    const entries=new Map(),peers=new Map(),deaths=new Map(),errors=new Map();
    const runtime=root.MarePlayerV6Runtime?.create({baseURL,manifestURL,loadImage,onChange,profile,createCanvas});
    const notify=()=>onChange();
    function report(error,options={}){
      const detail={component:'player-v6',action:options.action,direction:options.direction,message:error?.message||String(error)};
      const key=JSON.stringify(detail);if(!errors.has(key)){errors.set(key,detail);while(errors.size>24)errors.delete(errors.keys().next().value);}
      message='Não foi possível carregar esta aparência. Tente novamente.';return detail;
    }
    function waitForRuntime(){return Promise.resolve(runtime?.ready).then(()=>{
      if(!runtime)throw Error('Compositor V6 indisponível');
      const status=runtime.snapshot?.();if(status?.state==='failed')throw Error(status.error||'Falha ao carregar o compositor V6');
      state='ready';message='';notify();return true;
    }).catch(error=>{state='failed';report(error);notify();return false;});}
    let ready=waitForRuntime();
    function optionsFor(player,options={}){
      return {action:'idle',time:0,progress:null,consumer:'world',...options,direction:directionOf(options.direction),
        cosmeticSelection:cosmeticArt()?.selection(player)||null};
    }
    function poseKey(player,options){return JSON.stringify([identity(player),options.action,options.direction,
      !!options.weaponless,!!options.freeHandPower,options.skillIndex??null,
      complete()?.equipped(player)&&!worldConsumers.has(options.consumer)?'full':'world']);}
    function trimEntries(){
      if(entries.size<=256)return;
      const held=new Set([worldRequest,worldDrawn?.entry,...(prime?.entries||[]),...[...peers.values()].flatMap(p=>[p.requested,p.displayed?.entry])]);
      for(const [key,entry]of entries)if(entries.size>192&&!held.has(entry)&&entry.state!=='loading')entries.delete(key);
    }
    function requestWorldVisual(player,input={},{publish=true,peer=false}={}){
      if(!player||player.zoanTransformed)return null;
      const options=optionsFor(player,input),key=poseKey(player,options);
      let entry=entries.get(key);
      if(!entry){
        entry={key,identity:identity(player),player:visualCopy(player),options,state:'loading',error:null,bundle:null,peer};
        entries.set(key,entry);
        entry.promise=(async()=>{
          if(!await ready)throw Error(message||'Compositor V6 indisponível');
          const skin=complete()?.equipped(entry.player);
          const prepareOptions=skin&&options.action==='death'?{...options,action:'idle',progress:0}:options;
          const success=skin?await prepareComplete(entry.player,{...prepareOptions,consumer:peer?'shared-lobby':options.consumer}):
            await runtime.prepare(entry.player,prepareOptions);
          if(!success)throw Error('Fontes indisponíveis: '+options.action+' / '+options.direction);
          entry.state='ready';entry.preparedAt=Date.now();entry.bundle=true;
          return true;
        })().catch(error=>{entry.state='failed';entry.error=report(error,options);return false;})
          .finally(()=>{notify();trimEntries();});
      }
      if(publish)worldRequest=entry;
      trimEntries();return entry;
    }
    async function prepareVisual(player,options={}){
      if(!player||player.zoanTransformed)return false;
      const entry=requestWorldVisual(player,options,{publish:false,peer:options.consumer==='shared-lobby'});
      return !!(entry&&await entry.promise);
    }
    function preparationFor(player){
      if(player?.zoanTransformed)return {state:'ready',prepared:0,total:0,failed:[],essentialReady:true};
      if(!prime||prime.identity!==identity(player))return null;
      const all=[...prime.entries],failed=all.filter(e=>e.state==='failed'),prepared=all.filter(e=>e.state==='ready').length;
      return {state:all.some(e=>e.state==='loading')?'loading':failed.length?'degraded':'ready',prepared,total:all.length,
        failed:failed.map(e=>({action:e.options.action,direction:e.options.direction,error:e.error})),essentialReady:prepared===all.length};
    }
    function primeWorldVisual(player,{direction='south',actions=[]}={}){
      if(!player||player.zoanTransformed)return {promise:Promise.resolve(true)};
      const signature=JSON.stringify([identity(player),actions]);
      if(prime?.signature===signature)return prime;
      if(complete()?.equipped(player))complete().warmClass?.(player,directionOf(direction));
      const plan={signature,identity:identity(player),entries:new Set()};prime=plan;
      const clips=[{action:'idle'},{action:'walk'},{action:'hurt'},{action:'death'},{action:'attack'},
        {action:'attack-unarmed',weaponless:true,freeHandPower:true},
        ...(complete()?.equipped(player)?[]:[{action:'skill',skillIndex:0},{action:'skill',skillIndex:1},{action:'dodge'},{action:'reload'}]),
        ...actions.map(a=>typeof a==='string'?{action:a}:a)];
      const ordered=[directionOf(direction),...directions.filter(d=>d!==directionOf(direction))];
      for(const d of ordered)for(const clip of clips){
        const entry=requestWorldVisual(player,{...clip,direction:d,consumer:'world'},{publish:false});
        if(entry)plan.entries.add(entry);
      }
      plan.promise=Promise.all([...plan.entries].map(e=>e.promise)).then(results=>results.every(Boolean));
      return plan;
    }
    function combatVisualState(player,options){
      if(player?.zoanTransformed)return 'ready';
      if(!player)return 'loading';
      if(options){
        const entry=requestWorldVisual(player,{...options,consumer:'world'},{publish:false});
        return entry?.state==='failed'?'failed':entry?.state||'loading';
      }
      const status=preparationFor(player);return status?.state==='degraded'?'failed':status?.state||'loading';
    }
    function actionDuration(player,options={}){
      if(complete()?.equipped(player))return options.action==='death'?.9:null;
      const duration=runtime?.getActionMeta?.(player,options)?.durationMs;
      return Number.isFinite(duration)&&duration>0?duration/1000:null;
    }
    function terminalOptions(player,options,id){
      if(!worldConsumers.has(options.consumer))return options;
      const forced=Number.isFinite(player.hp)&&player.hp<=0&&options.action!=='death';
      if(forced)options={...options,action:'death',progress:null};
      if(options.action!=='death'){deaths.delete(id);return options;}
      let clock=deaths.get(id);
      if(!clock){clock={time:options.time,wall:Date.now()};deaths.set(id,clock);}
      const elapsed=Number.isFinite(options.time)&&options.time>=clock.time?options.time-clock.time:(Date.now()-clock.wall)/1000;
      const duration=actionDuration(player,{...options,action:'death'})||.9;
      return {...options,progress:Number.isFinite(options.progress)?clamp(options.progress):clamp(elapsed/duration),weaponless:false,freeHandPower:false};
    }
    function drawComplete(ctx,player,options){
      // The complete-skin renderers use their historical scale unit; callers
      // of this boundary always use a multiplier of the normal world body.
      const converted={...options,scale:options.scale==null?null:options.scale*96/46};
      if(options.action!=='death')return !!complete().draw(ctx,player,converted);
      const p=clamp(options.progress??0),ease=p*p*(3-2*p),sign=['north','west'].includes(options.direction)?-1:1;
      ctx.save();try{
        ctx.translate(options.x||0,options.y||0);ctx.rotate(sign*Math.PI*.47*ease);
        return !!complete().draw(ctx,player,{...converted,action:'idle',time:0,progress:0,x:0,y:0});
      }finally{ctx.restore();}
    }
    function paint(ctx,player,options){
      if(complete()?.equipped(player))return drawComplete(ctx,player,options);
      return !!runtime?.draw(ctx,player,options);
    }
    function markDraw(player,options,entry,held=false){
      draws++;last={renderer:complete()?.equipped(player)?'visual-completo':'player-v6',consumer:options.consumer,
        action:options.action,direction:options.direction,identity:entry.identity,held,source:runtime?.snapshot?.().last||null};
      if(options.consumer==='inventory')inventoryPreview=last;
    }
    function draw(ctx,player,input={}){
      if(!player||player.zoanTransformed)return false;
      const id=actorId(player),options=terminalOptions(player,optionsFor(player,input),id);
      const world=worldConsumers.has(options.consumer);
      if(complete()?.equipped(player)){
        if(options.consumer==='world')complete().warmClass?.(player,options.direction);
        const entry=requestWorldVisual(player,options,{publish:world});
        const drawn=paint(ctx,player,options);
        if(drawn)markDraw(player,options,entry);
        return drawn;
      }
      const entry=requestWorldVisual(player,options,{publish:world});
      if((entry?.state==='ready'||runtime?.canDraw?.(player,options))&&paint(ctx,player,options)){
        if(world&&options.consumer!=='world-silhouette')worldDrawn={id,entry,player:entry.player,options:{...options}};
        markDraw(player,options,entry);return true;
      }
      // Only the already drawn V6 actor can be held across an equipment load.
      // Drafts, social portraits and other actors never inherit that image.
      if(world&&worldDrawn?.id===id&&worldDrawn.entry.state==='ready'){
        const previous=worldDrawn,held={...previous.options,x:options.x,y:options.y,scale:options.scale,consumer:options.consumer};
        if(paint(ctx,previous.player,held)){markDraw(previous.player,held,previous.entry,true);return true;}
      }
      return false;
    }
    function drawPeer(ctx,player,input={}){
      if(!player?.id||player.zoanTransformed)return false;
      const id=actorId(player),options=terminalOptions(player,optionsFor(player,{...input,consumer:'shared-lobby'}),id);
      const entry=requestWorldVisual(player,options,{publish:false,peer:true});
      let peer=peers.get(id);if(!peer){peer={requested:null,displayed:null};peers.set(id,peer);}peer.requested=entry;
      const isSkin=complete()?.equipped(player);
      if((isSkin||entry?.state==='ready'||runtime?.canDraw?.(player,options))&&paint(ctx,player,options)){
        peer.displayed={entry,player:entry.player,options:{...options},skin:!!isSkin};markDraw(player,options,entry);return true;
      }
      const held=peer.displayed;
      if(!isSkin&&held&&!held.skin){
        const previous={...held.options,x:options.x,y:options.y,scale:options.scale};
        if(paint(ctx,held.player,previous)){markDraw(held.player,previous,held.entry,true);return true;}
      }
      return false;
    }
    function retainPeers(ids){for(const id of peers.keys())if(!ids.has(id)){peers.delete(id);deaths.delete(id);}trimEntries();}
    function peerVisual(){return {draws,poses:entries.size,displayed:[...peers].map(([id,p])=>({id,state:p.requested?.state,
      requested:p.requested?.options,exact:p.displayed?.entry===p.requested,renderer:p.displayed?.skin?'visual-completo':'player-v6'}))};}
    function drawWorldPortrait(ctx,player,{consumer='portrait',x=ctx.canvas.width/2,y=ctx.canvas.height-12,
      scale=null,zoom=null,fit=false,worldPose=false,time=0}={}){
      const shown=portraitPlayer(player),options={action:'idle',direction:'south',time,progress:worldPose?null:0,x,y,scale,consumer};
      if(fit||zoom!==null)Object.assign(options,{inventoryPresentation:true,avatarZoom:fit?null:zoom,
        avatarConsumer:consumer,avatarWorldPose:worldPose&&!fit});
      return draw(ctx,shown,options);
    }
    function preview(ctx,player,{action='idle',direction='south',time=0,appearance:look=null,consumer='appearance-preview'}={}){
      const editing=['character-creation','appearance-editor'].includes(consumer);
      const shown=editing?{...player,appearance96:look??player.appearance96,equipment:{},cosmetics:null,zoanTransformed:false}:
        look?{...player,appearance96:look}:player;
      return draw(ctx,shown,{action,direction,time,progress:0,x:ctx.canvas.width/2,y:ctx.canvas.height-24,consumer,preview:true,
        ...(editing?{previewFit:consumer==='character-creation'?'creation':'appearance'}:{inventoryPresentation:true,avatarZoom:null})});
    }
    function clearWorldVisual(){worldRequest=null;worldDrawn=null;prime=null;deaths.clear();trimEntries();}
    function retryWorldVisual(){
      for(const [key,entry]of entries)if(entry.state==='failed')entries.delete(key);
      prime=null;message='';
      if(runtime?.retry?.()){state='loading';ready=waitForRuntime();}
      notify();
    }
    const worldVisual=()=>worldRequest?{key:worldRequest.key,state:worldRequest.state,error:worldRequest.error,
      preparation:prime?preparationFor(prime.entries.values().next().value?.player):null,
      displayed:worldDrawn?{key:worldDrawn.entry.key,action:worldDrawn.options.action,direction:worldDrawn.options.direction,
        exact:worldDrawn.entry===worldRequest,renderer:'player-v6'}:null}:null;
    const snapshot=()=>({enabled:true,state,message,previewMessage:message,renderer:last?.renderer||'player-v6',
      runtime:runtime?.snapshot?.(),worldVisual:worldVisual(),inventoryPreview,lastPose:last,draws,errors:[...errors.values()],
      loading:[...entries.values()].some(e=>e.state==='loading'),prepared:[...entries.values()].filter(e=>e.state==='ready').length});
    return {get ready(){return ready;},draw,drawPeer,retainPeers,peerVisual,drawWorldPortrait,preview,prepareVisual,requestWorldVisual,
      primeWorldVisual,preparationFor,combatVisualState,clearWorldVisual,retryWorldVisual,worldVisual,actionDuration,
      worldReady:player=>combatVisualState(player)==='ready',snapshot,stepWalk,walkPose,
      height:player=>player?.zoanTransformed?null:complete()?.worldHeight?.(player)||runtime?.height(player)||105,
      projectileOrigin:(player,hero,pose={},scale=1)=>player?.zoanTransformed||complete()?.equipped(player)?null:
        runtime?.projectileOrigin(player,hero,pose,scale)||null,
      drawFittedAvatar:(ctx,player,{zoom=3,consumer='inventory'}={})=>drawWorldPortrait(ctx,player,{zoom,consumer}),
      warmWorldVisual:(player,options)=>requestWorldVisual(player,options,{publish:false})};
  }
  const api={create,directionOf,portraitPlayer,fitInventoryAvatar,stepWalk,walkPose};
  root.MarePlayerVisual=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(globalThis);
