/* Original modular arena for Guerra dos Reinos; combat state is owned by the server. */
'use strict';
((root)=>{
  const script=typeof document!=='undefined'?document.currentScript?.src:null,TAU=Math.PI*2;
  const stablePhase=id=>{let v=2166136261;for(const ch of String(id))v=Math.imul(v^ch.charCodeAt(0),16777619);return (v>>>0)/4294967296*TAU;};
  function create(options={}){
    const D=options.data||root.MareKingdomWarMapData,Art=options.art||root.MareKingdomWarArt;
    const T=root.MareKingdomWarTerrain,A=root.MareAmbientMotion;
    const media=typeof root.matchMedia==='function'?root.matchMedia('(prefers-reduced-motion: reduce)'):null;
    const clock=A?.createClock(),make=options.makeCanvas||((w,h)=>{const c=document.createElement('canvas');c.width=Math.ceil(w);c.height=Math.ceil(h);return c;});
    const loadImage=options.loadImage||(url=>new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(Error('Não foi possível carregar o Bastião dos Reinos: '+url));im.src=url;}));
    const resource=file=>{const path=(Art?.assetPath||'assets/kingdom-war/bastion/')+file;return script?new URL(path,script).href:path;};
    let status='loading',pending=null,error=null,images={},objects=[],groundObjects=[],surface=null,viewport=null;
    let ambientTime=0,paused=false,manualPause=false,drawn=0,terrainBuilds=0;
    function sample(seconds,pause){paused=!!(pause||manualPause||media?.matches||root.document?.hidden);ambientTime=clock.sample(seconds,paused);return ambientTime;}
    const visible=(p,pad=72)=>!viewport||p.x+p.w+pad>=viewport.x&&p.y+p.h+pad>=viewport.y&&p.x-pad<=viewport.x+viewport.width&&p.y-pad<=viewport.y+viewport.height;
    function checkFrame(name,f){
      const r=f?.rect,im=images[f?.sheet];
      if(!im||!Array.isArray(r)||r.length!==4||!r.every(Number.isFinite)||r[0]<0||r[1]<0||r[2]<=0||r[3]<=0||r[0]+r[2]>im.width||r[1]+r[3]>im.height)throw Error('Recorte inválido no Bastião dos Reinos: '+name);
    }
    function sprite(c,p){
      const f=Art.frames[p.kind],im=images[f.sheet];
      if(p.flip){c.save();c.translate(p.x+p.w,p.y);c.scale(-1,1);c.drawImage(im,...f.rect,0,0,p.w,p.h);c.restore();}
      else c.drawImage(im,...f.rect,p.x,p.y,p.w,p.h);
    }
    async function prepare(){
      if(pending)return pending;
      pending=(async()=>{
        if(!D?.map||!Art||!T||!A)throw Error('Módulos do Bastião dos Reinos incompletos');
        const loaded=await Promise.all(Object.entries(Art.sheets||{}).map(async([key,file])=>[key,await loadImage(resource(file))]));
        images=Object.fromEntries(loaded);
        for(const [kind,f]of Object.entries(Art.frames||{}))checkFrame(kind,f);
        for(const [name,f]of Object.entries(Art.materials||{}))checkFrame('material '+name,f);
        const prepared=(Art.objects||[]).map(original=>{
          const f=Art.frames[original.kind];if(!f)throw Error('Objeto do bastião sem arte: '+original.kind);
          const p={...original},pivot=f.pivotNormalized||[.5,1];
          if(![p.cx,p.base,p.w,p.h].every(Number.isFinite)||p.w<=0||p.h<=0)throw Error('Posição de objeto inválida: '+p.id);
          p.anchorY=p.base;p.base=p.depth??p.base;p.x=p.cx-p.w*(p.flip?1-pivot[0]:pivot[0]);p.y=p.anchorY-p.h*pivot[1];
          p.motion=p.motion||f.motion;p.tall=p.tall??p.h>100;
          if(p.motion==='foliage')p.wind={amplitude:2.4,speed:1,...p.wind};return p;
        });
        const built=T.build(D,Art,images,make);terrainBuilds++;
        const c=built.ground.getContext('2d');c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
        groundObjects=prepared.filter(p=>p.layer==='ground');for(const p of groundObjects)sprite(c,p);
        // Freeze once. Retaining mutable Canvas surfaces as a drawImage source
        // causes repeated snapshots in Canvas backends during video rendering.
        const ground=await loadImage(built.ground.toDataURL('image/png'));
        built.ground.width=1;built.ground.height=1;for(const tile of built.temporary){tile.width=1;tile.height=1;}
        surface={...built,ground,temporary:[]};objects=prepared.filter(p=>p.layer!=='ground');status='ready';return api;
      })().catch(e=>{objects=[];groundObjects=[];status='failed';error=e.message;throw e;});
      return pending;
    }
    function water(c,t){
      c.save();surface.clipWater(c);c.lineWidth=1.25;c.lineCap='round';
      for(let yy=Math.floor(viewport.y/78)*78-78;yy<viewport.y+viewport.height+78;yy+=78)for(let xx=Math.floor(viewport.x/132)*132-132;xx<viewport.x+viewport.width+132;xx+=132){
        const p=Math.sin(xx*.017+yy*.025),x=xx+p*24,y=yy+Math.cos(xx*.012)*16;
        if(!surface.waterAt(x,y))continue;
        c.strokeStyle=`rgba(213,237,221,${.06+(.5+.5*Math.sin(t*.8+p*6))*.09})`;
        c.beginPath();c.moveTo(x-23,y);c.bezierCurveTo(x-7,y-2+Math.sin(t*.6+p),x+10,y+3,x+33,y-1);c.stroke();
      }
      A.sea(c,{segments:surface.shore,strength:.62},t,viewport,false);c.restore();
    }
    function ground(c,camera,w,h,seconds=0,pause=false){
      if(status!=='ready')return false;
      const t=sample(seconds,pause),map=D.map;
      viewport={x:camera?.x||0,y:camera?.y||0,width:camera?.width||camera?.w||w,height:camera?.height||camera?.h||h};drawn=0;
      const x=Math.max(0,Math.floor(viewport.x)),y=Math.max(0,Math.floor(viewport.y));
      const rw=Math.min(map.width,Math.ceil(viewport.x+viewport.width+2))-x,rh=Math.min(map.height,Math.ceil(viewport.y+viewport.height+2))-y;
      c.save();c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';c.fillStyle='#1c4f61';c.fillRect(viewport.x,viewport.y,viewport.width,viewport.height);
      if(rw>0&&rh>0)c.drawImage(surface.ground,x,y,rw,rh,x,y,rw,rh);
      water(c,t);c.restore();return true;
    }
    function halo(c,x,y,r,opacity){
      const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,`rgba(245,181,78,${opacity})`);g.addColorStop(.4,`rgba(235,160,60,${opacity*.4})`);g.addColorStop(1,'rgba(229,142,49,0)');
      c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
    }
    function firePosition(p){
      const f=Art.frames[p.kind].effects?.fire||{},anchor=f.anchorNormalized||[.5,.24];
      return {x:p.x+p.w*anchor[0],y:p.y+p.h*anchor[1],w:p.w*(f.widthNormalized||.42),h:p.h*(f.heightNormalized||.34)};
    }
    function drawProp(c,p,seconds=0,pause=false){
      if(status!=='ready'||!p||!Art.frames[p.kind]||!visible(p))return false;
      const t=sample(seconds,pause),f=Art.frames[p.kind],im=images[f.sheet],phase=stablePhase(p.id);drawn++;
      c.save();c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
      if(p.motion==='foliage')A.foliage(c,im,f.rect,p,t,false);
      else if(p.motion==='cloth'){
        const dest=p.flip?{x:0,y:0,w:p.w,h:p.h}:p;
        if(p.flip){c.translate(p.x+p.w,p.y);c.scale(-1,1);}
        A.cloth(c,im,f.rect,dest,t,{id:p.id,anchor:p.anchor||f.anchor||'left',amplitude:p.amplitude||3});
      }else if(p.motion==='boat'){
        const pose=A.shipPose(t,p.id,false);
        c.translate(p.cx+pose.x,p.anchorY+pose.y);c.rotate(pose.rotation);c.translate(-p.cx,-p.anchorY);sprite(c,p);
      }else if(p.motion==='fire'){
        const point=firePosition(p);halo(c,point.x,point.y-point.h*.2,Math.max(30,p.w*.85),.1+.01*Math.sin(t*2+phase));sprite(c,p);
        A.fire(c,{...point,id:p.id,glow:false},t,false);
        const cut=f.effects?.fire?.frontRimCutNormalized;
        if(Number.isFinite(cut)){c.save();c.beginPath();c.rect(p.x,p.y+p.h*cut,p.w,p.h);c.clip();sprite(c,p);c.restore();}
      }else if(p.motion==='lantern'){
        const anchor=f.effects?.glow?.anchorNormalized||f.effects?.glow?.centerNormalized||[.5,.55];
        halo(c,p.x+p.w*anchor[0],p.y+p.h*anchor[1],Math.max(32,p.w*1.5),.12+.012*Math.sin(t*2+phase));sprite(c,p);
      }else sprite(c,p);
      c.restore();return true;
    }
    function foreground(c,camera,w,h,seconds=0,pause=false){
      if(status!=='ready')return false;const t=sample(seconds,pause);
      c.save();
      for(const p of objects)if(p.motion==='fire'&&visible(p,110)){
        const q=firePosition(p);A.smoke(c,{x:q.x,y:q.y-q.h,w:q.w*.55,h:60,id:p.id},t,false);
      }
      // Sand and distant birds remain on scenery ledges, outside the fighting floor.
      A.sand(c,surface.sandZones,t,viewport,false);
      const gull=Art.frames.gull;
      if(gull)for(let i=0;i<3;i++){
        const x=180+((t*13+i*701)%(D.map.width-360)),y=100+Math.sin(t*.19+i)*22;
        const width=38,height=width*gull.rect[3]/gull.rect[2];
        if(!visible({x:x-width/2,y:y-height/2,w:width,h:height},12))continue;
        c.save();c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
        c.translate(x,y);c.rotate(Math.sin(t*.7+i)*.055);c.scale(1,.94+.06*Math.sin(t*2.1+i));
        c.drawImage(images[gull.sheet],...gull.rect,-width/2,-height/2,width,height);c.restore();
      }
      c.restore();return true;
    }
    const api={get map(){return D?.map;},prepare,state:()=>status,props:()=>status==='ready'?objects:[],ground,drawProp,prop:drawProp,foreground,
      setPaused:value=>{manualPause=!!value;},
      diagnostics:()=>({id:D?.map?.id,state:status,error,objectCount:objects.length,groundObjects:groundObjects.length,drawn,terrainBuilds,ambientTime,paused,width:D?.map?.width,height:D?.map?.height})};
    return api;
  }
  const api=create();api.create=create;root.MareKingdomWarArena=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
