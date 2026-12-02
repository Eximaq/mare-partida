/* Standalone art review. Uses the game's navigation and real modular renderer;
 * does not load game.js, access an account or write a save. */
'use strict';
(() => {
  const canvas=document.getElementById('park-canvas'),ctx=canvas.getContext('2d');
  const minimap=document.getElementById('minimap'),mini=minimap.getContext('2d');
  const renderer=globalThis.MareArlongPark,meta=globalThis.DawnLuffyMetadata;
  const map=globalThis.MareWorld?.maps.arlong||globalThis.MareMapExports?.build('arlong');
  const source=globalThis.MareMapExportData?.arlong;
  const loading=document.getElementById('loading'),status=document.getElementById('status'),districtLabel=document.getElementById('district');
  const controls=Object.fromEntries(['overview','ambient','ambient-value','zoom-value','zoom-out','zoom-in','courtyard','port'].map(id=>[id,document.getElementById(id)]));
  const reducedQuery=matchMedia('(prefers-reduced-motion: reduce)');
  const state={ready:false,error:null,time:0,ambient:!reducedQuery.matches,zoom:1,overview:false,paused:false,route:[],destination:null,lastRouteResult:null};
  const camera=globalThis.MareWorld?new MareWorld.Camera():{};
  const hero={x:1536,y:2080,dir:'south',walking:false};
  const viewport={width:0,height:0,dpr:1},held=new Set(),images={};
  const movementKeys=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyA','KeyS','KeyD'];
  let navigation=null,objects=[],lastTime=0,raf=0,motionChosen=false,miniGround=null;
  const clamp=(value,lo,hi)=>Math.max(lo,Math.min(hi,value));
  const announce=message=>{status.textContent=message;};
  function showError(error){
    state.error=String(error?.message||error);state.ready=false;loading.hidden=false;loading.classList.add('error');
    loading.textContent='Não foi possível abrir Arlong Park. '+state.error+' Recarregue a página para tentar novamente.';cancelAnimationFrame(raf);
  }
  function syncControls(){
    controls.overview.setAttribute('aria-pressed',String(state.overview));
    controls.overview.textContent=state.overview?'Acompanhar':'Visão geral';
    controls.ambient.setAttribute('aria-pressed',String(state.ambient));
    controls['ambient-value'].textContent=state.ambient?'ligado':'pausado';
    controls['zoom-value'].textContent=state.overview?'Mapa':Math.round(state.zoom*100)+'%';
    controls['zoom-out'].disabled=!state.overview&&state.zoom<=.9;
    controls['zoom-in'].disabled=!state.overview&&state.zoom>=1.1;
  }
  function updateCamera(dt=0,snap=false){
    if(!map||!viewport.width)return;
    if(state.overview){
      const z=Math.min(viewport.width/map.width,viewport.height/map.height);
      camera.zoom=z;camera.width=viewport.width/z;camera.height=viewport.height/z;
      camera.x=(map.width-camera.width)/2;camera.y=(map.height-camera.height)/2;
    }else{
      camera.zoom=state.zoom;camera.width=viewport.width/state.zoom;camera.height=viewport.height/state.zoom;
      camera.update(hero,map,dt,snap);
    }
  }
  function resize(){
    const bounds=canvas.getBoundingClientRect();
    viewport.width=Math.max(1,Math.round(bounds.width));viewport.height=Math.max(1,Math.round(bounds.height));viewport.dpr=Math.min(2,devicePixelRatio||1);
    canvas.width=Math.round(viewport.width*viewport.dpr);canvas.height=Math.round(viewport.height*viewport.dpr);
    updateCamera(0,true);if(state.ready)render();
  }
  function setZoom(value){state.zoom=clamp(Math.round(value*20)/20,.9,1.1);state.overview=false;syncControls();updateCamera(0,true);return state.zoom;}
  function setAmbient(value){state.ambient=!!value;motionChosen=true;syncControls();return state.ambient;}
  function overview(value=!state.overview){state.overview=!!value;syncControls();updateCamera(0,true);return state.overview;}
  function visit(place='port'){
    if(!navigation)return false;
    const requested=place==='courtyard'?{x:1536,y:1030}:map.spawn;
    const destination=navigation.walkable(requested.x,requested.y)?requested:navigation.nearest(requested);
    if(!destination)throw new Error('Esse ponto de observação não está acessível.');
    hero.x=destination.x;hero.y=destination.y;hero.dir='south';hero.walking=false;
    state.route=[];state.destination=null;state.overview=false;held.clear();
    updateCamera(0,true);syncControls();announce(place==='courtyard'?'Praça do Palácio.':'Passarela do Porto.');return true;
  }
  function goTo(x,y){
    const requested=typeof x==='object'?{x:Number(x.x),y:Number(x.y)}:{x:Number(x),y:Number(y)};
    if(!state.ready||!Number.isFinite(requested.x)||!Number.isFinite(requested.y))return {ok:false,reason:'unavailable'};
    const route=navigation.path(hero,requested);
    if(!route.length){state.lastRouteResult={ok:false,requested,reason:'no-path'};announce('Não há caminho livre até esse ponto.');return state.lastRouteResult;}
    state.route=route;state.destination={...route[route.length-1]};state.overview=false;syncControls();updateCamera(0,true);
    state.lastRouteResult={ok:true,requested,target:{...state.destination},steps:route.length};announce('Caminhando pelo parque.');return state.lastRouteResult;
  }
  function step(dt){
    if(!state.ready)return;
    dt=clamp(dt,0,.1);state.time+=dt;const start={x:hero.x,y:hero.y};
    const dx=Number(held.has('ArrowRight')||held.has('KeyD'))-Number(held.has('ArrowLeft')||held.has('KeyA'));
    const dy=Number(held.has('ArrowDown')||held.has('KeyS'))-Number(held.has('ArrowUp')||held.has('KeyW'));
    if(dx||dy){
      state.route=[];state.destination=null;const length=Math.hypot(dx,dy);navigation.move(hero,dx/length*190*dt,dy/length*190*dt);
      if(state.overview){state.overview=false;syncControls();}
    }else if(state.route.length){navigation.follow(hero,state.route,190,dt);if(!state.route.length)state.destination=null;}
    const mx=hero.x-start.x,my=hero.y-start.y;
    hero.walking=Math.hypot(mx,my)>.01;
    if(hero.walking)hero.dir=Math.abs(mx)>Math.abs(my)?(mx<0?'west':'east'):(my<0?'north':'south');
    updateCamera(dt);
  }
  function drawHero(seconds){
    const kind=hero.walking?'walk':'idle',dir=hero.dir==='west'?'east':hero.dir,clip=meta.clips[kind+'_brawler_bare'];
    const frameIndex=Math.floor(seconds*clip.fps)%8,frame=clip.frames[dir][frameIndex],scale=105/clip.directions[dir].bodyHeight;
    const offset=hero.walking?(meta.worldPresentation?.walkOffsets?.walk_brawler_bare?.[hero.dir]?.[frameIndex]||0):0;
    ctx.save();ctx.translate(hero.x+offset*scale,hero.y);ctx.fillStyle='#12363e45';ctx.beginPath();ctx.ellipse(0,1,15,5,0,0,Math.PI*2);ctx.fill();
    if(hero.dir==='west')ctx.scale(-1,1);
    ctx.drawImage(images[kind+'-'+dir],...frame.rect,-frame.anchor[0]*scale,-frame.anchor[1]*scale,512*scale,512*scale);ctx.restore();
  }
  function buildMinimap(){
    miniGround=document.createElement('canvas');miniGround.width=minimap.width;miniGround.height=minimap.height;
    const c=miniGround.getContext('2d');c.fillStyle='#246d7b';c.fillRect(0,0,minimap.width,minimap.height);c.save();c.scale(minimap.width/map.width,minimap.height/map.height);
    function shape(points){c.beginPath();points.forEach((p,i)=>i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y));c.closePath();}
    c.fillStyle='#bfb898';for(const area of source.walkableAreas){shape(area);c.fill();}
    c.fillStyle='#349ba3';for(const water of source.waterAreas){shape(water);c.fill();}
    c.fillStyle='#665c49';for(const p of source.props)for(const foot of p.feet||[])c.fillRect(foot.x,foot.y,foot.w,foot.h);
    c.fillStyle='#a95a4b';c.fillRect(1010,170,1040,710);c.restore();
  }
  function drawMinimap(){
    mini.drawImage(miniGround,0,0);const sx=minimap.width/map.width,sy=minimap.height/map.height;
    mini.strokeStyle='#f5e1adbb';mini.lineWidth=1;mini.strokeRect(Math.max(0,camera.x*sx)+.5,Math.max(0,camera.y*sy)+.5,Math.min(map.width,camera.width)*sx-1,Math.min(map.height,camera.height)*sy-1);
    mini.fillStyle='#fff0bb';mini.beginPath();mini.arc(hero.x*sx,hero.y*sy,2.8,0,Math.PI*2);mini.fill();
    const district=source.districts.reduce((best,p)=>Math.hypot(hero.x-p.x,hero.y-p.y)<Math.hypot(hero.x-best.x,hero.y-best.y)?p:best,source.districts[0]);
    if(districtLabel.textContent!==district.name)districtLabel.textContent=district.name;
  }
  function render(seconds=state.time){
    if(!state.ready)return;
    ctx.setTransform(viewport.dpr,0,0,viewport.dpr,0,0);ctx.clearRect(0,0,viewport.width,viewport.height);ctx.fillStyle='#176e87';ctx.fillRect(0,0,viewport.width,viewport.height);ctx.save();
    ctx.scale(camera.zoom,camera.zoom);ctx.translate(-camera.x,-camera.y);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    const paused=!state.ambient||document.hidden;
    renderer.ground(ctx,camera,camera.width,camera.height,seconds,paused);
    if(state.destination){ctx.save();ctx.strokeStyle='#fff0c5aa';ctx.lineWidth=1.5;ctx.beginPath();ctx.ellipse(state.destination.x,state.destination.y,12,5,0,0,Math.PI*2);ctx.stroke();ctx.restore();}
    const queue=objects.filter(p=>p.x+p.w+50>camera.x&&p.x-50<camera.x+camera.width&&p.y+p.h+70>camera.y&&p.y-50<camera.y+camera.height).map(p=>({base:p.base??p.pivotY??p.y+p.h,object:p}));
    queue.push({base:hero.y,hero:true});queue.sort((a,b)=>a.base-b.base);
    for(const item of queue)if(item.hero)drawHero(seconds);else renderer.prop(ctx,item.object,seconds,paused);
    renderer.foreground(ctx,camera,camera.width,camera.height,seconds,paused);ctx.restore();drawMinimap();
  }
  function frame(now){
    try{
      const dt=lastTime?Math.min(.05,(now-lastTime)/1000):0;lastTime=now;
      if(!state.paused&&!document.hidden)step(dt);render();raf=requestAnimationFrame(frame);
    }catch(error){showError(error);}
  }
  function renderAt(seconds){state.paused=true;state.time=Math.max(0,Number(seconds)||0);render();return {time:state.time,hero:{...hero},camera:{x:camera.x,y:camera.y,width:camera.width,height:camera.height,zoom:camera.zoom}};}
  function onKey(event,down){
    if(!down&&movementKeys.includes(event.code)){held.delete(event.code);return;}
    if(event.target.closest?.('button,input,textarea,select')||event.metaKey||event.ctrlKey||event.altKey)return;
    if(movementKeys.includes(event.code)){event.preventDefault();if(down)held.add(event.code);}
    else if(down&&!event.repeat&&event.code==='KeyM')overview();
    else if(down&&!event.repeat&&event.code==='Escape') {state.route=[];state.destination=null;if(state.overview)overview(false);}
  }
  addEventListener('keydown',event=>onKey(event,true));addEventListener('keyup',event=>onKey(event,false));
  addEventListener('blur',()=>{held.clear();hero.walking=false;});addEventListener('resize',resize);
  document.addEventListener('visibilitychange',()=>{lastTime=0;held.clear();});
  canvas.addEventListener('pointerdown',event=>{
    if(event.button!==0)return;event.preventDefault();canvas.focus({preventScroll:true});const r=canvas.getBoundingClientRect();
    goTo(camera.x+(event.clientX-r.left)/camera.zoom,camera.y+(event.clientY-r.top)/camera.zoom);
  });
  canvas.addEventListener('wheel',event=>{event.preventDefault();setZoom(state.zoom+(event.deltaY<0?.05:-.05));},{passive:false});
  minimap.addEventListener('pointerdown',event=>{
    if(event.button!==0)return;event.preventDefault();const r=minimap.getBoundingClientRect();
    goTo((event.clientX-r.left)/r.width*map.width,(event.clientY-r.top)/r.height*map.height);
  });
  controls.overview.addEventListener('click',()=>overview());controls.ambient.addEventListener('click',()=>setAmbient(!state.ambient));
  controls['zoom-out'].addEventListener('click',()=>setZoom(state.zoom-.05));controls['zoom-in'].addEventListener('click',()=>setZoom(state.zoom+.05));
  controls.courtyard.addEventListener('click',()=>visit('courtyard'));controls.port.addEventListener('click',()=>visit('port'));
  for(const button of document.querySelectorAll('[data-key]')){
    const release=event=>{event.preventDefault();held.delete(button.dataset.key);};
    button.addEventListener('pointerdown',event=>{event.preventDefault();button.setPointerCapture(event.pointerId);held.add(button.dataset.key);});
    button.addEventListener('pointerup',release);button.addEventListener('pointercancel',release);button.addEventListener('lostpointercapture',()=>held.delete(button.dataset.key));
    button.addEventListener('keydown',event=>{if(event.code==='Space'||event.code==='Enter'){event.preventDefault();held.add(button.dataset.key);}});
    button.addEventListener('keyup',event=>{if(event.code==='Space'||event.code==='Enter')release(event);});
    button.addEventListener('blur',()=>held.delete(button.dataset.key));
  }
  reducedQuery.addEventListener('change',event=>{if(!motionChosen){state.ambient=!event.matches;syncControls();}});
  globalThis.__arlongPreview={state,camera,hero,viewport,goTo,visit,renderAt,render,step,setZoom,setAmbient,overview,resume(){state.paused=false;lastTime=0;},get navigation(){return navigation;},get objects(){return objects;},get map(){return map;}};
  async function start(){
    if(!renderer||!map||!source||!meta)throw new Error('Os módulos de cenário ou personagem não carregaram.');
    await Promise.all([renderer.prepare(),...['idle','walk'].flatMap(kind=>['north','south','east'].map(dir=>new Promise((resolve,reject)=>{
      const image=new Image();image.onload=()=>{images[kind+'-'+dir]=image;resolve();};image.onerror=()=>reject(new Error('Sprite do personagem indisponível: '+kind+'/'+dir));image.src='../dawn/assets/luffy/luffy-'+kind+'-'+dir+'.png';
    })))]);
    if(renderer.state()!=='ready')throw new Error('Não foi possível preparar o cenário.');
    navigation=new MareWorld.Navigation(map,16);objects=renderer.props();buildMinimap();state.ready=true;visit('port');resize();syncControls();loading.hidden=true;
    announce('Arlong Park pronto. Clique no terreno ou use WASD e as setas para caminhar.');raf=requestAnimationFrame(frame);
  }
  resize();syncControls();start().catch(showError);
})();
