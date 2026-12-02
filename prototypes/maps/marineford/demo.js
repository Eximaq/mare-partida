'use strict';
/* Visual map review: real terrain, navigation and approved idle poses.
 * It does not create an event, run combat or access an account/save. */
(()=>{
  const $=id=>document.getElementById(id),canvas=$('world'),ctx=canvas.getContext('2d',{alpha:false});
  const renderer=globalThis.MareMarinefordLiving,layout=globalThis.MareMarinefordLayout,D=globalThis.MareWeeklyAdmirals;
  const weeklyMap=layout&&globalThis.MareMapExports?.build('marineford'),navs=new Map();
  const state={ready:false,error:null,mapId:'marineford-01',mode:'hunt',overview:false,collisions:false,ambient:!matchMedia('(prefers-reduced-motion: reduce)').matches,time:0,path:[]};
  const player={...(layout?.source.spawn||{x:1536,y:1824}),dir:'south',walking:false,walkTime:0};
  const camera=globalThis.MareWorld&&new MareWorld.Camera(),keys=new Set(),images={};
  let map=weeklyMap,nav=null,boss=null,previous=0,dpr=1,width=1,height=1,zoom=1,noticeUntil=0,silhouette=null,cover=null;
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
  function setAdmiral(){
    if(!D||!layout)return;
    const id=D.valid($('admiral').value)?$('admiral').value:'akainu';
    boss=D.initialize({id:'preview-'+id,source:'weekly-boss',...layout.source.weeklyBossSpawn,alive:true,hp:D.balance.hp,nextAoeAt:0,emberFacing:'south',emberElapsed:0,moving:0},id);
    if(state.mode==='weekly')$('context').textContent='Prévia visual do boss semanal · '+D.roster[id].name;
  }
  function setDestination(id){
    if(!renderer?.has(id))return;
    const next=id==='marineford'?weeklyMap:globalThis.MareLateArchipelago?.worlds[id]?.map;if(!next)return;
    clearMovement();map=next;state.mapId=id;state.mode=id==='marineford'?'weekly':'hunt';
    if(!navs.has(id))navs.set(id,new MareWorld.Navigation(map,map.navigationCell,10));nav=navs.get(id);
    Object.assign(player,map.spawn,{dir:'south',walkTime:0});
    $('admiral-choice').hidden=state.mode!=='weekly';$('plaza').textContent=state.mode==='weekly'?'Ver chefe':'Praça';
    if(state.mode==='weekly')setAdmiral();else{const spec=MareLateArchipelago.worlds[id].spec;$('context').textContent='6 encontros · níveis '+spec.min+'–'+spec.max;}
    $('district').textContent='Cais da Marinha';view(true);
  }
  function reset(){if(!map)return;clearMovement();Object.assign(player,map.spawn,{dir:'south',walkTime:0});setOverview(false);view(true);message('De volta à chegada de Marineford.');}
  function goTo(x,y){
    if(!state.ready)return;
    const route=nav.path(player,{x,y});if(!route.length){message('Escolha um ponto da praça ou do cais.');return;}
    keys.clear();state.path=route;
  }
  function update(dt){
    const x=player.x,y=player.y,speed=235;
    let dx=Number(keys.has('d')||keys.has('ArrowRight'))-Number(keys.has('a')||keys.has('ArrowLeft'));
    let dy=Number(keys.has('s')||keys.has('ArrowDown'))-Number(keys.has('w')||keys.has('ArrowUp'));
    if(dx||dy){state.path=[];const norm=Math.hypot(dx,dy);nav.move(player,dx/norm*speed*dt,dy/norm*speed*dt);}
    else if(state.path.length)nav.follow(player,state.path,speed,dt);
    dx=player.x-x;dy=player.y-y;player.walking=Math.hypot(dx,dy)>.001;
    if(player.walking){player.dir=Math.abs(dx)>Math.abs(dy)?dx>0?'east':'west':dy>0?'south':'north';player.walkTime+=dt;}else player.walkTime=0;
    if(boss&&state.ambient)boss.emberElapsed+=dt;
    const closest=layout.source.districts.reduce((a,b)=>Math.hypot(a.x-player.x,a.y-player.y)<Math.hypot(b.x-player.x,b.y-player.y)?a:b);
    $('district').textContent=player.y>1750?'Cais da Marinha':closest.name;
  }
  function drawPlayer(c){
    const meta=DawnLuffyMetadata,kind=player.walking?'walk':'idle',dir=player.dir==='west'?'east':player.dir,clip=meta.clips[kind+'_brawler_bare'];
    const time=player.walking?player.walkTime:state.time,n=Math.floor(time*clip.fps)%8,f=clip.frames[dir][n],scale=meta.runtimeWorldHeight/clip.directions[dir].bodyHeight;
    const offset=player.walking?meta.worldPresentation.walkOffsets.walk_brawler_bare[player.dir]?.[n]||0:0;
    c.save();c.translate(player.x+offset*scale,player.y);c.fillStyle='#182b3b55';c.beginPath();c.ellipse(0,1,16,5,0,0,Math.PI*2);c.fill();
    if(player.dir==='west')c.scale(-1,1);c.imageSmoothingEnabled=false;
    c.drawImage(images[kind+'-'+dir],...f.rect,-f.anchor[0]*scale,-f.anchor[1]*scale,512*scale,512*scale);c.restore();
  }
  function drawSilhouette(props,paused){
    const h=DawnLuffyMetadata.runtimeWorldHeight,w=Math.ceil(Math.max(160,h*1.8)),height=Math.ceil(h+64);
    if(!MareWorld.occluded(player,props,h,Math.max(48,h)))return;
    silhouette ||= document.createElement('canvas');cover ||= document.createElement('canvas');
    for(const surface of [silhouette,cover])if(surface.width!==w||surface.height!==height){surface.width=w;surface.height=height;}
    const left=Math.floor(player.x-w/2),top=Math.floor(player.y-h-32),mask=silhouette.getContext('2d'),over=cover.getContext('2d');
    mask.clearRect(0,0,w,height);mask.save();mask.translate(-left,-top);drawPlayer(mask);mask.restore();
    mask.save();mask.globalCompositeOperation='source-in';mask.fillStyle='#edfff6';mask.fillRect(0,0,w,height);mask.restore();
    over.clearRect(0,0,w,height);over.save();over.translate(-left,-top);
    for(const p of props)if(MareWorld.occluded(player,[p],h+32,w))renderer.prop(over,p,state.time,paused);
    over.restore();mask.save();mask.globalCompositeOperation='destination-in';mask.drawImage(cover,0,0);mask.restore();
    ctx.save();ctx.globalAlpha=.48;ctx.drawImage(silhouette,left,top);ctx.restore();
  }
  function drawMarkers(){
    if(state.mode!=='hunt')return;
    ctx.save();ctx.strokeStyle='#dfbf79';ctx.fillStyle='#294759';ctx.lineWidth=1.5;ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 12px Trebuchet MS';
    MareLateArchipelago.worlds[state.mapId].slots.forEach((p,i)=>{ctx.beginPath();ctx.ellipse(p.x,p.y,14,8,0,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.fillStyle='#ffe7ae';ctx.fillText(String(i+1),p.x,p.y-19);ctx.fillStyle='#294759';});
    const p=map.returnPoint;if(p){ctx.beginPath();ctx.ellipse(p.x,p.y,28,12,0,0,Math.PI*2);ctx.stroke();ctx.fillStyle='#ffe7ae';ctx.fillText('Retorno regional',p.x,p.y+29);}ctx.restore();
  }
  function draw(){
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle='#24495c';ctx.fillRect(0,0,width,height);
    ctx.save();ctx.scale(zoom,zoom);ctx.translate(-camera.x,-camera.y);
    const paused=!state.ambient||document.hidden,props=renderer.props();
    renderer.ground(ctx,camera,camera.width,camera.height,state.time,paused);drawMarkers();
    const items=MareWorld.sortDepth([{kind:'player',y:player.y},...(state.mode==='weekly'?[{kind:'boss',y:boss.y}]:[]),...props.map(p=>({kind:'prop',y:p.base,p}))]);
    for(const item of items)if(item.kind==='player')drawPlayer(ctx);else if(item.kind==='boss')MareWeeklyAdmiralArt.draw(ctx,boss,state.time*1000);else renderer.prop(ctx,item.p,state.time,paused);
    drawSilhouette(props,paused);renderer.foreground(ctx,camera,camera.width,camera.height,state.time,paused);
    if(state.mode==='weekly'){ctx.save();ctx.textAlign='center';ctx.fillStyle='#ffdfa0';ctx.strokeStyle='#152b3b';ctx.lineWidth=3;ctx.font='bold 16px Georgia';const y=boss.y-MareWeeklyAdmiralArt.height(boss)-20;ctx.strokeText(boss.name,boss.x,y);ctx.fillText(boss.name,boss.x,y);ctx.restore();}
    if(state.collisions){ctx.lineWidth=1.5/zoom;ctx.strokeStyle='#f79276';ctx.fillStyle='#e0573b26';for(const p of map.colliders){ctx.fillRect(p.x,p.y,p.w,p.h);ctx.strokeRect(p.x,p.y,p.w,p.h);}ctx.strokeStyle='#f6e1a7';for(const floor of layout.walkableAreas){ctx.beginPath();floor.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();ctx.stroke();}ctx.strokeStyle='#a8e1c4';for(const p of map.safeZones){ctx.beginPath();ctx.arc(p.x,p.y,p.radius,0,Math.PI*2);ctx.stroke();}}
    ctx.restore();
  }
  function frame(at){
    const dt=previous?Math.min(.05,Math.max(0,(at-previous)/1000)):0;previous=at;
    if(state.ready){if(!document.hidden){state.time+=dt;update(dt);view(false,dt);}draw();}
    if(noticeUntil&&at>=noticeUntil){$('notice').classList.remove('visible');noticeUntil=0;}
    requestAnimationFrame(frame);
  }
  function loadImage(key,path){return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>{images[key]=im;resolve();};im.onerror=()=>reject(new Error('Não foi possível carregar '+key+'.'));im.src=path;});}
  async function init(){
    try{
      if(!renderer||!map||!nav||!D||!globalThis.MareWeeklyAdmiralArt)throw new Error('Os arquivos do cenário não foram carregados.');
      await Promise.all([renderer.prepare(),...['idle','walk'].flatMap(kind=>['south','north','east'].map(dir=>loadImage(kind+'-'+dir,'prototypes/maps/dawn/assets/luffy/luffy-'+kind+'-'+dir+'.png'))),
        ...D.ids.map(id=>loadImage('admiral-'+id,'assets/weekly-boss/admirals/'+id+'/south-idle.webp'))]);
      state.ready=true;$('loading').hidden=true;resize();
    }catch(error){state.error=error.message;$('loading').querySelector('h2').textContent='Não foi possível abrir Marineford';$('loading-message').textContent='Recarregue para tentar novamente.';console.error(error);}
  }
  $('destination').onchange=()=>setDestination($('destination').value);$('admiral').onchange=setAdmiral;
  $('overview').onclick=()=>setOverview(true);$('follow').onclick=()=>setOverview(false);$('ambient').onclick=()=>setAmbient(!state.ambient);
  $('collisions').onclick=()=>{state.collisions=!state.collisions;$('collisions').setAttribute('aria-pressed',String(state.collisions));};$('reset').onclick=reset;
  $('plaza').onclick=()=>{const p=layout.source.weeklyBossSpawn;goTo(p.x,p.y+(state.mode==='weekly'?180:0));};
  canvas.addEventListener('pointerdown',e=>{if(e.button!==0)return;canvas.focus({preventScroll:true});goTo(camera.x+e.clientX/zoom,camera.y+e.clientY/zoom);});
  addEventListener('keydown',e=>{if(e.target?.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName||''))return;const key=e.key.length===1?e.key.toLowerCase():e.key;if(movement.has(key)){e.preventDefault();keys.add(key);}});
  addEventListener('keyup',e=>keys.delete(e.key.length===1?e.key.toLowerCase():e.key));addEventListener('blur',clearMovement);addEventListener('resize',resize);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clearMovement();});
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',e=>setAmbient(!e.matches));
  globalThis.MarinefordPreview={snapshot:()=>({ready:state.ready,error:state.error,mapId:state.mapId,mode:state.mode,overview:state.overview,ambient:state.ambient,collisions:state.collisions,
    player:{x:player.x,y:player.y,dir:player.dir,walking:player.walking},camera:{x:camera.x,y:camera.y,width:camera.width,height:camera.height,zoom},pathLength:state.path.length,walkable:!!nav?.walkable(player.x,player.y),
    encounterIds:state.mode==='hunt'?MareLateArchipelago.worlds[state.mapId].slots.map(p=>p.id):[],returnPoint:map?.returnPoint?{...map.returnPoint}:null,safeZones:(map?.safeZones||[]).map(p=>({...p})),
    boss:state.mode==='weekly'&&boss?{id:boss.weeklyBossId,name:boss.name,x:boss.x,y:boss.y,height:MareWeeklyAdmiralArt.height(boss)}:null,renderer:renderer?.snapshot?.()})};
  setDestination(state.mapId);setAmbient(state.ambient);resize();void init();requestAnimationFrame(frame);
})();
