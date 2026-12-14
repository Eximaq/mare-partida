/* Actual Good Valley world layers. Players, movement and combat remain in game.js. */
'use strict';
((root)=>{
  const D=root.MareGoodValleyData,T=root.MareGoodValleyTerrain,A=root.MareAmbientMotion,TAU=Math.PI*2;
  const script=typeof document!=='undefined'?document.currentScript?.src:null;
  const resource=file=>script?new URL(file,script).href:file;
  const make=(w,h)=>{const c=document.createElement('canvas');c.width=Math.ceil(w);c.height=Math.ceil(h);return c;};
  let status='loading',pending=null,error=null,surface=null,objects=[],viewport=null,visibleObjects=0;
  const sprites={},cloth={},frames={};let clock=A?.createClock(),ambientTime=0,paused=false;
  function image(file){return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(new Error('Good Valley: não foi possível carregar '+file));im.src=resource(file);});}
  function oval(c,x,y,rx,ry,color){c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);c.fill();}
  function createBanner(faction,emblem){
    const c=make(144,208),x=c.getContext('2d');
    oval(x,28,202,24,5,'#3243384d');
    x.fillStyle='#8a7961';x.beginPath();x.moveTo(11,195);x.lineTo(42,195);x.lineTo(48,202);x.lineTo(7,202);x.closePath();x.fill();
    const wood=x.createLinearGradient(22,0,31,0);wood.addColorStop(0,'#684a32');wood.addColorStop(.4,'#bc925e');wood.addColorStop(.7,'#d2b17a');wood.addColorStop(1,'#795b3b');
    x.fillStyle=wood;x.fillRect(23,8,8,191);x.fillStyle='#b5a06b';x.fillRect(20,14,14,5);x.fillRect(21,97,12,4);
    oval(x,27,7,5,6,'#d6bb79');
    const banner=make(107,79),b=banner.getContext('2d'),color=D.factions[faction]?.color||'#777';
    const grad=b.createLinearGradient(0,0,107,79);grad.addColorStop(0,color);grad.addColorStop(1,faction==='government'?'#bdbca8':'#253b3c');
    b.beginPath();b.moveTo(1,1);b.lineTo(106,5);b.lineTo(97,69);b.lineTo(12,78);b.lineTo(1,73);b.closePath();b.fillStyle=grad;b.fill();b.lineWidth=2;b.strokeStyle='#d3b779b3';b.stroke();
    b.strokeStyle='#fff5d526';b.lineWidth=1;b.beginPath();b.moveTo(10,5);b.lineTo(21,72);b.moveTo(91,8);b.lineTo(81,68);b.stroke();
    const reversed=make(107,79),rb=reversed.getContext('2d');rb.drawImage(banner,0,0);
    if(emblem){b.drawImage(emblem,31,14,48,48);rb.save();rb.translate(79,14);rb.scale(-1,1);rb.drawImage(emblem,0,0,48,48);rb.restore();}
    sprites['banner-'+faction]=c;frames['banner-'+faction]={rect:[0,0,144,208],pivotNormalized:[28/144,1]};cloth[faction]={image:banner,reversed,rect:[0,0,107,79],destination:{x:30,y:21,w:107,h:79}};
  }
  async function prepare(){
    if(pending)return pending;
    pending=(async()=>{
      if(!D||!T||!A)throw new Error('Módulos de Good Valley incompletos.');
      const [response,materialResponse]=await Promise.all([fetch(resource('assets/good-valley/atlas.json')),fetch(resource('assets/good-valley/materials.json'))]);
      if(!response.ok||!materialResponse.ok)throw new Error('Atlas de Good Valley indisponível.');
      const atlas=await response.json(),materialData=await materialResponse.json(),sheets={};
      const [materials,emblems,valleyMaterials]=await Promise.all([
        image('assets/lobby-harbor-hd/shared/dawn-materials-v3.png'),
        Promise.all(D.bases.map(async b=>[b.id,await image('assets/ui/faction-emblems/'+b.id+'.webp')])).then(Object.fromEntries),
        image('assets/good-valley/'+materialData.image),
        ...Object.entries(atlas.sheets).map(async([key,file])=>{sheets[key]=await image('assets/good-valley/'+file);})
      ]);
      for(const [kind,frame]of Object.entries(atlas.frames)){
        const [sx,sy,sw,sh]=frame.rect,source=sheets[frame.sheet];
        if(!source||sw<=0||sh<=0||sx<0||sy<0||sx+sw>source.width||sy+sh>source.height)throw new Error('Recorte inválido em Good Valley: '+kind);
        const sprite=make(sw,sh);sprite.getContext('2d').drawImage(source,sx,sy,sw,sh,0,0,sw,sh);sprites[kind]=sprite;frames[kind]=frame;
      }
      for(const base of D.bases)createBanner(base.id,emblems[base.id]);
      objects=D.props.map(source=>{
        const p={...source},kind=p.kind==='factionBanner'?'banner-'+p.faction:p.kind,frame=frames[kind];
        if(!frame)throw new Error('Objeto sem arte em Good Valley: '+p.kind);
        const pivot=frame.pivotNormalized||[.5,1];
        p.bannerReversed=p.kind==='factionBanner'&&D.factions[p.faction].spawn.x>D.width/2;
        if(p.bannerReversed)p.flip=true;
        p.x=p.cx-p.w*(p.flip?1-pivot[0]:pivot[0]);p.y=p.base-p.h*pivot[1];p.frame=frame;p.spriteKind=kind;
        if(p.kind==='palm'||p.kind==='tropicalTree')p.wind={amplitude:2.6,speed:.95};return p;
      });
      surface=T.build(D,{materials,emblems,valleyMaterials,materialData},make);status='ready';
    })().catch(e=>{status='failed';error=e.message;throw e;});return pending;
  }
  function time(seconds,reduced){paused=!!reduced||!!document.hidden;ambientTime=clock.sample(seconds,paused);return ambientTime;}
  function visible(p,pad=0){return !viewport||p.x+p.w+pad>=viewport.x&&p.y+p.h+pad>=viewport.y&&p.x-pad<=viewport.x+viewport.width&&p.y-pad<=viewport.y+viewport.height;}
  function waterLight(c,cam,t){
    c.save();c.lineCap='round';c.lineWidth=1.7;
    for(let yy=Math.floor(cam.y/91)*91-91;yy<cam.y+cam.height+91;yy+=91)for(let xx=Math.floor(cam.x/115)*115-115;xx<cam.x+cam.width+115;xx+=115){
      const phase=Math.sin(xx*.017+yy*.032),x=xx+phase*30+Math.sin(t*.32+phase*5)*8,y=yy+Math.cos(xx*.013)*17;
      if(!surface.waterAt(x-26,y)||!surface.waterAt(x+37,y))continue;
      const alpha=.07+.1*(.5+.5*Math.sin(t*.85+phase*7));c.strokeStyle='rgba(215,248,230,'+alpha+')';
      c.beginPath();c.moveTo(x-17,y);c.bezierCurveTo(x-4,y-4,x+10,y+3,x+25,y-1);c.stroke();
    }c.restore();
  }
  function ground(c,camera,w,h,seconds=0,reduced=false){
    if(status!=='ready')return false;
    const t=time(seconds,reduced);viewport={x:camera.x,y:camera.y,width:camera.width||w,height:camera.height||h};visibleObjects=0;
    const x=Math.max(0,Math.floor(viewport.x)),y=Math.max(0,Math.floor(viewport.y)),rw=Math.min(viewport.width+3,D.width-x),rh=Math.min(viewport.height+3,D.height-y);
    c.save();c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
    if(rw>0&&rh>0)c.drawImage(surface.ground,x,y,rw,rh,x,y,rw,rh);
    // All ocean motion is explicitly clipped outside authored dry land.
    c.save();c.beginPath();c.rect(0,0,D.width,D.height);c.moveTo(...D.layout.land[0]);for(const point of D.layout.land.slice(1))c.lineTo(...point);c.closePath();c.clip('evenodd');
    waterLight(c,viewport,t);A.sea(c,{segments:surface.shore,strength:.85},t,viewport,false);c.restore();c.restore();return true;
  }
  function prop(c,p,seconds=0,reduced=false){
    if(status!=='ready'||!visible(p,90))return false;
    const t=time(seconds,reduced),im=sprites[p.spriteKind||p.kind];if(!im)return false;
    c.save();c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
    if(p.wind){A.foliage(c,im,[0,0,im.width,im.height],p,t,false);}
    else if(p.flip){c.translate(p.x+p.w,p.y);c.scale(-1,1);c.drawImage(im,0,0,p.w,p.h);}
    else c.drawImage(im,p.x,p.y,p.w,p.h);
    c.restore();
    if(p.kind==='factionBanner'){
      const f=cloth[p.faction],r=p.frame.rect,sx=p.w/r[2],sy=p.h/r[3],d=f.destination;
      c.save();
      if(p.bannerReversed){c.translate(p.x+p.w,p.y);c.scale(-1,1);}
      const x=p.bannerReversed?0:p.x,y=p.bannerReversed?0:p.y;
      A.cloth(c,p.bannerReversed?f.reversed:f.image,f.rect,{x:x+d.x*sx,y:y+d.y*sy,w:d.w*sx,h:d.h*sy},t,{id:p.id,amplitude:3,anchor:'left'});
      c.restore();
    }
    if(p.kind==='brazier'){
      const point=p.frame.effects.fire,r=p.frame.rect,x=p.x+point[0]*p.w/r[2],y=p.y+point[1]*p.h/r[3];
      A.fire(c,{x,y,w:Math.max(16,p.w*.41),h:Math.max(27,p.h*.37),seed:p.id},t,false);
    }
    visibleObjects++;return true;
  }
  function foreground(c,camera,w,h,seconds=0,reduced=false){
    if(status!=='ready')return false;const t=time(seconds,reduced);
    for(const p of objects)if(p.kind==='brazier'&&visible(p,80)){
      const point=p.frame.effects.fire,r=p.frame.rect;
      A.smoke(c,{x:p.x+point[0]*p.w/r[2],y:p.y+point[1]*p.h/r[3]-p.h*.38,w:25,h:80,seed:p.id},t,false);
    }
    // A handful of distant birds stay over the shoreline; never over the battle center.
    for(let i=0;i<4;i++){
      const x=250+((t*18+i*877)%3300),y=95+Math.sin(t*.14+i)*42;
      if(x<camera.x-40||x>camera.x+(camera.width||w)+40||y<camera.y-25||y>camera.y+(camera.height||h)+25)continue;
      const flap=Math.sin(t*4.4+i)*3;c.save();c.strokeStyle='#e4eed9b8';c.lineWidth=2;c.beginPath();c.moveTo(x-7,y+flap);c.quadraticCurveTo(x-3,y-3,x,y);c.quadraticCurveTo(x+3,y-3,x+7,y+flap);c.stroke();c.restore();
    }return true;
  }
  const api={prepare,state:()=>status,props:()=>objects,ground,prop,foreground,has:id=>id==='good-valley',
    snapshot:()=>({state:status,error,objects:objects.length,visibleObjects,ambientTime,paused,world:{width:D?.width,height:D?.height}})};
  root.MareGoodValley=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
