'use strict';
/* Isolated visual review. Uses the game map/navigation; never opens a game save. */
(() => {
  const $=id=>document.getElementById(id),canvas=$('world'),ctx=canvas.getContext('2d',{alpha:false});
  const map=globalThis.MareImpel?.map,renderer=globalThis.MareImpelLiving;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)'),keys=new Set(),sheets=new Map(),pending=new Map();
  const movement=new Set(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright']);
  const player={...(map?.spawn||{x:480,y:736}),dir:'east',walking:false};
  const state={ready:false,overview:false,ambient:!reduced.matches,path:[],time:0,playerTime:0,error:null};
  const camera=globalThis.MareWorld?new MareWorld.Camera():null;
  let nav,width=1,height=1,dpr=1,zoom=1,last=0,noticeTimer=0;
  const mask=document.createElement('canvas'),cover=document.createElement('canvas');
  mask.width=cover.width=180;mask.height=cover.height=160;

  function announce(message){$('notice').textContent=message;$('notice').hidden=false;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('notice').hidden=true,2600);}
  function clearMovement(){keys.clear();state.path=[];player.walking=false;}
  function loadSheet(kind,dir){
    const sourceDir=dir==='west'?'east':dir,key=kind+'-'+sourceDir;
    if(sheets.has(key))return Promise.resolve(sheets.get(key));
    if(pending.has(key))return pending.get(key);
    const request=new Promise((resolve,reject)=>{
      const image=new Image();image.onload=()=>{sheets.set(key,image);resolve(image);};
      image.onerror=()=>reject(new Error('Não foi possível carregar a referência do personagem.'));
      image.src='../dawn/assets/luffy/luffy-'+key+'.png';
    });pending.set(key,request);return request;
  }
  function pauseAmbient(){return !state.ambient||reduced.matches||document.hidden;}
  function updateControls(){
    $('overview').setAttribute('aria-pressed',String(state.overview));
    $('overview').textContent=state.overview?'Acompanhar':'Visão geral';
    $('view-label').textContent=state.overview?'Toda a ala da prisão':'Explorar a prisão · 100%';
    const enabled=state.ambient&&!reduced.matches;
    $('ambient').setAttribute('aria-pressed',String(enabled));
    $('ambient').textContent=enabled?'Ambiente ativo':'Ambiente pausado';
    $('ambient').title=reduced.matches?'Movimento reduzido ativado no dispositivo':'Ativar ou pausar o ambiente';
  }
  function updateCamera(dt=0,snap=false){
    if(!map||!camera)return;
    zoom=state.overview?Math.min((width-24)/map.width,Math.max(1,height-180)/map.height):1;
    zoom=Math.max(.05,zoom);camera.width=width/zoom;camera.height=height/zoom;
    if(state.overview){camera.x=(map.width-camera.width)/2;camera.y=(map.height-camera.height)/2;}
    else camera.update(player,map,dt,snap);
  }
  function resize(){width=innerWidth;height=innerHeight;dpr=Math.min(devicePixelRatio||1,2);canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);updateCamera(0,true);}
  function reset(){clearMovement();Object.assign(player,map.spawn,{dir:'east'});state.overview=false;updateCamera(0,true);updateControls();canvas.focus({preventScroll:true});}
  function face(dx,dy){if(Math.abs(dx)+Math.abs(dy)<.01)return;player.dir=Math.abs(dx)>Math.abs(dy)?(dx<0?'west':'east'):(dy<0?'north':'south');}
  function step(dt){
    if(!state.ready||document.hidden)return;
    const x=player.x,y=player.y;
    const dx=Number(keys.has('d')||keys.has('arrowright'))-Number(keys.has('a')||keys.has('arrowleft'));
    const dy=Number(keys.has('s')||keys.has('arrowdown'))-Number(keys.has('w')||keys.has('arrowup'));
    if(dx||dy){state.path=[];const length=Math.hypot(dx,dy);nav.move(player,dx/length*210*dt,dy/length*210*dt);}
    else if(state.path.length)nav.follow(player,state.path,210,dt);
    player.walking=Math.hypot(player.x-x,player.y-y)>.01;face(player.x-x,player.y-y);
    if(!reduced.matches||player.walking)state.playerTime+=dt;
    const kind=player.walking?'walk':'idle';void loadSheet(kind,player.dir).catch(()=>{});
  }
  function paintPlayer(c){
    const meta=globalThis.DawnLuffyMetadata,kind=player.walking?'walk':'idle',dir=player.dir==='west'?'east':player.dir;
    const clip=meta?.clips[kind+'_brawler_bare'],image=sheets.get(kind+'-'+dir);
    c.save();c.fillStyle='#07131b77';c.beginPath();c.ellipse(player.x,player.y+1,15,5,0,0,Math.PI*2);c.fill();
    if(clip&&image){
      const n=Math.floor(state.playerTime*clip.fps)%8,f=clip.frames[dir][n],info=clip.directions[dir];
      const scale=meta.runtimeWorldHeight/info.bodyHeight,offset=player.walking?(meta.worldPresentation.walkOffsets.walk_brawler_bare[player.dir]?.[n]||0):0;
      c.translate(player.x+offset*scale,player.y);if(player.dir==='west')c.scale(-1,1);c.imageSmoothingEnabled=false;
      c.drawImage(image,...f.rect,-f.anchor[0]*scale,-f.anchor[1]*scale,512*scale,512*scale);
    }else{c.fillStyle='#f0d3a1';c.beginPath();c.arc(player.x,player.y-6,6,0,Math.PI*2);c.fill();}
    c.restore();
  }
  function silhouette(props){
    const hidden=props.filter(p=>MareWorld.occluded(player,[p],105,80));if(!hidden.length)return;
    const m=mask.getContext('2d'),c=cover.getContext('2d'),left=player.x-90,top=player.y-140;
    m.clearRect(0,0,180,160);m.save();m.translate(-left,-top);paintPlayer(m);m.restore();
    m.save();m.globalCompositeOperation='source-in';m.fillStyle='#edfff6';m.fillRect(0,0,180,160);m.restore();
    c.clearRect(0,0,180,160);c.save();c.translate(-left,-top);for(const p of hidden)renderer.prop(c,p,state.time,pauseAmbient());c.restore();
    m.save();m.globalCompositeOperation='destination-in';m.drawImage(cover,0,0);m.restore();
    ctx.save();ctx.globalAlpha=.48;ctx.drawImage(mask,left,top);ctx.restore();
  }
  function draw(){
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle='#111c25';ctx.fillRect(0,0,width,height);
    if(!state.ready)return;
    ctx.save();ctx.scale(zoom,zoom);camera.begin(ctx,map);
    renderer.ground(ctx,camera,camera.width,camera.height,state.time,pauseAmbient());
    const props=renderer.props(),items=MareWorld.sortDepth([{hero:true,y:player.y},...props.map(p=>({p,y:p.base}))]);
    for(const item of items)if(item.hero)paintPlayer(ctx);else renderer.prop(ctx,item.p,state.time,pauseAmbient());
    silhouette(props);renderer.foreground(ctx,camera,camera.width,camera.height,state.time,pauseAmbient());
    ctx.restore();ctx.restore();
  }
  function frame(now){
    const dt=last?Math.min(.05,Math.max(0,(now-last)/1000)):0;last=now;
    if(!document.hidden)state.time+=dt;step(dt);updateCamera(dt);draw();requestAnimationFrame(frame);
  }
  canvas.addEventListener('pointerdown',event=>{
    if(!state.ready||event.button>0)return;event.preventDefault();canvas.focus({preventScroll:true});
    const rect=canvas.getBoundingClientRect(),point={x:camera.x+(event.clientX-rect.left)/zoom,y:camera.y+(event.clientY-rect.top)/zoom};
    if(!nav.walkable(point.x,point.y)){announce('Escolha uma parte livre do chão.');return;}
    const route=nav.path(player,point);if(!route.length){announce('Não há passagem até esse ponto.');return;}state.path=route;
  });
  addEventListener('keydown',event=>{
    if(event.altKey||event.ctrlKey||event.metaKey||/INPUT|TEXTAREA|SELECT/.test(event.target.tagName))return;
    const key=event.key.toLowerCase();if(movement.has(key)){event.preventDefault();keys.add(key);}else if(key==='r'&&state.ready){event.preventDefault();reset();}
  });
  addEventListener('keyup',event=>keys.delete(event.key.toLowerCase()));addEventListener('blur',clearMovement);
  document.addEventListener('visibilitychange',()=>{clearMovement();last=0;});
  $('overview').addEventListener('click',()=>{state.overview=!state.overview;updateCamera(0,true);updateControls();});
  $('ambient').addEventListener('click',()=>{if(reduced.matches){announce('O dispositivo está com movimento reduzido ativado.');return;}state.ambient=!state.ambient;updateControls();});
  $('reset').addEventListener('click',()=>{if(state.ready)reset();});$('retry').addEventListener('click',()=>location.reload());
  reduced.addEventListener('change',()=>{if(reduced.matches)state.ambient=false;updateControls();});
  addEventListener('resize',resize);resize();updateControls();
  for(const button of document.querySelectorAll('.tools button'))button.disabled=true;
  async function start(){
    try{
      if(!map||!renderer||!globalThis.MareWorld)throw new Error('A prévia não carregou. Recarregue a página.');
      nav=new MareWorld.Navigation(map,map.navigationCell,10);
      await Promise.all([renderer.prepare(),loadSheet('idle','east'),loadSheet('walk','east')]);
      state.ready=true;$('loading').hidden=true;$('loading').setAttribute('aria-busy','false');
      for(const button of document.querySelectorAll('.tools button'))button.disabled=false;
      updateCamera(0,true);requestAnimationFrame(frame);
    }catch(error){state.error=String(error.message||error);$('loading-text').textContent='Não foi possível abrir a prévia. Recarregue para tentar novamente.';$('loading').setAttribute('aria-busy','false');$('retry').hidden=false;console.error(error);}
  }
  globalThis.ImpelPreview=Object.freeze({snapshot:()=>({ready:state.ready,error:state.error,overview:state.overview,ambientPaused:pauseAmbient(),player:{...player},camera:{x:camera.x,y:camera.y,width:camera.width,height:camera.height,zoom},pathLength:state.path.length})});
  void start();
})();
