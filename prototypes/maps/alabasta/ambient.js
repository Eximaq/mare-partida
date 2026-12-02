/* Calm desert ambience. Public time is seconds and all motion is a pure function
 * of a 600-second repeating clock. Pause freezes the sampled pose, including FX. */
'use strict';
((root)=>{
  const TAU=Math.PI*2,PERIOD=600,HINGE=.85;
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const finite=(v,f=0)=>Number.isFinite(v)?v:f;
  const fract=v=>v-Math.floor(v);
  const phaseTime=t=>((finite(t)%PERIOD)+PERIOD)%PERIOD;
  const wave=(t,cycles,phase=0)=>Math.sin(phaseTime(t)*TAU/PERIOD*cycles+phase);
  function seed(id){
    const s=String(id??'alabasta');let h=2166136261;
    for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);
    h=Math.imul(h^(h>>>16),0x85ebca6b);return((h^(h>>>13))>>>0)/4294967296;
  }
  function identity(p){return p.id??`${p.kind}:${p.x}:${p.y}:${p.base}`;}
  function visible(x,y,w,h,camera,pad=0){
    if(!camera)return true;
    const cw=camera.width??camera.w,ch=camera.height??camera.h;
    if(!(cw>0&&ch>0))return true;
    return x+w+pad>=camera.x&&y+h+pad>=camera.y&&x-pad<=camera.x+cw&&y-pad<=camera.y+ch;
  }
  function createClock(){
    let source=null,value=0,wasPaused=false;
    return{sample(seconds,paused=false){
      if(!Number.isFinite(seconds))return value;
      if(source===null)value=phaseTime(seconds);
      else if(!paused&&!wasPaused)value=phaseTime(value+Math.max(0,seconds-source));
      source=seconds;wasPaused=!!paused;return value;
    }};
  }
  function foliageOffset(p,relativeY,seconds,enabled=true){
    if(!enabled||relativeY>=HINGE)return 0;
    const s=seed(identity(p)),phase=s*TAU,t=phaseTime(seconds),kind=p.kind||'';
    const small=p.vegetation||/shrub|grass|reed/.test(kind),cactus=/cactus/.test(kind);
    const baseAmplitude=small?1.8+s: cactus?.65+s*.35:4.5+s*3;
    const requested=finite(p.wind?.amplitude,baseAmplitude),maximum=small?3.2:cactus?1.2:9;
    const amplitude=Math.min(clamp(requested,0,maximum),Math.max(0,finite(p.h,120))*(small?.06:.045));
    const gust=wave(t,25,-finite(p.x)*.00035-finite(p.base,p.y)*.00015);
    const sway=.76*wave(t,83+Math.floor(s*4),phase)+.13*wave(t,151,phase*.71)+.11*gust;
    return amplitude*sway*(HINGE-clamp(relativeY,0,HINGE))/HINGE;
  }
  function clothOffset(u,v,seconds,id,amplitude=2.4,anchor='top'){
    const free=clamp(anchor==='left'?u:v,0,1),phase=seed(id)*TAU;
    const amount=clamp(finite(amplitude,2.4),0,5),d=amount*free*free*(.8*wave(seconds,173,phase-free*3.4)+.2*wave(seconds,251,phase-free*4.7));
    return anchor==='left'?{x:0,y:d}:{x:d,y:0};
  }
  function drawSprite(ctx,sprite,p,seconds,enabled=true){
    if(!sprite||!(p.w>0&&p.h>0))return 0;
    const x=finite(p.x),y=finite(p.y),w=p.w,h=p.h,flip=!!p.flip,kind=p.kind||'';
    const vegetative=p.wind!=='cloth'&&!p.cloth&&(!!p.vegetation||!!p.wind||/palm|acacia|shrub|cactus|reed|grass/i.test(kind));
    ctx.save();ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.translate(x+(flip?w:0),y);if(flip)ctx.scale(-1,1);
    const sw=sprite.naturalWidth||sprite.width,sh=sprite.naturalHeight||sprite.height;
    if(vegetative&&enabled){
      const rootY=clamp(finite(p.base,y+h)-y,0,h),hinge=rootY*HINGE,shift=foliageOffset(p,0,seconds);
      if(hinge>1){
        const lower=Math.max(0,hinge-.5),sourceLower=lower/h*sh;
        ctx.drawImage(sprite,0,sourceLower,sw,sh-sourceLower,0,lower,w,h-lower);
        const local=flip?-shift:shift;ctx.transform(1,0,-local/hinge,1,local,0);ctx.drawImage(sprite,0,0,sw,hinge/h*sh,0,0,w,hinge);ctx.restore();return 2;
      }
    }
    // Authored cloth regions are fractional sprite coordinates. Only cloth is
    // deformed; columns, poles, roof masonry and the ground contact stay fixed.
    const cloth=enabled&&p.cloth;
    if(cloth&&cloth.w>0&&cloth.h>0){
      const rx=clamp(cloth.x,0,1)*w,ry=clamp(cloth.y,0,1)*h,rw=clamp(cloth.w,0,1)*w,rh=clamp(cloth.h,0,1)*h;
      ctx.save();ctx.beginPath();ctx.rect(0,0,w,h);ctx.rect(rx,ry,rw,rh);ctx.clip('evenodd');ctx.drawImage(sprite,0,0,w,h);ctx.restore();
      const strips=8,anchor=cloth.anchor||'top';
      for(let i=0;i<strips;i++){
        const u=i/strips,v=(i+1)/strips,offset=clothOffset(u,u,seconds,identity(p),cloth.amplitude,anchor);
        if(anchor==='left')ctx.drawImage(sprite,(rx+rw*u)/w*sw,ry/h*sh,rw*(v-u)/w*sw,rh/h*sh,rx+rw*u,ry+offset.y,rw*(v-u)+.35,rh);
        else ctx.drawImage(sprite,rx/w*sw,(ry+rh*u)/h*sh,rw/w*sw,rh*(v-u)/h*sh,rx+offset.x,ry+rh*u,rw,rh*(v-u)+.35);
      }
      ctx.restore();return strips+1;
    }
    ctx.drawImage(sprite,0,0,w,h);
    if(p.animation==='fire'&&p.active!==false)fire(ctx,{x:w*.5,y:h*.2,w:w*.4,h:Math.min(30,h*.52),id:identity(p)},enabled?seconds:0);
    ctx.restore();return 1;
  }
  function fire(ctx,p,seconds){
    const {x,y,w,h}=p,phase=seed(p.id)*TAU,t=phaseTime(seconds);
    ctx.save();
    const glow=ctx.createRadialGradient(x,y-h*.25,1,x,y-h*.25,w*1.2);glow.addColorStop(0,'rgba(255,187,77,.1)');glow.addColorStop(1,'rgba(255,170,50,0)');ctx.fillStyle=glow;ctx.fillRect(x-w*1.2,y-h*.25-w*1.2,w*2.4,w*2.4);
    function flame(scale,color,extra){
      const width=w*scale,height=h*scale,a=wave(t,319,phase+extra),b=wave(t,457,phase*.7+extra);
      ctx.beginPath();ctx.moveTo(x-width*.48,y);
      ctx.bezierCurveTo(x-width*.56,y-height*.25,x-width*.2,y-height*.56,x-width*.18+a*width*.08,y-height*.74);
      ctx.quadraticCurveTo(x-width*.12,y-height*.45,x+width*.02,y-height*.36);
      ctx.quadraticCurveTo(x-width*.08,y-height*.73,x+a*width*.13,y-height*(.95+b*.035));
      ctx.bezierCurveTo(x+width*.32,y-height*.74,x+width*.17,y-height*.44,x+width*.37,y-height*.3);
      ctx.quadraticCurveTo(x+width*.55,y-height*.1,x+width*.46,y);ctx.closePath();ctx.fillStyle=color;ctx.fill();
    }
    flame(1,'#d9662f',0);flame(.74,'#ffb548',.6);flame(.4,'#ffe2a0',1.5);
    for(let i=0;i<3;i++){
      const u=fract(t*(47+i)/PERIOD+seed(p.id+'-smoke-'+i)),alpha=Math.sin(u*Math.PI)*.095,r=2+u*3.5,xx=x+u*13+wave(t,41,i)*1.3,yy=y-h*.9-u*27;
      const g=ctx.createRadialGradient(xx,yy,0,xx,yy,r);g.addColorStop(0,`rgba(126,109,86,${alpha})`);g.addColorStop(1,'rgba(126,109,86,0)');ctx.fillStyle=g;ctx.fillRect(xx-r,yy-r,r*2,r*2);
    }
    ctx.restore();
  }
  function water(ctx,terrain,seconds,camera,enabled=true){
    const b=terrain?.oasisBounds;if(!enabled||!b||!visible(b.x,b.y,b.w,b.h,camera,8))return 0;
    ctx.save();terrain.clipWater(ctx);ctx.lineCap='round';let drawn=0;
    const scale=Math.max(.3,Math.min(1,b.w/360)),t=phaseTime(seconds);
    // Short glints travel with the breeze. Every stroke is clipped to exact
    // water geometry; no texture scrolling can disturb the bank or the reeds.
    for(let i=0;i<27;i++){
      const s=seed('oasis-wave-'+i),q=seed('oasis-row-'+i),u=fract(t*(30+i%4)/PERIOD+s);
      const x=b.x+u*(b.w+60)-30,y=b.y+b.h*(.08+.84*q)+wave(t,71,s*TAU)*1.7*scale;
      const len=(9+19*seed('oasis-length-'+i))*scale,fade=Math.sin(u*Math.PI)**1.5;
      ctx.strokeStyle=`rgba(221,246,220,${(.13+.13*q)*fade})`;ctx.lineWidth=(.9+.45*q)*scale;
      ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+len*.4,y-1.5*scale,x+len,y-.4*scale);ctx.stroke();drawn++;
    }
    const shore=terrain.shore||[];
    for(let i=0;i<shore.length;i+=3){
      const a=shore[i],b2=shore[(i+1)%shore.length];if(!a||!b2)continue;
      const u=fract(t*80/PERIOD+seed('shore-'+i)),offset=3+u*8,alpha=Math.sin(u*Math.PI)*.15;
      ctx.beginPath();ctx.moveTo(a.x+a.nx*offset,a.y+a.ny*offset);ctx.lineTo(b2.x+b2.nx*offset,b2.y+b2.ny*offset);
      ctx.strokeStyle=`rgba(226,241,211,${alpha})`;ctx.lineWidth=1.15;ctx.stroke();drawn++;
    }
    ctx.restore();return drawn;
  }
  function inside(x,y,points){
    let hit=false;
    for(let i=0,j=points.length-1;i<points.length;j=i++){
      const a=Array.isArray(points[i])?points[i]:[points[i].x,points[i].y],b=Array.isArray(points[j])?points[j]:[points[j].x,points[j].y];
      if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])hit=!hit;
    }return hit;
  }
  function draw(ctx,seconds,camera,M,enabled=true,options={}){
    if(!enabled||options.reducedMotion)return 0;
    const t=phaseTime(seconds),width=M.width||3072,height=M.height||2304;
    const zones=M.sandZones||[
      {x:width*.49,y:height*.38,w:width*.2,h:height*.1},
      {x:width*.66,y:height*.59,w:width*.22,h:height*.11},
      {x:width*.34,y:height*.83,w:width*.25,h:height*.08},
      {x:width*.74,y:height*.14,w:width*.18,h:height*.08},
      {x:width*.14,y:height*.28,w:width*.16,h:height*.07}
    ];
    ctx.save();ctx.lineCap='round';ctx.lineWidth=.75;let count=0;
    for(let z=0;z<zones.length;z++){
      const zone=zones[z];if(!visible(zone.x,zone.y,zone.w,zone.h,camera,20))continue;
      const gust=Math.max(0,wave(t,23,seed('gust-'+z)*TAU));
      for(let i=0;i<9;i++){
        const p=seed('sand-'+z+'-'+i),u=fract(t*(34+i%4)/PERIOD+p),x=zone.x+u*zone.w,y=zone.y+zone.h*(.12+.75*fract(p*8.17));
        if(M.waterAreas?.some(poly=>inside(x,y,poly)))continue;
        const alpha=Math.sin(u*Math.PI)**2*gust*.22,len=7+p*16;
        ctx.strokeStyle=`rgba(255,239,197,${alpha})`;ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+len*.5,y-1.1,x+len,y-1.5);ctx.stroke();count++;
      }
      // One transparent, low sand wisp per zone at a time; it crosses open
      // terrain below characters and never hides silhouettes behind broad fog.
      const u=fract(t*15/PERIOD+seed('wisp-'+z)),fade=Math.sin(u*Math.PI)**3*gust*.045;
      if(fade>.002){
        const x=zone.x+u*zone.w,y=zone.y+zone.h*.6,r=34;
        ctx.save();ctx.translate(x,y);ctx.scale(2.6,.27);
        const g=ctx.createRadialGradient(0,0,1,0,0,r);g.addColorStop(0,`rgba(255,239,199,${fade})`);g.addColorStop(1,'rgba(255,239,199,0)');ctx.fillStyle=g;ctx.fillRect(-r,-r,r*2,r*2);ctx.restore();count++;
      }
    }
    ctx.restore();return count;
  }
  const api={createClock,foliageOffset,clothOffset,drawSprite,water,draw,fire};
  root.AlabastaAmbient=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
