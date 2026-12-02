/* Isolated Alubarna review using the live renderer and authoritative navigation.
 * This page does not load accounts, saves, rewards or combat encounters. */
'use strict';
(() => {
  const $=id=>document.getElementById(id),canvas=$('world'),ctx=canvas.getContext('2d',{alpha:false});
  const renderer=globalThis.MareAlubarnaLiving,source=globalThis.MareAlubarnaCityLayout?.source;
  const world=globalThis.MareWorld,cameraProfile=globalThis.DawnCameraProfile,meta=globalThis.DawnLuffyMetadata;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)'),keys=new Set(),touches=new Map(),images={};
  const destinations=['alubarna-01','alubarna-02','alubarna-03','alubarna-04','alubarna-05'];
  const state={ready:false,error:null,destination:destinations[0],overview:false,zoom:1,ambient:!reduced.matches,time:0,playerTime:0,route:[],target:null};
  const hero={...(source?.spawn||{x:1536,y:1536}),dir:'south',walking:false,walkTime:0};
  const camera={x:0,y:0,width:1,height:1,zoom:1},viewport={width:1,height:1,dpr:1};
  let map=null,navigation=null,objects=[],previous=null,noticeTimer=0,frameHandle=0;
  const codes={KeyW:'up',ArrowUp:'up',KeyS:'down',ArrowDown:'down',KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right'};

  function announce(message){$('status').textContent=message;$('status').hidden=false;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('status').hidden=true,2600);}
  function clearMovement(){keys.clear();touches.clear();state.route=[];state.target=null;hero.walking=false;hero.walkTime=0;document.querySelectorAll('.touch-pad .held').forEach(button=>button.classList.remove('held'));}
  function updateControls(){
    $('overview').setAttribute('aria-pressed',String(state.overview));$('follow').setAttribute('aria-pressed',String(!state.overview));
    $('ambient').setAttribute('aria-pressed',String(state.ambient));$('ambient').textContent=state.ambient?'Ambiente ativo':'Ambiente pausado';
    $('zoom-value').textContent=state.overview?'Mapa':Math.round(state.zoom*100)+'%';
    $('zoom-out').disabled=state.overview||state.zoom<=.9;$('zoom-in').disabled=state.overview||state.zoom>=1.1;
    $('destination').value=state.destination;
  }
  function updateCamera(dt=0,snap=false){
    if(!map||!cameraProfile)return;
    Object.assign(camera,state.overview?cameraProfile.fitOverview(map,viewport):cameraProfile.update(camera,hero,map,viewport,{zoom:state.zoom,dt,snap}));
  }
  function resize(){
    const bounds=canvas.getBoundingClientRect();viewport.width=Math.max(1,bounds.width);viewport.height=Math.max(1,bounds.height);viewport.dpr=Math.min(devicePixelRatio||1,2);
    canvas.width=Math.round(viewport.width*viewport.dpr);canvas.height=Math.round(viewport.height*viewport.dpr);updateCamera(0,true);render();
  }
  function setOverview(value){state.overview=!!value;updateControls();updateCamera(0,true);render();return state.overview;}
  function setZoom(value){state.zoom=cameraProfile.normalizeZoom(value);state.overview=false;updateControls();updateCamera(0,true);render();return state.zoom;}
  function setAmbient(value,notify=false){
    state.ambient=!!value&&!reduced.matches;updateControls();render();
    if(value&&reduced.matches&&notify)announce('O movimento reduzido está ativo neste dispositivo.');
    return state.ambient;
  }
  function updateDistrict(){
    if(!source?.districts?.length)return;
    const district=source.districts.reduce((best,item)=>Math.hypot(hero.x-item.x,hero.y-item.y)<Math.hypot(hero.x-best.x,hero.y-best.y)?item:best,source.districts[0]);
    $('district').textContent=hero.y>1900?'Portão Sul':district.name;
  }
  function selectDestination(id,{initial=false}={}){
    if(!destinations.includes(id))return false;
    const next=globalThis.MareMapExports.build(id),nav=new world.Navigation(next,next.navigationCell,10);
    // All five destinations share the same current geometry. Retain the position
    // whenever it is valid; the fallback is the actual map arrival, never a new encounter.
    const point=nav.walkable(hero.x,hero.y)?{x:hero.x,y:hero.y}:nav.nearest(next.spawn);
    if(!point)throw new Error('A chegada de Alubarna não está acessível.');
    clearMovement();map=next;navigation=nav;state.destination=id;Object.assign(hero,point);updateControls();updateCamera(0,true);updateDistrict();render();
    if(!initial)announce('Destino '+(destinations.indexOf(id)+1)+' de Alubarna selecionado.');return true;
  }
  function reset(){
    if(!state.ready)return;clearMovement();const point=navigation.walkable(map.spawn.x,map.spawn.y)?map.spawn:navigation.nearest(map.spawn);
    if(!point)return;Object.assign(hero,point,{dir:'south'});state.overview=false;updateControls();updateCamera(0,true);updateDistrict();render();canvas.focus({preventScroll:true});announce('De volta à chegada da cidade.');
  }
  function goTo(x,y){
    if(!state.ready||!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0||x>map.width||y>map.height)return false;
    const route=navigation.path(hero,{x,y});
    if(!route.length){announce('Escolha um ponto livre do caminho.');return false;}
    clearMovement();state.route=route;state.target={...route.at(-1)};canvas.focus({preventScroll:true});return true;
  }
  function step(dt){
    const active=new Set([...keys,...touches.values()].map(code=>codes[code]));
    let dx=Number(active.has('right'))-Number(active.has('left')),dy=Number(active.has('down'))-Number(active.has('up'));
    const x=hero.x,y=hero.y;
    if(dx||dy){state.route=[];state.target=null;const distance=Math.hypot(dx,dy);navigation.move(hero,dx/distance*210*dt,dy/distance*210*dt);}
    else if(state.route.length){navigation.follow(hero,state.route,210,dt);if(!state.route.length)state.target=null;}
    dx=hero.x-x;dy=hero.y-y;hero.walking=Math.hypot(dx,dy)>.01;
    if(hero.walking){hero.dir=Math.abs(dx)>Math.abs(dy)?dx>0?'east':'west':dy>0?'south':'north';hero.walkTime+=dt;}else hero.walkTime=0;
    updateCamera(dt);updateDistrict();
  }
  function drawHero(){
    const kind=hero.walking?'walk':'idle',direction=hero.dir==='west'?'east':hero.dir,clip=meta.clips[kind+'_brawler_bare'];
    const time=hero.walking?hero.walkTime:state.playerTime,index=Math.floor(time*clip.fps)%8,frame=clip.frames[direction][index],scale=meta.runtimeWorldHeight/clip.directions[direction].bodyHeight;
    const offset=hero.walking?(meta.worldPresentation.walkOffsets.walk_brawler_bare[hero.dir]?.[index]||0):0;
    ctx.save();ctx.translate(hero.x,hero.y);ctx.fillStyle='#2f332c4a';ctx.beginPath();ctx.ellipse(0,1,15,5,0,0,Math.PI*2);ctx.fill();
    ctx.translate(offset*scale,0);if(hero.dir==='west')ctx.scale(-1,1);ctx.imageSmoothingEnabled=false;
    ctx.drawImage(images[kind+'-'+direction],...frame.rect,-frame.anchor[0]*scale,-frame.anchor[1]*scale,512*scale,512*scale);ctx.restore();
  }
  function render(){
    if(!state.ready)return;ctx.setTransform(viewport.dpr,0,0,viewport.dpr,0,0);ctx.fillStyle='#c8b080';ctx.fillRect(0,0,viewport.width,viewport.height);
    ctx.save();ctx.scale(camera.zoom,camera.zoom);ctx.translate(-camera.x,-camera.y);
    const paused=!state.ambient||reduced.matches||document.hidden;
    renderer.ground(ctx,camera,camera.width,camera.height,state.time,paused);
    if(state.target){ctx.save();ctx.strokeStyle='#c28b3e';ctx.lineWidth=1.5;ctx.beginPath();ctx.ellipse(state.target.x,state.target.y,13,6,0,0,Math.PI*2);ctx.stroke();ctx.restore();}
    const visible=objects.filter(p=>p.x+p.w+40>=camera.x&&p.x-40<=camera.x+camera.width&&p.base+40>=camera.y&&p.y-100<=camera.y+camera.height);
    const layers=world.sortDepth([{kind:'hero',y:hero.y},...visible.map(p=>({kind:'prop',y:p.base,p}))]);
    for(const item of layers)if(item.kind==='hero')drawHero();else renderer.prop(ctx,item.p,state.time,paused);
    renderer.foreground(ctx,camera,camera.width,camera.height,state.time,paused);ctx.restore();
  }
  function frame(at){
    const dt=previous===null?0:Math.min(.05,Math.max(0,(at-previous)/1000));previous=at;
    if(state.ready&&!document.hidden){state.time+=dt;state.playerTime+=dt;step(dt);render();}
    frameHandle=requestAnimationFrame(frame);
  }
  function setCollapsed(value){$('plaque').classList.toggle('collapsed',value);$('collapse').textContent=value?'+':'−';$('collapse').setAttribute('aria-expanded',String(!value));$('collapse').setAttribute('aria-label',value?'Expandir informações':'Recolher informações');}
  function handleKey(event,down){
    if(!down){keys.delete(event.code);return;}
    if(event.ctrlKey||event.metaKey||event.altKey||event.target?.isContentEditable||event.target?.closest?.('input,textarea,select'))return;
    if(codes[event.code]){event.preventDefault();keys.add(event.code);state.route=[];state.target=null;}
    else if(!event.repeat&&event.code==='KeyM'){event.preventDefault();setOverview(!state.overview);}
    else if(!event.repeat&&event.code==='KeyP'){event.preventDefault();setAmbient(!state.ambient,true);}
  }
  $('overview').onclick=()=>setOverview(true);$('follow').onclick=()=>setOverview(false);$('ambient').onclick=()=>setAmbient(!state.ambient,true);
  $('zoom-out').onclick=()=>setZoom(state.zoom-.05);$('zoom-in').onclick=()=>setZoom(state.zoom+.05);$('reset').onclick=reset;
  $('collapse').onclick=()=>setCollapsed(!$('plaque').classList.contains('collapsed'));
  $('destination').addEventListener('change',()=>{try{selectDestination($('destination').value);}catch(error){$('destination').value=state.destination;announce('Não foi possível mudar de destino.');console.error(error);}});
  $('retry').onclick=()=>location.reload();
  canvas.addEventListener('pointerdown',event=>{if(event.button!==0)return;const bounds=canvas.getBoundingClientRect();goTo(camera.x+(event.clientX-bounds.left)/camera.zoom,camera.y+(event.clientY-bounds.top)/camera.zoom);});
  canvas.addEventListener('contextmenu',event=>event.preventDefault());
  for(const button of document.querySelectorAll('[data-dir]')){
    button.addEventListener('pointerdown',event=>{event.preventDefault();if(!state.ready)return;state.route=[];state.target=null;touches.set(event.pointerId,button.dataset.dir);button.classList.add('held');button.setPointerCapture(event.pointerId);});
    const release=event=>{touches.delete(event.pointerId);if(![...touches.values()].includes(button.dataset.dir))button.classList.remove('held');};
    for(const type of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(type,release);
  }
  addEventListener('keydown',event=>handleKey(event,true));addEventListener('keyup',event=>handleKey(event,false));addEventListener('blur',clearMovement);addEventListener('resize',resize);
  document.addEventListener('visibilitychange',()=>{clearMovement();previous=null;render();});
  reduced.addEventListener('change',event=>{if(event.matches)setAmbient(false);else updateControls();});
  globalThis.__alubarnaPreview={state,hero,camera,viewport,renderer,goTo,reset,setOverview,setZoom,setAmbient,selectDestination,render,
    get map(){return map;},get navigation(){return navigation;},
    snapshot:()=>({ready:state.ready,error:state.error,destination:state.destination,overview:state.overview,zoom:state.zoom,ambient:state.ambient,time:state.time,hero:{...hero},camera:{...camera},routeLength:state.route.length,renderer:renderer?.snapshot?.()})};
  async function init(){
    try{
      if(!renderer||!source||!world?.Navigation||!cameraProfile||!meta)throw new Error('Dependências de Alubarna ausentes.');
      selectDestination(state.destination,{initial:true});
      await Promise.all([renderer.prepare(),...['idle','walk'].flatMap(kind=>['south','north','east'].map(direction=>new Promise((resolve,reject)=>{
        const image=new Image();image.onload=()=>{images[kind+'-'+direction]=image;resolve();};image.onerror=()=>reject(new Error('Sprite do personagem indisponível.'));
        const file='luffy-'+kind+'-'+direction+'.png';image.src=globalThis.ALUBARNA_EMBEDDED?.images?.[file]||'../dawn/assets/luffy/'+file;
      })))]);
      if(renderer.state()!=='ready')throw new Error('O cenário não concluiu o carregamento.');
      objects=renderer.props();state.ready=true;$('destination').disabled=false;$('loading').hidden=true;resize();canvas.focus({preventScroll:true});
    }catch(error){state.error=String(error?.message||error);$('loading-title').textContent='Não foi possível abrir Alubarna';$('loading-text').textContent='O cenário não carregou. Atualize a página para tentar novamente.';$('retry').hidden=false;console.error(error);}
  }
  setCollapsed(innerWidth<=700);updateControls();resize();void init();frameHandle=requestAnimationFrame(frame);
})();
