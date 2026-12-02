/* Isolated Enies Lobby exploration: no account, combat or save mutations. */
'use strict';
(()=>{
  const canvas=document.getElementById('enies-canvas'),ctx=canvas.getContext('2d');
  const minimap=document.getElementById('minimap'),mini=minimap.getContext('2d');
  const world=globalThis.MareEniesLobby,renderer=globalThis.MareEniesLiving;
  const loading=document.getElementById('loading'),status=document.getElementById('status');
  const controls={overview:document.getElementById('overview'),ambient:document.getElementById('ambient'),ambientValue:document.getElementById('ambient-value'),zoomValue:document.getElementById('zoom-value'),minus:document.getElementById('zoom-out'),plus:document.getElementById('zoom-in'),restart:document.getElementById('restart'),name:document.getElementById('landmark-name'),encounter:document.getElementById('encounter'),landmark:document.getElementById('landmark'),walk:document.getElementById('walk-to')};
  const reduced=matchMedia('(prefers-reduced-motion: reduce)'),held=new Set();
  let controller=null,objects=[],lastTime=0,raf=0,dpr=1,explicitMotion=false,miniGround=null;
  const announce=message=>{status.textContent=message;};
  const fail=error=>{if(controller){controller.state.ready=false;controller.state.error=String(error.message||error);}loading.hidden=false;loading.classList.add('error');loading.querySelector('span').textContent='Não foi possível abrir a ilha. '+String(error.message||error);cancelAnimationFrame(raf);};
  try{
    if(!world||!renderer||!globalThis.MareWorld?.Navigation)throw new Error('Os módulos de Enies Lobby não carregaram.');
    controller=EniesPreviewController.create(world.worlds,MareWorld.Navigation);
  }catch(error){fail(error);return;}
  const {state,camera,hero}=controller,landmarks=world.data.goals;
  state.ambient=!reduced.matches;
  for(const spec of world.specs){const option=document.createElement('option');option.value=spec.id;option.textContent=spec.monster+' · Nv. '+spec.level;controls.encounter.appendChild(option);}
  for(const place of landmarks){const option=document.createElement('option');option.value=place.id;option.textContent=place.name;controls.landmark.appendChild(option);}
  function sync(){
    controls.overview.setAttribute('aria-pressed',String(state.overview));controls.overview.textContent=state.overview?'Acompanhar':'Visão geral';
    controls.ambient.setAttribute('aria-pressed',String(state.ambient));controls.ambientValue.textContent=state.ambient?'ligado':'pausado';
    controls.zoomValue.textContent=state.overview?'Mapa':Math.round(state.zoom*100)+'%';controls.encounter.value=state.encounter;
    controls.minus.disabled=!state.overview&&state.zoom<=.9;controls.plus.disabled=!state.overview&&state.zoom>=1.1;
  }
  function resize(){const r=canvas.getBoundingClientRect();dpr=Math.min(2,devicePixelRatio||1);canvas.width=Math.round(r.width*dpr);canvas.height=Math.round(r.height*dpr);controller.resize(r.width,r.height);if(state.ready)render();}
  function setZoom(value){const result=controller.setZoom(value);sync();return result;}
  function setAmbient(value){state.ambient=!!value;explicitMotion=true;sync();return state.ambient;}
  function overview(value=!state.overview){controller.overview(value);sync();return state.overview;}
  function reset(){held.clear();controller.reset();sync();announce('De volta ao portão principal.');return true;}
  function goTo(x,y){const result=controller.goTo(x,y);if(result.ok){sync();announce('Seguindo o caminho pela ilha.');}else announce('Não há caminho livre até esse ponto.');return result;}
  function setEncounter(id){const ok=controller.setEncounter(id);if(ok){sync();announce('Encontro selecionado: '+controller.encounter.monster+'.');}return ok;}
  function step(dt){
    const x=Number(held.has('ArrowRight')||held.has('KeyD'))-Number(held.has('ArrowLeft')||held.has('KeyA'));
    const y=Number(held.has('ArrowDown')||held.has('KeyS'))-Number(held.has('ArrowUp')||held.has('KeyW'));
    const result=controller.advance(dt,{x,y});if(x||y)sync();return result;
  }
  function buildMinimap(){
    const nav=controller.navigation;miniGround=document.createElement('canvas');miniGround.width=nav.cols;miniGround.height=nav.rows;
    const c=miniGround.getContext('2d');c.fillStyle='#315e69';c.fillRect(0,0,nav.cols,nav.rows);c.fillStyle='#e3e0ba';
    for(let y=0;y<nav.rows;y++)for(let x=0;x<nav.cols;x++)if(nav.grid[y*nav.cols+x])c.fillRect(x,y,1,1);
  }
  function drawMinimap(){
    const map=controller.map;mini.clearRect(0,0,minimap.width,minimap.height);mini.drawImage(miniGround,0,0,minimap.width,minimap.height);
    const sx=minimap.width/map.width,sy=minimap.height/map.height;
    mini.strokeStyle='#fff5c0b8';mini.lineWidth=1;mini.strokeRect(camera.x*sx,camera.y*sy,camera.width*sx,camera.height*sy);
    mini.fillStyle='#a99258';for(const place of landmarks){mini.beginPath();mini.arc(place.x*sx,place.y*sy,1.2,0,Math.PI*2);mini.fill();}
    mini.fillStyle='#fff9d7';mini.strokeStyle='#275343';mini.lineWidth=1.5;mini.beginPath();mini.arc(hero.x*sx,hero.y*sy,3.2,0,Math.PI*2);mini.fill();mini.stroke();
  }
  function drawNavigator(){
    ctx.save();ctx.translate(hero.x,hero.y);ctx.fillStyle='#123c4c40';ctx.beginPath();ctx.ellipse(0,2,13,5,0,0,Math.PI*2);ctx.fill();
    ctx.rotate({front:Math.PI,back:0,left:-Math.PI/2,right:Math.PI/2}[hero.direction]||0);
    ctx.lineWidth=2;ctx.strokeStyle='#1f5340';ctx.fillStyle='#fff9e6';ctx.beginPath();ctx.moveTo(0,-20);ctx.lineTo(11,10);ctx.lineTo(0,5);ctx.lineTo(-11,10);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.fillStyle='#64916a';ctx.beginPath();ctx.moveTo(0,-15);ctx.lineTo(0,4);ctx.lineTo(-7,7);ctx.closePath();ctx.fill();ctx.restore();
  }
  function render(seconds=state.time){
    if(!state.ready)return;
    const width=controller.viewport.width,height=controller.viewport.height;
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle='#315d68';ctx.fillRect(0,0,width,height);ctx.save();ctx.scale(camera.zoom,camera.zoom);ctx.translate(-camera.x,-camera.y);
    const paused=!state.ambient||document.hidden;
    renderer.ground(ctx,camera,camera.width,camera.height,seconds,paused);
    if(state.destination){ctx.strokeStyle='#4d7459';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(state.destination.x,state.destination.y,13,6,0,0,Math.PI*2);ctx.stroke();}
    const queue=objects.filter(p=>p.x+p.w+100>=camera.x&&p.x-100<camera.x+camera.width&&p.y+p.h+120>=camera.y&&p.y-120<camera.y+camera.height).map(p=>({depth:p.base??p.y+p.h,prop:p}));
    queue.push({depth:hero.y,navigator:true});queue.sort((a,b)=>a.depth-b.depth);
    for(const entry of queue){if(entry.navigator)drawNavigator();else renderer.prop(ctx,entry.prop,seconds,paused);}
    renderer.foreground(ctx,camera,camera.width,camera.height,seconds,paused);ctx.restore();drawMinimap();
    const place=landmarks.reduce((best,p)=>Math.hypot(hero.x-p.x,hero.y-p.y)<Math.hypot(hero.x-best.x,hero.y-best.y)?p:best,landmarks[0]);controls.name.textContent=place.name;
  }
  function frame(now){try{const dt=lastTime?Math.min(.05,(now-lastTime)/1000):0;lastTime=now;if(!state.paused&&!document.hidden)step(dt);render();raf=requestAnimationFrame(frame);}catch(error){fail(error);}}
  function renderAt(seconds){state.paused=true;state.time=Math.max(0,Number(seconds)||0);render(state.time);return{time:state.time,hero:{...hero},camera:{...camera}};}
  function key(event,down){
    if(!down){held.delete(event.code);return;}
    if(event.target.closest?.('button,input,textarea,select')||event.ctrlKey||event.metaKey||event.altKey)return;
    if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyA','KeyS','KeyD'].includes(event.code)){event.preventDefault();held.add(event.code);}
    else if(!event.repeat&&event.code==='KeyM')overview();else if(event.code==='Escape')overview(false);
  }
  addEventListener('keydown',event=>key(event,true));addEventListener('keyup',event=>key(event,false));addEventListener('blur',()=>held.clear());addEventListener('resize',resize);
  document.addEventListener('visibilitychange',()=>{held.clear();lastTime=0;});
  canvas.addEventListener('pointerdown',event=>{if(event.button!==0||!state.ready)return;event.preventDefault();canvas.focus({preventScroll:true});const r=canvas.getBoundingClientRect();goTo(camera.x+(event.clientX-r.left)/camera.zoom,camera.y+(event.clientY-r.top)/camera.zoom);});
  canvas.addEventListener('wheel',event=>{event.preventDefault();setZoom(state.zoom+(event.deltaY<0?.05:-.05));},{passive:false});
  minimap.addEventListener('pointerdown',event=>{event.preventDefault();const r=minimap.getBoundingClientRect(),map=controller.map;goTo((event.clientX-r.left)/r.width*map.width,(event.clientY-r.top)/r.height*map.height);});
  minimap.addEventListener('keydown',event=>{if(event.code==='Enter'||event.code==='Space'){event.preventDefault();overview();}});
  controls.overview.addEventListener('click',()=>overview());controls.ambient.addEventListener('click',()=>setAmbient(!state.ambient));controls.minus.addEventListener('click',()=>setZoom(state.zoom-.05));controls.plus.addEventListener('click',()=>setZoom(state.zoom+.05));controls.restart.addEventListener('click',reset);
  controls.encounter.addEventListener('change',()=>setEncounter(controls.encounter.value));
  controls.walk.addEventListener('click',()=>{const place=landmarks.find(p=>p.id===controls.landmark.value);if(place)goTo(place);});
  for(const button of document.querySelectorAll('[data-key]')){
    button.addEventListener('pointerdown',event=>{event.preventDefault();if(event.isTrusted)button.setPointerCapture(event.pointerId);held.add(button.dataset.key);});
    const release=event=>{event.preventDefault();held.delete(button.dataset.key);};button.addEventListener('pointerup',release);button.addEventListener('pointercancel',release);button.addEventListener('lostpointercapture',()=>held.delete(button.dataset.key));
  }
  reduced.addEventListener('change',event=>{if(!explicitMotion){state.ambient=!event.matches;sync();}});
  globalThis.__eniesPreview={state,camera,hero,landmarks,encounters:world.specs,get map(){return controller.map;},get navigation(){return controller.navigation;},goTo,reset,step,render,renderAt,setZoom,setAmbient,setEncounter,overview,get objects(){return objects;},resume(){state.paused=false;lastTime=0;}};
  async function start(){await renderer.prepare();objects=renderer.props();buildMinimap();state.ready=true;loading.hidden=true;resize();sync();render();announce('Enies Lobby pronta. Escolha um marco ou caminhe pelo mapa.');raf=requestAnimationFrame(frame);}
  resize();sync();start().catch(fail);
})();
