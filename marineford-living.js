/* Kaizoku Idle — Marineford's original modular scenery, shared by six hunts
 * and the official weekly arena. Presentation never changes battle geometry. */
'use strict';
((root)=>{
 const D=root.MareMarinefordLivingData,T=root.MareMarinefordLivingTerrain,A=root.MareAmbientMotion;
 const source=root.MareMarinefordLayout?.source;
 const script=typeof document!=='undefined'?document.currentScript?.src:null;
 const assetPath='assets/marineford/living-headquarters/',url=file=>script?new URL(assetPath+file,script).href:assetPath+file;
 const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=Math.max(1,Math.ceil(w));c.height=Math.max(1,Math.ceil(h));return c;};
 const has=id=>!!source&&(id==='marineford'||/^marineford-0[1-6]$/.test(id));
 const rect=im=>[0,0,im.width,im.height];
 let status='loading',pending=null,error=null,surface=null,objects=[],frames={},sprites={},sheets={},cloth={};
 let viewport=null,drawn=0,ambientTime=0,paused=false;const clock=A?.createClock();
 function time(seconds,reduced){paused=!!reduced;ambientTime=clock.sample(seconds,paused);return ambientTime;}
 function visible(p,pad=0){return !viewport||p.x+p.w+pad>=viewport.x&&p.y+p.h+pad>=viewport.y&&p.x-pad<=viewport.x+viewport.width&&p.y-pad<=viewport.y+viewport.height;}
 function image(file){return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(new Error('Recurso de Marineford indisponível: '+file));im.src=url(file);});}
 function shadow(ctx,x,y,w,h){ctx.fillStyle='#172d3b29';ctx.beginPath();ctx.ellipse(x+w*.5+4,y+h-1,Math.max(5,w*.5),Math.max(3,Math.min(12,h*.2)),0,0,Math.PI*2);ctx.fill();}
 function prepareShadows(){
  const ctx=surface.ground.getContext('2d');
  for(const p of objects){
   if(p.water)continue;
   if(p.feet?.length){for(const f of p.feet)shadow(ctx,f.x,f.y,f.w,f.h);}
   else if(p.ground)shadow(ctx,p.ground.x,p.ground.y,p.ground.w,p.ground.h);
   else if(p.foliage||p.vegetation)shadow(ctx,p.cx-p.w*.18,p.base-6,p.w*.36,8);
  }
 }
 async function prepare(){
  if(pending)return pending;
  pending=(async()=>{
   if(!D||!T||!A||!source)throw new Error('Módulos de Marineford incompletos.');
   const response=await fetch(url('atlas.json'));if(!response.ok)throw new Error('Atlas de Marineford indisponível.');
   const atlas=await response.json();frames=atlas.frames;
   await Promise.all(Object.entries(atlas.sheets).map(async([key,file])=>{sheets[key]=await image(file);}));
   for(const [kind,frame]of Object.entries(frames)){
    const [x,y,w,h]=frame.rect,im=canvas(w,h),ctx=im.getContext('2d');
    ctx.drawImage(sheets[frame.sheet],x,y,w,h,0,0,w,h);sprites[kind]=im;
    cloth[kind]=(frame.effects?.cloth||[]).map(part=>{
     const [u,v,a,b]=part.rect,box=[Math.floor(u*w),Math.floor(v*h),Math.ceil(a*w),Math.ceil(b*h)];
     box[2]=Math.min(box[2],w-box[0]);box[3]=Math.min(box[3],h-box[1]);
     const piece=canvas(box[2],box[3]);piece.getContext('2d').drawImage(im,...box,0,0,box[2],box[3]);ctx.clearRect(...box);
     return {image:piece,box,anchor:part.anchor||'left'};
    });
   }
   objects=D.objects(source);
   for(const p of objects){p.sprite=sprites[p.kind];p.frame=frames[p.kind];if(!p.sprite)throw new Error('Objeto de Marineford sem arte: '+p.kind);}
   surface=T.build(source,sheets,canvas);prepareShadows();status='ready';
  })().catch(e=>{status='failed';error=e.message;throw e;});
  return pending;
 }
 function outside(ctx,loops){
  ctx.beginPath();ctx.rect(0,0,source.width,source.height);
  for(const loop of loops){if(!loop.length)continue;ctx.moveTo(...loop[0]);for(const p of loop.slice(1))ctx.lineTo(...p);ctx.closePath();}
  ctx.clip('evenodd');
 }
 function glints(ctx,cam,t){
  ctx.save();ctx.lineCap='round';
  for(let y=Math.floor(cam.y/91)*91-91;y<cam.y+cam.height+91;y+=91)for(let x=Math.floor(cam.x/117)*117-117;x<cam.x+cam.width+117;x+=117){
   const phase=Math.sin(x*.023+y*.031),xx=x+phase*31+Math.sin(t*.34+phase*4)*8,yy=y+Math.cos(x*.019+y*.016)*16;
   if(!surface.waterAt(xx-23,yy)||!surface.waterAt(xx+27,yy)||!surface.waterAt(xx,yy-5))continue;
   ctx.strokeStyle='rgba(215,244,250,'+(.09+.13*(.5+.5*Math.sin(t*1.12+phase*5)))+')';ctx.lineWidth=1.8;
   ctx.beginPath();ctx.moveTo(xx-18,yy);ctx.bezierCurveTo(xx-6,yy-3,xx+8,yy+2,xx+24,yy-1);ctx.stroke();
  }ctx.restore();
 }
 function ground(ctx,camera,w,h,seconds=0,reduced=false){
  if(status!=='ready')return false;
  const t=time(seconds,reduced);viewport={x:camera.x,y:camera.y,width:camera.width||w,height:camera.height||h};drawn=0;
  const x=Math.max(0,Math.floor(camera.x)),y=Math.max(0,Math.floor(camera.y));
  const rw=Math.min(source.width-x,Math.ceil(camera.x+viewport.width+2)-x),rh=Math.min(source.height-y,Math.ceil(camera.y+viewport.height+2)-y);
  ctx.save();ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
  if(rw>0&&rh>0)ctx.drawImage(surface.ground,x,y,rw,rh,x,y,rw,rh);
  ctx.save();outside(ctx,surface.geometry.land);if(surface.geometry.docks?.length)outside(ctx,surface.geometry.docks);
  glints(ctx,viewport,t);A.sea(ctx,{segments:surface.shore,strength:.72},t,viewport,false);ctx.restore();ctx.restore();return true;
 }
 function sprite(ctx,p,im){
  if(p.segments?.length){for(const s of p.segments)ctx.drawImage(im,s.x,s.y,s.w,s.h);}
  else if(p.flip){ctx.save();ctx.translate(p.x+p.w,p.y);ctx.scale(-1,1);ctx.drawImage(im,0,0,p.w,p.h);ctx.restore();}
  else ctx.drawImage(im,p.x,p.y,p.w,p.h);
 }
 function prop(ctx,p,seconds=0,reduced=false){
  if(status!=='ready'||!visible(p,90))return false;
  const t=time(seconds,reduced),im=p.sprite||sprites[p.kind];if(!im)return false;
  ctx.save();ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
  if(p.water){const pose=A.shipPose(t,p.id);ctx.translate(p.cx+pose.x,p.base+pose.y);ctx.rotate(pose.rotation);ctx.translate(-p.cx,-p.base);}
  if(p.foliage||p.vegetation)A.foliage(ctx,im,rect(im),p,t,false);else sprite(ctx,p,im);
  for(const part of cloth[p.kind]||[]){
   const [x,y,w,h]=part.box,sx=p.w/im.width,sy=p.h/im.height;
   A.cloth(ctx,part.image,rect(part.image),{x:p.x+x*sx,y:p.y+y*sy,w:w*sx,h:h*sy},t,{id:p.id+':cloth',amplitude:3,anchor:part.anchor});
  }
  const fire=p.frame?.effects?.fire;
  if(fire)A.fire(ctx,{x:p.x+fire.x*p.w,y:p.y+fire.y*p.h,w:fire.w*p.w,h:fire.h*p.h,seed:p.id,glow:true},t,false);
  ctx.restore();drawn++;return true;
 }
 function foreground(ctx,camera,w,h,seconds=0,reduced=false){
  if(status!=='ready')return;
  const t=time(seconds,reduced),view={x:camera.x,y:camera.y,width:camera.width||w,height:camera.height||h};
  A.sand(ctx,surface.dustZones||surface.sandZones||[],t,view,false);
  for(const p of objects){
   const fire=p.frame?.effects?.fire;if(!fire||!visible(p,150))continue;
   A.smoke(ctx,{x:p.x+fire.x*p.w,y:p.y+fire.y*p.h-fire.h*p.h,w:18,h:80,seed:p.id},t,false);
  }
 }
 root.MareMarinefordLiving={has,prepare,state:()=>status,props:()=>objects,ground,prop,foreground,
  snapshot:()=>({state:status,error,objects:objects.length,visibleObjects:drawn,physicalObjects:objects.filter(p=>p.sourceId).length,
   ships:objects.filter(p=>p.water).length,plants:objects.filter(p=>p.foliage||p.vegetation).length,sourceSheets:Object.keys(sheets).length,ambientTime,paused,
   world:{width:source?.width,height:source?.height},destinations:['marineford','marineford-01','marineford-02','marineford-03','marineford-04','marineford-05','marineford-06']})};
 if(typeof module!=='undefined')module.exports=root.MareMarinefordLiving;
})(globalThis);
