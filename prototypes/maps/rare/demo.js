/* Exploration controls for the isolated map preview. No saves, inventory or server calls. */
'use strict';
(()=>{
  const M=globalThis.RareMap,W=globalThis.RareWorld,C=globalThis.DawnCameraProfile,$=id=>document.getElementById(id);
  const surface=$('world'),ctx=surface.getContext('2d',{alpha:false}),mini=$('minimap'),mc=mini.getContext('2d'),dialog=$('dialog');
  const hero={...M.spawn,dir:'north',walking:false},camera={x:0,y:0,width:1,height:1,zoom:1},viewport={width:1,height:1,dpr:1};
  const state={ready:false,overview:false,zoom:1,renderPaused:false,route:[],lastRouteResult:null,dialog:null,target:null,ambient:W.ambientEnabled};
  const keys=new Set();let frame=0,lastTime=null,miniBase=null,toastTimer=0,previousFocus=null;
  function clearMovement(){keys.clear();state.route=[];state.target=null;hero.walking=false;}
  function updateCamera(dt=0,snap=false){Object.assign(camera,state.overview?C.fitOverview(M,viewport):C.update(camera,hero,M,viewport,{zoom:state.zoom,dt,snap}));}
  function resize(){viewport.width=innerWidth;viewport.height=innerHeight;viewport.dpr=Math.min(devicePixelRatio||1,2);surface.width=Math.round(viewport.width*viewport.dpr);surface.height=Math.round(viewport.height*viewport.dpr);updateCamera(0,true);render(performance.now());}
  function toast(text){clearTimeout(toastTimer);$('toast').textContent=text;$('toast').hidden=false;toastTimer=setTimeout(()=>$('toast').hidden=true,2200);}
  function setOverview(value){state.overview=!!value;$('overview').textContent=state.overview?'Acompanhar':'Ver ilha';$('overview').setAttribute('aria-pressed',String(state.overview));$('zoom-in').disabled=state.overview;$('zoom-out').disabled=state.overview;updateCamera(0,true);render(performance.now());}
  function setAmbient(value){state.ambient=W.setAmbientMotion(value);$('ambient').setAttribute('aria-pressed',String(state.ambient));$('ambient').textContent=state.ambient?'Ambiente':'Ambiente parado';render(performance.now());}
  function setZoom(direction){state.zoom=C.changeZoom(state.zoom,direction);$('zoom-value').textContent=Math.round(state.zoom*100)+'%';updateCamera(0,true);render(performance.now());}
  function restart(){clearMovement();Object.assign(hero,M.spawn,{dir:'north',walking:false});setOverview(false);updateCamera(0,true);if(dialog.open)dialog.close();surface.focus({preventScroll:true});}
  function nearest(){let item=null,min=Infinity;for(const p of M.interactions){const d=Math.hypot(hero.x-p.x,hero.y-p.y);if(d<p.radius&&d<min){min=d;item=p;}}return item;}
  function interact(id){const p=id?M.interactions.find(q=>q.id===id):nearest();if(!p||Math.hypot(hero.x-p.x,hero.y-p.y)>p.radius+4)return false;
    clearMovement();state.dialog=p;previousFocus=document.activeElement;$('dialog-title').textContent=p.title;$('dialog-text').textContent=p.text;$('dialog-action').hidden=p.id!=='return';$('interact').hidden=true;
    dialog.showModal();$('dialog-close').focus();return true;
  }
  function closeDialog(){if(dialog.open)dialog.close();state.dialog=null;clearMovement();previousFocus?.focus?.({preventScroll:true});}
  function walkTo(x,y){if(!state.ready||state.dialog)return false;const route=W.findPath(hero.x,hero.y,x,y);state.route=route;state.target=route.at(-1)||null;state.lastRouteResult={target:{x,y},reached:route.at(-1)||null,points:route.length};
    if(!route.length){toast('O caminho passa pela terra firme.');return false;}surface.focus({preventScroll:true});return true;
  }
  function pointerPosition(e,el){const r=el.getBoundingClientRect();return el===mini?{x:(e.clientX-r.left)/r.width*M.width,y:(e.clientY-r.top)/r.height*M.height}:{x:camera.x+(e.clientX-r.left)/camera.zoom,y:camera.y+(e.clientY-r.top)/camera.zoom};}
  surface.addEventListener('pointerdown',e=>{if(e.button&&e.button!==0)return;const p=pointerPosition(e,surface);walkTo(p.x,p.y);});
  mini.addEventListener('pointerdown',e=>{const p=pointerPosition(e,mini);walkTo(p.x,p.y);});
  surface.addEventListener('contextmenu',e=>e.preventDefault());
  const keyMap={ArrowUp:'up',w:'up',W:'up',ArrowDown:'down',s:'down',S:'down',ArrowLeft:'left',a:'left',A:'left',ArrowRight:'right',d:'right',D:'right'};
  addEventListener('keydown',e=>{if(state.dialog)return;if(keyMap[e.key]){e.preventDefault();state.route=[];state.target=null;keys.add(keyMap[e.key]);}else if(!e.repeat&&['e','E'].includes(e.key)){e.preventDefault();interact();}else if(!e.repeat&&['m','M'].includes(e.key)){e.preventDefault();setOverview(!state.overview);}});
  addEventListener('keyup',e=>{if(keyMap[e.key]){e.preventDefault();keys.delete(keyMap[e.key]);}});
  addEventListener('blur',clearMovement);addEventListener('resize',resize);
  for(const button of document.querySelectorAll('[data-dir]')){
    const dir=button.dataset.dir;button.addEventListener('pointerdown',e=>{e.preventDefault();state.route=[];state.target=null;keys.add(dir);button.setPointerCapture(e.pointerId);});
    for(const event of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(event,()=>keys.delete(dir));
  }
  $('overview').onclick=()=>setOverview(!state.overview);$('ambient').onclick=()=>setAmbient(!state.ambient);$('zoom-in').onclick=()=>setZoom(1);$('zoom-out').onclick=()=>setZoom(-1);$('restart').onclick=restart;
  $('collapse').onclick=()=>{const reduced=$('plaque').classList.toggle('collapsed');$('collapse').textContent=reduced?'+':'−';$('collapse').setAttribute('aria-expanded',String(!reduced));$('collapse').setAttribute('aria-label',reduced?'Expandir informações':'Recolher informações');};
  $('interact').onclick=()=>interact();$('dialog-close').onclick=closeDialog;$('dialog-action').onclick=()=>{closeDialog();restart();};
  dialog.addEventListener('cancel',e=>{e.preventDefault();closeDialog();});dialog.addEventListener('close',()=>{state.dialog=null;clearMovement();});
  document.addEventListener('visibilitychange',()=>{clearMovement();W.environmentTime(performance.now(),document.hidden);lastTime=null;});
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',event=>setAmbient(!event.matches));
  function update(dt){
    if(state.dialog)return;let dx=(keys.has('right')?1:0)-(keys.has('left')?1:0),dy=(keys.has('down')?1:0)-(keys.has('up')?1:0),travel=0;
    if(dx||dy){const len=Math.hypot(dx,dy);dx=dx/len*195*dt;dy=dy/len*195*dt;}
    else if(state.route.length){const p=state.route[0],dist=Math.hypot(p.x-hero.x,p.y-hero.y);if(dist<4){state.route.shift();if(!state.route.length)state.target=null;}else{const step=Math.min(dist,195*dt);dx=(p.x-hero.x)/dist*step;dy=(p.y-hero.y)/dist*step;}}
    if(dx||dy){const old={x:hero.x,y:hero.y},p=W.move(hero.x,hero.y,dx,dy);Object.assign(hero,p);travel=Math.hypot(hero.x-old.x,hero.y-old.y);if(travel>.01)hero.dir=Math.abs(dx)>Math.abs(dy)?dx>0?'east':'west':dy>0?'south':'north';else if(state.route.length){state.route=[];state.target=null;}}
    hero.walking=travel>.01;updateCamera(dt);
    const p=nearest();$('interact').hidden=!p;if(p)$('interact').textContent=(innerWidth>680?'E · ':'')+p.title;
    const district=M.districts.reduce((best,p)=>Math.hypot(p.x-hero.x,p.y-hero.y)<Math.hypot(best.x-hero.x,best.y-hero.y)?p:best,M.districts[0]);$('district').textContent=district.name;
  }
  function drawMinimap(){
    if(!miniBase)return;mc.clearRect(0,0,mini.width,mini.height);mc.drawImage(miniBase,0,0);
    const sx=mini.width/M.width,sy=mini.height/M.height;mc.strokeStyle='#f8e3a8d9';mc.lineWidth=2;mc.strokeRect(camera.x*sx,camera.y*sy,camera.width*sx,camera.height*sy);
    mc.fillStyle='#ffe59b';mc.beginPath();mc.arc(hero.x*sx,hero.y*sy,4,0,Math.PI*2);mc.fill();
  }
  function render(t=performance.now()){
    if(!state.ready)return;ctx.setTransform(viewport.dpr,0,0,viewport.dpr,0,0);W.draw(ctx,camera,t,hero,{target:state.target});drawMinimap();
  }
  function loop(t){const dt=lastTime==null?0:Math.min(.05,Math.max(0,(t-lastTime)/1000));lastTime=t;
    if(!state.renderPaused&&!document.hidden&&state.ready){update(dt);render(t);}frame=requestAnimationFrame(loop);
  }
  function pause(){state.renderPaused=true;clearMovement();W.environmentTime(performance.now(),true);}
  function resume(){state.renderPaused=false;W.environmentTime(performance.now(),false);lastTime=null;}
  globalThis.__rarePreview={get ready(){return state.ready;},hero,camera,state,viewport,world:W,map:M,render,resize,walkTo,interact,setOverview,setAmbient,restart,pause,resume};
  setAmbient(state.ambient);resize();requestAnimationFrame(loop);
  W.init().then(()=>{
    state.ready=true;miniBase=document.createElement('canvas');miniBase.width=mini.width;miniBase.height=mini.height;
    W.draw(miniBase.getContext('2d'),{x:0,y:0,width:M.width,height:M.height,zoom:mini.width/M.width},0,null,{snapshot:true});
    $('loading').hidden=true;updateCamera(0,true);render(performance.now());surface.focus({preventScroll:true});
  }).catch(error=>{$('loading').innerHTML='<div><strong>O mapa não pôde carregar</strong><p id="load-error"></p></div>';$('load-error').textContent=error.message;console.error(error);});
})();
