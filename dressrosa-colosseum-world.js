'use strict';
// Independent, opt-in renderer for the future Coliseu mode. It owns no game
// loop, world registration, player state, rewards, audio or persisted data.
(function expose(root,factory){
  const common=typeof module==='object'&&module.exports;
  const api=factory(root,
    common?require('./dressrosa-colosseum-data.js'):root.MareDressrosaColosseumData,
    common?require('./dressrosa-colosseum-terrain.js'):root.MareDressrosaColosseumTerrain,
    common?require('./world-ambient-motion.js'):root.MareAmbientMotion);
  if(common)module.exports=api;else root.MareDressrosaColosseumWorld=api;
})(globalThis,function(root,D,T,A){
  const TAU=Math.PI*2;
  const finite=(v,f=0)=>Number.isFinite(v)?v:f;
  const sourceScript=root.document?.currentScript?.src;
  function createRenderer(options={}){
    const document=options.document||root.document;
    const matchMedia=options.matchMedia||(root.matchMedia?root.matchMedia.bind(root):null);
    const reducedMotion=matchMedia?.('(prefers-reduced-motion: reduce)');
    const baseUrl=options.baseUrl||(sourceScript?new URL('.',sourceScript).href:root.location?.href);
    const make=options.createCanvas||((w,h)=>{
      const canvas=document?.createElement?.('canvas');
      if(!canvas)throw new Error('Canvas indisponível para o Coliseu.');
      canvas.width=Math.ceil(w);canvas.height=Math.ceil(h);return canvas;
    });
    const load=options.loadImage||(source=>new Promise((resolve,reject)=>{
      if(typeof root.Image!=='function'){reject(new Error('Decodificador de imagens indisponível.'));return;}
      const image=new root.Image();image.onload=()=>resolve(image);
      image.onerror=()=>reject(new Error('Falha ao carregar imagem do Coliseu: '+source));image.src=source;
    }));
    let status='idle',pending=null,images=null,cache=null,failure=null;
    let effect=null,effectContext=null,waterPattern=null,viewport=null;
    let time=0,paused=false,drawnProps=0,cacheBuilds=0,cacheBytes=0;
    const clock=A?.createClock();
    function assetUrl(path){
      const url=baseUrl?new URL(path,baseUrl):null;
      if(url&&options.assetVersion)url.searchParams.set('v',options.assetVersion);
      return url?url.href:path;
    }
    function live(){if(status==='disposed')throw new Error('Renderer do Coliseu descartado (disposed).');}
    function validate(decoded){
      for(const [kind,entry]of Object.entries(D.atlas)){
        const image=decoded[entry.sheet],r=entry.rect;
        if(!image||!Array.isArray(r)||r.length!==4||!r.every(Number.isFinite)||r[0]<0||r[1]<0||r[2]<=0||r[3]<=0||r[0]+r[2]>image.width||r[1]+r[3]>image.height)
          throw new Error('Recorte inválido do Coliseu: '+kind);
      }
      for(const [kind,r]of Object.entries(D.materialRects)){
        if(r[0]<0||r[1]<0||r[0]+r[2]>decoded.materials.width||r[1]+r[3]>decoded.materials.height)
          throw new Error('Material inválido do Coliseu: '+kind);
      }
    }
    function prepare(){
      if(status==='disposed')return Promise.reject(new Error('Renderer do Coliseu descartado (disposed).'));
      if(pending)return pending;
      status='loading';failure=null;
      pending=Promise.resolve().then(async()=>{
        if(!D||!T||!A||!clock)throw new Error('Dependências do Coliseu indisponíveis.');
        const decoded=Object.fromEntries(await Promise.all(Object.entries(D.assets).map(async([key,path])=>[key,await load(assetUrl(path))])));
        live();validate(decoded);
        const layers=T.build(D,decoded,make),prepared={};
        try{
          // Immutable decoded cache images avoid repeated software Canvas copies.
          for(const name of ['ground','waterMask','waterTile']){
            live();prepared[name]=await load(layers[name].toDataURL('image/png'));
          }
        }finally{for(const layer of Object.values(layers)){layer.width=1;layer.height=1;}}
        live();images=decoded;cache=prepared;cacheBuilds++;
        cacheBytes=[...Object.values(decoded),...Object.values(prepared)].reduce((n,image)=>n+image.width*image.height*4,0);
        status='ready';return api;
      }).catch(error=>{
        failure=error;images=null;cache=null;cacheBytes=0;
        if(status!=='disposed')status='failed';pending=null;throw error;
      });
      return pending;
    }
    function sample(seconds,requestedPause){
      paused=!!requestedPause||!!document?.hidden||!!reducedMotion?.matches;
      time=clock.sample(finite(seconds),paused);return time;
    }
    function cameraView(camera,w,h){
      return{x:finite(camera?.x),y:finite(camera?.y),width:Math.max(0,finite(camera?.width,finite(camera?.w,w))),height:Math.max(0,finite(camera?.height,finite(camera?.h,h)))};
    }
    function windowOf(v){
      const x=Math.max(0,Math.floor(v.x)),y=Math.max(0,Math.floor(v.y));
      return{x,y,w:Math.max(0,Math.min(D.width,Math.ceil(v.x+v.width))-x),h:Math.max(0,Math.min(D.height,Math.ceil(v.y+v.height))-y)};
    }
    function visible(p,pad=0){
      return !viewport||p.x+p.w+pad>viewport.x&&p.y+p.h+pad>viewport.y&&p.x-pad<viewport.x+viewport.width&&p.y-pad<viewport.y+viewport.height;
    }
    function sprite(ctx,kind,x,y,w,h){
      const entry=D.atlas[kind];ctx.drawImage(images[entry.sheet],...entry.rect,x,y,w,h);
    }
    function water(ctx,r,t){
      if(!r.w||!r.h)return;
      // Reserve the fractional-camera rounding pixel for the whole viewport.
      // Integer/half-integer travel must not resize and clear a Canvas each frame.
      const bufferWidth=Math.min(D.width,Math.ceil(viewport.width)+1);
      const bufferHeight=Math.min(D.height,Math.ceil(viewport.height)+1);
      if(!effect){effect=make(bufferWidth,bufferHeight);effectContext=effect.getContext('2d');}
      if(effect.width!==bufferWidth||effect.height!==bufferHeight){effect.width=bufferWidth;effect.height=bufferHeight;waterPattern=null;}
      const e=effectContext;
      e.setTransform(1,0,0,1,0,0);e.globalAlpha=1;e.globalCompositeOperation='source-over';e.clearRect(0,0,effect.width,effect.height);
      e.save();e.translate(-r.x,-r.y);
      if(!waterPattern)waterPattern=e.createPattern(cache.waterTile,'repeat');
      e.save();const dx=Math.sin(t*.34)*3,dy=Math.sin(t*.27+.6)*2;
      e.translate(dx,dy);e.fillStyle=waterPattern;e.fillRect(r.x-dx,r.y-dy,r.w,r.h);e.restore();
      const shimmer=.025+.015*Math.sin(t*.8);
      e.fillStyle='rgba(78,210,218,'+shimmer+')';e.fillRect(r.x,r.y,r.w,r.h);
      const a=D.arena;
      e.beginPath();e.ellipse(a.cx,a.cy+a.rimDepth+9,a.rx+14,a.ry+10,0,0,TAU);
      e.fillStyle='rgba(13,58,60,.30)';e.fill();
      for(const fish of D.fish||[]){
        const phase=t*fish.speed+fish.phase;
        const x=fish.x+Math.sin(phase)*fish.driftX,y=fish.y+Math.cos(phase*.83)*fish.driftY;
        if(!visible({...fish,x,y},40))continue;
        e.save();e.translate(x+fish.w/2,y+fish.h/2);e.rotate(fish.angle+Math.sin(phase*.7)*.05);
        e.globalAlpha=fish.alpha;sprite(e,fish.kind,-fish.w/2,-fish.h/2,fish.w,fish.h);e.restore();
      }
      // Restrained wavelets and rim foam; the mask is applied after every effect.
      e.lineWidth=1.1;e.lineCap='round';
      for(let y=Math.floor(r.y/145)*145;y<r.y+r.h;y+=145){
        for(let x=Math.floor(r.x/165)*165;x<r.x+r.w;x+=165){
          const phase=t*.72+x*.019+y*.013;
          e.strokeStyle='rgba(202,250,247,'+(.04+.035*(.5+.5*Math.sin(phase)))+')';
          e.beginPath();e.moveTo(x+24,y+38);e.quadraticCurveTo(x+39,y+35+Math.sin(phase)*2,x+58,y+38);e.stroke();
        }
      }
      e.strokeStyle='rgba(213,250,232,'+(.19+.04*Math.sin(t*.65))+')';e.lineWidth=3;
      e.beginPath();e.ellipse(a.cx,a.cy+a.rimDepth+3,a.rx+3,a.ry+2,0,0,Math.PI);e.stroke();
      e.restore();e.save();e.globalCompositeOperation='destination-in';
      e.drawImage(cache.waterMask,r.x,r.y,r.w,r.h,0,0,r.w,r.h);e.restore();ctx.drawImage(effect,0,0,r.w,r.h,r.x,r.y,r.w,r.h);
    }
    function ground(ctx,camera,w,h,seconds=0,requestedPause=false){
      if(status!=='ready')return false;
      const t=sample(seconds,requestedPause);viewport=cameraView(camera,w,h);drawnProps=0;
      const r=windowOf(viewport);if(!r.w||!r.h)return true;
      ctx.drawImage(cache.ground,r.x,r.y,r.w,r.h,r.x,r.y,r.w,r.h);water(ctx,r,t);return true;
    }
    function prop(ctx,object,seconds=0,requestedPause=false){
      if(status!=='ready'||!object||!visible(object,3))return false;
      const entry=D.atlas[object.kind];if(!entry)return false;
      const t=sample(seconds,requestedPause);
      ctx.save();
      if(object.motion==='crowd'){
        // Only people move. Seats, stone, gates and bridge floors remain fixed.
        const seed=(object.seed||0)%1;
        const phase=t*(1.1+seed*.4)+(object.phase||seed*TAU);
        const sway=Math.sin(phase)*.7,bob=Math.sin(phase*.75)*1.2;
        sprite(ctx,object.kind,object.x+sway,object.y+bob,object.w,object.h);
      }else sprite(ctx,object.kind,object.x,object.y,object.w,object.h);
      ctx.restore();drawnProps++;return true;
    }
    function foreground(ctx,camera,w,h,seconds=0,requestedPause=false){
      if(status!=='ready')return false;
      sample(seconds,requestedPause);return true;
    }
    function dispose(){
      status='disposed';images=null;cache=null;cacheBytes=0;waterPattern=null;
      if(effect){effect.width=1;effect.height=1;}effect=null;effectContext=null;viewport=null;
    }
    function snapshot(){return{
      state:status,error:failure?.message||null,objects:D?.objects?.length||0,
      ambientTime:time,paused,drawnProps,cacheBuilds,cacheBytes,
      effectWidth:effect?.width||0,effectHeight:effect?.height||0
    };}
    const api={prepare,state:()=>status,props:()=>D.objects,ground,prop,foreground,snapshot,dispose};
    return api;
  }
  return {createRenderer};
});
