/* Thriller Bark: original materials and authored paths, in native cached chunks. */
'use strict';
((root)=>{
  const data=root.MareThrillerLivingData||(typeof require==='function'?require('./thriller-living-data.js'):null);if(!data)return;
  const chunkSize=512,maxChunks=24,TAU=Math.PI*2;
  function inside(x,y,shape){let yes=false;for(let i=0,j=shape.length-1;i<shape.length;j=i++){
    const a=shape[i],b=shape[j];if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)yes=!yes;
  }return yes;}
  function isWater(x,y){return x>=0&&y>=0&&x<data.width&&y<data.height&&!data.dryShapes.some(shape=>inside(x,y,shape));}
  function polygon(ctx,shape,begin=true){if(begin)ctx.beginPath();ctx.moveTo(shape[0].x,shape[0].y);for(let i=1;i<shape.length;i++)ctx.lineTo(shape[i].x,shape[i].y);ctx.closePath();}
  function clipWater(ctx){for(const shape of data.dryShapes){ctx.beginPath();ctx.rect(0,0,data.width,data.height);polygon(ctx,shape,false);ctx.clip('evenodd');}}
  function clipLand(ctx){ctx.beginPath();for(const shape of data.landShapes)polygon(ctx,shape,false);ctx.clip();}
  function defaultCanvas(w,h){if(typeof OffscreenCanvas==='function')return new OffscreenCanvas(w,h);if(typeof document!=='undefined'){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}throw new Error('Thriller terrain needs a canvas factory outside the browser');}
  const hash=(x,y)=>{let h=Math.imul(Math.round(x)+374761393,668265263)^Math.imul(Math.round(y)+1274126177,2246822519);h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967296;};
  function curvedRoad(points){
    const result=[];
    for(let i=0;i<points.length-1;i++){
      const a=points[Math.max(0,i-1)],b=points[i],c=points[i+1],d=points[Math.min(points.length-1,i+2)],n=Math.max(4,Math.ceil(Math.hypot(c.x-b.x,c.y-b.y)/30));
      for(let j=0;j<n;j++){const t=j/n,t2=t*t,t3=t2*t;const f=k=>.5*(2*b[k]+(-a[k]+c[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t2+(-a[k]+3*b[k]-3*c[k]+d[k])*t3);result.push({x:f('x'),y:f('y')});}
    }result.push(points.at(-1));return result;
  }
  const roads=data.roads.map((road,index)=>{
    const line=curvedRoad(road.points),left=[],right=[];
    for(let i=0;i<line.length;i++){
      const p=line[i],a=line[Math.max(0,i-1)],b=line[Math.min(line.length-1,i+1)],dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1;
      const half=road.width*.5*(1+.055*Math.sin(i*.8+index)+.025*Math.sin(i*2.3));
      left.push({x:p.x+dy/len*half,y:p.y-dx/len*half});right.push({x:p.x-dy/len*half,y:p.y+dx/len*half});
    }
    return {...road,line,polygon:[...left,...right.reverse()]};
  });
  function create(images={},createCanvas=defaultCanvas){
    const cache=new Map(),tiles={};let builtChunks=0,moatLayer=null,paintLayer=null;
    const stats=()=>({builtChunks,cacheSize:cache.size,chunkSize,maxChunks});
    const image=images.materials,iw=image?.naturalWidth||image?.width||0,ih=image?.naturalHeight||image?.height||0;
    for(const [name,material]of Object.entries(data.materials))if(iw>=3&&ih>=3){
      const size=material.size,tile=createCanvas(size*2,size*2),ctx=tile.getContext('2d'),cw=iw/3,ch=ih/3,inset=Math.min(cw,ch)*.018;
      const rect=material.rect?material.rect.map((v,i)=>v*(i%2?ih/data.materialSheet.height:iw/data.materialSheet.width)):[material.cell%3*cw+inset,Math.floor(material.cell/3)*ch+inset,cw-inset*2,ch-inset*2];
      ctx.imageSmoothingEnabled=false;
      for(let y=0;y<2;y++)for(let x=0;x<2;x++){
        ctx.save();ctx.translate(x?size*2:0,y?size*2:0);ctx.scale(x?-1:1,y?-1:1);ctx.drawImage(image,...rect,0,0,size,size);ctx.restore();
      }tiles[name]=tile;
    }
    // CanvasPattern is reusable across contexts. Building nine HD patterns for
    // every chunk would multiply the backing images despite the bounded LRU.
    const patternContext=createCanvas(1,1).getContext('2d');
    const styles=Object.fromEntries(Object.entries(data.materials).map(([name,m])=>[name,tiles[name]?patternContext.createPattern(tiles[name],'repeat'):m.color]));
    function paint(ctx,x,y,w,h){
      ctx.imageSmoothingEnabled=false;ctx.lineJoin='round';ctx.lineCap='round';
      ctx.fillStyle=styles.water;ctx.fillRect(x,y,w,h);
      const m=data.moatFalloff;
      if(x+w>m.x-m.outer&&x<m.x+m.outer&&y+h>m.y-m.outer*m.ratioY&&y<m.y+m.outer*m.ratioY){
        // A native-size temporary layer lets algae water fade into open sea.
        // The radial mask is world anchored, so camera crops cannot shift it.
        moatLayer||=createCanvas(chunkSize,chunkSize);
        const mc=moatLayer.getContext('2d');mc.setTransform(1,0,0,1,0,0);mc.clearRect(0,0,chunkSize,chunkSize);
        mc.save();mc.translate(-x,-y);mc.fillStyle=styles.moat;mc.fillRect(x,y,w,h);mc.restore();
        mc.save();mc.globalCompositeOperation='destination-in';mc.scale(1,m.ratioY);
        const mx=m.x-x,my=(m.y-y)/m.ratioY,fade=mc.createRadialGradient(mx,my,m.inner,mx,my,m.outer);
        fade.addColorStop(0,'#fff');fade.addColorStop(.4,'#ffffffa8');fade.addColorStop(.75,'#ffffff12');fade.addColorStop(1,'#ffffff00');
        mc.fillStyle=fade;mc.fillRect(0,0,w,h/m.ratioY);mc.restore();
        ctx.save();clipWater(ctx);polygon(ctx,data.moat);ctx.clip();ctx.drawImage(moatLayer,0,0,w,h,x,y,w,h);ctx.restore();
      }
      // Thin, dark embankments support the island above the moat. Shore waves
      // belong to the live renderer and cannot move these static ground layers.
      for(const shape of data.landShapes){
        ctx.save();ctx.translate(0,26);polygon(ctx,shape);ctx.fillStyle='#171322';ctx.fill();ctx.lineWidth=30;ctx.strokeStyle='#171322';ctx.stroke();ctx.restore();
        polygon(ctx,shape);ctx.fillStyle=styles.soil;ctx.fill();ctx.lineWidth=34;ctx.strokeStyle=styles.ruins;ctx.stroke();
        ctx.lineWidth=4;ctx.strokeStyle='#74706b';ctx.stroke();
      }
      ctx.save();clipLand(ctx);
      for(const patch of data.patches){
        polygon(ctx,patch.polygon);ctx.fillStyle=styles[patch.material];ctx.fill();
        if(patch.material==='court'||patch.material==='ruins'){
          ctx.lineWidth=14;ctx.strokeStyle=styles.ruins;ctx.stroke();ctx.lineWidth=2;ctx.strokeStyle='#8b82907d';ctx.stroke();
        }
      }
      // Keep stones separate from the permanent buildings: the two main roads
      // go around Hogback, linking its door to the upper mansion and the square.
      for(const road of roads){polygon(ctx,road.polygon);ctx.lineWidth=7;ctx.strokeStyle='#4a414f';ctx.stroke();}
      for(const road of roads){polygon(ctx,road.polygon);ctx.fillStyle=styles.path;ctx.fill();}
      // The square is continuous paving, so the spine does not stripe its centre.
      const court=data.patches.find(p=>p.id==='central-courtyard');polygon(ctx,court.polygon);ctx.fillStyle=styles.court;ctx.fill();
      const q=data.courtyard;ctx.save();polygon(ctx,court.polygon);ctx.clip();ctx.strokeStyle='#a09ca535';ctx.lineWidth=2.5;
      for(const r of [.78,.81,1]){ctx.beginPath();ctx.ellipse(q.x,q.y,q.rx*r,q.ry*r,0,0,TAU);ctx.stroke();}
      for(let i=0;i<16;i++){const a=i/16*TAU;ctx.beginPath();ctx.moveTo(q.x+Math.cos(a)*q.rx*.81,q.y+Math.sin(a)*q.ry*.81);ctx.lineTo(q.x+Math.cos(a)*q.rx,q.y+Math.sin(a)*q.ry);ctx.stroke();}
      ctx.restore();
      // World-anchored leaf, gravel and moss flecks are baked once. Their hash
      // never depends on chunk order, frame time or a shared mutable random seed.
      for(let gy=Math.floor((y-18)/76)*76;gy<y+h+18;gy+=76)for(let gx=Math.floor((x-18)/76)*76;gx<x+w+18;gx+=76){
        const seed=hash(gx,gy),px=gx+seed*38,py=gy+hash(gx+17,gy-9)*38;
        if(!inside(px,py,data.land)||roads.some(r=>inside(px,py,r.polygon))||inside(px,py,court.polygon))continue;
        ctx.globalAlpha=.2+seed*.12;ctx.fillStyle=seed>.55?'#77816a':'#95888c';
        ctx.beginPath();ctx.ellipse(px,py,2+seed*3,1+seed*1.5,seed*TAU,0,TAU);ctx.fill();
        if(seed>.7){ctx.strokeStyle='#8b9270';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(px+5,py+1);ctx.lineTo(px+7,py-3);ctx.moveTo(px+7,py+1);ctx.lineTo(px+10,py-2);ctx.stroke();}
      }ctx.globalAlpha=1;ctx.restore();
      // A real narrow wooden bridge connects the two islands. It does not
      // broaden the authoritative route, and the water mask excludes its deck.
      polygon(ctx,data.bridge);ctx.fillStyle=styles.wood;ctx.fill();ctx.lineWidth=7;ctx.strokeStyle='#251f2c';ctx.stroke();
      const bx=data.bridge[0].x,by=data.bridge[0].y,bw=data.bridge[1].x-bx,bh=data.bridge[2].y-by;
      ctx.save();polygon(ctx,data.bridge);ctx.clip();
      ctx.strokeStyle='#19162275';ctx.lineWidth=1.5;
      for(let py=Math.ceil(by/24)*24;py<by+bh;py+=24){ctx.beginPath();ctx.moveTo(bx,py);ctx.lineTo(bx+bw,py);ctx.stroke();}
      ctx.fillStyle='#9c8c7240';ctx.fillRect(bx+4,by,3,bh);ctx.fillRect(bx+bw-7,by,3,bh);ctx.restore();
      // The gate's approach meets the bridge without a decorative beam across
      // the opening. Side guard rails themselves are separate original objects.
    }
    function getChunk(cx,cy){
      if(cx<0||cy<0||cx*chunkSize>=data.width||cy*chunkSize>=data.height)return null;
      const key=cx+','+cy;if(cache.has(key)){const value=cache.get(key);cache.delete(key);cache.set(key,value);return value;}
      const x=cx*chunkSize,y=cy*chunkSize,w=Math.min(chunkSize,data.width-x),h=Math.min(chunkSize,data.height-y);
      // Bake once into a flat native bitmap. Releasing the painting surface also
      // releases retained atlas draw commands, not just the Map's cache entry.
      paintLayer||=createCanvas(w,h);paintLayer.width=w;paintLayer.height=h;
      const ctx=paintLayer.getContext('2d');ctx.translate(-x,-y);paint(ctx,x,y,w,h);
      const canvas=createCanvas(w,h);canvas.getContext('2d').drawImage(paintLayer,0,0);
      paintLayer.width=1;paintLayer.height=1;
      cache.set(key,canvas);if(cache.size>maxChunks){const oldest=cache.keys().next().value,expired=cache.get(oldest);cache.delete(oldest);expired.width=1;expired.height=1;}
      builtChunks++;return canvas;
    }
    function draw(ctx,camera={},width,height){
      const x=Math.max(0,Math.floor(camera.x||0)),y=Math.max(0,Math.floor(camera.y||0));
      const endX=Math.min(data.width,Math.ceil((camera.x||0)+(width??camera.width??camera.w??0)));
      const endY=Math.min(data.height,Math.ceil((camera.y||0)+(height??camera.height??camera.h??0)));
      if(endX<=x||endY<=y)return false;ctx.save();ctx.imageSmoothingEnabled=false;
      for(let cy=Math.floor(y/chunkSize);cy<=Math.floor((endY-1)/chunkSize);cy++)for(let cx=Math.floor(x/chunkSize);cx<=Math.floor((endX-1)/chunkSize);cx++){
        const tile=getChunk(cx,cy),tx=cx*chunkSize,ty=cy*chunkSize,dx=Math.max(x,tx),dy=Math.max(y,ty),w=Math.min(endX,tx+tile.width)-dx,h=Math.min(endY,ty+tile.height)-dy;
        ctx.drawImage(tile,dx-tx,dy-ty,w,h,dx,dy,w,h);
      }ctx.restore();return true;
    }
    return {draw,isWater,clipWater,getChunk,stats,chunkSize,maxChunks};
  }
  const api={create,isWater,clipWater};root.MareThrillerLivingTerrain=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
