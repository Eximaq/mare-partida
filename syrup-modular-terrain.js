/* Syrup's material terrain is presentation-only; navigation stays in syrup-map-data. */
'use strict';
((root)=>{
  const TAU=Math.PI*2;
  function inside(points,x,y){
    let result=false;
    for(let i=0,j=points.length-1;i<points.length;j=i++){
      const a=points[i],b=points[j];
      if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])result=!result;
    }return result;
  }
  function contains(loops,x,y){return loops.some(points=>inside(points,x,y));}
  function trace(ctx,points){
    if(!points.length)return;
    ctx.moveTo(...points[0]);for(let i=1;i<points.length;i++)ctx.lineTo(...points[i]);ctx.closePath();
  }
  function path(ctx,loops){ctx.beginPath();for(const points of loops)trace(ctx,points);}
  function geometry(source){
    const sx=source.width/1448,sy=source.height/1086,points=list=>list.map(([x,y])=>[x*sx,y*sy]);
    // Only the southern edge is coast. North/east/west continue into the island.
    const coast=points([[0,790],[54,810],[124,833],[202,866],[271,904],[349,934],
      [412,949],[459,956],[552,960],[658,956],[758,956],[823,954],[946,958],
      [1038,950],[1128,946],[1215,920],[1290,878],[1390,865],[1448,835]]);
    const upper=points([[0,678],[83,682],[183,696],[288,697],[380,693],[455,681],
      [537,670],[615,651],[676,636],[710,648],[835,634],[875,609],[961,630],
      [1042,654],[1154,674],[1260,665],[1400,650],[1448,640]]);
    const land=[[[0,0],[source.width,0],...coast.slice().reverse()]];
    const plateau=[[[0,0],[source.width,0],...upper.slice().reverse()]];
    const ramp=source.walkableAreas[3].map(p=>[p.x,p.y]);
    const dock=source.walkableAreas[4].map(p=>[p.x,p.y]);
    const docks=[dock];
    const westCliff=points([[0,667],[83,671],[183,685],[288,686],[380,682],
      [455,670],[537,659],[615,640],[676,625],[665,658],[650,706],[627,748],
      [600,790],[571,833],[538,883],[493,911],[447,944],[412,949],[349,934],
      [271,904],[202,866],[124,833],[54,810],[0,790]]);
    const eastCliff=points([[869,599],[961,619],[1042,643],[1154,663],[1260,654],
      [1400,642],[1448,640],[1448,835],[1390,865],[1290,878],[1215,920],
      [1128,946],[1038,950],[977,913],[910,877],[853,832],[821,785],
      [814,741],[831,692],[852,651]]);
    const waterAt=(x,y)=>x>=0&&y>=0&&x<source.width&&y<source.height&&!contains(land,x,y)&&!contains(docks,x,y);
    const shore=[];
    for(let i=0;i<coast.length-1;i++){
      const a=coast[i],b=coast[i+1],dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy),count=Math.ceil(length/42);
      const nx=-dy/length,ny=dx/length;
      for(let j=0;j<count;j++){
        const u=j/count,v=(j+1)/count,ax=a[0]+dx*u,ay=a[1]+dy*u,bx=a[0]+dx*v,by=a[1]+dy*v;
        const mx=(ax+bx)/2,my=(ay+by)/2;
        // Leave a broad dry gap around the dock; waves never cross its boards.
        if(!waterAt(mx+nx*12,my+ny*12)||contains(docks,mx+nx*48,my+ny*48))continue;
        shore.push({ax,ay,bx,by,nx,ny});
      }
    }
    return{land,docks,plateau,ramp,cliffs:[westCliff,eastCliff],coast,upper,shore,waterAt};
  }
  function curve(points,spacing=14){
    const result=[];
    for(let i=0;i<points.length-1;i++){
      const a=points[Math.max(0,i-1)],b=points[i],c=points[i+1],d=points[Math.min(points.length-1,i+2)];
      const count=Math.max(3,Math.ceil(Math.hypot(c[0]-b[0],c[1]-b[1])/spacing));
      for(let j=0;j<count;j++){
        const t=j/count,t2=t*t,t3=t2*t;
        result.push([0,1].map(k=>.5*(2*b[k]+(-a[k]+c[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t2+(-a[k]+3*b[k]-3*c[k]+d[k])*t3)));
      }
    }result.push(points[points.length-1]);return result;
  }
  function roadShape(road,index){
    const centers=curve(road.points),left=[],right=[];
    centers.forEach((p,i)=>{
      const a=centers[Math.max(0,i-1)],b=centers[Math.min(centers.length-1,i+1)],dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy)||1;
      const r=road.width*.5*(1+.05*Math.sin(i*.72+index*3)+.025*Math.sin(i*1.9));
      left.push([p[0]+dy/length*r,p[1]-dx/length*r]);right.push([p[0]-dy/length*r,p[1]+dx/length*r]);
    });return{centers,left,right,polygon:[...left,...right.slice().reverse()]};
  }
  function pattern(ctx,atlas,index,size,createCanvas){
    const tile=createCanvas(size*2,size*2),c=tile.getContext('2d');
    const cellW=atlas.width/3,cellH=atlas.height/2;
    c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
    for(let y=0;y<2;y++)for(let x=0;x<2;x++){
      c.save();c.translate(x?size*2:0,y?size*2:0);c.scale(x?-1:1,y?-1:1);
      c.drawImage(atlas,index%3*cellW,Math.floor(index/3)*cellH,cellW,cellH,0,0,size,size);c.restore();
    }
    // Quiet the local material, keeping its texture beneath independently
    // drawn foliage. No source bitmap is changed or enlarged to map size.
    const tint=['#88a85499','#78934a80','#c6ad7e59','#dfcda44d','#3896a4a6','#a49e8633'];
    c.fillStyle=tint[index];c.fillRect(0,0,tile.width,tile.height);
    return ctx.createPattern(tile,'repeat');
  }
  function build(source,sheets,createCanvas){
    const {width,height}=source,ground=createCanvas(width,height),ctx=ground.getContext('2d'),g=geometry(source);
    const sx=width/1448,sy=height/1086,scaled=list=>list.map(([x,y])=>[x*sx,y*sy]);
    let seed=422070;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
    const keys=['grass','grassB','dirt','sand','water','stone'];
    const colors=['#86a956','#7d9c4c','#c6a978','#decba0','#338f9f','#a2977f'];
    const materials=Object.fromEntries(keys.map((name,i)=>[name,sheets.materials?pattern(ctx,sheets.materials,i,i===4?256:192,createCanvas):colors[i]]));
    ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.lineCap='round';ctx.lineJoin='round';
    ctx.fillStyle=materials.water;ctx.fillRect(0,0,width,height);
    const seaTint=ctx.createLinearGradient(0,1540,width,height);seaTint.addColorStop(0,'#66c9c71b');seaTint.addColorStop(1,'#154c7938');ctx.fillStyle=seaTint;ctx.fillRect(0,0,width,height);
    // Local shallow water and the coast are baked once, before animated waves.
    for(const [lineWidth,color]of [[180,'#68c6bd32'],[112,'#88d4c34d'],[55,'#b5e0c657']]){
      ctx.beginPath();ctx.moveTo(...g.coast[0]);for(const p of g.coast.slice(1))ctx.lineTo(...p);ctx.lineWidth=lineWidth;ctx.strokeStyle=color;ctx.stroke();
    }
    path(ctx,g.land);ctx.fillStyle=materials.sand;ctx.fill();
    // Each cliff shoulder clips an original HD mineral material. This is a
    // local vertical surface, never an enlarged background of the complete map.
    for(let side=0;side<g.cliffs.length;side++){
      const cliff=g.cliffs[side];ctx.save();path(ctx,[cliff]);ctx.clip();
      ctx.fillStyle=materials.stone;ctx.fillRect(0,0,width,height);
      if(sheets.cliff)ctx.drawImage(sheets.cliff,side?width-1536:0,1110,1536,1024);
      const shade=ctx.createLinearGradient(0,1260,0,2020);
      shade.addColorStop(0,'#8f9e7930');shade.addColorStop(.65,'#5a685724');shade.addColorStop(1,'#3d5e5866');
      ctx.fillStyle=shade;ctx.fillRect(0,1100,width,1030);ctx.restore();
    }
    // Plateau fills beneath the buildings as well as the traversable paths.
    path(ctx,g.plateau);ctx.fillStyle=materials.grass;ctx.fill();
    ctx.save();path(ctx,g.plateau);ctx.clip();
    for(let i=0;i<95;i++){
      const x=random()*width,y=random()*1460,rx=55+random()*175,ry=24+random()*85,points=[];
      for(let j=0;j<11;j++){const a=j/11*TAU,r=.8+random()*.2;points.push([x+Math.cos(a)*rx*r,y+Math.sin(a)*ry*r]);}
      path(ctx,[points]);ctx.globalAlpha=.17;ctx.fillStyle=materials.grassB;ctx.fill();
    }ctx.globalAlpha=1;
    const hill=ctx.createLinearGradient(0,0,0,1450);hill.addColorStop(0,'#214d381d');hill.addColorStop(.5,'#bbcd6a05');hill.addColorStop(1,'#dec9790a');ctx.fillStyle=hill;ctx.fillRect(0,0,width,1450);
    ctx.restore();
    // The traversable southern cut retains exactly the supplied dry polygon.
    ctx.save();path(ctx,[g.ramp]);ctx.clip();ctx.fillStyle=materials.sand;
    for(let y=1200;y<height;y+=4){const u=Math.max(0,Math.min(1,(y-1250)/160));ctx.globalAlpha=u*u*(3-2*u);ctx.fillRect(0,y,width,4);}
    ctx.restore();
    // Worn central strip and side shadows make the slope readable, without
    // placing any rocky obstacle or moving texture inside the navigable lane.
    ctx.save();path(ctx,[g.ramp]);ctx.clip();
    const rampTint=ctx.createLinearGradient(0,1250,0,2020);rampTint.addColorStop(0,'#b88e5c20');rampTint.addColorStop(.62,'#f3d9a80a');rampTint.addColorStop(1,'#f3e5bc18');ctx.fillStyle=rampTint;ctx.fillRect(850,1230,1350,850);
    const rampSides=[scaled([[676,625],[665,658],[650,706],[627,748],[600,790],[571,833],[538,883],[493,911]]),scaled([[869,599],[852,651],[831,692],[814,741],[821,785],[853,832],[910,877],[977,913]])];
    for(const edge of rampSides){ctx.beginPath();ctx.moveTo(...edge[0]);for(const p of edge.slice(1))ctx.lineTo(...p);ctx.lineWidth=15;ctx.strokeStyle='#776e4c1c';ctx.stroke();}
    ctx.restore();
    // Narrow, irregular country roads link every existing door and open gate.
    const roads=[
      {width:76,points:[[724,890],[719,792],[727,695],[744,611],[751,536],[743,467],[768,407],[798,341],[798,241]]},
      {width:57,points:[[745,469],[659,456],[610,469],[521,479],[428,484],[330,489],[279,483]]},
      {width:51,points:[[743,463],[681,373],[585,342],[506,314],[435,312],[372,298],[362,265]]},
      {width:43,points:[[433,312],[333,318],[245,325],[166,319],[131,296]]},
      {width:50,points:[[332,487],[302,552],[291,597],[330,638],[442,662],[547,666],[640,645],[741,610]]},
      {width:39,points:[[300,563],[242,599],[198,630],[150,635]]},
      {width:40,points:[[442,662],[467,631]]},
      {width:53,points:[[797,380],[938,332],[1078,338],[1179,385],[1265,455],[1258,511],[1152,551],[1091,542],[1006,562],[897,559],[782,540]]},
      {width:39,points:[[1083,339],[1125,308],[1180,295]]},
      {width:37,points:[[606,467],[582,442],[555,439]]}
    ].map(r=>({width:r.width*sx,points:scaled(r.points)}));
    const roadShapes=roads.map(roadShape),roadAt=(x,y)=>roadShapes.some(r=>inside(r.polygon,x,y));
    ctx.save();path(ctx,[...g.plateau,g.ramp]);ctx.clip();
    for(let i=0;i<roadShapes.length;i++){
      const r=roadShapes[i];path(ctx,[r.polygon]);ctx.fillStyle=materials.dirt;ctx.fill();
      for(const p of [r.centers[0],r.centers[r.centers.length-1]]){ctx.beginPath();ctx.ellipse(p[0],p[1],roads[i].width*.48,roads[i].width*.48,0,0,TAU);ctx.fill();}
    }
    // Kaya's courtyard has a gravel approach, with lawn gardens on both sides.
    const court=scaled([[760,213],[835,213],[851,257],[833,292],[840,320],[759,320],[765,290],[746,261]]);
    path(ctx,[court]);ctx.fillStyle=materials.sand;ctx.fill();
    const courtWalk=curve(scaled([[565,284],[640,279],[714,272],[768,253],[831,253],[916,276],[1025,280]]));
    ctx.beginPath();ctx.moveTo(...courtWalk[0]);for(const p of courtWalk.slice(1))ctx.lineTo(...p);ctx.lineWidth=23*sx;ctx.strokeStyle=materials.dirt;ctx.stroke();
    // Local patches have soft irregular outlines. The path itself never moves.
    for(const r of roadShapes)for(const edge of [r.left,r.right])for(let i=1;i<edge.length;i+=2){
      const [x,y]=edge[i];if(!contains(g.plateau,x,y))continue;
      const len=3+random()*6;ctx.lineWidth=1.35;ctx.strokeStyle=random()>.5?'#6c8e48a1':'#93ae5bb0';
      ctx.beginPath();ctx.moveTo(x,y+2);ctx.quadraticCurveTo(x+2,y-1,x+(random()-.5)*8,y-len);ctx.stroke();
      if(i%9===1){ctx.fillStyle='#829f5245';ctx.beginPath();ctx.ellipse(x,y,3+random()*7,2+random()*3,0,0,TAU);ctx.fill();}
    }
    // Sparse embedded pebbles, never a repeating cobblestone road.
    for(let i=0;i<260;i++){
      const x=random()*width,y=410+random()*1460;if(!roadAt(x,y)||random()>.4)continue;
      ctx.fillStyle=random()>.5?'#a899765e':'#e2cba15c';ctx.beginPath();ctx.ellipse(x,y,1.8+random()*3.5,1+random()*1.8,random(),0,TAU);ctx.fill();
    }
    ctx.restore();
    // The grassy cliff lip has short overhanging blades, never a straight edge.
    const rim=curve(g.upper,10);
    for(let i=0;i<rim.length;i+=2){
      const [x,y]=rim[i];if(inside(g.ramp,x,y))continue;
      ctx.strokeStyle=i%3?'#6c8f48':'#a0b966';ctx.lineWidth=1.8;
      ctx.beginPath();ctx.moveTo(x,y-2);ctx.quadraticCurveTo(x+2,y+4,x+5,y+2+random()*5);ctx.stroke();
    }
    // The retained timber pier is drawn in 1:1 world pixels, with shallow
    // horizontal grain and a slim rim so its usable passage stays obvious.
    ctx.save();ctx.translate(7,10);path(ctx,g.docks);ctx.fillStyle='#173f484f';ctx.fill();ctx.restore();
    path(ctx,g.docks);ctx.fillStyle='#9e774a';ctx.fill();ctx.lineWidth=10;ctx.strokeStyle='#735c3c';ctx.stroke();
    ctx.save();path(ctx,g.docks);ctx.clip();
    const minX=Math.min(...g.docks[0].map(p=>p[0])),maxX=Math.max(...g.docks[0].map(p=>p[0])),minY=Math.min(...g.docks[0].map(p=>p[1])),maxY=Math.max(...g.docks[0].map(p=>p[1]));
    const boards=['#c5a374','#bb9767','#c9a879','#bf9c6d'];
    for(let y=minY,i=0;y<maxY;y+=23,i++){
      ctx.fillStyle=boards[i%4];ctx.fillRect(minX,y,maxX-minX,21.5);ctx.fillStyle='#e3c68e';ctx.fillRect(minX,y+1,maxX-minX,1.3);
      for(let x=minX+9;x<maxX;x+=80){
        ctx.strokeStyle='#886a4452';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x,y+7);ctx.bezierCurveTo(x+16,y+4,x+46,y+11,x+67,y+7);ctx.stroke();
        ctx.beginPath();ctx.moveTo(x+11,y+16);ctx.bezierCurveTo(x+25,y+13,x+44,y+19,x+59,y+15);ctx.stroke();
        ctx.fillStyle='#765c3c';ctx.fillRect(x+3,y+10,2,2);
      }
    }ctx.restore();path(ctx,g.docks);ctx.strokeStyle='#e1c38a';ctx.lineWidth=1.5;ctx.stroke();
    const sandZones=[
      {id:'syrup-ramp-drift',x:1450,y:1610,w:100,h:75,count:5},
      {id:'syrup-cove-west',x:1130,y:1950,w:145,h:45,count:5},
      {id:'syrup-cove-east',x:1745,y:1955,w:145,h:40,count:5}
    ].filter(z=>[[z.x,z.y],[z.x+z.w,z.y+z.h]].every(([x,y])=>!g.waterAt(x,y)));
    return{ground,width,height,geometry:g,shore:g.shore,sandZones,waterAt:g.waterAt,roadAt,materialCellPixels:sheets.materials?sheets.materials.width/3:0,worldMaterialTile:192};
  }
  root.MareSyrupModularTerrain={build,geometry,contains};
  if(typeof module!=='undefined')module.exports=root.MareSyrupModularTerrain;
})(globalThis);
