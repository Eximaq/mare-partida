/* Bastião dos Reinos: fixed authored surfaces; navigation remains in map-data. */
'use strict';
((root)=>{
  const TAU=Math.PI*2;
  const inRect=(r,x,y)=>x>=r.x&&y>=r.y&&x<=r.x+r.w&&y<=r.y+r.h;
  function contains(points,x,y){
    let hit=false;
    for(let i=0,j=points.length-1;i<points.length;j=i++){
      const a=points[i],b=points[j];
      if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])hit=!hit;
    }
    return hit;
  }
  function layout(data,art){
    const map=data.map||data,w=map.width,h=map.height;
    return {land:art.layout?.land||[[224,352],[640,304],[1664,304],[2080,352],[2176,448],[2176,1184],[2080,1408],[224,1408],[128,1184],[128,448]].map(([x,y])=>[x*w/2304,y*h/1536]),
      docks:art.layout?.docks||[],sandZones:art.layout?.sandZones||[]};
  }
  const floorOf=data=>data.floor||data.map?.floor;
  function waterAt(data,art,x,y){
    const floor=floorOf(data);if(floor&&inRect(floor,x,y))return false;
    const l=layout(data,art);return !contains(l.land,x,y)&&!l.docks.some(r=>inRect(r,x,y));
  }
  function polygon(c,points){c.moveTo(...points[0]);for(const p of points.slice(1))c.lineTo(...p);c.closePath();}
  function shape(c,points){c.beginPath();polygon(c,points);}
  function ellipse(c,x,y,rx,ry,color){c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);c.fillStyle=color;c.fill();}
  function random(seed){let state=seed>>>0;return()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);}
  function shoreSegments(points){
    let area=0;const out=[];
    for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length];area+=a[0]*b[1]-b[0]*a[1];}
    const sign=area>=0?1:-1;
    for(let i=0;i<points.length;i++){
      const a=points[i],b=points[(i+1)%points.length],dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy),count=Math.max(1,Math.ceil(len/52));
      for(let j=0;j<count;j++)out.push({ax:a[0]+dx*j/count,ay:a[1]+dy*j/count,bx:a[0]+dx*(j+1)/count,by:a[1]+dy*(j+1)/count,nx:sign*dy/len,ny:-sign*dx/len});
    }
    return out;
  }
  function material(c,spec,images,make,temporary){
    const image=images[spec.sheet],size=spec.size||256,[sx,sy,sw,sh]=spec.rect;
    // Generated cells share an antialiased one-pixel boundary. Remove that
    // boundary, then isolate the cell so filtering never samples its neighbors.
    const inset=Math.min(1,Math.floor((Math.min(sw,sh)-1)/2)),cell=make(sw-inset*2,sh-inset*2),source=cell.getContext('2d');
    source.imageSmoothingEnabled=false;source.drawImage(image,sx+inset,sy+inset,sw-inset*2,sh-inset*2,0,0,cell.width,cell.height);
    const tile=make(size*2,size*2),t=tile.getContext('2d');temporary.push(cell,tile);
    t.imageSmoothingEnabled=true;t.imageSmoothingQuality='high';
    for(let y=0;y<2;y++)for(let x=0;x<2;x++){
      t.save();t.translate(x?size*2:0,y?size*2:0);t.scale(x?-1:1,y?-1:1);t.drawImage(cell,0,0,size,size);t.restore();
    }
    return c.createPattern(tile,'repeat');
  }
  function rose(c,x,y){
    c.save();c.translate(x,y);c.lineWidth=2;c.strokeStyle='#7f8b7740';
    for(const radius of [117,126,143]){c.beginPath();c.ellipse(0,0,radius,radius*.72,0,0,TAU);c.stroke();}
    for(let i=0;i<8;i++){
      const a=i*TAU/8-Math.PI/2,r=i%2?78:110;
      c.beginPath();c.moveTo(0,0);c.lineTo(Math.cos(a-.14)*26,Math.sin(a-.14)*19);c.lineTo(Math.cos(a)*r,Math.sin(a)*r*.72);c.closePath();
      c.fillStyle=i%2?'#65796b32':'#dfd2a750';c.fill();
    }
    ellipse(c,0,0,16,11,'#8f95774d');c.restore();
  }
  function build(data,art,images,make){
    const map=data.map||data,floor=floorOf(data),l=layout(data,art),temporary=[];
    if(!floor||![map.width,map.height,floor.x,floor.y,floor.w,floor.h].every(Number.isFinite))throw Error('Geometria do Bastião dos Reinos incompleta');
    // The authored shoreline must surround the entire usable floor. Art cannot
    // silently change the physical room or put animated sea under combatants.
    for(let y=floor.y;y<=floor.y+floor.h;y+=16)for(let x=floor.x;x<=floor.x+floor.w;x+=16)
      if(!contains(l.land,x,y))throw Error('Costa do bastião invade o piso de combate');
    const ground=make(map.width,map.height),c=ground.getContext('2d'),m={};
    c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';c.lineCap='round';c.lineJoin='round';
    for(const name of ['water','stone','sand','grass','wood','trim']){
      if(!art.materials?.[name])throw Error('Material do bastião ausente: '+name);
      m[name]=material(c,art.materials[name],images,make,temporary);
    }
    c.fillStyle=m.water;c.fillRect(0,0,map.width,map.height);
    c.fillStyle='#21586369';c.fillRect(0,0,map.width,map.height);
    for(const [width,color]of [[94,'#3d9a9c20'],[52,'#8abdb834'],[18,'#c5d6bb4a']]){shape(c,l.land);c.lineWidth=width;c.strokeStyle=color;c.stroke();}
    c.save();c.translate(0,15);shape(c,l.land);c.fillStyle='#1b3c40b0';c.fill();c.restore();
    shape(c,l.land);c.fillStyle=m.trim;c.fill();
    c.save();shape(c,l.land);c.clip();
    c.fillStyle=m.sand;c.fillRect(0,0,map.width,map.height);
    shape(c,l.land);c.lineWidth=24;c.strokeStyle=m.trim;c.stroke();
    shape(c,l.land);c.lineWidth=3;c.strokeStyle='#d5cfb194';c.stroke();
    // Gardens and weathered service ledges sit outside the functional rectangle.
    for(const r of [{x:320,y:342,w:330,h:106},{x:1654,y:342,w:330,h:106}]){
      c.beginPath();c.roundRect(r.x,r.y,r.w,r.h,26);c.fillStyle=m.grass;c.fill();c.strokeStyle='#7c8d737d';c.lineWidth=3;c.stroke();
    }
    const f=floor;
    c.fillStyle=m.trim;c.fillRect(f.x-18,f.y-18,f.w+36,f.h+36);
    c.fillStyle=m.stone;c.fillRect(f.x,f.y,f.w,f.h);
    // Keep generated stone readable without competing with small combat sprites.
    c.fillStyle='#c8b9942e';c.fillRect(f.x,f.y,f.w,f.h);
    c.strokeStyle='#d5ccb37a';c.lineWidth=3;c.strokeRect(f.x+11,f.y+11,f.w-22,f.h-22);
    c.strokeStyle='#4c606138';c.lineWidth=1;c.strokeRect(f.x+25,f.y+25,f.w-50,f.h-50);
    const shade=c.createLinearGradient(0,f.y,0,f.y+f.h);shade.addColorStop(0,'#374d4d18');shade.addColorStop(.4,'#e9dfbc0a');shade.addColorStop(1,'#6e6d5411');
    c.fillStyle=shade;c.fillRect(f.x+26,f.y+26,f.w-52,f.h-52);
    rose(c,f.x+f.w/2,f.y+f.h/2);
    const rng=random(4222304);
    for(let i=0;i<160;i++){
      const x=f.x+40+rng()*(f.w-80),y=f.y+35+rng()*(f.h-70);
      if(x>f.x+f.w*.22&&x<f.x+f.w*.78&&y>f.y+95&&y<f.y+f.h-95)continue;
      c.beginPath();c.moveTo(x,y);c.lineTo(x+4+rng()*12,y+(rng()-.5)*5);c.strokeStyle='#4b5b4e24';c.lineWidth=.7;c.stroke();
    }
    for(const p of art.objects||[]){
      const motion=p.motion||art.frames?.[p.kind]?.motion;
      if(p.layer==='ground'||motion==='cloth'||motion==='boat'||p.shadow===false)continue;
      ellipse(c,p.cx+3,p.base+3,Math.min(80,p.w*.3),Math.min(13,p.h*.052),'#203b3433');
    }
    c.restore();
    for(const d of l.docks){
      c.fillStyle='#1c3c3ca0';c.fillRect(d.x-5,d.y+9,d.w+10,d.h);
      c.fillStyle=m.wood;c.fillRect(d.x,d.y,d.w,d.h);
      c.strokeStyle='#dfc89770';c.lineWidth=2;c.strokeRect(d.x+3,d.y+2,d.w-6,d.h-4);
      c.strokeStyle='#413a346e';c.lineWidth=1.3;
      for(let y=d.y+14;y<d.y+d.h;y+=16){c.beginPath();c.moveTo(d.x+5,y);c.lineTo(d.x+d.w-5,y);c.stroke();}
    }
    // The docks only touch the island at their head; the water clip is the
    // complement of these non-overlapping shapes, in exact world coordinates.
    function clipWater(ctx){ctx.beginPath();ctx.rect(0,0,map.width,map.height);polygon(ctx,l.land);for(const d of l.docks)ctx.rect(d.x,d.y,d.w,d.h);ctx.clip('evenodd');}
    return {ground,temporary,land:l.land,docks:l.docks,shore:shoreSegments(l.land),sandZones:l.sandZones,clipWater,
      waterAt:(x,y)=>waterAt(data,art,x,y)};
  }
  const api={build,contains,layout,waterAt,shoreSegments};root.MareKingdomWarTerrain=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
