/* Kaizoku Idle: independent HD harbor layers using the existing authoritative lobby. */
'use strict';
((root)=>{
  const D=root.MareLobbyHarborData,A=root.MareAmbientMotion,T=root.MareLobbyHarborTerrain;
  const source=root.MareMapExportData?.lobby;
  const base=typeof document!=='undefined'?document.currentScript?.src:null;
  const assetPath='assets/lobby-harbor-hd/';
  const url=file=>base?new URL(assetPath+file,base).href:assetPath+file;
  const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=Math.ceil(w);c.height=Math.ceil(h);return c;};
  let status='loading',pending=null,error=null,surface=null,objects=[],frames={},sheets={},sprites={},clothParts={};
  let viewport=null,drawn=0,clock=A?.createClock(),ambientTime=0,paused=false;
  // The replacement contains real sea across the full finite world. This is
  // presentation coverage only; the authoritative walk mask remains untouched.
  const map=root.MareWorld?.maps?.lobby;
  if(map)map.visualCoverage={width:source.width,height:source.height,tile:16,version:3};
  const localRect=p=>[0,0,p.width,p.height];
  function ellipse(c,x,y,w,h,color){c.fillStyle=color;c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);c.fill();}
  function image(file){return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(new Error('Falha no recurso do porto: '+file));im.src=url(file);});}
  function drawCached(c,kind,x,y,w,h){const im=sprites[kind];if(im)c.drawImage(im,x,y,w,h);}
  function buildComposites(){
    const make=(name,w,h,draw)=>{const c=canvas(w,h),ctx=c.getContext('2d');ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';draw(ctx);sprites[name]=c;frames[name]={rect:[0,0,w,h],pivotNormalized:[.5,.995]};};
    // The retained mast footprint is wider than its pole. Give it a visible
    // stone footing, using the anchor's existing stonework at the same scale.
    const mast=sprites.mast,mastFrame=frames.mast,mastCanvas=canvas(400,481),mc=mastCanvas.getContext('2d');
    mc.drawImage(sprites.anchor,0,408,327,75,36,404,218,75);mc.drawImage(mast,104,0);
    sprites.mast=mastCanvas;frames.mast={...mastFrame,rect:[0,0,400,481],pivotNormalized:[145/400,mastFrame.pivotNormalized[1]]};
    clothParts.mast.rect[0]+=104;
    make('treeGroup',600,410,c=>{
      drawCached(c,'treeC',370,55,195,340);drawCached(c,'treeB',5,60,250,340);drawCached(c,'treeA',160,0,280,395);
      c.fillStyle='#927348';c.fillRect(15,375,570,31);c.fillStyle='#d2b881';c.fillRect(12,370,576,8);c.strokeStyle='#6c5439';c.lineWidth=3;c.strokeRect(15,375,570,31);
    });
    make('pottedPlant',100,145,c=>{
      c.strokeStyle='#765737';c.lineWidth=6;c.beginPath();c.moveTo(50,120);c.quadraticCurveTo(40,80,53,49);c.stroke();
      drawCached(c,'broadleaf',0,2,100,91);c.fillStyle='#a96643';c.beginPath();c.moveTo(30,108);c.lineTo(70,108);c.lineTo(65,143);c.lineTo(36,143);c.closePath();c.fill();c.fillStyle='#d39562';c.fillRect(27,105,46,9);c.fillStyle='#744b35';c.fillRect(35,140,31,3);
    });
    make('barrel',110,126,c=>drawCached(c,'supplies',0,0,110,126));
    make('marketCrates',155,118,c=>drawCached(c,'fishing',0,6,155,112));
    make('chartTable',170,118,c=>{
      c.fillStyle='#775435';c.fillRect(22,79,12,38);c.fillRect(135,79,12,38);c.fillStyle='#aa7c49';c.fillRect(10,42,152,47);c.fillStyle='#ddbb72';c.fillRect(13,40,146,8);c.fillStyle='#e4d3a3';c.beginPath();c.moveTo(25,28);c.lineTo(141,29);c.lineTo(151,71);c.lineTo(18,71);c.closePath();c.fill();c.strokeStyle='#8e9a74';c.lineWidth=2;c.beginPath();c.moveTo(40,38);c.bezierCurveTo(90,72,76,27,132,58);c.stroke();ellipse(c,113,50,9,6,'#ae6948');
    });
    make('rope',100,68,c=>{
      c.lineWidth=6;for(let i=0;i<5;i++){c.strokeStyle=i%2?'#bea36d':'#9f8052';c.beginPath();c.ellipse(50,43,41-i*6,19-i*2.7,0,0,Math.PI*2);c.stroke();}c.strokeStyle='#c8ae76';c.beginPath();c.moveTo(85,42);c.bezierCurveTo(95,65,76,62,94,64);c.stroke();
    });
    make('buoy',68,132,c=>{
      ellipse(c,34,115,30,14,'#a54537');ellipse(c,34,105,29,15,'#d16e4e');c.fillStyle='#e9d7a7';c.fillRect(11,99,46,10);c.fillStyle='#674a35';c.fillRect(31,28,6,74);c.strokeStyle='#554736';c.lineWidth=3;c.beginPath();c.moveTo(17,98);c.lineTo(25,50);c.lineTo(42,50);c.lineTo(52,98);c.stroke();ellipse(c,34,42,9,12,'#f2ca70');c.fillStyle='#77502d';c.fillRect(23,30,22,5);
    });
  }
  function shadowGround(){
    const c=surface.ground.getContext('2d'),shadows={};
    for(const p of objects){
      if(p.water)continue;
      if(p.ground){
        const g=p.ground,x=g.x+g.w/2,y=g.y+g.h-2;
        ellipse(c,x+6,y+4,Math.max(7,g.w*.56),Math.max(3,Math.min(15,g.h*.35)),'#29453120');
      }else if(p.vegetation)ellipse(c,p.cx,p.base-1,p.w*.28,3,'#33503212');
      if(!p.vegetation&&p.h>100){
        if(!shadows[p.kind]){
          const im=sprites[p.kind],silhouette=canvas(im.width,im.height),s=silhouette.getContext('2d');
          s.drawImage(im,0,0);s.globalCompositeOperation='source-in';s.fillStyle='#293f34';s.fillRect(0,0,im.width,im.height);shadows[p.kind]=silhouette;
        }
        c.save();c.globalAlpha=.13;c.translate(p.cx,p.base);c.transform(1,0,-.28,-.17,0,0);
        c.drawImage(shadows[p.kind],p.x-p.cx,p.y-p.base,p.w,p.h);c.restore();
      }
    }
  }
  async function prepare(){
    if(pending)return pending;
    pending=(async()=>{
      if(!D||!A||!T||!source)throw new Error('Módulos do porto incompletos.');
      const response=await fetch(url('atlas.json'));if(!response.ok)throw new Error('Atlas do porto indisponível.');
      const atlas=await response.json();frames={...D.sharedFrames,...atlas.frames};
      const files={...D.sharedSheets,...atlas.sheets};
      await Promise.all(Object.entries(files).map(async([key,file])=>{sheets[key]=await image(file);}));
      for(const [kind,f]of Object.entries(frames)){
        const [sx,sy,sw,sh]=f.rect,c=canvas(sw,sh);c.getContext('2d').drawImage(sheets[f.sheet],sx,sy,sw,sh,0,0,sw,sh);sprites[kind]=c;
        if(f.effects?.flag){
          const [x,y,w,h]=f.effects.flag,cloth=canvas(w,h);cloth.getContext('2d').drawImage(c,x,y,w,h,0,0,w,h);c.getContext('2d').clearRect(x,y,w,h);clothParts[kind]={image:cloth,rect:[x,y,w,h]};
        }
      }
      buildComposites();objects=D.objects(source);
      for(const p of objects){const f=frames[p.kind],pivot=f.pivotNormalized||[.5,1];p.x=p.cx-p.w*pivot[0];p.y=p.base-p.h*pivot[1];p.frame=f;}
      surface=T.build(source,sheets,canvas);shadowGround();status='ready';
    })().catch(e=>{status='failed';error=e.message;throw e;});return pending;
  }
  function visible(p,extra=0){return !viewport||p.x+p.w+extra>=viewport.x&&p.y+p.h+extra>=viewport.y&&p.x-extra<=viewport.x+viewport.width&&p.y-extra<=viewport.y+viewport.height;}
  function time(seconds,reduced){paused=!!reduced;ambientTime=clock.sample(seconds,paused);return ambientTime;}
  function seaGlints(c,cam,t){
    c.save();c.lineCap='round';
    const x0=Math.floor(cam.x/112)*112-112,y0=Math.floor(cam.y/94)*94-94;
    for(let yy=y0;yy<cam.y+cam.height+94;yy+=94)for(let xx=x0;xx<cam.x+cam.width+112;xx+=112){
      const phase=Math.sin(xx*.044+yy*.031),x=xx+phase*34+Math.sin(t*.28+phase*5)*7,y=yy+Math.cos(xx*.021+yy*.015)*22;
      if(!surface.waterAt(x,y)||!surface.waterAt(x-25,y)||!surface.waterAt(x+34,y))continue;
      const alpha=.08+.1*(.5+.5*Math.sin(t*.95+phase*6));c.strokeStyle='rgba(203,245,228,'+alpha+')';c.lineWidth=1.5;
      c.beginPath();c.moveTo(x-15,y);c.bezierCurveTo(x-4,y-4,x+8,y+3,x+22,y-1);c.stroke();
    }c.restore();
  }
  function ground(c,camera,w,h,seconds=0,reduced=false){
    if(status!=='ready')return false;
    const t=time(seconds,reduced);viewport={x:camera.x,y:camera.y,width:camera.width||w,height:camera.height||h};drawn=0;
    const x=Math.max(0,Math.floor(viewport.x)),y=Math.max(0,Math.floor(viewport.y)),rw=Math.min(viewport.width+3,source.width-x),rh=Math.min(viewport.height+3,source.height-y);
    c.save();c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';if(rw>0&&rh>0)c.drawImage(surface.ground,x,y,rw,rh,x,y,rw,rh);seaGlints(c,viewport,t);
    c.save();c.beginPath();c.rect(0,0,source.width,source.height);for(const loop of [...surface.geometry.land,...surface.geometry.docks]){if(!loop.length)continue;c.moveTo(...loop[0]);for(const p of loop.slice(1))c.lineTo(...p);c.closePath();}c.clip('evenodd');
    A.sea(c,{segments:surface.shore,strength:.9},t,viewport,false);c.restore();c.restore();return true;
  }
  function mapped(p,point){const f=p.frame.rect;return {x:p.x+point[0]/f[2]*p.w,y:p.y+point[1]/f[3]*p.h};}
  function drawFire(c,p,t){
    const e=p.frame.effects;if(!e?.fire||!e.fireOpening)return;
    const at=mapped(p,e.fire),box=e.fireOpening,scaleX=p.w/p.frame.rect[2],scaleY=p.h/p.frame.rect[3];
    const h=p.kind==='brazier'?Math.max(19,p.h*.55):box[3]*scaleY;
    if(p.kind==='forge'){c.save();c.beginPath();c.rect(p.x+box[0]*scaleX,p.y+box[1]*scaleY,box[2]*scaleX,box[3]*scaleY+1);c.clip();}
    A.fire(c,{x:at.x,y:at.y,w:box[2]*scaleX*.83,h,seed:p.id},t,false);
    if(p.kind==='forge')c.restore();
  }
  function prop(c,p,seconds=0,reduced=false){
    if(status!=='ready'||!visible(p,80))return false;
    const t=time(seconds,reduced),im=sprites[p.kind];if(!im)return false;
    c.save();c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
    if(p.water){
      const pose=A.shipPose(t,p.id),anchor={x:p.cx,y:p.base};c.translate(anchor.x+pose.x,anchor.y+pose.y);c.rotate(pose.rotation);c.translate(-anchor.x,-anchor.y);
      if(/Ship$/.test(p.kind)){
        // Affine sail/mast motion shares the ship's anchored lower hull.
        A.foliage(c,im,localRect(im),{...p,wind:{amplitude:1.6,speed:.86}},t,false);
      }else c.drawImage(im,p.x,p.y,p.w,p.h);
    }else if(p.foliage||p.vegetation)A.foliage(c,im,localRect(im),p,t,false);
    else c.drawImage(im,p.x,p.y,p.w,p.h);
    const cloth=clothParts[p.kind];
    if(cloth){
      const [x,y,w,h]=cloth.rect,sx=p.w/im.width,sy=p.h/im.height;c.save();
      if(/Ship$/.test(p.kind)){
        const shift=A.foliageOffset({...p,wind:{amplitude:1.6,speed:.86}},0,t),hinge=(p.base-p.y)*.85;
        c.translate(p.x,p.y);c.transform(1,0,-shift/hinge,1,shift,0);c.translate(-p.x,-p.y);
      }
      A.cloth(c,cloth.image,localRect(cloth.image),{x:p.x+x*sx,y:p.y+y*sy,w:w*sx,h:h*sy},t,{id:p.id,amplitude:p.water?1.8:3,anchor:'left'});c.restore();
    }
    drawFire(c,p,t);
    if(p.kind==='lighthouse'){
      const at=mapped(p,p.frame.effects.lantern),alpha=.09+.035*Math.sin(t*.65);const glow=c.createRadialGradient(at.x,at.y,1,at.x,at.y,30);glow.addColorStop(0,'rgba(255,231,151,'+alpha+')');glow.addColorStop(1,'rgba(255,231,151,0)');c.fillStyle=glow;c.fillRect(at.x-30,at.y-30,60,60);
    }
    if(p.kind==='lamp'){
      const x=p.x+p.w*.75,y=p.y+p.h*.3;ellipse(c,x,y,5,8,'rgba(255,219,137,'+(.14+.035*Math.sin(t*2+p.seed))+')');
    }
    c.restore();drawn++;return true;
  }
  function foreground(c,camera,w,h,seconds=0,reduced=false){
    if(status!=='ready')return;
    const t=time(seconds,reduced),view={x:camera.x,y:camera.y,width:camera.width||w,height:camera.height||h};
    A.sand(c,surface.sandZones,t,view,false);
    for(const p of objects){if(!visible(p,100)||!p.frame.effects?.smoke)continue;const at=mapped(p,p.frame.effects.smoke);A.smoke(c,{...at,w:37,h:84,seed:p.id},t,false);}
  }
  root.MareLobbyHarbor={prepare,state:()=>status,props:()=>objects,ground,prop,foreground,
    snapshot:()=>({state:status,error,objects:objects.length,visibleObjects:drawn,physicalObjects:objects.filter(p=>p.sourceId).length,plants:objects.filter(p=>p.vegetation&&!p.sourceId).length,ambientTime,paused})};
  if(typeof module!=='undefined')module.exports=root.MareLobbyHarbor;
})(globalThis);
