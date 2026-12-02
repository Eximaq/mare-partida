/* Standalone map review. No game boot, account, combat or save mutation. */
'use strict';
(()=>{
  const canvas=document.getElementById('baratie-canvas'),ctx=canvas.getContext('2d');
  const minimap=document.getElementById('minimap'),mini=minimap.getContext('2d');
  const source=globalThis.MareMapExportData?.baratie;
  const map=globalThis.MareMapExports?.build('baratie');
  const renderer=globalThis.MareBaratieLiving;
  const loading=document.getElementById('loading'),status=document.getElementById('status');
  const controls={overview:document.getElementById('overview'),ambient:document.getElementById('ambient'),ambientValue:document.getElementById('ambient-value'),zoomValue:document.getElementById('zoom-value'),minus:document.getElementById('zoom-out'),plus:document.getElementById('zoom-in'),restart:document.getElementById('restart'),district:document.getElementById('district-name')};
  const reduced=matchMedia('(prefers-reduced-motion: reduce)'),held=new Set();
  let controller=null,objects=[],lastTime=0,raf=0,dpr=1,explicitMotion=false,miniGround=null;
  const announce=message=>{status.textContent=message;};
  const fail=error=>{if(controller){controller.state.ready=false;controller.state.error=String(error.message||error);}loading.hidden=false;loading.classList.add('error');loading.querySelector('span').textContent='Não foi possível abrir o restaurante. '+String(error.message||error);cancelAnimationFrame(raf);};
  try{
    if(!map||!source||!renderer||!globalThis.MareWorld?.Navigation)throw new Error('Os módulos do Baratie não carregaram.');
    controller=BaratiePreviewController.create(map,MareWorld.Navigation);
  }catch(error){fail(error);return;}
  const {state,camera,hero,navigation}=controller;
  state.ambient=!reduced.matches;
  const districts=source.districts;
  function sync(){
    controls.overview.setAttribute('aria-pressed',String(state.overview));controls.overview.textContent=state.overview?'Acompanhar':'Visão geral';
    controls.ambient.setAttribute('aria-pressed',String(state.ambient));controls.ambientValue.textContent=state.ambient?'ligado':'pausado';
    controls.zoomValue.textContent=state.overview?'Mapa':Math.round(state.zoom*100)+'%';
    controls.minus.disabled=!state.overview&&state.zoom<=.9;controls.plus.disabled=!state.overview&&state.zoom>=1.1;
  }
  function resize(){const r=canvas.getBoundingClientRect();dpr=Math.min(2,devicePixelRatio||1);canvas.width=Math.round(r.width*dpr);canvas.height=Math.round(r.height*dpr);controller.resize(r.width,r.height);if(state.ready)render();}
  function setZoom(value){const result=controller.setZoom(value);sync();return result;}
  function setAmbient(value){state.ambient=!!value;explicitMotion=true;sync();return state.ambient;}
  function overview(value=!state.overview){controller.overview(value);sync();return state.overview;}
  function reset(){held.clear();controller.reset();sync();announce('De volta à passarela de chegada.');return true;}
  function goTo(x,y){const result=controller.goTo(x,y);if(result.ok){sync();announce('Caminhando pelo Baratie.');}else announce('Não há caminho livre até esse ponto.');return result;}
  function step(dt){
    const x=Number(held.has('ArrowRight')||held.has('KeyD'))-Number(held.has('ArrowLeft')||held.has('KeyA'));
    const y=Number(held.has('ArrowDown')||held.has('KeyS'))-Number(held.has('ArrowUp')||held.has('KeyW'));
    const result=controller.advance(dt,{x,y});if(x||y)sync();return result;
  }
  function buildMinimap(){
    miniGround=document.createElement('canvas');miniGround.width=minimap.width;miniGround.height=minimap.height;const c=miniGround.getContext('2d');
    c.fillStyle='#1c6574';c.fillRect(0,0,miniGround.width,miniGround.height);c.save();c.scale(miniGround.width/map.width,miniGround.height/map.height);
    c.fillStyle='#c7a46b';c.strokeStyle='#ead0a1';c.lineWidth=12;
    for(const polygon of source.walkableAreas){c.beginPath();polygon.forEach((p,i)=>i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y));c.closePath();c.fill();c.stroke();}
    c.fillStyle='#395d52';for(const p of source.props)for(const f of p.feet||[]){c.fillRect(f.x,f.y,f.w,f.h);}c.restore();
  }
  function drawMinimap(){
    mini.clearRect(0,0,minimap.width,minimap.height);mini.drawImage(miniGround,0,0);
    const sx=minimap.width/map.width,sy=minimap.height/map.height;
    mini.strokeStyle='#fff2c2aa';mini.lineWidth=1;mini.strokeRect(camera.x*sx,camera.y*sy,camera.width*sx,camera.height*sy);
    mini.fillStyle='#ffecac';for(const d of districts){mini.beginPath();mini.arc(d.x*sx,d.y*sy,1.6,0,Math.PI*2);mini.fill();}
    mini.fillStyle='#fff8d9';mini.strokeStyle='#174a50';mini.lineWidth=1.5;mini.beginPath();mini.arc(hero.x*sx,hero.y*sy,3.4,0,Math.PI*2);mini.fill();mini.stroke();
  }
  function drawNavigator(){
    ctx.save();ctx.translate(hero.x,hero.y);ctx.fillStyle='#123c4c50';ctx.beginPath();ctx.ellipse(0,2,13,5,0,0,Math.PI*2);ctx.fill();
    const rotation={front:Math.PI,back:0,left:-Math.PI/2,right:Math.PI/2}[hero.direction]||0;
    ctx.rotate(rotation);ctx.lineWidth=2;ctx.strokeStyle='#215457';ctx.fillStyle='#fff2c9';ctx.beginPath();ctx.moveTo(0,-20);ctx.lineTo(11,10);ctx.lineTo(0,5);ctx.lineTo(-11,10);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.fillStyle='#d5a95f';ctx.beginPath();ctx.moveTo(0,-15);ctx.lineTo(0,4);ctx.lineTo(-7,7);ctx.closePath();ctx.fill();ctx.restore();
  }
  function render(seconds=state.time){
    if(!state.ready)return;
    const width=controller.viewport.width,height=controller.viewport.height;
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle='#1e7180';ctx.fillRect(0,0,width,height);ctx.save();ctx.scale(camera.zoom,camera.zoom);ctx.translate(-camera.x,-camera.y);
    const pause=!state.ambient||document.hidden;
    renderer.ground(ctx,camera,camera.width,camera.height,seconds,pause);
    if(state.destination){ctx.strokeStyle='#fff2baab';ctx.lineWidth=1.5;ctx.beginPath();ctx.ellipse(state.destination.x,state.destination.y,13,6,0,0,Math.PI*2);ctx.stroke();}
    const queue=objects.filter(p=>p.x+p.w+80>=camera.x&&p.x-80<camera.x+camera.width&&p.y+p.h+100>=camera.y&&p.y-100<camera.y+camera.height).map(p=>({depth:p.base??p.y+p.h,prop:p}));
    queue.push({depth:hero.y,navigator:true});queue.sort((a,b)=>a.depth-b.depth);
    for(const entry of queue){if(entry.navigator)drawNavigator();else renderer.prop(ctx,entry.prop,seconds,pause);}
    renderer.foreground(ctx,camera,camera.width,camera.height,seconds,pause);ctx.restore();drawMinimap();
    const nearest=districts.reduce((best,d)=>Math.hypot(hero.x-d.x,hero.y-d.y)<Math.hypot(hero.x-best.x,hero.y-best.y)?d:best,districts[0]);
    controls.district.textContent=hero.y>1600?'Passarela de chegada':nearest.name;
  }
  function frame(now){try{const dt=lastTime?Math.min(.05,(now-lastTime)/1000):0;lastTime=now;if(!state.paused&&!document.hidden)step(dt);render();raf=requestAnimationFrame(frame);}catch(error){fail(error);}}
  function renderAt(seconds){state.paused=true;state.time=Math.max(0,Number(seconds)||0);render(state.time);return{time:state.time,hero:{...hero},camera:{...camera}};}
  function key(event,down){
    if(event.target.closest?.('button,input,textarea,select')||event.ctrlKey||event.metaKey||event.altKey)return;
    if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyA','KeyS','KeyD'].includes(event.code)){event.preventDefault();down?held.add(event.code):held.delete(event.code);}
    else if(down&&!event.repeat&&event.code==='KeyM')overview();else if(down&&event.code==='Escape')overview(false);
  }
  addEventListener('keydown',event=>key(event,true));addEventListener('keyup',event=>key(event,false));addEventListener('blur',()=>held.clear());addEventListener('resize',resize);
  document.addEventListener('visibilitychange',()=>{held.clear();lastTime=0;});
  canvas.addEventListener('pointerdown',event=>{if(event.button!==0||!state.ready)return;event.preventDefault();canvas.focus({preventScroll:true});const r=canvas.getBoundingClientRect();goTo(camera.x+(event.clientX-r.left)/camera.zoom,camera.y+(event.clientY-r.top)/camera.zoom);});
  canvas.addEventListener('wheel',event=>{event.preventDefault();setZoom(state.zoom+(event.deltaY<0?.05:-.05));},{passive:false});
  minimap.addEventListener('pointerdown',event=>{event.preventDefault();const r=minimap.getBoundingClientRect();goTo((event.clientX-r.left)/r.width*map.width,(event.clientY-r.top)/r.height*map.height);});
  minimap.addEventListener('keydown',event=>{if(event.code==='Enter'||event.code==='Space'){event.preventDefault();overview();}});
  controls.overview.addEventListener('click',()=>overview());controls.ambient.addEventListener('click',()=>setAmbient(!state.ambient));controls.minus.addEventListener('click',()=>setZoom(state.zoom-.05));controls.plus.addEventListener('click',()=>setZoom(state.zoom+.05));controls.restart.addEventListener('click',reset);
  for(const button of document.querySelectorAll('[data-district]'))button.addEventListener('click',()=>{const district=districts.find(d=>d.id===button.dataset.district);if(district)goTo(district);});
  for(const button of document.querySelectorAll('[data-key]')){
    button.addEventListener('pointerdown',event=>{event.preventDefault();if(event.isTrusted)button.setPointerCapture(event.pointerId);held.add(button.dataset.key);});
    const release=event=>{event.preventDefault();held.delete(button.dataset.key);};button.addEventListener('pointerup',release);button.addEventListener('pointercancel',release);button.addEventListener('lostpointercapture',()=>held.delete(button.dataset.key));
  }
  reduced.addEventListener('change',event=>{if(!explicitMotion){state.ambient=!event.matches;sync();}});
  globalThis.__baratiePreview={state,camera,hero,map,districts,navigation,goTo,reset,step,render,renderAt,setZoom,setAmbient,overview,get objects(){return objects;},resume(){state.paused=false;lastTime=0;}};
  async function start(){await renderer.prepare();objects=renderer.props();buildMinimap();state.ready=true;loading.hidden=true;resize();sync();render();announce('Baratie pronto. Use as setas ou escolha um setor.');raf=requestAnimationFrame(frame);}
  resize();sync();start().catch(fail);
})();
