/* Layered terrain, independent sprites, foot collision and depth sorting. */
'use strict';
((root)=>{
  const M=root.OrangeMap;if(!M)throw new Error('Carregue map-data.js antes de world.js.');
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
  const sprites={},shadowSprites={},luffySilhouettes={};
  const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
  function ellipse(ctx,x,y,rx,ry,color){ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,TAU);ctx.fill();}
  function polygon(ctx,points){ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();}
  function createSprites(){
    for(const [name,entry]of Object.entries(M.atlas)){
      const rect=entry.rect,c=canvas(rect[2],rect[3]),ct=c.getContext('2d');
      ct.drawImage(images[entry.sheet],...rect,0,0,rect[2],rect[3]);sprites[name]=c;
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
    if(!root.OrangeTerrain)throw new Error('Carregue terrain.js antes de world.js.');
    const terrain=root.OrangeTerrain.build(M,images.materials,canvas,images.groundDetails);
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
    // Mooring follows this map's harbor data; it never changes navigable floor.
    for(const m of (M.mooredRopes||[])){c.strokeStyle='#b7a579';c.lineWidth=2.5;c.beginPath();c.moveTo(...m.from);c.quadraticCurveTo(...m.control,...m.to);c.stroke();}
    makeShadows();
  }
  function makeShadows(){
    const c=shadows.getContext('2d');c.clearRect(0,0,M.width,M.height);
    for(const p of M.objects){if(p.water)continue;
      if(shadowSprites[p.kind]){
        const tree=/^tree/.test(p.kind),sh=shadowSprites[p.kind];
        // Keep the soft filter local instead of rasterizing the full world once
        // per prop. The margin includes the shear and four blur radii.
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
    const embedded=root.ORANGE_EMBEDDED_ASSETS||{};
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
    if(options.includeHero===false){
      // The live game owns its character and needs only immutable scene layers.
      images={};
      for(const key of Object.keys(shadowSprites)){shadowSprites[key].width=1;delete shadowSprites[key];}
    }
    ready=true;
  })();return loadPromise;}
  function drawProp(ctx,p,t,player,camera){
    ctx.save();let y=p.y;
    if(p.water&&waterMotion)y+=Math.sin(t*.0014+p.x)*2.3;
    const x=visualX(p);
    if(sprites[p.kind]){
      if((/^tree/.test(p.kind)||p.vegetation)&&root.OrangeWind){root.OrangeWind.draw(ctx,sprites[p.kind],p,x,y,t,waterMotion);}
      else if(root.OrangeAmbient?.drawSprite(ctx,sprites[p.kind],p,x,y,t,waterMotion)){}
      else if(p.flip){ctx.translate(x+p.w,y);ctx.scale(-1,1);ctx.drawImage(sprites[p.kind],0,0,p.w,p.h);}
      else ctx.drawImage(sprites[p.kind],x,y,p.w,p.h);
    }
    ctx.restore();
    if(/^tree/.test(p.kind)){
      const footX=p.x+p.w/2;
      ctx.save();ctx.globalAlpha=.7;ctx.lineWidth=1.7;
      for(let j=0;j<6;j++){const bx=footX-16+j*6;ctx.strokeStyle=j%2?'#799b43':'#567e3d';ctx.beginPath();ctx.moveTo(bx,p.base+1);ctx.quadraticCurveTo(bx-2,p.base-3,bx-4+(j%3),p.base-5-(j%2)*3);ctx.stroke();}
      ctx.restore();
    }
    const item=p.interactable&&M.interactions.find(a=>a.id===p.interactable);
    const lit=!(p.lantern&&item?.kind==='lantern')||!!item.active;
    root.OrangeAmbient?.drawObject(ctx,p,x,y,t,waterMotion,camera,lit);
    if(item?.active&&item.kind==='supplies'){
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
    if(!waterMotion)return;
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
    root.OrangeShoreMotion?.draw(ctx,shore,t,camera,waterMotion);
    ctx.restore();
  }
  function atmosphere(ctx,t,camera){root.OrangeAmbient?.drawAtmosphere(ctx,M,t,camera,waterMotion);}
  // World-space stages let the actual game depth-sort scenery with all actors.
  function drawGround(ctx,camera,t=0){
    if(!ready)return false;
    ctx.save();ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    const x=Math.max(0,Math.floor(camera.x)),y=Math.max(0,Math.floor(camera.y)),w=Math.max(0,Math.min(M.width,camera.x+camera.width)-x),h=Math.max(0,Math.min(M.height,camera.y+camera.height)-y);
    if(w&&h){ctx.drawImage(groundImage,x,y,w,h,x,y,w,h);waterAnimation(ctx,t,camera);ctx.drawImage(shadowImage,x,y,w,h,x,y,w,h);}
    ctx.restore();return true;
  }
  function draw(ctx,camera,t=0,player=null,opts={}){
    const cw=camera.width*camera.zoom,ch=camera.height*camera.zoom;ctx.save();ctx.fillStyle='#419c9c';ctx.fillRect(0,0,cw,ch);if(!ready){ctx.restore();return;}
    ctx.scale(camera.zoom,camera.zoom);ctx.translate(-camera.x,-camera.y);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    drawGround(ctx,camera,t);
    const visible=M.objects.filter(p=>visualX(p)+p.w+160>camera.x&&visualX(p)-160<camera.x+camera.width&&p.base+40>camera.y&&p.y-160<camera.y+camera.height);
    const list=visible.map(p=>({base:p.base,prop:p}));if(player)list.push({base:player.y,player});list.sort((a,b)=>a.base-b.base);
    for(const o of list)if(o.player)drawPlayer(ctx,player,t);else drawProp(ctx,o.prop,t,player,camera);
    if(player&&visible.some(p=>p.base>player.y&&player.x>visualX(p)+12&&player.x<visualX(p)+p.w-12&&player.y-70>p.y+10&&player.y<p.base-15))drawPlayer(ctx,player,t,true);
    atmosphere(ctx,t,camera);
    if(opts.debug){
      for(const p of visible)for(const f of p.feet){ctx.fillStyle='#e3634744';ctx.fillRect(f.x,f.y,f.w,f.h);ctx.strokeStyle='#ffb680';ctx.lineWidth=1.5;ctx.strokeRect(f.x,f.y,f.w,f.h);}
      for(const i of M.interactions){ctx.strokeStyle='#73d7d49e';ctx.beginPath();ctx.arc(i.x,i.y,i.radius,0,TAU);ctx.stroke();}
      ctx.fillStyle='#fff5c5';for(const p of visible)ctx.fillRect(p.x+p.w/2-4,p.base-1,8,2);
    }ctx.restore();
  }
  function renderOverview(c){if(!ready)return;const ctx=c.getContext('2d'),zoom=Math.min(c.width/M.width,c.height/M.height);ctx.clearRect(0,0,c.width,c.height);draw(ctx,{x:0,y:0,width:c.width/zoom,height:c.height/zoom,zoom},3100,{...(M.overviewPoint||M.spawn),dir:'south',walking:false},{overview:true});}
  function getLayerCounts(){
    return{terrain:6,objects:M.objects.length,colliders:feet.length,interactions:M.interactions.length,
      trees:M.objects.filter(p=>/^tree/.test(p.kind)).length,vegetation:M.objects.filter(p=>p.vegetation).length,
      buildings:M.objects.filter(p=>p.building).length,
      animated:1+M.objects.filter(p=>/^tree/.test(p.kind)||p.vegetation||p.water||p.breathing||p.fountain||p.flag||p.clothRegions?.length||p.bunting||p.fire||p.smoke||p.lantern).length,
      flags:M.objects.reduce((n,p)=>n+(p.flag?1:0)+(p.clothRegions||[]).filter(r=>r.role==='flag').length,0),
      clothPanels:M.objects.reduce((n,p)=>n+(p.clothRegions||[]).length,0),fires:M.objects.filter(p=>p.fire).length,
      chimneys:M.objects.filter(p=>p.smoke).length,fountains:M.objects.filter(p=>p.fountain).length,
      lanterns:M.objects.filter(p=>p.lantern).length,characters:M.objects.filter(p=>p.breathing).length,
      vessels:M.objects.filter(p=>p.water).length,shadows:M.objects.filter(p=>!p.water).length};
  }
  root.OrangeWorld={init,draw,layers:{ground:drawGround,prop(ctx,p,t,camera){drawProp(ctx,p,t,null,camera);},foreground(ctx,camera,t){atmosphere(ctx,t,camera);}},isWalkable,findPath,move,renderOverview,getLayerCounts,setWaterMotion(enabled){waterMotion=!!enabled;return waterMotion;},get waterMotion(){return waterMotion;},get assetsReady(){return ready;},get groundCanvas(){return ground;},get shadowCanvas(){return shadows;}};
  if(typeof module!=='undefined')module.exports=root.OrangeWorld;
})(globalThis);
