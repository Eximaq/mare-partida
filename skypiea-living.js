/* Original modular Skypiea. Artwork and ambient motion never own gameplay state. */
'use strict';
((root)=>{
  const D=root.MareSkypieaLivingData,A=root.MareAmbientMotion,source=root.MareSkypieaData;
  const script=typeof document!=='undefined'?document.currentScript?.src:null;
  const directory='assets/skypiea/living-sky/',url=file=>script?new URL(directory+file,script).href:directory+file;
  const TAU=Math.PI*2,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const surface=(w,h)=>{const c=document.createElement('canvas');c.width=Math.ceil(w);c.height=Math.ceil(h);return c;};
  let status='loading',pending=null,error=null,atlas=null,terrain=null,seaTexture=null,geo=null,objects=[],sheets={};
  let viewport=null,drawn=0,ambientTime=0,paused=false;const clock=A?.createClock();
  function loadImage(file){return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);
    im.onerror=()=>reject(new Error('Recurso original de Skypiea indisponível: '+file));im.src=url(file);});}
  async function freezeSurface(c){
    if(typeof root.createImageBitmap==='function'){const im=await root.createImageBitmap(c);c.width=1;c.height=1;return im;}
    return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>{c.width=1;c.height=1;resolve(im);};
      im.onerror=()=>reject(new Error('Falha no cache de Skypiea.'));im.src=c.toDataURL('image/png');});
  }
  function path(c,polygons,dy=0,begin=true){if(begin)c.beginPath();for(const points of polygons){
    for(let i=0;i<points.length;i++){const p=points[i];if(i)c.lineTo(p.x,p.y+dy);else c.moveTo(p.x,p.y+dy);}c.closePath();}}
  function softPath(c,points,radius=90){
    c.beginPath();for(let i=0;i<points.length;i++){
      const p=points[i],a=points[(i+points.length-1)%points.length],b=points[(i+1)%points.length];
      const da=Math.hypot(a[0]-p[0],a[1]-p[1]),db=Math.hypot(b[0]-p[0],b[1]-p[1]),r=Math.min(radius,da*.4,db*.4);
      const x=p[0]+(a[0]-p[0])*r/da,y=p[1]+(a[1]-p[1])*r/da;
      if(i)c.lineTo(x,y);else c.moveTo(x,y);
      c.quadraticCurveTo(p[0],p[1],p[0]+(b[0]-p[0])*r/db,p[1]+(b[1]-p[1])*r/db);
    }c.closePath();
  }
  function ellipse(c,x,y,rx,ry,fill){c.fillStyle=fill;c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);c.fill();}
  function visible(p,pad=0){return !viewport||p.x+p.w+pad>=viewport.x&&p.y+p.h+pad>=viewport.y&&p.x-pad<=viewport.x+viewport.width&&p.y-pad<=viewport.y+viewport.height;}
  function sprite(c,kind,x,y,w,h,flip=false){const f=atlas.frames[kind];if(!f)return;
    if(flip){c.save();c.translate(x+w,y);c.scale(-1,1);c.drawImage(sheets[f.sheet],...f.rect,0,0,w,h);c.restore();}
    else c.drawImage(sheets[f.sheet],...f.rect,x,y,w,h);
  }
  function material(kind,size){const c=surface(size*2,size*2),g=c.getContext('2d'),rect=atlas.materials[kind];
    // Mirror at seams; the PNG originals remain unmodified and separately editable.
    for(let yy=0;yy<2;yy++)for(let xx=0;xx<2;xx++){g.save();g.translate(xx?size*2:0,yy?size*2:0);g.scale(xx?-1:1,yy?-1:1);g.drawImage(sheets.materials,...rect,0,0,size,size);g.restore();}return c;
  }
  function clipWater(c){
    // Repeated intersections subtract the UNION, not the XOR of overlapping shores.
    for(const dy of [0,54,110,166])for(const polygon of geo.floor){c.beginPath();c.rect(0,0,D.width,D.height);path(c,[polygon],dy,false);c.clip('evenodd');}
  }
  function makeGround(){
    const layer=surface(D.width,D.height),c=layer.getContext('2d'),patterns={};
    for(const [key,size]of Object.entries({cloud:490,earth:440,stone:470}))patterns[key]=c.createPattern(material(key,size),'repeat');
    // Cached cloud cliffs make a firm ledge; drifting vapor is drawn underneath it.
    path(c,geo.floor,132);c.fillStyle='#7197b238';c.fill();
    for(const [dy,color]of [[120,'#b4ccd9'],[95,'#c6d8e2'],[70,'#d4e1e8'],[40,'#e0e7ec']]){
      path(c,geo.floor,dy);c.fillStyle=color;c.fill();c.strokeStyle=color;c.lineJoin='round';c.lineWidth=45;c.stroke();
    }
    for(const s of geo.shore){const w=205+Math.sin(s.seed)*33;
      sprite(c,'cloudTuft',s.x+s.nx*16-w/2,s.y+65+Math.cos(s.seed)*13,w,104+Math.sin(s.seed*.7)*10);
    }
    // Outlying houses, trees and ruins rest on small cloud ledges outside navigation.
    for(const p of objects){if(p.sourceId||p.w<145||p.bob||p.swing||geo.floorAt(p.x+p.w/2,p.base))continue;
      sprite(c,'cloudTuft',p.x-35,p.base-24,p.w+70,112);}
    c.save();path(c,geo.floor);c.clip();c.fillStyle=patterns.cloud;c.fillRect(0,0,D.width,D.height);
    c.fillStyle='#f7f0dc25';c.fillRect(0,0,D.width,D.height);
    // Broad irregular forest patches, with no moving texture on solid earth.
    const beds=[[[2750,1040],[3100,780],[3540,905],[3990,1310],[3930,1900],[3520,2240],[3180,2140],[3040,1710]],
      [[1120,1330],[1540,1190],[1810,1350],[1830,1640],[1630,1800],[1290,1650]],
      [[1710,1800],[2030,1850],[2130,2130],[1910,2340],[1590,2210]],
      [[2510,1780],[2850,1680],[3060,1930],[2820,2240],[2540,2120]]];
    for(const bed of beds){c.save();softPath(c,bed,130);c.strokeStyle=patterns.earth;c.lineJoin='round';
      for(const [lineWidth,alpha]of [[90,.07],[64,.12],[42,.19],[24,.31]]){c.lineWidth=lineWidth;c.globalAlpha=alpha;c.stroke();}
      c.globalAlpha=.83;c.fillStyle=patterns.earth;c.fill();c.globalAlpha=.08;c.fillStyle='#527b3d';c.fill();c.restore();}
    const routes=[
      [[534,2604],[600,2440],[790,2310],[1068,2190],[1440,1860]],
      [[1440,1860],[1150,1550],[1320,1215],[1650,810],[2304,660],[2940,885],[3150,900],[3330,1380],[3300,1920],[2890,2300],[2304,2460],[1760,2220],[1440,1860]],
      [[2304,660],[2304,1434],[2304,2460]],
      [[1320,1215],[1740,1320],[2304,1434],[2790,1400],[3330,1380]],
      [[1440,1860],[1840,1650],[2304,1434],[2750,1680],[3300,1920]]
    ];
    function road(points){c.beginPath();c.moveTo(...points[0]);for(let i=1;i<points.length;i++){
      if(i===points.length-1)c.lineTo(...points[i]);else{const a=points[i],b=points[i+1];c.quadraticCurveTo(...a,(a[0]+b[0])/2,(a[1]+b[1])/2);}}
      c.lineCap='round';c.lineJoin='round';}
    // Finish every road border before filling the connected network, so joins
    // never acquire false walls or short end caps across an open intersection.
    for(const [color,width]of [['#a7956b55',148],['#eee3bd',138],[patterns.stone,126]]){
      c.strokeStyle=color;c.lineWidth=width;for(const route of routes){road(route);c.stroke();}}
    for(const q of geo.courts){
      softPath(c,[[q.x-171,q.y-66],[q.x-85,q.y-104],[q.x+138,q.y-81],[q.x+177,q.y+55],[q.x+102,q.y+105],[q.x-145,q.y+84]],58);
      c.save();c.strokeStyle=patterns.stone;c.lineWidth=24;c.globalAlpha=.22;c.stroke();c.globalAlpha=1;c.fillStyle=patterns.stone;c.fill();c.restore();
    }
    // The central landing is a quiet stone mosaic, with clear combat silhouettes.
    ellipse(c,2304,1434,256,182,'#b7a278');ellipse(c,2304,1434,247,173,patterns.stone);
    for(const r of [68,118,210]){c.strokeStyle=r===68?'#bda15e':'#ddd0a2';c.lineWidth=4;c.beginPath();c.ellipse(2304,1434,r,r*.69,0,0,TAU);c.stroke();}
    c.save();c.translate(2304,1434);c.scale(1,.69);c.fillStyle='#a88d4e70';for(let i=0;i<8;i++){const a=i*TAU/8;c.beginPath();c.moveTo(Math.cos(a)*97,Math.sin(a)*97);c.lineTo(Math.cos(a+.3)*39,Math.sin(a+.3)*39);c.lineTo(0,0);c.closePath();c.fill();}c.restore();
    const r=source.returnPoint;ellipse(c,r.x,r.y,176,124,'#f0e6c6');ellipse(c,r.x,r.y,153,106,'#97c4c4');ellipse(c,r.x,r.y,141,96,patterns.stone);
    for(const radius of [57,119,151]){c.strokeStyle='#50a2ae';c.lineWidth=4;c.beginPath();c.ellipse(r.x,r.y,radius,radius*.68,0,0,TAU);c.stroke();}
    // Large-scale light gives the cloud floor depth without a repeated stamp.
    for(const [x,y,radius]of [[900,1600,640],[2400,1300,920],[3350,2150,610]]){
      const light=c.createRadialGradient(x,y,0,x,y,radius);light.addColorStop(0,'#fff9df20');light.addColorStop(1,'#fff9df00');c.fillStyle=light;c.fillRect(x-radius,y-radius,radius*2,radius*2);}
    for(const p of objects){if(!p.ground)continue;const f=p.ground;ellipse(c,f.x+f.w/2+6,f.y+f.h,Math.max(6,f.w*.54),Math.max(3,Math.min(19,f.w*.12)),'#395c6024');}
    c.restore();
    // Irregular overlapping wisps bridge the upper cloud surface and its volume.
    // These anchored rim pieces are cached with the terrain, never animated.
    for(const s of geo.shore){const entry=Math.hypot(s.x-source.spawn.x,s.y-source.spawn.y)<360,w=(entry?127:222)+Math.sin(s.seed*1.2)*20;
      sprite(c,'cloudTuft',s.x+s.nx*8-w/2,s.y-(entry?12:29),w,entry?61:101);}
    return layer;
  }
  function prepare(){
    if(pending)return pending;
    pending=(async()=>{
      if(!D||!A||!source)throw new Error('Módulos de Skypiea incompletos.');
      const response=await fetch(url('atlas.json'));if(!response.ok)throw new Error('Atlas original de Skypiea indisponível.');atlas=await response.json();
      await Promise.all(Object.entries(atlas.sheets).map(async([key,file])=>{sheets[key]=await loadImage(file);}));
      objects=D.objects(source);geo=D.geometry(source);
      terrain=await freezeSurface(makeGround());seaTexture=await freezeSurface(material('sea',640));status='ready';
    })().catch(e=>{error=e.message;status='failed';throw e;});return pending;
  }
  function sample(seconds,reduced){paused=!!reduced;ambientTime=clock.sample(Number.isFinite(seconds)?seconds:0,paused);return ambientTime;}
  function ocean(c,t){
    const v=viewport;c.save();
    const sky=c.createLinearGradient(0,0,0,D.height);sky.addColorStop(0,'#7ba7c2');sky.addColorStop(.5,'#a8cfdb');sky.addColorStop(1,'#7fb5cc');
    c.fillStyle=sky;c.fillRect(v.x,v.y,v.width,v.height);
    const dx=(t*2.4)%1280,dy=Math.sin(t*.04)*14;c.globalAlpha=.3;c.translate(dx,dy);c.fillStyle=c.createPattern(seaTexture,'repeat');c.fillRect(v.x-dx,v.y-dy,v.width,v.height);c.restore();
    const sx=610,sy=350;
    for(let yy=Math.floor((v.y-180)/sy)*sy;yy<v.y+v.height+180;yy+=sy)for(let xx=Math.floor((v.x-440)/sx)*sx;xx<v.x+v.width+440;xx+=sx){
      const seed=Math.sin(xx*.007+yy*.011),x=xx+seed*90+Math.sin(t*.07+seed)*38,y=yy+Math.sin(seed*7)*50+Math.sin(t*.05+seed)*9;
      c.save();c.globalAlpha=.17+(seed+1)*.045;sprite(c,'cloudTuft',x,y,650+seed*130,150+seed*30);c.restore();
    }
  }
  function ground(c,camera,w,h,seconds=0,reduced=false){
    if(status!=='ready')return false;const t=sample(seconds,reduced);viewport={x:camera.x,y:camera.y,width:camera.width||w,height:camera.height||h};drawn=0;
    c.save();c.imageSmoothingEnabled=true;ocean(c,t);
    const x=clamp(viewport.x,0,D.width),y=clamp(viewport.y,0,D.height),cw=Math.max(0,Math.min(viewport.x+viewport.width,D.width)-x),ch=Math.max(0,Math.min(viewport.y+viewport.height,D.height)-y);
    if(cw&&ch)c.drawImage(terrain,x,y,cw,ch,x,y,cw,ch);c.restore();return true;
  }
  function cloth(c,p,t){
    const f=atlas.frames[p.kind],[sx,sy,sw,sh]=f.rect;
    // Split only the free fabric. The mast, footing and workshop structure stay fixed.
    const box=p.kind==='pennant'?{u:.29,v:.09,w:.71,h:.25}:{u:.12,v:.34,w:.75,h:.23};
    const x=p.x+p.w*box.u,y=p.y+p.h*box.v,w=p.w*box.w,h=p.h*box.h;
    c.save();c.beginPath();c.rect(p.x-1,p.y-1,p.w+2,p.h+2);c.rect(x,y,w,h);c.clip('evenodd');sprite(c,p.kind,p.x,p.y,p.w,p.h);c.restore();
    A.cloth(c,sheets[f.sheet],[sx+sw*box.u,sy+sh*box.v,sw*box.w,sh*box.h],{x,y,w,h},t,{id:p.id,anchor:p.kind==='pennant'?'left':'top',amplitude:1.7});
  }
  function prop(c,p,seconds=0,reduced=false){
    if(status!=='ready'||!visible(p,35))return false;const t=sample(seconds,reduced),f=atlas.frames[p.kind];if(!f)return false;
    c.save();c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
    if(p.foliage)A.foliage(c,sheets[f.sheet],f.rect,{...p,vegetation:true,wind:{amplitude:p.kind==='giantJack'?1.8:2.4,speed:.9}},t,false);
    else if(p.cloth||p.kind==='cloudMarket')cloth(c,p,t);
    else if(p.bob){const pose=A.shipPose(t,p.id,false);c.translate(p.x+p.w/2+pose.x,p.y+p.h*.6+pose.y);c.rotate(pose.rotation);sprite(c,p.kind,-p.w/2,-p.h*.6,p.w,p.h);}
    else if(p.swing){c.translate(p.x+p.w/2,p.y+4);c.rotate(Math.sin(t*.5)*.012);sprite(c,p.kind,-p.w/2,-4,p.w,p.h);}
    else sprite(c,p.kind,p.x,p.y,p.w,p.h,p.flip);
    if(p.kind==='shellLamp'){
      const x=p.x+p.w*.69,y=p.y+p.h*.25,r=p.w*.36,glow=c.createRadialGradient(x,y,0,x,y,r);
      glow.addColorStop(0,'rgba(255,242,193,'+(.17+.025*Math.sin(t*1.15+p.seed))+')');glow.addColorStop(1,'#fff3be00');c.fillStyle=glow;c.fillRect(x-r,y-r,r*2,r*2);
    }
    if(p.fire)A.fire(c,{id:p.id,x:p.x+p.w*.5,y:p.y+p.h*.26,w:23,h:34,glow:true},t,false);
    if(p.kind==='dialBench')for(let i=0;i<3;i++){
      const u=(t*.16+i/3)%1,x=p.x+p.w*.76+Math.sin(t*.5+i)*3+u*8,y=p.y+p.h*.11-u*29;
      ellipse(c,x,y,3+u*4,2+u*3,'rgba(246,250,242,'+Math.sin(u*Math.PI)*.2+')');
    }
    c.restore();drawn++;return true;
  }
  function foreground(c,camera,w,h,seconds=0,reduced=false){
    if(status!=='ready')return;const t=sample(seconds,reduced);viewport={x:camera.x,y:camera.y,width:camera.width||w,height:camera.height||h};
    c.save();clipWater(c);
    for(const s of geo.shore){const p={x:s.x-140,y:s.y+110,w:280,h:100};if(!visible(p,55))continue;
      c.globalAlpha=.06+.035*Math.sin(t*.3+s.seed);sprite(c,'cloudTuft',p.x+Math.sin(t*.16+s.seed)*24,p.y,p.w,p.h);}
    c.restore();
    // Sparse leaves stay near the forest; there is no screen-wide particle wash.
    c.save();for(let i=0;i<14;i++){
      const u=(t*.028+i*.6180339)%1,x=3030+(i*173)%1000+Math.sin(t*.4+i)*18,y=880+u*1350;
      if(!visible({x,y,w:8,h:5},12)||!geo.floorAt(x,y))continue;
      c.translate(x,y);c.rotate(Math.sin(t*.7+i)*.8);ellipse(c,0,0,3.2,1.1,'#9aaf7477');c.rotate(-Math.sin(t*.7+i)*.8);c.translate(-x,-y);
    }c.restore();
  }
  const api={prepare,state:()=>status,props:()=>objects,ground,prop,foreground,
    snapshot:()=>({state:status,error,objects:objects.length,physicalObjects:objects.filter(p=>p.sourceId).length,visibleObjects:drawn,
      ambientTime,paused,originalSheets:Object.keys(sheets).length,cachedTerrainBytes:terrain?D.width*D.height*4:0,
      floorAt:geo?.floorAt,waterAt:geo?.waterAt})};
  root.MareSkypieaLiving=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
