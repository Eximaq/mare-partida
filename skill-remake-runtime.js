'use strict';
/* Presentation only. Authoritative clocks, geometry and damage belong to callers.
 * Budgets below are conservative starting limits, not measured device guarantees.
 */
((root)=>{
 const MIB=1024*1024,BUDGETS=Object.freeze({desktop:64*MIB,mobile:32*MIB,economico:16*MIB});
 const LIGHTS=Object.freeze({desktop:8,mobile:4,economico:2}),MAX_DECODES=3;
 const finite=Number.isFinite,clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
 const pair=(v,fallback)=>Array.isArray(v)&&v.length===2&&v.every(finite)?[v[0],v[1]]:fallback;
 const canvas=(w,h)=>{const c=root.document?.createElement?.('canvas')||(typeof root.OffscreenCanvas==='function'?new root.OffscreenCanvas(w,h):null);if(c){c.width=w;c.height=h;}return c;};
 function browserImage(path){
  return new Promise((resolve,reject)=>{
   if(typeof root.Image!=='function'){reject(Error('Image decoder unavailable'));return;}
   const image=new root.Image();image.decoding='async';let done=false;
   const finish=ok=>{if(done)return;done=true;image.onload=image.onerror=null;ok&&image.naturalWidth?resolve(image):reject(Error('Skill atlas unavailable'));};
   image.onload=()=>finish(true);image.onerror=()=>finish(false);image.src=path;
   if(typeof image.decode==='function')image.decode().then(()=>finish(true),()=>finish(false));
  });
 }
 function compileClip(id,value){
  if(!value||typeof value.image!=='string'||!/^([^?#]+)\.webp(?:[?#].*)?$/i.test(value.image)||value.image.length>2048)return null;
  const sheet=pair(value.sheet,null),logical=pair(value.canvas,null),reference=pair(value.referenceCanvas,logical);
  if(!sheet||!logical||!reference||[...sheet,...logical,...reference].some(n=>n<=0||n>16384)||!Array.isArray(value.frames)||!value.frames.length)return null;
  const anchor=pair(value.anchor,[logical[0]/2,logical[1]/2]),frames=[],ends=[0];
  for(const raw of value.frames){
   const durationMs=Number(raw?.durationMs??raw?.duration??value.frameMs??1000/60);
   if(!finite(durationMs)||durationMs<=0)return null;
   const f=raw==null||raw.transparent?{transparent:true,durationMs}:{
    x:Number(raw.x),y:Number(raw.y),w:Number(raw.w),h:Number(raw.h),
    offsetX:Number(raw.offsetX??0),offsetY:Number(raw.offsetY??0),drawW:Number(raw.drawW??raw.w),drawH:Number(raw.drawH??raw.h),durationMs,
   };
   if(!f.transparent&&(![f.x,f.y,f.w,f.h,f.offsetX,f.offsetY,f.drawW,f.drawH].every(finite)||f.x<0||f.y<0||f.w<=0||f.h<=0||f.drawW<=0||f.drawH<=0||f.x+f.w>sheet[0]||f.y+f.h>sheet[1]))return null;
   frames.push(f);ends.push(ends.at(-1)+durationMs);
  }
  const phases={};
  for(const [name,range]of Object.entries(value.phases||{})){
   const start=range.start,end=range.end;
   if(Number.isInteger(start)&&Number.isInteger(end)&&start>=0&&end>start&&end<=frames.length)phases[name]={start,end};
  }
  return {id,image:value.image,sheet,canvas:logical,anchor,referenceCanvas:reference,frames,ends,phases,bytes:sheet[0]*sheet[1]*4,light:value.light,fit:value.fit};
 }
 function sample(clip,options){
  const all={start:0,end:clip.frames.length},mode=options.mode||'once',phases=clip.phases;
  let range=phases[options.phase]||all,t=options.elapsedMs;
  if(t<0)return null;
  const span=r=>clip.ends[r.end]-clip.ends[r.start];
  if(Number.isInteger(options.staticFrame))return clip.frames[clamp(options.staticFrame,range.start,range.end-1)];
  const life=finite(options.durationMs)&&options.durationMs>0?options.durationMs:null;
  if(!options.phase&&mode==='loop'&&phases.sustain){
   const intro=phases.intro,outro=phases.outro,introMs=intro?span(intro):0,outroMs=outro?span(outro):0;
   if(life!==null&&t>=life)return null;
   if(intro&&t<Math.min(introMs,life??Infinity))range=intro;
   else if(outro&&life!==null&&t>=Math.max(introMs,life-outroMs)){range=outro;t-=Math.max(introMs,life-outroMs);}
   else{range=phases.sustain;t=(t-introMs)%span(range);}
  }else{
   if(life!==null)t=t/life*span(range);
   if(mode==='loop')t%=span(range);
   else if(mode==='hold')t=Math.min(t,span(range)-.000001);
   else if(t>=span(range))return null;
  }
  const at=clip.ends[range.start]+Math.max(0,t);let lo=range.start,hi=range.end-1;
  while(lo<hi){const mid=(lo+hi)>>1;if(at<clip.ends[mid+1])hi=mid;else lo=mid+1;}
  return clip.frames[lo];
 }
 function createLighting(makeCanvas){
  const lights=new Map(),textures=new Map();let limit=8,selected=0,builds=0;
  function begin(quality){lights.clear();limit=LIGHTS[quality]||8;selected=0;}
  function submit(v){
   if(!v||![v.x,v.y,v.radius,v.intensity].every(finite)||v.radius<=0||v.intensity<=0)return false;
   let color=String(v.color||'').toLowerCase();if(/^#[0-9a-f]{3}$/.test(color))color='#'+[...color.slice(1)].map(c=>c+c).join('');
   if(!/^#[0-9a-f]{6}$/.test(color))return false;
   const id=String(v.id??'');if(!id||id.length>160)return false;
   lights.set(id,{id,x:v.x,y:v.y,radius:Math.min(1024,v.radius),intensity:clamp(v.intensity,0,1),color,priority:finite(v.priority)?clamp(v.priority,-1000,1000):0});return true;
  }
  function viewport(c,v){const r={x:v?.x??0,y:v?.y??0,width:v?.width??c.canvas.width,height:v?.height??c.canvas.height};return Object.values(r).every(finite)&&r.width>0&&r.height>0?r:null;}
  const inside=(x,y,r,v)=>x+r>=v.x&&y+r>=v.y&&x-r<=v.x+v.width&&y-r<=v.y+v.height;
  function choose(v){const result=[...lights.values()].filter(l=>inside(l.x,l.y,l.radius,v)).sort((a,b)=>b.priority-a.priority||b.intensity-a.intensity||a.id.localeCompare(b.id)).slice(0,limit);selected=result.length;return result;}
  function texture(color){
   if(textures.has(color)){const old=textures.get(color);textures.delete(color);textures.set(color,old);return old;}
   const image=makeCanvas(96,96),ctx=image?.getContext?.('2d');if(!ctx)return null;
   const rgb=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)).join(','),g=ctx.createRadialGradient(48,48,0,48,48,48);
   for(const [stop,a]of [[0,.95],[.24,.58],[.62,.16],[1,0]])g.addColorStop(stop,`rgba(${rgb},${a})`);
   ctx.fillStyle=g;ctx.fillRect(0,0,96,96);textures.set(color,image);builds++;
   while(textures.size>32)textures.delete(textures.keys().next().value);return image;
  }
  function ground(ctx,v){
   const view=ctx&&viewport(ctx,v);if(!view)return 0;const selectedLights=choose(view);let count=0;
   ctx.save();try{ctx.beginPath();ctx.rect(view.x,view.y,view.width,view.height);ctx.clip();const alpha=ctx.globalAlpha;ctx.globalCompositeOperation='screen';ctx.imageSmoothingEnabled=true;
    for(const l of selectedLights){const image=texture(l.color);if(!image)continue;ctx.globalAlpha=alpha*l.intensity;ctx.drawImage(image,l.x-l.radius,l.y-l.radius*.52,l.radius*2,l.radius*1.04);count++;}
   }finally{ctx.restore();}return count;
  }
  function shadows(ctx,actors,v){
   const view=ctx&&viewport(ctx,v);if(!view||!Array.isArray(actors))return 0;const selectedLights=choose(view),seen=new Set();let count=0;
   ctx.save();try{const alpha=ctx.globalAlpha;ctx.fillStyle='#08090e';ctx.globalCompositeOperation='source-over';
    for(const a of actors){if(!a||a.visible===false||![a.x,a.y].every(finite)||seen.has(a.id??a)||!inside(a.x,a.y,64,view))continue;seen.add(a.id??a);
     let dominant=null,strength=0,distance=0;
     for(const l of selectedLights){const d=Math.hypot(a.x-l.x,a.y-l.y),s=l.intensity*Math.max(0,1-d/l.radius)**2;if(s>strength){dominant=l;strength=s;distance=d;}}
     if(!dominant||strength<.015)continue;const dx=distance?(a.x-dominant.x)/distance:0,dy=distance?(a.y-dominant.y)/distance:1,r=finite(a.shadowRadius)?clamp(a.shadowRadius,3,48):18;
     ctx.globalAlpha=alpha*(.12+.26*strength);ctx.beginPath();ctx.ellipse(a.x+dx*10*strength,a.y+dy*10*strength,r*(1+.5*strength),r*.3,Math.atan2(dy,dx),0,Math.PI*2);ctx.fill();count++;
    }
   }finally{ctx.restore();}return count;
  }
  return {begin,submit,ground,shadows,dispose(){lights.clear();textures.clear();selected=0;},stats:()=>({submitted:lights.size,selected,budget:limit,cachedTextures:textures.size,textureBuilds:builds,textureBytes:textures.size*96*96*4})};
 }
 function createRenderer(options={}){
  const clips=new Map(),bindings=new Map(),cache=new Map(),queue=[],loadImage=options.loadImage||browserImage;
  const lighting=createLighting(options.createCanvas||canvas);
  let quality=Object.hasOwn(BUDGETS,options.quality)?options.quality:'desktop',budget=options.maxDecodedBytes??BUDGETS[quality];
  if(!finite(budget)||budget<=0)budget=BUDGETS[quality];
  let decoded=0,reserved=0,active=0,frame=0,serial=0,disposed=false,draws=0,misses=0,evictions=0,invalidClips=0;
  function remove(record){
   if(record.state==='ready'){decoded-=record.bytes;record.image?.close?.();record.image=null;evictions++;}
   cache.delete(record.path);
  }
  function room(bytes){
   if(bytes>budget)return false;
   while(decoded+reserved+bytes>budget){
    const victim=[...cache.values()].filter(r=>r.state==='ready'&&r.pinned!==frame).sort((a,b)=>a.used-b.used)[0];
    if(!victim)return false;remove(victim);
   }return true;
  }
  function pump(){
   while(!disposed&&active<MAX_DECODES&&queue.length){
    const r=queue.shift();if(cache.get(r.path)!==r)continue;
    if(!room(r.bytes)){r.state='blocked';r.blockedFrame=frame;r.resolve(false);continue;}
    r.state='loading';active++;reserved+=r.bytes;let hasReservation=true;
    const releaseReservation=()=>{if(hasReservation){reserved=Math.max(0,reserved-r.bytes);hasReservation=false;}};
    Promise.resolve().then(()=>loadImage(r.path)).then(image=>{
     // Pixels move from reserved to decoded exactly once before another
     // completion can drain the queue and check the shared memory budget.
     releaseReservation();
     if(disposed||cache.get(r.path)!==r){image?.close?.();return false;}
     const w=image?.naturalWidth||image?.width,h=image?.naturalHeight||image?.height;
     if(w!==r.sheet[0]||h!==r.sheet[1]){image?.close?.();throw Error('Skill atlas dimensions do not match its manifest');}
     // The quality budget may have shrunk while the browser was decoding.
     // That transport cannot always be cancelled, but its result must not be retained.
     if(!room(r.bytes)){image?.close?.();r.state='blocked';r.blockedFrame=frame;return false;}
     r.image=image;r.state='ready';r.used=++serial;decoded+=r.bytes;return true;
    }).catch(()=>{releaseReservation();if(cache.get(r.path)===r)r.state='failed';return false;}).then(ok=>{
     active--;r.resolve(ok);pump();
    });
   }
  }
  function request(clip){
   let r=cache.get(clip.image);
   if(r?.state==='blocked'&&r.blockedFrame!==frame){cache.delete(r.path);r=null;}
   if(r)return r;
   r={path:clip.image,sheet:clip.sheet,bytes:clip.bytes,state:'queued',image:null,pinned:-1,used:++serial,promise:null,resolve:null};
   r.promise=new Promise(resolve=>{r.resolve=resolve;});cache.set(r.path,r);queue.push(r);pump();return r;
  }
  function resolve(id){const binding=bindings.get(id),key=typeof binding==='string'?binding:binding?.clip;return clips.get(key||id);}
  function has(id){return !disposed&&!!resolve(id);}
  function ready(id){const clip=resolve(id);return !disposed&&!!clip&&cache.get(clip.image)?.state==='ready';}
  function shouldFallback(id){const clip=resolve(id),state=clip&&cache.get(clip.image)?.state;return disposed||!clip||state==='failed'||state==='blocked';}
  function registerManifest(data){
   if(disposed||!data||data.version!==1)return false;
   for(const [id,value]of Object.entries(data.clips||{})){const clip=compileClip(id,value);if(clip)clips.set(id,clip);else invalidClips++;}
   for(const [id,value]of Object.entries(data.bindings||{}))if(typeof value==='string'||value&&typeof value.clip==='string')bindings.set(id,value);
   return true;
  }
  function preload(ids=[]){if(disposed)return Promise.resolve([]);return Promise.all([...new Set(ids)].map(id=>{const clip=resolve(id);return clip?request(clip).promise:Promise.resolve(false);}));}
  function preloadFallback(ids,fallback){
   const list=Array.isArray(ids)?ids:[ids];
   if(!list.length||!list.every(has))return Promise.resolve(fallback());
   return preload(list).then(results=>results.every(Boolean)?true:list.some(shouldFallback)?fallback():false);
  }
  function beginFrame(value={}){
   if(disposed)return;frame++;
   quality=Object.hasOwn(BUDGETS,value.quality)?value.quality:quality;
   if(options.maxDecodedBytes===undefined)budget=BUDGETS[quality];
   room(0);lighting.begin(quality);draws=0;misses=0;
  }
  function draw(ctx,id,pose={}){
   if(disposed||!ctx||![pose.x,pose.y,pose.elapsedMs,pose.width].every(finite)||pose.width<=0||pose.height!==undefined&&(!finite(pose.height)||pose.height<=0)||pose.angle!==undefined&&!finite(pose.angle))return false;
   const clip=resolve(id);if(!clip){misses++;return false;}
   const f=sample(clip,pose);if(!f||f.transparent)return true;
   const anchor=pair(pose.anchor,clip.anchor),fit=pose.fit||clip.fit||'contain';
   let sx=pose.width/clip.referenceCanvas[0],sy=pose.height===undefined?sx:pose.height/clip.referenceCanvas[1];
   if(fit==='height')sx=sy;else if(fit==='width')sy=sx;else if(fit!=='stretch'){sx=sy=Math.min(sx,sy);}
   // Test the actual packed rectangle after caller transforms. Local painters
   // may already be translated or rotated; world-space x/y alone are unsafe.
   const m=ctx.getTransform?.(),screen=ctx.canvas;
   if(m&&screen?.width>0&&screen.height>0){
    const left=(f.offsetX-anchor[0])*sx,top=(f.offsetY-anchor[1])*sy,right=left+f.drawW*sx,bottom=top+f.drawH*sy;
    const cosine=Math.cos(pose.angle||0),sine=Math.sin(pose.angle||0),flip=pose.flipX?-1:1;
    let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
    for(const [px,py]of [[left,top],[right,top],[right,bottom],[left,bottom]]){
     const x=pose.x+px*flip*cosine-py*sine,y=pose.y+px*flip*sine+py*cosine,tx=m.a*x+m.c*y+m.e,ty=m.b*x+m.d*y+m.f;
     minX=Math.min(minX,tx);maxX=Math.max(maxX,tx);minY=Math.min(minY,ty);maxY=Math.max(maxY,ty);
    }
    if(maxX<0||maxY<0||minX>screen.width||minY>screen.height)return true;
   }
   const record=request(clip);record.used=++serial;record.pinned=frame;
   if(record.state!=='ready'){misses++;return false;}
   ctx.save();try{
    ctx.imageSmoothingEnabled=false;ctx.translate(pose.x,pose.y);if(pose.angle)ctx.rotate(pose.angle);if(pose.flipX)ctx.scale(-1,1);
    if(finite(pose.opacity))ctx.globalAlpha*=clamp(pose.opacity,0,1);
    ctx.drawImage(record.image,f.x,f.y,f.w,f.h,(f.offsetX-anchor[0])*sx,(f.offsetY-anchor[1])*sy,f.drawW*sx,f.drawH*sy);draws++;
   }catch{return false;}finally{ctx.restore();}return true;
  }
  function submitLight(value){return !disposed&&lighting.submit(value);}
  function submitEffectLight(id,pose={}){
   const clip=resolve(id),light=clip?.light,age=pose.elapsedMs,life=pose.durationMs;
   if(disposed||!light||!finite(age)||age<0||finite(life)&&life>0&&age>=life)return false;
   if(!sample(clip,{...pose,mode:pose.mode||'loop'}))return false;
   const fade=Math.min(1,age/90,finite(life)&&life>0?(life-age)/160:1);
   return lighting.submit({id:pose.id,x:pose.x,y:pose.y,radius:pose.radius??light.radius??(pose.width||96)*.7,color:light.color,
    intensity:(pose.intensity??light.intensity??.35)*Math.max(0,fade),priority:pose.priority??light.priority??0});
  }
  function drawGround(ctx,view){return disposed?0:lighting.ground(ctx,view);}
  function drawContactShadows(ctx,actors,view){return disposed?0:lighting.shadows(ctx,actors,view);}
  function stats(){return {quality,proposedBudgets:true,maxDecodedBytes:budget,decodedBytes:decoded,reservedBytes:reserved,activeDecodes:active,queued:queue.length,cachedImages:[...cache.values()].filter(r=>r.state==='ready').length,failedImages:[...cache.values()].filter(r=>r.state==='failed').length,clips:clips.size,bindings:bindings.size,invalidClips,draws,misses,evictions,disposed,lighting:lighting.stats()};}
  function dispose(){
   if(disposed)return;disposed=true;for(const r of cache.values()){r.image?.close?.();r.image=null;r.resolve(false);}cache.clear();queue.length=0;decoded=0;lighting.dispose();clips.clear();bindings.clear();
  }
  if(options.manifest)registerManifest(options.manifest);
  return Object.freeze({registerManifest,preload,preloadFallback,beginFrame,draw,has,ready,shouldFallback,submitLight,submitEffectLight,drawGround,drawContactShadows,stats,dispose});
 }
 const standard=createRenderer({manifest:root.MARE_SKILL_REMAKE_MANIFEST});
 const api=Object.freeze({createRenderer,budgets:BUDGETS,...standard});
 root.MareSkillRemake=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
