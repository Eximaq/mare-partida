/* Original Alubarna material ground. All painted surfaces use the existing
 * navigation polygons; this module owns neither collision nor travel state. */
'use strict';
((root)=>{
  const TAU=Math.PI*2;
  function polygon(c,points,begin=true){if(begin)c.beginPath();points.forEach((p,i)=>i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y));c.closePath();}
  function clipFloor(c,source){c.beginPath();for(const points of source.walkableAreas)polygon(c,points,false);c.clip();}
  function build(source,sheets,createCanvas,frames={},region=null){
    const surface=createCanvas(region?.w??source.width,region?.h??source.height),c=surface.getContext('2d'),textures=region?.textures||[],styles={};
    if(region)c.translate(-region.x,-region.y);
    c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
    const sizes={sandstonePaving:176,sand:420,royalMosaic:256,terraceStone:192,gardenSoil:160,water:100};
    const defaults=['sandstonePaving','sand','royalMosaic','terraceStone','gardenSoil','water'];
    for(const [i,kind]of defaults.entries()){
      if(textures[i]){styles[kind]=c.createPattern(textures[i],'repeat');continue;}
      const frame=frames[kind]||{sheet:'materials',rect:[i%3*sheets.materials.width/3,Math.floor(i/3)*sheets.materials.height/2,sheets.materials.width/3,sheets.materials.height/2]},im=sheets[frame.sheet];
      const [x,y,w,h]=frame.rect,unit=sizes[kind],tile=createCanvas(unit*2,unit*2),t=tile.getContext('2d');
      t.imageSmoothingEnabled=true;t.imageSmoothingQuality='high';const inset=Math.min(3,w*.01,h*.01);
      for(let yy=0;yy<2;yy++)for(let xx=0;xx<2;xx++){t.save();t.translate(xx?unit*2:0,yy?unit*2:0);t.scale(xx?-1:1,yy?-1:1);t.drawImage(im,x+inset,y+inset,w-inset*2,h-inset*2,0,0,unit,unit);t.restore();}
      styles[kind]=c.createPattern(tile,'repeat');textures.push(tile);
    }
    c.fillStyle=styles.sand;c.fillRect(0,0,source.width,source.height);
    c.fillStyle='rgba(238,213,166,.25)';c.fillRect(0,0,source.width,source.height);
    const sun=c.createLinearGradient(0,0,0,source.height);sun.addColorStop(0,'#edc9890c');sun.addColorStop(1,'#97714918');c.fillStyle=sun;c.fillRect(0,0,source.width,source.height);
    // The elevated royal grounds form a quiet architectural foundation.
    const terraces=[{x:655,y:585,w:1780,h:245},{x:2350,y:275,w:390,h:110}];
    for(const t of terraces){c.fillStyle='#9e794b25';c.fillRect(t.x+3,t.y+7,t.w,t.h);c.fillStyle=styles.terraceStone;c.fillRect(t.x,t.y,t.w,t.h);}
    // Subtle foundation strokes are painted before the floors, so intersections
    // have no internal outline and there is no neon perimeter around navigation.
    for(const points of source.walkableAreas){polygon(c,points);c.lineJoin='round';c.lineWidth=10;c.strokeStyle='#937c5942';c.stroke();}
    source.walkableAreas.forEach((points,index)=>{polygon(c,points);c.fillStyle=index===1||index===2||index===3?styles.terraceStone:styles.sandstonePaving;c.fill();});
    c.save();clipFloor(c,source);
    // The ceremonial avenue stays flat and unobstructed from gate to palace.
    c.fillStyle='#d2b38423';c.fillRect(1435,810,205,1180);
    c.strokeStyle='#9b805847';c.lineWidth=2;for(const x of [1435,1640]){c.beginPath();c.moveTo(x,830);c.lineTo(x,1965);c.stroke();}
    // A stone rosette in the royal square provides scale without creating a prop.
    const cx=1536,cy=1220,rx=344,ry=202;
    c.save();c.beginPath();c.ellipse(cx,cy,rx,ry,0,0,TAU);c.clip();c.fillStyle=styles.royalMosaic;c.globalAlpha=.54;c.fillRect(cx-rx,cy-ry,rx*2,ry*2);c.restore();
    for(const [r,color,width]of [[1,'#a1855a80',4],[.94,'#dfca9b98',3],[.49,'#a38d694d',2]]){c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.ellipse(cx,cy,rx*r,ry*r,0,0,TAU);c.stroke();}
    for(let i=0;i<12;i++){const a=i*TAU/12;c.strokeStyle='#a8926c44';c.lineWidth=2;c.beginPath();c.moveTo(cx+Math.cos(a)*rx*.49,cy+Math.sin(a)*ry*.49);c.lineTo(cx+Math.cos(a)*rx*.92,cy+Math.sin(a)*ry*.92);c.stroke();}
    // Secondary worn medallions remain low-contrast ground details.
    for(const [x,y,r]of [[827,1160,84],[2210,1260,92],[1536,1580,72]]){
      c.strokeStyle='#b1966a4d';c.lineWidth=2;for(const radius of [r,r-7]){c.beginPath();c.ellipse(x,y,radius,radius*.56,0,0,TAU);c.stroke();}
      c.strokeStyle='#d4bd8a5c';c.beginPath();c.moveTo(x-r*.45,y);c.lineTo(x+r*.45,y);c.moveTo(x,y-r*.27);c.lineTo(x,y+r*.27);c.stroke();
    }
    c.restore();
    // Both staircases are clipped to the original walkable stair regions.
    for(const index of [1,2]){
      const points=source.walkableAreas[index],ys=points.map(p=>p.y),xs=points.map(p=>p.x),left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
      c.save();polygon(c,points);c.clip();
      for(let y=top+15;y<bottom;y+=22){c.fillStyle='#9b7a4f3b';c.fillRect(left,y,right-left,5);c.fillStyle='#f2deaf99';c.fillRect(left,y+5,right-left,2);}
      c.restore();
    }
    // Enclosed planted beds belong to the old garden footprints, never the route.
    for(const p of source.props.filter(p=>p.id.includes('palace-garden'))){const f=p.feet[0],x=f.x+7,y=f.y-120,w=f.w-14,h=112;c.fillStyle=styles.gardenSoil;c.fillRect(x,y,w,h);c.strokeStyle='#d3b581';c.lineWidth=5;c.strokeRect(x+2,y+2,w-4,h-4);}
    // Foot shadows are prepared once; gameplay and every moving sprite stay separate.
    for(const p of source.props)for(const f of p.feet){const x=f.x+f.w/2,y=f.y+f.h+1;c.fillStyle='#604b312b';c.beginPath();c.ellipse(x+5,y,Math.max(10,f.w*.54),Math.max(4,Math.min(18,f.h*.21)),0,0,TAU);c.fill();}
    // Sparse grains along the existing square edge integrate its stone with sand.
    let seed=83071;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
    for(const points of source.walkableAreas)for(let i=0;i<points.length;i++){
      const a=points[i],b=points[(i+1)%points.length],dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1;
      for(let d=8;d<len;d+=21+random()*22){const u=d/len,x=a.x+dx*u+(random()-.5)*12,y=a.y+dy*u+(random()-.5)*12;c.fillStyle=random()>.5?'#e0c99b66':'#b0966f44';c.beginPath();c.ellipse(x,y,1+random()*3,.6+random()*1.4,0,0,TAU);c.fill();}
    }
    return{ground:surface,textures,clipFloor:c=>clipFloor(c,source)};
  }
  const api={build,clipFloor,polygon};root.MareAlubarnaLivingTerrain=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
