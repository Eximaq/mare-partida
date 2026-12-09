/* Shared, map-authored ambient motion. Public time is seconds; no private timers.
 * Source rectangles are [sx, sy, sw, sh]. Destination objects use x/y/w/h.
 * Geometry helpers own no terrain, navigation, persistence or gameplay state. */
'use strict';
((root)=>{
  const TAU=Math.PI*2,HINGE=.85;
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const finite=(n,fallback=0)=>Number.isFinite(n)?n:fallback;
  const fract=n=>n-Math.floor(n);
  function hash(id){let h=2166136261;const s=String(id??'ambient');for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);h=Math.imul(h^(h>>>16),0x85ebca6b);return (h^(h>>>13))>>>0;}
  const seed=id=>hash(id)/4294967296;
  const identity=p=>p.id??p.seed??`${p.x}:${p.y}:${p.w}:${p.h}`;
  // The active world owns this persistent object; previews may keep the legacy
  // independent breeze by leaving it unset. No timers or scenery state live here.
  let sharedWind=null;
  function setWind(conditions){sharedWind=conditions&&typeof conditions==='object'?conditions:null;}
  function windDrive(seconds){
    if(!sharedWind)return null;
    const direction=clamp(finite(sharedWind.windX,1),-1,1),strength=clamp(finite(sharedWind.windStrength,1),0,1.5);
    return direction*strength*(.68+.12*Math.sin(finite(sharedWind.time,seconds)*.52));
  }
  function visible(x,y,w,h,camera,pad=0){
    if(!camera)return true;
    const cw=camera.width??camera.w,ch=camera.height??camera.h;
    if(!(cw>0&&ch>0))return true;
    return x+w+pad>=camera.x&&y+h+pad>=camera.y&&x-pad<=camera.x+cw&&y-pad<=camera.y+ch;
  }
  function createClock(){
    let source=null,value=0,wasPaused=false;
    return {sample(seconds,paused=false){
      if(!Number.isFinite(seconds))return value;
      if(source===null)value=seconds;
      else if(!paused&&!wasPaused)value+=Math.max(0,seconds-source);
      source=seconds;wasPaused=!!paused;return value;
    }};
  }
  function foliageOffset(p,relativeY,seconds,reduced=false){
    if(relativeY>=HINGE)return 0;
    const s=seed(identity(p)),phase=s*TAU,t=reduced?0:finite(seconds);
    let amplitude=4+5*s;
    if(p.vegetation||p.wind){
      amplitude=Math.min(clamp(finite(p.wind?.amplitude,2.2),1.5,3.2),Math.max(0,finite(p.h))*.06);
    }
    const rate=clamp(finite(p.wind?.speed,1),.85,1.2);
    const gust=Math.sin(t*.42-finite(p.x)*.00035-finite(p.base,p.y)*.00015);
    const wave=.78*Math.sin(t*.9*rate*(.95+s*.1)+phase)+.12*Math.sin(t*1.65*rate+phase*.71)+.1*gust;
    const drive=windDrive(t),motion=drive===null?wave:clamp(drive*.82+wave*.18*clamp(finite(sharedWind.windStrength,1),0,1),-1,1);
    return amplitude*motion*(HINGE-clamp(relativeY,0,HINGE))/HINGE;
  }
  function foliage(ctx,image,rect,p,seconds,reduced=false){
    if(!image||!rect||!(p.w>0&&p.h>0))return 0;
    const [sx,sy,sw,sh]=rect;if(!(sw>0&&sh>0))return 0;
    const base=clamp(finite(p.base,p.y+p.h)-p.y,0,p.h),hinge=base*HINGE;
    const shift=foliageOffset(p,0,seconds,reduced),flip=!!p.flip;
    ctx.save();ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    ctx.translate(p.x+(flip?p.w:0),p.y);if(flip)ctx.scale(-1,1);
    if(hinge<1){ctx.drawImage(image,sx,sy,sw,sh,0,0,p.w,p.h);ctx.restore();return 1;}
    // One stationary lower slice and one affine canopy: smooth at low draw cost.
    const bottom=Math.max(0,hinge-.65),sourceBottom=bottom/p.h*sh;
    ctx.drawImage(image,sx,sy+sourceBottom,sw,sh-sourceBottom,0,bottom,p.w,p.h-bottom);
    const localShift=flip?-shift:shift;
    ctx.transform(1,0,-localShift/hinge,1,localShift,0);
    ctx.drawImage(image,sx,sy,sw,hinge/p.h*sh,0,0,p.w,hinge);
    ctx.restore();return 2;
  }
  function clothOffset(u,v,seconds,id,amplitude=3,anchor='left',reduced=false){
    const free=clamp(anchor==='top'?v:u,0,1);
    if(free===0)return {x:0,y:0};
    const t=reduced?0:finite(seconds),phase=seed(id)*TAU,amount=clamp(finite(amplitude,3),0,12);
    const wave=Math.sin(t*1.8-free*3.6+phase)*.8+Math.sin(t*2.65-free*5.1+phase)*.2;
    const drive=windDrive(t),d=amount*free*free*(drive===null?wave:clamp(wave*.55+drive*.45,-1,1));
    return anchor==='top'?{x:d,y:0}:{x:0,y:d};
  }
  function cloth(ctx,image,rect,destination,seconds,options={}){
    if(!image||!rect||!(destination.w>0&&destination.h>0))return 0;
    const [sx,sy,sw,sh]=rect;if(!(sw>0&&sh>0))return 0;
    const {x,y,w,h}=destination,anchor=options.anchor==='top'?'top':'left';
    const strips=Math.max(2,Math.min(12,Math.ceil((anchor==='top'?h:w)/8)));
    ctx.save();ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    for(let i=0;i<strips;i++){
      const a=i/strips,b=(i+1)/strips;
      const off=clothOffset(a,a,seconds,options.id??destination.id,options.amplitude,anchor,options.reduced);
      if(anchor==='left')ctx.drawImage(image,sx+sw*a,sy,sw*(b-a),sh,x+w*a,y+off.y,w*(b-a)+.35,h);
      else ctx.drawImage(image,sx,sy+sh*a,sw,sh*(b-a),x+off.x,y+h*a,w,h*(b-a)+.35);
    }
    ctx.restore();return strips;
  }
  function shipPose(seconds,id,reduced=false){
    const t=reduced?0:finite(seconds),p=seed(id)*TAU;
    return {x:.42*Math.sin(t*.43+p),y:1.4*Math.sin(t*.65+p),rotation:.0045*Math.sin(t*.48+p*.7)};
  }
  function flame(ctx,x,y,w,h,t,p,color){
    const a=Math.sin(t*3.7+p),b=Math.sin(t*5.1+p*.7);
    ctx.beginPath();ctx.moveTo(x-w*.48,y);
    ctx.bezierCurveTo(x-w*.53,y-h*.3,x-w*.27,y-h*.32,x-w*.3+a*w*.08,y-h*(.67+.05*b));
    ctx.quadraticCurveTo(x-w*.22,y-h*.49,x-w*.08,y-h*.42);
    ctx.bezierCurveTo(x+w*.01,y-h*.62,x-w*.08+a*w*.12,y-h*.76,x+a*w*.12,y-h*.96);
    ctx.bezierCurveTo(x+w*.28,y-h*.7,x+w*.06,y-h*.52,x+w*.23,y-h*.35);
    ctx.quadraticCurveTo(x+w*.25+b*w*.04,y-h*.58,x+w*.34,y-h*.67);
    ctx.bezierCurveTo(x+w*.34,y-h*.32,x+w*.54,y-h*.22,x+w*.48,y);
    ctx.closePath();ctx.fillStyle=color;ctx.fill();
  }
  function fire(ctx,emitter,seconds,reduced=false){
    const {x,y,w,h}=emitter;if(!(w>0&&h>0))return 0;
    const t=reduced?0:finite(seconds),p=seed(identity(emitter))*TAU;
    ctx.save();
    if(emitter.glow!==false){
      // Warm spill reaches nearby floor and masonry without washing out a room.
      const radius=clamp(Math.max(w*2.8,h*1.45),28,144);
      const strength=.18+.012*Math.sin(t*2+p)+.006*Math.sin(t*3.1+p*.7);
      const glow=ctx.createRadialGradient(x,y-h*.3,0,x,y-h*.3,radius);
      glow.addColorStop(0,`rgba(255,175,70,${strength})`);
      glow.addColorStop(.4,`rgba(255,153,44,${strength*.46})`);
      glow.addColorStop(1,'rgba(255,140,32,0)');
      ctx.fillStyle=glow;ctx.fillRect(x-radius,y-h*.3-radius,radius*2,radius*2);
      // Three deterministic embers belong to this flame, never a screen-wide pool.
      // Furnaces with their own lighting keep glow:false and the original clip.
      if(!reduced)for(let i=0;i<3;i++){
        const u=fract(t*.3+p/TAU+i/3),alpha=Math.sin(Math.PI*u)**2*.64;
        const xx=x+Math.sin(t*1.2+p+i)*w*.1*(.4+u),yy=y-h*(.78+u*.65);
        ctx.fillStyle=`rgba(255,196,86,${alpha})`;ctx.beginPath();
        ctx.arc(xx,yy,.7+.35*(1-u),0,TAU);ctx.fill();
      }
    }
    ctx.beginPath();ctx.rect(x-w*.5,y-h,w,h+.5);ctx.clip();
    flame(ctx,x,y,w,h,t,p,'#e85c29');
    flame(ctx,x+w*.018,y,w*.73,h*.82,t*1.08,p+.8,'#ffb33d');
    flame(ctx,x-w*.025,y,w*.4,h*.52,t*.9,p+1.4,'#ffe698');
    ctx.restore();
    if(emitter.smoke&&!reduced)smoke(ctx,typeof emitter.smoke==='object'?emitter.smoke:{x,y:y-h,w:w*.7,h:h*1.6,seed:identity(emitter)},t,false);
    return 3;
  }
  function smoke(ctx,emitter,seconds,reduced=false){
    if(reduced||!(emitter.w>0&&emitter.h>0))return 0;
    const {x,y,w,h}=emitter,t=finite(seconds),p=seed(identity(emitter));
    ctx.save();
    for(let i=0;i<6;i++){
      const u=fract(t*.115+p+i/6),fade=Math.sin(Math.PI*u),radius=w*(.1+u*.28);
      const drift=sharedWind?clamp(finite(sharedWind.windX),-1,1)*(.15+.35*clamp(finite(sharedWind.windStrength),0,1.5)):.35;
      const xx=x+Math.sin(t*.4+i*.7)*w*u*.2+u*w*drift,yy=y-u*h;
      const g=ctx.createRadialGradient(xx,yy,0,xx,yy,radius);
      g.addColorStop(0,`rgba(88,94,91,${.14*fade})`);g.addColorStop(1,'rgba(88,94,91,0)');
      ctx.fillStyle=g;ctx.fillRect(xx-radius,yy-radius,radius*2,radius*2);
    }
    ctx.restore();return 6;
  }
  function sandParticles(zone,seconds,reduced=false){
    if(reduced||!(zone.w>0&&zone.h>0))return [];
    const particles=[],count=clamp(Math.floor(finite(zone.count,5)),0,16),t=finite(seconds);
    const phase=seed(identity(zone)),gust=Math.pow(Math.max(0,Math.sin(t*.33+phase*TAU)),2);
    if(gust<.025)return particles;
    for(let i=0;i<count;i++){
      const p=seed(`${identity(zone)}:${i}`),u=fract(t*(.09+p*.025)+p);
      const length=Math.min(zone.w*.18,7+11*p),alpha=Math.sin(u*Math.PI)**2*.14*gust;
      const travel=sharedWind&&finite(sharedWind.windX)<0?1-u:u;
      particles.push({x:zone.x+travel*Math.max(0,zone.w-length),y:zone.y+zone.h*(.12+.76*fract(p*7.31)),length,alpha});
    }
    return particles;
  }
  function sand(ctx,zones,seconds,camera,reduced=false){
    if(reduced)return 0;let drawn=0;
    ctx.save();ctx.lineWidth=.8;ctx.lineCap='round';
    for(const zone of zones||[]){
      if(drawn>=80)break;if(!visible(zone.x,zone.y,zone.w,zone.h,camera))continue;
      for(const p of sandParticles(zone,seconds)){
        if(drawn>=80)break;
        ctx.strokeStyle=`rgba(238,218,156,${p.alpha})`;ctx.beginPath();ctx.moveTo(p.x,p.y);
        ctx.quadraticCurveTo(p.x+p.length*.5,Math.max(zone.y,p.y-1.2),p.x+p.length,Math.max(zone.y,p.y-1.6));ctx.stroke();drawn++;
      }
    }
    ctx.restore();return drawn;
  }
  function sea(ctx,shore,seconds,camera,reduced=false){
    if(reduced)return 0;
    const t=finite(seconds),strength=clamp(finite(shore?.strength,1),0,1);let drawn=0;
    ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
    for(const segment of shore?.segments||[]){
      const {ax,ay,bx,by}=segment,n=Math.hypot(segment.nx,segment.ny);
      if(!(n>0)||![ax,ay,bx,by].every(Number.isFinite))continue;
      if(!visible(Math.min(ax,bx),Math.min(ay,by),Math.abs(bx-ax),Math.abs(by-ay),camera,70))continue;
      const nx=segment.nx/n,ny=segment.ny/n;
      const local=(ax+bx)*.00016+(ay+by)*.00011;
      for(let k=0;k<3;k++){
        const u=fract(t/6+k/3+local),distance=5+(1-u)*43,alpha=Math.sin(u*Math.PI)**1.4*.29*strength;
        ctx.strokeStyle=`rgba(224,250,233,${alpha})`;ctx.lineWidth=1.2+u*1.5;
        ctx.beginPath();ctx.moveTo(ax+nx*distance,ay+ny*distance);ctx.lineTo(bx+nx*distance,by+ny*distance);ctx.stroke();drawn++;
      }
    }
    ctx.restore();return drawn;
  }
  const api={setWind,createClock,foliageOffset,foliage,clothOffset,cloth,shipPose,fire,smoke,sandParticles,sand,sea};
  root.MareAmbientMotion=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
