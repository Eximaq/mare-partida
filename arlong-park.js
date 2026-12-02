/* Kaizoku Idle — Arlong Park, original modular scenery and living water. */
'use strict';
((root)=>{
  const D=root.MareArlongParkData,T=root.MareArlongParkTerrain,A=root.MareAmbientMotion;
  const source=root.MareMapExportData?.arlong;
  const base=typeof document!=='undefined'?document.currentScript?.src:null;
  const url=file=>base?new URL((D?.assetPath||'assets/arlong-park/living-park/')+file,base).href:(D?.assetPath||'assets/arlong-park/living-park/')+file;
  const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=Math.ceil(w);c.height=Math.ceil(h);return c;};
  let status='loading',pending=null,error=null,surface=null,objects=[],frames={},images={},sprites={},parts={};
  let viewport=null,drawn=0,ambientTime=0,paused=false;
  const clock=A?.createClock();
  function image(file){return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(new Error('Falha no recurso de Arlong Park: '+file));im.src=url(file);});}
  const time=(seconds,pause)=>{paused=!!pause;ambientTime=clock.sample(seconds,paused);return ambientTime;};
  const localRect=im=>[0,0,im.width,im.height];
  function ellipse(c,x,y,rx,ry,color){c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fillStyle=color;c.fill();}
  function visible(p,pad=16){return !viewport||p.x+p.w+pad>=viewport.x&&p.y+p.h+pad>=viewport.y&&p.x-pad<=viewport.x+viewport.width&&p.y-pad<=viewport.y+viewport.height;}
  function shadowGround(){
    const c=surface.ground.getContext('2d');
    for(const p of objects){
      // A small contact shadow is stable even while leaves or cloth move.
      if(p.ground){const g=p.ground;ellipse(c,g.x+g.w/2+4,g.y+g.h-2,g.w*.52,Math.max(3,Math.min(12,g.h*.27)),'#244c3d28');}
      else if(p.vegetation)ellipse(c,p.cx,p.base,p.w*.28,3,'#294f3818');
      else if(p.foliage)ellipse(c,p.cx+7,p.base,28,8,'#294f3826');
    }
  }
  async function prepare(){
    if(pending)return pending;
    pending=(async()=>{
      if(!D||!T||!A||!source)throw new Error('Módulos de Arlong Park incompletos');
      const response=await fetch(url('atlas.json'));if(!response.ok)throw new Error('Atlas de Arlong Park indisponível');
      const atlas=await response.json();frames={...atlas.frames};
      await Promise.all(Object.entries(atlas.sheets).map(async([key,file])=>{images[key]=await image(file);}));
      for(const [key,f]of Object.entries(frames)){
        if(f.sheet==='materials')continue;
        const [sx,sy,sw,sh]=f.rect,im=images[f.sheet];
        if(!im||sx<0||sy<0||sw<=0||sh<=0||sx+sw>im.width||sy+sh>im.height)throw new Error('Recorte inválido: '+key);
        const spr=canvas(sw,sh),c=spr.getContext('2d');c.drawImage(im,sx,sy,sw,sh,0,0,sw,sh);sprites[key]=spr;
        const name=f.effects?.flag?'flag':f.effects?.net?'net':f.effects?.foliage?'foliage':null;
        if(name){
          const rect=f.effects[name],part=canvas(rect[2],rect[3]);part.getContext('2d').drawImage(spr,...rect,0,0,rect[2],rect[3]);
          c.clearRect(...rect);parts[key]={image:part,rect,name,anchor:name==='net'?'top':'left'};
        }
      }
      objects=D.objects(source);
      for(const p of objects){
        const f=frames[p.kind];if(!f)throw new Error('Objeto sem arte: '+p.kind);
        const pivot=f.pivotNormalized||[.5,1],px=p.flip?1-pivot[0]:pivot[0];
        p.x=p.cx-p.w*px;p.y=p.base-p.h*pivot[1];p.frame=f;
      }
      surface=T.build(source,images,canvas);shadowGround();status='ready';return root.MareArlongPark;
    })().catch(e=>{status='failed';error=e.message;throw e;});return pending;
  }
  function onWater(x,y,pad=0){
    if(!surface.waterAt(x,y))return false;
    if(!pad)return true;
    return surface.waterAt(x-pad,y-pad)&&surface.waterAt(x+pad,y-pad)&&surface.waterAt(x-pad,y+pad)&&surface.waterAt(x+pad,y+pad);
  }
  function waterDetails(c,cam,t){
    c.save();c.lineCap='round';
    const x0=Math.floor(Math.max(0,cam.x)/98)*98-98,y0=Math.floor(Math.max(0,cam.y)/88)*88-88;
    for(let yy=y0;yy<Math.min(source.height,cam.y+cam.height)+88;yy+=88)for(let xx=x0;xx<Math.min(source.width,cam.x+cam.width)+98;xx+=98){
      const seed=Math.sin(xx*.028+yy*.031),x=xx+seed*28+Math.sin(t*.32+seed*5)*6,y=yy+Math.cos(xx*.019+yy*.033)*24;
      if(!onWater(x,y,25))continue;
      const alpha=.075+.08*(.5+.5*Math.sin(t*.85+seed*6));
      c.strokeStyle=`rgba(210,255,222,${alpha})`;c.lineWidth=1.35;
      c.beginPath();c.moveTo(x-18,y);c.bezierCurveTo(x-8,y-4,x+6,y+3,x+20,y-1);c.stroke();
      // A second, very faint caustic fork gives the enclosed pools their slower rhythm.
      if(y>1185&&y<1645&&x>620&&x<2450){
        c.strokeStyle=`rgba(191,247,199,${alpha*.65})`;c.beginPath();
        c.moveTo(x-11,y+13);c.quadraticCurveTo(x+Math.sin(t*.7+seed)*7,y+3,x+9,y+7);c.stroke();
      }
    }
    // Two even-odd clips subtract both shore and pier, so foam cannot reach dry ground.
    c.save();c.beginPath();c.rect(0,0,source.width,source.height);
    const land=surface.geometry.land;c.moveTo(...land[0]);for(const p of land.slice(1))c.lineTo(...p);c.closePath();c.clip('evenodd');
    c.beginPath();c.rect(0,0,source.width,source.height);const pier=surface.geometry.pier;c.moveTo(...pier[0]);for(const p of pier.slice(1))c.lineTo(...p);c.closePath();c.clip('evenodd');
    A.sea(c,{segments:surface.shore,strength:.72},t,cam,false);c.restore();c.restore();
  }
  function ground(c,camera,w,h,seconds=0,pause=false){
    if(status!=='ready')return false;
    const t=time(seconds,pause);viewport={x:camera.x,y:camera.y,width:camera.width||w,height:camera.height||h};drawn=0;
    const x=Math.max(0,Math.floor(viewport.x)),y=Math.max(0,Math.floor(viewport.y));
    const rw=Math.min(source.width-x,Math.ceil(viewport.x+viewport.width+2)-x),rh=Math.min(source.height-y,Math.ceil(viewport.y+viewport.height+2)-y);
    c.save();c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
    if(rw>0&&rh>0)c.drawImage(surface.ground,x,y,rw,rh,x,y,rw,rh);
    waterDetails(c,viewport,t);c.restore();return true;
  }
  function prop(c,p,seconds=0,pause=false){
    if(status!=='ready'||!visible(p))return false;
    const im=sprites[p.kind];if(!im)return false;const t=time(seconds,pause);
    c.save();c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
    if((p.foliage||p.vegetation)&&!parts[p.kind])A.foliage(c,im,localRect(im),p,t,false);
    else{
      c.translate(p.x+(p.flip?p.w:0),p.y);if(p.flip)c.scale(-1,1);
      c.drawImage(im,0,0,p.w,p.h);
      const part=parts[p.kind],sx=p.w/im.width,sy=p.h/im.height;
      if(part){
        const [x,y,w,h]=part.rect;
        if(part.name==='foliage')A.foliage(c,part.image,localRect(part.image),
          {id:p.id,x:x*sx,y:y*sy,w:w*sx,h:h*sy,base:(y+h)*sy,vegetation:true,wind:p.wind},t,false);
        else A.cloth(c,part.image,localRect(part.image),{x:x*sx,y:y*sy,w:w*sx,h:h*sy},t,
          {id:p.id,anchor:part.anchor,amplitude:part.anchor==='top'?1.1:2.5});
      }
      if(p.frame.effects?.fire){
        const at=p.frame.effects.fire,box=p.frame.effects.fireOpening;
        A.fire(c,{x:at[0]*sx,y:at[1]*sy,w:box[2]*sx*.76,h:34,seed:p.id},t,false);
      }
    }
    c.restore();drawn++;return true;
  }
  function foreground(c,camera,w,h,seconds=0,pause=false){
    if(status!=='ready')return;
    const t=time(seconds,pause);c.save();
    for(const p of objects){
      if(!visible(p,70)||!p.frame.effects?.fire)continue;
      const at=p.frame.effects.fire,sx=p.w/p.frame.rect[2],sy=p.h/p.frame.rect[3];
      A.smoke(c,{x:p.x+at[0]*sx,y:p.y+at[1]*sy-29,w:18,h:55,seed:p.id},t,false);
    }
    // A few leaves in the coastal gardens, never a full-screen particle overlay.
    for(const [i,p]of objects.filter(o=>o.foliage).entries()){
      if(i%2||!visible(p,45))continue;
      const phase=(t*.045+i*.173)%1,x=p.cx-20+phase*52,y=p.base-p.h*.5+phase*90;
      c.save();c.translate(x,y);c.rotate(Math.sin(t*.7+i)*.6);c.globalAlpha=Math.sin(phase*Math.PI)*.36;
      ellipse(c,0,0,3.6,1.5,'#e1cc79');c.restore();
    }
    c.restore();
  }
  const api={prepare,state:()=>status,props:()=>objects,ground,prop,foreground,
    snapshot:()=>({state:status,error,objects:objects.length,visibleObjects:drawn,physicalObjects:objects.filter(p=>p.sourceId).length,
      palms:objects.filter(p=>p.foliage).length,plants:objects.filter(p=>p.vegetation).length,ambientTime,paused})};
  root.MareArlongPark=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
