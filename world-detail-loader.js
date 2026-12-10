/* Optional scenery is requested only after a playable frame. A failed download
 * never participates in map/character readiness or gameplay. */
'use strict';
((root)=>{
 const scriptBase=root.document?.currentScript?.src;
 const modules=['world-environment-data.js','world-environment.js','world-ambient-actions-data.js','world-ambient-actions.js','world-ambient-actors.js','world-reactions.js','world-actor-expression.js','world-ambient-audio.js'];
 const dependencies={'world-environment.js':['world-environment-data.js'],'world-reactions.js':['world-environment-data.js'],
  'world-ambient-actions.js':['world-ambient-actions-data.js'],'world-ambient-actors.js':['world-ambient-actions.js']};
 const downloaded=new Map();
 function create(options={}){
  const doc=options.document||root.document;
  const base=options.baseURL||scriptBase||doc?.baseURI||'http://localhost/';
  const revision=new URL(base).searchParams.get('v');
  const schedule=options.schedule||(fn=>{
   // Yield through a paint before any work can begin, even on an idle page.
   const afterPaint=()=>root.requestIdleCallback?root.requestIdleCallback(fn,{timeout:900}):root.setTimeout(fn,80);
   if(root.requestAnimationFrame)root.requestAnimationFrame(()=>root.setTimeout(afterPaint,0));else root.setTimeout(afterPaint,0);
  });
  const loadScript=options.loadScript||(url=>{
   if(downloaded.has(url))return downloaded.get(url);
   const promise=new Promise((resolve,reject)=>{
    const script=doc.createElement('script');script.async=true;script.src=url;
    script.onload=()=>resolve();script.onerror=()=>{script.remove();reject(new Error('Detalhe do mundo indisponível.'));};
    (doc.head||doc.documentElement).appendChild(script);
   }).catch(error=>{downloaded.delete(url);throw error;});
   downloaded.set(url,promise);return promise;
  });
  let state='idle',pending=null,error=null;const complete=new Set();
  function request({retry=false}={}){
   if(pending&&!(retry&&state==='failed'))return pending;
   state='scheduled';error=null;
   pending=new Promise(resolve=>schedule(async()=>{
    state='loading';
    try{
     const wanted=options.modules||modules;
     const jobsByName=new Map();
     const load=name=>{
      if(jobsByName.has(name))return jobsByName.get(name);
      const job=(async()=>{
       await Promise.all((dependencies[name]||[]).filter(n=>wanted.includes(n)).map(load));
       const url=new URL(name,base);if(revision)url.searchParams.set('v',revision);
       if(complete.has(url.href))return;
       await loadScript(url.href);complete.add(url.href);
      })();
      jobsByName.set(name,job);return job;
     };
     // Data precedes its consumers; unrelated optional chains remain independent.
     const jobs=wanted.map(load);
     const results=await Promise.allSettled(jobs),failed=results.find(r=>r.status==='rejected');
     if(failed)throw failed.reason;
     state='ready';resolve(true);
    }catch(cause){state='failed';error=cause?.message||'Falha de rede';resolve(false);}
   }));return pending;
  }
  return {request,state:()=>state,snapshot:()=>({state,loaded:complete.size,total:(options.modules||modules).length,error})};
 }
 const empty=Object.freeze([]);
 function createScene(options={}){
  const scope=options.root||root,loader=create(options.loaderOptions),actorFrame={};
  let presented=false,disposed=false,environment=null,actors=null,reactions=null,expression=null,audio=null,lastFrame={};
  const decorations=[];
  const retry=()=>{if(presented&&!disposed&&loader.state()==='failed')void loader.request({retry:true});};
  scope.addEventListener?.('online',retry);
  function update(map,dt,frame={}){
   lastFrame=frame;if(!presented||disposed)return;
   environment??=scope.MareWorldEnvironment?.create();
   if(options.actors!==false)reactions??=scope.MareWorldReactions?.create();
   if(options.actors!==false)actors??=scope.MareAmbientActors?.create({onEvent:event=>{
    // Free fish already draw their water rings in actors.ground().
    if(event.action&&event.kind!=='fish-splash')reactions?.emit(event);
    audio?.cue(event.kind==='fish-splash'?{...event,kind:'splash'}:event);
   }});
   if(options.actors!==false)expression??=scope.MareWorldActorExpression?.create();
   if(options.audio!==false)audio??=scope.MareWorldAmbientAudio?.create();
   environment?.update(map,dt,frame);const conditions=environment?.conditions();
   if(options.wind!==false)scope.MareAmbientMotion?.setWind?.(conditions||null);
   Object.assign(actorFrame,frame,{environment:conditions,density:conditions?.density??1});
   reactions?.update(map,dt,actorFrame);actors?.update(map,dt,actorFrame);audio?.update(map,dt,actorFrame);
   decorations.length=0;
   for(const actor of actors?.actors()||empty)decorations.push(actor);
   for(const effect of reactions?.effects()||empty)decorations.push(effect);
  }
  return {
   presented(){if(!presented&&!disposed){presented=true;void loader.request();}},update,
   conditions:()=>environment?.conditions()||null,actors:()=>decorations,
   ground(ctx,map,camera,w,h){environment?.ground(ctx,map,camera,w,h);actors?.ground?.(ctx,map,camera,w,h);reactions?.ground(ctx,map,camera,w,h);},
   lighting(ctx,map,camera,w,h){environment?.lighting(ctx,map,camera,w,h);reactions?.lighting(ctx,map,camera,w,h);},
   foreground(ctx,map,camera,w,h){environment?.foreground(ctx,map,camera,w,h);actors?.foreground?.(ctx,map,camera,w,h);},
   drawActor(ctx,actor,camera,w,h){return actor.kind==='reaction'?reactions?.draw(ctx,actor,camera,w,h):actors?.draw(ctx,actor,camera,w,h);},
   drawNPC(ctx,npc,sprite,bounds){return actors?.drawNPC(ctx,npc,sprite,bounds,{time:lastFrame.seconds,reduced:lastFrame.reduced,hero:lastFrame.hero})===true;},
   drawMonster(ctx,monster,seconds,drawOriginal){return expression?expression.draw(ctx,monster,seconds,drawOriginal,{reduced:lastFrame.reduced,hero:lastFrame.hero,environment:environment?.conditions()}):drawOriginal(monster);},
   snapshot:()=>({loading:loader.snapshot(),environment:environment?.snapshot?.(),actors:actors?.snapshot?.(),reactions:reactions?.snapshot?.(),audio:audio?.snapshot?.()}),
   dispose(){disposed=true;decorations.length=0;audio?.dispose();actors?.dispose?.();reactions?.dispose?.();scope.removeEventListener?.('online',retry);if(options.wind!==false)scope.MareAmbientMotion?.setWind?.(null);}
  };
 }
 root.MareWorldDetailLoader={create,createScene};if(typeof module!=='undefined')module.exports=root.MareWorldDetailLoader;
})(globalThis);
