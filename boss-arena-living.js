/* Render-only layers for the original boss arena. Time is supplied in seconds by
 * the game loop; navigation, combat, reward state and physical props are untouched. */
'use strict';
((root)=>{
  const D=root.MareBossArenaLivingData,A=root.MareAmbientMotion,T=root.MareBossArenaLivingTerrain;
  const scriptURL=root.document?.currentScript?.src||root.location?.href||'';
  const TAU=Math.PI*2,finite=(n,f=0)=>Number.isFinite(n)?n:f;
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),fract=n=>n-Math.floor(n);
  const clock=A?.createClock();
  let status='loading',failure=null,pending=null,cache=null,frameTime=0,framePaused=false;
  let viewport=null,effectCanvas=null,effectContext=null,cacheBuilds=0,drawnProps=0;
  const sprites=new Map(),frontRims=new Map();

  function hash(value){let h=2166136261;for(const c of String(value))h=Math.imul(h^c.charCodeAt(0),16777619);return(h>>>0)/4294967296;}
  function makeCanvas(width,height){
    if(!root.document?.createElement)throw new Error('Canvas indisponível para preparar a arena.');
    const c=root.document.createElement('canvas');c.width=Math.max(1,Math.ceil(width));c.height=Math.max(1,Math.ceil(height));return c;
  }
  function imageSource(key,path){
    const source=root.BOSS_ARENA_EMBEDDED_ASSETS?.[key]||path;
    if(typeof source!=='string'||!source)throw new Error(`Arte da arena ausente: ${key}.`);
    if(!scriptURL||/^(?:data:|blob:|https?:|file:)/.test(source))return source;
    return new URL(source,scriptURL).href;
  }
  function loadImage(source,label){
    return new Promise((resolve,reject)=>{
      if(typeof root.Image!=='function'){reject(new Error('Decodificador de imagem indisponível.'));return;}
      const image=new root.Image();
      image.onload=()=>resolve(image);
      image.onerror=()=>reject(new Error(`Falha ao carregar arte da arena: ${label}.`));
      image.src=source;
    });
  }
  // Immutable decoded images avoid copying a world-sized mutable Canvas per draw
  // in software Canvas renderers; browser rendering uses the same prepared layers.
  const freezeCanvas=(canvas,label)=>loadImage(canvas.toDataURL('image/png'),label);
  function validRect(rect,image){
    return Array.isArray(rect)&&rect.length===4&&rect.every(Number.isFinite)&&rect[0]>=0&&rect[1]>=0&&rect[2]>0&&rect[3]>0&&rect[0]+rect[2]<=image.width&&rect[1]+rect[3]<=image.height;
  }
  function shadowLayer(){
    const c=makeCanvas(D.width,D.height),ctx=c.getContext('2d');
    for(const p of D.objects){
      const f=p.ground||p.visualFoot;if(!f||!(f.w>0&&f.h>0))continue;
      const x=f.x+f.w*.5,y=f.y+f.h*.62,rx=Math.max(5,f.w*.53),ry=Math.max(3,f.h*.56);
      ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);
      const g=ctx.createRadialGradient(0,0,.08,0,0,1);g.addColorStop(0,'rgba(12,19,22,.26)');g.addColorStop(.58,'rgba(12,19,22,.13)');g.addColorStop(1,'rgba(12,19,22,0)');
      ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
    }
    return c;
  }
  async function prepareSprites(images){
    const jobs=[];
    for(const [kind,entry] of Object.entries(D.atlas)){
      const image=images[entry.sheet],r=entry.rect;
      if(!image||!validRect(r,image))throw new Error(`Recorte inválido da arena: ${kind}.`);
      const c=makeCanvas(r[2],r[3]),ctx=c.getContext('2d');ctx.drawImage(image,...r,0,0,c.width,c.height);
      jobs.push(freezeCanvas(c,kind).then(image=>sprites.set(kind,image)));
      if(kind==='brazier'){
        const lip=makeCanvas(c.width,c.height),l=lip.getContext('2d');
        // The frontal elliptical edge is restored from the original bronze art.
        // Fire and its halo remain behind the lip; neither bowl nor base moves.
        l.beginPath();l.moveTo(0,c.height*.15);l.bezierCurveTo(c.width*.2,c.height*.29,c.width*.8,c.height*.29,c.width,c.height*.15);
        l.lineTo(c.width,c.height);l.lineTo(0,c.height);l.closePath();l.clip();l.drawImage(c,0,0);
        jobs.push(freezeCanvas(lip,kind+'-front').then(image=>frontRims.set(kind,image)));
      }
    }
    await Promise.all(jobs);
  }
  function prepare(){
    if(pending)return pending;
    pending=Promise.resolve().then(async()=>{
      if(!D||!A||!T||typeof T.build!=='function'||!clock)throw new Error('Dependências da arena viva indisponíveis.');
      if(!(D.width>0&&D.height>0)||!Array.isArray(D.objects))throw new Error('Dados da arena viva inválidos.');
      const images=Object.fromEntries(await Promise.all(Object.entries(D.assets).map(async([key,path])=>[key,await loadImage(imageSource(key,path),key)])));
      await prepareSprites(images);
      const layers=T.build(D,images,makeCanvas);cacheBuilds++;
      if(!layers?.ground||!layers.water||!layers.waterMask)throw new Error('Camadas de solo e água da arena incompletas.');
      const [ground,water,waterMask,shadows]=await Promise.all([
        freezeCanvas(layers.ground,'piso'),freezeCanvas(layers.water,'mar'),freezeCanvas(layers.waterMask,'máscara do mar'),freezeCanvas(shadowLayer(),'sombras')
      ]);
      cache={ground,water,waterMask,shadows,shore:layers.shore||{segments:[]}};
      status='ready';return api;
    }).catch(error=>{failure=error;status='failed';cache=null;sprites.clear();frontRims.clear();throw error;});
    return pending;
  }
  function sample(seconds,paused){
    framePaused=!!paused||!!root.document?.hidden;frameTime=clock.sample(seconds,framePaused);return frameTime;
  }
  function view(camera,w,h){
    const x=finite(camera?.x),y=finite(camera?.y),width=finite(camera?.width,finite(camera?.w,w)),height=finite(camera?.height,finite(camera?.h,h));
    return {x,y,width:Math.max(0,width),height:Math.max(0,height)};
  }
  function windowOf(v){
    const x=Math.max(0,Math.floor(v.x)),y=Math.max(0,Math.floor(v.y));
    return{x,y,w:Math.max(0,Math.min(D.width,Math.ceil(v.x+v.width))-x),h:Math.max(0,Math.min(D.height,Math.ceil(v.y+v.height))-y)};
  }
  function visible(p,pad=0){
    return !viewport||p.x+p.w+pad>=viewport.x&&p.y+p.h+pad>=viewport.y&&p.x-pad<=viewport.x+viewport.width&&p.y-pad<=viewport.y+viewport.height;
  }
  function crop(ctx,image,r){if(r.w>0&&r.h>0)ctx.drawImage(image,r.x,r.y,r.w,r.h,r.x,r.y,r.w,r.h);}
  function surface(r){
    if(!effectCanvas){effectCanvas=makeCanvas(r.w,r.h);effectContext=effectCanvas.getContext('2d');}
    if(effectCanvas.width!==r.w||effectCanvas.height!==r.h){effectCanvas.width=r.w;effectCanvas.height=r.h;}
    effectContext.setTransform(1,0,0,1,0,0);effectContext.globalAlpha=1;effectContext.globalCompositeOperation='source-over';effectContext.clearRect(0,0,r.w,r.h);
    effectContext.save();effectContext.translate(-r.x,-r.y);return effectContext;
  }
  function compositeWater(ctx,e,r){
    e.restore();e.save();e.globalCompositeOperation='destination-in';e.drawImage(cache.waterMask,r.x,r.y,r.w,r.h,0,0,r.w,r.h);e.restore();
    ctx.drawImage(effectCanvas,r.x,r.y);
  }
  function sea(ctx,r,t){
    if(!(r.w>0&&r.h>0))return;
    const e=surface(r),dx=Math.sin(t*.29)*1.7,dy=Math.sin(t*.23+.5)*1.1;
    e.globalAlpha=.76;e.drawImage(cache.water,dx,dy);e.globalAlpha=1;
    e.lineCap='round';e.lineWidth=.8;
    // Widely spaced highlights move within the sea mask, never on stone paving.
    const step=150;
    for(let gy=Math.floor(r.y/step);gy<=Math.floor((r.y+r.h)/step);gy++)for(let gx=Math.floor(r.x/step);gx<=Math.floor((r.x+r.w)/step);gx++){
      const s=hash(gx+':'+gy),phase=t*.42+s*TAU,x=gx*step+25+90*s+Math.sin(phase)*2,y=gy*step+step*fract(s*7.13);
      e.strokeStyle=`rgba(199,239,231,${.025+.045*(.5+.5*Math.sin(phase))})`;e.beginPath();e.moveTo(x,y);e.quadraticCurveTo(x+10,y+1.4*Math.sin(phase),x+20+13*s,y-.4);e.stroke();
    }
    A.sea(e,cache.shore,t,viewport,false);compositeWater(ctx,e,r);
  }
  function ground(ctx,camera,w,h,seconds=0,paused=false){
    if(status!=='ready')return false;
    const t=sample(seconds,paused);viewport=view(camera,w,h);drawnProps=0;
    const r=windowOf(viewport);crop(ctx,cache.ground,r);sea(ctx,r,t);crop(ctx,cache.shadows,r);return true;
  }
  function clothRects(p,image){
    return(p.clothRegions||[]).filter(r=>r.w>0&&r.h>0).map(r=>({
      source:[r.x*image.width,r.y*image.height,r.w*image.width,r.h*image.height],
      dest:{x:r.x*p.w,y:r.y*p.h,w:r.w*p.w,h:r.h*p.h},options:r
    }));
  }
  function drawSprite(ctx,image,p,t){
    const cloth=clothRects(p,image);ctx.save();ctx.translate(p.x+(p.flip?p.w:0),p.y);if(p.flip)ctx.scale(-1,1);
    if(!cloth.length)ctx.drawImage(image,0,0,p.w,p.h);
    else{
      // Remove only the authored cloth from the stationary sprite, then redraw
      // its strips. Poles, hardware and feet remain at their authored positions.
      ctx.save();ctx.beginPath();ctx.rect(0,0,p.w,p.h);for(const r of cloth)ctx.rect(r.dest.x,r.dest.y,r.dest.w,r.dest.h);ctx.clip('evenodd');ctx.drawImage(image,0,0,p.w,p.h);ctx.restore();
      for(let i=0;i<cloth.length;i++){const r=cloth[i];A.cloth(ctx,image,r.source,r.dest,t,{id:p.id+':'+i,anchor:r.options.anchor,amplitude:r.options.amplitude,reduced:false});}
    }
    ctx.restore();
  }
  function fire(ctx,p,t){
    const f=p.fire;if(!f)return;
    const e={x:p.x+p.w*finite(f.x,.5),y:p.y+p.h*finite(f.y,.205),w:finite(f.w,p.w*.64),h:finite(f.h,p.w*.85),seed:p.id,glow:true};
    const seed=hash(p.id),phase=seed*TAU;
    // Coal bed first, bounded by the bowl interior and independent of collision.
    ctx.save();ctx.fillStyle=`rgba(237,106,33,${.25+.035*Math.sin(t*2.2+phase)})`;ctx.beginPath();ctx.ellipse(e.x,e.y+1,e.w*.44,Math.max(1,p.h*.027),0,0,TAU);ctx.fill();ctx.restore();
    A.fire(ctx,e,t,false);
    A.smoke(ctx,{x:e.x,y:e.y-e.h*.82,w:e.w*.55,h:e.h*1.25,seed:p.id},t,false);
    ctx.save();
    for(let i=0;i<3;i++){
      const u=fract(t*(.12+.015*i)+seed+i/3),alpha=Math.sin(u*Math.PI)*.54,x=e.x+Math.sin(phase+i*2+t*.7)*e.w*.22*u,y=e.y-e.h*(.42+u*1.22);
      ctx.fillStyle=`rgba(255,179,76,${alpha})`;ctx.beginPath();ctx.arc(x,y,.65+.28*(1-u),0,TAU);ctx.fill();
    }
    ctx.restore();
    const rim=f.rim===false?null:frontRims.get(p.kind);
    if(rim){ctx.save();ctx.translate(p.x+(p.flip?p.w:0),p.y);if(p.flip)ctx.scale(-1,1);ctx.drawImage(rim,0,0,p.w,p.h);ctx.restore();}
  }
  function prop(ctx,object,seconds=0,paused=false){
    if(status!=='ready'||!object)return false;
    const p=D.byId?.[object.id]||object,image=sprites.get(p.kind);if(!image)return false;
    const pad=p.fire?Math.max(finite(p.fire.h,p.w*.85)*2.1,20):8;
    if(!visible(p,pad))return false;
    const t=sample(seconds,paused);drawSprite(ctx,image,p,t);fire(ctx,p,t);drawnProps++;return true;
  }
  function clipFloor(ctx){
    ctx.beginPath();for(const polygon of D.walkableAreas||[]){if(!polygon.length)continue;ctx.moveTo(polygon[0].x,polygon[0].y);for(let i=1;i<polygon.length;i++)ctx.lineTo(polygon[i].x,polygon[i].y);ctx.closePath();}ctx.clip();
  }
  function mist(ctx,r,t){
    const zones=(D.mistZones||[]).filter(z=>visible(z,12));if(!zones.length||!(r.w>0&&r.h>0))return;
    const e=surface(r);
    for(const z of zones){
      const count=clamp(Math.floor(finite(z.count,5)),0,8),s=hash(z.id||z.x+':'+z.y);
      e.save();e.beginPath();e.rect(z.x,z.y,z.w,z.h);e.clip();
      for(let i=0;i<count;i++){
        const u=fract(t*.025+s+i/count),x=z.x+z.w*u,y=z.y+z.h*(.12+.76*fract(s*3.7+i*.618)),rx=Math.min(65,z.w*.29),ry=Math.min(24,z.h*.12),alpha=Math.sin(u*Math.PI)*.065;
        e.save();e.translate(x,y+Math.sin(t*.18+i)*3);e.scale(rx,ry);const g=e.createRadialGradient(0,0,.05,0,0,1);g.addColorStop(0,`rgba(190,217,219,${alpha})`);g.addColorStop(1,'rgba(190,217,219,0)');e.fillStyle=g;e.fillRect(-1,-1,2,2);e.restore();
      }
      e.restore();
    }
    compositeWater(ctx,e,r);
  }
  function foreground(ctx,camera,w,h,seconds=0,paused=false){
    if(status!=='ready')return false;
    const t=sample(seconds,paused);viewport=view(camera,w,h);
    ctx.save();clipFloor(ctx);A.sand(ctx,D.dustZones||[],t,viewport,false);ctx.restore();mist(ctx,windowOf(viewport),t);return true;
  }
  function snapshot(){return{state:status,error:failure?.message||null,objects:D?.objects?.length||0,preparedSprites:sprites.size,cacheBuilds,ambientTime:frameTime,paused:framePaused,drawnProps};}
  const api={prepare,state:()=>status,props:()=>D?.objects||[],ground,prop,foreground,snapshot};
  root.MareBossArenaLiving=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
