/* Material-built Marineford. The six hunts and weekly arena keep their original geometry. */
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
  const contains=(loops,x,y)=>loops.some(p=>inside(p,x,y));
  function path(ctx,loops){
    ctx.beginPath();
    for(const p of loops){if(!p.length)continue;ctx.moveTo(...p[0]);for(const v of p.slice(1))ctx.lineTo(...v);ctx.closePath();}
  }
  function geometry(source){
    const sx=source.width/1448,sy=source.height/1086,scaled=points=>points.map(([x,y])=>[x*sx,y*sy]);
    // The outer masonry silhouette surrounds the retained floor and its solid
    // towers. The quay is part of this single loop, with no overlapping masks.
    const outline=scaled([[0,0],[1448,0],[1448,270],[1415,290],[1410,330],
      [1415,395],[1410,469],[1396,500],[1355,522],[1330,566],[1338,628],
      [1310,695],[1268,750],[1232,789],[1226,863],[1208,923],[1155,953],
      [1089,939],[1048,916],[974,944],[912,955],[925,1086],[520,1086],
      [539,955],[464,944],[404,918],[360,942],[304,954],[251,928],
      [227,870],[224,791],[192,750],[153,696],[125,628],[128,560],
      [112,519],[56,500],[36,468],[28,405],[30,352],[50,322],[38,300],[0,280]]);
    const land=[outline],docks=[],floor=source.walkableAreas.map(p=>p.map(q=>[q.x,q.y]));
    const waterAt=(x,y)=>x>=0&&y>=0&&x<source.width&&y<source.height&&!inside(outline,x,y);
    const floorAt=(x,y)=>contains(floor,x,y),shore=[];
    for(let i=0;i<outline.length;i++){
      const a=outline[i],b=outline[(i+1)%outline.length],dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);
      if(!length)continue;const nx=dy/length,ny=-dx/length,count=Math.ceil(length/42);
      for(let j=0;j<count;j++){
        const u=j/count,v=(j+1)/count,ax=a[0]+dx*u,ay=a[1]+dy*u,bx=a[0]+dx*v,by=a[1]+dy*v,mx=(ax+bx)/2,my=(ay+by)/2;
        if(!waterAt(mx+nx*14,my+ny*14)||waterAt(mx-nx*14,my-ny*14))continue;
        shore.push({ax,ay,bx,by,nx,ny});
      }
    }
    return{land,docks,floor,plaza:floor[0],quay:floor[1],stairs:floor[2],shore,waterAt,floorAt};
  }
  function materialPattern(ctx,atlas,index,size,canvas){
    const tile=canvas(size*2,size*2),c=tile.getContext('2d'),cw=atlas.width/3,ch=atlas.height/2;
    c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
    for(let row=0;row<2;row++)for(let col=0;col<2;col++){
      c.save();c.translate(col?size*2:0,row?size*2:0);c.scale(col?-1:1,row?-1:1);
      c.drawImage(atlas,index%3*cw,Math.floor(index/3)*ch,cw,ch,0,0,size,size);c.restore();
    }
    // Keep small material variation, rather than a loud repeating tile motif.
    c.fillStyle=['#c8cfc523','#acb6ad23','#286d7c66','#83939d24','#a27d5120','#b8ad9326'][index];
    c.fillRect(0,0,tile.width,tile.height);return ctx.createPattern(tile,'repeat');
  }
  function build(source,sheets,createCanvas){
    const {width,height}=source,g=geometry(source),ground=createCanvas(width,height),ctx=ground.getContext('2d');
    const sx=width/1448,sy=height/1086,scaled=p=>p.map(([x,y])=>[x*sx,y*sy]);
    let seed=422078;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
    const names=['paving','worn','water','wall','wood','dust'],sizes=[192,192,256,160,160,192],colors=['#c9d0c5','#b3bdb0','#2d7284','#7e929e','#ac8154','#bdb198'];
    const materials=Object.fromEntries(names.map((name,i)=>[name,sheets.materials?materialPattern(ctx,sheets.materials,i,sizes[i],createCanvas):colors[i]]));
    ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.lineJoin='round';ctx.lineCap='round';
    ctx.fillStyle=materials.water;ctx.fillRect(0,0,width,height);
    const ocean=ctx.createLinearGradient(0,450,width,height);ocean.addColorStop(0,'#89c9cd14');ocean.addColorStop(1,'#143f632b');ctx.fillStyle=ocean;ctx.fillRect(0,0,width,height);
    // Cool shallow water hugs the masonry, with no foam over the stone floor.
    for(const [stroke,color]of [[100,'#91c9c326'],[57,'#b1dbcf32'],[23,'#d0e3d33d']]){
      path(ctx,g.land);ctx.lineWidth=stroke;ctx.strokeStyle=color;ctx.stroke();
    }
    path(ctx,g.land);ctx.fillStyle=materials.wall;ctx.fill();
    ctx.save();path(ctx,g.land);ctx.clip();
    const faceShade=ctx.createLinearGradient(0,640,0,height);faceShade.addColorStop(0,'#e5e5d709');faceShade.addColorStop(.4,'#32495724');faceShade.addColorStop(1,'#253d4c5e');ctx.fillStyle=faceShade;ctx.fillRect(0,0,width,height);
    // Wall courses are small and offset, avoiding a stretched facade texture.
    ctx.lineWidth=1;
    for(let y=500,row=0;y<height;y+=33,row++){
      ctx.strokeStyle='#4b606b45';ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(width,y);ctx.stroke();
      for(let x=(row%2)*34;x<width;x+=68){ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,y+33);ctx.stroke();}
      ctx.strokeStyle='#dce4d44b';ctx.beginPath();ctx.moveTo(0,y+2);ctx.lineTo(width,y+2);ctx.stroke();
    }
    // Low northern stone terraces support the HQ and its independent wings.
    const north=scaled([[0,0],[1448,0],[1448,265],[1380,300],[1230,322],
      [920,322],[920,292],[805,261],[639,261],[528,292],[528,322],[220,322],[70,300],[0,265]]);
    path(ctx,[north]);ctx.fillStyle=materials.worn;ctx.fill();
    const northTint=ctx.createLinearGradient(0,0,0,680);northTint.addColorStop(0,'#718d782b');northTint.addColorStop(1,'#e2dfc81a');ctx.fillStyle=northTint;path(ctx,[north]);ctx.fill();
    ctx.restore();

    function paving(polygon,paint,edge=true){
      if(edge){path(ctx,[polygon]);ctx.lineWidth=17;ctx.strokeStyle='#8c9b99';ctx.stroke();path(ctx,[polygon]);ctx.lineWidth=4;ctx.strokeStyle='#e7e8d8';ctx.stroke();}
      ctx.save();path(ctx,[polygon]);ctx.clip();ctx.fillStyle=paint;ctx.fillRect(0,0,width,height);
      // Fine seams give player-scale detail and keep the plaza calmly legible.
      ctx.lineWidth=.8;
      for(let y=0,row=0;y<height;y+=29,row++){
        ctx.strokeStyle='#67797326';ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(width,y);ctx.stroke();
        for(let x=(row%2)*39;x<width;x+=78){
          ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,y+29);ctx.stroke();
          ctx.strokeStyle='#f3f0d927';ctx.beginPath();ctx.moveTo(x+1,y+1.3);ctx.lineTo(x+76,y+1.3);ctx.stroke();ctx.strokeStyle='#67797326';
        }
      }
      ctx.restore();
    }
    paving(g.plaza,materials.paving);
    paving(g.quay,materials.paving,false);
    // Broad wear follows military traffic around the open centre, not a prop.
    ctx.save();path(ctx,g.floor);ctx.clip();
    for(let i=0;i<65;i++){
      const x=430+random()*2200,y=720+random()*1120,rx=45+random()*115,ry=17+random()*43,points=[];
      for(let j=0;j<10;j++){const a=j/10*TAU,r=.78+random()*.22;points.push([x+Math.cos(a)*rx*r,y+Math.sin(a)*ry*r]);}
      path(ctx,[points]);ctx.globalAlpha=.13;ctx.fillStyle=materials.worn;ctx.fill();
    }ctx.globalAlpha=1;
    // A restrained elliptical inset establishes Oris Plaza at ground level.
    for(const [rx,ry,alpha]of [[625,338,.22],[608,327,.12]]){
      ctx.strokeStyle='rgba(102,126,127,'+alpha+')';ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(1536,1280,rx,ry,0,0,TAU);ctx.stroke();
    }
    const plazaLight=ctx.createRadialGradient(1536,1190,90,1536,1260,1000);plazaLight.addColorStop(0,'#fffbe010');plazaLight.addColorStop(1,'#fffbe000');ctx.fillStyle=plazaLight;ctx.fillRect(350,690,2370,1180);
    // Small fractures stay near the perimeter; combat indicators remain clear.
    const cracks=[[610,1040],[2415,1020],[780,1550],[2305,1500],[1260,1775],[1805,1770],[1430,2085]];
    for(const [x,y]of cracks){ctx.strokeStyle='#6c78774a';ctx.lineWidth=1.1;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+7,y+14);ctx.lineTo(x+3,y+23);ctx.lineTo(x+16,y+34);ctx.stroke();ctx.beginPath();ctx.moveTo(x+7,y+14);ctx.lineTo(x+20,y+10);ctx.stroke();}
    ctx.restore();

    // Headquarters stairs are the retained third floor polygon. Their treads
    // remain visible behind the separate execution platform and its back rail.
    paving(g.stairs,materials.paving,false);
    ctx.save();path(ctx,[g.stairs]);ctx.clip();
    for(let y=548;y<718;y+=11){
      ctx.fillStyle='#748c9147';ctx.fillRect(1090,y,900,2.5);ctx.fillStyle='#f0eedcb3';ctx.fillRect(1090,y+3,900,1.5);
    }
    ctx.restore();

    // The deck is a floor surface. Its side supports and back rail are depth
    // objects; the central timber staircase is never covered by a solid sprite.
    const deck=scaled([[590,342],[858,342],[858,370],[762,370],[762,382],[687,382],[687,370],[590,370]]);
    path(ctx,[deck]);ctx.fillStyle=materials.wood;ctx.fill();ctx.strokeStyle='#705235';ctx.lineWidth=3;ctx.stroke();
    ctx.save();path(ctx,[deck]);ctx.clip();
    for(let y=725;y<814;y+=15){ctx.strokeStyle='#634b3659';ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(1235,y);ctx.lineTo(1835,y);ctx.stroke();ctx.strokeStyle='#e4ba7c70';ctx.beginPath();ctx.moveTo(1235,y+2);ctx.lineTo(1835,y+2);ctx.stroke();}
    ctx.restore();
    const stair={x:1469,y:784,w:139,h:102};
    ctx.fillStyle=materials.wood;ctx.fillRect(stair.x,stair.y,stair.w,stair.h);
    for(let y=stair.y;y<stair.y+stair.h;y+=13){ctx.fillStyle='#624a3680';ctx.fillRect(stair.x,y,stair.w,3);ctx.fillStyle='#dfb982a3';ctx.fillRect(stair.x,y+3,stair.w,2);}
    ctx.strokeStyle='#674c32';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(stair.x,stair.y);ctx.lineTo(stair.x,stair.y+stair.h);ctx.moveTo(stair.x+stair.w,stair.y);ctx.lineTo(stair.x+stair.w,stair.y+stair.h);ctx.stroke();

    // Top caps and wet lines identify the quay edge without widening its floor.
    for(const side of [scaled([[609,846],[584,1086]]),scaled([[837,846],[864,1086]])]){
      ctx.beginPath();ctx.moveTo(...side[0]);ctx.lineTo(...side[1]);ctx.lineWidth=8;ctx.strokeStyle='#a0aba5';ctx.stroke();
      ctx.lineWidth=2;ctx.strokeStyle='#ebead6';ctx.stroke();
    }
    ctx.save();path(ctx,g.land);ctx.lineWidth=3;ctx.strokeStyle='#25495570';ctx.stroke();ctx.restore();
    const dustZones=[
      {id:'marineford-dust-west',x:665,y:1460,w:110,h:45,count:2},
      {id:'marineford-dust-east',x:2295,y:1460,w:110,h:45,count:2},
      {id:'marineford-dust-northwest',x:640,y:880,w:115,h:45,count:2}
    ].filter(z=>[[z.x,z.y],[z.x+z.w,z.y+z.h]].every(([x,y])=>g.floorAt(x,y)));
    return{ground,width,height,geometry:g,shore:g.shore,waterAt:g.waterAt,floorAt:g.floorAt,dustZones,sandZones:dustZones,worldMaterialTile:192,materialCellPixels:sheets.materials?sheets.materials.width/3:0};
  }
  root.MareMarinefordLivingTerrain={build,geometry,contains};
  if(typeof module!=='undefined')module.exports=root.MareMarinefordLivingTerrain;
})(globalThis);
