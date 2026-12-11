'use strict';
// Draw-only adapter for confirmed peer effects. No controller, damage, collision,
// input, cooldown or character state is advanced here.
((root)=>{
 const modules={akuma_doru_doru:'MareDoru',akuma_mato_mato:'MareRankC',akuma_horu_horu:'MareRankC',
  akuma_bomu_bomu:'MareRankCExpansion',akuma_kobu_kobu:'MareRankCExpansion',akuma_ushi_bison:'MareRankCExpansion',
  akuma_hana_hana:'MareRankB',akuma_beta_beta:'MareRankB',akuma_jiki_jiki:'MareJiki',akuma_hoya_hoya:'MareHoya',
  akuma_inu_wolf:'MareWolf',akuma_ushi_giraffe:'MareUshi'};
 const sheets=new Map(),clock=()=>root.performance?.now?.()??Date.now();
 function image(url){
  if(!url||typeof root.Image!=='function')return null;
  const previous=sheets.get(url);
  if(!previous||previous.failed&&clock()>=previous.retryAt){
   const im=new root.Image(),entry={image:im,ready:false,promise:null,attempt:(previous?.attempt||0)+1,failed:false,retryAt:Infinity};sheets.set(url,entry);
   entry.promise=new Promise(resolve=>{
    let settled=false;
    const done=ok=>{if(settled)return;settled=true;entry.ready=ok&&im.naturalWidth>0;entry.failed=!entry.ready;
     if(entry.failed)entry.retryAt=clock()+Math.min(8000,1000*2**Math.min(3,entry.attempt-1));resolve(entry.ready);};
    im.onload=()=>done(true);im.onerror=()=>done(false);im.src=url;
    if(im.decode)im.decode().then(()=>done(true),()=>done(false));
   });
  }
  return sheets.get(url);
 }
 const fruit=id=>root.MareAkuma?.byId(id);
 function preload(id){
  const work=[root[modules[id]]?.preload?.(),root.MareZoanArt?.preloadVfx?.(id)];
  if(id==='akuma_supa_supa')work.push(root.MareSupaArt?.preload?.());
  if(['akuma_kuku_kuku','akuma_beri_beri'].includes(id))work.push(root.MareSkillRemake?.preloadFallback('fruit:'+id,()=>image(fruit(id)?.skill_sprite_sheet)?.promise)??image(fruit(id)?.skill_sprite_sheet)?.promise);
  return Promise.all(work);
 }
 function sheet(c,id,x,y,age,{last=false,scale=1}={}){
  const f=fruit(id);if(!f)return false;const cols=f.skill_columns||1,frames=f.skill_frames||1,cell=f.skill_frame_size||48,size=f.skill_render_size||cell,durationMs=frames/(f.skill_fps||12)*1000,binding='fruit:'+id;
  if(root.MareSkillRemake?.draw(c,binding,{x,y,elapsedMs:last?durationMs:age*1000,durationMs,mode:last?'hold':'once',width:size*scale,height:size*scale}))return true;
  if(root.MareSkillRemake?.shouldFallback(binding)===false)return false;
  const entry=image(f.skill_sprite_sheet),im=entry?.image;if(!entry?.ready)return false;
  if(im.naturalWidth<cols*cell||im.naturalHeight<Math.ceil(frames/cols)*cell)return false;
  const frame=last?frames-1:Math.min(frames-1,Math.floor(Math.max(0,age)*(f.skill_fps||12)));
  c.save();c.imageSmoothingEnabled=false;
  c.drawImage(im,frame%cols*cell,Math.floor(frame/cols)*cell,cell,cell,
   Math.round(x-size*(f.skill_anchor_x??.5)*scale),Math.round(y-size*(f.skill_anchor_y??1)*scale),Math.round(size*scale),Math.round(size*scale));
  c.restore();return true;
 }
 const active=(v,e)=>e&&Number.isFinite(e.started)&&Number.isFinite(e.until)&&v.now>=e.started&&v.now<e.until;
 const buffs=v=>(v?.effects?.buffs||[]).filter(e=>active(v,e));
 const bodyScale=v=>buffs(v).some(e=>e.kind==='horu')?(root.MareRankC?.rules.horu.scale||1):1;
 function drawBody(c,visual,actor,body,x=actor.x,y=actor.y){
  if(actor.hp>0){
   const split=buffs(visual).find(e=>e.kind==='beri-separation');
   if(split&&sheet(c,'akuma_beri_beri',x,y,visual.now-split.started))return true;
   const scale=bodyScale(visual);
   if(scale!==1){c.save();c.translate(x,y);c.scale(scale,scale);try{return body(c,0,0);}finally{c.restore();}}
  }
  return body(c,x,y);
 }
 const facing=(d,fallback)=>Array.isArray(d)?Math.abs(d[0])>Math.abs(d[1])?(d[0]<0?'left':'right'):(d[1]<0?'back':'front'):d||fallback||'front';
 const elapsed=(v,e,milliseconds=false)=>Math.max(0,(e.elapsed||0)+Math.max(0,v.now-(e.at??v.now))*(milliseconds?1000:1));
 function draw(c,visual,hero,targets=[],layer='front'){
  const effects=visual?.effects;if(!effects||hero.hp<=0)return false;
  const now=visual.now,front=layer==='front',back=layer==='back',live=list=>(list||[]).filter(e=>active(visual,e));let shown=false;
  const paint=ok=>{shown=!!ok||shown;};
  const target=e=>{const actor=targets.find(t=>String(t.id)===String(e.targetId));return actor?(actor.hp>0&&actor.alive!==false?actor:null):e.point;};
  for(const e of live(effects.buffs)){
   const age=(now-e.started)*1000;
   if(e.kind==='ushi')paint(root.MareZoanArt?.drawRework(c,front?'giraffe-front':'giraffe-back',hero.x,hero.y,age/1000));
   else if(e.kind==='bison')paint(root.MareZoanArt?.drawRework(c,front?'bison-front':'bison-back',hero.x,hero.y,age/1000));
   else if(e.kind==='wolf'&&back)paint(root.MareWolf?.drawEffect(c,'aura',hero.x,hero.y,age));
   else if(e.kind==='supa'&&back){const art=root.MareSupaArt?.animations.shield;if(art)paint(root.MareSupaArt.draw(c,null,'shield',hero.x,hero.y-32,age,{loop:true,scale:120/art.frames[0].w}));}
   else if(e.kind==='horu'&&front){const X=root.MareRankC,aura=X?.rules.horu.mutationVfx;if(aura)paint(X.draw(c,'mutation',hero.x,hero.y+aura.offsetY,age,{width:aura.width,height:aura.height}));}
  }
  if(back)for(const e of live(effects.actions)){
   const kind={ushi:'giraffe-sweep',wolf:'wolf-trail',bison:'bison-dust'}[e.kind];
   if(kind&&!(e.kind==='wolf'&&Number.isFinite(e.finished)&&now>=e.finished))paint(root.MareZoanArt?.drawRework(c,kind,hero.x,hero.y,now-e.started,{direction:facing(e.direction,hero.direction)}));
  }
  for(const e of live(effects.bursts)){
   const age=(now-e.started)*1000;
   if(e.kind==='zoan-vfx'){
    const behind=['akuma_tori_albatroz','akuma_uma_uma'].includes(visual.fruitId);
    if(back===behind)paint(root.MareZoanArt?.drawVfx(c,visual.fruitId,hero.x,hero.y,{time:age/1000,scale:74/48,direction:hero.direction}));
   }else if(e.kind==='horu-heal'){
    const X=root.MareRankC,scale=bodyScale(visual);if(!X)continue;
    c.save();if(front){c.beginPath();c.rect(e.x-120*scale,e.y-52*scale,240*scale,160*scale);c.clip();}
    paint(X.draw(c,'heal',e.x,e.y-36*scale,age*X.rules.horu.healPlaybackRate,{width:120*scale,height:120*scale,loop:false}));c.restore();
   }else if(front){
    if(e.kind==='supa-slash'){const art=root.MareSupaArt?.animations.slash;if(art)paint(root.MareSupaArt.draw(c,null,'slash',e.x,e.y,age,{scale:(root.MareAkuma?.supaRules.radius||64)*2/art.frames[0].w}));}
    else if(e.kind==='beta-burst')paint(root.MareRankB?.drawBurst(c,e,age));
    else if(e.kind==='bomu-impact')paint(root.MareRankCExpansion?.drawEffect(c,e.key==='1'?'breath':'bomb',e.x,e.y-24,age,{width:e.key==='1'?96:256,mode:'impact',mirror:e.key==='1'}));
    else if(e.kind==='jiki-impact')paint(root.MareJiki?.draw(c,e.projectile==='mass'?'blast':'rocket',e.x,e.y,age,{width:e.projectile==='mass'?320:96,phase:e.projectile==='mass'?'once':'impact',angle:e.projectile==='rocket'?(e.angle||0)+Math.PI/4:0}));
    else if(e.kind==='neko-slash'){const hit=target(e)||e;paint(root.MareZoanArt?.drawRework(c,'leopard',hit.x,hit.y-32,age/1000,{index:Math.floor(e.started*6)}));}
   }
  }
  const genie=effects.genie;
  if(active(visual,genie)&&root.MareHoya){
   if(back)paint(root.MareHoya.drawEffect(c,'summoner',hero.x,hero.y-38,(now-genie.started)*1000,{width:128,height:128}));
   else{
    const delta=Math.max(0,now-(genie.at??now)),remaining=Math.max(0,(genie.attackRemaining||0)-delta),duration=genie.attackDuration||0;
    const shownGenie={...genie,walking:Math.max(0,(genie.walking||0)-delta),scale:genie.scale||1,
     clock:{snapshot:()=>({locked:remaining>0&&duration>0,progress:duration>0?Math.max(0,Math.min(1,1-remaining/duration)):0,hitFrameRatio:root.MareHoya.rules.hitFrameRatio})}};
    if(genie.buffUntil>now)paint(root.MareHoya.drawEffect(c,'buff',genie.x,genie.y-64*shownGenie.scale,(now-genie.started)*1000,{width:128*shownGenie.scale,height:128*shownGenie.scale}));
    paint(root.MareHoya.drawActor(c,shownGenie,now));
   }
  }
  if(!front)return shown;
  for(const e of live(effects.shots)){
   if(e.kind==='doru')paint(root.MareDoru?.draw(c,{...e,elapsed:elapsed(visual,e,true)}));
   else if(e.kind==='mato')paint(root.MareRankC?.draw(c,'axe',e.x,e.y-32,elapsed(visual,e)*1000,{width:56}));
   else if(e.kind==='bomu'&&now>=(e.launch??e.started))paint(root.MareRankCExpansion?.drawEffect(c,e.key==='1'?'breath':'bomb',e.x,e.y-24,elapsed(visual,e)*1000,{width:64,mode:'flight'}));
  }
  for(const e of live(effects.jobs)){
   const t=target(e),age=(now-e.started)*1000;if(!t)continue;
   if(e.kind==='root'){paint(root.MareRankB?.drawTether(c,hero,t,age));paint(root.MareRankB?.drawLegs(c,t,age));}
   else paint(root.MareRankB?.draw(c,e.kind,t.x,t.y-40,age,{width:104,height:104}));
  }
  for(const e of live(effects.flags))paint(root.MareRankCExpansion?.drawEffect(c,e.kind,e.x,e.y-32,(now-e.started)*1000,{width:64,mode:e.kind==='deposition'?'hold':'loop'}));
  for(const e of live(effects.marks)){const t=target(e);if(t)paint(root.MareRankC?.draw(c,'mark',t.x,t.y-32,(now-e.started)*1000,{width:72,charges:e.charges}));}
  for(const e of live(effects.food))if(now>=e.ready)paint(sheet(c,'akuma_kuku_kuku',e.x,e.y,now-e.started,{last:true}));
  const charge=effects.jikiCharge,J=root.MareJiki;
  if(J&&active(visual,charge)){const age=(now-charge.started)*1000,scale=J.chargeValues(age).scale;paint(J.draw(c,'charge',hero.x,hero.y-120-48*scale,age,{width:96*scale,assembling:true}));}
  for(const e of live(effects.jikiShots)){
   const mass=e.kind==='mass',lift=mass?24+((e.lift||24)-24)*(1-Math.min(1,(e.travel||0)/(e.initialDistance||1))):24;
   paint(J?.draw(c,mass?'charge':'rocket',e.x,e.y-lift,elapsed(visual,e)*1000,{width:mass?96*(e.scale||1):96,freezeAge:6,phase:mass?'assembled':'flight',angle:mass?0:(e.angle||0)+Math.PI/4}));
  }
  return shown;
 }
 const api={preload,draw,drawBody,bodyScale};root.MarePeerFruitArt=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
