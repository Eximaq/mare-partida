/* Modular HD harbor ground. Navigation stays in the authoritative exported rows. */
'use strict';
((root)=>{
  const TAU=Math.PI*2;
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  function contours(rows,step=16){
    const edges=[],outgoing=new Map(),height=rows.length;
    const floor=(x,y)=>y>=0&&y<height&&rows[y]?.[x]==='g';
    const key=(x,y)=>`${x},${y}`;
    function edge(ax,ay,bx,by,dir){
      const e={a:[ax*step,ay*step],b:[bx*step,by*step],dir,used:false};
      const k=key(ax*step,ay*step);if(!outgoing.has(k))outgoing.set(k,[]);outgoing.get(k).push(e);edges.push(e);
    }
    for(let y=0;y<height;y++)for(let x=0;x<rows[y].length;x++)if(floor(x,y)){
      if(!floor(x,y-1))edge(x,y,x+1,y,0);
      if(!floor(x+1,y))edge(x+1,y,x+1,y+1,1);
      if(!floor(x,y+1))edge(x+1,y+1,x,y+1,2);
      if(!floor(x-1,y))edge(x,y+1,x,y,3);
    }
    const loops=[];
    for(const first of edges){
      if(first.used)continue;let current=first;const points=[];
      while(current&&!current.used){
        current.used=true;points.push(current.a);
        const choices=(outgoing.get(key(...current.b))||[]).filter(e=>!e.used);
        // Right turns retain separate components when two cells only touch at a corner.
        const rank=d=>d===1?0:d===0?1:d===3?2:3;
        choices.sort((a,b)=>rank((a.dir-current.dir+4)%4)-rank((b.dir-current.dir+4)%4));current=choices[0];
      }
      if(points.length<3)continue;
      const simple=points.filter((p,i)=>{
        const a=points[(i+points.length-1)%points.length],b=points[(i+1)%points.length];
        return (p[0]-a[0])*(b[1]-p[1])!==(p[1]-a[1])*(b[0]-p[0]);
      });if(simple.length>=3)loops.push(simple);
    }
    return loops;
  }
  function contains(loops,x,y){
    let result=false;
    for(const loop of loops||[]){let within=false;for(let i=0,j=loop.length-1;i<loop.length;j=i++){
      const a=loop[i],b=loop[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])within=!within;
    }if(within)result=!result;}return result;
  }
  function area(points){let a=0;for(let i=0;i<points.length;i++){const p=points[i],q=points[(i+1)%points.length];a+=p[0]*q[1]-q[0]*p[1];}return a/2;}
  function rounded(points,radius=10){
    const rounded=[];
    for(let i=0;i<points.length;i++){
      const a=points[(i+points.length-1)%points.length],p=points[i],b=points[(i+1)%points.length];
      const da=Math.hypot(p[0]-a[0],p[1]-a[1]),db=Math.hypot(b[0]-p[0],b[1]-p[1]);
      const r=Math.min(radius,da*.4,db*.4),start=[p[0]+(a[0]-p[0])*r/da,p[1]+(a[1]-p[1])*r/da],end=[p[0]+(b[0]-p[0])*r/db,p[1]+(b[1]-p[1])*r/db];
      for(let k=0;k<=3;k++){const t=k/3,u=1-t;rounded.push([u*u*start[0]+2*u*t*p[0]+t*t*end[0],u*u*start[1]+2*u*t*p[1]+t*t*end[1]]);}
    }
    return rounded;
  }
  function coastSamples(points,spacing=24){
    const samples=[points[0]];let travelled=0,next=spacing;
    for(let i=0;i<points.length;i++){
      const a=points[i],b=points[(i+1)%points.length],length=Math.hypot(b[0]-a[0],b[1]-a[1]);
      while(length>0&&next<=travelled+length){const t=(next-travelled)/length;samples.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);next+=spacing;}
      travelled+=length;
    }return samples.length>=3?samples:points;
  }
  function geometry(source){
    const step=source.width/source.rows[0].length,landRows=[],dockRows=[];
    source.rows.forEach((row,y)=>{
      let land='',dock='';for(let x=0;x<row.length;x++){
        const isDock=x*step+step/2>=2340&&y*step+step/2>=1000&&y*step+step/2<=1740;
        land+=row[x]==='g'&&!isDock?'g':'.';dock+=row[x]==='g'&&isDock?'g':'.';
      }landRows.push(land);dockRows.push(dock);
    });
    const land=contours(landRows,step),docks=contours(dockRows,step),shore=[];
    for(const loop of land){
      // Tiny pockets retain their water geometry but do not receive ocean-sized waves.
      if(Math.abs(area(loop))<1024)continue;
      const smooth=coastSamples(rounded(loop,10));
      for(let i=0;i<smooth.length;i++){
        const a=smooth[i],b=smooth[(i+1)%smooth.length],dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);
        if(length<.5)continue;const nx=dy/length,ny=-dx/length;
        const count=Math.max(1,Math.ceil(length/48));
        for(let j=0;j<count;j++){
          const u=j/count,v=(j+1)/count,ax=a[0]+dx*u,ay=a[1]+dy*u,bx=a[0]+dx*v,by=a[1]+dy*v;
          if(contains(docks,(ax+bx)/2+nx*8,(ay+by)/2+ny*8))continue;
          shore.push({ax,ay,bx,by,nx,ny});
        }
      }
    }
    return {land,docks,shore};
  }
  function path(ctx,loops,smooth=0){
    ctx.beginPath();for(const original of loops){const points=smooth?rounded(original,smooth):original;if(!points.length)continue;
      ctx.moveTo(...points[0]);for(let i=1;i<points.length;i++)ctx.lineTo(...points[i]);ctx.closePath();}
  }
  function pattern(ctx,atlas,rect,size,canvas){
    const tile=canvas(size*2,size*2),c=tile.getContext('2d');c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
    for(let y=0;y<2;y++)for(let x=0;x<2;x++){c.save();c.translate(x?size*2:0,y?size*2:0);c.scale(x?-1:1,y?-1:1);c.drawImage(atlas,...rect,0,0,size,size);c.restore();}
    return ctx.createPattern(tile,'repeat');
  }
  function curve(points,step=16){
    const output=[];
    for(let i=0;i<points.length-1;i++){
      const a=points[Math.max(0,i-1)],b=points[i],c=points[i+1],d=points[Math.min(points.length-1,i+2)];
      const n=Math.max(3,Math.ceil(Math.hypot(c[0]-b[0],c[1]-b[1])/step));
      for(let j=0;j<n;j++){const t=j/n,t2=t*t,t3=t2*t;output.push([0,1].map(k=>.5*(2*b[k]+(-a[k]+c[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t2+(-a[k]+3*b[k]-3*c[k]+d[k])*t3)));}
    }output.push(points[points.length-1]);return output;
  }
  function roadShape(road,index){
    const centers=curve(road.points),left=[],right=[];
    centers.forEach((p,i)=>{const a=centers[Math.max(0,i-1)],b=centers[Math.min(centers.length-1,i+1)],dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)||1;
      const w=road.width*.5*(1+.075*Math.sin(i*.77+index)+.035*Math.sin(i*2.1));left.push([p[0]+dy/l*w,p[1]-dx/l*w]);right.push([p[0]-dy/l*w,p[1]+dx/l*w]);
    });return {centers,left,right,polygon:[...left,...right.slice().reverse()]};
  }
  function build(source,images,createCanvas){
    const {width,height}=source,ground=createCanvas(width,height),ctx=ground.getContext('2d'),shape=geometry(source);
    ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    let state=719117;const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
    const atlas=images.materials,materials=atlas?{
      grass:pattern(ctx,atlas,[280,160,180,135],192,createCanvas),grassB:pattern(ctx,atlas,[780,210,180,90],192,createCanvas),
      dirt:pattern(ctx,atlas,[1024,0,512,512],192,createCanvas),sand:pattern(ctx,atlas,[0,512,512,512],192,createCanvas),
      water:pattern(ctx,atlas,[512,512,512,512],256,createCanvas),stone:pattern(ctx,atlas,[1024,512,512,512],128,createCanvas)
    }:{grass:'#8dac53',grassB:'#819d4c',dirt:'#c8ad7b',sand:'#decfa2',water:'#348fa1',stone:'#a3a58b'};
    ctx.fillStyle=materials.water;ctx.fillRect(0,0,width,height);
    const waterTint=ctx.createLinearGradient(0,0,width,height);waterTint.addColorStop(0,'#5cc8c320');waterTint.addColorStop(1,'#174d7936');ctx.fillStyle=waterTint;ctx.fillRect(0,0,width,height);
    ctx.lineJoin='round';ctx.lineCap='round';
    for(const [w,c]of [[144,'#63c1bd38'],[90,'#78ccc14d'],[42,'#a5dfcc67']]){path(ctx,shape.land,10);ctx.lineWidth=w;ctx.strokeStyle=c;ctx.stroke();}
    // A shallow bank supports the grass without replacing the geometry with a painting.
    ctx.save();ctx.translate(0,7);path(ctx,shape.land,9);ctx.fillStyle='#5c715954';ctx.fill('evenodd');ctx.lineWidth=15;ctx.strokeStyle='#586a5455';ctx.stroke();ctx.restore();
    path(ctx,shape.land);ctx.fillStyle=materials.sand;ctx.fill('evenodd');
    path(ctx,shape.land,9);ctx.lineWidth=14;ctx.strokeStyle=materials.sand;ctx.stroke();
    ctx.save();path(ctx,shape.land);ctx.clip('evenodd');
    ctx.fillStyle=materials.grass;ctx.fillRect(0,0,width,height);
    // Large faint color patches break repetition, while the lawn remains quiet.
    for(let i=0;i<100;i++){
      const x=820+random()*1560,y=500+random()*1550,rx=35+random()*130,ry=20+random()*70,points=[];
      for(let j=0;j<11;j++){const a=j/11*TAU,r=.8+random()*.2;points.push([x+Math.cos(a)*rx*r,y+Math.sin(a)*ry*r]);}
      path(ctx,[points],8);ctx.globalAlpha=.2;ctx.fillStyle=materials.grassB;ctx.fill();
    }ctx.globalAlpha=1;
    for(const loop of shape.land){
      const p=rounded(loop,10);ctx.strokeStyle=materials.sand;
      for(let i=0;i<p.length;i++){
        const a=p[i],b=p[(i+1)%p.length],middle=(a[0]+b[0])*.012+(a[1]+b[1])*.008;
        ctx.lineWidth=88+24*Math.sin(middle)+10*Math.sin(middle*2.3);ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke();
      }
    }
    const roads=[
      {width:90,points:[[1280,1605],[1195,1505],[1210,1330],[1150,1185],[1200,1070],[1290,950],[1425,815],[1690,807],[1970,824],[1990,1015],[1980,1200],[2180,1250],[2260,1360],[2360,1390]]},
      {width:76,points:[[1504,1568],[1495,1480],[1440,1400],[1445,1250],[1450,1150],[1640,1130],[1816,1176],[1980,1180]]},
      {width:84,points:[[1210,1420],[1380,1410],[1560,1432],[1750,1390],[1970,1395],[2210,1400],[2370,1380],[2460,1370]]},
      {width:98,points:[[1210,1590],[1430,1580],[1600,1610],[1832,1560],[1940,1535],[1980,1420]]},
      {width:60,points:[[1690,815],[1700,930],[1695,1040],[1675,1125]]},
      {width:58,points:[[1190,1170],[1320,1185],[1450,1150]]},
      {width:54,points:[[1460,1430],[1560,1390],[1570,1340]]}
    ];
    const roadShapes=roads.map(roadShape);
    for(let i=0;i<roadShapes.length;i++){
      const r=roadShapes[i];path(ctx,[r.polygon],6);ctx.fillStyle=materials.dirt;ctx.fill();
      for(const p of [r.centers[0],r.centers[r.centers.length-1]]){ctx.beginPath();ctx.ellipse(p[0],p[1],roads[i].width*.48,roads[i].width*.48,0,0,TAU);ctx.fill();}
    }
    const inRoad=(x,y)=>roadShapes.some(r=>contains([r.polygon],x,y));
    // Short grass strokes nibble at the earth edges, not a uniform tiled border.
    for(const r of roadShapes)for(const edge of [r.left,r.right])for(let i=1;i<edge.length;i+=2){
      const [x,y]=edge[i];ctx.strokeStyle=random()>.5?'#79994d':'#91ae5b';ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(x,y+2);ctx.quadraticCurveTo(x+2,y-1,x-2+random()*6,y-3-random()*5);ctx.stroke();
    }
    // A few worn paving stones mark the central gathering places, with earth between them.
    const stones=[[1510,1535,20,12],[1540,1480,24,13],[1585,1455,23,11],[1650,1430,19,12],[1740,1405,24,13],[1818,1190,24,12],[1860,1200,20,10],[1955,1364,24,11],[2038,1400,18,10],[2210,1390,23,12]];
    for(const [x,y,rx,ry]of stones){const points=[];for(let i=0;i<7;i++){const a=i/7*TAU,r=.84+random()*.18;points.push([x+Math.cos(a)*rx*r,y+Math.sin(a)*ry*r]);}
      path(ctx,[points]);ctx.fillStyle=materials.stone;ctx.fill();ctx.lineWidth=1;ctx.strokeStyle='#7c80616e';ctx.stroke();ctx.beginPath();ctx.moveTo(x-rx*.6,y-ry*.5);ctx.lineTo(x+rx*.3,y-ry*.7);ctx.strokeStyle='#e6d6b4a6';ctx.stroke();
    }
    if(images.groundDetails){
      const rects={tuft:[48,216,419,111],patch:[542,205,450,140],pebbles:[586,701,351,167],litter:[1090,706,374,152]};
      for(let i=0;i<430;i++){
        const x=820+random()*1480,y=600+random()*1430;if(!contains(shape.land,x,y))continue;
        const onRoad=inRoad(x,y),kind=onRoad?'pebbles':random()>.68?'patch':'tuft',rect=rects[kind],w=onRoad?14+random()*12:23+random()*30,h=w*rect[3]/rect[2];
        if(onRoad&&random()>.15)continue;
        ctx.globalAlpha=onRoad?.8:.88;ctx.drawImage(images.groundDetails,...rect,x-w/2,y-h,w,h);
      }ctx.globalAlpha=1;
      for(const p of source.props||[]){
        if(p.w<140||p.h<100)continue;
        const x=p.ground.x+p.ground.w/2,y=p.base+5;
        if(contains(shape.land,x,y)&&!inRoad(x,y)){const r=rects.litter;ctx.globalAlpha=.6;ctx.drawImage(images.groundDetails,...r,x-30,y-15,60,60*r[3]/r[2]);}
      }ctx.globalAlpha=1;
    }
    ctx.restore();
    // The dock silhouette follows the retained floor mask, with a strong visible rim.
    if(shape.docks.length){
      ctx.save();ctx.translate(7,11);path(ctx,shape.docks);ctx.fillStyle='#183d4670';ctx.fill('evenodd');ctx.restore();
      path(ctx,shape.docks);ctx.fillStyle='#9d794f';ctx.fill('evenodd');ctx.lineWidth=14;ctx.strokeStyle='#775b3b';ctx.stroke();
      ctx.save();path(ctx,shape.docks);ctx.clip('evenodd');
      const points=shape.docks.flat(),minX=Math.min(...points.map(p=>p[0])),maxX=Math.max(...points.map(p=>p[0])),minY=Math.min(...points.map(p=>p[1])),maxY=Math.max(...points.map(p=>p[1]));
      const colors=['#bd9969','#c5a371','#c2a071','#b69665'];
      for(let y=minY,i=0;y<maxY;y+=22,i++){
        ctx.fillStyle=colors[i%4];ctx.fillRect(minX,y,maxX-minX,21);ctx.fillStyle='#e1c08a';ctx.fillRect(minX,y+1,maxX-minX,1.3);ctx.strokeStyle='#896a435c';ctx.lineWidth=.85;
        for(let x=minX+5;x<maxX;x+=74){
          ctx.beginPath();ctx.moveTo(x,y+8);ctx.bezierCurveTo(x+15,y+5,x+41,y+11,x+62,y+7);ctx.stroke();
          ctx.beginPath();ctx.moveTo(x+13,y+16);ctx.bezierCurveTo(x+23,y+13,x+41,y+18,x+57,y+15);ctx.stroke();
          ctx.fillStyle='#665137';ctx.beginPath();ctx.ellipse(x+4,y+11,1.5,1.8,0,0,TAU);ctx.fill();
        }
      }ctx.restore();path(ctx,shape.docks);ctx.lineWidth=2;ctx.strokeStyle='#e4c894';ctx.stroke();
    }
    // Sparse static foam is present even when animated ambient particles are disabled.
    ctx.lineWidth=1.5;ctx.strokeStyle='#e8f8dc75';
    for(let i=0;i<shape.shore.length;i+=5){const s=shape.shore[i];ctx.beginPath();ctx.moveTo(s.ax+s.nx*14,s.ay+s.ny*14);ctx.lineTo(s.bx+s.nx*14,s.by+s.ny*14);ctx.stroke();}
    const sandZones=[];
    for(let i=0;i<shape.shore.length&&sandZones.length<32;i+=7){
      const s=shape.shore[i],cx=(s.ax+s.bx)/2-s.nx*29,cy=(s.ay+s.by)/2-s.ny*29;
      const z={id:`harbor-sand-${i}`,x:cx-32,y:cy-14,w:64,h:28,count:4};
      if([[z.x,z.y],[z.x+z.w,z.y],[z.x,z.y+z.h],[z.x+z.w,z.y+z.h]].every(p=>contains(shape.land,...p))&&!inRoad(cx,cy))sandZones.push(z);
    }
    const waterAt=(x,y)=>x>=0&&y>=0&&x<width&&y<height&&!contains(shape.land,x,y)&&!contains(shape.docks,x,y);
    return {ground,geometry:shape,shore:shape.shore,sandZones,waterAt};
  }
  const api={contours,contains,geometry,build};root.MareLobbyHarborTerrain=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
