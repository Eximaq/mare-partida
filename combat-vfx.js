'use strict';
((root)=>{
 if(typeof module!=='undefined')require('./combat-vfx-data.js');
 const data=root.MareCombatVfxData,images=new Map();
 const ends=Object.fromEntries(Object.entries(data.effects).map(([kind,effect])=>{
  let elapsed=0;return [kind,[0,...effect.frames.map(frame=>elapsed+=frame.duration)]];
 }));
 let warmQueue=[],warmActive=0,warmScheduled=false;
 function image(kind){
  const asset=data.effects[kind];
  if(!asset||typeof Image==='undefined')return null;
  if(!images.has(asset.image)){
   const im=new Image();
   im.decoding='async';
   images.set(asset.image,im);
   im.src=asset.image;
  }
  return images.get(asset.image);
 }
 function pump(){
  warmScheduled=false;
  while(warmActive<3&&warmQueue.length){
   const kind=warmQueue.shift();
   if(images.has(data.effects[kind].image))continue;
   const im=image(kind);
   if(!im||im.complete||typeof im.decode!=='function')continue;
   warmActive++;
   im.decode().catch(()=>{}).finally(()=>{warmActive--;scheduleWarm();});
  }
 }
 function scheduleWarm(){
  if(warmScheduled||!warmQueue.length||warmActive>=3)return;
  warmScheduled=true;
  if(typeof root.requestIdleCallback==='function')root.requestIdleCallback(pump,{timeout:150});
  else setTimeout(pump,0);
 }
 function tideBindings(direction='south'){
  const facing=({front:'south',back:'north',left:'west',right:'west',east:'west'})[direction]||direction;
  return ['back','front'].map(layer=>'tide:'+(['south','north','west'].includes(facing)?facing:'south')+'-'+layer);
 }
 function hasTide(direction){return tideBindings(direction).every(id=>root.MareSkillRemake?.has(id)&&!root.MareSkillRemake.shouldFallback(id));}
 function drawTide(c,actor,elapsedMs,{height=107,layer='all'}={}){
  if(!actor||!hasTide(actor.direction))return false;
  const size=128*Math.max(.55,Math.min(2.5,height/107)),bindings=tideBindings(actor.direction);
  for(const [index,binding]of bindings.entries())if(layer==='all'||layer===(index?'front':'back'))
   root.MareSkillRemake.draw(c,binding,{x:actor.x,y:actor.y,width:size,height:size,elapsedMs,durationMs:800,mode:'once',flipX:['east','right'].includes(actor.direction)});
  return true;
 }
 // Replace queued work when the loadout or the visible peers change. In-flight
 // files can still be reused by later draws of the same atlas.
 function preload(kinds=Object.keys(data.effects),direction='south'){
  warmQueue=[];
  return Promise.all([...new Set(kinds)].filter(kind=>data.effects[kind]).map(kind=>{
   const legacy=()=>{if(typeof Image!=='undefined'&&!images.has(data.effects[kind].image)){warmQueue.push(kind);scheduleWarm();}return false;};
   return root.MareSkillRemake?.preloadFallback(kind==='mareRestauradora'?tideBindings(direction):'combat:'+kind,legacy)??legacy();
  }));
 }
 function ready(kind,direction='south'){const tide=tideBindings(direction);if(kind==='mareRestauradora'&&tide.every(id=>root.MareSkillRemake?.has(id)&&!root.MareSkillRemake.shouldFallback(id))){void root.MareSkillRemake.preload(tide);return tide.every(root.MareSkillRemake.ready);}const binding='combat:'+kind;if(root.MareSkillRemake?.has(binding)&&!root.MareSkillRemake.shouldFallback(binding)){void root.MareSkillRemake.preload([binding]);return root.MareSkillRemake.ready(binding);}const im=image(kind);return !!(im?.complete&&im.naturalWidth);}
 function duration(kind,start=0,end=null){
  const times=ends[kind];
  if(!times)return 0;
  const last=Math.min(times.length-1,(end??times.length-2)+1);
  return Math.max(0,times[last]-(times[Math.max(0,start)]??times[last]));
 }
 function frame(kind,elapsed,{start=0,end=null,loop=false,staticFrame=null}={}){
  const times=ends[kind];if(!times||!Number.isFinite(elapsed)||elapsed<0)return null;
  if(staticFrame!==null)return Math.max(0,Math.min(times.length-2,staticFrame));
  const span=duration(kind,start,end);if(!span)return null;
  const first=Math.max(0,start),last=Math.min(times.length-2,end??times.length-2);
  const time=times[first]+(loop?elapsed%span:elapsed);
  if(time>=times[last+1])return null;
  let low=first,high=last;
  while(low<high){const mid=(low+high)>>1;if(time<times[mid+1])high=mid;else low=mid+1;}
  return low;
 }
 function draw(c,kind,x,y,elapsed,{width=64,height=null,angle=0,...options}={}){
  if(kind==='mareRestauradora'&&options.actor&&drawTide(c,options.actor,elapsed/(data.effects[kind].playbackRate||1),{height:options.actorHeight,layer:options.layer}))return true;
  const phase=data.flightEnds[kind]?(options.start>=impactStart(kind)?'impact':'flight'):Number.isInteger(data.effects[kind]?.loopFrames)&&options.start===data.effects[kind].loopFrames?'outro':undefined;
  const frozen=options.staticFrame!=null?frame(kind,0,options):null;
  const shown=frozen!==null?Math.max(0,(ends[kind]?.[frozen]||0)-(ends[kind]?.[options.start||0]||0)):elapsed;
  if(root.MareSkillRemake?.draw(c,'combat:'+kind,{x,y,elapsedMs:shown,durationMs:options.loop&&!phase?undefined:duration(kind,options.start||0,options.end),mode:options.loop?'loop':options.staticFrame!=null?'hold':'once',phase,width,height:height??undefined,angle})||root.MareSkillRemake?.shouldFallback('combat:'+kind)===false)return true;
  const index=frame(kind,elapsed,options),im=image(kind);if(index===null||!im?.complete||!im.naturalWidth)return false;const f=data.effects[kind].frames[index],drawHeight=height??width*f.h/f.w;c.save();c.imageSmoothingEnabled=false;c.translate(Math.round(x),Math.round(y));if(angle)c.rotate(angle);c.drawImage(im,f.x,f.y,f.w,f.h,-width/2,-drawHeight/2,width,drawHeight);c.restore();return true;}
 function classify({classId,fruitId,skillKey,category,exclusive=false,source='fruit',name='',damageType}={}){
  if(exclusive||source==='fruit'&&data.exclusiveFruitImpacts.includes(fruitId))return null;
  const alias={cutting:'sword',slashing:'sword',blunt:'punch',magical:'mage',piercing:'dagger',explosive:'explosion'};category=alias[category]||category;
  if(category&&data.effects[category])return category;
  if(source==='class')return data.classHits[classId]||'punch';
  const skills=data.fruitSkillHits?.[fruitId];if(skills&&Object.hasOwn(skills,String(skillKey)))return skills[String(skillKey)];
  if(data.fruitHits[fruitId])return data.fruitHits[fruitId];
  if(/explos|bomba|detona|artillery|meteor/i.test(name))return 'explosion';
  if(/cort|lâmina|slash|asura/i.test(name))return 'sword';
  if(/adaga|garra|mordida/i.test(name))return 'dagger';
  return damageType==='elemental'||damageType==='magic'?'mage':'punch';
 }
 function projectile(kind,origin,targetId,meta={}){if(!data.flightEnds[kind])throw Error('Invalid projectile kind');return {kind,mode:kind==='cyborg'?'beam':'projectile',x:origin.x,y:origin.y,origin:{...origin},targetId,phase:'flight',elapsed:0,age:0,angle:0,...meta};}
 function impactStart(kind){return data.impactStarts?.[kind]??data.flightEnds[kind]??0;}
 function impactDuration(p){return duration(p.kind,impactStart(p.kind));}
 function finishImpact(p,point){p.phase='impact';p.x=point.x;p.y=point.y;p.elapsed=0;p.playbackRate=data.impactPlaybackRate;p.finalFrameShown=false;}
 function beamGeometry(p,origin=p.origin){const dx=p.x-origin.x,dy=p.y-origin.y;return {x:(p.x+origin.x)/2,y:(p.y+origin.y)/2,width:Math.hypot(dx,dy),angle:Math.atan2(dy,dx)};}
 function step(p,dt,{target,origin=p.origin,clear=()=>true,valid=()=>true,authorize=()=>true,onHit=()=>{}}={}){
  if(p.phase==='done')return;p.age+=dt;if(p.mode==='beam')p.origin={...origin};
  if(p.phase==='impact'){
   if(p.finalFrameShown){p.phase='done';return;}p.elapsed+=dt*1000*(p.playbackRate||data.impactPlaybackRate);
   const duration=impactDuration(p);if(p.elapsed>=duration){p.elapsed=Math.max(0,duration-.001);p.finalFrameShown=true;}return;
  }
  if(!valid(p)||!target||target.isUntargetable||target.isInvulnerable||p.age>data.maxFlight){p.phase='done';return;}
  // A dead target still receives the visual tail; never invoke another damage callback.
  if(target.alive===false){if(p.serverImpact)p.phase='waiting';else finishImpact(p,target);return;}
  if(p.mode==='beam'){p.x=target.x;p.y=target.y;p.angle=beamGeometry(p).angle;if(!clear(p.origin,target)){p.phase='done';return;}}
  if(p.phase==='waiting')return;
  let contact=false;
  if(p.mode==='beam'){p.elapsed+=dt*1000;contact=p.age+1e-9>=data.cyborgBeamWarmup;}
  else{
   const dx=target.x-p.x,dy=target.y-p.y,d=Math.hypot(dx,dy),amount=Math.min(d,Math.max(0,dt)*data.projectileSpeed),next={x:p.x+(d?dx/d*amount:0),y:p.y+(d?dy/d*amount:0)};
   if(!clear(p,next)){p.phase='done';return;}p.x=next.x;p.y=next.y;p.angle=Math.atan2(dy,dx);p.elapsed+=dt*1000;contact=d-amount<=data.hitRadius;
  }
  if(contact){
   if(p.serverImpact){p.phase='waiting';return;}
   const accept=ok=>{if(ok===false||p.phase==='done'||!valid(p)){p.phase='done';return;}finishImpact(p,{x:p.x,y:p.y});if(target.alive!==false)onHit(p);};
   try{const result=authorize(p);if(result?.then){p.phase='waiting';result.then(accept).catch(()=>{p.phase='done';});}else accept(result);}catch{p.phase='done';}
  }
 }
 function drawProjectile(c,p,{origin=p.origin}={}){
   if(data.effects[p.kind]?.flightOnly&&p.phase==='impact')return false;
  if(p.phase==='done')return false;const end=data.flightEnds[p.kind];
  if(p.mode==='beam'){
   const box=beamGeometry(p,origin);if(box.width>0){c.save();if(p.phase==='impact')c.globalAlpha*=Math.max(0,1-p.elapsed/impactDuration(p));draw(c,data.beamEffects?.[p.kind]||p.kind,box.x,box.y,p.age*1000,{width:box.width,height:64,angle:box.angle,end:end-1,loop:true});c.restore();}
   if(p.phase!=='impact')return true;
  }
  return draw(c,p.kind,p.x,p.y,p.elapsed,{start:p.phase==='impact'?impactStart(p.kind):0,end:p.phase==='impact'?null:end-1,loop:p.phase==='flight',staticFrame:p.phase==='waiting'?end-1:null,angle:p.phase==='impact'?0:p.angle});
 }
 function layout(x,y,{height=74,barWidth=60,nameWidth=0}={}){const head=y-height,barY=head-36;return {x,y,head,barY,nameY:barY-7,chestY:y-height*.45,iconX:x+Math.max(barWidth/2,nameWidth/2)+13,iconY:barY+3,ccY:head-14};}
 function statuses(entity={},now=0,epoch=Date.now(),extra={}){
  const remaining=entity.talentControl?.remaining>0,stunned=(remaining&&entity.talentControl.type==='stun')||entity.ryuStunUntil>now||entity.bisonStunUntil>now||(entity.hanaStunFrom<=now&&entity.hanaStunUntil>now),bound=(remaining&&entity.talentControl.type!=='stun')||entity.betaRootUntil>now||entity.doruRootUntil>now;
  const cc=[];if(stunned||extra.stun||entity.isStunned===true&&!['ryuStunUntil','bisonStunUntil','hanaStunUntil'].some(k=>k in entity)&&!entity.talentControl)cc.push('stun');if(bound||extra.bind||entity.isImmobilized===true&&!['hanaStunUntil','betaRootUntil','doruRootUntil'].some(k=>k in entity)||entity.isRooted===true&&!['betaRootUntil','doruRootUntil'].some(k=>k in entity))cc.push('bind');
  const icons=[];if(entity.talentWear?.remaining>0||entity.zoanDefense?.remaining>0||entity.hakiDebuff>0||entity.empRemaining>0||entity.kobuDebuffUntil>epoch||extra.armorDown)icons.push('armorDown');if(extra.armorUp)icons.push('armorUp');if(extra.buff||entity.kobuBuffUntil>epoch||entity.horuSpeedUntil>epoch)icons.push('buff');return {cc:[...new Set(cc)],icons:[...new Set(icons)]};
 }
 function drawStatuses(c,box,status,now){status.icons.forEach((kind,i)=>draw(c,kind,box.iconX+i*21,box.iconY,0,{width:data.statusSize,staticFrame:0}));status.cc.forEach((kind,i)=>draw(c,kind,box.x+(i-(status.cc.length-1)/2)*28,box.ccY,now*1000,{width:data.ccSize,loop:true}));}
 // Procedural light trails are cosmetic only. No extra collision tests or hits.
 const rangedTypes=new Set(['spirit','mr3','chew','marinheiro','puppu','valentine','merry','satori','shura','gendatsu','kalifa','absalom','perona','pacifista','hawkins','izo']);
 const elementColors={'blade-dance':'#75ffe9',chew:'#61dfff',mr3:'#fff3ba',izo:'#ffa34e',pacifista:'#fff462',spirit:'#ac86ff',
  'dungeon-ace':'#ff7838','dungeon-akainu':'#ff472d','dungeon-aokiji':'#9df5ff','dungeon-crocodile':'#e7bb64',
  'dungeon-kizaru':'#ffe754','dungeon-magellan':'#c47bff','dungeon-smoker':'#c4d4df','dungeon-hancock':'#ff87c0'};
 function enemyFlight(c,key,from,to,u,reduced=false){
  if(!(u>=0&&u<=1)||!from||!to)return;
  let hash=0;for(const ch of key)hash=(31*hash+ch.charCodeAt(0))>>>0;
  const color=elementColors[key]||'hsl('+hash%360+',95%,'+(58+(hash>>>8)%18)+'%)';
  const dx=to.x-from.x,dy=to.y-from.y,len=Math.hypot(dx,dy);
  const bend=(hash%3-1)*Math.min(24,len*.18),t=Math.min(1,u/.76);
  const point=p=>[from.x+dx*p,from.y+dy*p-bend*4*p*(1-p)];
  const [x,y]=point(t);
  c.save();c.globalAlpha*=Math.min(1,(1-u)*5);
  c.lineCap='round';c.lineJoin='round';
  if(!reduced){
   for(const [size,stroke] of [[9,'#10142b99'],[6,color],[2,'#fffde8']]){
    c.beginPath();
    for(let j=0;j<=6;j++)c.lineTo(...point(Math.max(0,t-(6-j)*Math.min(.07,7/(len||1)))));
    c.strokeStyle=stroke;c.lineWidth=size;c.stroke();
   }
  }
  c.translate(x,y);c.rotate(Math.atan2(dy-4*bend*(1-2*t),dx));
  c.strokeStyle=color;c.lineWidth=3;c.fillStyle='#ffffed';
  c.beginPath();
  if(t===1||reduced)c.arc(0,0,6+Math.max(0,u-.76)*52,0,Math.PI*2);
  else if(hash%3===0)c.ellipse(0,0,9,6,0,0,Math.PI*2);
  else{c.moveTo(12,0);c.lineTo(-9,-7);c.lineTo(hash%2?-2:-12,0);c.lineTo(-9,7);c.closePath();}
  if(t<1)c.fill();c.stroke();c.restore();
 }
 const api={enemyFlight,rangedTypes,data,frame,draw,preload,ready,duration,classify,projectile,impactStart,impactDuration,finishImpact,beamGeometry,step,drawProjectile,layout,statuses,drawStatuses,tideBindings,hasTide,drawTide};root.MareCombatVfx=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
