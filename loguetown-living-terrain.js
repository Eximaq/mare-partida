/* Native-resolution, bounded chunk cache for Loguetown's new ground materials. */
'use strict';
((root)=>{
  const data=root.MareLoguetownLivingData||(typeof require==='function'?require('./loguetown-living-data.js'):null);
  if(!data)return;
  const TAU=Math.PI*2,chunkSize=512,maxChunks=24;
  function inside(x,y,polygon){
    let yes=false;
    for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
      const a=polygon[i],b=polygon[j];
      if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)yes=!yes;
    }
    return yes;
  }
  function isWater(x,y){
    return x>=0&&y>=0&&x<data.width&&y<data.height&&!inside(x,y,data.land)&&!data.piers.some(p=>inside(x,y,p));
  }
  function polygon(ctx,p,begin=true){
    if(begin)ctx.beginPath();ctx.moveTo(p[0].x,p[0].y);
    for(let i=1;i<p.length;i++)ctx.lineTo(p[i].x,p[i].y);ctx.closePath();
  }
  function clipWater(ctx){
    // Separate clipping passes subtract a union, including pier/shore overlap.
    for(const shape of [data.land,...data.piers]){
      ctx.beginPath();ctx.rect(0,0,data.width,data.height);polygon(ctx,shape,false);ctx.clip('evenodd');
    }
  }
  function defaultCanvas(w,h){
    if(typeof OffscreenCanvas==='function')return new OffscreenCanvas(w,h);
    if(typeof document!=='undefined'){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
    throw new Error('Loguetown terrain requires a canvas factory outside a browser');
  }
  function create(images={},createCanvas=defaultCanvas){
    const cache=new Map(),tiles={},stats={builtChunks:0,cachedChunks:0};
    const image=images.materials;
    const iw=image?.naturalWidth||image?.width||0,ih=image?.naturalHeight||image?.height||0;
    const canTexture=iw>=3&&ih>=3;
    // A mirrored quartet matches opposite edges without filtering the sheet into
    // adjoining cells. The repeat is anchored at world origin, never at a chunk.
    for(const [name,m]of Object.entries(data.materials))if(canTexture){
      const s=m.size,tile=createCanvas(s*2,s*2),ctx=tile.getContext('2d');
      const cw=iw/3,ch=ih/3,inset=Math.max(1,Math.min(cw,ch)*.025);
      const rect=[m.cell%3*cw+inset,Math.floor(m.cell/3)*ch+inset,cw-inset*2,ch-inset*2];
      ctx.imageSmoothingEnabled=false;
      for(let y=0;y<2;y++)for(let x=0;x<2;x++){
        ctx.save();ctx.translate(x?s*2:0,y?s*2:0);ctx.scale(x?-1:1,y?-1:1);
        ctx.drawImage(image,...rect,0,0,s,s);ctx.restore();
      }
      tiles[name]=tile;
    }
    function paint(ctx,x,y,w,h){
      ctx.imageSmoothingEnabled=false;ctx.lineJoin='round';ctx.lineCap='round';
      const styles={};for(const [name,m]of Object.entries(data.materials))styles[name]=tiles[name]?ctx.createPattern(tiles[name],'repeat'):m.color;
      ctx.fillStyle=styles.water;ctx.fillRect(x,y,w,h);
      // Still water tint and masonry depth are local to the waterfront.
      for(const [width,color]of [[74,'#65b9af30'],[34,'#86c9b647']]){
        polygon(ctx,data.land);ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();
      }
      ctx.save();ctx.translate(0,16);polygon(ctx,data.land);ctx.fillStyle='#163b47';ctx.fill();ctx.restore();
      polygon(ctx,data.land);ctx.fillStyle=styles.sidewalk;ctx.fill();
      ctx.lineWidth=25;ctx.strokeStyle=styles.wall;ctx.stroke();
      ctx.lineWidth=4;ctx.strokeStyle='#dfd4b5';ctx.stroke();
      // Closed garden edges distinguish non-walkable greenery from the roads.
      for(const garden of data.gardens){
        polygon(ctx,garden.polygon);ctx.fillStyle=styles.grass;ctx.fill();
        ctx.lineWidth=22;ctx.strokeStyle=styles.wall;ctx.stroke();
        ctx.lineWidth=3;ctx.strokeStyle='#dad3ad';ctx.stroke();
      }
      // First draw all kerbs, then all surfaces: intersecting streets merge
      // without retaining the outline of each navigation polygon.
      for(const surface of data.surfaces){
        polygon(ctx,surface.polygon);ctx.lineWidth=surface.material==='wood'?18:14;
        ctx.strokeStyle=surface.material==='wood'?'#5f4d3a':'#7d8173';ctx.stroke();
        if(surface.material!=='wood'){
          ctx.lineWidth=8;ctx.strokeStyle='#cfc6aa';ctx.stroke();
        }
      }
      for(const surface of data.surfaces){
        polygon(ctx,surface.polygon);ctx.fillStyle=styles[surface.material];ctx.fill();
      }
      // The plaza has a fine radial stone inlay. It remains part of the stable
      // ground and leaves the central fight area low in visual contrast.
      const {x:cx,y:cy}=data.plazaCenter,r=data.plazaRadius;
      ctx.save();polygon(ctx,data.surfaces[3].polygon);ctx.clip();
      ctx.strokeStyle='#8d95834a';ctx.lineWidth=3;
      for(const radius of [r*.7,r*.73,r]){ctx.beginPath();ctx.ellipse(cx,cy,radius,radius*.42,0,0,TAU);ctx.stroke();}
      for(let i=0;i<24;i++){
        const a=i/24*TAU;ctx.beginPath();ctx.moveTo(cx+Math.cos(a)*r*.73,cy+Math.sin(a)*r*.73*.42);
        ctx.lineTo(cx+Math.cos(a)*r,cy+Math.sin(a)*r*.42);ctx.stroke();
      }
      ctx.restore();
      // Pier edge battens and mooring bolts use new drawn geometry; no legacy
      // wood texture or object sprites are included in this presentation.
      for(const pier of data.piers){
        // The waterfront overlaps each dock approach. Draw its outer edge only
        // beyond land, avoiding a false crossbar across the open entrance.
        ctx.save();ctx.beginPath();ctx.rect(0,0,data.width,data.height);polygon(ctx,data.land,false);ctx.clip('evenodd');
        polygon(ctx,pier);ctx.lineWidth=3;ctx.strokeStyle='#c6aa7e';ctx.stroke();ctx.restore();
        ctx.save();polygon(ctx,pier);ctx.clip();
        const minY=Math.min(...pier.map(p=>p.y)),maxY=Math.max(...pier.map(p=>p.y));
        const minX=Math.min(...pier.map(p=>p.x)),maxX=Math.max(...pier.map(p=>p.x));
        ctx.strokeStyle='#473f3442';ctx.lineWidth=1;
        for(let py=Math.floor(minY/32)*32;py<maxY;py+=32){ctx.beginPath();ctx.moveTo(minX,py);ctx.lineTo(maxX,py);ctx.stroke();}
        ctx.restore();
      }
      // Small shoreline breaks keep the walls from looking like a flat sticker.
      ctx.save();clipWater(ctx);ctx.strokeStyle='#d8efe58a';ctx.lineWidth=1.5;
      for(let i=0;i<data.coastSegments.length;i+=4){const s=data.coastSegments[i];
        ctx.beginPath();ctx.moveTo(s.ax+s.nx*19,s.ay+s.ny*19);ctx.lineTo(s.bx+s.nx*19,s.by+s.ny*19);ctx.stroke();
      }
      ctx.restore();
    }
    function getChunk(cx,cy){
      if(cx<0||cy<0||cx*chunkSize>=data.width||cy*chunkSize>=data.height)return null;
      const key=cx+','+cy;
      if(cache.has(key)){const c=cache.get(key);cache.delete(key);cache.set(key,c);return c;}
      const x=cx*chunkSize,y=cy*chunkSize,w=Math.min(chunkSize,data.width-x),h=Math.min(chunkSize,data.height-y);
      const canvas=createCanvas(w,h),ctx=canvas.getContext('2d');
      ctx.translate(-x,-y);paint(ctx,x,y,w,h);cache.set(key,canvas);
      if(cache.size>maxChunks)cache.delete(cache.keys().next().value);
      stats.builtChunks++;stats.cachedChunks=cache.size;return canvas;
    }
    function draw(ctx,camera={},width,height){
      const x=Math.max(0,Math.floor(camera.x||0)),y=Math.max(0,Math.floor(camera.y||0));
      const endX=Math.min(data.width,Math.ceil((camera.x||0)+(width??camera.width??camera.w??0)));
      const endY=Math.min(data.height,Math.ceil((camera.y||0)+(height??camera.height??camera.h??0)));
      if(endX<=x||endY<=y)return false;
      ctx.save();ctx.imageSmoothingEnabled=false;
      for(let cy=Math.floor(y/chunkSize);cy<=Math.floor((endY-1)/chunkSize);cy++){
        for(let cx=Math.floor(x/chunkSize);cx<=Math.floor((endX-1)/chunkSize);cx++){
          const tile=getChunk(cx,cy),tx=cx*chunkSize,ty=cy*chunkSize;
          const dx=Math.max(x,tx),dy=Math.max(y,ty),w=Math.min(endX,tx+tile.width)-dx,h=Math.min(endY,ty+tile.height)-dy;
          ctx.drawImage(tile,dx-tx,dy-ty,w,h,dx,dy,w,h);
        }
      }
      ctx.restore();return true;
    }
    return {draw,isWater,clipWater,getChunk,stats,chunkSize,maxChunks};
  }
  const api={create,isWater,clipWater};root.MareLoguetownLivingTerrain=api;
  if(typeof module!=='undefined')module.exports=api;
})(globalThis);
