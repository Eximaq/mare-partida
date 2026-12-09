/* Optional scenery is requested only after a playable frame. A failed download
 * never participates in map/character readiness or gameplay. */
'use strict';
((root)=>{
 const scriptBase=root.document?.currentScript?.src;
 const modules=['world-environment-data.js','world-environment.js','world-ambient-actors.js','world-actor-expression.js','world-ambient-audio.js'];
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
     const load=async name=>{
      const url=new URL(name,base);if(revision)url.searchParams.set('v',revision);
      if(complete.has(url.href))return;
      await loadScript(url.href);complete.add(url.href);
     };
     // Independent actors/audio download together. Only atmosphere needs its
     // data first; a failed optional module does not prevent the others loading.
     const jobs=wanted.filter(name=>name!=='world-environment.js'&&name!=='world-environment-data.js').map(load);
     const data=wanted.includes('world-environment-data.js')?load('world-environment-data.js'):Promise.resolve();
     jobs.push(data.then(()=>wanted.includes('world-environment.js')?load('world-environment.js'):undefined));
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
  let presented=false,disposed=false,environment=null,actors=null,expression=null,audio=null,lastFrame={};
  const retry=()=>{if(presented&&!disposed&&loader.state()==='failed')void loader.request({retry:true});};
  scope.addEventListener?.('online',retry);
  function update(map,dt,frame={}){
   lastFrame=frame;if(!presented||disposed)return;
   environment??=scope.MareWorldEnvironment?.create();
   if(options.actors!==false)actors??=scope.MareAmbientActors?.create({onEvent:event=>audio?.cue(event.kind==='fish-splash'?{...event,kind:'splash'}:event)});
   if(options.actors!==false)expression??=scope.MareWorldActorExpression?.create();
   if(options.audio!==false)audio??=scope.MareWorldAmbientAudio?.create();
   environment?.update(map,dt,frame);const conditions=environment?.conditions();
   if(options.wind!==false)scope.MareAmbientMotion?.setWind?.(conditions||null);
   Object.assign(actorFrame,frame,{environment:conditions,density:conditions?.density??1});
   actors?.update(map,dt,actorFrame);audio?.update(map,dt,actorFrame);
  }
  return {
   presented(){if(!presented&&!disposed){presented=true;void loader.request();}},update,
   conditions:()=>environment?.conditions()||null,actors:()=>actors?.actors()||empty,
   ground(ctx,map,camera,w,h){environment?.ground(ctx,map,camera,w,h);actors?.ground?.(ctx,map,camera,w,h);},
   lighting(ctx,map,camera,w,h){environment?.lighting(ctx,map,camera,w,h);},
   foreground(ctx,map,camera,w,h){environment?.foreground(ctx,map,camera,w,h);actors?.foreground?.(ctx,map,camera,w,h);},
   drawActor(ctx,actor,camera,w,h){actors?.draw(ctx,actor,camera,w,h);},
   drawNPC(ctx,npc,sprite,bounds){return actors?.drawNPC(ctx,npc,sprite,bounds,{time:lastFrame.seconds,reduced:lastFrame.reduced,hero:lastFrame.hero})===true;},
   drawMonster(ctx,monster,seconds,drawOriginal){return expression?expression.draw(ctx,monster,seconds,drawOriginal,{reduced:lastFrame.reduced,hero:lastFrame.hero,environment:environment?.conditions()}):drawOriginal(monster);},
   snapshot:()=>({loading:loader.snapshot(),environment:environment?.snapshot?.(),actors:actors?.snapshot?.(),audio:audio?.snapshot?.()}),
   dispose(){disposed=true;audio?.dispose();actors?.dispose?.();scope.removeEventListener?.('online',retry);if(options.wind!==false)scope.MareAmbientMotion?.setWind?.(null);}
  };
 }
 root.MareWorldDetailLoader={create,createScene};if(typeof module!=='undefined')module.exports=root.MareWorldDetailLoader;
})(globalThis);
