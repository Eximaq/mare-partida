/* Sabaody's original, static terrain. The navigation source is read-only. */
'use strict';
((root)=>{
  const STEP=16;
  function inside(x,y,poly){
    let hit=false;
    for(let i=0,j=poly.length-1;i<poly.length;j=i++){
      const a=poly[i],b=poly[j];
      if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])hit=!hit;
    }
    return hit;
  }
  function polygon(source){
    const p=source.map(v=>Array.isArray(v)?[v[0],v[1]]:[v.x,v.y]);
    if(p.length<3||p.some(v=>!v.every(Number.isFinite)))throw new Error('Ilha inválida de Sabaody');
    let area=0;for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length];area+=a[0]*b[1]-b[0]*a[1];}
    // Matching winding makes the dry polygons and rectangles a union when filled.
    if(area<0)p.reverse();return p;
  }
  function geometry(source){
    const data=root.MareSabaodyLivingData||(typeof require==='function'?require('./sabaody-living-data.js'):null);
    if(!data?.islands||!data.bridges||!source?.rows)throw new Error('Geometria de Sabaody incompleta');
    const islands=data.islands.map(polygon),bridges=data.bridges.map(b=>({...b})),rows=source.rows.slice();
    const bounded=(x,y)=>Number.isFinite(x)&&Number.isFinite(y)&&x>=0&&y>=0&&x<source.width&&y<source.height;
    const walkableAt=(x,y)=>bounded(x,y)&&rows[Math.floor(y/STEP)]?.[Math.floor(x/STEP)]==='g';
    const landAt=(x,y)=>bounded(x,y)&&(walkableAt(x,y)||
      bridges.some(b=>x>=b.x&&y>=b.y&&x<b.x+b.w&&y<b.y+b.h)||islands.some(p=>inside(x,y,p)));
    const waterAt=(x,y)=>bounded(x,y)&&!landAt(x,y);
    const shore=[];
    for(const [island,p]of islands.entries())for(let i=0;i<p.length;i++){
      const a=p[i],b=p[(i+1)%p.length],dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);
      if(!length)continue;
      const nx=dy/length,ny=-dx/length,count=Math.ceil(length/42);
      for(let n=0;n<count;n++){
        const u=n/count,v=(n+1)/count,ax=a[0]+dx*u,ay=a[1]+dy*u,bx=a[0]+dx*v,by=a[1]+dy*v;
        const x=(ax+bx)/2,y=(ay+by)/2;
        if(waterAt(x+nx*18,y+ny*18))shore.push({ax,ay,bx,by,nx,ny,island});
      }
    }
    return {waterAt,landAt,walkableAt,islands,bridges,shore};
  }
  function appendPolygons(c,polys){
    for(const p of polys){c.moveTo(...p[0]);for(let i=1;i<p.length;i++)c.lineTo(...p[i]);c.closePath();}
  }
  function rowsToRuns(rows){
    const runs=[];
    for(let y=0;y<rows.length;y++){
      const row=rows[y];let start=-1;
      for(let x=0;x<=row.length;x++){
        if(row[x]==='g'){if(start<0)start=x;}
        else if(start>=0){runs.push({x:start*STEP,y:y*STEP,w:(x-start)*STEP,h:STEP});start=-1;}
      }
    }
    return runs;
  }
  function rectPath(c,rects){for(const r of rects)c.rect(r.x,r.y,r.w,r.h);}
  function dryPath(c,g,runs){c.beginPath();appendPolygons(c,g.islands);rectPath(c,g.bridges);rectPath(c,runs);}
  function material(c,image,rect,size,make){
    const [x,y,w,h]=rect,iw=image.naturalWidth||image.width,ih=image.naturalHeight||image.height;
    const inset=4;
    if(![x,y,w,h].every(Number.isFinite)||x<0||y<0||w<=inset*2||h<=inset*2||x+w>iw||y+h>ih)throw new Error('Material de Sabaody fora do atlas');
    const tile=make(size*2,size*2),t=tile.getContext('2d');
    t.imageSmoothingEnabled=true;t.imageSmoothingQuality='high';
    for(let row=0;row<2;row++)for(let col=0;col<2;col++){
      t.save();t.translate(col?size*2:0,row?size*2:0);t.scale(col?-1:1,row?-1:1);
      // Keep the filter footprint inside this panel, clear of its neighbours.
      t.drawImage(image,x+inset,y+inset,w-inset*2,h-inset*2,0,0,size,size);t.restore();
    }
    const pattern=c.createPattern(tile,'repeat');if(!pattern)throw new Error('Material de Sabaody indisponível');return pattern;
  }
  function rootedRim(c,g,runs,sprite,make,width,height){
    if(!sprite)return;
    const layer=make(width,height),r=layer.getContext('2d');r.imageSmoothingEnabled=true;r.imageSmoothingQuality='high';
    for(const [i,s]of g.shore.entries()){
      if(s.ny<.3||i%3)continue;
      const w=168+Math.sin(i*1.73)*11,h=w*(sprite.height/sprite.width)*.78;
      const x=(s.ax+s.bx)/2-s.nx*7,y=(s.ay+s.by)/2-s.ny*3;
      r.save();r.translate(x,y);if(i%2)r.scale(-1,1);r.drawImage(sprite,-w/2,-h,w,h);r.restore();
    }
    // Roots belong to the front land face, never to water, a path, or a bridge.
    r.globalCompositeOperation='destination-in';r.beginPath();appendPolygons(r,g.islands);r.fillStyle='#fff';r.fill();
    // Clearing integer rectangles also avoids antialias seams between row runs.
    r.globalCompositeOperation='source-over';
    for(const floor of runs)r.clearRect(floor.x-2,floor.y-2,floor.w+4,floor.h+4);
    for(const b of g.bridges)r.clearRect(b.x-2,b.y-2,b.w+4,b.h+4);
    c.save();c.imageSmoothingEnabled=false;c.drawImage(layer,0,0);c.restore();
  }
  function paths(c,source,g,runs,earth,make){
    const cols=Math.ceil(source.width/STEP),rows=Math.ceil(source.height/STEP);
    const mask=make(cols,rows),m=mask.getContext('2d');m.fillStyle='#fff';
    for(const r of runs)m.fillRect(r.x/STEP,r.y/STEP,r.w/STEP,1);
    const floor=make(source.width,source.height),f=floor.getContext('2d');
    f.fillStyle=earth;f.fillRect(0,0,source.width,source.height);
    // Interpolating this presentation mask softens stair-step corners only.
    // The exact g rectangles are already dry grass underneath, and physics stays intact.
    f.globalCompositeOperation='destination-in';f.imageSmoothingEnabled=true;f.imageSmoothingQuality='high';
    f.drawImage(mask,0,0,cols,rows,0,0,source.width,source.height);
    c.save();dryPath(c,g,runs);c.clip();c.drawImage(floor,0,0);c.restore();
  }
  function bridge(c,b,wood){
    c.save();c.beginPath();c.rect(b.x,b.y,b.w,b.h);c.clip();
    c.translate(b.x,b.y);c.fillStyle=wood;
    if(b.vertical)c.fillRect(0,0,b.w,b.h);
    else{c.save();c.rotate(Math.PI/2);c.fillRect(0,-b.w,b.h,b.w);c.restore();}
    c.lineCap='butt';
    for(const [offset,color,lineWidth]of [[3,'#664a2e',5],[7,'#cf9e54',2]]){
      c.strokeStyle=color;c.lineWidth=lineWidth;c.beginPath();
      if(b.vertical){c.moveTo(offset,0);c.lineTo(offset,b.h);c.moveTo(b.w-offset,0);c.lineTo(b.w-offset,b.h);}
      else{c.moveTo(0,offset);c.lineTo(b.w,offset);c.moveTo(0,b.h-offset);c.lineTo(b.w,b.h-offset);}
      c.stroke();
    }
    c.restore();
  }
  function build(source,images,make,atlas={},sprites={}){
    if(!images?.materials)throw new Error('Materiais originais de Sabaody ausentes');
    const g=geometry(source),runs=rowsToRuns(source.rows),ground=make(source.width,source.height),c=ground.getContext('2d');
    const panels={grass:[0,0,512,512],earth:[512,0,512,512],wood:[1024,0,512,512],
      water:[0,512,512,512],shallow:[512,512,512,512],paving:[1024,512,512,512]};
    const sizes={grass:300,earth:380,wood:270,water:450,shallow:410,paving:250},mat={};
    for(const [key,rect]of Object.entries(panels))mat[key]=material(c,images.materials,atlas.frames?.[key]?.rect||rect,sizes[key],make);
    c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';c.lineJoin='round';c.lineCap='round';
    c.fillStyle=mat.water;c.fillRect(0,0,source.width,source.height);
    // Subdue the bright caustics so scenery remains the visual focus.
    c.fillStyle='#1897a3';c.globalAlpha=.22;c.fillRect(0,0,source.width,source.height);c.globalAlpha=1;
    const depth=c.createLinearGradient(0,0,0,source.height);depth.addColorStop(0,'#1d879b18');depth.addColorStop(1,'#17537835');
    c.fillStyle=depth;c.fillRect(0,0,source.width,source.height);
    // Thin, translucent passes fade the shallow shelf into the surrounding water.
    c.save();c.beginPath();appendPolygons(c,g.islands);c.strokeStyle=mat.shallow;
    for(let i=0;i<12;i++){c.lineWidth=144-i*12;c.globalAlpha=.015+i*.006;c.stroke();}
    c.restore();
    c.save();c.translate(0,9);c.beginPath();appendPolygons(c,g.islands);c.fillStyle='#315e46';c.fill();c.restore();
    dryPath(c,g,runs);c.fillStyle=mat.grass;c.fill();
    c.save();dryPath(c,g,runs);c.clip();c.fillStyle='#3d6b351a';c.fillRect(0,0,source.width,source.height);c.restore();
    rootedRim(c,g,runs,sprites.shoreRoot,make,source.width,source.height);
    paths(c,source,g,runs,mat.earth,make);
    // Only the park's authored approach receives stone paving.
    c.save();c.beginPath();rectPath(c,runs);c.clip();c.beginPath();c.ellipse(2242,1000,205,104,0,0,Math.PI*2);
    c.fillStyle=mat.paving;c.fill();c.strokeStyle='#c7b780';c.lineWidth=6;c.stroke();c.restore();
    for(const b of g.bridges)bridge(c,b,mat.wood);
    return {ground,waterAt:g.waterAt,geometry:g,shore:g.shore};
  }
  const api={geometry,build};root.MareSabaodyLivingTerrain=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
