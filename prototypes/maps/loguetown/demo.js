/* Local art preview: real Loguetown renderer and game navigation, no saves. */
'use strict';
(() => {
  const $=id=>document.getElementById(id),canvas=$('city-canvas'),ctx=canvas.getContext('2d');
  const mini=$('minimap'),miniCtx=mini.getContext('2d'),miniBase=document.createElement('canvas');
  miniBase.width=mini.width;miniBase.height=mini.height;
  // Cache the static ground only when the whole city is visible. The normal
  // game-sized view still uses native terrain chunks; water and objects remain live.
  const overviewTerrain={create(images,createCanvas){
    const terrain=globalThis.MareLoguetownLivingTerrain.create(images,createCanvas);let snapshot;
    return {...terrain,draw(context,view,w,h){
      if(w>=4096&&h>=3072){
        if(!snapshot){snapshot=document.createElement('canvas');snapshot.width=2048;snapshot.height=1536;const c=snapshot.getContext('2d');c.scale(.5,.5);terrain.draw(c,{x:0,y:0},4096,3072);}
        context.drawImage(snapshot,0,0,4096,3072);return true;
      }
      return terrain.draw(context,view,w,h);
    }};
  }};
  const renderer=globalThis.MareLoguetownLiving?.create({terrainFactory:overviewTerrain}),meta=globalThis.DawnLuffyMetadata;
  const source=globalThis.MareLoguetownLayout?.source;
  const map=source&&globalThis.MareMapExports?.build('loguetown');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)'),held=new Set(),images={};
  const state={ready:false,error:null,time:0,ambient:!reduced.matches,zoom:1,overview:false,minimap:innerWidth>600,paused:false,route:[],destination:null,lastRouteResult:null};
  const hero={x:2048,y:2736,dir:'south',walking:false},camera={x:0,y:0,width:0,height:0,zoom:1};
  const viewport={width:0,height:0,dpr:1},clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const goal=id=>source?.goals.find(p=>p.id===id);
  const locations={porto:{...source?.spawn,title:'Cais de Loguetown'},praca:{...goal('plataforma'),title:'Praça da Execução'},mercado:{...goal('mercado'),title:'Mercado de Loguetown'},quartel:{...goal('quartel'),title:'Quartel da Marinha'}};
  let navigation,objects=[],lastTime=0,lastMini=0,toastTimer=0,raf=0;

  function announce(message){$('status').textContent=message;$('status').classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('status').classList.remove('visible'),3300);}
  function fail(error){state.error=String(error?.message||error);state.ready=false;$('loading').hidden=false;$('loading').classList.add('error');$('loading-text').textContent='Não foi possível abrir Loguetown. '+state.error;document.querySelector('.spinner').hidden=true;cancelAnimationFrame(raf);console.error(error);}
  function controls(){
    $('overview').setAttribute('aria-pressed',String(state.overview));$('overview-text').textContent=state.overview?'Acompanhar':'Visão geral';
    $('overview').setAttribute('aria-label',state.overview?'Acompanhar o personagem':'Visão geral do mapa');
    $('ambient').setAttribute('aria-pressed',String(state.ambient));$('ambient-value').textContent=state.ambient?'ligado':'pausado';
    $('ambient').title=state.ambient?'Pausar animações do ambiente (P)':'Ativar animações do ambiente (P)';
    $('minimap-panel').hidden=!state.minimap;$('minimap-toggle').setAttribute('aria-expanded',String(state.minimap));
    $('zoom-value').textContent=state.overview?'Mapa':Math.round(state.zoom*100)+'%';
    $('zoom-out').disabled=!state.overview&&state.zoom<=.9;$('zoom-in').disabled=!state.overview&&state.zoom>=1.1;
  }
  function updateCamera(dt=0,snap=false){
    if(!map)return;
    if(state.overview){
      camera.zoom=Math.min((viewport.width-24)/map.width,(viewport.height-104)/map.height);
      camera.width=viewport.width/camera.zoom;camera.height=viewport.height/camera.zoom;
      camera.x=(map.width-camera.width)/2;camera.y=(map.height-camera.height)/2;return;
    }
    camera.zoom=state.zoom;camera.width=viewport.width/state.zoom;camera.height=viewport.height/state.zoom;
    const x=camera.width>=map.width?(map.width-camera.width)/2:clamp(hero.x-camera.width*.5,0,map.width-camera.width);
    const y=camera.height>=map.height?(map.height-camera.height)/2:clamp(hero.y-camera.height*.58,0,map.height-camera.height);
    const blend=snap?1:1-Math.exp(-Math.max(0,dt)*10);camera.x+=(x-camera.x)*blend;camera.y+=(y-camera.y)*blend;
  }
  function resize(){const r=canvas.getBoundingClientRect();viewport.width=Math.max(1,r.width);viewport.height=Math.max(1,r.height);viewport.dpr=Math.min(2,devicePixelRatio||1);canvas.width=Math.round(r.width*viewport.dpr);canvas.height=Math.round(r.height*viewport.dpr);updateCamera(0,true);if(state.ready)render();}
  function setZoom(value){state.zoom=clamp(Math.round(value*20)/20,.9,1.1);state.overview=false;controls();updateCamera(0,true);return state.zoom;}
  function overview(value=!state.overview){state.overview=!!value;controls();updateCamera(0,true);return state.overview;}
  function setMinimap(value=!state.minimap){state.minimap=!!value;lastMini=0;controls();return state.minimap;}
  function setAmbient(value){state.ambient=!!value&&!reduced.matches;renderer?.setPaused(!state.ambient);controls();if(value&&reduced.matches)announce('O dispositivo está configurado para reduzir animações.');return state.ambient;}
  function clearMovement(){held.clear();state.route=[];state.destination=null;hero.walking=false;document.querySelectorAll('.held').forEach(b=>b.classList.remove('held'));}
  function visit(id){
    if(!state.ready||!locations[id])return false;
    const requested=locations[id],point=navigation.walkable(requested.x,requested.y)?requested:navigation.nearest(requested);
    if(!point)return false;
    clearMovement();Object.assign(hero,{x:point.x,y:point.y,dir:'south'});state.overview=false;controls();updateCamera(0,true);
    if(innerWidth<=600)$('visits').open=false;canvas.focus({preventScroll:true});announce('Visitando '+requested.title+'.');return true;
  }
  function goTo(x,y){
    const requested=typeof x==='object'?{x:Number(x.x),y:Number(x.y)}:{x:Number(x),y:Number(y)};
    if(!state.ready||!Number.isFinite(requested.x)||!Number.isFinite(requested.y))return {ok:false,reason:'unavailable'};
    if(requested.x<0||requested.y<0||requested.x>map.width||requested.y>map.height)return {ok:false,reason:'outside-map'};
    const route=navigation.path(hero,requested);
    if(!route.length){announce('Escolha um caminho livre perto desse ponto.');return state.lastRouteResult={ok:false,requested,reason:'no-path'};}
    state.route=route;state.destination={...route.at(-1)};state.overview=false;controls();updateCamera(0,true);
    return state.lastRouteResult={ok:true,requested,target:{...state.destination},steps:route.length};
  }
  function step(dt){
    if(!state.ready)return;dt=clamp(dt,0,.1);state.time+=dt;const from={x:hero.x,y:hero.y};
    const dx=Number(held.has('KeyD')||held.has('ArrowRight'))-Number(held.has('KeyA')||held.has('ArrowLeft'));
    const dy=Number(held.has('KeyS')||held.has('ArrowDown'))-Number(held.has('KeyW')||held.has('ArrowUp'));
    if(dx||dy){state.route=[];state.destination=null;const d=Math.hypot(dx,dy);navigation.move(hero,dx/d*210*dt,dy/d*210*dt);if(state.overview){state.overview=false;controls();}}
    else if(state.route.length){navigation.follow(hero,state.route,210,dt);if(!state.route.length)state.destination=null;}
    const mx=hero.x-from.x,my=hero.y-from.y;hero.walking=Math.hypot(mx,my)>.01;
    if(hero.walking)hero.dir=Math.abs(mx)>Math.abs(my)?(mx<0?'west':'east'):(my<0?'north':'south');
    updateCamera(dt);return {x:hero.x,y:hero.y,walking:hero.walking};
  }
  function drawHero(seconds){
    const kind=hero.walking?'walk':'idle',dir=hero.dir==='west'?'east':hero.dir,clip=meta.clips[kind+'_brawler_bare'];
    const index=Math.floor(seconds*clip.fps)%8,frame=clip.frames[dir][index],scale=meta.runtimeWorldHeight/clip.directions[dir].bodyHeight;
    const offset=hero.walking?(meta.worldPresentation.walkOffsets.walk_brawler_bare[hero.dir]?.[index]||0):0;
    ctx.save();ctx.translate(hero.x,hero.y);ctx.fillStyle='#12343b50';ctx.beginPath();ctx.ellipse(0,1,15,5,0,0,Math.PI*2);ctx.fill();
    ctx.translate(offset*scale,0);if(hero.dir==='west')ctx.scale(-1,1);ctx.imageSmoothingEnabled=false;
    ctx.drawImage(images[kind+'-'+dir],...frame.rect,-frame.anchor[0]*scale,-frame.anchor[1]*scale,512*scale,512*scale);ctx.restore();
  }
  function drawWorld(target,view,seconds,actor=false){
    renderer.ground(target,view,view.width,view.height,seconds,!state.ambient);
    if(actor&&state.destination){target.save();target.strokeStyle='#ffdf91';target.lineWidth=1.5;target.beginPath();target.ellipse(state.destination.x,state.destination.y,12,6,0,0,Math.PI*2);target.stroke();target.restore();}
    let drawn=false;
    for(const prop of objects){
      if(actor&&!drawn&&hero.y<prop.base){drawHero(seconds);drawn=true;}
      renderer.drawProp(target,prop,seconds);
    }
    if(actor&&!drawn)drawHero(seconds);
    renderer.foreground(target,view,view.width,view.height,seconds);
  }
  function makeMini(){const c=miniBase.getContext('2d');c.save();c.scale(mini.width/map.width,mini.height/map.height);drawWorld(c,{x:0,y:0,width:map.width,height:map.height},0);c.restore();}
  function drawMini(){
    if(!state.minimap||state.time-lastMini<.12&&lastMini)return;lastMini=state.time;
    miniCtx.clearRect(0,0,mini.width,mini.height);miniCtx.drawImage(miniBase,0,0);const sx=mini.width/map.width,sy=mini.height/map.height;
    miniCtx.strokeStyle='#fff1b48c';miniCtx.lineWidth=1;miniCtx.strokeRect(camera.x*sx,camera.y*sy,camera.width*sx,camera.height*sy);
    miniCtx.fillStyle='#ffe49a';miniCtx.strokeStyle='#142d35';miniCtx.lineWidth=2;miniCtx.beginPath();miniCtx.arc(hero.x*sx,hero.y*sy,4,0,Math.PI*2);miniCtx.fill();miniCtx.stroke();
    const district=source.districts.reduce((a,b)=>Math.hypot(hero.x-a.x,hero.y-a.y)<Math.hypot(hero.x-b.x,hero.y-b.y)?a:b);$('district').textContent=district.name;
  }
  function render(seconds=state.time){
    if(!state.ready)return;ctx.setTransform(viewport.dpr,0,0,viewport.dpr,0,0);ctx.fillStyle='#225967';ctx.fillRect(0,0,viewport.width,viewport.height);
    ctx.save();ctx.scale(camera.zoom,camera.zoom);ctx.translate(-camera.x,-camera.y);drawWorld(ctx,camera,seconds,true);ctx.restore();drawMini();
  }
  function frame(now){try{const dt=lastTime?Math.min(.05,(now-lastTime)/1000):0;lastTime=now;if(!state.paused&&!document.hidden)step(dt);render();raf=requestAnimationFrame(frame);}catch(error){fail(error);}}
  function renderAt(seconds){state.paused=true;state.time=Math.max(0,Number(seconds)||0);render();return {time:state.time,hero:{...hero},camera:{...camera}};}
  function key(event,down){
    if(!down){held.delete(event.code);return;}
    if(event.ctrlKey||event.metaKey||event.altKey||event.target.closest?.('input,textarea,select'))return;
    if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.code)){event.preventDefault();held.add(event.code);}
    else if(!event.repeat){if(event.code==='KeyM')overview();if(event.code==='KeyN')setMinimap();if(event.code==='KeyP')setAmbient(!state.ambient);if(event.code==='Escape'){overview(false);$('visits').open=false;}}
  }
  addEventListener('keydown',e=>key(e,true));addEventListener('keyup',e=>key(e,false));addEventListener('blur',clearMovement);addEventListener('resize',resize);
  document.addEventListener('visibilitychange',()=>{lastTime=0;if(document.hidden)clearMovement();});
  canvas.addEventListener('pointerdown',e=>{if(e.button!==0)return;e.preventDefault();canvas.focus({preventScroll:true});const r=canvas.getBoundingClientRect();goTo(camera.x+(e.clientX-r.left)/camera.zoom,camera.y+(e.clientY-r.top)/camera.zoom);});
  canvas.addEventListener('contextmenu',e=>e.preventDefault());canvas.addEventListener('wheel',e=>{e.preventDefault();setZoom(state.zoom+(e.deltaY<0?.05:-.05));},{passive:false});
  mini.addEventListener('pointerdown',e=>{if(e.button!==0)return;e.preventDefault();const r=mini.getBoundingClientRect();goTo((e.clientX-r.left)/r.width*map.width,(e.clientY-r.top)/r.height*map.height);canvas.focus({preventScroll:true});});
  $('overview').addEventListener('click',()=>overview());$('minimap-toggle').addEventListener('click',()=>setMinimap());$('ambient').addEventListener('click',()=>setAmbient(!state.ambient));
  $('zoom-in').addEventListener('click',()=>setZoom(state.zoom+.05));$('zoom-out').addEventListener('click',()=>setZoom(state.zoom-.05));
  for(const button of document.querySelectorAll('[data-visit]'))button.addEventListener('click',()=>visit(button.dataset.visit));
  for(const button of document.querySelectorAll('[data-key]')){
    const release=()=>{held.delete(button.dataset.key);button.classList.remove('held');};
    button.addEventListener('pointerdown',e=>{e.preventDefault();button.setPointerCapture(e.pointerId);held.add(button.dataset.key);button.classList.add('held');});
    button.addEventListener('pointerup',release);button.addEventListener('pointercancel',release);button.addEventListener('lostpointercapture',release);
  }
  reduced.addEventListener('change',e=>{if(e.matches)setAmbient(false);});
  globalThis.__loguetownPreview={state,hero,player:hero,camera,viewport,locations,map,renderer,goTo,visit,setZoom,setAmbient,setMinimap,overview,step,render,renderAt,resume(){state.paused=false;lastTime=0;},get navigation(){return navigation;},get objects(){return objects;}};
  async function start(){
    if(!renderer||!map||!meta||!globalThis.MareWorld)throw new Error('Arquivos do cenário ou personagem não encontrados.');
    const sheets=renderer.prepare();
    await Promise.all([...Object.entries(sheets).map(([key,image])=>new Promise((resolve,reject)=>{
      if(image.complete){image.naturalWidth?resolve():reject(new Error('Imagem indisponível: '+key));return;}
      image.addEventListener('load',resolve,{once:true});image.addEventListener('error',()=>reject(new Error('Imagem indisponível: '+key)),{once:true});
    })),...['idle','walk'].flatMap(kind=>['south','north','east'].map(dir=>new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>{images[kind+'-'+dir]=image;resolve();};image.onerror=()=>reject(new Error('Personagem indisponível: '+kind+'/'+dir));image.src='../dawn/assets/luffy/luffy-'+kind+'-'+dir+'.png';}))) ]);
    if(renderer.state()!=='ready')throw new Error('O conjunto de arte de Loguetown está incompleto.');
    navigation=new MareWorld.Navigation(map,16);objects=renderer.props();
    if(!navigation.walkable(hero.x,hero.y))throw new Error('A chegada do porto não está acessível.');
    renderer.setPaused(!state.ambient);makeMini();state.ready=true;resize();controls();$('loading').hidden=true;
    announce(innerWidth<=600?'Toque no chão ou use o direcional para explorar.':'Explore com WASD, setas ou clique no chão.');raf=requestAnimationFrame(frame);
  }
  if(innerWidth<=600)$('visits').open=false;resize();controls();start().catch(fail);
})();
