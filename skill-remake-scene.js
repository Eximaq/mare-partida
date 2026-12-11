'use strict';
/* Read-only presentation prepass. These collectors never cast, step, hit,
 * advance a replay clock, or retain an actor/cast between frames. */
((root)=>{
 const finite=Number.isFinite,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const point=p=>p&&finite(p.x)&&finite(p.y)?p:null;
 function createCollector(renderer=root.MareSkillRemake){
  let viewport=null;
  function begin(options={}){viewport=options.viewport||null;renderer?.beginFrame(options);}
  function emit(binding,id,p,age,life,extra={}){
   if(!point(p)||!finite(age)||age<0||finite(life)&&life>0&&age>=life)return false;
   return renderer?.submitEffectLight(binding,{id,x:p.x,y:p.y,elapsedMs:age*1000,durationMs:finite(life)&&life>0?life*1000:undefined,mode:'loop',...extra})||false;
  }
  function advanced(state,now,hero,targets=[],namespace='fruit'){
   if(!state||!finite(now))return;
   const byId=new Map(targets.map(t=>[String(t.id),t])),target=j=>byId.get(String(j.targetId));
   const life=j=>finite(j.duration)?j.duration:finite(j.until)&&finite(j.started)?j.until-j.started:undefined;
   for(const j of state.rankS?.jobs||[]){
    const age=now-j.started,duration=life(j),id=namespace+':s:'+(j.id??j.kind+':'+j.started),enemy=target(j);
    if(j.kind==='fireRain'){
     for(const [i,shot]of (j.shots||[]).entries())if(!shot.hit&&point(shot.point)){
      const t=clamp((now-shot.released)/.25,0,1),p={x:shot.point.x,y:shot.top+(shot.point.y-shot.top)*t};
      emit('rank-s:fireRain',id+':'+i,p,now-shot.released,.25,{width:52});
     }continue;
    }
    let key=j.kind,p=j;
    if(j.kind==='guraBuff'){key='guraAura';p=hero||j;}
    else if(j.kind==='hieFreeze')p=enemy||j.origin;
    else if(j.kind==='phoenixDash'){key='phoenixFlame';p=age>=.49&&j.hit?enemy:j.origin;}
    else if(j.kind==='vortex')p=hero||j.origin;
    else if(['blackHole','liberation','guraCrack','guraSkull','phoenixTotem'].includes(j.kind))p=j.origin;
    if(j.kind==='hieBird'&&Math.abs(j.direction?.[1])>Math.abs(j.direction?.[0]))key='hieBirdDirections:'+(j.direction[1]<0?'north':'south');
    emit('rank-s:'+key,id,p,age,duration,{width:j.kind==='pillar'?179:128});
   }
   for(const [i,b]of (state.rankS?.burns||[]).entries()){
    const enemy=target(b);if(enemy&&enemy.hp>0&&enemy.alive!==false)emit('rank-s:burn',namespace+':burn:'+i,enemy,now-b.started,b.until-b.started,{width:32});
   }
   if(state.room)emit('rank-a:room',namespace+':room',state.room,now-state.room.started,state.room.until-state.room.started,{width:640});
   for(const [i,j]of (state.jobs||[]).entries()){
    const p=['kiss','mellow'].includes(j.kind)?point(j)||j.origin:target(j)||j.point||j.origin;
    emit('rank-a:'+j.kind,namespace+':a:'+(j.id??i),p,now-j.started,life(j),{width:128});
   }
   const expansion=state.expansion;
   for(const [i,j]of (expansion?.jobs||[]).entries()){
    const enemy=target(j),age=now-j.started,duration=life(j),id=namespace+':expansion:'+(j.id??i);
    let binding='rank-a:'+j.kind,p=point(j)||enemy||j.point||j.origin;
    if(['hydra','gasBomb','redPoison'].includes(j.kind)){
     binding='paramecia:doku:'+j.kind;
     if(j.kind==='gasBomb'&&point(j.origin)&&point(j.point)){const t=clamp(age/Math.max(.001,j.duration),0,1);p={x:j.origin.x+(j.point.x-j.origin.x)*t,y:j.origin.y+(j.point.y-j.origin.y)*t};}
     else if(j.kind==='redPoison')p=j.point;
    }else if(['overheat','parasite','tamaito'].includes(j.kind)){
     binding='paramecia:ito:'+(j.kind==='parasite'?'parasite-front':j.kind);if(j.kind==='overheat')p=hero;
     if(j.kind==='tamaito'){
      for(const [n,shot]of (j.shots||[]).entries())if(enemy&&point(j.origin)){
       const d=Math.hypot(enemy.x-j.origin.x,enemy.y-j.origin.y),ageShot=now-shot.released,t=clamp(ageShot*1000/Math.max(1,d),0,1);
       emit('paramecia:ito:'+(shot.hit?'tamaito-impact':'tamaito'),id+':'+n,shot.hit?enemy:{x:j.origin.x+(enemy.x-j.origin.x)*t,y:j.origin.y+(enemy.y-j.origin.y)*t},shot.hit?ageShot-d/1000:ageShot,shot.hit?.16:Math.max(.001,d/1000),{width:96});
      }continue;
     }
    }
    emit(binding,id,p,age,duration,{width:128});
   }
   if(expansion?.dome)emit('rank-a:bariDome',namespace+':dome',hero,now-expansion.dome.started,expansion.dome.until-expansion.dome.started,{width:150});
   for(const [i,field]of (expansion?.fields||[]).entries()){
    const p=point(field)||field.tiles?.[Math.floor((field.tiles?.length||0)/2)];
    emit('rank-a:poison',namespace+':field:'+i,p,now-field.started,field.until-field.started,{width:160});
   }
  }
  function peer(visual,hero,targets=[],namespace='peer'){
   if(!visual||hero?.hp<=0)return;
   const now=visual.now;if(!finite(now))return;advanced(visual.advanced,now,hero,targets,namespace);
   const e=visual.effects||{},live=v=>v&&finite(v.started)&&finite(v.until)&&now>=v.started&&now<v.until;
   const send=(binding,v,id,p=v,width=96)=>emit(binding,namespace+':'+id,p,now-v.started,v.until-v.started,{width});
   for(const [i,v]of (e.buffs||[]).entries())if(live(v)){
    const binding={supa:'supa:shield',wolf:'wolf:aura',horu:'rank-c:mutation',ushi:'zoan:giraffe-front',bison:'zoan:bison-front'}[v.kind];
    if(binding)send(binding,v,'buff:'+i,hero,128);
   }
   for(const [i,v]of (e.bursts||[]).entries())if(live(v)){
    const binding=v.kind==='bomu-impact'?'rank-c-expansion:'+(v.key==='1'?'breath':'bomb'):v.kind==='jiki-impact'?'jiki:'+(v.projectile==='mass'?'blast:once':'rocket:impact'):
     ({'supa-slash':'supa:slash','horu-heal':'rank-c:heal','beta-burst':'rank-b:burst','neko-slash':'zoan:leopard'})[v.kind];
    if(binding)send(binding,v,'burst:'+i,v,128);
   }
   for(const [i,v]of (e.shots||[]).entries())if(live(v)){
    const binding=v.kind==='doru'?'doru:'+v.key+':'+v.phase:v.kind==='mato'?'rank-c:axe':v.kind==='bomu'?'rank-c-expansion:'+(v.key==='1'?'breath':'bomb'):null;
    if(binding)send(binding,v,'shot:'+i,v,64);
   }
   for(const [i,v]of (e.jikiShots||[]).entries())if(live(v)&&v.kind!=='mass')send('jiki:rocket:flight',v,'rocket:'+i,v,96);
   for(const [i,v]of (e.flags||[]).entries())if(live(v))send('rank-c-expansion:'+v.kind,v,'flag:'+i,v,64);
   if(live(e.genie)){send('hoya:summoner',e.genie,'summoner',hero,128);if(e.genie.buffUntil>now)send('hoya:buff',e.genie,'genie',e.genie,128);}
  }
  function local(world,session,epoch,namespace='local'){
   const now=world?.time,hero=world?.hero;if(!session||!finite(now)||!finite(epoch)||!point(hero)||hero.hp<=0)return;
   const nativeDuration=(module,key,first=0)=>{const effect=root[module]?.effects?.[key];return (first?(effect?.frames||[]).slice(first).reduce((sum,f)=>sum+f.duration,0):effect?.duration??(effect?.frames||[]).reduce((sum,f)=>sum+f.duration,0))/1000||1;};
   const byId=new Map((world.mobs||[]).filter(m=>m.alive!==false&&m.hp>0).map(m=>[String(m.id),m]));
   for(const [binding,start,end]of [
    ['supa:shield','supaShieldStartedAt','supaShieldUntil'],['wolf:aura','wolfAuraStartedAt','wolfAuraUntil'],
    ['zoan:giraffe-front','ushiBuffStartedAt','ushiBuffUntil'],['zoan:bison-front','bisonShellStarted','bisonShellUntil'],['rank-c:mutation','horuBuffStarted','horuBuffUntil']
   ])if(session[end]>epoch)emit(binding,namespace+':'+binding,hero,(epoch-session[start])/1000,(session[end]-session[start])/1000,{width:128});
   for(const [i,f]of (session.horuHealFx||[]).entries())emit('rank-c:heal',namespace+':heal:'+i,f.member||hero,(epoch-f.started)/1000,nativeDuration('MareRankC','heal')/(root.MareRankC?.rules.horu.healPlaybackRate||1),{width:120});
   for(const [i,f]of (session.rankBBursts||[]).entries())emit('rank-b:burst',namespace+':burst:'+i,f,now-f.started,nativeDuration('MareRankB','burst'),{width:256});
   for(const [i,j]of (session.rankBJobs||[]).entries()){
    const enemy=byId.get(String(j.targetId));if(!enemy)continue;
    const duration=j.kind==='root'?enemy.betaRootUntil-j.started:j.kind==='choke'?(root.MareRankB?.chokeEnd||0)/1000:nativeDuration('MareRankB',j.kind);
    emit('rank-b:'+(j.kind==='root'?'slime':j.kind),namespace+':b:'+i,enemy,now-j.started,duration,{width:104});
    if(j.kind==='root')emit('rank-b:tether',namespace+':tether:'+i,{x:(hero.x+enemy.x)/2,y:(hero.y+enemy.y)/2},now-j.started,duration,{width:96});
   }
   for(const [i,p]of (session.doruProjectiles||[]).entries())if(!p.done)emit('doru:'+p.key+':'+p.phase,namespace+':doru:'+i,p,p.elapsed/1000,['flight','root'].includes(p.phase)?undefined:(root.MareDoru?.phaseDuration(p.key,p.phase)||1000)/1000,{phase:p.phase,width:80});
   for(const [i,p]of (session.rankCProjectiles||[]).entries())if(!p.done)emit('rank-c:axe',namespace+':axe:'+i,p,p.elapsed,undefined,{width:56});
   for(const m of byId.values())if(m.hasMatoMark&&m.matoMarkUntil>epoch)emit('rank-c:mark-hold',namespace+':mark:'+m.id,m,(epoch-m.matoMarkedAt)/1000,(m.matoMarkUntil-m.matoMarkedAt)/1000,{width:72});
   for(const [i,flag]of (session.kobuFlags||[]).entries())emit('rank-c-expansion:'+flag.kind,namespace+':flag:'+i,flag,(epoch-flag.started)/1000,(flag.until-flag.started)/1000,{width:64,mode:flag.kind==='deposition'?'hold':'loop'});
   for(const [i,p]of (session.expansionShots||[]).entries())if(!p.done&&now>=p.launch)emit('rank-c-expansion:'+(p.key==='1'?'breath':'bomb'),namespace+':bomu:'+i,p,p.elapsed,undefined,{phase:'flight',width:64});
   for(const [i,f]of (session.expansionFx||[]).entries()){
    const first=f.kind==='breath'?7:15;emit('rank-c-expansion:'+f.kind,namespace+':bomu-impact:'+i,f,now-f.started,nativeDuration('MareRankCExpansion',f.kind,first),{phase:'impact',width:f.kind==='bomb'?256:96});
   }
   for(const [i,p]of (session.jikiShots||[]).entries())if(!p.done&&p.kind!=='mass')emit('jiki:rocket:flight',namespace+':rocket:'+i,p,p.elapsed,undefined,{phase:'flight',width:96});
   for(const [i,f]of (session.jikiFx||[]).entries()){
    const phase=f.kind==='rocket'?'impact':'once';emit('jiki:'+f.kind+':'+phase,namespace+':jiki-impact:'+i,f,now-f.started,nativeDuration('MareJiki',f.kind,phase==='impact'?root.MareJiki?.rules.flightFrames||0:0),{phase,width:f.kind==='blast'?320:96});
   }
   const g=session.genie;
   if(g?.hp>0&&now<g.until&&(!g.realUntil||epoch<g.realUntil)){
    emit('hoya:summoner',namespace+':summoner',hero,now-g.started,g.until-g.started,{width:128});
    if(now<g.buffUntil&&(!g.buffRealUntil||epoch<g.buffRealUntil))emit('hoya:buff',namespace+':genie',g,now-g.started,g.until-g.started,{width:128*(g.scale||1)});
   }
   for(const [i,f]of (world.fx||[]).entries()){
    const binding=f.wolfImpact?'wolf:bleed':f.supaVfx?'supa:'+f.supaVfx:f.fruit?'fruit:'+f.fruit:null;
    if(binding)emit(binding,namespace+':fx:'+i,f,f.wolfImpact?now-f.started:f.supaVfx?(epoch-f.startedAt)/1000:f.max-f.life,f.max,{width:96});
   }
  }
  function combat(hits=[],projectiles=[],now,namespace='combat'){
   const data=root.MareCombatVfx?.data;
   for(const [i,fx]of hits.entries()){
    if(fx.started===null||!finite(fx.started))continue;
    const effect=data?.effects[fx.kind],age=now-fx.started,rate=fx.rate||effect?.playbackRate||1;
    const life=effect?.activeSeconds?effect.activeSeconds+(root.MareCombatVfx?.duration(fx.kind,effect.loopFrames)||0)/1000:
     finite(fx.clipMs)?fx.clipMs/rate/1000:effect?.duration?effect.duration/rate/1000:1;
    const binding=fx.kind==='mareRestauradora'&&root.MareCombatVfx?.hasTide(fx.actor?.direction)?root.MareCombatVfx.tideBindings(fx.actor?.direction)[1]:renderer?.has('class:'+fx.kind)?'class:'+fx.kind:'combat:'+fx.kind;
    emit(binding,namespace+':hit:'+(fx.id??i),fx.actor||fx,age,life,{width:fx.radius?fx.radius*2:effect?.worldWidth||96});
   }
   for(const [i,p]of projectiles.entries())if(p.phase!=='done'){
    const phase=p.phase==='impact'?'impact':'flight',duration=phase==='impact'?(root.MareCombatVfx?.impactDuration(p)||1000)/1000:undefined;
    emit('combat:'+p.kind,namespace+':projectile:'+(p.id??i),p,(p.elapsed||0)/1000,duration,{phase,width:p.kind==='cyborg'?128:80});
   }
  }
  function haki(rt,hero,now,namespace='haki'){
   if(!rt||!point(hero))return;
   const dir=({front:'south',back:'north',left:'west',right:'west',east:'west'})[hero.direction]||hero.direction||'south';
   if(rt.active==='armament')emit('haki:armament-'+dir,namespace+':armament',hero,now,undefined,{width:128});
   else if(rt.active==='observation'){
    if(rt.dodgeFX>0)emit('haki:dodge-'+dir+'-back',namespace+':dodge',hero,.35-rt.dodgeFX,.35,{width:128});
    else if(rt.eyeFX>0&&dir!=='north')emit('haki:focus-'+dir,namespace+':focus',hero,.25-rt.eyeFX,.25,{width:128});
   }
   if(rt.kingFX>0)emit('haki:conqueror',namespace+':king',rt.kingOrigin,.8-rt.kingFX,.8,{width:(rt.kingOrigin?.radius||180)*2});
  }
  function actors(list=[],now,namespace='arena'){
   const targets=list.map(a=>({...a,...a.hero,alive:a.hp>0}));
   for(const a of list)if(a.hp>0){const hero={...a,...a.hero},visual=a.sampledFruit||a.fruitVisual;if(visual)peer({...visual,now:finite(visual.now)?visual.now:now},hero,targets,namespace+':'+a.id);haki(a.haki,hero,now,namespace+':'+a.id+':haki');}
  }
  function events(list=[],actors=[],namespace='events'){
   for(const [i,event]of list.entries()){
    if(!['damage','hit'].includes(event.type)||!(event.amount>0))continue;
    const origin=actors.find(a=>a.id===event.actorId),target=actors.find(a=>a.id===(event.targetId||event.id));if(!origin||!target)continue;
    const kind=root.MareCombatVfx?.classify({source:event.source==='fruit'?'fruit':'class',classId:origin.classId,fruitId:event.fruitId||origin.fruitId,skillKey:event.skillKey,category:event.category,damageType:event.damageType});
    if(kind)emit('combat:'+kind,namespace+':'+(event.seq??i),target.hero||target,event.ageMs/1000,(root.MareCombatVfx?.duration(kind)||1000)/1000,{width:70});
   }
  }
  function draw(ctx,actors=[],view=viewport){if(!renderer||!view)return;renderer.drawGround(ctx,view);renderer.drawContactShadows(ctx,actors.filter(a=>a.hp===undefined||a.hp>0),view);}
  return Object.freeze({begin,advanced,peer,local,combat,haki,actors,events,draw});
 }
 const api=Object.freeze({createCollector,...createCollector()});root.MareSkillRemakeScene=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
