'use strict';
/* Bounded, screen-local atmosphere. Local flames, surf and ground sand remain
 * in each map renderer; this pool never changes terrain or gameplay. */
((root)=>{
 const MAX=64,TAU=Math.PI*2;
 const finite=(n,fallback=0)=>Number.isFinite(n)?n:fallback;
 const fract=n=>n-Math.floor(n);
 const counts={sky:56,dust:28,leaves:14,sea:12,rain:52,resin:10};
 function profile(id){
  if(/^skypiea-0[1-4]$/.test(id))return 'sky';
  if(id==='alabasta'||/^alubarna-0[1-5]$/.test(id))return 'dust';
  if(id==='loguetown'||/^thriller-bark(?:-0[1-4])?$/.test(id))return 'rain';
  if(/^sabaody(?:-0[1-4])?$/.test(id))return 'resin';
  if(['dawn','rare','syrup','hunt','embers'].includes(id))return 'leaves';
  if(['conchas','orange','baratie','arlong','arena-espadachins'].includes(id)||/^enies-lobby(?:-0[1-5])?$/.test(id)||/^marineford(?:-0[1-6])?$/.test(id))return 'sea';
  // Lobby already authors its own motes, gulls and sand. Prison and boss arena
  // use localized smoke/fire; outdoor weather must never leak into them.
  return null;
 }
 function create(){
  const pool=Array.from({length:MAX},(_,i)=>({x:0,y:0,s:.5+(i%11)/11,a:.12+(i%7)*.025}));
  let mapId=null,mode=null,count=0,density=1,time=0,slow=0,fast=0,environment=null,rainCount=0;
  function reset(id){
   mapId=id;mode=profile(id);time=0;slow=0;fast=0;count=0;
   let seed=0;for(let i=0;i<id.length;i++)seed=(Math.imul(seed,31)+id.charCodeAt(i))>>>0;
   const phase=(seed%997)/997;
   for(let i=0;i<MAX;i++){
    pool[i].x=fract((i+.5)*.61803398875+phase);
    pool[i].y=fract((i+.5)*.38196601125+phase*.73);
   }
  }
  function update(id,dt,{reduced=false,hidden=false,paused=false,width=1,height=1,frameMs=16,environment:conditions=null}={}){
   id=typeof id==='string'?id:'';
   if(mapId!==id)reset(id);
   environment=conditions&&typeof conditions==='object'?conditions:null;
   mode=profile(id)||(environment&&environment.mapId===id&&environment.skyAt&&['lobby','good-valley','kingdom-war-bastion'].includes(id)?'sea':null);
   if(environment&&(environment.paused||environment.hidden||environment.reduced))return;
   if(!mode||reduced||hidden){count=0;return;}
   if(paused)return;
   dt=Math.max(0,Math.min(.1,finite(dt)));
   width=Math.max(1,finite(width,1));height=Math.max(1,finite(height,1));
   if(finite(frameMs,16)>24){slow+=dt;fast=0;}else{fast+=dt;slow=Math.max(0,slow-dt);}
   if(slow>1){density=Math.max(.25,density-.25);slow=0;}
   if(fast>5){density=Math.min(1,density+.1);fast=0;}
   time+=dt;
   const detail=density*(environment?Math.max(0,Math.min(1,finite(environment.density,1))):1);
   const rain=environment?Math.max(0,Math.min(1,finite(environment.rain))):1;
   rainCount=mode==='rain'?Math.round(counts.rain*detail*rain):environment?Math.round(28*detail*rain):0;
   count=Math.min(MAX,mode==='rain'?rainCount:Math.round(counts[mode]*detail)+rainCount);
   const breeze=1+.18*Math.sin(time*.42);
   for(let i=0;i<count;i++){
    const p=pool[i];let vx,vy;
    if(mode==='rain'||i<rainCount){vx=24+p.s*10;vy=190+p.s*80;}
    else if(mode==='sky'){vx=Math.sin(time*.55+i)*10;vy=-(28+p.s*24);}
    else if(mode==='resin'){vx=6+Math.sin(time*.4+i)*4;vy=-12-p.s*7;}
    else if(mode==='leaves'){vx=(15+p.s*12)*breeze;vy=4+Math.sin(time*.7+i)*9;}
    else if(mode==='sea'){vx=(20+p.s*10)*breeze;vy=-3+Math.sin(time*.5+i)*4;}
    else {vx=(28+p.s*18)*breeze;vy=5+Math.sin(time*.45+i)*4;}
    if(environment){vx*=finite(environment.windX,1)*(.55+.45*Math.max(0,Math.min(1.5,finite(environment.windStrength,1))));if(mode!=='rain'&&i>=rainCount)vy+=finite(environment.windY)*6;}
    p.x=fract(p.x+dt*vx/width);p.y=fract(p.y+dt*vy/height);
   }
  }
  function draw(ctx,camera,width,height){
   if(!count||!ctx||!camera||!Number.isFinite(camera.x)||!Number.isFinite(camera.y)||!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)return;
   ctx.save();ctx.beginPath();ctx.rect(camera.x,camera.y,width,height);ctx.clip();ctx.lineCap='round';
   if(environment?.clipSky&&!environment.clipSky(ctx,camera,width,height)){ctx.restore();return;}
   for(let i=0;i<count;i++){
    const p=pool[i],x=camera.x+p.x*width,y=camera.y+p.y*height;
    if(environment?.skyAt&&!environment.skyAt(x,y))continue;
    const fade=.3+.7*Math.sin(p.x*Math.PI)**2;
    ctx.globalAlpha=p.a*fade;ctx.beginPath();
    if(mode==='rain'||i<rainCount){
     const length=8+p.s*7;ctx.strokeStyle='#c4d7e2';ctx.lineWidth=.65+p.s*.2;
     if(environment?.skyAt&&!environment.skyAt(x+length*.12,y+length))continue;
     ctx.moveTo(x,y);ctx.lineTo(x+length*.12,y+length);ctx.stroke();
    }else if(mode==='leaves'){
     const turn=Math.sin(time*1.1+i*2.3),length=2.2+p.s;
     ctx.fillStyle=i%3?'#899653':'#c2a76c';
     ctx.ellipse(x,y,length,.65+Math.abs(turn)*.7,turn*.8,0,TAU);ctx.fill();
    }else if(mode==='dust'){
     // Airborne grains are finer and quieter than the authored ground gusts.
     ctx.fillStyle='#ecd6a3';ctx.ellipse(x,y,1.2+p.s,.55,0,0,TAU);ctx.fill();
     if(i%5===0){ctx.strokeStyle='#dfc18a';ctx.lineWidth=.6;ctx.moveTo(x-8,y-1);ctx.quadraticCurveTo(x-3,y-2,x+4,y);ctx.stroke();}
    }else if(mode==='sea'){
     ctx.fillStyle='#dceee7';ctx.arc(x,y,.55+p.s*.45,0,TAU);ctx.fill();
    }else if(mode==='resin'){
     // Small resin glints complement the map's existing large rising bubbles.
     ctx.fillStyle=i%2?'#d9f0ce':'#f2e2b2';ctx.arc(x,y,.8+p.s*.6,0,TAU);ctx.fill();
    }else{
     ctx.globalAlpha=.3+p.a*.35;ctx.fillStyle='#67caff';ctx.strokeStyle='#2479af';ctx.lineWidth=1;
     ctx.arc(x,y,1.5+p.s,0,TAU);ctx.fill();ctx.stroke();
     if(i%4===0){ctx.strokeStyle='#55b9f2';ctx.globalAlpha=.28;ctx.beginPath();ctx.moveTo(x,y);ctx.bezierCurveTo(x+8,y-10,x-6,y-23,x+2,y-34-p.s*8);ctx.stroke();}
    }
   }
   ctx.restore();
  }
  return {update,draw,stats:()=>({mode,count,capacity:pool.length,density,time,rainCount})};
 }
 const api={create,MAX};root.MareAmbientWeather=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
