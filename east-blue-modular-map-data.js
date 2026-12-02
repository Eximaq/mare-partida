'use strict';
/* The promoted East Blue scenes share one geometry source with the browser and
 * server. Their original painted layouts remain available as historical data. */
((root)=>{
  const definitions=[
    ['dawn','DawnMap','beach'],['conchas','ConchasMap','swamp'],
    ['orange','OrangeMap','orange'],['rare','RareMap','rare']
  ];
  if(typeof module!=='undefined')for(const [id,key]of definitions)
    root[key]??=require('./prototypes/maps/'+id+'/map-data.js');
  const data=root.MareMapExportData;
  if(!data)throw new Error('Load the existing world map data before the modular scenes.');
  const inRect=(x,y,r)=>x>=r.x&&y>=r.y&&x<=r.x+r.w&&y<=r.y+r.h;
  const squareDistance=(a,b)=>(a.x-b.x)**2+(a.y-b.y)**2;
  const rectDistance=(x,y,r)=>Math.max(r.x-x,0,x-r.x-r.w)**2+Math.max(r.y-y,0,y-r.y-r.h)**2;
  const probes=Array.from({length:8},(_,i)=>[Math.cos(i*Math.PI/4),Math.sin(i*Math.PI/4)]);

  function project(model,legacy,areaId){
    const {width,height,step}=model,cols=width/step,count=cols*(height/step);
    const props=model.objects.map(p=>({...p,feet:(p.feet||[]).map(f=>({...f})),
      ground:p.ground?{...p.ground}:{x:p.x+p.w/2,y:p.base,w:0,h:0},
      pivotY:p.base,modular:true}));
    const feet=props.flatMap(p=>p.feet).filter(f=>f.w>0&&f.h>0);
    const floor=(x,y)=>Number.isFinite(x)&&Number.isFinite(y)&&x>=0&&y>=0&&x<=width&&y<=height&&
      (inRect(x,y,model.pier)||model.inside(x,y,model.land));
    const terrainWalkable=(x,y,r=10)=>{
      if(!floor(x,y))return false;
      for(const [dx,dy]of probes)if(!floor(x+dx*r,y+dy*r))return false;
      return true;
    };
    const walkable=(x,y,r=10)=>terrainWalkable(x,y,r)&&!feet.some(f=>rectDistance(x,y,f)<r*r);
    const clear=(a,b,r=10)=>{
      const n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/4));
      for(let i=0;i<=n;i++)if(!walkable(a.x+(b.x-a.x)*i/n,a.y+(b.y-a.y)*i/n,r))return false;
      return true;
    };
    const center=i=>({x:(i%cols+.5)*step,y:(Math.floor(i/cols)+.5)*step});
    const grid=new Uint8Array(count),reachable=new Uint8Array(count);
    for(let i=0;i<count;i++){const p=center(i);grid[i]=walkable(p.x,p.y)?1:0;}
    let start=-1,best=Infinity;
    for(let i=0;i<count;i++)if(grid[i]){
      const p=center(i),distance=squareDistance(p,model.spawn);
      if(distance<best){best=distance;start=i;}
    }
    if(start<0)throw new Error(model.id+' has no reachable arrival.');
    const queue=new Int32Array(count);let head=0,tail=1;queue[0]=start;reachable[start]=1;
    while(head<tail){
      const at=queue[head++],x=at%cols,y=Math.floor(at/cols);
      for(const next of [x>0?at-1:-1,x+1<cols?at+1:-1,y>0?at-cols:-1,at+cols<count?at+cols:-1]){
        if(next<0||!grid[next]||reachable[next])continue;
        reachable[next]=1;queue[tail++]=next;
      }
    }
    function connected(point){
      if(!walkable(point.x,point.y))return false;
      const i=Math.floor(point.y/step)*cols+Math.floor(point.x/step);
      return !!reachable[i]&&clear(point,center(i));
    }
    function nearest(point,accept=()=>true){
      if(connected(point)&&accept(point))return{x:point.x,y:point.y};
      let chosen=null,distance=Infinity;
      for(let i=0;i<tail;i++){
        const p=center(queue[i]),d=squareDistance(p,point);
        if(d<distance&&accept(p)){chosen=p;distance=d;}
      }
      if(!chosen)throw new Error(model.id+' cannot place '+(point.id||'a navigation goal')+'.');
      return chosen;
    }
    const districts=model.districts.map(p=>({...p,...nearest(p)}));
    const goals=model.goals.map(p=>({...p,...nearest(p)}));
    const spawn={...model.spawn};
    const returnPoint={...legacy.returnPoint,...model.returnPoint};
    if(!connected(returnPoint))throw new Error(model.id+' return is disconnected.');
    const slots={},occupied=[];
    for(const [id,old]of Object.entries(legacy.slots)){
      const sector=id===areaId+'-boss'?'caldeira':id.slice(areaId.length+1).replace(/-\d+$/,'');
      const district=districts.find(p=>p.id===sector),previous=legacy.districts.find(p=>p.id===sector);
      if(!district||!previous)throw new Error('Unknown persistent sector '+id);
      const dx=old.x-previous.x,dy=old.y-previous.y,scale=Math.min(1,160/(Math.hypot(dx,dy)||1));
      const desired={id,x:district.x+dx*scale,y:district.y+dy*scale};
      const point=nearest(desired,p=>!inRect(p.x,p.y,model.pier)&&squareDistance(p,spawn)>200**2&&
        occupied.every(q=>squareDistance(p,q)>=80**2));
      slots[id]={...old,...point};occupied.push(point);
    }
    const rows=Array.from({length:height/step},(_,y)=>Array.from({length:cols},(_,x)=>{
      const px=(x+.5)*step,py=(y+.5)*step;
      return floor(px,py)&&!feet.some(f=>inRect(px,py,f))?'g':'.';
    }).join(''));
    const surfaceAt=(x,y)=>!floor(x,y)||feet.some(f=>inRect(x,y,f))?null:inRect(x,y,model.pier)?'madeira':'cimento';
    return {...legacy,id:model.id,areaId,version:'modular-live-1',spriteMode:'modular',
      productionEnabled:true,width,height,origin:[0,0],props,rows,
      coverage:Array.from({length:height/step},()=>'g'.repeat(cols)),
      spawn,returnPoint,interactions:[returnPoint],safeZones:[{...spawn,radius:140}],
      districts,slots,goals,walkableAreas:[model.land],waterAreas:[],solidAreas:[],
      // Navigation.clear already samples this exact floor and sweeps the solid
      // feet. Do not erode the scene again through a second raster predicate.
      terrainWalkable,surfaceAt,
      modularModel:model,reachableRows:Array.from({length:height/step},(_,y)=>
        Array.from(reachable.subarray(y*cols,(y+1)*cols),v=>v?'g':'.').join(''))};
  }

  const promoted={};
  for(const [id,key,areaId]of definitions){
    if(!root[key]||!data[id])throw new Error('Missing modular scene data: '+id);
    promoted[id]=data[id]=project(root[key],data[id],areaId);
  }
  root.MareEastBlueModularMaps=promoted;
  // Footsteps and floor detail already consume this public material hook.
  // Keep those consumers on the same visible pier/town as navigation.
  if(root.MareOrangeTownLayout)root.MareOrangeTownLayout.surfaceAt=promoted.orange.surfaceAt;
  if(typeof module!=='undefined')module.exports=promoted;
})(globalThis);
