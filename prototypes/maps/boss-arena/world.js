/* Layered terrain, independent sprites, foot collision and depth sorting. */
'use strict';
((root)=>{
  const M=root.BossPreviewMap;if(!M)throw new Error('Carregue preview-data.js antes de world.js.');
  const feet=M.objects.flatMap(p=>p.feet||[]),TAU=Math.PI*2;
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const inRect=(x,y,r)=>x>=r.x&&y>=r.y&&x<=r.x+r.w&&y<=r.y+r.h;
  function floor(x,y){return x>=0&&y>=0&&x<=M.width&&y<=M.height&&M.walkableAreas.some(shape=>M.inside(x,y,shape));}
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

  const R=root.MareBossArenaLiving,images={},silhouettes={};
  const base=typeof document==='undefined'?null:document.currentScript?.src;
  const makeCanvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
  let ready=false,pending=null,lastTime=0,ambientEnabled=!(root.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  function ellipse(c,x,y,rx,ry,color){c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);c.fill();}
  function init(){
    if(pending)return pending;
    pending=Promise.all([R.prepare(),...Object.entries(M.assets).map(([key,path])=>new Promise((resolve,reject)=>{
      const im=new Image();images[key]=im;im.onload=resolve;im.onerror=()=>reject(new Error('Falha no sprite '+key));
      im.src=root.BOSS_ARENA_EMBEDDED_ASSETS?.[key]||(base?new URL(path,base).href:path);
    }))]).then(()=>{if(R.state()!=='ready')throw new Error('O cenário da masmorra não ficou pronto.');ready=true;return true;});
    return pending;
  }
  function playerFrame(p,t){
    const meta=root.DawnLuffyMetadata,kind=p.walking?'walk':'idle',clip=meta.clips[kind+'_brawler_bare'];
    const dir=['north','south','east','west'].includes(p.dir)?p.dir:'south',sourceDir=dir==='west'?'east':dir;
    const n=Math.floor(Math.max(0,t)*clip.fps/1000)%8,frame=clip.frames[sourceDir][n],info=clip.directions[sourceDir];
    const key='luffy'+kind[0].toUpperCase()+kind.slice(1)+sourceDir[0].toUpperCase()+sourceDir.slice(1);
    const scale=meta.runtimeWorldHeight/info.bodyHeight,offset=p.walking?(meta.worldPresentation.walkOffsets.walk_brawler_bare[dir]?.[n]||0):0;
    return{key,n,rect:frame.rect,pivot:frame.anchor,scale,offset,mirror:dir==='west'};
  }
  function drawPlayer(c,p,t,silhouette=false){
    const f=playerFrame(p,t);c.save();c.translate(p.x+f.offset*f.scale,p.y);
    if(silhouette)c.globalAlpha=.23;else ellipse(c,0,1,16,5,'#172d3444');
    if(f.mirror)c.scale(-1,1);
    if(silhouette){
      const key=f.key+'_'+f.n;
      if(!silhouettes[key]){const s=makeCanvas(512,512),sc=s.getContext('2d');sc.drawImage(images[f.key],...f.rect,0,0,512,512);sc.globalCompositeOperation='source-in';sc.fillStyle='#fff1bc';sc.fillRect(0,0,512,512);silhouettes[key]=s;}
      c.drawImage(silhouettes[key],-f.pivot[0]*f.scale,-f.pivot[1]*f.scale,512*f.scale,512*f.scale);
    }else c.drawImage(images[f.key],...f.rect,-f.pivot[0]*f.scale,-f.pivot[1]*f.scale,512*f.scale,512*f.scale);
    c.restore();
  }
  function draw(c,camera,t=0,player=null,options={}){
    lastTime=t;const zoom=camera.zoom||1;c.save();c.fillStyle='#124950';c.fillRect(0,0,camera.width*zoom,camera.height*zoom);
    if(!ready){c.restore();return;}
    c.scale(zoom,zoom);c.translate(-camera.x,-camera.y);c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
    const sec=t/1000,paused=!ambientEnabled;
    R.ground(c,camera,camera.width,camera.height,sec,paused);
    const props=R.props().filter(p=>p.x+p.w+180>=camera.x&&p.x-180<=camera.x+camera.width&&p.base+100>=camera.y&&p.y-180<=camera.y+camera.height);
    const list=props.map(p=>({base:p.base??p.y+p.h,prop:p}));if(player)list.push({base:player.y,player});
    list.sort((a,b)=>a.base-b.base);
    for(const item of list){if(item.player)drawPlayer(c,item.player,t);else R.prop(c,item.prop,sec,paused);}
    R.foreground(c,camera,camera.width,camera.height,sec,paused);
    if(player&&props.some(p=>p.base>player.y&&p.x<player.x+12&&p.x+p.w>player.x-12&&p.y<player.y-12&&p.base>player.y-65))drawPlayer(c,player,t,true);
    if(options.debug){c.strokeStyle='#e06858';c.lineWidth=1.3;for(const f of feet)c.strokeRect(f.x,f.y,f.w,f.h);}
    c.restore();
  }
  function renderOverview(target){
    const zoom=Math.min(target.width/M.width,target.height/M.height);
    draw(target.getContext('2d'),{x:0,y:0,width:target.width/zoom,height:target.height/zoom,zoom},lastTime,{...M.overviewPoint},{});
  }
  function getLayerCounts(){const props=R.props();return{objects:props.length,colliders:feet.length,interactions:M.interactions.length,terrain:6,
    fires:props.filter(p=>p.fire||p.brazier).length,clothPanels:props.reduce((n,p)=>n+(p.clothRegions?.length||0),0)};}
  root.BossPreviewWorld={init,draw,isWalkable,findPath,move,renderOverview,getLayerCounts,
    setWaterMotion(value){ambientEnabled=!!value;return ambientEnabled;},get waterMotion(){return ambientEnabled;},get assetsReady(){return ready;}};
})(globalThis);
