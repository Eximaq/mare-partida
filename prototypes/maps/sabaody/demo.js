'use strict';
/* Standalone scenery inspection. Real renderer, map contracts and navigation;
 * no account, combat, multiplayer session or game save is loaded. */
(() => {
  const canvas=document.getElementById('groves-canvas'),ctx=canvas.getContext('2d');
  const minimap=document.getElementById('minimap'),mini=minimap.getContext('2d');
  const renderer=globalThis.MareSabaodyLiving,meta=globalThis.DawnLuffyMetadata;
  const source=globalThis.MareLateArchipelagoData?.sabaody;
  const loading=document.getElementById('loading'),status=document.getElementById('status'),districtLabel=document.getElementById('district');
  const controls=Object.fromEntries(['controls','sector','viewpoint','instance-label','overview','ambient','ambient-value','zoom-value','zoom-out','zoom-in'].map(id=>[id,document.getElementById(id)]));
  const reducedQuery=matchMedia('(prefers-reduced-motion: reduce)');
  const state={ready:false,error:null,time:0,idleTime:0,ambient:!reducedQuery.matches,zoom:1,overview:false,paused:false};
  const viewport={width:0,height:0,dpr:1},held=new Set(),images={};
  const movementKeys=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyA','KeyS','KeyD'];
  let preview=null,camera=null,objects=[],lastTime=0,raf=0,motionChosen=false,miniGround=null;
  const clamp=(value,lo,hi)=>Math.max(lo,Math.min(hi,value));
  const announce=message=>{status.textContent=message;};
  function showError(error){
    state.error=String(error?.message||error);state.ready=false;controls.controls.disabled=true;loading.hidden=false;loading.classList.add('error');
    loading.textContent='Não foi possível abrir Sabaody. '+state.error+' Recarregue a página para tentar novamente.';cancelAnimationFrame(raf);
  }
  function syncControls(){
    controls.overview.setAttribute('aria-pressed',String(state.overview));
    controls.overview.textContent=state.overview?'Acompanhar':'Visão geral';
    controls.ambient.setAttribute('aria-pressed',String(state.ambient));
    controls['ambient-value'].textContent=state.ambient?'ligado':'pausado';
    controls['zoom-value'].textContent=state.overview?'Mapa':Math.round(state.zoom*100)+'%';
    controls['zoom-out'].disabled=!state.overview&&state.zoom<=.9;
    controls['zoom-in'].disabled=!state.overview&&state.zoom>=1.1;
    if(preview){
      controls.sector.value=preview.state.id;controls.viewpoint.value=preview.state.viewpoint;
      controls['instance-label'].textContent=preview.spec.monster+' · níveis '+preview.spec.min+'–'+preview.spec.max;
    }
  }
  function updateCamera(dt=0,snap=false){
    if(!preview||!viewport.width)return;
    const {map,hero}=preview;
    if(state.overview){
      const zoom=Math.min(viewport.width/map.width,viewport.height/map.height);
      camera.zoom=zoom;camera.width=viewport.width/zoom;camera.height=viewport.height/zoom;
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
  function selectSector(id){
    if(!state.ready||!renderer.has(id)||!preview.select(id))return false;
    held.clear();state.overview=false;syncControls();updateCamera(0,true);
    announce(preview.spec.name+'. '+preview.spec.monster+', níveis '+preview.spec.min+' a '+preview.spec.max+'.');return true;
  }
  function visit(id='arrival'){
    if(!state.ready||!preview.visit(id))return false;
    held.clear();state.overview=false;syncControls();updateCamera(0,true);
    announce(id==='arrival'?'Chegada no píer.':preview.map.navigationGoals.find(point=>point.id===id).name+'.');return true;
  }
  function goTo(x,y){
    if(!state.ready)return {ok:false,reason:'unavailable'};
    const result=preview.goTo(x,y);
    if(!result.ok){announce('Não há caminho livre até esse ponto.');return result;}
    held.clear();state.overview=false;syncControls();updateCamera(0,true);announce('Caminhando pelos bosques.');return result;
  }
  function step(dt){
    if(!state.ready)return;
    dt=clamp(dt,0,.1);state.time+=dt;if(state.ambient)state.idleTime+=dt;
    const {hero,navigation}=preview,start={x:hero.x,y:hero.y};
    const dx=Number(held.has('ArrowRight')||held.has('KeyD'))-Number(held.has('ArrowLeft')||held.has('KeyA'));
    const dy=Number(held.has('ArrowDown')||held.has('KeyS'))-Number(held.has('ArrowUp')||held.has('KeyW'));
    if(dx||dy){
      preview.stop();const length=Math.hypot(dx,dy);navigation.move(hero,dx/length*190*dt,dy/length*190*dt);
      if(preview.state.viewpoint!=='custom'||state.overview){preview.state.viewpoint='custom';state.overview=false;syncControls();}
    }else if(preview.state.route.length){navigation.follow(hero,preview.state.route,190,dt);if(!preview.state.route.length)preview.state.destination=null;}
    const mx=hero.x-start.x,my=hero.y-start.y;hero.walking=Math.hypot(mx,my)>.01;
    if(hero.walking)hero.dir=Math.abs(mx)>Math.abs(my)?(mx<0?'west':'east'):(my<0?'north':'south');
    updateCamera(dt);
  }
  function drawHero(seconds){
    const {hero}=preview,kind=hero.walking?'walk':'idle',dir=hero.dir==='west'?'east':hero.dir,clip=meta.clips[kind+'_brawler_bare'];
    const frameIndex=Math.floor((hero.walking?seconds:state.idleTime)*clip.fps)%8,frame=clip.frames[dir][frameIndex],scale=105/clip.directions[dir].bodyHeight;
    const offset=hero.walking?(meta.worldPresentation?.walkOffsets?.walk_brawler_bare?.[hero.dir]?.[frameIndex]||0):0;
    ctx.save();ctx.translate(hero.x+offset*scale,hero.y);ctx.fillStyle='#12363e45';ctx.beginPath();ctx.ellipse(0,1,15,5,0,0,Math.PI*2);ctx.fill();
    if(hero.dir==='west')ctx.scale(-1,1);
    ctx.drawImage(images[kind+'-'+dir],...frame.rect,-frame.anchor[0]*scale,-frame.anchor[1]*scale,512*scale,512*scale);ctx.restore();
  }
  function buildMinimap(){
    miniGround=document.createElement('canvas');miniGround.width=minimap.width;miniGround.height=minimap.height;
    const c=miniGround.getContext('2d'),{map}=preview,tile=map.navigationCell||16;
    c.fillStyle='#234e60';c.fillRect(0,0,minimap.width,minimap.height);c.save();c.scale(minimap.width/map.width,minimap.height/map.height);c.fillStyle='#b5b38a';
    source.rows.forEach((row,y)=>{
      for(let x=0;x<row.length;){if(row[x]==='.'||row[x]===' '){x++;continue;}const start=x;while(x<row.length&&row[x]!=='.'&&row[x]!==' ')x++;c.fillRect(start*tile,y*tile,(x-start)*tile,tile);}
    });
    c.fillStyle='#6a7657';for(const prop of source.props)for(const foot of prop.feet||[prop.ground])if(foot)c.fillRect(foot.x,foot.y,foot.w,foot.h);
    c.fillStyle='#e8d39a';for(const goal of map.navigationGoals.filter(point=>['bar','park','workshop','grove41'].includes(point.id))){c.beginPath();c.arc(goal.x,goal.y,17,0,Math.PI*2);c.fill();}
    c.restore();
  }
  function drawMinimap(){
    const {map,hero}=preview,sx=minimap.width/map.width,sy=minimap.height/map.height;
    mini.drawImage(miniGround,0,0);const left=clamp(camera.x,0,map.width),top=clamp(camera.y,0,map.height),right=clamp(camera.x+camera.width,0,map.width),bottom=clamp(camera.y+camera.height,0,map.height);
    mini.strokeStyle='#f5e1adbb';mini.lineWidth=1;mini.strokeRect(left*sx+.5,top*sy+.5,(right-left)*sx-1,(bottom-top)*sy-1);
    mini.fillStyle='#fff0bb';mini.beginPath();mini.arc(hero.x*sx,hero.y*sy,2.8,0,Math.PI*2);mini.fill();
    const points=[{...map.spawn,name:'Chegada no píer'},...map.navigationGoals];
    const closest=points.reduce((best,point)=>Math.hypot(hero.x-point.x,hero.y-point.y)<Math.hypot(hero.x-best.x,hero.y-best.y)?point:best,points[0]);
    if(districtLabel.textContent!==closest.name)districtLabel.textContent=closest.name;
  }
  function render(seconds=state.time){
    if(!state.ready)return;
    ctx.setTransform(viewport.dpr,0,0,viewport.dpr,0,0);ctx.clearRect(0,0,viewport.width,viewport.height);ctx.fillStyle='#16333b';ctx.fillRect(0,0,viewport.width,viewport.height);ctx.save();
    ctx.scale(camera.zoom,camera.zoom);ctx.translate(-camera.x,-camera.y);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    const paused=!state.ambient||document.hidden;
    renderer.ground(ctx,camera,camera.width,camera.height,seconds,paused);
    if(preview.state.destination){ctx.save();ctx.strokeStyle='#fff0c5aa';ctx.lineWidth=1.5;ctx.beginPath();ctx.ellipse(preview.state.destination.x,preview.state.destination.y,12,5,0,0,Math.PI*2);ctx.stroke();ctx.restore();}
    const queue=objects.filter(prop=>prop.x+prop.w+70>camera.x&&prop.x-70<camera.x+camera.width&&prop.y+prop.h+100>camera.y&&prop.y-70<camera.y+camera.height).map(object=>({base:object.base??object.pivotY??object.y+object.h,object}));
    queue.push({base:preview.hero.y,hero:true});queue.sort((a,b)=>a.base-b.base);
    for(const item of queue)if(item.hero)drawHero(seconds);else renderer.prop(ctx,item.object,seconds,paused);
    renderer.foreground(ctx,camera,camera.width,camera.height,seconds,paused);ctx.restore();drawMinimap();
  }
  function frame(now){
    try{
      const dt=lastTime?Math.min(.05,(now-lastTime)/1000):0;lastTime=now;
      if(!state.paused&&!document.hidden)step(dt);render();raf=requestAnimationFrame(frame);
    }catch(error){showError(error);}
  }
  function renderAt(seconds){state.paused=true;state.time=Math.max(0,Number(seconds)||0);state.idleTime=state.time;render();return {id:preview.state.id,time:state.time,hero:{...preview.hero},camera:{x:camera.x,y:camera.y,width:camera.width,height:camera.height,zoom:camera.zoom}};}
  function onKey(event,down){
    if(!down&&movementKeys.includes(event.code)){held.delete(event.code);return;}
    if(event.target.closest?.('button,input,textarea,select')||event.metaKey||event.ctrlKey||event.altKey)return;
    if(movementKeys.includes(event.code)){event.preventDefault();if(down)held.add(event.code);}
    else if(down&&!event.repeat&&event.code==='KeyM')overview();
    else if(down&&!event.repeat&&event.code==='Escape'){preview?.stop();if(state.overview)overview(false);}
  }
  addEventListener('keydown',event=>onKey(event,true));addEventListener('keyup',event=>onKey(event,false));
  addEventListener('blur',()=>{held.clear();if(preview)preview.hero.walking=false;});addEventListener('resize',resize);
  document.addEventListener('visibilitychange',()=>{lastTime=0;held.clear();});
  canvas.addEventListener('pointerdown',event=>{
    if(event.button!==0||!state.ready)return;event.preventDefault();canvas.focus({preventScroll:true});const bounds=canvas.getBoundingClientRect();
    goTo(camera.x+(event.clientX-bounds.left)/camera.zoom,camera.y+(event.clientY-bounds.top)/camera.zoom);
  });
  canvas.addEventListener('wheel',event=>{event.preventDefault();setZoom(state.zoom+(event.deltaY<0?.05:-.05));},{passive:false});
  minimap.addEventListener('pointerdown',event=>{
    if(event.button!==0||!state.ready)return;event.preventDefault();const bounds=minimap.getBoundingClientRect();
    goTo((event.clientX-bounds.left)/bounds.width*preview.map.width,(event.clientY-bounds.top)/bounds.height*preview.map.height);
  });
  minimap.addEventListener('keydown',event=>{if(event.code==='Enter'||event.code==='Space'){event.preventDefault();overview();}});
  controls.sector.addEventListener('change',()=>selectSector(controls.sector.value));controls.viewpoint.addEventListener('change',()=>visit(controls.viewpoint.value));
  controls.overview.addEventListener('click',()=>overview());controls.ambient.addEventListener('click',()=>setAmbient(!state.ambient));
  controls['zoom-out'].addEventListener('click',()=>setZoom(state.zoom-.05));controls['zoom-in'].addEventListener('click',()=>setZoom(state.zoom+.05));
  for(const button of document.querySelectorAll('[data-key]')){
    const release=event=>{event.preventDefault();held.delete(button.dataset.key);};
    button.addEventListener('pointerdown',event=>{if(!state.ready)return;event.preventDefault();button.setPointerCapture(event.pointerId);held.add(button.dataset.key);});
    button.addEventListener('pointerup',release);button.addEventListener('pointercancel',release);button.addEventListener('lostpointercapture',()=>held.delete(button.dataset.key));
    button.addEventListener('keydown',event=>{if(event.code==='Space'||event.code==='Enter'){event.preventDefault();held.add(button.dataset.key);}});
    button.addEventListener('keyup',event=>{if(event.code==='Space'||event.code==='Enter')release(event);});button.addEventListener('blur',()=>held.delete(button.dataset.key));
  }
  reducedQuery.addEventListener('change',event=>{if(!motionChosen){state.ambient=!event.matches;syncControls();}});
  globalThis.__sabaodyPreview={state,viewport,selectSector,goTo,visit,renderAt,render,step,setZoom,setAmbient,overview,resume(){state.paused=false;lastTime=0;},get camera(){return camera;},get hero(){return preview?.hero;},get selection(){return preview?.state;},get navigation(){return preview?.navigation;},get objects(){return objects;},get map(){return preview?.map;}};
  async function start(){
    if(!renderer||!source||!meta||!globalThis.MareSabaodyPreviewState)throw new Error('Os módulos de cenário ou personagem não carregaram.');
    preview=MareSabaodyPreviewState(globalThis.MareWorld,globalThis.MareLateArchipelago);camera=new MareWorld.Camera();
    controls.sector.replaceChildren(...preview.ids.map(id=>{
      if(!renderer.has(id))throw new Error('O cenário não reconhece a instância '+id+'.');
      const spec=MareLateArchipelago.worlds[id].spec,option=document.createElement('option');option.value=id;option.textContent=id.slice(-2)+' · '+spec.monster;return option;
    }));
    await Promise.all([renderer.prepare(),...['idle','walk'].flatMap(kind=>['north','south','east'].map(dir=>new Promise((resolve,reject)=>{
      const image=new Image();image.onload=()=>{images[kind+'-'+dir]=image;resolve();};image.onerror=()=>reject(new Error('Sprite do personagem indisponível: '+kind+'/'+dir));image.src='../dawn/assets/luffy/luffy-'+kind+'-'+dir+'.png';
    })))]);
    if(renderer.state()!=='ready')throw new Error('Não foi possível preparar o cenário.');
    objects=renderer.props();buildMinimap();state.ready=true;controls.controls.disabled=false;visit('arrival');resize();syncControls();loading.hidden=true;
    announce('Sabaody pronto. Escolha um setor e um ponto de observação, ou caminhe pelo cenário.');raf=requestAnimationFrame(frame);
  }
  resize();syncControls();start().catch(showError);
})();
