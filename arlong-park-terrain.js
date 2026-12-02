/* Original modular ground, cached at world resolution. No flattened scenery. */
'use strict';
((root)=>{
  const points=poly=>poly.map(p=>Array.isArray(p)?p:[p.x,p.y]);
  function inside(x,y,poly){
    let yes=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){
      const a=poly[i],b=poly[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])yes=!yes;
    }return yes;
  }
  function path(c,polys){c.beginPath();for(const p of polys){if(!p.length)continue;c.moveTo(...p[0]);for(const v of p.slice(1))c.lineTo(...v);c.closePath();}}
  function geometry(source){
    const data=root.MareArlongParkData||(typeof require==='function'?require('./arlong-park-data.js'):null);
    const land=data.land.map(p=>p.slice()),floor=source.walkableAreas.map(points),pools=source.waterAreas.map(points),pier=floor[1];
    const waterAt=(x,y)=>x>=0&&y>=0&&x<source.width&&y<source.height&&
      (pools.some(p=>inside(x,y,p))||(!inside(x,y,land)&&!inside(x,y,pier)));
    const shore=[];
    for(let i=1;i<land.length;i++){
      const a=land[i],b=land[(i+1)%land.length],dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy);
      if(!len||a[1]<1200&&b[1]<1200)continue;
      const nx=dy/len,ny=-dx/len,n=Math.ceil(len/42);
      for(let k=0;k<n;k++){
        const u=k/n,v=(k+1)/n,ax=a[0]+dx*u,ay=a[1]+dy*u,bx=a[0]+dx*v,by=a[1]+dy*v;
        if(waterAt((ax+bx)/2+nx*18,(ay+by)/2+ny*18))shore.push({ax,ay,bx,by,nx,ny});
      }
    }
    return {land,floor,pools,pier,shore,waterAt};
  }
  function material(c,im,rect,size,make){
    // Mirrored quadrants meet without a visible seam; all pixels are new Arlong art.
    const tile=make(size*2,size*2),t=tile.getContext('2d');t.imageSmoothingEnabled=true;t.imageSmoothingQuality='high';
    for(let y=0;y<2;y++)for(let x=0;x<2;x++){
      t.save();t.translate(x?size*2:0,y?size*2:0);t.scale(x?-1:1,y?-1:1);t.drawImage(im,...rect,0,0,size,size);t.restore();
    }
    return c.createPattern(tile,'repeat');
  }
  function build(source,images,make){
    const shape=geometry(source),ground=make(source.width,source.height),c=ground.getContext('2d');
    const atlas=images.materials;
    if(!atlas)throw new Error('Arlong Park materials are missing');
    const mat={
      paving:material(c,atlas,[0,0,512,512],340,make),trim:material(c,atlas,[512,0,512,512],155,make),
      sand:material(c,atlas,[1024,0,512,512],240,make),grass:material(c,atlas,[0,512,512,512],250,make),
      sea:material(c,atlas,[512,512,512,512],440,make),pool:material(c,atlas,[1024,512,512,512],380,make)
    };
    c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';c.lineJoin='round';c.lineCap='round';
    c.fillStyle=mat.sea;c.fillRect(0,0,source.width,source.height);
    const seaShade=c.createLinearGradient(0,0,0,source.height);seaShade.addColorStop(0,'#1d859e22');seaShade.addColorStop(1,'#124e7336');
    c.fillStyle=seaShade;c.fillRect(0,0,source.width,source.height);
    // A shallow band transitions into the shore. It is rendered once beneath the surf.
    for(const [width,color]of [[120,'#76d3bd24'],[75,'#93d8bd36'],[35,'#b4dfbd55']]){
      path(c,[shape.land]);c.strokeStyle=color;c.lineWidth=width;c.stroke();
    }
    c.save();c.translate(0,11);path(c,[shape.land]);c.fillStyle='#243f43';c.fill();c.strokeStyle='#526858';c.lineWidth=9;c.stroke();c.restore();
    path(c,[shape.land]);c.fillStyle=mat.sand;c.fill();
    c.save();path(c,[shape.land]);c.clip();c.fillStyle=mat.grass;c.fillRect(0,0,source.width,source.height);
    // Quiet lawns behind the fortress; irregular beach widths break an artificial outline.
    c.fillStyle='#30543a28';c.fillRect(0,0,source.width,source.height);
    for(let i=1;i<shape.land.length;i++){
      const a=shape.land[i],b=shape.land[(i+1)%shape.land.length];if(a[1]<1200&&b[1]<1200)continue;
      c.beginPath();c.moveTo(...a);c.lineTo(...b);c.strokeStyle=mat.sand;c.lineWidth=46+14*Math.sin(i*1.9);c.stroke();
      c.strokeStyle='#c8ba8030';c.lineWidth=71+13*Math.sin(i*1.9);c.stroke();
    }c.restore();
    // All playable floor polygons use the existing exact layout, including the narrow pier.
    for(const floor of shape.floor){
      c.save();c.translate(0,7);path(c,[floor]);c.fillStyle='#73816a';c.fill();c.restore();
      path(c,[floor]);c.fillStyle=mat.paving;c.fill();
      c.save();path(c,[floor]);c.clip();c.strokeStyle=mat.trim;c.lineWidth=28;c.stroke();
      c.strokeStyle='#b3a58b';c.lineWidth=2;c.stroke();c.restore();
    }
    // Central promenade has a subtle jade border, leaving all patrol routes visibly open.
    c.save();path(c,shape.floor);c.clip();
    c.strokeStyle='#8b9e8638';c.lineWidth=7;
    for(const x of [1417,1650]){c.beginPath();c.moveTo(x,950);c.lineTo(x,1710);c.stroke();}
    c.fillStyle='#fff2d015';c.fillRect(1430,945,207,820);c.restore();
    // Pools have original water, inset masonry, submerged stairs and tide channels.
    for(const [index,pool]of shape.pools.entries()){
      path(c,[pool]);c.fillStyle=mat.pool;c.fill();
      c.save();path(c,[pool]);c.clip();
      const minX=Math.min(...pool.map(p=>p[0])),maxX=Math.max(...pool.map(p=>p[0]));
      const minY=Math.min(...pool.map(p=>p[1])),maxY=Math.max(...pool.map(p=>p[1]));
      const tint=c.createLinearGradient(minX,minY,maxX,maxY);tint.addColorStop(0,'#20787938');tint.addColorStop(.5,'#34b6aa12');tint.addColorStop(1,'#06596c4a');
      c.fillStyle=tint;c.fillRect(minX,minY,maxX-minX,maxY-minY);
      c.strokeStyle='#235c5c68';c.lineWidth=38;c.stroke();
      c.strokeStyle=mat.trim;c.lineWidth=21;c.stroke();
      c.strokeStyle='#d7d6ad';c.lineWidth=4;c.stroke();
      // Steps remain inside the blocked pool, never extending the navigable mask.
      const stairX=index===0?maxX-96:minX+28;
      for(let k=0;k<4;k++){
        c.fillStyle=`rgba(197,212,172,${.44-k*.07})`;c.fillRect(stairX,minY+18+k*16,68,15);
        c.strokeStyle='#247e7f45';c.lineWidth=1;c.strokeRect(stairX,minY+18+k*16,68,15);
      }
      c.restore();
    }
    // Plank-like stone ribs across the arrival pier identify its dry walkable center.
    c.save();path(c,[shape.pier]);c.clip();c.strokeStyle='#9b9e8545';c.lineWidth=2;
    for(let y=1980;y<2304;y+=40){c.beginPath();c.moveTo(1330,y);c.lineTo(1730,y);c.stroke();}
    c.restore();
    return {ground,geometry:shape,shore:shape.shore,waterAt:shape.waterAt};
  }
  const api={inside,path,geometry,build};root.MareArlongParkTerrain=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
