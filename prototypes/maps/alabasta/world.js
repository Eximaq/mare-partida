/* Independent Alabasta presentation and preview-only navigation. */
'use strict';
((root)=>{
const M=root.AlabastaMap||(typeof require==='function'?require('./map-data.js'):null);
if(!M)throw new Error('Carregue map-data.js antes de world.js.');
const feet=M.feet,TAU=Math.PI*2;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
function floor(x,y){return x>=0&&y>=0&&x<=M.width&&y<=M.height&&M.walkableAreas.some(p=>M.inside(x,y,p))&&!M.waterAreas.some(p=>M.inside(x,y,p))&&!M.solidAreas.some(p=>M.inside(x,y,p));}
  function isWalkable(x,y,r=10){
    if(!Number.isFinite(x)||!Number.isFinite(y)||!floor(x,y))return false;
    for(let i=0;i<8;i++){const a=i*TAU/8;if(!floor(x+Math.cos(a)*r,y+Math.sin(a)*r))return false;}
    for(const f of feet){const dx=Math.max(f.x-x,0,x-f.x-f.w),dy=Math.max(f.y-y,0,y-f.y-f.h);if((dx===0&&dy===0)||dx*dx+dy*dy<r*r-1e-6)return false;}return true;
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

let ready=false,loadPromise=null,images={},terrain=null,groundImage=null,shadows=null,motionEnabled=!(root.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
const sprites={},silhouettes={};let clock=null,envTime=0;
const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
function ellipse(ctx,x,y,rx,ry,color){ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,TAU);ctx.fill();}
function visible(p,camera,pad=30){return p.x+p.w+pad>=camera.x&&p.x-pad<=camera.x+camera.width&&p.base+pad>=camera.y&&p.y-pad<=camera.y+camera.height;}
function freeze(surface){return new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(new Error('Falha ao preparar o terreno'));image.src=surface.toDataURL('image/png');});}
async function init(){if(ready)return;if(loadPromise)return loadPromise;loadPromise=(async()=>{
 const embedded=root.ALABASTA_EMBEDDED_ASSETS||{};
 await Promise.all(Object.entries(M.assets).map(([key,url])=>new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>{images[key]=image;resolve();};image.onerror=()=>reject(new Error('Não foi possível carregar '+url));image.src=embedded[key]||url;})));
 if(!root.AlabastaTerrain||!root.AlabastaAmbient)throw new Error('Módulos de terreno e ambiente ausentes.');
 for(const [key,entry]of Object.entries(M.atlas)){const rect=entry.rect,c=canvas(rect[2],rect[3]);c.getContext('2d').drawImage(images[entry.sheet],...rect,0,0,rect[2],rect[3]);sprites[key]=await freeze(c);}
 terrain=root.AlabastaTerrain.build(M,images.materials,canvas);groundImage=await freeze(terrain.ground);shadows=await freeze(terrain.shadows);
 clock=root.AlabastaAmbient.createClock();ready=true;
 })();return loadPromise;}
function drawProp(ctx,p,t,player){const sprite=sprites[p.kind];if(!sprite)return;
 const item=p.interactable&&M.interactions.find(i=>i.id===p.interactable);
 root.AlabastaAmbient.drawSprite(ctx,sprite,item&&p.animation==='fire'?{...p,active:item.active}:p,t,true);
 if(item&&player&&Math.hypot(player.x-item.x,player.y-item.y)<item.radius+15){ctx.save();ctx.lineWidth=1.4;ctx.strokeStyle='#fff1b7aa';ctx.fillStyle='#f1d07f20';ctx.beginPath();ctx.ellipse(item.x,item.y+2,20,8,0,0,TAU);ctx.fill();ctx.stroke();ctx.restore();}
}
function playerFrame(p,t){
 const meta=root.DawnLuffyMetadata;if(!meta)return null;
 const kind=p.walking?'walk':'idle',clip=meta.clips[kind+'_brawler_bare'],dir=['north','south','east','west'].includes(p.dir)?p.dir:'south',sourceDir=dir==='west'?'east':dir;
 const n=Math.floor(t*clip.fps/1000)%8,frame=clip.frames[sourceDir][n],info=clip.directions[sourceDir];
 const key='luffy'+kind[0].toUpperCase()+kind.slice(1)+sourceDir[0].toUpperCase()+sourceDir.slice(1),scale=meta.runtimeWorldHeight/info.bodyHeight;
 const offset=p.walking?(meta.worldPresentation.walkOffsets.walk_brawler_bare[dir]?.[n]||0):0;
 return{key,n,rect:frame.rect,pivot:frame.anchor,scale,offset,mirror:dir==='west'};
}
function drawPlayer(ctx,p,t,silhouette=false){const f=playerFrame(p,t);if(!f)return;
 ctx.save();ctx.translate(p.x+f.offset*f.scale,p.y);if(silhouette)ctx.globalAlpha=.26;else ellipse(ctx,0,1,15,5,'#5b493d45');if(f.mirror)ctx.scale(-1,1);
 if(silhouette){const key=f.key+'_'+f.n;if(!silhouettes[key]){const c=canvas(512,512),ct=c.getContext('2d');ct.drawImage(images[f.key],...f.rect,0,0,512,512);ct.globalCompositeOperation='source-in';ct.fillStyle='#fff0b9';ct.fillRect(0,0,512,512);silhouettes[key]=c;}ctx.drawImage(silhouettes[key],-f.pivot[0]*f.scale,-f.pivot[1]*f.scale,512*f.scale,512*f.scale);}
 else ctx.drawImage(images[f.key],...f.rect,-f.pivot[0]*f.scale,-f.pivot[1]*f.scale,512*f.scale,512*f.scale);
 ctx.restore();
}
function draw(ctx,camera,t=0,player=null,opts={}){
 const cw=camera.width*camera.zoom,ch=camera.height*camera.zoom;ctx.save();ctx.fillStyle='#d9b77d';ctx.fillRect(0,0,cw,ch);if(!ready){ctx.restore();return;}
 const paused=!motionEnabled||!!root.document?.hidden;envTime=clock.sample(t/1000,paused);
 ctx.scale(camera.zoom,camera.zoom);ctx.translate(-camera.x,-camera.y);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
 const x=Math.max(0,Math.floor(camera.x)),y=Math.max(0,Math.floor(camera.y)),w=Math.max(0,Math.min(M.width,camera.x+camera.width)-x),h=Math.max(0,Math.min(M.height,camera.y+camera.height)-y);
 if(w&&h){ctx.drawImage(groundImage,x,y,w,h,x,y,w,h);root.AlabastaAmbient.water(ctx,terrain,envTime,camera,true);root.AlabastaAmbient.draw(ctx,envTime,camera,M,true);ctx.drawImage(shadows,x,y,w,h,x,y,w,h);}
 const props=M.objects.filter(p=>visible(p,camera)),list=props.map(p=>({base:p.base,prop:p}));if(player)list.push({base:player.y,player});list.sort((a,b)=>a.base-b.base);
 for(const entry of list)if(entry.player)drawPlayer(ctx,player,t);else drawProp(ctx,entry.prop,envTime,player);
 if(player&&props.some(p=>p.h>100&&p.base>player.y&&player.x>p.x+10&&player.x<p.x+p.w-10&&player.y-70>p.y+10&&player.y<p.base-15))drawPlayer(ctx,player,t,true);
 if(opts.debug){for(const f of feet){ctx.fillStyle='#b5533540';ctx.strokeStyle='#8b311d';ctx.lineWidth=1;ctx.fillRect(f.x,f.y,f.w,f.h);ctx.strokeRect(f.x,f.y,f.w,f.h);}for(const i of M.interactions){ctx.strokeStyle='#237f7f';ctx.beginPath();ctx.arc(i.x,i.y,i.radius,0,TAU);ctx.stroke();}}
 ctx.restore();
}
function renderOverview(c){if(!ready)return;const ctx=c.getContext('2d'),zoom=Math.min(c.width/M.width,c.height/M.height);draw(ctx,{x:0,y:0,width:c.width/zoom,height:c.height/zoom,zoom},3100,{...M.spawn,dir:'south',walking:false},{overview:true});}
function getLayerCounts(){return{terrain:6,objects:M.objects.length,colliders:feet.length,interactions:M.interactions.length,trees:M.objects.filter(p=>['palmA','palmB','acacia'].includes(p.kind)).length,vegetation:M.objects.filter(p=>p.kind==='shrub'||p.kind==='cactus').length,animated:M.objects.filter(p=>p.wind||p.animation).length+2};}
const api={init,draw,drawProp,isWalkable,findPath,move,renderOverview,getLayerCounts,setWaterMotion(enabled){motionEnabled=!!enabled;return motionEnabled;},get waterMotion(){return motionEnabled;},get environmentTime(){return envTime;},get assetsReady(){return ready;},get groundCanvas(){return terrain?.ground;},get terrain(){return terrain;},get sprites(){return sprites;}};
root.AlabastaWorld=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
