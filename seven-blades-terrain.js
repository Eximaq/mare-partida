/* Original modular Seven Blades ground. Authoritative rows and props are never changed. */
'use strict';
((root)=>{
  const TAU=Math.PI*2;
  function contours(rows,step=16){
    const edges=[],outgoing=new Map(),floor=(x,y)=>rows[y]?.[x]==='g';
    const key=(x,y)=>`${x},${y}`;
    function edge(ax,ay,bx,by,dir){
      const e={a:[ax*step,ay*step],b:[bx*step,by*step],dir,used:false},k=key(...e.a);
      if(!outgoing.has(k))outgoing.set(k,[]);outgoing.get(k).push(e);edges.push(e);
    }
    for(let y=0;y<rows.length;y++)for(let x=0;x<rows[y].length;x++)if(floor(x,y)){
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
        const rank=d=>d===1?0:d===0?1:d===3?2:3;
        choices.sort((a,b)=>rank((a.dir-current.dir+4)%4)-rank((b.dir-current.dir+4)%4));current=choices[0];
      }
      const simple=points.filter((p,i)=>{
        const a=points[(i+points.length-1)%points.length],b=points[(i+1)%points.length];
        return (p[0]-a[0])*(b[1]-p[1])!==(p[1]-a[1])*(b[0]-p[0]);
      });if(simple.length>=3)loops.push(simple);
    }return loops;
  }
  function contains(loops,x,y){
    let inside=false;
    for(const loop of loops||[]){let hit=false;for(let i=0,j=loop.length-1;i<loop.length;j=i++){
      const a=loop[i],b=loop[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])hit=!hit;
    }if(hit)inside=!inside;}return inside;
  }
  function area(loop){let sum=0;for(let i=0;i<loop.length;i++){const a=loop[i],b=loop[(i+1)%loop.length];sum+=a[0]*b[1]-b[0]*a[1];}return sum/2;}
  function geometry(source){
    const step=source.width/source.rows[0].length,land=contours(source.rows,step),shore=[];
    for(const loop of land){
      if(Math.abs(area(loop))<step*step*2)continue;
      for(let i=0;i<loop.length;i++){
        const a=loop[i],b=loop[(i+1)%loop.length],dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);
        const count=Math.ceil(length/32),nx=dy/length,ny=-dx/length;
        for(let j=0;j<count;j++)shore.push({ax:a[0]+dx*j/count,ay:a[1]+dy*j/count,bx:a[0]+dx*(j+1)/count,by:a[1]+dy*(j+1)/count,nx,ny});
      }
    }
    return {land,arena:(source.combatArea||[]).map(p=>p.slice()),shore};
  }
  function path(ctx,loops,radius=0){
    ctx.beginPath();for(const points of loops){if(points.length<3)continue;
      if(!radius){ctx.moveTo(...points[0]);for(let i=1;i<points.length;i++)ctx.lineTo(...points[i]);}
      else for(let i=0;i<points.length;i++){
        const a=points[(i+points.length-1)%points.length],p=points[i],b=points[(i+1)%points.length];
        const da=Math.hypot(p[0]-a[0],p[1]-a[1]),db=Math.hypot(b[0]-p[0],b[1]-p[1]);
        const r=Math.min(radius,da*.45,db*.45),start=[p[0]+(a[0]-p[0])*r/da,p[1]+(a[1]-p[1])*r/da],end=[p[0]+(b[0]-p[0])*r/db,p[1]+(b[1]-p[1])*r/db];
        if(!i)ctx.moveTo(...start);else ctx.lineTo(...start);ctx.quadraticCurveTo(...p,...end);
      }ctx.closePath();
    }
  }
  function pattern(ctx,image,rect,size,createCanvas){
    const tile=createCanvas(size*2,size*2),c=tile.getContext('2d');c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
    // Sampling inside each cell prevents neighboring atlas colors bleeding into the repeat.
    const crop=[rect[0]+3,rect[1]+3,rect[2]-6,rect[3]-6];
    for(let y=0;y<2;y++)for(let x=0;x<2;x++){
      c.save();c.translate(x?size*2:0,y?size*2:0);c.scale(x?-1:1,y?-1:1);c.drawImage(image,...crop,0,0,size,size);c.restore();
    }return ctx.createPattern(tile,'repeat');
  }
  function curve(points){
    const out=[];for(let i=0;i<points.length-1;i++){
      const a=points[Math.max(0,i-1)],b=points[i],c=points[i+1],d=points[Math.min(points.length-1,i+2)],count=Math.max(3,Math.ceil(Math.hypot(c[0]-b[0],c[1]-b[1])/20));
      for(let j=0;j<count;j++){const t=j/count,t2=t*t,t3=t2*t;out.push([0,1].map(k=>.5*(2*b[k]+(-a[k]+c[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t2+(-a[k]+3*b[k]-3*c[k]+d[k])*t3)));}
    }out.push(points[points.length-1]);return out;
  }
  function ribbon(points,width,seed=0){
    const centers=curve(points),left=[],right=[];
    centers.forEach((p,i)=>{const a=centers[Math.max(0,i-1)],b=centers[Math.min(centers.length-1,i+1)],dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy)||1;
      const half=width*.5*(1+.035*Math.sin(i*.73+seed)+.018*Math.cos(i*1.8));left.push([p[0]+dy/length*half,p[1]-dx/length*half]);right.push([p[0]-dy/length*half,p[1]+dx/length*half]);
    });return [...left,...right.reverse()];
  }
  function scaled(loop,cx,cy,sx,sy=sx){return loop.map(p=>[cx+(p[0]-cx)*sx,cy+(p[1]-cy)*sy]);}
  function line(ctx,a,b,color,width){ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();}
  function shoreBand(ctx,segments,material,width,variation){
    const bands=Array.from({length:5},()=>[]);
    for(const s of segments){
      const x=(s.ax+s.bx)/2,y=(s.ay+s.by)/2,wave=Math.sin(x*.009+y*.013)+.4*Math.sin(y*.029-x*.006);
      bands[Math.max(0,Math.min(4,Math.round((wave+1.4)/2.8*4)))].push(s);
    }
    // Batch the textured strokes: five paths per material instead of one per coast segment.
    bands.forEach((band,i)=>{if(!band.length)return;ctx.beginPath();for(const s of band){ctx.moveTo(s.ax,s.ay);ctx.lineTo(s.bx,s.by);}ctx.strokeStyle=material;ctx.lineWidth=width+variation*(i*.7-1.4);ctx.stroke();});
  }
  function build(source,images={},createCanvas){
    const {width,height}=source,step=width/source.rows[0].length,shape=geometry(source),ground=createCanvas(width,height),ctx=ground.getContext('2d');
    const waterAt=(x,y)=>x>=0&&y>=0&&x<width&&y<height&&source.rows[Math.floor(y/step)]?.[Math.floor(x/step)]!=='g';
    ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.lineJoin='round';ctx.lineCap='round';
    let seed=702391;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
    const atlas=images.materials,materials=atlas?{
      stone:pattern(ctx,atlas,[0,0,512,512],384,createCanvas),grass:pattern(ctx,atlas,[512,0,512,512],320,createCanvas),
      sand:pattern(ctx,atlas,[1024,0,512,512],256,createCanvas),water:pattern(ctx,atlas,[0,512,512,512],384,createCanvas),
      rock:pattern(ctx,atlas,[512,512,512,512],240,createCanvas),earth:pattern(ctx,atlas,[1024,512,512,512],256,createCanvas)
    }:{stone:'#c5c5b6',grass:'#80975e',sand:'#d3c39a',water:'#1f7881',rock:'#64755c',earth:'#b5a185'};
    ctx.fillStyle=materials.water;ctx.fillRect(0,0,width,height);
    const depth=ctx.createLinearGradient(0,0,width,height);depth.addColorStop(0,'#489e9b15');depth.addColorStop(1,'#123f611c');ctx.fillStyle=depth;ctx.fillRect(0,0,width,height);
    for(const [stroke,color]of [[210,'#68b7a20a'],[128,'#8cc5af0d'],[56,'#b1d1b51a']]){path(ctx,shape.land,8);ctx.lineWidth=stroke;ctx.strokeStyle=color;ctx.stroke();}
    // The exact mask fills every navigable cell; rounding is confined to a narrow visual lip.
    path(ctx,shape.land);ctx.fillStyle=materials.grass;ctx.fill('evenodd');
    path(ctx,shape.land,7);ctx.lineWidth=9;ctx.strokeStyle=materials.rock;ctx.stroke();
    ctx.save();path(ctx,shape.land);ctx.clip('evenodd');
    for(let i=0;i<90;i++){
      const x=random()*width,y=random()*height,rx=38+random()*140,ry=22+random()*72;
      ctx.beginPath();ctx.ellipse(x,y,rx,ry,random()*TAU,0,TAU);ctx.fillStyle=i%2?'#aeae5f0e':'#3768560d';ctx.fill();
    }
    // Sandy pockets and a mossy stone shore break up the perimeter without creating props.
    shoreBand(ctx,shape.shore,materials.sand,92,18);
    shoreBand(ctx,shape.shore,materials.rock,30,12);
    const sx=width/2048,sy=height/1792,P=(x,y)=>[x*sx,y*sy],unit=Math.min(sx,sy);
    const main=shape.arena,cx=source.bossSpawn?.x??width*.5,cy=source.bossSpawn?.y??height*.52;
    const entry=source.spawn||{x:width*.5,y:height*.88};
    const walks=[
      {width:88,points:[P(948,1434),P(548,1380),P(325,1175),P(310,945),P(341,692),P(550,490),P(790,475)]},
      {width:88,points:[P(1100,1434),P(1500,1380),P(1723,1175),P(1738,945),P(1707,692),P(1498,490),P(1258,475)]},
      {width:144,points:[P(640,449),P(820,480),P(1024,493),P(1230,480),P(1408,449)]}
    ];
    walks.forEach((walk,i)=>{const outline=ribbon(walk.points,walk.width*unit,i);path(ctx,[outline],6);ctx.strokeStyle='#a18f6840';ctx.lineWidth=14;ctx.stroke();ctx.fillStyle=materials.earth;ctx.fill();});
    // Broad approaches use a few long irregular slabs; the active duel floor remains open.
    const south=ribbon([P(1024,1286),[entry.x,entry.y-90*sy],[entry.x,entry.y+34*sy]],264*unit,4);
    const north=ribbon([P(1024,566),P(1024,508),P(1024,461)],238*unit,5);
    for(const approach of [south,north]){
      path(ctx,[approach],8);ctx.strokeStyle=materials.earth;ctx.lineWidth=21*unit;ctx.stroke();ctx.fillStyle=materials.stone;ctx.fill();ctx.strokeStyle='#7b806f48';ctx.lineWidth=3*unit;ctx.stroke();
      ctx.save();path(ctx,[approach]);ctx.clip();
      const top=Math.min(...approach.map(p=>p[1])),bottom=Math.max(...approach.map(p=>p[1]));
      for(let y=top+62*sy;y<bottom;y+=74*sy)line(ctx,[cx-170*unit,y],[cx+170*unit,y+7*Math.sin(y*.03)],'#777d6c25',2*unit);
      ctx.restore();
    }
    if(main.length>=3){
      // A shallow, traversable stone edge, with hand-laid octagonal courses.
      path(ctx,[main],10*unit);ctx.strokeStyle=materials.earth;ctx.lineWidth=30*unit;ctx.stroke();
      ctx.strokeStyle='#606e594f';ctx.lineWidth=17*unit;ctx.stroke();ctx.fillStyle=materials.stone;ctx.fill();
      ctx.save();path(ctx,[main]);ctx.clip();
      const inner=scaled(main,cx,cy,.94),course=scaled(main,cx,cy,.67,.72);
      path(ctx,[main,inner]);ctx.fillStyle='#78847121';ctx.fill('evenodd');
      path(ctx,[inner],8*unit);ctx.strokeStyle='#777f6d64';ctx.lineWidth=2.5*unit;ctx.stroke();
      path(ctx,[scaled(inner,cx,cy,.992)],8*unit);ctx.strokeStyle='#f2efcf55';ctx.lineWidth=1.5*unit;ctx.stroke();
      // Large, unequal polygonal slabs avoid a repeated square pavement texture.
      path(ctx,[course],4*unit);ctx.strokeStyle='#78816c32';ctx.lineWidth=1.7*unit;ctx.stroke();
      for(let i=0;i<main.length;i++){
        const j=(i+1)%main.length,a=inner[i],b=inner[j],c=course[i],d=course[j];
        line(ctx,a,c,'#727b6a38',1.7*unit);
        const fraction=.42+(i%3)*.08;
        const edge=[a[0]+(b[0]-a[0])*fraction,a[1]+(b[1]-a[1])*fraction];
        const inside=[c[0]+(d[0]-c[0])*(fraction+.07),c[1]+(d[1]-c[1])*(fraction+.07)];
        line(ctx,edge,inside,'#78816c28',1.5*unit);
        if(i%2===0){path(ctx,[[a,b,d,c]],5);ctx.fillStyle=i%4?'#d5d4a90b':'#617c6b0b';ctx.fill();}
      }
      // Seven blades form a worn inlay, never a light or an animated combat marker.
      const radius=178*unit;ctx.beginPath();ctx.arc(cx,cy,radius,0,TAU);ctx.strokeStyle='#777e681e';ctx.lineWidth=3*unit;ctx.stroke();
      ctx.beginPath();ctx.arc(cx,cy,radius-12*unit,0,TAU);ctx.strokeStyle='#e8e0bc2b';ctx.lineWidth=1.5*unit;ctx.stroke();
      for(let i=0;i<7;i++){
        ctx.save();ctx.translate(cx,cy);ctx.rotate(i*TAU/7);
        path(ctx,[[[-5*unit,-40*unit],[-7*unit,-126*unit],[0,-153*unit],[7*unit,-126*unit],[5*unit,-40*unit]]]);ctx.fillStyle='#74816d18';ctx.fill();
        line(ctx,[-15*unit,-40*unit],[15*unit,-40*unit],'#7b806620',3*unit);line(ctx,[0,-39*unit],[0,-25*unit],'#7b806620',4*unit);ctx.restore();
      }
      ctx.beginPath();ctx.arc(cx,cy,13*unit,0,TAU);ctx.fillStyle='#7e86661a';ctx.fill();
      // Small worn edge fissures never cross the central VFX space.
      for(let i=0;i<main.length;i++){
        const a=inner[i],b=inner[(i+1)%main.length],t=.22+(i%3)*.19;
        const x=a[0]+(b[0]-a[0])*t,y=a[1]+(b[1]-a[1])*t,dx=cx-x,dy=cy-y,l=Math.hypot(dx,dy);
        ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+dx/l*13+4,y+dy/l*13);ctx.lineTo(x+dx/l*28,y+dy/l*28+5);ctx.strokeStyle='#747b662d';ctx.lineWidth=1.5*unit;ctx.stroke();
      }
      ctx.restore();
    }
    // Sparse ground-only grains at the coast; all furniture and plants are independent sprites.
    for(let i=0;i<shape.shore.length;i+=3){
      const s=shape.shore[i],x=(s.ax+s.bx)/2-s.nx*(22+random()*16),y=(s.ay+s.by)/2-s.ny*(22+random()*16);
      if(contains([main],x,y))continue;
      ctx.beginPath();ctx.ellipse(x,y,1.1+random()*1.7,.8+random(),random()*TAU,0,TAU);ctx.fillStyle='#72765e38';ctx.fill();
    }
    ctx.restore();
    const sandZones=[];
    for(let i=0;i<shape.shore.length&&sandZones.length<10;i++){
      const s=shape.shore[i],length=Math.hypot(s.bx-s.ax,s.by-s.ay);if(length<20)continue;
      const x=(s.ax+s.bx)/2-s.nx*40,y=(s.ay+s.by)/2-s.ny*40;
      if(sandZones.some(z=>Math.hypot(z.x+z.w/2-x,z.y+z.h/2-y)<270*unit))continue;
      const z={id:`seven-coast-${i}`,x:x-37*unit,y:y-11*unit,w:74*unit,h:22*unit,count:4};
      const points=[[z.x,z.y],[z.x+z.w,z.y],[z.x,z.y+z.h],[z.x+z.w,z.y+z.h]];
      if(points.every(p=>contains(shape.land,...p)&&!contains([main],...p)))sandZones.push(z);
    }
    return {ground,geometry:shape,shore:shape.shore,sandZones,waterAt};
  }
  const api={contours,contains,geometry,build};root.MareSevenBladesTerrain=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
