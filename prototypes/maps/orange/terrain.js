/* Modular ground materials and geometric transitions. No full-map background image. */
'use strict';
((root)=>{
 const TAU=Math.PI*2,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 const blend=(a,b,x)=>{const u=clamp((x-a)/(b-a),0,1);return u*u*(3-2*u);};
 const rects={grassA:[0,0,512,512],grassB:[512,0,512,512],dirt:[1024,0,512,512],sand:[0,512,512,512],water:[512,512,512,512],stone:[1024,512,512,512]};
 function path(c,points){c.beginPath();points.forEach((p,i)=>i?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1]));c.closePath();}
 function inside(x,y,points){let v=false;for(let i=0,j=points.length-1;i<points.length;j=i++){const a=points[i],b=points[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])v=!v;}return v;}
 function smooth(points,step=12){
  if(points.length<2)return points.slice();const result=[];
  for(let i=0;i<points.length-1;i++){
   const a=points[Math.max(0,i-1)],b=points[i],c=points[i+1],d=points[Math.min(points.length-1,i+2)];
   const n=Math.max(2,Math.ceil(Math.hypot(c[0]-b[0],c[1]-b[1])/step));
   for(let j=0;j<n;j++){const t=j/n,t2=t*t,t3=t2*t;result.push([0,1].map(k=>.5*((2*b[k])+(-a[k]+c[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t2+(-a[k]+3*b[k]-3*c[k]+d[k])*t3)));}
  }result.push(points[points.length-1]);return result;
 }
 function normal(points,i){const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)],dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)||1;return [dy/len,-dx/len];}
 function roadEdges(road,index){
  const centers=smooth(road.points,12),left=[],right=[];
  centers.forEach((p,i)=>{const n=normal(centers,i),s=i*12,r=road.width*.5*(1+.085*Math.sin(s*.033+index*3)+.035*Math.sin(s*.12));left.push([p[0]+n[0]*r,p[1]+n[1]*r]);right.push([p[0]-n[0]*r,p[1]-n[1]*r]);});
  return{centers,left,right,polygon:[...left,...right.slice().reverse()]};
 }
 function makePattern(atlas,rect,size,createCanvas,target){
  // Mirroring at shared edges makes the material continuous without enlarging it.
  const c=createCanvas(size*2,size*2),ct=c.getContext('2d');ct.imageSmoothingEnabled=true;ct.imageSmoothingQuality='high';
  for(let y=0;y<2;y++)for(let x=0;x<2;x++){
   ct.save();ct.translate(x?size*2:0,y?size*2:0);ct.scale(x?-1:1,y?-1:1);ct.drawImage(atlas,...rect,0,0,size,size);ct.restore();
  }return target.createPattern(c,'repeat');
 }
 function build(M,atlas,createCanvas,detailAtlas){
  let seed=7182;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const ground=createCanvas(M.width,M.height),c=ground.getContext('2d');
  c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
  const water=createCanvas(M.width,M.height),wc=water.getContext('2d'),foam=createCanvas(M.width,M.height),fc=foam.getContext('2d');
  const patterns={};for(const [key,rect]of Object.entries(rects))patterns[key]=makePattern(atlas,rect,key==='water'?256:192,createCanvas,c);
  // Small, staggered limestone blocks keep town streets distinct from garden paths.
  // The pattern uses the same stone material palette as Dawn, with editable road masks.
  const cobble=createCanvas(128,96),cc=cobble.getContext('2d');
  cc.fillStyle='#8d927e';cc.fillRect(0,0,128,96);
  const stoneColors=['#bbb9a1','#c5c1a8','#b0b39d','#c9c5ad','#b6b8a0'];
  for(let row=0;row<4;row++)for(let col=-1;col<5;col++){
    const x=col*32+(row%2?16:0),y=row*24,idx=((row*3+col+10)%stoneColors.length);
    cc.beginPath();cc.moveTo(x+3,y+2);cc.lineTo(x+27,y+1);cc.lineTo(x+31,y+5);cc.lineTo(x+30,y+20);cc.lineTo(x+25,y+23);cc.lineTo(x+2,y+21);cc.lineTo(x+1,y+7);cc.closePath();
    cc.fillStyle=stoneColors[idx];cc.fill();cc.strokeStyle='#ddd8bd';cc.lineWidth=.8;cc.stroke();
    cc.strokeStyle='#858a7755';cc.beginPath();cc.moveTo(x+5,y+19);cc.lineTo(x+27,y+19);cc.stroke();
  }
  cc.globalAlpha=.12;cc.drawImage(atlas,...rects.stone,0,0,128,96);cc.globalAlpha=1;
  patterns.cobble=c.createPattern(cobble,'repeat');
  // Calm grass color stays separate from individual plants; no printed tuft grid.
  if(detailAtlas){
   patterns.grassA=makePattern(atlas,[280,160,180,135],192,createCanvas,c);
   patterns.grassB=makePattern(atlas,[780,210,180,90],192,createCanvas,c);
  }
  const coast=smooth(M.land.slice(1),14),offset=(amount)=>coast.map((p,i)=>{const n=normal(coast,i),d=typeof amount==='function'?amount(p,i):amount;return[p[0]+n[0]*d,p[1]+n[1]*d];});
  function coastLine(ctx,points,width,color){if(points.length<2)return;ctx.beginPath();ctx.moveTo(...points[0]);for(const p of points.slice(1))ctx.lineTo(...p);ctx.lineWidth=width;ctx.strokeStyle=color;ctx.lineCap='round';ctx.lineJoin='round';ctx.stroke();}
  function band(ctx,a,b,paint){path(ctx,[...a,...b.slice().reverse()]);ctx.fillStyle=paint;ctx.fill();}
  c.fillStyle=patterns.water;c.fillRect(0,0,M.width,M.height);
  const seaTint=c.createLinearGradient(0,200,M.width,M.height);seaTint.addColorStop(0,'#64c9c01a');seaTint.addColorStop(1,'#174b7a35');c.fillStyle=seaTint;c.fillRect(0,0,M.width,M.height);
  // Shallows track the actual shoreline; the north and west are land continuations.
  const cliffDepth=(p,i)=>{
   const height=blend(1950,2200,p[0])*blend(570,760,p[1])*(1-blend(1300,1510,p[1]));
   return 8+20*height+Math.sin(i*.31)*(3+height*3);
  };
  const outer=offset((p,i)=>cliffDepth(p,i)+9),surf=offset((p,i)=>cliffDepth(p,i)+17);
  coastLine(c,outer,125,'#5bbfba50');coastLine(c,outer,76,'#72ccc060');coastLine(c,outer,35,'#9ad9c778');
  wc.drawImage(ground,0,0);
  // Independent sea mask: cliffs, ground and dock are excluded geometrically.
  wc.save();wc.globalCompositeOperation='destination-out';path(wc,[M.land[0],...outer]);wc.fill();wc.fillRect(M.pier.x-4,M.pier.y-2,M.pier.w+8,M.pier.h+8);wc.restore();
  for(let i=0;i<surf.length-3;i+=4){const a=surf[i],b=surf[i+1],d=surf[i+2];fc.beginPath();fc.moveTo(...a);fc.quadraticCurveTo(b[0]+2,b[1]+2,...d);fc.strokeStyle=i%3?'#e0f5dba0':'#f5ffedb0';fc.lineWidth=i%3?2:3.5;fc.lineCap='round';fc.stroke();}
  c.drawImage(foam,0,0);
  band(c,coast,outer,patterns.stone);
  coastLine(c,outer,1.8,'#76674e99');
  // Local facets give the bank readable 2D volume without a painted landscape.
  for(let i=1;i<coast.length-2;i+=2){const p=coast[i],n=normal(coast,i),h=cliffDepth(p,i);if(h<13)continue;
   const q=outer[i],r=outer[i+1];c.strokeStyle='#6d604780';c.lineWidth=1.2;c.beginPath();c.moveTo(p[0]+n[0]*4,p[1]+n[1]*4);c.lineTo(q[0],q[1]);c.lineTo(r[0],r[1]);c.stroke();
  }
  c.save();path(c,M.land);c.clip();c.fillStyle=patterns.grassA;c.fillRect(0,0,M.width,M.height);
  // Material B appears in irregular patches, with no square grid border.
  for(let i=0;i<70;i++){
   const x=random()*M.width,y=random()*M.height,rx=80+random()*170,ry=45+random()*95,pts=[];
   for(let k=0;k<13;k++){const a=k/13*TAU,r=.82+random()*.25;pts.push([x+Math.cos(a)*rx*r,y+Math.sin(a)*ry*r]);}
   path(c,pts);c.globalAlpha=.28;c.fillStyle=patterns.grassB;c.fill();
  }c.globalAlpha=1;
  // Sand is part of the traversable land, not a decorative strip beyond it.
  const beachInner=offset((p,i)=>-(8+44*blend(1330,1600,p[1])+16*(1-blend(530,750,p[1]))+Math.sin(i*.35)*10*blend(1330,1600,p[1])));
  band(c,coast,beachInner,patterns.sand);
  const greenLip=offset(-3);coastLine(c,greenLip,1.25,'#697f4150');
  // Street squares and the pirate terrace have independent editable material footprints.
  for(const zone of M.pavedZones||[]){
    if(zone.material==='terrace'){path(c,zone.points.map(([x,y])=>[x,y+22]));c.fillStyle='#766a53';c.fill();}
    path(c,zone.points);c.fillStyle=zone.material==='terrace'?patterns.cobble:zone.material==='sandstone'?patterns.sand:(patterns[zone.material]||patterns.stone);c.fill();
    if(zone.material==='sandstone'){
      c.lineWidth=19;c.strokeStyle=patterns.cobble;c.stroke();
      c.save();path(c,zone.points);c.clip();
      for(let j=0;j<28;j++){
        const xs=zone.points.map(p=>p[0]),ys=zone.points.map(p=>p[1]),x=Math.min(...xs)+random()*(Math.max(...xs)-Math.min(...xs)),y=Math.min(...ys)+random()*(Math.max(...ys)-Math.min(...ys)),rx=45+random()*120,ry=12+random()*36;
        const g=c.createRadialGradient(x,y,1,x,y,rx);g.addColorStop(0,j%3?'#b99b6033':'#e6dab42b');g.addColorStop(1,'#d6bc8c00');
        c.save();c.translate(x,y);c.scale(1,ry/rx);c.translate(-x,-y);c.fillStyle=g;c.fillRect(x-rx,y-rx,rx*2,rx*2);c.restore();
      }c.restore();
    }else{c.lineWidth=2;c.strokeStyle='#65755a60';c.stroke();}
  }
  // The materials follow editable road geometry rather than a fixed illustration.
  const roads=M.roads.map(roadEdges);
  for(let i=0;i<roads.length;i++){const r=roads[i];path(c,r.polygon);c.fillStyle=patterns[M.roads[i].material]||patterns.dirt;c.fill();
    for(const point of [r.centers[0],r.centers[r.centers.length-1]]){c.beginPath();c.ellipse(point[0],point[1],M.roads[i].width*.49,M.roads[i].width*.48,0,0,TAU);c.fill();}
  }
  if(M.plaza?.length&&!M.pavedZones?.length){
    const p=M.plaza;c.beginPath();c.moveTo((p[0][0]+p[p.length-1][0])/2,(p[0][1]+p[p.length-1][1])/2);
    for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length];c.quadraticCurveTo(...a,(a[0]+b[0])/2,(a[1]+b[1])/2);}c.closePath();c.fillStyle=patterns.dirt;c.fill();
  }
  // Ragged vegetation replaces a uniform outline around each path.
  for(const r of roads){
   for(const points of [r.left,r.right])for(let i=1;i<points.length-1;i+=2){
    const p=points[i];if(!inside(p[0],p[1],M.land))continue;
    const a=random()*TAU,len=3+random()*6;c.lineWidth=1.5;c.strokeStyle=random()>.5?'#728e46':'#8bad55';
    c.beginPath();c.moveTo(p[0],p[1]+2);c.quadraticCurveTo(p[0]+Math.cos(a)*2,p[1]-2,p[0]+Math.cos(a)*len,p[1]-len*.6);c.stroke();
    if(i%6===1){c.fillStyle='#7e9f4d';c.beginPath();c.ellipse(p[0],p[1],2.5+random()*4,1.5+random()*2,random()*2,0,TAU);c.fill();}
   }
  }
  // Ground contact is local: worn earth at feet, paths and individual stepping stones.
  for(const p of M.objects||[]){
   if(p.water||!p.building)continue;
   const x=p.x+p.w/2,y=p.base+8,rx=p.w*.34,pts=[];
   for(let i=0;i<11;i++){const a=i/11*TAU;pts.push([x+Math.cos(a)*rx*(.86+random()*.18),y+Math.sin(a)*19*(.8+random()*.25)]);}
   path(c,pts);c.globalAlpha=.48;c.fillStyle=patterns.dirt;c.fill();c.globalAlpha=1;
  }
  if(!M.edgeRidges&&M.width>1500&&M.height>1500){
   const stones=[[955,1135,22,12],[990,1180,28,16],[1035,1160,18,11],[960,1220,19,11],[1018,1270,25,14],[1070,1308,21,12],[1130,1340,23,13],[870,1138,25,12],[830,1130,16,10],[1165,1190,19,12]];
   for(const [x,y,rx,ry]of stones){const pts=[];for(let i=0;i<7;i++){const a=i/7*TAU,r=.83+random()*.2;pts.push([x+Math.cos(a)*rx*r,y+Math.sin(a)*ry*r]);}path(c,pts);c.fillStyle='#aaa78a';c.fill();c.lineWidth=1.25;c.strokeStyle='#777e5e';c.stroke();c.beginPath();c.moveTo(x-rx*.6,y-ry*.45);c.lineTo(x+rx*.25,y-ry*.75);c.strokeStyle='#dfcfaa';c.stroke();}
  }
  if(detailAtlas){
   const pieces={tuft:[48,216,419,111],patch:[542,205,450,140],ivy:[1063,184,428,185],flowers:[60,701,402,167],pebbles:[586,701,351,167],litter:[1090,706,374,152]};
   const inDirt=(x,y)=>roads.some(r=>inside(x,y,r.polygon))||(M.plaza?.length&&inside(x,y,M.plaza))||(M.pavedZones||[]).some(z=>inside(x,y,z.points));
   const nearShore=(x,y)=>coast.some(p=>Math.abs(p[0]-x)<70&&Math.abs(p[1]-y)<70);
   const isLawn=(x,y)=>inside(x,y,M.land)&&!inDirt(x,y)&&!nearShore(x,y);
   function decal(kind,x,y,width,flip=false){
    const rect=pieces[kind],h=width*rect[3]/rect[2];c.save();c.translate(x,y);if(flip)c.scale(-1,1);c.drawImage(detailAtlas,...rect,-width/2,-h,width,h);c.restore();
   }
   // Scattered clumps leave open lawn between them instead of covering every tile.
   for(let i=0;i<105;i++){
    const x=random()*M.width,y=random()*M.height;if(!isLawn(x,y))continue;
    const n=1+Math.floor(random()*4);
    for(let j=0;j<n;j++){const a=random()*TAU,r=random()*70,px=x+Math.cos(a)*r,py=y+Math.sin(a)*r*.65;if(isLawn(px,py))decal(j%3?'tuft':'patch',px,py,25+random()*40,random()>.5);}
   }
   // Roots and yards collect vegetation and fallen leaves locally.
   for(const p of M.objects||[]){
    const tree=/^tree/.test(p.kind),house=!!p.building;if(!tree&&!house)continue;
    const cx=p.x+p.w/2;
    for(let j=0;j<(tree?5:4);j++){
     const px=cx+(random()-.5)*p.w*.83,py=p.base+12+(random()-.5)*35;if(!isLawn(px,py))continue;
     decal(tree?(j===0?'ivy':j===1?'litter':'tuft'):(j%2?'flowers':'patch'),px,py,(tree?40:38)+random()*42,random()>.5);
    }
   }
   // Grass overlaps short, irregular sections of the road edge; entrances stay clear.
   for(const r of roads)for(const edge of [r.left,r.right])for(let i=4;i<edge.length-3;i+=6+Math.floor(random()*6)){
    const [x,y]=edge[i];if(!isLawn(x,y+5))continue;decal('tuft',x,y+7,22+random()*23,random()>.5);
   }
   for(let i=0;i<beachInner.length;i+=5+Math.floor(random()*5)){
    const [x,y]=beachInner[i];if(inside(x,y,M.land)&&!inDirt(x,y))decal('tuft',x,y+2,24+random()*25,random()>.5);
   }
   // A few pebble groups add scale to the dirt without turning paths into cobblestone.
   for(let i=0;i<roads.length;i++){
    const r=roads[i];for(let j=7;j<r.centers.length-3;j+=17){const p=r.centers[j],n=normal(r.centers,j),side=(random()>.5?1:-1)*M.roads[i].width*.23;decal('pebbles',p[0]+n[0]*side,p[1]+n[1]*side,16+random()*14,random()>.5);}
   }
  }
  if(M.edgeRidges){
    // Broken rock banks finish the crop without creating a rectangular road-like frame.
    // The low mossy apron varies in depth; the solid ridge dimensions come from the map's boundary data.
    const ridgeConfig=typeof M.edgeRidges==='object'?M.edgeRidges:{},northLength=ridgeConfig.northLength||2740,westLength=ridgeConfig.westLength||1770,northSolid=ridgeConfig.northSolid||82,westSolid=ridgeConfig.westSolid||76;
    const northEdge=[],westEdge=[];
    for(let x=0;x<=northLength;x+=44){const depth=northSolid+9+26*(1+Math.sin(x*.014+1))*.5+31*(1+Math.sin(x*.037))*.5;northEdge.push([x,depth]);}
    northEdge.push([northLength,northSolid+24]);
    for(let y=0;y<=westLength;y+=42){const depth=westSolid+8+27*(1+Math.sin(y*.017))*.5+29*(1+Math.sin(y*.043+1))*.5;westEdge.push([depth,y]);}
    westEdge.push([westSolid+23,westLength]);
    const north=[[0,0],[northLength,0],...northEdge.slice().reverse()],west=[[0,0],...westEdge,[0,westLength+5]];
    for(const [ridge,edge,horizontal]of [[north,northEdge,true],[west,westEdge,false]]){
      c.save();path(c,ridge);c.clip();c.fillStyle=patterns.stone;c.fillRect(0,0,M.width,M.height);
      c.fillStyle='#6b7e6978';c.fillRect(0,0,M.width,M.height);
      // Uneven shaded facets, weather cracks and moss merge the bank with the groves.
      for(let i=1;i<edge.length;i++){
        const a=edge[i-1],b=edge[i],reach=18+(i*17%37),inner=horizontal?[(a[0]+b[0])/2,a[1]-reach]:[a[0]-reach,(a[1]+b[1])/2];
        path(c,[a,inner,b]);c.fillStyle=i%3?'#425b4b3f':'#d0c59a30';c.fill();
        if(i%3!==1){c.strokeStyle='#53674b90';c.lineWidth=2.2;c.beginPath();c.moveTo(...a);c.lineTo(...inner);c.stroke();}
        if(i%4===0){c.fillStyle='#76994d74';c.beginPath();c.ellipse(inner[0],inner[1],horizontal?25:11,horizontal?10:26,.3,0,TAU);c.fill();}
      }c.restore();
      // Soft ground plants bridge only scattered sections, never a continuous border stroke.
      if(detailAtlas)for(let i=2;i<edge.length-2;i+=3){const p=edge[i],w=64+(i%3)*13,h=w*185/428;c.globalAlpha=.78;c.drawImage(detailAtlas,1063,184,428,185,p[0]-w/2,p[1]-h*.6,w,h);}
      c.globalAlpha=1;
    }
  }
  // Shallow stone steps make the raised northern approach legible at gameplay scale.
  if(M.terrace?.stairs){
    const s=M.terrace.stairs,n=7,dh=s.h/n;
    c.fillStyle='#6e6857';c.fillRect(s.x-5,s.y-2,s.w+10,s.h+6);
    for(let i=0;i<n;i++){
      const y=s.y+i*dh;c.fillStyle=i%2?'#c7bd9f':'#bfb599';c.fillRect(s.x,y,s.w,dh-1);
      c.fillStyle='#e0d4b6';c.fillRect(s.x,y,s.w,2);
      c.fillStyle='#8a846d';c.fillRect(s.x,y+dh-3,s.w,2);
      c.strokeStyle='#998e744d';c.lineWidth=1;c.beginPath();c.moveTo(s.x+20+(i%3)*23,y+5);c.lineTo(s.x+s.w-22,y+6);c.stroke();
    }
  }
  c.restore();
  const shore=outer.map((p,i)=>{const n=normal(coast,i);return{x:p[0],y:p[1],nx:n[0],ny:n[1],runup:2+10*blend(1330,1600,coast[i][1])};});
  return{ground,water,foam,coast,shore,materials:6,materialCellPixels:512,worldMaterialTile:192,worldWaterTile:256};
 }
 root.OrangeTerrain={build};if(typeof module!=='undefined')module.exports=root.OrangeTerrain;
})(globalThis);
