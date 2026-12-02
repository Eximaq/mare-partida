/* Kaizoku Idle — original Syrup objects and material ground, shared living-world motion. */
'use strict';
((root)=>{
 const D=root.MareSyrupModularData,T=root.MareSyrupModularTerrain,A=root.MareAmbientMotion,source=root.MareSyrupLayout?.source;
 const base=typeof document!=='undefined'?document.currentScript?.src:null;
 const assetPath='assets/syrup-village/modular-hd/',url=file=>base?new URL(assetPath+file,base).href:assetPath+file;
 const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=Math.max(1,Math.ceil(w));c.height=Math.max(1,Math.ceil(h));return c;};
 let status='loading',pending=null,error=null,surface=null,objects=[],frames={},sprites={},sheets={},clothParts={};
 let viewport=null,drawn=0,ambientTime=0,paused=false;const clock=A?.createClock();
 const localRect=im=>[0,0,im.width,im.height];
 const ellipse=(c,x,y,rx,ry,color)=>{c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fill();};
 function loadImage(file){return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(new Error('Recurso de Syrup indisponível: '+file));im.src=url(file);});}
 function time(seconds,reduced){paused=!!reduced;ambientTime=clock.sample(seconds,paused);return ambientTime;}
 function visible(p,pad=0){return !viewport||p.x+p.w+pad>=viewport.x&&p.y+p.h+pad>=viewport.y&&p.x-pad<=viewport.x+viewport.width&&p.y-pad<=viewport.y+viewport.height;}
 function sideWall(p){
  // Project a continuous railing along the unchanged diagonal side footing.
  // Vertical posts stay upright; the horizontal run recedes into the scene.
  const c=canvas(p.w,p.h),ctx=c.getContext('2d'),wall=sprites.estateWall;
  const west=p.sourceId.endsWith('west');
  const top=west?p.w*.8:p.w*.24,bottom=west?p.w*.31:p.w*.68,sw=wall.width*.66,sh=wall.height;
  ctx.beginPath();ctx.moveTo(top,76);ctx.lineTo(bottom,p.h-5);ctx.lineWidth=24;ctx.strokeStyle='#918c7b';ctx.stroke();
  ctx.lineWidth=18;ctx.strokeStyle='#d7ccb1';ctx.stroke();
  ctx.save();ctx.transform((bottom-top)/sw,(p.h-76)/sw,0,76/sh,top,0);
  ctx.drawImage(wall,wall.width*.17,0,sw,sh,0,0,sw,sh);ctx.restore();
  return c;
 }
 function shadows(){
  const ctx=surface.ground.getContext('2d'),silhouettes={};
  for(const p of objects){
   if(p.water)continue;
   if(p.ground){const f=p.ground;ellipse(ctx,f.x+f.w*.5+5,f.y+f.h-1,Math.max(5,f.w*.52),Math.max(3,Math.min(14,f.h*.25)),'#263c352b');}
   else if(p.foliage||p.vegetation)ellipse(ctx,p.cx+4,p.base+2,p.w*(p.foliage?.2:.29),p.foliage?9:3,'#29463622');
   if(p.foliage){
    if(!silhouettes[p.kind]){const im=sprites[p.kind],c=canvas(im.width,im.height),s=c.getContext('2d');s.drawImage(im,0,0);s.globalCompositeOperation='source-in';s.fillStyle='#254a33';s.fillRect(0,0,c.width,c.height);silhouettes[p.kind]=c;}
    ctx.save();ctx.globalAlpha=.1;ctx.translate(p.cx,p.base);ctx.transform(1,0,-.36,-.17,0,0);ctx.drawImage(silhouettes[p.kind],p.x-p.cx,p.y-p.base,p.w,p.h);ctx.restore();
   }
  }
 }
 async function prepare(){
  if(pending)return pending;
  pending=(async()=>{
   if(!D||!T||!A||!source)throw new Error('Módulos de Vila Syrup incompletos.');
   const response=await fetch(url('atlas.json'));if(!response.ok)throw new Error('Atlas de Vila Syrup indisponível.');
   const atlas=await response.json();frames=atlas.frames;
   await Promise.all(Object.entries(atlas.sheets).map(async([key,file])=>{sheets[key]=await loadImage(file);}));
   for(const [kind,frame]of Object.entries(frames)){
    const [x,y,w,h]=frame.rect,c=canvas(w,h),ctx=c.getContext('2d');
    ctx.drawImage(sheets[frame.sheet],x,y,w,h,0,0,w,h);sprites[kind]=c;
    if(frame.effects?.cloth){
     clothParts[kind]=frame.effects.cloth.map(rect=>{
      const [rx,ry,rw,rh]=rect,box=[Math.floor(rx*w),Math.floor(ry*h),Math.ceil(rw*w),Math.ceil(rh*h)],piece=canvas(box[2],box[3]);
      piece.getContext('2d').drawImage(c,...box,0,0,box[2],box[3]);ctx.clearRect(...box);return{image:piece,rect:box};
     });
    }
   }
   objects=D.objects(source);
   for(const p of objects){
    if(p.kind==='estateSideWall'){p.sprite=sideWall(p);p.frame={rect:localRect(p.sprite)};}
    else{p.sprite=sprites[p.kind];p.frame=frames[p.kind];}
    if(!p.sprite)throw new Error('Objeto sem arte: '+p.kind);
   }
   surface=T.build(source,sheets,canvas);shadows();status='ready';
  })().catch(e=>{status='failed';error=e.message;throw e;});return pending;
 }
 function clipOutside(c,loops){
  c.beginPath();c.rect(0,0,source.width,source.height);
  for(const points of loops){if(!points.length)continue;c.moveTo(...points[0]);for(const p of points.slice(1))c.lineTo(...p);c.closePath();}
  c.clip('evenodd');
 }
 function seaGlints(c,cam,t){
  c.save();c.lineCap='round';
  const x0=Math.floor(cam.x/109)*109-109,y0=Math.floor(cam.y/86)*86-86;
  for(let yy=y0;yy<cam.y+cam.height+86;yy+=86)for(let xx=x0;xx<cam.x+cam.width+109;xx+=109){
   const phase=Math.sin(xx*.026+yy*.041),x=xx+phase*29+Math.sin(t*.32+phase*5)*9,y=yy+Math.cos(xx*.021+yy*.017)*18;
   if(!surface.waterAt(x-24,y)||!surface.waterAt(x+30,y)||!surface.waterAt(x,y-4))continue;
   c.strokeStyle='rgba(226,255,238,'+(.1+.16*(.5+.5*Math.sin(t*1.05+phase*6)))+')';c.lineWidth=1.7;
   c.beginPath();c.moveTo(x-17,y);c.bezierCurveTo(x-6,y-3,x+9,y+2,x+24,y-1);c.stroke();
  }c.restore();
 }
 function ground(c,camera,w,h,seconds=0,reduced=false){
  if(status!=='ready')return false;
  const t=time(seconds,reduced);viewport={x:camera.x,y:camera.y,width:camera.width||w,height:camera.height||h};drawn=0;
  const x=Math.max(0,Math.floor(camera.x)),y=Math.max(0,Math.floor(camera.y)),rw=Math.min(source.width-x,Math.ceil(camera.x+viewport.width+2)-x),rh=Math.min(source.height-y,Math.ceil(camera.y+viewport.height+2)-y);
  c.save();c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';if(rw>0&&rh>0)c.drawImage(surface.ground,x,y,rw,rh,x,y,rw,rh);
  c.save();clipOutside(c,surface.geometry.land);clipOutside(c,surface.geometry.docks);
  seaGlints(c,viewport,t);A.sea(c,{segments:surface.shore,strength:.84},t,viewport,false);c.restore();c.restore();return true;
 }
 function prop(c,p,seconds=0,reduced=false){
  if(status!=='ready'||!visible(p,70))return false;
  const t=time(seconds,reduced),im=p.sprite||sprites[p.kind];if(!im)return false;
  c.save();c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
  if(p.water){const pose=A.shipPose(t,p.id);c.translate(p.cx+pose.x,p.base+pose.y);c.rotate(pose.rotation);c.translate(-p.cx,-p.base);}
  if(p.foliage||p.vegetation)A.foliage(c,im,localRect(im),p,t,false);
  else if(p.flip){c.translate(p.x+p.w,p.y);c.scale(-1,1);c.drawImage(im,0,0,p.w,p.h);}
  else c.drawImage(im,p.x,p.y,p.w,p.h);
  for(const piece of clothParts[p.kind]||[]){
   const [x,y,w,h]=piece.rect,sx=p.w/im.width,sy=p.h/im.height;
   A.cloth(c,piece.image,localRect(piece.image),{x:p.x+x*sx,y:p.y+y*sy,w:w*sx,h:h*sy},t,{id:p.id+':'+x,amplitude:2.8,anchor:'top'});
  }
  c.restore();drawn++;return true;
 }
 function foreground(c,camera,w,h,seconds=0,reduced=false){
  if(status!=='ready')return;
  const t=time(seconds,reduced),view={x:camera.x,y:camera.y,width:camera.width||w,height:camera.height||h};
  A.sand(c,surface.sandZones,t,view,false);
  for(const p of objects){
   if(!visible(p,110)||!p.frame.effects?.smoke)continue;
   const [u,v]=p.frame.effects.smoke;A.smoke(c,{x:p.x+u*p.w,y:p.y+v*p.h,w:31,h:80,seed:p.id},t,false);
  }
  // A few tiny leaves share the same breeze clock; no terrain or collision moves.
  c.save();
  for(const p of objects){
   if(!p.foliage||!visible(p,80)||p.seed%3!==0)continue;
   for(let i=0;i<2;i++){
    const phase=((t*.11+i*.47+(p.seed||0)*.19)%1+1)%1,x=p.cx-25+phase*90+Math.sin(t*1.5+i)*11,y=p.base-p.h*.55+phase*65;
    c.globalAlpha=Math.sin(phase*Math.PI)*.45;c.fillStyle=i?'#cfb25a':'#a9b85c';c.beginPath();c.ellipse(x,y,3.5,1.7,Math.sin(t+i),0,Math.PI*2);c.fill();
   }
  }c.restore();
 }
 root.MareSyrupModular={prepare,state:()=>status,props:()=>objects,ground,prop,foreground,
  snapshot:()=>({state:status,error,objects:objects.length,visibleObjects:drawn,physicalObjects:objects.filter(p=>p.sourceId).length,plants:objects.filter(p=>p.vegetation).length,trees:objects.filter(p=>p.foliage).length,sourceSheets:Object.keys(sheets).length,ambientTime,paused,world:{width:source?.width,height:source?.height}})};
 if(typeof module!=='undefined')module.exports=root.MareSyrupModular;
})(globalThis);
