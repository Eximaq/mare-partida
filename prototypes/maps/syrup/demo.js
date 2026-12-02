'use strict';
/* Isolated map review: the shipped renderer, navigation and camera; no account or save access. */
(()=>{
  const $=id=>document.getElementById(id),canvas=$('world'),ctx=canvas.getContext('2d',{alpha:false});
  const renderer=globalThis.MareSyrupModular,layout=globalThis.MareSyrupLayout;
  const state={ready:false,error:null,overview:false,collisions:false,ambient:!matchMedia('(prefers-reduced-motion: reduce)').matches,time:0,path:[]};
  const map=globalThis.MareMapExports?.build('syrup'),nav=map&&new MareWorld.Navigation(map,map.navigationCell,10);
  const player={...(map?.spawn||{x:1504,y:1952}),dir:'south',walking:false,walkTime:0};
  const camera=globalThis.MareWorld&&new MareWorld.Camera(),keys=new Set(),images={};
  let previous=0,dpr=1,width=1,height=1,zoom=1,noticeUntil=0;
  const movement=new Set(['w','a','s','d','ArrowUp','ArrowLeft','ArrowDown','ArrowRight']);
  function message(text){$('notice').textContent=text;$('notice').classList.add('visible');noticeUntil=performance.now()+2300;}
  function view(snap=false,dt=.016){
    if(!camera||!map)return;
    if(state.overview){zoom=Math.min(width/map.width,height/map.height)*.98;camera.width=width/zoom;camera.height=height/zoom;camera.x=(map.width-camera.width)/2;camera.y=(map.height-camera.height)/2;}
    else{zoom=1;camera.width=width;camera.height=height;camera.update(player,map,dt,snap,player);}
  }
  function resize(){width=innerWidth;height=innerHeight;dpr=Math.min(devicePixelRatio||1,2);canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);view(true);}
  function setOverview(value){state.overview=value;$('overview').setAttribute('aria-pressed',String(value));$('follow').setAttribute('aria-pressed',String(!value));view(true);}
  function setAmbient(value){state.ambient=value;$('ambient').setAttribute('aria-pressed',String(value));$('ambient').textContent=value?'Ambiente ativo':'Ambiente pausado';}
  function clearMovement(){keys.clear();state.path=[];player.walking=false;}
  function reset(){clearMovement();Object.assign(player,map.spawn,{dir:'south'});setOverview(false);view(true);message('De volta ao cais de Syrup.');}
  function goTo(x,y){
    if(!state.ready)return;
    const route=nav.path(player,{x,y});
    if(!route.length){message('Escolha um ponto do caminho.');return;}
    state.path=route;
  }
  function update(dt){
    const x=player.x,y=player.y,speed=235;
    let dx=Number(keys.has('d')||keys.has('ArrowRight'))-Number(keys.has('a')||keys.has('ArrowLeft'));
    let dy=Number(keys.has('s')||keys.has('ArrowDown'))-Number(keys.has('w')||keys.has('ArrowUp'));
    if(dx||dy){state.path=[];const norm=Math.hypot(dx,dy);nav.move(player,dx/norm*speed*dt,dy/norm*speed*dt);}
    else if(state.path.length)nav.follow(player,state.path,speed,dt);
    dx=player.x-x;dy=player.y-y;player.walking=Math.hypot(dx,dy)>.001;
    if(player.walking){player.dir=Math.abs(dx)>Math.abs(dy)?dx>0?'east':'west':dy>0?'south':'north';player.walkTime+=dt;}
    else player.walkTime=0;
    const closest=layout.source.districts.reduce((a,b)=>Math.hypot(a.x-player.x,a.y-player.y)<Math.hypot(b.x-player.x,b.y-player.y)?a:b);
    $('district').textContent=player.y>1850?'Cais de Syrup':player.y<730&&player.x>1300&&player.x<2200?'Jardins de Kaya':closest.name;
  }
  function drawPlayer(c){
    const meta=DawnLuffyMetadata,kind=player.walking?'walk':'idle',dir=player.dir==='west'?'east':player.dir,clip=meta.clips[kind+'_brawler_bare'];
    const time=player.walking?player.walkTime:state.time,n=Math.floor(time*clip.fps)%8,f=clip.frames[dir][n],scale=meta.runtimeWorldHeight/clip.directions[dir].bodyHeight;
    const offset=player.walking?meta.worldPresentation.walkOffsets.walk_brawler_bare[player.dir]?.[n]||0:0;
    c.save();c.translate(player.x+offset*scale,player.y);c.fillStyle='#1d352d55';c.beginPath();c.ellipse(0,1,16,5,0,0,Math.PI*2);c.fill();
    if(player.dir==='west')c.scale(-1,1);c.imageSmoothingEnabled=false;
    c.drawImage(images[kind+'-'+dir],...f.rect,-f.anchor[0]*scale,-f.anchor[1]*scale,512*scale,512*scale);c.restore();
  }
  function draw(){
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle='#244d4d';ctx.fillRect(0,0,width,height);
    ctx.save();ctx.scale(zoom,zoom);ctx.translate(-camera.x,-camera.y);
    const paused=!state.ambient||document.hidden;
    renderer.ground(ctx,camera,camera.width,camera.height,state.time,paused);
    const items=MareWorld.sortDepth([{kind:'player',y:player.y},...renderer.props().map(p=>({kind:'prop',y:p.base,p}))]);
    for(const item of items)if(item.kind==='player')drawPlayer(ctx);else renderer.prop(ctx,item.p,state.time,paused);
    renderer.foreground(ctx,camera,camera.width,camera.height,state.time,paused);
    if(state.collisions){ctx.lineWidth=1.5/zoom;ctx.strokeStyle='#f79276';ctx.fillStyle='#e0573b26';for(const p of map.colliders){ctx.fillRect(p.x,p.y,p.w,p.h);ctx.strokeRect(p.x,p.y,p.w,p.h);}ctx.strokeStyle='#f6e1a7';for(const floor of layout.walkableAreas){ctx.beginPath();floor.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();ctx.stroke();}}
    ctx.restore();
  }
  function frame(at){
    const dt=previous?Math.min(.05,Math.max(0,(at-previous)/1000)):0;previous=at;
    if(state.ready){if(!document.hidden){state.time+=dt;update(dt);view(false,dt);}draw();}
    if(noticeUntil&&at>=noticeUntil){$('notice').classList.remove('visible');noticeUntil=0;}
    requestAnimationFrame(frame);
  }
  async function init(){
    try{
      if(!renderer||!map||!nav)throw new Error('Os arquivos do cenário não foram carregados.');
      await Promise.all([renderer.prepare(),...['idle','walk'].flatMap(kind=>['south','north','east'].map(dir=>new Promise((resolve,reject)=>{
        const im=new Image();im.onload=()=>{images[kind+'-'+dir]=im;resolve();};im.onerror=()=>reject(new Error('Não foi possível carregar o personagem.'));im.src='../dawn/assets/luffy/luffy-'+kind+'-'+dir+'.png';
      })))]);
      state.ready=true;$('loading').hidden=true;resize();
    }catch(error){state.error=error.message;$('loading').querySelector('h2').textContent='Não foi possível abrir Syrup';$('loading-message').textContent='Recarregue para tentar novamente.';console.error(error);}
  }
  $('overview').onclick=()=>setOverview(true);$('follow').onclick=()=>setOverview(false);$('ambient').onclick=()=>setAmbient(!state.ambient);
  $('collisions').onclick=()=>{state.collisions=!state.collisions;$('collisions').setAttribute('aria-pressed',String(state.collisions));};$('reset').onclick=reset;
  canvas.addEventListener('pointerdown',e=>{if(e.button!==0)return;canvas.focus({preventScroll:true});goTo(camera.x+e.clientX/zoom,camera.y+e.clientY/zoom);});
  addEventListener('keydown',e=>{if(e.target?.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName||''))return;const key=e.key.length===1?e.key.toLowerCase():e.key;if(movement.has(key)){e.preventDefault();keys.add(key);}});
  addEventListener('keyup',e=>keys.delete(e.key.length===1?e.key.toLowerCase():e.key));addEventListener('blur',clearMovement);addEventListener('resize',resize);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clearMovement();});
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',e=>setAmbient(!e.matches));
  globalThis.SyrupPreview={snapshot:()=>({ready:state.ready,error:state.error,overview:state.overview,ambient:state.ambient,collisions:state.collisions,player:{x:player.x,y:player.y,dir:player.dir,walking:player.walking},camera:{x:camera.x,y:camera.y,width:camera.width,height:camera.height,zoom},pathLength:state.path.length,walkable:nav.walkable(player.x,player.y),renderer:renderer?.snapshot?.()})};
  setAmbient(state.ambient);resize();void init();requestAnimationFrame(frame);
})();
