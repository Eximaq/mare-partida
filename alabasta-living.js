/* Alabasta modular presentation shared with prototypes/maps/alabasta.
 * The game keeps its own actors, navigation, encounters and saved state.
 * All public time inputs use seconds, matching world.time. */
'use strict';
((root)=>{
  const scriptBase=typeof document==='undefined'?null:document.currentScript?.src;
  const sheetKeys=['structures','nature','props','materials'];
  const finite=(value,fallback=0)=>Number.isFinite(value)?value:fallback;
  function create(options={}){
    const data=options.data||root.AlabastaMap,ambient=options.ambient||root.AlabastaAmbient;
    const terrainFactory=options.terrainFactory||root.AlabastaTerrain;
    const doc=options.document||root.document,ImageClass=options.Image||root.Image;
    const makeCanvas=options.createCanvas||((w,h)=>{const c=doc.createElement('canvas');c.width=w;c.height=h;return c;});
    const media=(options.matchMedia||root.matchMedia)?.call(root,'(prefers-reduced-motion: reduce)');
    const images={...options.images},crops=new Map(),clock=ambient?.createClock();
    const objects=(data?.objects||[]).filter(p=>[p.x,p.y,p.w,p.h,p.base].every(Number.isFinite)&&p.w>0&&p.h>0)
      .map(p=>({...p,type:'alabasta-living',mapId:'alabasta',tall:p.h>56}))
      .sort((a,b)=>a.base-b.base||a.id.localeCompare(b.id));
    let promise=null,status='loading',floor=null,time=0,camera=null;
    const assetBase=options.baseUrl||scriptBase;
    const url=file=>assetBase?new URL('prototypes/maps/alabasta/'+file,assetBase).href:'prototypes/maps/alabasta/'+file;
    const validImage=image=>image&&image.complete!==false&&finite(image.naturalWidth,image.width)>0&&finite(image.naturalHeight,image.height)>0;
    function load(key){
      return new Promise((resolve,reject)=>{
        const present=images[key];
        if(present){if(validImage(present))resolve(present);else reject(new Error('Arte de Alabasta indisponível: '+key));return;}
        if(typeof ImageClass!=='function'||!data.assets[key]){reject(new Error('Carregamento de Alabasta indisponível: '+key));return;}
        const image=new ImageClass();images[key]=image;
        image.onload=()=>validImage(image)?resolve(image):reject(new Error('Arte de Alabasta inválida: '+key));
        image.onerror=()=>reject(new Error('Não foi possível carregar a arte de Alabasta: '+key));
        image.src=url(data.assets[key]);
      });
    }
    function prepare(){
      if(promise)return promise;
      if(!data||!ambient||!terrainFactory||!clock){status='failed';promise=Promise.reject(new Error('Módulos de Alabasta incompletos'));return promise;}
      promise=Promise.all(sheetKeys.map(load)).then(()=>{
        floor=terrainFactory.build(data,images.materials,makeCanvas);
        if(!floor?.ground)throw new Error('Terreno de Alabasta indisponível');
        status='ready';return api;
      }).catch(error=>{status='failed';throw error;});
      return promise;
    }
    function beginFrame(seconds,nextCamera,paused=false){
      if(nextCamera)camera=nextCamera;
      time=clock?.sample(finite(seconds,time),!!paused||!!doc?.hidden||!!media?.matches)??0;
      return time;
    }
    function visible(p,pad=18){
      if(!camera)return true;
      return p.x+p.w+pad>=camera.x&&p.y+p.h+pad>=camera.y&&p.x-pad<=camera.x+camera.width&&p.y-pad<=camera.y+camera.height;
    }
    function crop(kind){
      if(crops.has(kind))return crops.get(kind);
      const entry=data.atlas[kind];if(!entry)return null;
      const [x,y,w,h]=entry.rect,image=images[entry.sheet];if(!image||!(w>0&&h>0))return null;
      const c=makeCanvas(w,h),ctx=c.getContext('2d');
      ctx.drawImage(image,x,y,w,h,0,0,w,h);crops.set(kind,c);return c;
    }
    function ground(ctx,nextCamera,w,h,seconds,paused=false){
      const view={x:finite(nextCamera?.x),y:finite(nextCamera?.y),width:w,height:h};
      beginFrame(seconds,view,paused);
      if(status!=='ready'||!(w>0&&h>0))return false;
      const x=Math.max(0,Math.floor(view.x)),y=Math.max(0,Math.floor(view.y));
      const cw=Math.min(data.width,Math.ceil(view.x+w))-x,ch=Math.min(data.height,Math.ceil(view.y+h))-y;
      if(!(cw>0&&ch>0))return false;
      ctx.save();ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
      ctx.drawImage(floor.ground,x,y,cw,ch,x,y,cw,ch);
      ambient.water(ctx,floor,time,view,true);
      // Wind-blown grains belong to the ground plane, below characters and objects.
      ambient.draw(ctx,time,view,data,true);
      if(floor.shadows)ctx.drawImage(floor.shadows,x,y,cw,ch,x,y,cw,ch);
      ctx.restore();return true;
    }
    function drawProp(ctx,p){
      if(status!=='ready'||!p||!visible(p,p.animation==='fire'?100:18))return false;
      const sprite=crop(p.kind);if(!sprite)return false;
      ctx.save();ambient.drawSprite(ctx,sprite,p,time,true);ctx.restore();return true;
    }
    function foreground(ctx,nextCamera,w,h,seconds,paused=false){
      beginFrame(seconds,nextCamera?{x:nextCamera.x,y:nextCamera.y,width:w,height:h}:null,paused);
      return status==='ready';
    }
    const api={prepare,state:()=>status,ground,drawProp,foreground,props:()=>objects,
      get time(){return time;},get terrain(){return floor;}};
    return api;
  }
  const api=create();api.create=create;root.MareAlabastaLiving=api;
  if(typeof module!=='undefined')module.exports=api;
})(globalThis);
