/* Kaizoku Idle — original Sabaody groves, resin bubbles and modular park. */
'use strict';
((root)=>{
  const D=root.MareSabaodyLivingData,T=root.MareSabaodyLivingTerrain,A=root.MareAmbientMotion;
  const source=root.MareMapExportData?.sabaody||root.MareLateArchipelagoData?.sabaody;
  const base=typeof document!=='undefined'?document.currentScript?.src:null,TAU=Math.PI*2;
  const url=file=>base?new URL((D?.assetPath||'assets/sabaody/living-groves/')+file,base).href:(D?.assetPath||'assets/sabaody/living-groves/')+file;
  const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=Math.ceil(w);c.height=Math.ceil(h);return c;};
  const clock=A?.createClock(),fract=n=>n-Math.floor(n);
  let status='loading',pending=null,error=null,surface=null,objects=[],frames={},images={},sprites={},parts={},floorRuns=[];
  let viewport=null,drawn=0,ambientTime=0,paused=false,bubble=null;
  const has=id=>/^sabaody-0[1-4]$/.test(id||'');
  const localRect=im=>[0,0,im.width,im.height];
  const time=(seconds,pause)=>{paused=!!pause;ambientTime=clock.sample(seconds,paused);return ambientTime;};
  function image(file){return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(new Error('Falha no recurso de Sabaody: '+file));im.src=url(file);});}
  function ellipse(c,x,y,rx,ry,color){c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);c.fillStyle=color;c.fill();}
  function visible(p,pad=18){return !viewport||p.x+p.w+pad>=viewport.x&&p.y+p.h+pad>=viewport.y&&p.x-pad<=viewport.x+viewport.width&&p.y-pad<=viewport.y+viewport.height;}
  function bubbleSprite(){
    const image=canvas(128,128),c=image.getContext('2d'),g=c.createRadialGradient(47,39,6,64,64,57);
    g.addColorStop(0,'#f9ffec04');g.addColorStop(.7,'#e9f8ff03');g.addColorStop(.94,'#94dee326');g.addColorStop(1,'#e7fff3b3');
    ellipse(c,64,64,57,57,g);c.lineCap='round';c.lineWidth=2.1;
    for(const [start,end,color]of [[3.4,4.55,'#f7ffe4d9'],[4.65,5.8,'#e9bde4a8'],[.15,1.65,'#a8efd8ad'],[1.8,2.8,'#bccef1a8']]){
      c.beginPath();c.arc(64,64,55.5,start,end);c.strokeStyle=color;c.stroke();
    }
    c.beginPath();c.ellipse(43,28,9,3,-.55,0,TAU);c.fillStyle='#ffffffc9';c.fill();
    return image;
  }
  function shadowGround(){
    const c=surface.ground.getContext('2d');
    for(const p of objects){
      if(p.kind==='bubbles'||p.kind==='boat')continue;
      if(p.ground){for(const g of p.feet||[p.ground])ellipse(c,g.x+g.w/2+3,g.y+g.h-2,g.w*.52,Math.max(3,Math.min(11,g.h*.26)),'#234c3828');}
      else if(p.vegetation)ellipse(c,p.cx,p.base,p.w*.27,3,'#294f381a');
      else if(p.foliage)ellipse(c,p.cx+6,p.base,27,8,'#294f3824');
    }
  }
  async function prepare(){
    if(pending)return pending;
    pending=(async()=>{
      if(!D||!T||!A||!source)throw new Error('Módulos de Sabaody incompletos');
      const response=await fetch(url('atlas.json'));if(!response.ok)throw new Error('Atlas de Sabaody indisponível');
      const atlas=await response.json();frames={...atlas.frames};
      await Promise.all(Object.entries(atlas.sheets).map(async([key,file])=>{images[key]=await image(file);}));
      for(const [key,f]of Object.entries(frames)){
        if(f.sheet==='materials')continue;
        const [sx,sy,sw,sh]=f.rect,im=images[f.sheet];
        if(!im||sx<0||sy<0||sw<=0||sh<=0||sx+sw>im.width||sy+sh>im.height)throw new Error('Recorte de Sabaody inválido: '+key);
        const spr=canvas(sw,sh),c=spr.getContext('2d');c.drawImage(im,sx,sy,sw,sh,0,0,sw,sh);sprites[key]=spr;
        const name=f.effects?.foliage?'foliage':f.effects?.cloth?'cloth':null;
        if(name){
          const rect=f.effects[name],part=canvas(rect[2],rect[3]);part.getContext('2d').drawImage(spr,...rect,0,0,rect[2],rect[3]);
          c.clearRect(...rect);parts[key]={image:part,rect,name};
        }
      }
      objects=D.objects(source);
      for(const p of objects){
        if(p.kind==='wheel'||p.kind==='bubbles')continue;
        const f=frames[p.kind];if(!f)throw new Error('Objeto de Sabaody sem arte: '+p.kind);
        const pivot=f.pivotNormalized||[.5,1],px=p.flip?1-pivot[0]:pivot[0];
        p.x=p.cx-p.w*px;p.y=p.base-p.h*pivot[1];p.frame=f;
      }
      for(let y=0;y<source.rows.length;y++){
        const row=source.rows[y];let start=-1;
        for(let x=0;x<=row.length;x++){
          if(row[x]==='g'){if(start<0)start=x;}
          else if(start>=0){floorRuns.push({x:start*16,y:y*16,w:(x-start)*16,h:16});start=-1;}
        }
      }
      surface=T.build(source,images,canvas,atlas,sprites);shadowGround();bubble=bubbleSprite();status='ready';return root.MareSabaodyLiving;
    })().catch(e=>{status='failed';error=e.message;throw e;});return pending;
  }
  function onWater(x,y,pad=0){
    return surface.waterAt(x,y)&&(!pad||surface.waterAt(x-pad,y-pad)&&surface.waterAt(x+pad,y-pad)&&surface.waterAt(x-pad,y+pad)&&surface.waterAt(x+pad,y+pad));
  }
  function clipWater(c){
    // Intersect the complements separately: overlapping dry shapes cannot cancel.
    for(const poly of surface.geometry.islands){
      c.beginPath();c.rect(0,0,source.width,source.height);c.moveTo(...poly[0]);for(const p of poly.slice(1))c.lineTo(...p);c.closePath();c.clip('evenodd');
    }
    for(const b of surface.geometry.bridges){c.beginPath();c.rect(0,0,source.width,source.height);c.rect(b.x,b.y,b.w,b.h);c.clip('evenodd');}
    c.beginPath();c.rect(0,0,source.width,source.height);for(const r of floorRuns)c.rect(r.x,r.y,r.w,r.h);c.clip('evenodd');
  }
  function waterDetails(c,cam,t){
    c.save();clipWater(c);c.lineCap='round';
    const x0=Math.floor(Math.max(0,cam.x)/106)*106-106,y0=Math.floor(Math.max(0,cam.y)/94)*94-94;
    for(let yy=y0;yy<Math.min(source.height,cam.y+cam.height)+94;yy+=94)for(let xx=x0;xx<Math.min(source.width,cam.x+cam.width)+106;xx+=106){
      const s=Math.sin(xx*.027+yy*.031),x=xx+s*28+Math.sin(t*.35+s*5)*6,y=yy+Math.cos(xx*.019+yy*.033)*24;
      if(!onWater(x,y,25))continue;
      const a=.065+.07*(.5+.5*Math.sin(t*.82+s*6));c.strokeStyle=`rgba(211,255,232,${a})`;c.lineWidth=1.3;
      c.beginPath();c.moveTo(x-18,y);c.bezierCurveTo(x-7,y-3,x+6,y+3,x+19,y-1);c.stroke();
      c.strokeStyle=`rgba(167,236,221,${a*.55})`;c.beginPath();c.moveTo(x-9,y+12);c.quadraticCurveTo(x+Math.sin(t*.7+s)*6,y+3,x+10,y+8);c.stroke();
    }
    A.sea(c,{segments:surface.shore,strength:.58},t,cam,false);c.restore();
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
  function wheel(c,p,t){
    const rotor=sprites.wheelRotor,stand=sprites.wheelStand,cabin=sprites.wheelCabin;
    const cx=p.cx,cy=p.y+p.w*.49,diameter=p.w*.91,theta=t*.028;
    const axle=frames.wheelStand.effects.axle,standH=stand.height*(p.base-cy)/(stand.height-axle[1]),standW=p.ground.w;
    c.drawImage(stand,cx-standW*axle[0]/stand.width,cy-standH*axle[1]/stand.height,standW,standH);
    const pivot=frames.wheelRotor.effects.rotationCenter,scale=diameter/rotor.width;
    c.save();c.translate(cx,cy);c.rotate(theta);c.drawImage(rotor,-pivot[0]*scale,-pivot[1]*scale,rotor.width*scale,rotor.height*scale);c.restore();
    const cabinW=p.w*.115,cabinH=cabinW*cabin.height/cabin.width,hanger=frames.wheelCabin.effects.hanger,radius=p.w*.44;
    for(let i=0;i<12;i++){
      const angle=-Math.PI/2+theta+i*TAU/12,x=cx+Math.cos(angle)*radius,y=cy+Math.sin(angle)*radius;
      // Cabins orbit around the axle but stay upright under their suspension.
      c.drawImage(cabin,x-hanger[0]*cabinW/cabin.width,y-hanger[1]*cabinH/cabin.height,cabinW,cabinH);
    }
  }
  function bubbles(c,p,t){
    const count=p.kind==='bubbles'?3:2,seed=fract(Math.sin(p.cx*.31+p.base*.17)*43758.5453);
    c.save();
    for(let i=0;i<count;i++){
      const u=fract(t*(.038+seed*.012)+i/count+seed),range=p.kind==='bubbles'?p.h*1.55:120;
      const diameter=p.kind==='bubbles'?p.w*(.19+i*.035):18+i*7;
      const x=p.cx+Math.sin(t*.36+i*2.1+seed*TAU)*p.w*.22,y=p.base-u*range-12;
      c.globalAlpha=Math.sin(u*Math.PI)*.64;c.drawImage(bubble,x-diameter/2,y-diameter/2,diameter,diameter);
    }
    c.restore();
  }
  function drawSprite(c,p,t){
    const im=sprites[p.kind];
    if((p.foliage||p.vegetation)&&!parts[p.kind]){A.foliage(c,im,localRect(im),p,t,false);return;}
    c.save();c.translate(p.x+(p.flip?p.w:0),p.y);if(p.flip)c.scale(-1,1);
    c.drawImage(im,0,0,p.w,p.h);
    const part=parts[p.kind],sx=p.w/im.width,sy=p.h/im.height;
    if(part){
      const [x,y,w,h]=part.rect,dest={id:p.id,x:x*sx,y:y*sy,w:w*sx,h:h*sy};
      if(part.name==='foliage')A.foliage(c,part.image,localRect(part.image),{...dest,base:(y+h)*sy,vegetation:true,wind:p.wind},t,false);
      else A.cloth(c,part.image,localRect(part.image),dest,t,{id:p.id,anchor:'left',amplitude:2.2});
    }
    if(p.grove){
      c.save();c.translate(p.w*.5,p.h*.61);c.rotate(-.06);c.font=`bold ${Math.round(p.w*.08)}px Georgia,serif`;
      c.textAlign='center';c.textBaseline='middle';c.fillStyle='#fff2c3cc';c.shadowColor='#72552a66';c.shadowBlur=1.5;c.fillText(p.grove,0,0);c.restore();
    }
    c.restore();
  }
  function prop(c,p,seconds=0,pause=false){
    if(status!=='ready'||!visible(p,p.bubbles?p.h:70))return false;
    const t=time(seconds,pause);c.save();c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
    if(p.kind==='wheel')wheel(c,p,t);
    else if(p.kind==='bubbles')bubbles(c,p,t);
    else if(p.kind==='boat'){
      const pose=A.shipPose(t,p.id,false);c.save();c.translate(p.cx+pose.x,p.base+pose.y);c.rotate(pose.rotation);
      const im=sprites[p.kind];c.drawImage(im,p.x-p.cx,-p.h,p.w,p.h);c.restore();
      c.save();c.globalAlpha=.22;c.drawImage(bubble,p.cx-p.w*.56,p.base-p.h*1.13,p.w*1.12,p.h*1.2);c.restore();
    }else{
      drawSprite(c,p,t);if(p.bubbles)bubbles(c,p,t);
      if(p.kind==='lamp'){
        const x=p.x+p.w*.6,y=p.y+p.h*.16,r=p.w*.16,g=c.createRadialGradient(x,y,0,x,y,r);
        g.addColorStop(0,`rgba(255,242,184,${.11+.025*Math.sin(t*.9+p.cx)})`);g.addColorStop(1,'#fff2b800');ellipse(c,x,y,r,r,g);
      }
    }
    c.restore();drawn++;return true;
  }
  function foreground(c,camera,w,h,seconds=0,pause=false){
    if(status!=='ready')return;const t=time(seconds,pause);c.save();
    for(const [i,p]of objects.filter(o=>o.foliage).entries()){
      if(i%2||!visible(p,45))continue;
      const phase=fract(t*.041+i*.173),x=p.cx-22+phase*55,y=p.base-p.h*.48+phase*92;
      c.save();c.translate(x,y);c.rotate(Math.sin(t*.7+i)*.6);c.globalAlpha=Math.sin(phase*Math.PI)*.32;
      ellipse(c,0,0,3.6,1.5,'#e7d994');c.restore();
    }
    c.restore();
  }
  const api={has,prepare,state:()=>status,props:()=>objects,ground,prop,foreground,
    snapshot:()=>({state:status,error,objects:objects.length,visibleObjects:drawn,physicalObjects:objects.filter(p=>p.sourceId&&!p.decoration).length,
      trees:objects.filter(p=>p.foliage).length,plants:objects.filter(p=>p.vegetation).length,bubbleEmitters:objects.filter(p=>p.bubbles).length,
      wheelCabins:12,ambientTime,paused})};
  root.MareSabaodyLiving=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
