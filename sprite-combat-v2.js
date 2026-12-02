'use strict';
/* Visual adapter for the existing renderers. No combat clock, callback or save data. */
((root)=>{
 const reactions=new WeakMap(),images=new Map(),failures=new Map(),lastDraw=new Map(),HURT_SECONDS=.18;
 const MAX_IMAGE_ATTEMPTS=3,IMAGE_RETRY_DELAY=1000;
 const directions={front:'south',back:'north',left:'west',right:'east'};
 const fruits={akuma_tori_albatroz:'tori',akuma_tori_phoenix:'phoenix',akuma_uma_uma:'uma',akuma_inu_dachshund:'inu',akuma_neko_leopard:'neko',akuma_ushi_giraffe:'ushi',akuma_inu_wolf:'wolf',akuma_ryu_ryu:'ryu',akuma_ushi_bison:'bison'};
 const data=()=>root.MareSpriteCombatV2Data||{};
 // HD atlas registry applies to playable transformations only. Original logical clocks remain on data().
 // Helmeppo uses the same world scale as his idle. Register source frames to this
 // pose using the blond head landmark; do not resize a crouch or a muzzle flash.
 const helmeppoRegistration=Object.freeze({"walk":{"west":[[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0],[1.92,0.0],[3.2,0.0],[5.76,-0.65],[7.68,-1.3],[8.96,-1.3],[10.24,-1.3],[10.56,-1.3],[10.88,-1.3],[9.6,-1.3],[8.32,-1.3],[7.04,-1.3],[3.84,0.0],[1.28,0.0],[-1.28,-0.65],[-3.2,-1.3],[-4.48,-1.3],[-5.12,-1.3],[-5.76,-1.3],[-6.4,-1.3],[-5.76,-1.3],[-4.48,-1.3],[-3.84,-1.3],[-2.56,-1.3],[-1.28,-0.65],[0.0,0.0]],"south":[[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0],[-1.92,0.0],[-2.88,-0.65],[-3.52,-1.3],[-3.84,-1.3],[-4.48,-1.3],[-5.12,-1.3],[-5.12,-1.3],[-4.48,-1.3],[-3.84,-1.3],[-3.2,-0.65],[-1.92,0.0],[0.0,0.0],[1.28,0.0],[2.56,-0.65],[3.2,-1.3],[3.52,-1.3],[3.84,-1.3],[4.48,-1.3],[4.48,-1.3],[4.48,-1.3],[3.84,-1.3],[2.56,-0.65],[1.28,0.0],[0.0,0.0],[0.0,0.0]],"east":[[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0],[-1.92,0.0],[-3.2,0.0],[-5.76,-0.65],[-7.68,-1.3],[-8.96,-1.3],[-10.24,-1.3],[-10.56,-1.3],[-10.88,-1.3],[-9.6,-1.3],[-8.32,-1.3],[-7.04,-1.3],[-3.84,0.0],[-1.28,0.0],[1.28,-0.65],[3.2,-1.3],[4.48,-1.3],[5.12,-1.3],[5.76,-1.3],[6.4,-1.3],[5.76,-1.3],[4.48,-1.3],[3.84,-1.3],[2.56,-1.3],[1.28,-0.65],[0.0,0.0]],"north":[[0.0,0.0],[0.0,0.0],[-1.28,0.0],[-3.2,0.0],[-6.4,-0.65],[-8.96,-1.3],[-10.24,-1.3],[-11,-1.3],[-11,-1.3],[-11,-1.3],[-11,-1.3],[-11,-1.3],[-8.96,-1.3],[-6.4,-0.65],[-3.2,0.0],[0.64,0.0],[4.48,-0.65],[7.04,-1.3],[8.96,-1.3],[10.24,-1.3],[10.24,-1.3],[10.24,-1.3],[10.24,-1.3],[10.24,-1.3],[8.96,-1.3],[7.04,-1.3],[4.48,-0.65],[2.56,0.0],[0.0,0.0]]},"attack":{"east":[[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0],[-0.66,-0.65],[-0.66,-0.65],[-0.33,0.65],[0.0,0.65],[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0]],"south":[[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,-1.3],[0.66,-1.3],[0.66,-1.3],[0.66,-1.3],[-0.66,-1.3],[-0.66,-1.3],[-0.66,-1.3],[-0.66,-1.3],[-0.66,-1.3],[-0.66,-1.3],[-0.66,-1.3],[-0.66,-1.3],[-0.66,-1.3],[-0.66,-1.3],[-0.66,-1.3],[-0.66,-1.3],[-0.66,-1.3],[-0.66,-1.3],[-0.66,-1.3],[-0.66,-1.3],[-0.66,-1.3],[0.0,-0.65],[0.0,0.0],[0.0,0.0]],"west":[[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.66,-0.65],[0.66,-0.65],[0.33,0.65],[0.0,0.65],[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0],[0.0,0.0]],"north":[[0.0,0.0],[0.0,0.0],[1.32,0.0],[2.31,-0.65],[2.31,-0.65],[2.31,-0.65],[3.3,-0.65],[3.63,0.0],[2.64,0.0],[1.32,0.0],[0.0,-0.65],[0.0,-0.65],[0.0,-0.65],[0.0,-0.65],[0.0,-0.65],[0.0,-0.65],[0.0,-0.65],[0.0,-0.65],[0.0,-0.65],[0.0,-0.65],[0.0,-0.65],[0.0,-0.65],[0.0,-0.65],[0.0,-0.65],[0.0,-0.65],[0.0,-0.65],[0.0,-0.65],[0.0,-0.65],[0.0,-0.65]]},"hurt":{"south":[[0,0],[0,0],[0,0],[8,0],[8,0],[8,0],[8,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0]]}});
 const helmeppoReactions=new WeakMap();
 const entryFor=key=>data()[key]??root.MareCp9SpriteData?.[key];
 const hasMonster=key=>entryFor(key)?.monster===true;
 const errors=new Map(),assetBase=typeof document!=='undefined'&&document.currentScript?.src?new URL('.',document.currentScript.src):null;
 const assetVersion=typeof document!=='undefined'&&document.currentScript?.src?new URL(document.currentScript.src).searchParams.get('v')||'current-player-v2-20261030':'current-player-v2-20261030';
 function resourceURL(file){if(!assetBase)return file;const target=new URL(file,assetBase);target.searchParams.set('revision',assetVersion);return target.href;}
 function reportMissing(component,asset,action=null,direction=null,code='missing-current-resource'){
  const key=[asset,action,direction,code].join(':');if(errors.has(key))return;
  const detail={component,asset,resolved:typeof asset==='string'&&asset.startsWith('assets/')?resourceURL(asset):asset,action,direction,code,status:'failed'};errors.set(key,detail);while(errors.size>24)errors.delete(errors.keys().next().value);console.error('[current-player-sprite]',detail);
 }

 function hurtProgress(actor,now){const start=reactions.get(actor);if(start===undefined)return null;const elapsed=now-start;if(elapsed<0||elapsed>=HURT_SECONDS){reactions.delete(actor);return null;}return elapsed/HURT_SECONDS;}
 function hurt(actor,damage,now,{protected:protectedAction=false}={}){
  if(!actor||!Number.isFinite(damage)||damage<=0||!Number.isFinite(now))return false;
  const cp9=root.MareCp9Monsters;
  if(cp9?.recordHit(actor,now))preload(cp9.catalog[cp9.idFor(actor.type)].hybridSprite);
  if(protectedAction){reactions.delete(actor);return false;}
  if(hurtProgress(actor,now)!==null)return false;
  reactions.set(actor,now);return true;
 }
 function resolve(key,action='idle',direction='front'){
  const entry=entryFor(key);if(!entry)return null;
  // Keep legacy South-only reactions unless this actor has authored directional Hurt.
  const nativeFacing=directions[direction]||direction;
  if(key==='helmeppo'){
   const ds=entry.clips[action];
   const facing=ds?.[nativeFacing]?nativeFacing:nativeFacing.split('-')[0];
   let clip=ds?.[facing];
   if(action==='hurt'&&!clip&&entry.clips.idle[facing]){
    // Only the front recoil was authored. Animate the approved directional
    // idle art rigidly on the same foot pivot, without flipping to South.
    const idle=entry.clips.idle[facing];
    clip=helmeppoReactions.get(idle);
    if(!clip){clip={...idle,loop:false,rigidReaction:true,playback_seconds:HURT_SECONDS};helmeppoReactions.set(idle,clip);}
   }
   return {entry,clip,requested:!!clip,action,facing};
  }
  if(entry.hdZoan){
   const aliases={dash:key==='phoenix'?'dash':'special',charge:'special',finish:'special',headbutt:'special',bite:'special',tail:'special-2'};
   const real=aliases[action]||action;
   const clips=entry.clips[real]??(real==='walk'?entry.clips.run:real==='run'?entry.clips.walk:null);
   const nearest=nativeFacing.split('-')[0];
   const facing=clips?.[nativeFacing]?nativeFacing:nearest;
   const clip=clips?.[facing];
   // For unauthored diagonal poses only, use the closest HD cardinal. Never fall back to legacy assets.
   return {entry,clip,requested:!!clip,action:real,facing};
  }
  const directionalHurt=(entry.dungeonBoss||entry.directionalHurt)&&entry.clips.hurt?.[nativeFacing];
  const facing=action==='hurt'&&!directionalHurt?'south':nativeFacing;
  const aliases={dash:'special',charge:'special',finish:'special',headbutt:'special',bite:'special',tail:'special-2'};
  action=key==='phoenix'&&action==='idle'?'walk':key==='phoenix'&&action==='dash'?'dash':aliases[action]||action;
  // Authored locomotion aliases remain valid. Playable forms never borrow an unrelated action.
  const requested=entry.clips[action]?.[facing];
  if(entry.dungeonBoss)return {entry,clip:requested,requested:!!requested,action,facing};
  const locomotion=['walk','run'].includes(action)?(entry.clips.walk?.[facing]||entry.clips.run?.[facing]):null;
  return {entry,clip:requested||locomotion||(Object.values(fruits).includes(key)?null:entry.clips.idle[facing]||entry.clips.idle.south),requested:!!requested,action,facing};
 }
 function failImage(url,im,context,code){
  const previous=failures.get(url);
  if(images.get(url)!==im||previous?.image===im)return;
  const attempts=(previous?.attempts??0)+1;
  failures.set(url,{image:im,attempts,retryAt:Date.now()+IMAGE_RETRY_DELAY*2**(attempts-1)});
  reportMissing(context.consumer||'sprite-combat-v2',url,context.action,context.direction,code);
 }
 function image(url,context={}){
  if(!/^assets\/sprites-combat-v2\/[a-z0-9-]+\/[a-zA-Z0-9_.-]+\.png$/.test(url)&&!/^assets\/sprites-combat-v2\/zoans-hd\/[a-z0-9-]+\.webp$/.test(url)){reportMissing(context.consumer||'sprite-combat-v2',String(url),context.action,context.direction,'invalid-current-path');return null;}
  const failed=failures.get(url);
  if(failed&&failed.attempts<MAX_IMAGE_ATTEMPTS&&Date.now()>=failed.retryAt&&images.get(url)===failed.image)images.delete(url);
  if(!images.has(url)){
   const im=new Image(),notify=()=>{if(typeof window!=='undefined')window.dispatchEvent(new Event('mare-zoan-sprite-ready'));};
   im.addEventListener?.('load',notify);
   im.addEventListener?.('error',()=>{failImage(url,im,context,'image-load');notify();});
   images.set(url,im);im.src=resourceURL(url);
  }return images.get(url);
 }
 function clipStatus(clip,im,context){
  if(!im)return 'failed';
  if(!im.complete)return 'loading';
  if(im.naturalWidth!==(clip.atlas?.width??clip.size*clip.frames)||im.naturalHeight!==(clip.atlas?.height??clip.size)){failImage(clip.image,im,context,'image-dimensions');return 'failed';}
  failures.delete(clip.image);return 'ready';
 }
 // A new connection may recover resources that exhausted their retry budget.
 root.addEventListener?.('online',()=>{
  for(const [url,failure] of failures){if(images.get(url)===failure.image)images.delete(url);}
  failures.clear();
 });
 function hybridFor(key){const cp9=root.MareCp9Monsters,hybrid=cp9?.catalog[cp9.idFor(key)]?.hybridSprite;return hybrid?(key.startsWith('dungeon-')?'dungeon-'+hybrid:hybrid):null;}
 function preload(key){const entry=entryFor(key);if(entry)for(const [action,ds]of Object.entries(entry.clips))for(const [direction,c]of Object.entries(ds))image(c.image,{consumer:'current-sprite-preload:'+key,action,direction});const hybrid=hybridFor(key);if(hybrid)preload(hybrid);}
 async function prepare(key){
  const entry=entryFor(key);if(!entry)return false;
  try{await Promise.all(Object.entries(entry.clips).flatMap(([action,ds])=>Object.entries(ds).map(async([direction,clip])=>{const context={consumer:'dungeon-preload:'+key,action,direction},im=image(clip.image,context);if(!im)throw Error('Recurso inválido');await im.decode();if(clipStatus(clip,im,context)!=='ready')throw Error('Frame inválido');})));const hybrid=hybridFor(key);return hybrid?await prepare(hybrid):true;}catch{return false;}
 }
 function status(key,action,direction){const r=resolve(key,action,direction);if(!r?.clip){reportMissing('current-sprite:'+key,key,action,direction);return 'missing';}const context={consumer:'current-sprite:'+key,action:r.action,direction:r.facing};return clipStatus(r.clip,image(r.clip.image,context),context);}
 const clamp=n=>Math.max(0,Math.min(1,n));
 // Retiming is exclusively visual: map the unchanged logical hit ratio to the inspected contact pose.
 function frameAt(clip,{time=0,progress=null,hitRatio=null}={}){
  let p=Number.isFinite(progress)?clamp(progress):null;
  if(p!==null&&Number.isFinite(hitRatio)&&clip.impact_frame!==undefined){
   const contact=clip.impact_frame/clip.frames,r=clamp(hitRatio);
   p=p<=r?(r>0?p/r*contact:contact):contact+(p-r)/(1-r||1)*(1-contact);
  }
  if(clip.playback_frames){const index=p??clamp(time/clip.playback_seconds);return clip.playback_start+Math.min(clip.playback_frames-1,Math.floor(index*clip.playback_frames));}
  if(p!==null)return Math.min(clip.frames-1,Math.floor(p*clip.frames+1e-9));
  const step=Math.floor(Math.max(0,time)*clip.fps+1e-9);
  if(clip.loop){const start=clip.loop_start??0,end=clip.loop_end??clip.frames-1;return start+step%(end-start+1);}
  return Math.min(clip.frames-1,step);
 }
 function draw(c,key,x,y,{action='idle',direction='front',time=0,scale=1,height=null,progress=null,hitRatio=null,flash=false,fit=null}={}){
  lastDraw.set(key,{action,direction});
  const r=resolve(key,action,direction);if(!r?.clip){reportMissing('current-sprite:'+key,key,action,direction);return false;}
  const clip=r.clip,context={consumer:'current-sprite:'+key,action:r.action,direction:r.facing},im=image(clip.image,context);
  if(clipStatus(clip,im,context)!=='ready')return false;
  const frame=frameAt(clip,{time,progress,hitRatio});
  if(clip.atlas){
   const a=clip.atlas,[wp,hp]=a.cell,[ax,ay]=a.anchor;
   const target=height??r.entry.legacyHeight*scale;
   let factor=target/r.entry.hdZoan.worldHeight/a.ppu;
   if(Number.isFinite(fit))factor=Math.min(factor,fit/Math.max(wp,hp));
   c.save();c.imageSmoothingEnabled=false;if(flash)c.filter='brightness(1.5)';
   c.drawImage(im,a.seq[frame]*wp,a.row*hp,wp,hp,Math.round(x-ax*factor),Math.round(y-ay*factor),Math.round(wp*factor),Math.round(hp*factor));c.restore();return true;
  }
  const base=r.entry.clips.idle[r.facing]||r.entry.clips.idle.south;
  const b=base.bounds[0],extent=Math.max(b[2]-b[0],b[3]-b[1]);
  const reference=r.entry.idle_extent_ratio?extent/r.entry.idle_extent_ratio:b[3]-b[1];
  let factor=(height??r.entry.legacyHeight*scale)/reference;
  if(Number.isFinite(fit)&&fit>0)factor=Math.min(factor,fit/extent);
  const size=Math.round(clip.size*factor),foot=clip.anchor[1];
  c.save();c.imageSmoothingEnabled=false;if(flash)c.filter='brightness(1.5)';
  if(clip.rigidReaction){
   const t=clamp(progress??time/clip.playback_seconds);
   const i=Math.min(3,Math.floor(t*4));
   const amount=[0,1,.55,.16][i],sign=r.facing==='east'?-1:1;
   c.translate(Math.round(x),Math.round(y));
   c.rotate(sign*(r.facing==='north'?.055:.12)*amount);
   c.drawImage(im,0,0,clip.size,clip.size,Math.round(-size/2),Math.round(-foot*factor),size,size);
  }else{
   const [dx,dy]=(key==='helmeppo'&&helmeppoRegistration[r.action]?.[r.facing]?.[frame])||[0,0];
   c.drawImage(im,frame*clip.size,0,clip.size,clip.size,Math.round(x-size/2+dx*factor),Math.round(y-foot*factor+dy*factor),size,size);
  }c.restore();return true;
 }
 const monsterScales=Object.freeze({marinheiro:.70,helmeppo:1.30,cocox:.80,merry:.80,doublefinger:.70,mr1:.70});
 const monsterScale=type=>monsterScales[type]??1;
 const monsterHeight=type=>{const e=entryFor(type);return e?.monster?e.worldHeight*(e.world_scale??1)*monsterScale(type):null;};
 function monster(c,m,now){
  const cp9=root.MareCp9Monsters;
  const isCp9=cp9?.isMonster(m.type);
  if(isCp9&&(m.alive===false||m.hp<=0||m.engaged===false||m.returning))reactions.delete(m);
  const form=isCp9?cp9.form(m,now,HURT_SECONDS):null;
  const key=form?(m.type.startsWith('dungeon-')?'dungeon-'+form:form):m.type;
  const entry=entryFor(key);if(!entry||!entry.monster)return false;
  const reaction=m.alive!==false?hurtProgress(m,now):null,attacking=m.attackAnim>0&&(!isCp9||!!entry.clips.attack);
  const action=reaction!==null?'hurt':attacking?'attack':m.moving>0?'walk':'idle';
  const duration=root.MareCharacters.monsterAttackVisualDuration(m.type);
  // Legacy mobs apply damage immediately. Begin at contact; never defer their damage.
  const clip=resolve(key,action,m.emberFacing||'south').clip;
  const progress=reaction??(entry.dungeonBoss?(m.dungeonAttack?m.dungeonAttack.elapsed/m.dungeonAttack.duration:null):(attacking?(clip.impact_frame??0)/clip.frames+(1-m.attackAnim/duration)*(1-(clip.impact_frame??0)/clip.frames):null));
  return draw(c,key,m.x,m.y+3,{action,direction:m.emberFacing||'south',time:(action==='walk'?now*root.MareCharacters.monsterBalance.moveSpeed:now)+(m.bob||0),progress,height:monsterHeight(key),flash:reaction!==null&&!resolve(key,'hurt',m.emberFacing||'south').requested});
 }
 function install(){
  const art=root.MareZoanArt;
  if(art){const original=art.draw,oldStatus=art.status,oldTiming=art.attackTiming;art.draw=function(c,id,x,y,o={}){const key=fruits[id];if(!key||!data()[key]){reportMissing('player-transformation',id,o.action,o.direction);return false;}return draw(c,key,x,y,{...o,...(key==='ryu'?{height:data().ryu.worldHeight*(o.scale??1)}:{})});};art.status=(id,a,d)=>fruits[id]?status(fruits[id],a,d):'missing';
   // Original logical metadata remains authoritative, independent of image loading.
   art.attackTiming=(id,d='front')=>data()[fruits[id]]?.logical_attack?.[directions[d]||d]||oldTiming(id,d);
  }
  if(root.MareNewIslandArt){const old=root.MareNewIslandArt.monster;root.MareNewIslandArt.monster=(c,m,t)=>entryFor(m.type)?.monster?monster(c,m,t):old(c,m,t);}
  if(root.MareHoya){const system=root.MareHoya,old=system.drawActor,oldPreload=system.preload;system.drawActor=(c,g,t)=>{if(!data().hoya)return old(c,g,t);const p=g.clock.snapshot(),reaction=hurtProgress(g,t);return draw(c,'hoya',g.x,g.y,{action:reaction!==null?'hurt':p.locked?'attack':g.walking>0?'walk':'idle',direction:g.direction,time:t,progress:reaction??(p.locked?p.progress:null),hitRatio:p.hitFrameRatio,height:data().hoya.worldHeight*g.scale*(data().hoya.world_scale??1)});};system.preload=()=>{preload('hoya');oldPreload({actors:false});};}
 }
 root.MareSpriteCombatV2={hurt,hurtProgress,resolve,draw,monster,hasMonster,monsterScale,monsterHeight,status,visualStatus(key,action,direction){const p=lastDraw.get(key);return status(key,p?.action||action,p?.direction||direction);},preload,prepare,frameAt,install,fruits,HURT_SECONDS,reportMissing,diagnostics:()=>[...errors.values()]};
 install();
})(globalThis);
