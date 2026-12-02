/* Scenery preview using the real arena Navigation. No combat, saves or daily-boss assignment. */
'use strict';
(()=>{
  const canvas=document.getElementById('arena-canvas'),ctx=canvas.getContext('2d');
  const renderer=globalThis.MareSevenBlades,meta=globalThis.DawnLuffyMetadata,source=globalThis.MareDailySwordArena;
  const loading=document.getElementById('loading'),status=document.getElementById('status'),referenceLabel=document.getElementById('reference-label');
  const controls={overview:document.getElementById('overview'),center:document.getElementById('center'),ambient:document.getElementById('ambient'),ambientValue:document.getElementById('ambient-value'),zoomValue:document.getElementById('zoom-value'),minus:document.getElementById('zoom-out'),plus:document.getElementById('zoom-in'),restart:document.getElementById('restart')};
  const reducedQuery=matchMedia('(prefers-reduced-motion: reduce)');
  const state={ready:false,error:null,referenceError:null,time:0,ambient:!reducedQuery.matches,zoom:1,overview:false,paused:false,route:[],destination:null,lastRouteResult:null};
  const map=globalThis.MareWorld?.maps['arena-espadachins'],camera=globalThis.MareWorld?new MareWorld.Camera():{};
  const hero={x:source?.spawn.x??1024,y:source?.spawn.y??1570,dir:'south',walking:false};
  const viewport={width:0,height:0,dpr:1},held=new Set(),images={};
  const referenceClock=globalThis.MareAmbientMotion?.createClock();
  let navigation=null,objects=[],reference=null,lastTime=0,raf=0,motionChosen=false;
  const clamp=(value,lo,hi)=>Math.max(lo,Math.min(hi,value));
  function announce(message){status.textContent=message;}
  function showError(error){state.error=String(error?.message||error);state.ready=false;loading.hidden=false;loading.classList.add('error');loading.textContent='Não foi possível abrir a arena. '+state.error;cancelAnimationFrame(raf);return false;}
  function syncControls(){
    controls.overview.setAttribute('aria-pressed',String(state.overview));controls.overview.textContent=state.overview?'Acompanhar':'Visão geral';
    controls.ambient.setAttribute('aria-pressed',String(state.ambient));controls.ambientValue.textContent=state.ambient?'ligado':'pausado';
    controls.zoomValue.textContent=state.overview?'Mapa':Math.round(state.zoom*100)+'%';
    controls.minus.disabled=!state.overview&&state.zoom<=.9;controls.plus.disabled=!state.overview&&state.zoom>=1.1;
  }
  function updateCamera(dt=0,snap=false){
    if(!map||!viewport.width)return;
    if(state.overview){
      const zoom=Math.min(viewport.width/map.width,viewport.height/map.height);camera.zoom=zoom;camera.width=viewport.width/zoom;camera.height=viewport.height/zoom;
      camera.x=(map.width-camera.width)/2;camera.y=(map.height-camera.height)/2;
    }else{
      camera.zoom=state.zoom;camera.width=Math.round(viewport.width/state.zoom);camera.height=Math.round(viewport.height/state.zoom);camera.update(hero,map,dt,snap);
    }
  }
  function resize(){
    const bounds=canvas.getBoundingClientRect();viewport.width=Math.max(1,Math.round(bounds.width));viewport.height=Math.max(1,Math.round(bounds.height));viewport.dpr=Math.min(2,devicePixelRatio||1);
    canvas.width=Math.round(viewport.width*viewport.dpr);canvas.height=Math.round(viewport.height*viewport.dpr);updateCamera(0,true);if(state.ready)render(state.time);
  }
  function setZoom(value){state.zoom=clamp(Math.round(value*20)/20,.9,1.1);state.overview=false;syncControls();updateCamera(0,true);return state.zoom;}
  function setAmbient(value){state.ambient=!!value;motionChosen=true;syncControls();return state.ambient;}
  function overview(value=!state.overview){state.overview=!!value;syncControls();updateCamera(0,true);return state.overview;}
  function reset(){
    if(!navigation)return false;
    const start=navigation.walkable(map.spawn.x,map.spawn.y)?map.spawn:navigation.nearest(map.spawn);
    if(!start)throw new Error('O ponto de chegada da arena não está acessível.');
    hero.x=start.x;hero.y=start.y;hero.dir='south';hero.walking=false;state.route=[];state.destination=null;state.overview=false;held.clear();
    updateCamera(0,true);syncControls();announce('De volta à chegada da arena.');return true;
  }
  function goTo(x,y){
    const requested=typeof x==='object'?{x:Number(x.x),y:Number(x.y)}:{x:Number(x),y:Number(y)};
    if(!state.ready||!Number.isFinite(requested.x)||!Number.isFinite(requested.y))return {ok:false,reason:'unavailable'};
    const route=navigation.path(hero,requested);
    if(!route.length){state.lastRouteResult={ok:false,requested,reason:'no-path'};announce('Não há caminho livre até esse ponto.');return state.lastRouteResult;}
    state.route=route;state.destination={...route[route.length-1]};state.overview=false;syncControls();updateCamera(0,true);
    state.lastRouteResult={ok:true,requested,target:{...state.destination},steps:route.length};announce('Caminhando pela arena.');return state.lastRouteResult;
  }
  function facing(dx,dy){if(Math.hypot(dx,dy)<.001)return;hero.dir=Math.abs(dx)>Math.abs(dy)?(dx<0?'west':'east'):(dy<0?'north':'south');}
  function step(dt){
    if(!state.ready)return;dt=clamp(dt,0,.1);state.time+=dt;const start={x:hero.x,y:hero.y};
    const dx=Number(held.has('ArrowRight')||held.has('KeyD'))-Number(held.has('ArrowLeft')||held.has('KeyA'));
    const dy=Number(held.has('ArrowDown')||held.has('KeyS'))-Number(held.has('ArrowUp')||held.has('KeyW'));
    if(dx||dy){
      state.route=[];state.destination=null;const distance=Math.hypot(dx,dy);navigation.move(hero,dx/distance*190*dt,dy/distance*190*dt);
      if(state.overview){state.overview=false;syncControls();}
    }else if(state.route.length){navigation.follow(hero,state.route,190,dt);if(!state.route.length)state.destination=null;}
    facing(hero.x-start.x,hero.y-start.y);hero.walking=Math.hypot(hero.x-start.x,hero.y-start.y)>.01;updateCamera(dt);return {x:hero.x,y:hero.y,walking:hero.walking};
  }
  function drawHero(seconds){
    const kind=hero.walking?'walk':'idle',dir=hero.dir==='west'?'east':hero.dir,clip=meta.clips[kind+'_brawler_bare'];
    const index=Math.floor(seconds*clip.fps)%clip.frames[dir].length,frame=clip.frames[dir][index],scale=105/clip.directions[dir].bodyHeight;
    const offset=hero.walking?(meta.worldPresentation?.walkOffsets?.walk_brawler_bare?.[hero.dir]?.[index]||0):0;
    ctx.save();ctx.translate(hero.x+offset*scale,hero.y);ctx.fillStyle='#15383845';ctx.beginPath();ctx.ellipse(0,1,15,5,0,0,Math.PI*2);ctx.fill();if(hero.dir==='west')ctx.scale(-1,1);
    ctx.drawImage(images[kind+'-'+dir],...frame.rect,-frame.anchor[0]*scale,-frame.anchor[1]*scale,512*scale,512*scale);ctx.restore();
  }
  function drawReference(seconds){
    if(!reference)return;
    const {image,clip}=reference,t=referenceClock.sample(seconds,!state.ambient),index=Math.floor(t*clip.fps)%clip.frames;
    const columns=Math.floor(image.width/clip.size),scale=118/(clip.bounds[0][3]-clip.bounds[0][1]);
    ctx.save();ctx.translate(source.bossSpawn.x,source.bossSpawn.y);ctx.fillStyle='#15383840';ctx.beginPath();ctx.ellipse(0,1,19,6,0,0,Math.PI*2);ctx.fill();
    ctx.drawImage(image,index%columns*clip.size,Math.floor(index/columns)*clip.size,clip.size,clip.size,-clip.anchor[0]*scale,-clip.anchor[1]*scale,clip.size*scale,clip.size*scale);ctx.restore();
  }
  function render(seconds=state.time){
    if(!state.ready)return;
    ctx.setTransform(viewport.dpr,0,0,viewport.dpr,0,0);ctx.clearRect(0,0,viewport.width,viewport.height);ctx.fillStyle='#1f7881';ctx.fillRect(0,0,viewport.width,viewport.height);ctx.save();
    ctx.scale(camera.zoom,camera.zoom);ctx.translate(-camera.x,-camera.y);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    renderer.ground(ctx,camera,camera.width,camera.height,seconds,!state.ambient);
    if(state.destination){ctx.strokeStyle='#fff0c5a8';ctx.lineWidth=1.4;ctx.beginPath();ctx.ellipse(state.destination.x,state.destination.y,12,5,0,0,Math.PI*2);ctx.stroke();}
    const queue=objects.filter(p=>p.x+p.w+40>camera.x&&p.x-40<camera.x+camera.width&&p.y+p.h+60>camera.y&&p.y-40<camera.y+camera.height).map(p=>({base:p.base??p.pivotY??p.y+p.h,object:p}));
    queue.push({base:hero.y,hero:true});if(reference)queue.push({base:source.bossSpawn.y,reference:true});queue.sort((a,b)=>a.base-b.base);
    for(const entry of queue)if(entry.hero)drawHero(seconds);else if(entry.reference)drawReference(seconds);else renderer.prop(ctx,entry.object,seconds,!state.ambient);
    renderer.foreground(ctx,camera,camera.width,camera.height,seconds,!state.ambient);ctx.restore();
    const b=source.bossSpawn;referenceLabel.hidden=!reference||b.x<camera.x||b.x>camera.x+camera.width||b.y<camera.y||b.y-118>camera.y+camera.height;
  }
  function frame(now){try{const dt=lastTime?Math.min(.05,(now-lastTime)/1000):0;lastTime=now;if(!state.paused)step(dt);render();raf=requestAnimationFrame(frame);}catch(error){showError(error);}}
  function renderAt(seconds){state.paused=true;state.time=Math.max(0,Number(seconds)||0);render(state.time);return {time:state.time,hero:{...hero},camera:{x:camera.x,y:camera.y,width:camera.width,height:camera.height,zoom:camera.zoom}};}
  function onKey(event,down){
    const movement=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyA','KeyS','KeyD'];
    if(!down){held.delete(event.code);return;}
    if(event.target.closest?.('input,textarea,select')||event.metaKey||event.ctrlKey||event.altKey)return;
    if(movement.includes(event.code)){event.preventDefault();held.add(event.code);}
    else if(!event.repeat&&event.code==='KeyM')overview();
    else if(!event.repeat&&event.code==='Escape'){state.route=[];state.destination=null;if(state.overview)overview(false);}
  }
  addEventListener('keydown',event=>onKey(event,true));addEventListener('keyup',event=>onKey(event,false));
  addEventListener('blur',()=>{held.clear();hero.walking=false;});addEventListener('resize',resize);document.addEventListener('visibilitychange',()=>{lastTime=0;held.clear();});
  canvas.addEventListener('pointerdown',event=>{if(event.button!==0)return;event.preventDefault();canvas.focus({preventScroll:true});const bounds=canvas.getBoundingClientRect();goTo(camera.x+(event.clientX-bounds.left)/camera.zoom,camera.y+(event.clientY-bounds.top)/camera.zoom);});
  canvas.addEventListener('wheel',event=>{event.preventDefault();setZoom(state.zoom+(event.deltaY<0?.05:-.05));},{passive:false});
  controls.overview.addEventListener('click',()=>overview());controls.center.addEventListener('click',()=>goTo(source.bossSpawn));controls.ambient.addEventListener('click',()=>setAmbient(!state.ambient));
  controls.minus.addEventListener('click',()=>setZoom(state.zoom-.05));controls.plus.addEventListener('click',()=>setZoom(state.zoom+.05));controls.restart.addEventListener('click',reset);
  for(const button of document.querySelectorAll('[data-key]')){
    const release=event=>{event.preventDefault();held.delete(button.dataset.key);};
    button.addEventListener('pointerdown',event=>{event.preventDefault();button.setPointerCapture(event.pointerId);held.add(button.dataset.key);});
    button.addEventListener('pointerup',release);button.addEventListener('pointercancel',release);button.addEventListener('lostpointercapture',()=>held.delete(button.dataset.key));
  }
  reducedQuery.addEventListener('change',event=>{if(!motionChosen){state.ambient=!event.matches;syncControls();}});
  function loadImage(file){return new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(new Error('Imagem indisponível: '+file));image.src=file;});}
  async function loadReference(){
    const clip=globalThis.MareDailySwordBossArtData?.actors?.['daily-mihawk']?.clips?.idle?.south;if(!clip)return;
    try{reference={clip,image:await loadImage(new URL('../../../'+clip.image,location.href).href)};}catch(error){state.referenceError=error.message;}
  }
  async function start(){
    if(!renderer||!map||!meta||!source)throw new Error('Os módulos de cenário ou personagem não carregaram.');
    await Promise.all([renderer.prepare(),loadReference(),...['idle','walk'].flatMap(kind=>['north','south','east'].map(async dir=>{images[kind+'-'+dir]=await loadImage('../dawn/assets/luffy/luffy-'+kind+'-'+dir+'.png');}))]);
    navigation=new MareWorld.Navigation(map,16);objects=renderer.props();state.ready=true;reset();resize();syncControls();loading.hidden=true;announce('Arena pronta. Clique no terreno ou use WASD e as setas para explorar o cenário.');raf=requestAnimationFrame(frame);return true;
  }
  const preview={state,camera,hero,viewport,goTo,reset,renderAt,render,step,setZoom,setAmbient,overview,resume(){state.paused=false;lastTime=0;},get navigation(){return navigation;},get objects(){return objects;},get map(){return map;},get rendererState(){return renderer?.snapshot();},get reference(){return reference;}};
  globalThis.__sevenBladesPreview=preview;resize();syncControls();preview.ready=start().catch(showError);
})();
