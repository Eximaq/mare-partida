/* Layered Rare Island renderer. Reuses only the PR's ambient infrastructure and
 * the existing reference hero; all map geometry, ground and scene art are original. */
'use strict';
((root)=>{
  const M=root.RareMap||(typeof require==='function'?require('./map-data.js'):null);
  const ambient=root.MareAmbientMotion||(typeof require==='function'?require('../../../world-ambient-motion.js'):null);
  if(!M||!ambient)throw new Error('Carregue os dados da ilha e world-ambient-motion.js.');
  const TAU=Math.PI*2,feet=M.objects.flatMap(p=>p.feet||[]),grids=new Map();
  const inRect=(x,y,r)=>x>=r.x&&y>=r.y&&x<=r.x+r.w&&y<=r.y+r.h;
  function floor(x,y){return Number.isFinite(x)&&Number.isFinite(y)&&x>=0&&y>=0&&x<=M.width&&y<=M.height&&(inRect(x,y,M.pier)||M.inside(x,y,M.land));}
  function isWalkable(x,y,r=10){
    if(!floor(x,y))return false;
    for(let i=0;i<8;i++){const a=i*TAU/8;if(!floor(x+Math.cos(a)*r,y+Math.sin(a)*r))return false;}
    for(const f of feet){const dx=Math.max(f.x-x,0,x-f.x-f.w),dy=Math.max(f.y-y,0,y-f.y-f.h);if(dx*dx+dy*dy<r*r-1e-6)return false;}return true;
  }
  function move(x,y,dx,dy,r=10){
    if(![x,y,dx,dy,r].every(Number.isFinite))return{x,y};
    const n=Math.max(1,Math.ceil(Math.hypot(dx,dy)/4));dx/=n;dy/=n;
    for(let i=0;i<n;i++){if(isWalkable(x+dx,y+dy,r)){x+=dx;y+=dy;}else{if(isWalkable(x+dx,y,r))x+=dx;if(isWalkable(x,y+dy,r))y+=dy;}}return{x,y};
  }
  function clear(a,b,r=10){const n=Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/5);for(let i=0;i<=n;i++){const u=n?i/n:0;if(!isWalkable(a.x+(b.x-a.x)*u,a.y+(b.y-a.y)*u,r))return false;}return true;}
  function gridFor(r){
    if(grids.has(r))return grids.get(r);const cols=M.width/M.step,rows=M.height/M.step,grid=new Uint8Array(cols*rows);
    for(let y=0;y<rows;y++)for(let x=0;x<cols;x++)grid[y*cols+x]=isWalkable(x*M.step+M.step/2,y*M.step+M.step/2,r)?1:0;
    const value={grid,cols,rows};grids.set(r,value);return value;
  }
  function findPath(sx,sy,tx,ty,r=10){
    if(![sx,sy,tx,ty].every(Number.isFinite)||!isWalkable(sx,sy,r))return[];
    const start={x:sx,y:sy};let end={x:tx,y:ty};
    if(!isWalkable(tx,ty,r)){
      let nearest=null,dmin=Infinity;for(let d=16;d<=96;d+=16)for(let a=0;a<TAU;a+=TAU/24){const x=tx+Math.cos(a)*d,y=ty+Math.sin(a)*d;if(isWalkable(x,y,r)&&d<dmin){nearest={x,y};dmin=d;}}
      if(!nearest)return[];end=nearest;
    }
    if(clear(start,end,r))return[end];
    const {grid,cols,rows}=gridFor(r),step=M.step,center=i=>({x:(i%cols)*step+step/2,y:Math.floor(i/cols)*step+step/2});
    function nearestNode(p){let winner=-1,min=Infinity;const cx=Math.floor(p.x/step),cy=Math.floor(p.y/step);
      for(let yy=cy-2;yy<=cy+2;yy++)for(let xx=cx-2;xx<=cx+2;xx++){if(xx<0||yy<0||xx>=cols||yy>=rows)continue;const i=yy*cols+xx;if(!grid[i])continue;const q=center(i),d=Math.hypot(q.x-p.x,q.y-p.y);if(d<min&&clear(p,q,r)){min=d;winner=i;}}return winner;}
    const startNode=nearestNode(start),endNode=nearestNode(end);if(startNode<0||endNode<0)return[];
    const score=new Float64Array(grid.length),parents=new Int32Array(grid.length),visited=new Uint8Array(grid.length),heap=[];score.fill(Infinity);parents.fill(-1);score[startNode]=0;
    const heuristic=i=>Math.hypot((i%cols)-(endNode%cols),Math.floor(i/cols)-Math.floor(endNode/cols));
    function push(i,f){const value={i,f};heap.push(value);let n=heap.length-1;while(n>0){const p=(n-1)>>1;if(heap[p].f<=f)break;heap[n]=heap[p];n=p;}heap[n]=value;}
    function pop(){const value=heap[0],last=heap.pop();if(heap.length){let n=0;while(n*2+1<heap.length){let c=n*2+1;if(c+1<heap.length&&heap[c+1].f<heap[c].f)c++;if(heap[c].f>=last.f)break;heap[n]=heap[c];n=c;}heap[n]=last;}return value.i;}
    push(startNode,heuristic(startNode));let found=false;
    while(heap.length){const i=pop();if(visited[i])continue;if(i===endNode){found=true;break;}visited[i]=1;const ix=i%cols,iy=Math.floor(i/cols);
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){if(!dx&&!dy)continue;const nx=ix+dx,ny=iy+dy;if(nx<0||ny<0||nx>=cols||ny>=rows)continue;const n=ny*cols+nx;if(!grid[n]||visited[n])continue;if(dx&&dy&&(!grid[i+dx]||!grid[i+dy*cols]))continue;if(!clear(center(i),center(n),r))continue;
        const cost=score[i]+Math.hypot(dx,dy);if(cost<score[n]){score[n]=cost;parents[n]=i;push(n,cost+heuristic(n));}}
    }
    if(!found)return[];const nodes=[end];for(let i=endNode;i!==-1;i=parents[i]){nodes.push(center(i));if(i===startNode)break;}nodes.push(start);nodes.reverse();
    const route=[];let a=0;while(a<nodes.length-1){let b=nodes.length-1;while(b>a+1&&!clear(nodes[a],nodes[b],r))b--;route.push(nodes[b]);a=b;}return route;
  }
  const clock=ambient.createClock();let ambientEnabled=!(root.matchMedia?.('(prefers-reduced-motion: reduce)').matches),lastEnvironment=0;
  function environmentTime(milliseconds,hidden=false,snapshot=false){if(snapshot)return milliseconds;lastEnvironment=clock.sample(milliseconds/1000,!ambientEnabled||hidden)*1000;return lastEnvironment;}
  function setAmbientMotion(value){ambientEnabled=!!value;return ambientEnabled;}
  const images={},sprites={};let ground=null,shadows=null,shore=[],ready=false,loadPromise=null;
  const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
  function polygon(c,points){c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();}
  function ellipse(c,x,y,rx,ry,fill){c.fillStyle=fill;c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);c.fill();}
  function visible(p,camera,pad=0){return p.x+p.w+pad>camera.x&&p.x-pad<camera.x+camera.width&&p.base+20>camera.y&&p.y-pad<camera.y+camera.height;}
  function clipWater(c){c.beginPath();c.rect(0,0,M.width,M.height);for(const [i,[x,y]]of M.land.entries())i?c.lineTo(x,y):c.moveTo(x,y);c.closePath();c.clip('evenodd');c.beginPath();c.rect(0,0,M.width,M.height);c.rect(M.pier.x-3,M.pier.y-3,M.pier.w+6,M.pier.h+6);c.clip('evenodd');}
  // Foliage draws the same cutout repeatedly. Immutable images avoid retaining
  // a fresh snapshot of a live canvas for every strip, object and frame.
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
  async function init(options={}){
    if(ready)return;if(loadPromise)return loadPromise;
    loadPromise=(async()=>{
      if(typeof document==='undefined')throw new Error('Canvas do navegador necessário para inicializar a arte.');
      const embedded=root.RARE_EMBEDDED_ASSETS||{};
      await Promise.all(Object.entries(M.assets).filter(([key])=>options.includeHero!==false||!/^luffy/i.test(key)).map(async([key,url])=>{
        const source=embedded[key]||(options.resolveAsset?options.resolveAsset(url,key):url);
        images[key]=await(root.MareWorldSurfaceCache?root.MareWorldSurfaceCache.load(source):new Promise((resolve,reject)=>{
          const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(new Error('Falha ao carregar '+url));im.src=source;
        }));
      }));
      for(const [kind,info]of Object.entries(M.atlas)){
        const [sx,sy,sw,sh]=info.rect,im=canvas(sw,sh),c=im.getContext('2d');c.drawImage(images[info.sheet],sx,sy,sw,sh,0,0,sw,sh);sprites[kind]=im;
      }
      const built=root.RareTerrain.build(M,images.materials,canvas);ground=built.ground;shore=built.segments;
      shadows=canvas(M.width,M.height);const sc=shadows.getContext('2d');
      for(const p of M.objects){if(p.water)continue;const cx=p.x+p.w/2,rx=p.foliage?Math.min(90,p.w*.33):p.fauna?p.w*.29:p.w*.32,ry=p.foliage?18:p.fauna?6:15;
        const g=sc.createRadialGradient(cx,p.base,1,cx,p.base,rx);g.addColorStop(0,p.vegetation?'#173c2d16':'#173c2d31');g.addColorStop(1,'#173c2d00');
        sc.save();sc.translate(cx,p.base);sc.scale(1,ry/rx);sc.translate(-cx,-p.base);sc.fillStyle=g;sc.fillRect(cx-rx,p.base-rx,rx*2,rx*2);sc.restore();
      }
      [ground,shadows]=await Promise.all([freezeSurface(ground),freezeSurface(shadows)]);
      await Promise.all(Object.keys(sprites).map(async kind=>{sprites[kind]=await freezeSurface(sprites[kind]);}));
      if(options.includeHero===false)for(const key of Object.keys(images))delete images[key];
      ready=true;
    })();return loadPromise;
  }
  function water(c,t,camera){
    c.save();clipWater(c);ambient.sea(c,{segments:shore,strength:.8},t,camera);
    for(let i=0;i<135;i++){
      const phase=(t*.047+i*.61803398875)%1,x=(i*353+97)%M.width+Math.sin(t*.13+i)*8,y=(i*233+161)%M.height;
      if(x<camera.x-75||x>camera.x+camera.width+75||y<camera.y-30||y>camera.y+camera.height+30)continue;
      const length=26+(i%6)*12;c.strokeStyle=`rgba(215,251,232,${Math.sin(phase*Math.PI)*.28})`;c.lineWidth=1.2;
      c.beginPath();c.moveTo(x,y);c.bezierCurveTo(x+length*.25,y-4,x+length*.65,y+3,x+length,y-1);c.stroke();
    }c.restore();
  }
  function drawObject(c,p,t){
    const image=sprites[p.kind];if(!image)return;
    c.save();
    if(p.foliage)ambient.foliage(c,image,[0,0,image.width,image.height],p,t);
    else{
      let x=p.x,y=p.y,sy=1,rotation=0;
      if(p.water){const pose=ambient.shipPose(t,p.id);x+=pose.x;y+=pose.y;rotation=pose.rotation;}
      if(p.fauna||p.breathe){const phase=p.phase||0;sy=1+Math.sin(t*1.6+phase)*.014;rotation=Math.sin(t*.58+phase)*.009;}
      c.translate(x+p.w/2,y+p.h);c.rotate(rotation);c.scale(p.flip?-1:1,sy);c.drawImage(image,-p.w/2,-p.h,p.w,p.h);
      if(p.kind==='treasureMesa'){
        const top=sprites.treasurePile,tw=p.w*.335,th=tw*top.height/top.width;
        c.drawImage(top,p.w*.07-tw*.5,-p.h-th+p.h*.12,tw,th);
      }
    }
    c.restore();
  }
  function heroFrame(p,t){
    const meta=root.DawnLuffyMetadata;if(!meta)return null;const kind=p.walking?'walk':'idle',clip=meta.clips[kind+'_brawler_bare'];
    const direction=['north','south','east','west'].includes(p.dir)?p.dir:'south',source=direction==='west'?'east':direction,n=Math.floor(t*clip.fps/1000)%8;
    const frame=clip.frames[source][n],info=clip.directions[source],key='luffy'+kind[0].toUpperCase()+kind.slice(1)+source[0].toUpperCase()+source.slice(1),scale=meta.runtimeWorldHeight/info.bodyHeight;
    const offset=p.walking?meta.worldPresentation.walkOffsets.walk_brawler_bare[direction][n]:0;return{frame,key,scale,offset,flip:direction==='west'};
  }
  function drawHero(c,p,t){
    const f=heroFrame(p,t);if(!f)return;ellipse(c,p.x,p.y+2,15,5,'#17382e3d');c.save();c.translate(p.x+f.offset*f.scale,p.y);if(f.flip)c.scale(-1,1);const [ax,ay]=f.frame.anchor;
    c.imageSmoothingEnabled=false;c.drawImage(images[f.key],...f.frame.rect,-ax*f.scale,-ay*f.scale,512*f.scale,512*f.scale);c.restore();
  }
  function butterflies(c,t,camera){
    const spots=[[720,1040],[1070,1510],[2350,1210],[1815,1330],[1140,680],[2210,770]];
    for(const [i,[bx,by]]of spots.entries())for(let j=0;j<2;j++){
      const x=bx+Math.sin(t*.35+i+j)*52,y=by+Math.cos(t*.4+i*2+j)*28-20;if(x<camera.x-10||x>camera.x+camera.width+10||y<camera.y-10||y>camera.y+camera.height+10)continue;
      const wing=2+Math.abs(Math.sin(t*7+j))*3;c.save();c.translate(x,y);c.rotate(Math.sin(t*.7+i)*.35);ellipse(c,-wing*.6,0,wing,2.2,i%2?'#ecd567bd':'#e8ae75c4');ellipse(c,wing*.6,0,wing,2.2,i%2?'#ecd567bd':'#e8ae75c4');c.restore();
    }
    for(let i=0;i<18;i++){
      const u=(t*.034+i*.137)%1,bx=500+(i*487)%2050,by=550+(i*197)%1090,x=bx+u*100,y=by+Math.sin(u*TAU+i)*12+u*16;
      if(x<camera.x||x>camera.x+camera.width||y<camera.y||y>camera.y+camera.height||!M.inside(x,y,M.land))continue;
      c.save();c.globalAlpha=Math.sin(u*Math.PI)*.38;c.translate(x,y);c.rotate(u*TAU+i);ellipse(c,0,0,3.3,1.2,i%2?'#b8c173':'#b8b16c');c.restore();
    }
  }
  function drawGround(c,camera,milliseconds=0){
    if(!ready)return false;
    const motion=milliseconds/1000;
    c.save();c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
    const x=Math.max(0,Math.floor(camera.x)),y=Math.max(0,Math.floor(camera.y)),w=Math.max(0,Math.min(M.width,camera.x+camera.width)-x),h=Math.max(0,Math.min(M.height,camera.y+camera.height)-y);
    if(w>0&&h>0){c.drawImage(ground,x,y,w,h,x,y,w,h);water(c,motion,camera);c.drawImage(shadows,x,y,w,h,x,y,w,h);}
    c.save();polygon(c,M.land);c.clip();ambient.sand(c,M.sandZones,motion,camera);c.restore();
    c.restore();return true;
  }
  function draw(c,camera,t=0,player=null,options={}){
    c.save();c.fillStyle='#287f8d';c.fillRect(0,0,camera.width*camera.zoom,camera.height*camera.zoom);if(!ready){c.restore();return;}
    const motion=environmentTime(t,options.hidden??!!root.document?.hidden,!!options.snapshot)/1000;
    c.scale(camera.zoom,camera.zoom);c.translate(-camera.x,-camera.y);c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
    drawGround(c,camera,motion*1000);
    const layers=M.objects.filter(p=>visible(p,camera,160)).map(p=>({base:p.base,object:p}));
    if(player)layers.push({base:player.y,hero:true});layers.sort((a,b)=>a.base-b.base);
    for(const layer of layers)layer.hero?drawHero(c,player,t):drawObject(c,layer.object,motion);
    butterflies(c,motion,camera);
    if(options.target){const p=options.target; c.strokeStyle='#f1d393';c.lineWidth=1.5;c.beginPath();c.ellipse(p.x,p.y,14,6,0,0,TAU);c.stroke();}
    c.restore();
  }
  const api={init,draw,layers:{ground:drawGround,prop(c,p,t){drawObject(c,p,t/1000);},foreground(c,camera,t){butterflies(c,t/1000,camera);}},isWalkable,findPath,move,floor,clear,environmentTime,setAmbientMotion,
    get ready(){return ready;},get ambientEnabled(){return ambientEnabled;},
    snapshot(){return{ready,ambientEnabled,environmentTime:lastEnvironment,objects:M.objects.length,fauna:M.objects.filter(p=>p.fauna).length,trees:M.objects.filter(p=>p.tall&&p.foliage).length,plants:M.objects.filter(p=>p.vegetation).length,collisionBases:feet.length};}};
  root.RareWorld=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
