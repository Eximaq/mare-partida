/* Baratie original modular art, stable decks and localized living-sea effects. */
'use strict';
((root)=>{
  const D=root.MareBaratieLivingData,A=root.MareAmbientMotion;
  const source=root.MareBaratieLayout?.source;
  const script=typeof document!=='undefined'?document.currentScript?.src:null;
  const assetPath='assets/baratie/living-restaurant/';
  const url=file=>script?new URL(assetPath+file,script).href:assetPath+file;
  const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=Math.ceil(w);c.height=Math.ceil(h);return c;};
  const TAU=Math.PI*2;
  let status='loading',pending=null,error=null,atlas=null,terrain=null,objects=[],sheets={},sprites={},patterns={};
  let viewport=null,drawn=0,ambientTime=0,paused=false;
  const clock=A?.createClock();
  function polygon(c,points,dy=0){c.beginPath();points.forEach((p,i)=>i?c.lineTo(p.x,p.y+dy):c.moveTo(p.x,p.y+dy));c.closePath();}
  function ellipse(c,x,y,rx,ry,color){c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);c.fill();}
  function loadImage(file){return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(new Error('Falha no recurso do Baratie: '+file));im.src=url(file);});}
  function tile(rect,size){
    const c=canvas(size*2,size*2),g=c.getContext('2d');g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
    for(let y=0;y<2;y++)for(let x=0;x<2;x++){g.save();g.translate(x?size*2:0,y?size*2:0);g.scale(x?-1:1,y?-1:1);g.drawImage(sheets.materials,...rect,0,0,size,size);g.restore();}
    return c;
  }
  const waterAt=(x,y)=>x>=0&&y>=0&&x<D.width&&y<D.height&&!D.inside(x,y,D.hull);
  function makeGround(){
    terrain=canvas(D.width,D.height);const c=terrain.getContext('2d');
    for(const [kind,size]of Object.entries({deck:380,galley:310,sea:620,parquet:340}))patterns[kind]=c.createPattern(tile(atlas.materials[kind],size),'repeat');
    c.fillStyle=patterns.sea;c.fillRect(0,0,D.width,D.height);
    const vignette=c.createRadialGradient(1550,1150,600,1550,1150,2100);vignette.addColorStop(0,'#0b9a9c12');vignette.addColorStop(1,'#052e547a');c.fillStyle=vignette;c.fillRect(0,0,D.width,D.height);
    // The hull casts an anchored shadow and a narrow shallow-water reflection.
    c.save();c.lineJoin='round';polygon(c,D.hull,20);c.strokeStyle='#042f4670';c.lineWidth=55;c.stroke();c.fillStyle='#133f49';c.fill();
    polygon(c,D.hull,32);c.fillStyle='#285958';c.fill();c.strokeStyle='#143c43';c.lineWidth=8;c.stroke();
    polygon(c,D.hull,13);c.fillStyle='#467c6f';c.fill();c.strokeStyle='#9a8a4f';c.lineWidth=6;c.stroke();
    polygon(c,D.hull);c.fillStyle=patterns.deck;c.fill();c.strokeStyle='#4e4530';c.lineWidth=12;c.stroke();c.strokeStyle='#e2bd78';c.lineWidth=5;c.stroke();c.restore();
    // Separate authored floor finishes use the existing room coordinates.
    for(const [index,kind]of [[1,'parquet'],[2,'galley']]){
      c.save();polygon(c,source.walkableAreas[index]);c.clip();c.fillStyle=patterns[kind];c.fillRect(0,0,D.width,D.height);c.restore();
      polygon(c,source.walkableAreas[index]);c.strokeStyle=kind==='galley'?'#d8d6ab':'#b88950';c.lineWidth=9;c.stroke();
    }
    // Brass strips mark the central stair aisle and the boarding bridge.
    c.save();polygon(c,source.walkableAreas[3]);c.clip();c.fillStyle='#79593835';c.fillRect(0,0,D.width,D.height);
    for(let y=560;y<1120;y+=28){c.fillStyle='#f4d39b88';c.fillRect(1509,y,150,3);c.fillStyle='#6c4f32';c.fillRect(1509,y+4,150,2);}c.restore();
    c.save();polygon(c,source.walkableAreas[7]);c.clip();c.strokeStyle='#e8bf75';c.lineWidth=3;
    for(const x of [1437,1642]){c.beginPath();c.moveTo(x,1490);c.lineTo(x,2024);c.stroke();}c.restore();
    // Fin platforms have small rivets along their outer rims, clear of combat.
    for(let i=0;i<D.hull.length;i++){
      const a=D.hull[i],b=D.hull[(i+1)%D.hull.length],length=Math.hypot(b.x-a.x,b.y-a.y);
      if(length>380)continue;
      for(let d=25;d<length;d+=50){const x=a.x+(b.x-a.x)*d/length,y=a.y+(b.y-a.y)*d/length;ellipse(c,x,y,2.2,2,'#77572e');ellipse(c,x-.5,y-.5,1,1,'#e5c282');}
    }
    // Contact shadows are cached and follow physical bases, not animation poses.
    for(const p of objects){if(p.water||p.overhead||!p.ground)continue;const f=p.ground;ellipse(c,f.x+f.w/2+7,f.y+f.h-2,Math.max(8,f.w*.54),Math.min(15,f.h*.43),'#173e3c30');}
  }
  async function prepare(){
    if(pending)return pending;
    pending=(async()=>{
      if(!D||!A||!source)throw new Error('Módulos do Baratie incompletos.');
      const response=await fetch(url('atlas.json'));if(!response.ok)throw new Error('Atlas original do Baratie indisponível.');atlas=await response.json();
      await Promise.all(Object.entries(atlas.sheets).map(async([key,file])=>{sheets[key]=await loadImage(file);}));
      for(const [kind,frame]of Object.entries(atlas.frames)){
        const [, ,w,h]=frame.rect,c=canvas(w,h);c.getContext('2d').drawImage(sheets[frame.sheet],...frame.rect,0,0,w,h);sprites[kind]=c;
      }
      objects=D.objects(source,atlas.frames);makeGround();status='ready';
    })().catch(e=>{error=e.message;status='failed';throw e;});return pending;
  }
  function sample(seconds,reduced){paused=!!reduced;ambientTime=clock.sample(Number.isFinite(seconds)?seconds:0,paused);return ambientTime;}
  function visible(p,extra=0){return !viewport||p.x+p.w+extra>=viewport.x&&p.y+p.h+extra>=viewport.y&&p.x-extra<=viewport.x+viewport.width&&p.y-extra<=viewport.y+viewport.height;}
  function clipSea(c){c.beginPath();c.rect(0,0,D.width,D.height);D.hull.forEach((p,i)=>i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y));c.closePath();c.clip('evenodd');}
  function waves(c,t,view){
    c.save();clipSea(c);c.lineCap='round';
    const left=Math.floor(view.x/119)*119-119,top=Math.floor(view.y/91)*91-91;
    for(let y=top;y<view.y+view.height+92;y+=91)for(let x=left;x<view.x+view.width+120;x+=119){
      const seed=Math.sin(x*.023+y*.037),xx=x+Math.sin(t*.25+seed*4)*17,yy=y+Math.cos(x*.035+y*.012)*26;
      if(!waterAt(xx,yy))continue;
      c.strokeStyle='rgba(175,242,233,'+(.07+.065*(1+Math.sin(t*1.4+seed*9)))+')';c.lineWidth=1.6;
      c.beginPath();c.moveTo(xx-23,yy);c.bezierCurveTo(xx-4,yy-5,xx+10,yy+4,xx+29,yy-1);c.stroke();
    }
    // Outward offset edges produce waves that travel toward, then recede from, the hull.
    for(let i=0;i<D.hull.length;i++){
      const a=D.hull[i],b=D.hull[(i+1)%D.hull.length],dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);if(len<18)continue;
      const mx=(a.x+b.x)/2,my=(a.y+b.y)/2;
      if(Math.max(a.x,b.x)<view.x-40||Math.max(a.y,b.y)<view.y-40||Math.min(a.x,b.x)>view.x+view.width+40||Math.min(a.y,b.y)>view.y+view.height+40)continue;
      let nx=dy/len,ny=-dx/len;if(D.inside(mx+nx*15,my+ny*15,D.hull)){nx=-nx;ny=-ny;}
      for(let wave=0;wave<2;wave++){
        const phase=t*.62+i*.27+wave*Math.PI,offset=14+15*(.5+.5*Math.sin(phase)),alpha=.1+.17*(.5+.5*Math.cos(phase));
        c.strokeStyle='rgba(208,255,235,'+alpha+')';c.lineWidth=2.2+wave*.7;c.beginPath();
        const parts=Math.max(2,Math.ceil(len/24));for(let k=0;k<=parts;k++){const q=k/parts,wobble=Math.sin(q*len*.037+t*.8+i)*2.1,x=a.x+dx*q+nx*(offset+wobble),y=a.y+dy*q+ny*(offset+wobble);k?c.lineTo(x,y):c.moveTo(x,y);}c.stroke();
      }
    }c.restore();
  }
  function ground(c,camera,w,h,seconds=0,reduced=false){
    if(status!=='ready')return false;
    const t=sample(seconds,reduced);viewport={x:camera.x,y:camera.y,width:camera.width||w,height:camera.height||h};drawn=0;
    const x=Math.max(0,Math.floor(viewport.x)),y=Math.max(0,Math.floor(viewport.y)),rw=Math.min(viewport.width+3,D.width-x),rh=Math.min(viewport.height+3,D.height-y);
    c.save();c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';if(rw>0&&rh>0)c.drawImage(terrain,x,y,rw,rh,x,y,rw,rh);waves(c,t,viewport);c.restore();return true;
  }
  function wall(c,p){
    for(const f of p.feet){
      const h=p.wallHeight||75,top=f.y-h,front=f.y+f.h;
      const im=sprites.panel;
      c.fillStyle='#263f352b';c.fillRect(f.x+4,front-6,f.w,10);
      if(p.rail&&f.w>70){
        const n=Math.max(1,Math.ceil(f.w/245)),width=f.w/n;
        for(let i=0;i<n;i++)c.drawImage(sprites.restaurant,8,219,340,70,f.x+i*width,top,width+1,front-top);
      }else if(f.w>70){
        const n=Math.max(1,Math.ceil(f.w/225)),width=f.w/n;
        for(let i=0;i<n;i++)c.drawImage(im,0,0,im.width,im.height,f.x+i*width-1,top,width+2,front-top);
      }else{
        // A narrow slice of the newly painted panel supplies real wood grain
        // and brass seams to the long side walls and room partition posts.
        c.drawImage(im,18,28,28,248,f.x,top,f.w,front-top);
        c.drawImage(im,0,0,im.width,29,f.x-3,top-2,f.w+6,12);
        c.drawImage(im,12,273,im.width-24,24,f.x-1,front-9,f.w+2,11);
      }
    }
  }
  function bollard(c,p){
    const g=p.ground,x=g.x+g.w/2,y=p.base,w=Math.max(20,g.w),h=Math.min(74,p.h);
    const im=sprites.mast;c.drawImage(im,110,315,103,170,x-w*.6,y-h,w*1.2,h);
    c.strokeStyle='#cfb37a';c.lineWidth=2;for(let j=0;j<3;j++){c.beginPath();c.ellipse(x,y-h*.52+j*3,w*.3,3,0,0,TAU);c.stroke();}
  }
  function prop(c,p,seconds=0,reduced=false){
    if(status!=='ready'||!visible(p,90))return false;
    const t=sample(seconds,reduced),im=sprites[p.kind];c.save();c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
    if(p.kind==='wall')wall(c,p);
    else if(p.kind==='bollard')bollard(c,p);
    else if(p.kind==='bench'){
      for(const f of p.feet){c.fillStyle='#65472e';c.fillRect(f.x,f.y-10,f.w,f.h+10);c.fillStyle=patterns.deck;c.fillRect(f.x-5,f.y-19,f.w+10,f.h);c.strokeStyle='#d4ae6e';c.lineWidth=3;c.strokeRect(f.x-5,f.y-19,f.w+10,f.h);}
    }else if(im){
      if(p.water){const pose=A.shipPose(t,p.id);c.translate(p.cx+pose.x,p.base+pose.y);c.rotate((p.rotation||0)+pose.rotation);c.translate(-p.cx,-p.base);}
      if(p.cloth)A.cloth(c,im,[0,0,im.width,im.height],p,t,{id:p.id,anchor:p.cloth,amplitude:p.amplitude||3});
      else if(p.foliage)A.foliage(c,im,[0,0,im.width,im.height],{...p,vegetation:true,wind:{amplitude:1.4,speed:.7}},t,false);
      else c.drawImage(im,p.x,p.y,p.w,p.h);
      const effects=atlas.frames[p.kind].effects;
      if(effects?.fire){
        const [fx,fy,fw,fh]=effects.opening;c.save();c.beginPath();c.rect(p.x+fx*p.w,p.y+fy*p.h,fw*p.w,fh*p.h);c.clip();
        A.fire(c,{x:p.x+effects.fire[0]*p.w,y:p.y+effects.fire[1]*p.h,w:p.w*.32,h:p.h*.23,seed:p.id,glow:false},t,false);c.restore();
      }
      if(effects?.light){const x=p.x+p.w*effects.light[0],y=p.y+p.h*effects.light[1],alpha=.08+.025*Math.sin(t*1.7+p.seed);
        const glow=c.createRadialGradient(x,y,1,x,y,28);glow.addColorStop(0,'rgba(255,223,136,'+alpha+')');glow.addColorStop(1,'#ffe38b00');c.fillStyle=glow;c.fillRect(x-28,y-28,56,56);}
    }
    c.restore();drawn++;return true;
  }
  function steam(c,p,t){
    const at=atlas.frames[p.kind]?.effects?.steam;if(!at)return;
    const x=p.x+p.w*at[0],y=p.y+p.h*at[1];c.save();
    for(let i=0;i<5;i++){const u=(t*.19+i/5)%1,xx=x+Math.sin(u*4+i)*8,yy=y-u*54;ellipse(c,xx,yy,5+u*8,4+u*7,'rgba(245,244,213,'+(.15*(1-u))+')');}c.restore();
  }
  function foreground(c,camera,w,h,seconds=0,reduced=false){
    if(status!=='ready')return;const t=sample(seconds,reduced);
    viewport={x:camera.x,y:camera.y,width:camera.width||w,height:camera.height||h};
    for(const p of objects){if(!visible(p,120))continue;const e=atlas.frames[p.kind]?.effects;
      if(e?.smoke)A.smoke(c,{x:p.x+p.w*e.smoke[0],y:p.y+p.h*e.smoke[1],w:28,h:100,seed:p.id},t,false);
      if(e?.steam)steam(c,p,t);
    }
    // Sparse gull silhouettes remain over water and outside fighting lanes.
    c.save();clipSea(c);c.strokeStyle='#eff5d8bb';c.lineWidth=2.8;c.lineCap='round';
    for(let i=0;i<4;i++){
      const x=190+((t*24+i*731)%2700),y=1640+Math.sin(t*.09+i*1.7)*240+i*65,wing=4+Math.sin(t*5+i)*3;
      if(x<viewport.x-20||x>viewport.x+viewport.width+20||y<viewport.y-20||y>viewport.y+viewport.height+20)continue;
      c.beginPath();c.moveTo(x-10,y-wing);c.quadraticCurveTo(x-4,y-8,x,y);c.quadraticCurveTo(x+4,y-8,x+10,y-wing);c.stroke();
    }c.restore();
  }
  root.MareBaratieLiving={prepare,state:()=>status,props:()=>objects,ground,prop,foreground,
    snapshot:()=>({state:status,error,objects:objects.length,physicalObjects:new Set(objects.map(p=>p.sourceId).filter(Boolean)).size,
      visibleObjects:drawn,ambientTime,paused,originalSheets:atlas?Object.keys(atlas.sheets).length:0,waterAt})};
  if(typeof module!=='undefined')module.exports=root.MareBaratieLiving;
})(globalThis);
