/* Alubarna living presentation. Time is in seconds; no gameplay state is owned here.
 * Every prepared Canvas is frozen into an Image before it enters the frame loop. */
'use strict';
((root)=>{
  const scriptBase=typeof document==='undefined'?null:document.currentScript?.src;
  const defaults={data:root.MareAlubarnaLivingData||(typeof require==='function'?require('./alubarna-living-data.js'):null),terrain:root.MareAlubarnaLivingTerrain||(typeof require==='function'?require('./alubarna-living-terrain.js'):null),ambient:root.MareAmbientMotion||(typeof require==='function'?require('./world-ambient-motion.js'):null),layout:root.MareAlubarnaCityLayout||(typeof require==='function'?require('./alubarna-city-map-data.js'):null)};
  const TAU=Math.PI*2,materials=new Set(['sandstonePaving','sand','royalMosaic','terraceStone','gardenSoil','water']);
  const localRect=image=>[0,0,image.width,image.height];
  function create(options={}){
    const D=options.data||defaults.data,T=options.terrain||defaults.terrain,A=options.ambient||defaults.ambient,source=options.source||defaults.layout?.source;
    const doc=options.document||root.document,ImageClass=options.Image||root.Image,media=(options.matchMedia||root.matchMedia)?.call(root,'(prefers-reduced-motion: reduce)');
    const makeCanvas=options.createCanvas||((w,h)=>{const c=doc.createElement('canvas');c.width=Math.ceil(w);c.height=Math.ceil(h);return c;});
    const clock=A?.createClock(),sheets={...options.images},sprites={},movingParts={};
    let status='loading',pending=null,error=null,objects=[],frames={},terrain=null,viewport=null,drawn=0,ambientTime=0,paused=false,manualPause=false;
    const url=file=>scriptBase?new URL(D.assetPath+file,scriptBase).href:D.assetPath+file;
    function loadImage(file){return new Promise((resolve,reject)=>{const image=new ImageClass();image.onload=()=>resolve(image);image.onerror=()=>reject(new Error('Arte de Alubarna indisponível: '+file));image.src=root.ALUBARNA_EMBEDDED?.images?.[file]||url(file);});}
    function freezeSurface(surface){
      if(root.MareWorldSurfaceCache?.freeze)return root.MareWorldSurfaceCache.freeze(surface,{releaseSource:true});
      return new Promise((resolve,reject)=>{const image=new ImageClass();image.onload=()=>{surface.width=1;surface.height=1;resolve(image);};image.onerror=()=>reject(new Error('Falha ao congelar o cache de Alubarna.'));image.src=surface.toDataURL('image/png');});}
    function time(seconds,reduced=false){paused=manualPause||!!reduced||!!doc?.hidden||!!media?.matches;ambientTime=clock.sample(Number.isFinite(seconds)?seconds:ambientTime,paused);return ambientTime;}
    function visible(p,pad=0){return !viewport||p.x+p.w+pad>=viewport.x&&p.y+p.h+pad>=viewport.y&&p.x-pad<=viewport.x+viewport.width&&p.y-pad<=viewport.y+viewport.height;}
    function cutPart(kind,canvas,part,animation,anchor){
      const rect=Array.isArray(part)?part:part.rect,[u,v,w,h]=rect,c=canvas.getContext('2d');
      const box=[Math.floor(u*canvas.width),Math.floor(v*canvas.height),Math.max(1,Math.ceil(w*canvas.width)),Math.max(1,Math.ceil(h*canvas.height))];
      const piece=makeCanvas(box[2],box[3]);piece.getContext('2d').drawImage(canvas,...box,0,0,box[2],box[3]);c.clearRect(...box);
      (movingParts[kind]||=([])).push({image:piece,rect:box,animation,anchor:part.anchor||anchor||'top',amplitude:part.amplitude||2.3});
    }
    function wallSprite(p){
      const image=sprites.wall,canvas=makeCanvas(Math.ceil(p.w),Math.ceil(p.h)),c=canvas.getContext('2d');c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
      const height=p.h,width=image.width/image.height*height;
      // Repeat/crop native-proportion masonry. A narrow wing never stretches a tower.
      for(let x=p.w<width?(p.w-width)/2:0;x<p.w;x+=Math.max(1,width-2))c.drawImage(image,x,0,width,height);
      if(p.assembly==='stairRail'){
        c.globalCompositeOperation='destination-in';c.save();c.translate(-p.x,-p.y);T.polygon(c,p.polygon);c.fillStyle='#fff';c.fill();c.restore();
      }
      return canvas;
    }
    async function prepare(){
      if(pending){
        if(terrain?.layer&&source.spawn&&!terrain.layer.size())terrain.layer.warm(source.spawn.x-640,source.spawn.y-360,1280,720);
        return pending;
      }
      pending=(async()=>{
        if(!D||!T||!A||!source||typeof ImageClass!=='function')throw new Error('Módulos do cenário de Alubarna incompletos.');
        let atlas=options.atlas||root.ALUBARNA_EMBEDDED?.atlas;
        if(!atlas){const response=await (options.fetch||root.fetch)(url('atlas.json'));if(!response.ok)throw new Error('Atlas de Alubarna indisponível.');atlas=await response.json();}
        frames=atlas.frames;
        await Promise.all(Object.entries(atlas.sheets).map(async([key,file])=>{if(!sheets[key])sheets[key]=await loadImage(file);}));
        for(const [kind,frame]of Object.entries(frames)){
          if(materials.has(kind))continue;
          const [sx,sy,w,h]=frame.rect,canvas=makeCanvas(w,h),c=canvas.getContext('2d');c.drawImage(sheets[frame.sheet],sx,sy,w,h,0,0,w,h);
          for(const rect of frame.effects?.cloth||[])cutPart(kind,canvas,rect,'cloth',frame.effects.clothAnchor);
          if(frame.effects?.foliage)cutPart(kind,canvas,frame.effects.foliage,'foliage');
          sprites[kind]=await freezeSurface(canvas);
          for(const part of movingParts[kind]||[])part.image=await freezeSurface(part.image);
        }
        objects=D.objects(source,frames);
        for(const p of objects){
          p.frame=frames[p.kind];if(!p.frame||!sprites[p.kind])throw new Error('Objeto de Alubarna sem arte: '+p.kind);
          p.sprite=p.assembly?await freezeSurface(wallSprite(p)):sprites[p.kind];
          if(p.clipPolygon){
            // Bake the arch at an integer world anchor. Re-rasterizing a floating
            // polygon for each viewport changes its anti-aliasing at the crop edge.
            const x=Math.floor(p.x),y=Math.floor(p.y),w=Math.ceil(p.x+p.w)-x,h=Math.ceil(p.y+p.h)-y;
            const canvas=makeCanvas(w,h),c=canvas.getContext('2d');c.translate(-x,-y);T.polygon(c,p.clipPolygon);c.clip();
            c.drawImage(p.sprite,p.x,p.y,p.w,p.h);p.sprite=await freezeSurface(canvas);p.rasterOrigin={x,y};
          }
        }
        function shade(surface){
        const c=surface.getContext('2d');
        for(const p of objects.filter(p=>!p.sourceId)){
          c.fillStyle=p.low?'#6c604817':'#6c604825';c.beginPath();c.ellipse(p.cx+3,p.base+1,p.w*(p.foliage?.23:.32),p.low?3:p.foliage?8:5,0,0,TAU);c.fill();
        }
        return surface;
        }
        // A full 27 MiB floor has the lowest draw cost on desktops. On constrained
        // devices keep just the viewport plus a small warm margin.
        const limited=options.tiled??(root.navigator?.deviceMemory<=4||root.matchMedia?.('(pointer:coarse)')?.matches);
        if(limited&&root.MareWorldSurfaceCache?.tiles){
          const textures=[];
          const layer=root.MareWorldSurfaceCache.tiles({width:source.width,height:source.height,size:512,pad:8,capacity:12,
            make:(x,y,w,h)=>shade(T.build(source,sheets,makeCanvas,frames,{x,y,w,h,textures}).ground)});
          if(source.spawn)layer.warm(source.spawn.x-640,source.spawn.y-360,1280,720);
          terrain={layer,clipFloor:c=>T.clipFloor(c,source),release(){
            layer.release();
            for(const texture of textures){texture.width=1;texture.height=1;}
            textures.length=0;
          }};
        }else{
          terrain=T.build(source,sheets,makeCanvas,frames);
          terrain.ground=await freezeSurface(shade(terrain.ground));
          for(const texture of terrain.textures||[]){texture.width=1;texture.height=1;}terrain.textures=[];
        }
        // The cutouts own their pixels. Only the ground material is needed to rebuild tiles.
        for(const key of Object.keys(sheets))if(key!=='materials'&& ![...materials].some(k=>frames[k]?.sheet===key))delete sheets[key];
        status='ready';return api;
      })().catch(e=>{status='failed';error=e.message;throw e;});return pending;
    }
    function ground(c,camera,w,h,seconds=0,reduced=false){
      if(status!=='ready')return false;time(seconds,reduced);viewport={x:camera.x,y:camera.y,width:camera.width||w,height:camera.height||h};drawn=0;
      const x=Math.max(0,Math.floor(camera.x)),y=Math.max(0,Math.floor(camera.y)),rw=Math.min(source.width-x,Math.ceil(camera.x+viewport.width+2)-x),rh=Math.min(source.height-y,Math.ceil(camera.y+viewport.height+2)-y);
      c.save();c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';if(rw>0&&rh>0){if(terrain.layer)terrain.layer.draw(c,x,y,rw,rh);else c.drawImage(terrain.ground,x,y,rw,rh,x,y,rw,rh);}c.restore();return true;
    }
    function water(c,p,t){
      const effect=p.frame.effects?.water;if(!effect)return;
      const [u,v,w,h]=effect,rx=p.w*w*.5,ry=p.h*h*.5,x=p.x+(u+w*.5)*p.w,y=p.y+(v+h*.5)*p.h;
      c.save();c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);c.clip();c.fillStyle='#509f9c18';c.fillRect(x-rx,y-ry,rx*2,ry*2);
      for(let i=0;i<3;i++){const phase=(t*.28+i/3)%1;c.strokeStyle=`rgba(208,244,225,${(1-phase)*.48})`;c.lineWidth=1.1;c.beginPath();c.ellipse(x,y,rx*(.2+phase*.8),ry*(.2+phase*.8),0,0,TAU);c.stroke();}
      c.restore();
    }
    function prop(c,p,seconds=0,reduced=false){
      if(status!=='ready'||!p||!visible(p,110))return false;
      const t=time(seconds,reduced),image=p.sprite||sprites[p.kind],parts=movingParts[p.kind]||[];if(!image)return false;
      c.save();c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
      if(p.rasterOrigin)c.drawImage(image,p.rasterOrigin.x,p.rasterOrigin.y);
      else if((p.foliage||p.vegetation)&&!parts.some(part=>part.animation==='foliage'))A.foliage(c,image,localRect(image),p,t);
      else c.drawImage(image,p.x,p.y,p.w,p.h);
      for(const part of parts){
        const [x,y,w,h]=part.rect,sx=p.w/image.width,sy=p.h/image.height,destination={id:p.id,x:p.x+x*sx,y:p.y+y*sy,w:w*sx,h:h*sy};
        if(part.animation==='foliage')A.foliage(c,part.image,localRect(part.image),{...destination,base:destination.y+destination.h,vegetation:p.vegetation,wind:p.wind},t);
        else A.cloth(c,part.image,localRect(part.image),destination,t,{id:p.id,anchor:part.anchor,amplitude:part.amplitude});
      }
      water(c,p,t);
      const fire=p.frame.effects?.fire,smoke=p.frame.effects?.smoke;
      if(fire){const [u,v,w,h]=fire;A.fire(c,{x:p.x+u*p.w,y:p.y+v*p.h,w:p.w*w,h:p.h*h,seed:p.id},t);}
      if(smoke){const [u,v,w,h]=smoke;A.smoke(c,{x:p.x+u*p.w,y:p.y+v*p.h,w:p.w*w,h:p.h*h,seed:p.id},t);}
      c.restore();drawn++;return true;
    }
    function foreground(c,camera,w,h,seconds=0,reduced=false){
      if(status!=='ready')return false;const t=time(seconds,reduced),view={x:camera.x,y:camera.y,width:camera.width||w,height:camera.height||h};
      c.save();terrain.clipFloor(c);A.sand(c,D.sandZones,t,view);c.restore();return true;
    }
    const api={prepare,releaseTerrain(){terrain?.release?.();},state:()=>status,props:()=>objects,ground,prop,drawProp:prop,foreground,setPaused(value){manualPause=!!value;},
      snapshot:()=>({state:status,error,terrainTiles:terrain?.layer?.size()||0,objects:objects.length,physicalObjects:objects.filter(p=>p.sourceId).length,sourceGroups:new Set(objects.filter(p=>p.sourceId).map(p=>p.sourceId)).size,collisionBases:objects.flatMap(p=>p.feet||[]).length,visibleObjects:drawn,trees:objects.filter(p=>p.foliage).length,plants:objects.filter(p=>p.vegetation).length,clothObjects:objects.filter(p=>p.frame?.effects?.cloth).length,fireObjects:objects.filter(p=>p.frame?.effects?.fire).length,waterObjects:objects.filter(p=>p.frame?.effects?.water).length,ambientTime,paused,world:{width:source?.width,height:source?.height}})};
    return api;
  }
  const api=create();api.create=create;root.MareAlubarnaLiving=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
