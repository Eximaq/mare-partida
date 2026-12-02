/* Impel Down living prison: independent HD sprites, shared depth, bounded ambience. */
'use strict';
((root)=>{
  const D=root.MareImpelLivingData,T=root.MareImpelLivingTerrain,A=root.MareAmbientMotion,I=root.MareImpel;
  const script=typeof document!=='undefined'?document.currentScript?.src:null;
  const url=file=>script?new URL((D?.assetPath||'assets/impel-down/living-prison/')+file,script).href:(D?.assetPath||'assets/impel-down/living-prison/')+file;
  const clock=A?.createClock(),media=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;
  let status='loading',pending=null,error=null,images={},frames={},surface=null,objects=[],depth=[],viewport=null;
  let seconds=0,paused=false,drawn=0,builds=0;
  const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=Math.ceil(w);c.height=Math.ceil(h);return c;};
  const sample=(value,pause)=>{paused=!!(pause||media?.matches||root.document?.hidden);seconds=clock.sample(value,paused);return seconds;};
  const phase=id=>{let h=7;for(const ch of id)h=(h*31+ch.charCodeAt(0))>>>0;return h%6283/1000;};
  const visible=(p,pad=45)=>!viewport||p.x+p.w+pad>=viewport.x&&p.y+p.h+pad>=viewport.y&&p.x-pad<=viewport.x+viewport.width&&p.y-pad<=viewport.y+viewport.height;
  function image(file){return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(new Error('Falha ao carregar Impel Down: '+file));im.src=url(file);});}
  function sprite(c,p){
    const f=frames[p.kind];
    if(p.flip){c.save();c.translate(p.x+p.w,p.y);c.scale(-1,1);c.drawImage(images[f.sheet],...f.rect,0,0,p.w,p.h);c.restore();}
    else c.drawImage(images[f.sheet],...f.rect,p.x,p.y,p.w,p.h);
  }
  async function prepare(){
    if(pending)return pending;
    pending=(async()=>{
      if(!D||!T||!A||!I)throw new Error('Módulos de Impel Down incompletos');
      const response=await fetch(url('atlas.json'));if(!response.ok)throw new Error('Atlas de Impel Down indisponível');
      const atlas=await response.json();frames=atlas.frames;
      if(!frames||!atlas.sheets)throw new Error('Atlas de Impel Down inválido');
      await Promise.all(Object.entries(atlas.sheets).map(async([key,file])=>{images[key]=await image(file);}));
      for(const [key,f]of Object.entries(frames)){
        const im=images[f.sheet],r=f.rect;
        if(!im||!Array.isArray(r)||r.length!==4||!r.every(Number.isFinite)||r[0]<0||r[1]<0||r[2]<=0||r[3]<=0||r[0]+r[2]>im.width||r[1]+r[3]>im.height)throw new Error('Recorte inválido: '+key);
      }
      objects=D.objects();
      for(const p of objects){
        const f=frames[p.kind];if(!f)throw new Error('Objeto de Impel Down sem arte: '+p.kind);
        const pivot=f.pivotNormalized||[.5,1];
        p.x=p.cx-p.w*(p.flip?1-pivot[0]:pivot[0]);p.y=p.anchorY-p.h*pivot[1];
      }
      surface=T.build(I,images,frames,canvas);builds++;
      const c=surface.ground.getContext('2d');c.save();c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
      for(const p of objects){
        if(p.layer==='ground'){sprite(c,p);continue;}
        if(p.kind==='chain'||p.kind==='window'||p.kind==='shackles'||p.kind==='lantern')continue;
        c.beginPath();c.ellipse(p.cx+4,p.anchorY+2,p.w*.4,Math.min(14,p.h*.06),0,0,Math.PI*2);c.fillStyle='#08111e48';c.fill();
      }
      c.restore();depth=objects.filter(p=>p.layer!=='ground');status='ready';return api;
    })().catch(e=>{error=e.message;status='failed';throw e;});
    return pending;
  }
  function water(c,t){
    c.save();c.lineCap='round';
    for(const ch of D.channels){
      if(!visible(ch))continue;
      c.save();c.beginPath();c.rect(ch.x,ch.y,ch.w,ch.h);c.clip();
      c.lineWidth=1.2;
      for(let j=0;j<17;j++){
        const y=ch.y+((j*39+t*7.5)%ch.h),p=t*.75+j*1.7;
        c.strokeStyle=`rgba(132,184,194,${.12+.04*Math.sin(p)})`;
        c.beginPath();c.moveTo(ch.x+4,y);c.quadraticCurveTo(ch.x+ch.w*.5,y+Math.sin(p)*2.6,ch.x+ch.w-4,y-1);c.stroke();
      }
      c.restore();
    }
    for(const p of D.puddles){
      if(!visible({x:p.x-p.rx,y:p.y-p.ry,w:p.rx*2,h:p.ry*2}))continue;
      const k=phase(p.id),u=((t*.29+k)%1+1)%1;
      c.save();c.beginPath();c.ellipse(p.x,p.y,p.rx,p.ry,0,0,Math.PI*2);c.clip();
      c.strokeStyle=`rgba(147,193,202,${(1-u)*.25})`;c.lineWidth=1.1;
      c.beginPath();c.ellipse(p.x-4,p.y,u*p.rx*.9+1,u*p.ry*.88+.5,0,0,Math.PI*2);c.stroke();
      c.strokeStyle=`rgba(191,220,214,${.1+.035*Math.sin(t*.9+k)})`;
      c.beginPath();c.moveTo(p.x-p.rx*.5,p.y-3);c.quadraticCurveTo(p.x,p.y+Math.sin(t+k)*1.8,p.x+p.rx*.48,p.y-3);c.stroke();c.restore();
    }
    c.restore();
  }
  function ground(c,camera,w,h,value=0,pause=false){
    if(status!=='ready')return false;
    const t=sample(value,pause);drawn=0;viewport={x:camera.x,y:camera.y,width:camera.width||w,height:camera.height||h};
    const x=Math.max(0,Math.floor(viewport.x)),y=Math.max(0,Math.floor(viewport.y));
    const rw=Math.min(I.map.width,Math.ceil(viewport.x+viewport.width+2))-x,rh=Math.min(I.map.height,Math.ceil(viewport.y+viewport.height+2))-y;
    c.save();c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';c.fillStyle='#101923';c.fillRect(viewport.x,viewport.y,viewport.width,viewport.height);
    if(rw>0&&rh>0)c.drawImage(surface.ground,x,y,rw,rh,x,y,rw,rh);
    water(c,t);c.restore();return true;
  }
  function halo(c,x,y,r,opacity){
    const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,`rgba(241,166,65,${opacity})`);g.addColorStop(.45,`rgba(234,129,46,${opacity*.36})`);g.addColorStop(1,'rgba(223,112,37,0)');
    c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
  }
  function brazier(c,p,t){
    const f=frames[p.kind],b=f.effects?.fire||{},anchor=b.anchorNormalized||[.5,.22];
    const x=p.x+p.w*anchor[0],y=p.y+p.h*anchor[1],w=p.w*(b.widthNormalized||.44),h=p.h*(b.heightNormalized||.3),k=phase(p.id);
    halo(c,x,y-h*.18,86,.12+.012*Math.sin(t*3.2+k));
    // Draw the iron first, then fire over the coal, then only the front rim.
    // Redrawing the whole sprite here would hide almost all of the flame.
    sprite(c,p);
    A.fire(c,{id:p.id,x,y,w,h,glow:false},t,false);
    for(let i=0;i<3;i++){
      const u=((t*.23+i/3+k)%1+1)%1,px=x+Math.sin(t*.8+i+k)*w*u*.25,py=y-h*.8-u*48;
      c.fillStyle=`rgba(255,193,93,${Math.sin(u*Math.PI)*.62})`;c.fillRect(px,py,1.25,1.8);
    }
    A.smoke(c,{id:p.id,x,y:y-h,w:w*.62,h:84},t,false);
    c.save();c.beginPath();c.rect(p.x,p.y+p.h*(b.frontRimCutNormalized||.28),p.w,p.h);c.clip();sprite(c,p);c.restore();
  }
  function prop(c,p,value=0,pause=false){
    if(status!=='ready'||!p||!frames[p.kind]||!visible(p,100))return false;
    const t=sample(value,pause),k=phase(p.id);drawn++;
    c.save();c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
    if(p.kind==='chain'){
      // Heavy links barely move, anchored to the ceiling rather than floating.
      const anchor=frames[p.kind].anchorNormalized||[.5,.025],ax=p.x+p.w*anchor[0],ay=p.y+p.h*anchor[1];
      c.translate(ax,ay);c.rotate(Math.sin(t*.48+k)*.009);c.translate(-ax,-ay);sprite(c,p);
    }else if(p.kind==='brazier')brazier(c,p,t);
    else if(p.kind==='lantern'){
      const center=frames[p.kind].effects?.glow?.centerNormalized||[.4,.62];
      halo(c,p.x+p.w*center[0],p.y+p.h*center[1],54,.1+.01*Math.sin(t*2+k));sprite(c,p);
    }else sprite(c,p);
    c.restore();return true;
  }
  function foreground(c,camera,w,h,value=0,pause=false){
    if(status!=='ready')return false;
    const t=sample(value,pause);c.save();c.lineCap='round';
    for(const p of D.puddles){
      if(!p.drop||!visible({x:p.x-10,y:p.drop,w:20,h:p.y-p.drop}))continue;
      const k=phase(p.id),u=((t*.29+k)%1+1)%1;
      if(u>.72){
        const q=(u-.72)/.28,y=p.drop+(p.y-p.drop)*q*q;
        c.strokeStyle='rgba(161,206,214,.34)';c.lineWidth=1.3;c.beginPath();c.moveTo(p.x-4,y);c.lineTo(p.x-4,y+5);c.stroke();
      }
    }
    // Two restrained patches of drain vapour. No haze over the central lane.
    for(const x of [337,1839]){
      const p={x:x-55,y:1000,w:110,h:63};if(!visible(p))continue;
      for(let j=0;j<3;j++){
        const u=((t*.055+j/3+x*.001)%1+1)%1,px=x+Math.sin(t*.21+j+x)*17,py=1040-u*31,rx=18+u*22;
        const g=c.createRadialGradient(px,py,0,px,py,rx);g.addColorStop(0,`rgba(150,183,187,${Math.sin(Math.PI*u)*.035})`);g.addColorStop(1,'rgba(150,183,187,0)');
        c.fillStyle=g;c.fillRect(px-rx,py-rx,rx*2,rx*2);
      }
    }
    c.restore();return true;
  }
  const api={prepare,state:()=>status,ground,props:()=>status==='ready'?depth:[],prop,foreground,
    diagnostics:()=>({id:'impel-down',state:status,error,objectCount:objects.length,depthObjects:depth.length,drawn,terrainBuilds:builds,ambientTime:seconds,paused,source:'living-prison-1',width:I?.map.width,height:I?.map.height})};
  root.MareImpelLiving=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
