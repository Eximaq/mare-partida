'use strict';
/* Static, cached masonry for the authoritative arena. No navigation is built here. */
((root)=>{
 const TAU=Math.PI*2;
 const inside=(x,y,poly)=>{
  let hit=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){
   const a=poly[i],b=poly[j];if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)hit=!hit;
  }return hit;
 };
 const onFloor=(x,y,areas)=>areas.some(p=>inside(x,y,p));
 function path(ctx,poly){ctx.beginPath();poly.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();}
 function floorPath(ctx,areas){ctx.beginPath();for(const poly of areas){poly.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();}}
 function unionBoundary(areas){
  const edges=areas.flatMap((p,area)=>p.map((a,i)=>({a,b:p[(i+1)%p.length],area}))),out=[];
  for(const e of edges){
   const dx=e.b.x-e.a.x,dy=e.b.y-e.a.y,len=Math.hypot(dx,dy);if(len<.01)continue;
   const cuts=[0,1];
   for(const f of edges){
    if(e.area===f.area)continue;
    const sx=f.b.x-f.a.x,sy=f.b.y-f.a.y,den=dx*sy-dy*sx;if(Math.abs(den)<1e-8)continue;
    const qx=f.a.x-e.a.x,qy=f.a.y-e.a.y,t=(qx*sy-qy*sx)/den,u=(qx*dy-qy*dx)/den;
    if(t>1e-7&&t<1-1e-7&&u>=0&&u<=1)cuts.push(t);
   }
   cuts.sort((a,b)=>a-b);
   for(let i=0;i<cuts.length-1;i++){
    const t0=cuts[i],t1=cuts[i+1];if((t1-t0)*len<.01)continue;
    const mid=(t0+t1)/2,x=e.a.x+dx*mid,y=e.a.y+dy*mid;let nx=dy/len,ny=-dx/len;
    const forward=onFloor(x+nx,y+ny,areas),back=onFloor(x-nx,y-ny,areas);
    if(forward===back)continue;if(forward){nx=-nx;ny=-ny;}
    out.push({ax:e.a.x+dx*t0,ay:e.a.y+dy*t0,bx:e.a.x+dx*t1,by:e.a.y+dy*t1,nx,ny});
   }
  }return out;
 }
 function build(D,images={},createCanvas){
  const make=createCanvas||((w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;});
  const canvas=()=>make(D.width,D.height),ground=canvas(),water=canvas(),waterMask=canvas(),floorMask=canvas(),landMask=canvas();
  const g=ground.getContext('2d'),fm=floorMask.getContext('2d'),lm=landMask.getContext('2d'),wm=waterMask.getContext('2d'),wc=water.getContext('2d');
  const colors={warmArena:'#c1b596',wetSlate:'#687b83',deepWater:'#135464',darkBasalt:'#444f5a',sandstoneWall:'#b5ae92',edgeGravel:'#92917e'},tiles=new Map();
  function material(ctx,name,size=256){
   const key=name+'-'+size;let tile=tiles.get(key);
   if(!tile){
    tile=make(size*2,size*2);const t=tile.getContext('2d'),rect=D.materialRects[name];
    if(images.materials&&rect){
     for(let yy=0;yy<2;yy++)for(let xx=0;xx<2;xx++){
      t.save();t.translate(xx?size*2:0,yy?size*2:0);t.scale(xx?-1:1,yy?-1:1);
      t.drawImage(images.materials,...rect,0,0,size,size);t.restore();
     }
    }else{t.fillStyle=colors[name];t.fillRect(0,0,tile.width,tile.height);}
    tiles.set(key,tile);
   }return ctx.createPattern(tile,'repeat');
  }
  // Each polygon is filled separately: their overlap remains solid stone.
  fm.fillStyle='#fff';for(const p of D.walkableAreas){path(fm,p);fm.fill();}
  const boundary=unionBoundary(D.walkableAreas),curb=26;
  lm.fillStyle='#fff';lm.strokeStyle='#fff';lm.lineWidth=curb*2;lm.lineJoin='round';
  for(const p of D.walkableAreas){path(lm,p);lm.fill();lm.stroke();}
  for(const p of D.foundationAreas||[]){path(lm,p);lm.fill();}
  for(const p of D.cannonPlinths||[]){lm.beginPath();lm.ellipse(p.x,p.y,p.rx,p.ry,0,0,TAU);lm.fill();}
  for(const p of D.objects)if(p.ground)lm.fillRect(p.ground.x,p.ground.y,p.ground.w,p.ground.h);
  wm.fillStyle='#fff';wm.fillRect(0,0,D.width,D.height);wm.globalCompositeOperation='destination-out';wm.drawImage(landMask,0,0);wm.globalCompositeOperation='source-over';
  wc.fillStyle=material(wc,'deepWater',480);wc.fillRect(0,0,D.width,D.height);
  const depth=wc.createLinearGradient(0,0,0,D.height);depth.addColorStop(0,'rgba(7,27,42,.22)');depth.addColorStop(.55,'rgba(9,41,57,.06)');depth.addColorStop(1,'rgba(6,27,43,.24)');wc.fillStyle=depth;wc.fillRect(0,0,D.width,D.height);
  wc.globalCompositeOperation='destination-in';wc.drawImage(waterMask,0,0);wc.globalCompositeOperation='source-over';
  // Opaque bedrock also supports the original pier/wall feet beneath sprite alpha.
  g.fillStyle=material(g,'darkBasalt',220);g.fillRect(0,0,D.width,D.height);g.drawImage(water,0,0);
  // Raised support behind the north galleries reads as masonry, not another street.
  for(const p of D.foundationAreas||[]){path(g,p);g.fillStyle=material(g,'darkBasalt',248);g.fill();g.strokeStyle='#263e48';g.lineWidth=10;g.stroke();}
  for(const p of D.cannonPlinths||[]){
   g.beginPath();g.ellipse(p.x,p.y+9,p.rx+5,p.ry+4,0,0,TAU);g.fillStyle='#293e46';g.fill();
   g.beginPath();g.ellipse(p.x,p.y,p.rx,p.ry,0,0,TAU);g.fillStyle=material(g,'wetSlate',220);g.fill();g.lineWidth=6;g.strokeStyle='#aaa68f';g.stroke();
  }
  // The darker submerged footing and pale coping stay outside the gameplay floor.
  for(const thickness of [curb*2,curb*1.35]){
   g.lineJoin='round';g.lineCap='round';g.lineWidth=thickness;
   g.strokeStyle=thickness===curb*2?material(g,'darkBasalt',220):material(g,'sandstoneWall',216);
   for(const s of boundary){g.beginPath();g.moveTo(s.ax,s.ay);g.lineTo(s.bx,s.by);g.stroke();}
  }
  g.save();floorPath(g,D.walkableAreas);g.clip();g.fillStyle=material(g,'wetSlate',256);g.fillRect(0,0,D.width,D.height);
  const A=D.arena;
  g.beginPath();g.ellipse(A.cx,A.cy,A.rx,A.ry,0,0,TAU);g.fillStyle=material(g,'warmArena',288);g.fill();
  const light=g.createRadialGradient(A.cx,A.cy,100,A.cx,A.cy,A.rx);light.addColorStop(0,'rgba(245,231,197,.09)');light.addColorStop(1,'rgba(104,92,66,.12)');g.fillStyle=light;g.fill();
  g.strokeStyle='rgba(88,97,92,.55)';g.lineWidth=18;g.stroke();
  g.beginPath();g.ellipse(A.cx,A.cy,A.rx-16,A.ry-12,0,0,TAU);g.strokeStyle='rgba(226,215,181,.8)';g.lineWidth=4;g.stroke();
  // Widely spaced joints and an engraved nautical medallion keep combat silhouettes clear.
  g.lineWidth=1.5;g.strokeStyle='rgba(55,72,74,.18)';
  for(let i=0;i<28;i++){
   const angle=i*TAU/28,c=Math.cos(angle),s=Math.sin(angle);g.beginPath();g.moveTo(A.cx+c*(A.rx+12),A.cy+s*(A.ry+12));g.lineTo(A.cx+c*(A.rx+110),A.cy+s*(A.ry+84));g.stroke();
  }
  const mx=A.cx,my=D.enemySpawn.y+22,rx=A.centerRadius,ry=rx*.66;
  for(const offset of [0,11,37]){g.beginPath();g.ellipse(mx,my,rx+offset,ry+offset*.66,0,0,TAU);g.strokeStyle=offset===11?'rgba(88,111,115,.25)':'rgba(102,91,66,.3)';g.lineWidth=offset===11?8:2;g.stroke();}
  for(let i=0;i<16;i++){
   const a=-Math.PI/2+i*Math.PI/8,r=i%2===0?rx*.89:rx*.48,inner=rx*.16;
   g.beginPath();g.moveTo(mx+Math.cos(a)*r,my+Math.sin(a)*r*.66);g.lineTo(mx+Math.cos(a-.17)*inner,my+Math.sin(a-.17)*inner*.66);g.lineTo(mx,my);g.closePath();g.fillStyle=i%2===0?'rgba(85,108,112,.19)':'rgba(119,104,71,.15)';g.fill();
   g.beginPath();g.moveTo(mx+Math.cos(a)*r,my+Math.sin(a)*r*.66);g.lineTo(mx+Math.cos(a+.17)*inner,my+Math.sin(a+.17)*inner*.66);g.lineTo(mx,my);g.closePath();g.fillStyle='rgba(235,220,182,.22)';g.fill();
  }
  g.beginPath();g.ellipse(mx,my,38,25,0,0,TAU);g.strokeStyle='rgba(112,97,63,.24)';g.lineWidth=3;g.stroke();
  // A separate approach surface meets the arena cleanly; the stair art is baked here.
  const approach=D.walkableAreas[D.groundBridge?.areaIndex??1];
  if(approach){
   g.save();path(g,approach);g.clip();
   const fade=g.createLinearGradient(0,1900,0,2050);fade.addColorStop(0,'rgba(49,66,73,0)');fade.addColorStop(1,'rgba(49,66,73,.16)');g.fillStyle=fade;g.fillRect(1100,1900,880,404);
   const entry=D.atlas[D.groundBridge?.kind],image=entry&&images[entry.sheet];
   if(image){const [sx,sy,sw,sh]=entry.rect,w=720,h=w*sh/sw;g.drawImage(image,sx,sy,sw,sh,D.spawn.x-w/2,D.height-h,w,h);}
   g.restore();
  }
  g.restore();
  // Source collision bases are also solid under their own art (braziers at the rim).
  for(const p of D.objects)if(p.kind==='brazier'){
   const r=p.ground;g.beginPath();g.ellipse(r.x+r.w/2,r.y+r.h/2,r.w*.54,r.h*.54,0,0,TAU);g.fillStyle=material(g,'darkBasalt',190);g.fill();g.lineWidth=3;g.strokeStyle='rgba(192,182,150,.6)';g.stroke();
  }
  const shore={strength:.48,segments:boundary.map(s=>({ax:s.ax+s.nx*(curb+3),ay:s.ay+s.ny*(curb+3),bx:s.bx+s.nx*(curb+3),by:s.by+s.ny*(curb+3),nx:s.nx,ny:s.ny}))};
  return{ground,water,waterMask,shore,floorMask};
 }
 const api={build};root.MareBossArenaLivingTerrain=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
