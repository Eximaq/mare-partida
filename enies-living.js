/* Original modular Enies Lobby art. One shared visual scene, five unchanged worlds. */
'use strict';
((root)=>{
  const D=root.MareEniesLivingData,A=root.MareAmbientMotion,source=root.MareEniesLobbyData;
  const script=typeof document!=='undefined'?document.currentScript?.src:null;
  const base='assets/enies-lobby/living-justice/',url=file=>script?new URL(base+file,script).href:base+file;
  const TAU=Math.PI*2,clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=Math.ceil(w);c.height=Math.ceil(h);return c;};
  let status='loading',pending=null,error=null,atlas=null,terrain=null,geo=null,objects=[],sheets={},sprites={},patterns={};
  let viewport=null,drawn=0,ambientTime=0,paused=false;
  const clock=A?.createClock();
  function loadImage(file){return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(new Error('Recurso de Enies Lobby indisponível: '+file));im.src=url(file);});}
  async function freezeSurface(surface){
    // Each frame reuses an immutable source. In particular, cloth strips must
    // not repeatedly snapshot a live canvas, nor the 58MB terrain surface.
    if(typeof root.createImageBitmap==='function'){
      const image=await root.createImageBitmap(surface);surface.width=1;surface.height=1;return image;
    }
    return new Promise((resolve,reject)=>{const image=new Image();
      image.onload=()=>{surface.width=1;surface.height=1;resolve(image);};
      image.onerror=()=>reject(new Error('Falha no cache visual de Enies Lobby.'));
      image.src=surface.toDataURL('image/png');
    });
  }
  function paths(c,polygons,dy=0,begin=true){if(begin)c.beginPath();for(const points of polygons){
    for(let i=0;i<points.length;i++){
      const p=points[i],a=points[(i+points.length-1)%points.length],b=points[(i+1)%points.length],da=Math.hypot(a.x-p.x,a.y-p.y),db=Math.hypot(b.x-p.x,b.y-p.y),r=Math.min(12,da/3,db/3);
      const x=p.x+(a.x-p.x)*r/da,y=p.y+(a.y-p.y)*r/da+dy;
      if(i)c.lineTo(x,y);else c.moveTo(x,y);c.quadraticCurveTo(p.x,p.y+dy,p.x+(b.x-p.x)*r/db,p.y+(b.y-p.y)*r/db+dy);
    }c.closePath();}}
  function floorPath(c,begin=true){paths(c,geo.floor,0,begin);for(const b of geo.bridges)c.rect(b.x,b.y,b.w,b.h);}
  function clipWater(c){c.beginPath();c.rect(0,0,D.width,D.height);paths(c,geo.floor,0,false);c.clip('evenodd');
    // Bridges are separate from land support and need a second subtraction.
    c.beginPath();c.rect(0,0,D.width,D.height);for(const b of geo.bridges)c.rect(b.x,b.y,b.w,b.h);c.clip('evenodd');
    // Exposed vertical faces occupy water coordinates but are anchored masonry.
    for(const depth of [94,174]){c.beginPath();c.rect(0,0,D.width,D.height);paths(c,geo.land,depth,false);c.clip('evenodd');}}
  function ellipse(c,x,y,rx,ry,color){c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);c.fill();}
  function tile(rect,size){
    const c=canvas(size*2,size*2),g=c.getContext('2d');g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
    // Mirrored quadrants meet seamlessly without modifying the generated source.
    for(let y=0;y<2;y++)for(let x=0;x<2;x++){g.save();g.translate(x?size*2:0,y?size*2:0);g.scale(x?-1:1,y?-1:1);g.drawImage(sheets.materials,...rect,0,0,size,size);g.restore();}return c;
  }
  function visible(p,pad=0){return !viewport||p.x+p.w+pad>=viewport.x&&p.y+p.h+pad>=viewport.y&&p.x-pad<=viewport.x+viewport.width&&p.y-pad<=viewport.y+viewport.height;}
  function fallVisible(f,pad=32){return visible({x:Math.min(f.ax,f.bx),y:Math.min(f.ay,f.by),w:Math.abs(f.bx-f.ax),h:Math.abs(f.by-f.ay)},pad);}
  function makeGround(){
    terrain=canvas(D.width,D.height);const c=terrain.getContext('2d');
    for(const [kind,size]of Object.entries({road:420,plaza:360,sea:630,cliff:410}))patterns[kind]=c.createPattern(tile(atlas.materials[kind],size),'repeat');
    c.fillStyle=patterns.sea;c.fillRect(0,0,D.width,D.height);c.fillStyle='#317b9336';c.fillRect(0,0,D.width,D.height);
    const {x,y,rx,ry}=geo.abyss;
    c.save();c.translate(x,y);c.scale(1,ry/rx);
    const deep=c.createRadialGradient(0,90,120,0,0,rx);deep.addColorStop(0,'#08283f');deep.addColorStop(.67,'#10394f');deep.addColorStop(.89,'#255a6b');deep.addColorStop(1,'#6cb4ba');
    c.fillStyle=deep;c.beginPath();c.arc(0,0,rx,0,TAU);c.fill();c.restore();
    c.save();
    // Joined translucent sheets make a continuous waterfall instead of bars.
    for(const f of geo.falls){
      const g=c.createLinearGradient(f.ax,f.ay,f.bx,f.by);g.addColorStop(0,'#dcf5e9');g.addColorStop(.12,'#8dd5d2');g.addColorStop(.6,'#4398a7d9');g.addColorStop(1,'#76aebf00');
      const da=TAU/geo.falls.length*.52,aa=f.angle-da,ab=f.angle+da;
      c.fillStyle=g;c.beginPath();c.moveTo(x+Math.cos(aa)*rx,y+Math.sin(aa)*ry);c.lineTo(x+Math.cos(ab)*rx,y+Math.sin(ab)*ry);
      c.lineTo(x+Math.cos(ab)*(rx-110),y+Math.sin(ab)*(ry-185)+70);c.lineTo(x+Math.cos(aa)*(rx-110),y+Math.sin(aa)*(ry-185)+70);c.closePath();c.fill();
    }
    c.save();c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);c.ellipse(x,y+70,rx-110,ry-185,0,0,TAU);c.clip('evenodd');c.globalAlpha=.16;c.fillStyle=patterns.sea;c.fillRect(0,0,D.width,D.height);c.restore();
    c.strokeStyle='#d5f5e5c9';c.lineWidth=5;c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);c.stroke();
    for(const f of geo.falls){const s=1+Math.sin(f.seed*2.73)**2*3;ellipse(c,f.ax,f.ay,s+2,s,'#e8fff090');}c.restore();
    // Anchored cliff faces are cached once. Only water/cloth/foliage can move.
    c.save();paths(c,geo.land,198);c.lineJoin='round';c.strokeStyle='#082a3f5c';c.lineWidth=36;c.stroke();
    paths(c,geo.land,174);c.fillStyle=patterns.cliff;c.fill();c.fillStyle='#285b6f66';c.fill();
    paths(c,geo.land,94);c.fillStyle=patterns.cliff;c.fill();c.fillStyle='#90bcc02b';c.fill();
    paths(c,geo.land);c.fillStyle=patterns.road;c.fill();c.clip();
    // Parallel avenues and broad courtyards connect the complete existing route.
    c.fillStyle=patterns.plaza;c.fillRect(1432,1160,208,3480);c.fillRect(1064,2740,954,262);
    ellipse(c,1533,3140,218,160,patterns.plaza);ellipse(c,1533,1880,400,230,patterns.plaza);
    c.strokeStyle='#bcab754d';c.lineWidth=5;
    for(const xx of [1439,1633]){c.beginPath();c.moveTo(xx,1210);c.lineTo(xx,4624);c.stroke();}
    c.strokeStyle='#f6f1d7';c.lineWidth=3;for(const xx of [1449,1623]){c.beginPath();c.moveTo(xx,1210);c.lineTo(xx,4624);c.stroke();}
    for(const [cx,cy,rx,ry]of [[1533,3140,202,144],[1533,1880,380,210]]){
      c.strokeStyle='#b9ac7777';c.lineWidth=4;c.beginPath();c.ellipse(cx,cy,rx,ry,0,0,TAU);c.stroke();
      c.strokeStyle='#ffffff8a';c.lineWidth=3;c.beginPath();c.ellipse(cx,cy,rx-9,ry-7,0,0,TAU);c.stroke();
    }
    // A quiet compass inlay identifies the plaza without competing with combat.
    c.save();c.translate(1533,3140);c.scale(1,.68);c.strokeStyle='#b3a46b99';c.lineWidth=3;c.beginPath();c.arc(0,0,81,0,TAU);c.stroke();
    for(let i=0;i<8;i++){const a=i*TAU/8,r=i%2?53:102;c.fillStyle=i%2?'#b5b89666':'#a7b6a466';c.beginPath();c.moveTo(Math.cos(a)*r,Math.sin(a)*r);c.lineTo(Math.cos(a+.5)*22,Math.sin(a+.5)*22);c.lineTo(0,0);c.closePath();c.fill();}c.restore();
    // Stone coping stays within support, so water never paints over the paving.
    paths(c,geo.land);c.strokeStyle='#476c6c';c.lineWidth=15;c.lineJoin='round';c.stroke();c.strokeStyle='#e8e5ce';c.lineWidth=8;c.stroke();c.restore();
    for(const b of geo.bridges){
      c.fillStyle='#123c4f66';c.fillRect(b.x+8,b.y+12,b.w,b.h);c.fillStyle=patterns.plaza;c.fillRect(b.x,b.y,b.w,b.h);
      c.strokeStyle='#d5c79c';c.lineWidth=3;c.strokeRect(b.x+3,b.y+3,b.w-6,b.h-6);
      c.fillStyle='#315f5b22';if(b.vertical){c.fillRect(b.x+43,b.y,10,b.h);c.fillRect(b.x+b.w-53,b.y,10,b.h);}else{c.fillRect(b.x,b.y+36,b.w,5);c.fillRect(b.x,b.y+b.h-41,b.w,5);}
      c.strokeStyle='#ffffff77';c.lineWidth=2;
      if(b.vertical)for(let yy=b.y+20;yy<b.y+b.h;yy+=32){c.beginPath();c.moveTo(b.x+48,yy);c.lineTo(b.x+b.w-48,yy);c.stroke();}
    }
    // All contact shadows follow the unchanged physical base, never an animation.
    c.save();floorPath(c);c.clip();
    for(const p of objects){if(p.floor||!p.ground||p.kind==='bridgeRail')continue;const f=p.ground;ellipse(c,f.x+f.w/2+8,f.y+f.h,Math.max(7,f.w*.54),Math.min(17,f.h*.35),'#284c4e2a');}c.restore();
  }
  async function prepare(){
    if(pending)return pending;
    pending=(async()=>{
      if(!D||!A||!source)throw new Error('Módulos de Enies Lobby incompletos.');
      const response=await fetch(url('atlas.json'));if(!response.ok)throw new Error('Atlas original de Enies Lobby indisponível.');atlas=await response.json();
      await Promise.all(Object.entries(atlas.sheets).map(async([key,file])=>{sheets[key]=await loadImage(file);}));
      for(const [kind,f]of Object.entries(atlas.frames)){const [,,w,h]=f.rect,c=canvas(w,h);c.getContext('2d').drawImage(sheets[f.sheet],...f.rect,0,0,w,h);sprites[kind]=c;}
      objects=D.objects(source);geo=D.geometry(source);makeGround();
      terrain=await freezeSurface(terrain);
      await Promise.all(Object.keys(sprites).map(async key=>{sprites[key]=await freezeSurface(sprites[key]);}));
      status='ready';
    })().catch(e=>{error=e.message;status='failed';throw e;});return pending;
  }
  function sample(seconds,reduced){paused=!!reduced;ambientTime=clock.sample(Number.isFinite(seconds)?seconds:0,paused);return ambientTime;}
  function water(c,t){
    c.save();clipWater(c);c.lineCap='round';
    for(const f of geo.falls){if(!fallVisible(f))continue;
      for(let k=0;k<3;k++){
        const u=(t*.42+f.seed*.137+k/3)%1,v=Math.min(1,u+.17),alpha=Math.sin(Math.PI*u)*.47;
        c.strokeStyle='rgba(226,251,242,'+alpha+')';c.lineWidth=1.1+k*.4;c.beginPath();
        c.moveTo(f.ax+(f.bx-f.ax)*u,f.ay+(f.by-f.ay)*u);c.lineTo(f.ax+(f.bx-f.ax)*v,f.ay+(f.by-f.ay)*v);c.stroke();
      }
    }
    const stepX=158,stepY=112;
    for(let yy=Math.floor(viewport.y/stepY)*stepY;yy<viewport.y+viewport.height+stepY;yy+=stepY)
      for(let xx=Math.floor(viewport.x/stepX)*stepX;xx<viewport.x+viewport.width+stepX;xx+=stepX){
        if(xx<0||yy<0||xx>D.width||yy>D.height)continue;
        const phase=xx*.019+yy*.027,x=xx+Math.sin(t*.31+phase)*7,y=yy+Math.sin(t*.27+phase)*4;
        if(geo.inAbyss(x,y)){
          c.strokeStyle='rgba(132,191,204,'+(.045+.025*Math.sin(t*.4+phase))+')';c.lineWidth=10;c.beginPath();c.moveTo(x-48,y+8);c.bezierCurveTo(x-12,y-8,x+40,y+9,x+78,y-8);c.stroke();
        }else{
          c.strokeStyle='rgba(229,251,238,'+(.12+.08*Math.sin(t*.65+phase))+')';c.lineWidth=2.4;c.beginPath();c.moveTo(x-25,y);c.quadraticCurveTo(x,y-6,x+32,y);c.stroke();
        }
      }
    c.restore();
  }
  function ground(c,camera,w,h,seconds=0,reduced=false){
    if(status!=='ready')return false;
    const t=sample(seconds,reduced);viewport={x:camera.x,y:camera.y,width:camera.width||w,height:camera.height||h};drawn=0;
    const x=clamp(viewport.x,0,D.width),y=clamp(viewport.y,0,D.height),cw=Math.max(0,Math.min(viewport.x+viewport.width,D.width)-x),ch=Math.max(0,Math.min(viewport.y+viewport.height,D.height)-y);
    if(cw&&ch){c.save();c.imageSmoothingEnabled=true;c.drawImage(terrain,x,y,cw,ch,x,y,cw,ch);c.restore();}
    water(c,t);return true;
  }
  function bridgeRail(c,p){
    const f=p.ground,im=sprites.railHorizontal;
    if(!p.vertical){const n=Math.max(1,Math.ceil(f.w/220)),w=f.w/n;for(let i=0;i<n;i++)c.drawImage(im,f.x+i*w,f.y-46,w+1,f.h+46);return;}
    c.fillStyle=patterns.plaza;c.fillRect(f.x+4,f.y-20,f.w-8,f.h+20);c.fillStyle='#244f50';c.fillRect(f.x+6,f.y-24,f.w-12,7);
    c.strokeStyle='#557b70';c.lineWidth=5;c.beginPath();c.moveTo(f.x+f.w/2,f.y-21);c.lineTo(f.x+f.w/2,f.y+f.h-22);c.stroke();
    const n=Math.max(2,Math.ceil(f.h/88));
    for(let i=0;i<=n;i++){const y=f.y+i*f.h/n;c.drawImage(im,0,0,70,im.height,f.x-2,y-42,f.w+4,56);}
  }
  function prop(c,p,seconds=0,reduced=false){
    if(status!=='ready'||!visible(p,24))return false;const t=sample(seconds,reduced);
    if(p.floor)return true;
    c.save();c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
    if(p.kind==='bridgeRail')bridgeRail(c,p);
    else{
      const im=sprites[p.kind];if(!im){c.restore();return false;}
      if(p.cloth)A.cloth(c,im,[0,0,im.width,im.height],p,t,{id:p.id,anchor:p.cloth,amplitude:p.amplitude||3});
      else if(p.foliage)A.foliage(c,im,[0,0,im.width,im.height],{...p,vegetation:true,wind:{amplitude:p.kind==='tree'?2:1.5,speed:.9}},t,false);
      else c.drawImage(im,p.x,p.y,p.w,p.h);
      // A small receiver glint makes the communication desks feel attended.
      if(p.kind==='communication'){const alpha=.12+.06*Math.sin(t*2+p.seed);ellipse(c,p.x+p.w*.81,p.y+p.h*.47,3.2,2.5,'rgba(255,232,162,'+alpha+')');}
    }
    c.restore();drawn++;return true;
  }
  function foreground(c,camera,w,h,seconds=0,reduced=false){
    if(status!=='ready')return;const t=sample(seconds,reduced);viewport={x:camera.x,y:camera.y,width:camera.width||w,height:camera.height||h};
    c.save();clipWater(c);
    for(let i=0;i<14;i++){
      const angle=i/14*TAU+.13,x=geo.abyss.x+Math.cos(angle)*(geo.abyss.rx-156)+Math.sin(t*.12+i)*26,y=geo.abyss.y+Math.sin(angle)*(geo.abyss.ry-225)+95;
      if(!visible({x:x-140,y:y-55,w:280,h:110}))continue;
      c.save();c.translate(x,y);c.scale(1,.38);const g=c.createRadialGradient(0,0,0,0,0,145);g.addColorStop(0,'#d5eef016');g.addColorStop(.6,'#b9e5e40e');g.addColorStop(1,'#8dc2d000');c.fillStyle=g;c.fillRect(-145,-145,290,290);c.restore();
    }
    c.strokeStyle='#eff8e8b8';c.lineWidth=2.3;c.lineCap='round';
    for(let i=0;i<5;i++){
      const x=190+((t*24+i*569)%2690),y=520+i*700+Math.sin(t*.16+i)*84,wing=3+Math.sin(t*4.4+i)*3;
      if(!visible({x:x-10,y:y-12,w:20,h:24}))continue;c.beginPath();c.moveTo(x-9,y-wing);c.quadraticCurveTo(x-4,y-7,x,y);c.quadraticCurveTo(x+4,y-7,x+9,y-wing);c.stroke();
    }
    c.restore();
  }
  const api={prepare,state:()=>status,props:()=>objects,ground,prop,foreground,snapshot:()=>({state:status,error,objects:objects.length,physicalObjects:new Set(objects.map(p=>p.sourceId).filter(Boolean)).size,visibleObjects:drawn,ambientTime,paused,originalSheets:atlas?Object.keys(atlas.sheets).length:0,waterfallSegments:geo?.falls.length||0,cachedTerrainBytes:terrain?D.width*D.height*4:0,waterAt:geo?.waterAt,floorAt:geo?.floorAt})};
  root.MareEniesLiving=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
