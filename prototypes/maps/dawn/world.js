/* Layered terrain, independent sprites, foot collision and depth sorting. */
'use strict';
((root)=>{
  const M=root.DawnMap;if(!M)throw new Error('Carregue map-data.js antes de world.js.');
  const ambient=root.MareAmbientMotion||(typeof require==='function'?require('../../../world-ambient-motion.js'):null);
  const ambientClock=ambient?.createClock();
  const feet=M.objects.flatMap(p=>p.feet||[]),TAU=Math.PI*2;
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const inRect=(x,y,r)=>x>=r.x&&y>=r.y&&x<=r.x+r.w&&y<=r.y+r.h;
  function floor(x,y){return x>=0&&y>=0&&x<=M.width&&y<=M.height&&(M.inside(x,y,M.land)||inRect(x,y,M.pier));}
  function isWalkable(x,y,r=10){
    if(!Number.isFinite(x)||!Number.isFinite(y)||!floor(x,y))return false;
    for(let i=0;i<8;i++){const a=i*TAU/8;if(!floor(x+Math.cos(a)*r,y+Math.sin(a)*r))return false;}
    for(const f of feet){const dx=Math.max(f.x-x,0,x-f.x-f.w),dy=Math.max(f.y-y,0,y-f.y-f.h);if(dx*dx+dy*dy<r*r-1e-6)return false;}return true;
  }
  function move(x,y,dx,dy,r=10){
    const n=Math.max(1,Math.ceil(Math.hypot(dx,dy)/4));dx/=n;dy/=n;
    for(let i=0;i<n;i++){if(isWalkable(x+dx,y+dy,r)){x+=dx;y+=dy;}else{if(isWalkable(x+dx,y,r))x+=dx;if(isWalkable(x,y+dy,r))y+=dy;}}
    return{x,y};
  }
  function clear(a,b,r){const n=Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/5);for(let i=0;i<=n;i++){const t=n?i/n:0;if(!isWalkable(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t,r))return false;}return true;}
  const grids=new Map();
  function gridFor(r){
    if(grids.has(r))return grids.get(r);
    const cols=M.width/M.step,rows=M.height/M.step,grid=new Uint8Array(cols*rows);
    for(let y=0;y<rows;y++)for(let x=0;x<cols;x++)grid[y*cols+x]=isWalkable(x*M.step+M.step/2,y*M.step+M.step/2,r)?1:0;
    const g={grid,cols,rows};grids.set(r,g);return g;
  }
  function findPath(sx,sy,tx,ty,r=10){
    if(!isWalkable(sx,sy,r))return[];
    const start={x:sx,y:sy};let end={x:tx,y:ty};
    if(!isWalkable(tx,ty,r)){
      let nearest=null,dist=Infinity;
      for(let d=16;d<=96;d+=16)for(let a=0;a<TAU;a+=TAU/24){const x=tx+Math.cos(a)*d,y=ty+Math.sin(a)*d;if(isWalkable(x,y,r)&&d<dist){nearest={x,y};dist=d;}}
      if(!nearest)return[];end=nearest;
    }
    if(clear(start,end,r))return[end];
    const {grid,cols,rows}=gridFor(r),step=M.step;
    const center=i=>({x:(i%cols)*step+step/2,y:Math.floor(i/cols)*step+step/2});
    function nearestNode(p){
      const cx=Math.floor(p.x/step),cy=Math.floor(p.y/step);let winner=-1,dmin=Infinity;
      for(let yy=cy-2;yy<=cy+2;yy++)for(let xx=cx-2;xx<=cx+2;xx++){if(xx<0||yy<0||xx>=cols||yy>=rows)continue;const i=yy*cols+xx;if(!grid[i])continue;const v=center(i),d=Math.hypot(v.x-p.x,v.y-p.y);if(d<dmin&&clear(p,v,r)){dmin=d;winner=i;}}return winner;
    }
    const s=nearestNode(start),e=nearestNode(end);if(s<0||e<0)return[];
    const total=grid.length,gscore=new Float64Array(total),parents=new Int32Array(total),closed=new Uint8Array(total);
    gscore.fill(Infinity);parents.fill(-1);gscore[s]=0;
    const heap=[];const heuristic=i=>Math.hypot((i%cols)-(e%cols),Math.floor(i/cols)-Math.floor(e/cols));
    function push(i,f){const o={i,f};heap.push(o);let n=heap.length-1;while(n>0){const p=(n-1)>>1;if(heap[p].f<=f)break;heap[n]=heap[p];n=p;}heap[n]=o;}
    function pop(){const v=heap[0],last=heap.pop();if(heap.length){let n=0;while(n*2+1<heap.length){let c=n*2+1;if(c+1<heap.length&&heap[c+1].f<heap[c].f)c++;if(heap[c].f>=last.f)break;heap[n]=heap[c];n=c;}heap[n]=last;}return v.i;}
    push(s,heuristic(s));let found=false;
    while(heap.length){const i=pop();if(closed[i])continue;if(i===e){found=true;break;}closed[i]=1;const ix=i%cols,iy=Math.floor(i/cols);
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){if(!dx&&!dy)continue;const nx=ix+dx,ny=iy+dy;if(nx<0||ny<0||nx>=cols||ny>=rows)continue;const n=ny*cols+nx;if(!grid[n]||closed[n])continue;if(dx&&dy&&(!grid[i+dx]||!grid[i+dy*cols]))continue;if(!clear(center(i),center(n),r))continue;const cost=gscore[i]+Math.hypot(dx,dy);if(cost<gscore[n]){gscore[n]=cost;parents[n]=i;push(n,cost+heuristic(n));}}
    }
    if(!found)return[];
    const nodes=[end];for(let i=e;i!==-1;i=parents[i]){nodes.push(center(i));if(i===s)break;}nodes.push(start);nodes.reverse();
    const route=[];let a=0;while(a<nodes.length-1){let b=nodes.length-1;while(b>a+1&&!clear(nodes[a],nodes[b],r))b--;route.push(nodes[b]);a=b;}return route;
  }

  let images={},ground=null,shadows=null,groundImage=null,shadowImage=null,waterTexture=null,foamTexture=null,waterPixels=null,ready=false,loadPromise=null;
  let shore=[];
  let waterMotion=!(root.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  // Short, authored sand strips stay inside the beach and clear of the pier/paths.
  const sandZones=[
    {id:'dawn-sand-west',x:560,y:1650,w:130,h:12,count:5},
    {id:'dawn-sand-south',x:845,y:1639,w:90,h:12,count:4},
    {id:'dawn-sand-garden',x:1160,y:1722,w:70,h:10,count:4},
    {id:'dawn-sand-pier-west',x:1330,y:1760,w:70,h:9,count:4},
    {id:'dawn-sand-pier-east',x:1770,y:1619,w:45,h:8,count:3},
    {id:'dawn-sand-east',x:1900,y:1562,w:45,h:9,count:3},
    {id:'dawn-sand-cove',x:2030,y:1486,w:45,h:8,count:3}
  ];
  const sprites={},riggingSprites={},shadowSprites={},luffySilhouettes={};
  const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
  function ellipse(ctx,x,y,rx,ry,color){ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,TAU);ctx.fill();}
  function polygon(ctx,points){ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();}
  function createSprites(){
    for(const [name,entry]of Object.entries(M.atlas)){
      const rect=entry.rect,c=canvas(rect[2],rect[3]),ct=c.getContext('2d');
      ct.drawImage(images[entry.sheet],...rect,0,0,rect[2],rect[3]);sprites[name]=c;
      if(name==='pirateShip'){
        // Reverse the upper artwork so shared cloth can pin its lower mast edge.
        // The authored sail and flag stay together; the hull is drawn unchanged.
        const split=Math.floor(c.height*.74),upper=canvas(c.width,split),uc=upper.getContext('2d');
        uc.translate(0,split);uc.scale(1,-1);uc.drawImage(c,0,0,c.width,split,0,0,c.width,split);
        riggingSprites[name]={image:upper,split};
      }
      const sh=canvas(c.width,c.height),st=sh.getContext('2d');st.drawImage(c,0,0);st.globalCompositeOperation='source-in';st.fillStyle='#203e2a';st.fillRect(0,0,c.width,c.height);shadowSprites[name]=sh;
    }
  }
  function visualX(p){const pivot=M.atlas[p.kind]?.pivotX??.5;return p.x+p.w*(.5-(p.flip?1-pivot:pivot));}
  function waterAt(x,y){
    if(x<0||y<0||x>=M.width||y>=M.height||inRect(x,y,M.pier))return false;
    if(!waterPixels)return !floor(x,y)&&!floor(x-40,y-40)&&!floor(x+40,y-40);
    const sx=Math.floor(x*waterTexture.width/M.width),sy=Math.floor(y*waterTexture.height/M.height);
    return waterPixels[sy*waterTexture.width+sx]>180;
  }
  function makeGround(){
    if(!root.DawnTerrain)throw new Error('Carregue terrain.js antes de world.js.');
    const terrain=root.DawnTerrain.build(M,images.materials,canvas,images.groundDetails);
    ground=terrain.ground;waterTexture=terrain.water;foamTexture=terrain.foam;shore=terrain.shore;
    const data=waterTexture.getContext('2d').getImageData(0,0,waterTexture.width,waterTexture.height).data;
    waterPixels=new Uint8Array(waterTexture.width*waterTexture.height);
    for(let i=0;i<waterPixels.length;i++)waterPixels[i]=data[i*4+3];
    const c=ground.getContext('2d');c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
    const p=M.pier;
    c.fillStyle='#214c4c36';c.fillRect(p.x+12,p.y+16,p.w+6,p.h+7);
    c.fillStyle='#655037';c.fillRect(p.x-3,p.y,p.w+6,p.h+3);
    for(let i=0,y=p.y;y<p.y+p.h;y+=21,i++){
      const edge=Math.min(20,p.y+p.h-y),colors=['#bd9969','#c8a675','#c1a071','#b7986b'];
      c.fillStyle=colors[i%4];c.fillRect(p.x,y,p.w,edge);
      c.strokeStyle='#e2c493';c.lineWidth=1.3;c.beginPath();c.moveTo(p.x+1,y+1);c.lineTo(p.x+p.w-1,y+1);c.stroke();
      c.strokeStyle='#93744e65';c.lineWidth=.8;
      for(let j=0;j<3;j++){const yy=y+5+j*4;c.beginPath();c.moveTo(p.x+12+((i+j)*19)%35,yy);c.bezierCurveTo(p.x+51,yy+2,p.x+92,yy-2,p.x+p.w-12-((i+j)*13)%24,yy);c.stroke();}
      for(const x of [p.x+11,p.x+p.w-12]){ellipse(c,x,y+10,1.7,1.5,'#66533d');}
    }
    c.fillStyle='#91714e';c.fillRect(p.x,p.y,7,p.h);c.fillRect(p.x+p.w-7,p.y,7,p.h);
    c.fillStyle='#dbc08a';c.fillRect(p.x+1,p.y,2,p.h);c.fillRect(p.x+p.w-6,p.y,2,p.h);
    // A mooring line lies behind the independent boat sprite.
    c.strokeStyle='#b7a579';c.lineWidth=2.5;c.beginPath();c.moveTo(1600,2080);c.quadraticCurveTo(1642,2110,1700,2075);c.stroke();
    makeShadows();
  }
  function makeShadows(){
    const c=shadows.getContext('2d');c.clearRect(0,0,M.width,M.height);
    for(const p of M.objects){if(p.water)continue;
      if(shadowSprites[p.kind]){
        const tree=/^tree/.test(p.kind),sh=shadowSprites[p.kind];
        // Bound the filter before projection: Chromium otherwise rasterizes the
        // entire world-sized shadow surface for every prop. Four blur radii keep
        // the original soft edge, including the sheared upper silhouette.
        c.save();c.beginPath();c.rect(visualX(p)-16,p.base-18,p.w+p.h*.28+32,p.h*(tree?.19:.11)+32);c.clip();
        c.globalAlpha=p.vegetation?.08:tree?.1:.12;c.filter='blur(4px)';
        c.translate(visualX(p)+p.w/2,p.base-2);c.transform(1,0,-.28,-(tree?.19:.11),0,0);
        if(p.flip)c.scale(-1,1);c.drawImage(sh,-p.w/2,0,p.w,-p.h);c.restore();
      }
      for(const f of p.feet){
        const x=f.x+f.w/2,y=f.y+f.h-1,rx=Math.max(6,f.w*.54),ry=Math.max(3,Math.min(11,f.h*.25));
        const g=c.createRadialGradient(x,y,1,x,y,rx);g.addColorStop(0,'#20382b3c');g.addColorStop(.6,'#263e2c22');g.addColorStop(1,'#263e2c00');
        c.save();c.translate(x,y);c.scale(1,ry/rx);c.translate(-x,-y);c.fillStyle=g;c.fillRect(x-rx,y-rx,rx*2,rx*2);c.restore();
      }
    }
  }
  async function freezeSurface(surface,releaseSource=true){
    if(root.MareWorldSurfaceCache)return root.MareWorldSurfaceCache.freeze(surface,{releaseSource});
    // Standalone previews also avoid encode/decode. Once prepared, these canvases
    // are never painted again and remain valid drawImage sources on older browsers.
    if(typeof root.createImageBitmap!=='function')return surface;
    try{
      const image=await root.createImageBitmap(surface);
      if(releaseSource&&image!==surface){surface.width=1;surface.height=1;}
      return image;
    }catch{return surface;}
  }
  async function init(options={}){if(ready)return;if(loadPromise)return loadPromise;loadPromise=(async()=>{
    if(typeof document==='undefined')return;
    if(!ambient)throw new Error('Carregue world-ambient-motion.js antes de world.js.');
    const embedded=root.DAWN_EMBEDDED_ASSETS||{};
    await Promise.all(Object.entries(M.assets).filter(([name])=>options.includeHero!==false||!/^luffy/i.test(name)).map(async([name,url])=>{
      const source=embedded[name]||(options.resolveAsset?options.resolveAsset(url,name):url);
      images[name]=await(root.MareWorldSurfaceCache?root.MareWorldSurfaceCache.load(source):new Promise((resolve,reject)=>{
        const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(new Error('Não foi possível carregar '+url));im.src=source;
      }));
    }));
    if(options.includeHero!==false&&!root.DawnLuffyMetadata)throw new Error('Metadados da skin Luffy ausentes.');
    shadows=canvas(M.width,M.height);createSprites();makeGround();
    // Independent snapshots avoid a PNG round trip and serial sprite decoding.
    const live=options.includeHero===false;
    [groundImage,shadowImage,waterTexture,foamTexture]=await Promise.all([
      freezeSurface(ground,live),freezeSurface(shadows,live),freezeSurface(waterTexture),freezeSurface(foamTexture)
    ]);
    await Promise.all(Object.keys(sprites).map(async name=>{sprites[name]=await freezeSurface(sprites[name]);}));
    await Promise.all(Object.values(riggingSprites).map(async rigging=>{rigging.image=await freezeSurface(rigging.image);}));
    if(options.includeHero===false){
      // The live game owns its character and needs only immutable scene layers.
      images={};
      for(const key of Object.keys(shadowSprites)){shadowSprites[key].width=1;delete shadowSprites[key];}
    }
    ready=true;
  })();return loadPromise;}
  function drawWindmill(ctx,p,t){
    const cx=p.x+p.w*.51,cy=p.y+p.h*.35,r=p.w*.64,angle=t*.00012;
    ctx.save();ctx.translate(cx,cy);ctx.rotate(angle);
    for(let k=0;k<4;k++){
      ctx.save();ctx.rotate(k*Math.PI/2);ctx.fillStyle='#82684a';ctx.strokeStyle='#4e493b';ctx.lineWidth=1.8;
      ctx.fillRect(-3.5,-r,7,r+8);ctx.strokeRect(-3.5,-r,7,r+8);
      ctx.beginPath();ctx.moveTo(5,-r+4);ctx.lineTo(r*.24,-r+9);ctx.lineTo(r*.2,-r*.31);ctx.lineTo(5,-r*.23);ctx.closePath();ctx.fillStyle='#e5dfbd';ctx.fill();ctx.stroke();
      ctx.strokeStyle='#a29b79';ctx.lineWidth=1.5;
      for(let n=0;n<4;n++){const yy=-r+15+n*r*.15;ctx.beginPath();ctx.moveTo(5,yy);ctx.lineTo(r*.22,yy+3);ctx.stroke();}
      ctx.restore();
    }
    ellipse(ctx,0,0,11,11,'#715536');ellipse(ctx,-1,-1,7,7,'#c4a477');ctx.restore();
  }
  function drawFence(ctx,p){const x=p.x,y=p.base,w=p.w;ctx.fillStyle='#6e4829';ctx.fillRect(x,y-35,w,7);ctx.fillRect(x,y-16,w,6);ctx.fillStyle='#b28b51';ctx.fillRect(x,y-35,w,2);ctx.fillRect(x,y-16,w,2);for(let xx=x+4;xx<x+w;xx+=28){ctx.fillStyle='#583c29';ctx.fillRect(xx-2,y-45,11,45);ctx.fillStyle='#aa814b';ctx.fillRect(xx,y-44,6,44);ctx.fillStyle='#dfb578';ctx.fillRect(xx,y-44,2,40);ctx.fillStyle='#413629';ctx.fillRect(xx+2,y-32,2,2);ctx.fillRect(xx+2,y-13,2,2);}}
  function drawLamp(ctx,p,t){const x=p.x+p.w/2,y=p.base;const item=M.interactions.find(a=>a.id===p.interactable);const lit=p.interactable==='lantern'?(item?.active??false):true;
    ctx.fillStyle='#4c3d2b';ctx.fillRect(x-5,y-98,9,98);ctx.fillStyle='#9c7650';ctx.fillRect(x-4,y-97,3,95);ctx.fillStyle='#3b372e';ctx.fillRect(x-7,y-98,27,5);ctx.fillRect(x+17,y-98,3,12);ctx.fillRect(x+9,y-86,21,29);ctx.fillStyle=lit?'#ffd58b':'#78938c';ctx.fillRect(x+12,y-82,15,20);ctx.fillStyle='#3b372e';ctx.fillRect(x+17,y-82,3,22);ctx.fillRect(x+9,y-62,21,4);ctx.fillStyle='#c4a96c';ctx.fillRect(x+10,y-88,20,3);
    if(lit){const a=ctx.createRadialGradient(x+20,y-73,1,x+20,y-73,36);a.addColorStop(0,'#f8c35a44');a.addColorStop(1,'#f8c35a00');ctx.fillStyle=a;ctx.fillRect(x-20,y-113,80,80);}}
  function drawSign(ctx,p){const x=p.x,y=p.base;ctx.fillStyle='#4e3b28';ctx.fillRect(x+30,y-70,10,70);ctx.fillStyle='#b48b53';ctx.fillRect(x+32,y-70,3,68);for(const [yy,w,dir]of [[-74,70,1],[-48,63,-1]]){ctx.fillStyle='#5b422c';ctx.beginPath();ctx.moveTo(x,y+yy);ctx.lineTo(x+w-10,y+yy);ctx.lineTo(x+w,y+yy+11);ctx.lineTo(x+w-10,y+yy+22);ctx.lineTo(x,y+yy+22);ctx.closePath();ctx.fill();ctx.fillStyle='#ad824c';ctx.fillRect(x+4,y+yy+3,w-16,15);ctx.fillStyle='#e0c78d';ctx.font='bold 10px Georgia';ctx.textAlign='center';ctx.fillText(dir>0?'VILA  ›':'‹  CAIS',x+w/2-2,y+yy+15);}}
  function drawBench(ctx,p){const x=p.x,y=p.base;ctx.fillStyle='#4b3826';ctx.fillRect(x+7,y-28,7,28);ctx.fillRect(x+p.w-14,y-28,7,28);ctx.fillStyle='#bd965e';ctx.fillRect(x,y-28,p.w,10);ctx.fillStyle='#e3bb7c';ctx.fillRect(x,y-28,p.w,2);ctx.fillStyle='#6f4f31';ctx.fillRect(x+4,y-41,p.w-8,9);ctx.fillStyle='#bc9159';ctx.fillRect(x+4,y-41,p.w-8,3);}
  function drawPost(ctx,p){const x=p.x+p.w/2,y=p.base;ctx.fillStyle='#4b3624';ctx.fillRect(x-9,y-53,18,53);ctx.fillStyle='#ad824d';ctx.fillRect(x-7,y-52,9,52);ctx.fillStyle='#d3ab70';ctx.fillRect(x-6,y-50,3,48);ellipse(ctx,x,y-52,10,5,'#c49c60');ctx.strokeStyle='#c9b383';ctx.lineWidth=3;for(let k=0;k<3;k++){ctx.beginPath();ctx.moveTo(x-9,y-40+k*4);ctx.lineTo(x+9,y-38+k*4);ctx.stroke();}}

  function drawShip(ctx,p,x,y,t){
    const image=sprites[p.kind],pose=ambient.shipPose(t/1000,p.id),rigging=riggingSprites[p.kind];
    ctx.save();ctx.translate(x+p.w/2+pose.x,y+p.h*.78+pose.y);ctx.rotate(pose.rotation);ctx.translate(-p.w/2,-p.h*.78);
    if(p.flip){ctx.translate(p.w,0);ctx.scale(-1,1);}
    if(rigging){
      const split=rigging.split,topHeight=p.h*split/image.height;
      ctx.drawImage(image,0,split,image.width,image.height-split,0,topHeight,p.w,p.h-topHeight);
      ctx.save();ctx.translate(0,topHeight);ctx.scale(1,-1);
      ambient.cloth(ctx,rigging.image,[0,0,rigging.image.width,rigging.image.height],{x:0,y:0,w:p.w,h:topHeight},t/1000,{id:p.id+'-rigging',anchor:'top',amplitude:1.8});
      ctx.restore();
    }else ctx.drawImage(image,0,0,p.w,p.h);
    ctx.restore();
  }
  function drawProp(ctx,p,t,player){
    ctx.save();const y=p.y;
    const x=visualX(p);
    if(sprites[p.kind]){
      if(p.water)drawShip(ctx,p,x,y,t);
      else if((/^tree/.test(p.kind)||p.vegetation)&&root.DawnWind){root.DawnWind.draw(ctx,sprites[p.kind],p,x,y,t,true);}
      else if(p.flip){ctx.translate(x+p.w,y);ctx.scale(-1,1);ctx.drawImage(sprites[p.kind],0,0,p.w,p.h);}
      else ctx.drawImage(sprites[p.kind],x,y,p.w,p.h);
    }else if(p.kind==='fence')drawFence(ctx,p);else if(p.kind==='lamp')drawLamp(ctx,p,t);else if(p.kind==='sign')drawSign(ctx,p);else if(p.kind==='bench')drawBench(ctx,p);else if(p.kind==='post')drawPost(ctx,p);
    ctx.restore();
    if(p.kind==='lamp'){
      const item=p.interactable&&M.interactions.find(a=>a.id===p.interactable),lit=p.interactable==='lantern'?!!item?.active:true;
      const lx=x+p.w*.77,ly=y+p.h*.38;
      if(lit){const glow=ctx.createRadialGradient(lx,ly,1,lx,ly,24);glow.addColorStop(0,'#f5bc4c35');glow.addColorStop(1,'#f5bc4c00');ctx.fillStyle=glow;ctx.fillRect(lx-24,ly-24,48,48);}
      else{ctx.fillStyle='#39585bdb';ctx.fillRect(x+p.w*.64,y+p.h*.325,p.w*.27,p.h*.115);}
    }
    if(/^tree/.test(p.kind)){
      const footX=p.x+p.w/2;
      ctx.save();ctx.globalAlpha=.7;ctx.lineWidth=1.7;
      for(let j=0;j<6;j++){const bx=footX-16+j*6;ctx.strokeStyle=j%2?'#799b43':'#567e3d';ctx.beginPath();ctx.moveTo(bx,p.base+1);ctx.quadraticCurveTo(bx-2,p.base-3,bx-4+(j%3),p.base-5-(j%2)*3);ctx.stroke();}
      ctx.restore();
    }
    if(p.kind==='mill')drawWindmill(ctx,p,t);
    const item=p.interactable&&M.interactions.find(a=>a.id===p.interactable);
    if(item?.active&&['supplies','market'].includes(p.kind)){
      ctx.strokeStyle='#f5d07a';ctx.lineWidth=2;ctx.strokeRect(x+p.w*.16,y+p.h*.48,p.w*.62,p.h*.43);
    }
    if(player&&item&&Math.hypot(player.x-item.x,player.y-item.y)<item.radius+20){
      ellipse(ctx,item.x,item.y+3,21,9,'#ffe3a226');ctx.strokeStyle='#f5e0a4';ctx.lineWidth=1.6;ctx.beginPath();ctx.ellipse(item.x,item.y+3,21,9,0,0,TAU);ctx.stroke();
    }
  }
  function playerFrame(p,t){
    const meta=root.DawnLuffyMetadata,kind=p.walking?'walk':'idle',clip=meta.clips[kind+'_brawler_bare'];
    const dir=['north','south','east','west'].includes(p.dir)?p.dir:'south',sourceDir=dir==='west'?'east':dir;
    const n=Math.floor(t*clip.fps/1000)%8,frame=clip.frames[sourceDir][n],info=clip.directions[sourceDir];
    const key='luffy'+kind[0].toUpperCase()+kind.slice(1)+sourceDir[0].toUpperCase()+sourceDir.slice(1);
    const scale=meta.runtimeWorldHeight/info.bodyHeight,offset=p.walking?(meta.worldPresentation.walkOffsets.walk_brawler_bare[dir]?.[n]||0):0;
    return{key,n,rect:frame.rect,pivot:frame.anchor,scale,offset,mirror:dir==='west'};
  }
  function drawPlayer(ctx,p,t,silhouette=false){
    const f=playerFrame(p,t),x=p.x,y=p.y;
    ctx.save();ctx.translate(x+f.offset*f.scale,y);
    if(silhouette)ctx.globalAlpha=.24;
    else ellipse(ctx,0,1,16,5,'#21372b42');
    if(f.mirror)ctx.scale(-1,1);
    if(silhouette){
      const key=f.key+'_'+f.n;
      if(!luffySilhouettes[key]){const c=canvas(512,512),ct=c.getContext('2d');ct.drawImage(images[f.key],...f.rect,0,0,512,512);ct.globalCompositeOperation='source-in';ct.fillStyle='#fff5c9';ct.fillRect(0,0,512,512);luffySilhouettes[key]=c;}
      ctx.drawImage(luffySilhouettes[key],-f.pivot[0]*f.scale,-f.pivot[1]*f.scale,512*f.scale,512*f.scale);
    }else ctx.drawImage(images[f.key],...f.rect,-f.pivot[0]*f.scale,-f.pivot[1]*f.scale,512*f.scale,512*f.scale);
    ctx.restore();
    if(!silhouette&&p.interaction?.kind==='fish'&&p.interaction.active){
      const fx=x+82,fy=y+38+Math.sin(t*.002)*2;ctx.strokeStyle='#95754b';ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(x+16,y-51);ctx.lineTo(x+57,y-88);ctx.stroke();ctx.strokeStyle='#e8dcc1';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x+57,y-88);ctx.quadraticCurveTo(x+93,y-12,fx,fy);ctx.stroke();ellipse(ctx,fx,fy,3,4,'#ece1bc');ellipse(ctx,fx,fy-2,3,2,'#bf5e43');
    }
  }
  function waterAnimation(ctx,t,camera){
    const x=Math.max(0,Math.floor(camera.x)-8),endX=Math.min(M.width,camera.x+camera.width+8);
    const y0=Math.max(0,Math.floor(camera.y/20)*20),y1=Math.min(M.height,camera.y+camera.height+20),w=endX-x;
    ctx.save();
    // The pier floor is cached with the ground and must stay above moving water.
    ctx.beginPath();ctx.rect(0,0,M.width,M.height);ctx.rect(M.pier.x-4,M.pier.y-2,M.pier.w+8,M.pier.h+8);ctx.clip('evenodd');
    if(waterTexture&&w>0){
      const sx=waterTexture.width/M.width,sy=waterTexture.height/M.height;
      ctx.globalAlpha=.9;
      for(let y=y0;y<y1;y+=20){
        const h=Math.min(20,M.height-y),shift=Math.sin(y*.013+t*.00115)*3.3+Math.sin(y*.031-t*.0007)*1.2;
        ctx.drawImage(waterTexture,x*sx,y*sy,w*sx,h*sy,x+shift,y,w,h+.4);
      }
      // Existing surf brightens gently; its authored shoreline is preserved.
      ctx.globalCompositeOperation='screen';ctx.globalAlpha=.12+Math.sin(t*.0017)*.045;
      ctx.drawImage(foamTexture,0,0,M.width,M.height);ctx.globalCompositeOperation='source-over';
    }
    // Sparse travelling crests, placed only over verified water pixels.
    ctx.lineWidth=1.5;
    for(let i=0;i<42;i++){
      const phase=(t*.00017+i*.61803398875)%1;
      const bx=(i*337+173)%M.width,by=1170+((i*193+71)%1120);
      const px=bx+phase*32,py=by+phase*13,len=45+(i%5)*15;
      if(px+len<camera.x||px>camera.x+camera.width||py<camera.y||py>camera.y+camera.height)continue;
      if(!waterAt(px,py)||!waterAt(px+len/2,py-6)||!waterAt(px+len,py-11))continue;
      ctx.globalAlpha=Math.sin(phase*Math.PI)*.24;ctx.strokeStyle='#e3fff7';ctx.beginPath();ctx.moveTo(px,py);ctx.bezierCurveTo(px+len*.25,py+2,px+len*.6,py-11,px+len,py-9);ctx.stroke();
    }
    root.DawnShoreMotion?.draw(ctx,shore,t,camera,true);
    ctx.restore();
  }
  function atmosphere(ctx,t,camera){
    for(let i=0;i<3;i++){
      const x=1850+((t*.016+i*370)%1250),y=1910+Math.sin(t*.00021+i)*120;
      ctx.strokeStyle='#f9fbefb0';ctx.lineWidth=2;const flap=Math.sin(t*.006+i)*3;
      ctx.beginPath();ctx.moveTo(x-9,y-flap);ctx.quadraticCurveTo(x-5,y-4,x,y);ctx.quadraticCurveTo(x+5,y-4,x+9,y-flap);ctx.stroke();
    }
  }
  // World-space stages let the actual game depth-sort scenery with all actors.
  function drawGround(ctx,camera,t=0){
    if(!ready)return false;
    ctx.save();ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    const x=Math.max(0,Math.floor(camera.x)),y=Math.max(0,Math.floor(camera.y)),w=Math.max(0,Math.min(M.width,camera.x+camera.width)-x),h=Math.max(0,Math.min(M.height,camera.y+camera.height)-y);
    if(w&&h){ctx.drawImage(groundImage,x,y,w,h,x,y,w,h);waterAnimation(ctx,t,camera);ctx.drawImage(shadowImage,x,y,w,h,x,y,w,h);}
    ambient.sand(ctx,sandZones,t/1000,camera);
    ctx.restore();return true;
  }
  function draw(ctx,camera,t=0,player=null,opts={}){
    const cw=camera.width*camera.zoom,ch=camera.height*camera.zoom;ctx.save();ctx.fillStyle='#419c9c';ctx.fillRect(0,0,cw,ch);if(!ready){ctx.restore();return;}
    // Ambient time freezes at its last pose. The actor keeps the original clock.
    // A minimap snapshot must not rewind the live clock's source timestamp.
    const motionTime=opts.snapshot?t:ambientClock.sample(t/1000,!waterMotion)*1000;
    ctx.scale(camera.zoom,camera.zoom);ctx.translate(-camera.x,-camera.y);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    drawGround(ctx,camera,motionTime);
    const visible=M.objects.filter(p=>visualX(p)+p.w+160>camera.x&&visualX(p)-160<camera.x+camera.width&&p.base+40>camera.y&&p.y-160<camera.y+camera.height);
    const list=visible.map(p=>({base:p.base,prop:p}));if(player)list.push({base:player.y,player});list.sort((a,b)=>a.base-b.base);
    for(const o of list)if(o.player)drawPlayer(ctx,player,t);else drawProp(ctx,o.prop,motionTime,player);
    if(player&&visible.some(p=>p.base>player.y&&player.x>visualX(p)+12&&player.x<visualX(p)+p.w-12&&player.y-70>p.y+10&&player.y<p.base-15))drawPlayer(ctx,player,t,true);
    atmosphere(ctx,motionTime,camera);
    if(opts.debug){
      for(const p of visible)for(const f of p.feet){ctx.fillStyle='#e3634744';ctx.fillRect(f.x,f.y,f.w,f.h);ctx.strokeStyle='#ffb680';ctx.lineWidth=1.5;ctx.strokeRect(f.x,f.y,f.w,f.h);}
      for(const i of M.interactions){ctx.strokeStyle='#73d7d49e';ctx.beginPath();ctx.arc(i.x,i.y,i.radius,0,TAU);ctx.stroke();}
      ctx.fillStyle='#fff5c5';for(const p of visible)ctx.fillRect(p.x+p.w/2-4,p.base-1,8,2);
    }ctx.restore();
  }
  function renderOverview(c){if(!ready)return;const ctx=c.getContext('2d'),zoom=Math.min(c.width/M.width,c.height/M.height);ctx.clearRect(0,0,c.width,c.height);draw(ctx,{x:0,y:0,width:c.width/zoom,height:c.height/zoom,zoom},3100,{x:1020,y:1230,dir:'south',walking:false},{overview:true,snapshot:true});}
  function getLayerCounts(){return{terrain:6,objects:M.objects.length,colliders:feet.length,interactions:M.interactions.length,trees:M.objects.filter(p=>/^tree/.test(p.kind)).length,vegetation:M.objects.filter(p=>p.vegetation).length,buildings:M.objects.filter(p=>['bar','cottage','cottageGreen','mill','fisher','smith','market'].includes(p.kind)).length,animated:1+M.objects.filter(p=>/^tree/.test(p.kind)||p.vegetation||p.water||p.kind==='mill').length,shadows:M.objects.filter(p=>!p.water).length};}
  root.DawnWorld={init,draw,layers:{ground:drawGround,prop(ctx,p,t,camera){drawProp(ctx,p,t,null,camera);},foreground(ctx,camera,t){atmosphere(ctx,t,camera);}},isWalkable,findPath,move,renderOverview,getLayerCounts,setWaterMotion(enabled){waterMotion=!!enabled;return waterMotion;},get waterMotion(){return waterMotion;},get assetsReady(){return ready;},get groundCanvas(){return ground;},get shadowCanvas(){return shadows;}};
  if(typeof module!=='undefined')module.exports=root.DawnWorld;
})(globalThis);
