/* Editable desert ground, rendered at world resolution from materials and geometry.
 * No map-wide painted background; water and all solid silhouettes remain separate. */
'use strict';
((root)=>{
  const TAU=Math.PI*2;
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const xy=p=>Array.isArray(p)?p:[p.x,p.y];
  const shape=p=>(p||[]).map(xy);
  function inside(x,y,points){
    let hit=false;
    for(let i=0,j=points.length-1;i<points.length;j=i++){
      const a=points[i],b=points[j];
      if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])hit=!hit;
    }return hit;
  }
  function path(c,points,begin=true){
    if(begin)c.beginPath();if(!points.length)return;
    c.moveTo(...points[0]);for(const p of points.slice(1))c.lineTo(...p);c.closePath();
  }
  function line(c,points){
    c.beginPath();if(!points.length)return;
    c.moveTo(...points[0]);for(const p of points.slice(1))c.lineTo(...p);
  }
  function random(seed){return()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
  function smooth(points,step=14){
    const pts=shape(points),out=[];
    for(let i=0;i<pts.length-1;i++){
      const a=pts[Math.max(0,i-1)],b=pts[i],c=pts[i+1],d=pts[Math.min(pts.length-1,i+2)];
      const count=Math.max(2,Math.ceil(Math.hypot(c[0]-b[0],c[1]-b[1])/step));
      for(let k=0;k<count;k++){
        const t=k/count,t2=t*t,t3=t2*t;
        out.push([0,1].map(n=>.5*(2*b[n]+(-a[n]+c[n])*t+(2*a[n]-5*b[n]+4*c[n]-d[n])*t2+(-a[n]+3*b[n]-3*c[n]+d[n])*t3)));
      }
    }if(pts.length)out.push(pts[pts.length-1]);return out;
  }
  function normal(points,i){
    const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)],dx=b[0]-a[0],dy=b[1]-a[1],n=Math.hypot(dx,dy)||1;
    return[-dy/n,dx/n];
  }
  function edgeDistance(x,y,polygon){
    let distance=Infinity;
    for(let i=0;i<polygon.length;i++){
      const a=polygon[i],b=polygon[(i+1)%polygon.length],dx=b[0]-a[0],dy=b[1]-a[1],d=dx*dx+dy*dy;
      const u=d?clamp(((x-a[0])*dx+(y-a[1])*dy)/d,0,1):0;
      distance=Math.min(distance,Math.hypot(x-a[0]-u*dx,y-a[1]-u*dy));
    }return distance;
  }
  function materialPattern(image,index,size,make,c){
    if(!image)return null;
    const iw=image.naturalWidth||image.width,ih=image.naturalHeight||image.height;
    if(!(iw>=6&&ih>=4))return null;
    const cw=iw/3,ch=ih/2,inset=Math.max(1,Math.min(cw,ch)*.025);
    const rect=[index%3*cw+inset,Math.floor(index/3)*ch+inset,cw-inset*2,ch-inset*2];
    const tile=make(size*2,size*2),tc=tile.getContext('2d');tc.imageSmoothingEnabled=false;
    for(let y=0;y<2;y++)for(let x=0;x<2;x++){
      tc.save();tc.translate(x?size*2:0,y?size*2:0);tc.scale(x?-1:1,y?-1:1);tc.drawImage(image,...rect,0,0,size,size);tc.restore();
    }return c.createPattern(tile,'repeat');
  }
  function defaultDunes(w,h){
    const designs=[
      [.04,.23,.24,.22,.34,.32,67],[.35,.47,.5,.42,.67,.49,91],
      [.68,.08,.81,.05,.95,.12,63],[.74,.29,.88,.24,1.03,.29,87],
      [.63,.59,.73,.54,.88,.61,74],[.8,.78,.91,.76,1.04,.82,77],
      [.27,.85,.41,.8,.52,.86,80],[.43,.98,.59,.93,.76,.98,65],
      [.01,.64,.12,.61,.24,.67,71],[.35,.63,.44,.6,.53,.64,48],
      [.36,.16,.45,.13,.57,.17,50],[.56,.32,.66,.29,.78,.34,58]
    ];
    return designs.map((d,i)=>({id:'dune-'+i,points:[[d[0]*w,d[1]*h],[d[2]*w,d[3]*h],[d[4]*w,d[5]*h]],width:d[6]*w/3072}));
  }
  function oasisFromEllipse(o){
    if(!o)return[];
    const p=[];for(let i=0;i<48;i++){const a=i/48*TAU,r=1+.04*Math.sin(a*3)+.025*Math.cos(a*5);p.push([o.x+Math.cos(a)*o.rx*r,o.y+Math.sin(a)*o.ry*r]);}return p;
  }
  function build(M,image,make){
    if(!M||!(M.width>0&&M.height>0)||typeof make!=='function')throw new Error('Terreno de Alabasta: dimensões e fábrica de canvas são obrigatórias.');
    const {width:w,height:h}=M,ground=make(w,h),water=make(w,h),c=ground.getContext('2d'),wc=water.getContext('2d');
    c.imageSmoothingEnabled=false;wc.imageSmoothingEnabled=false;c.lineJoin='round';c.lineCap='round';
    const waterAreas=(M.waterAreas||(M.oasis?[oasisFromEllipse(M.oasis)]:[])).map(shape);
    const walkable=(M.walkableAreas||[M.land||[[0,0],[w,0],[w,h],[0,h]]]).map(shape);
    const isWater=(x,y)=>x>=0&&y>=0&&x<w&&y<h&&waterAreas.some(p=>inside(x,y,p));
    const onSand=(x,y)=>walkable.some(p=>inside(x,y,p))&&!isWater(x,y);
    const patterns={};for(const [key,i]of Object.entries({sand:0,trail:1,stone:2,dune:3,water:4,earth:5}))patterns[key]=materialPattern(image,i,key==='water'?150:176,make,c);
    c.fillStyle='#e6c58d';c.fillRect(0,0,w,h);
    const sun=c.createLinearGradient(0,0,w*.3,h);sun.addColorStop(0,'#f2d59f55');sun.addColorStop(1,'#cd9f671c');c.fillStyle=sun;c.fillRect(0,0,w,h);
    if(patterns.sand){c.globalAlpha=.2;c.fillStyle=patterns.sand;c.fillRect(0,0,w,h);c.globalAlpha=1;}

    // Grain lives at world scale. It does not repeat at material-tile corners.
    const grain=random(804372),grainCount=Math.ceil(w*h/340);
    for(let i=0;i<grainCount;i++){
      const x=grain()*w,y=grain()*h,size=.6+grain()*1.15;
      c.fillStyle=i%4?'#b58b5320':'#fff1cd4a';c.fillRect(x,y,size,size*.64);
    }

    // Shallow faces and loose crest lines share one eastward wind direction.
    // Their editable geometry gives the map relief while keeping a clear 2D floor.
    const dunes=M.dunes??defaultDunes(w,h);
    c.save();c.beginPath();for(const p of walkable)path(c,p,false);c.clip();
    for(let i=0;i<dunes.length;i++){
      const d=dunes[i];let pts=d.points;
      if(!pts&&Number.isFinite(d.x))pts=[[d.x-(d.rx||160),d.y],[d.x,d.y-(d.ry||35)],[d.x+(d.rx||160),d.y+12]];
      if(!pts?.length)continue;
      const crest=smooth(pts,16),depth=d.width??d.depth??Math.max(62,(d.ry||95)*.78),base=crest.map((p,k)=>[p[0]+13*Math.sin(k*.04),p[1]+depth*(.15+.85*Math.sin(k/(crest.length-1)*Math.PI)**.8)]);
      const minY=Math.min(...crest.map(p=>p[1])),maxY=Math.max(...base.map(p=>p[1]));
      const tint=c.createLinearGradient(0,minY,0,maxY+1);tint.addColorStop(0,'#b78a4f44');tint.addColorStop(.34,'#c59a5f2c');tint.addColorStop(1,'#d3ad7100');
      path(c,[...crest,...base.slice().reverse()]);c.save();c.filter='blur(9px)';c.fillStyle=tint;c.fill();c.restore();
      if(patterns.dune){c.save();c.clip();c.globalAlpha=.065;c.fillStyle=patterns.dune;c.fillRect(0,minY,w,maxY-minY+1);c.restore();}
      // Short, broken grain catches the light along only a few ridge sections.
      // A continuous white outline reads as a drawn arc over otherwise flat sand.
      for(let j=4;j<crest.length-4;j+=13){
        const piece=crest.slice(j,j+5);line(c,piece.map(p=>[p[0]-1,p[1]-1]));c.lineWidth=1.2;c.strokeStyle='#f9dfaa30';c.stroke();
      }
    }
    c.restore();

    // Cliff edges follow the same legal floor boundary as navigation. Warm rock
    // shelves make an impassable edge visible instead of hiding a wall in sand.
    c.save();c.beginPath();c.rect(0,0,w,h);for(const p of walkable)path(c,p,false);c.clip('evenodd');
    c.fillStyle='#d4ae77';c.fillRect(0,0,w,h);
    if(patterns.earth){c.globalAlpha=.17;c.fillStyle=patterns.earth;c.fillRect(0,0,w,h);c.globalAlpha=1;}
    const faceRandom=random(89313);
    for(const p of walkable){
      for(let i=0;i<p.length;i++){
        const a=p[i],b=p[(i+1)%p.length],dx=b[0]-a[0],dy=b[1]-a[1],n=Math.hypot(dx,dy)||1;
        // No frame around the world rectangle. Only authored interior shelves
        // receive rock faces; the camera can reach all four scene boundaries.
        if((a[0]<60&&b[0]<60)||(a[0]>w-60&&b[0]>w-60)||(a[1]<60&&b[1]<60)||(a[1]>h-60&&b[1]>h-60))continue;
        let nx=dy/n,ny=-dx/n;
        if(inside((a[0]+b[0])/2+nx*5,(a[1]+b[1])/2+ny*5,p)){nx=-nx;ny=-ny;}
        const steps=Math.max(1,Math.ceil(n/57));
        for(let j=0;j<steps;j++){
          const u=j/steps,v=(j+1)/steps,x=a[0]+dx*u,y=a[1]+dy*u,xx=a[0]+dx*v,yy=a[1]+dy*v;
          const depth=28+faceRandom()*33,peak=.35+faceRandom()*.3;
          const face=[[x,y],[xx,yy],[xx+nx*(depth*.75),yy+ny*(depth*.75)],[x+dx/steps*peak+nx*depth,y+dy/steps*peak+ny*depth],[x+nx*(depth*.6),y+ny*(depth*.6)]];
          path(c,face);c.fillStyle=['#b38c5c80','#c19a6588','#bf976280','#d0a57180'][Math.floor(faceRandom()*4)];c.fill();
          // Sparse seams and top facets are local rocks, not parallel borders.
          if(j%3!==1){
            c.beginPath();c.moveTo(x+nx*4,y+ny*4);c.lineTo(x+nx*depth*.65+dx/steps*.12,y+ny*depth*.65+dy/steps*.12);c.lineWidth=1;c.strokeStyle='#9c79475a';c.stroke();
          }
        }
      }
    }
    c.restore();

    const roads=(M.roads||[]).map((road,i)=>{
      const centers=smooth(road.points,12),left=[],right=[],width=road.width||75;
      for(let j=0;j<centers.length;j++){
        const p=centers[j],n=normal(centers,j),r=width*.5*(1+.07*Math.sin(j*.19+i));
        left.push([p[0]+n[0]*r,p[1]+n[1]*r]);right.push([p[0]-n[0]*r,p[1]-n[1]*r]);
      }
      return{...road,width,centers,left,right,polygon:[...left,...right.slice().reverse()]};
    });
    c.save();c.beginPath();for(const p of walkable)path(c,p,false);c.clip();
    for(const r of roads){
      c.save();c.filter='blur(10px)';line(c,r.centers);c.lineWidth=r.width+12;c.strokeStyle='#b99a6630';c.stroke();c.restore();
      // Broad wear is feathered, and even the narrow center has round ends.
      line(c,r.centers);c.lineWidth=r.width*.62;c.strokeStyle='#c3a47019';c.stroke();
      if(patterns.trail){c.save();line(c,r.centers);c.lineWidth=r.width*.7;c.globalAlpha=.07;c.strokeStyle=patterns.trail;c.stroke();c.restore();}
      // Interrupted wheel ruts converge with the road; they never become rails.
      for(const side of [-1,1]){
        line(c,r.centers.map((p,j)=>{const n=normal(r.centers,j),a=r.width*(.15+.01*Math.sin(j*.35));return[p[0]+n[0]*a*side,p[1]+n[1]*a*side];}));
        c.setLineDash([15,29,28,18,9,33]);c.lineWidth=1.25;c.strokeStyle='#a3895d25';c.stroke();c.setLineDash([]);
      }
    }
    c.restore();

    // Ruin paving is an authored patch, partly reclaimed by low sand, not a
    // rectangle pasted under the landmark. Each surface is independently editable.
    const plazas=M.plazas||(M.plaza?.length?[M.plaza]:[]);
    for(let index=0;index<plazas.length;index++){
      const pl=plazas[index],p=shape(pl.polygon||pl.points||pl);if(p.length<3)continue;
      const xs=p.map(v=>v[0]),ys=p.map(v=>v[1]),minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
      // Individual stones thin out towards the boundary. There is no opaque
      // polygon underlay to make the entire courtyard look like a sticker.
      path(c,p);c.save();c.clip();
      const rr=random(2016+index*71),cell=38,row=29;
      for(let y=Math.floor(minY/row)*row;y<maxY;y+=row)for(let x=Math.floor(minX/cell)*cell;x<maxX;x+=cell){
        const shift=(Math.floor(y/row)%2)*cell*.5,jx=(rr()-.5)*5,jy=(rr()-.5)*3;
        if(rr()<.16)continue;
        const xx=x+shift+jx,yy=y+jy,ww=cell-3-rr()*6,hh=row-3-rr()*5;
        if(!inside(xx+ww*.5,yy+hh*.5,p))continue;
        const fade=clamp(edgeDistance(xx+ww*.5,yy+hh*.5,p)/48,0,1);
        if(rr()>.45+fade*.55)continue;c.globalAlpha=fade*.86;
        const stones=[[xx+2,yy],[xx+ww-4,yy+1],[xx+ww,yy+hh-3],[xx+ww-3,yy+hh],[xx,yy+hh-1],[xx-1,yy+4]];
        path(c,stones);c.fillStyle=['#dac39482','#d5bc8a7a','#e2cba17a','#cfb2806b'][Math.floor(rr()*4)];c.fill();c.lineWidth=.9;c.strokeStyle='#917b553b';c.stroke();
        c.beginPath();c.moveTo(xx+3,yy+2);c.lineTo(xx+ww-5,yy+3);c.strokeStyle='#f6dfad77';c.stroke();
      }
      c.globalAlpha=1;
      // Small sandy tongues overlap the paving edges, grounding the ruin.
      for(let i=0;i<p.length;i++){
        const a=p[i],b=p[(i+1)%p.length];for(let j=0;j<5;j++){
          const u=(j+.4)/5,x=a[0]+(b[0]-a[0])*u,y=a[1]+(b[1]-a[1])*u;
          c.beginPath();c.ellipse(x,y,12+rr()*25,6+rr()*12,rr()*Math.PI,0,TAU);c.fillStyle='#e3c58dbb';c.fill();
        }
      }c.restore();
    }

    // A few local sand ripples give scale in quiet areas while combat routes stay
    // low contrast. No raster-size stretching or screen-dependent grain.
    const ripple=random(92071),count=Math.ceil(w*h/18000);
    for(let i=0;i<count;i++){
      const x=ripple()*w,y=ripple()*h,len=18+ripple()*57,bend=2+ripple()*4;
      if(!onSand(x,y)||roads.some(r=>inside(x,y,r.polygon)))continue;
      c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+len*.45,y-bend,x+len,y-1);c.lineWidth=.8;c.strokeStyle='#b28a542c';c.stroke();
      c.beginPath();c.moveTo(x+1,y+2);c.quadraticCurveTo(x+len*.45,y-bend+2,x+len-1,y+1);c.strokeStyle='#fff0c742';c.stroke();
    }

    let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;const shore=[];
    for(const p of waterAreas){
      if(p.length<3)continue;
      const xs=p.map(v=>v[0]),ys=p.map(v=>v[1]),x0=Math.min(...xs),y0=Math.min(...ys),x1=Math.max(...xs),y1=Math.max(...ys),cx=(x0+x1)/2,cy=(y0+y1)/2;
      minX=Math.min(minX,x0);minY=Math.min(minY,y0);maxX=Math.max(maxX,x1);maxY=Math.max(maxY,y1);
      path(c,p);c.lineWidth=28;c.strokeStyle='#bba7793a';c.stroke();
      c.lineWidth=15;c.strokeStyle='#c6b98ba0';c.stroke();
      c.lineWidth=7;c.strokeStyle='#d2c59aff';c.stroke();
      const fill=wc.createLinearGradient(cx,y0,cx,y1);fill.addColorStop(0,'#4ea6a5');fill.addColorStop(.42,'#57b4af');fill.addColorStop(1,'#79c5b9');
      path(wc,p);wc.fillStyle=fill;wc.fill();
      wc.save();wc.clip();if(patterns.water){wc.globalAlpha=.15;wc.fillStyle=patterns.water;wc.fillRect(x0,y0,x1-x0,y1-y0);wc.globalAlpha=1;}
      path(wc,p);wc.strokeStyle='#b5dfbd95';wc.lineWidth=12;wc.stroke();
      wc.strokeStyle='#d9ebc94a';wc.lineWidth=2.5;wc.stroke();wc.restore();
      for(let i=0;i<p.length;i++){
        const a=p[i],b=p[(i+1)%p.length],dx=b[0]-a[0],dy=b[1]-a[1],n=Math.hypot(dx,dy)||1;
        const sign=((a[0]+b[0])/2-cx)*(-dy)+((a[1]+b[1])/2-cy)*dx>0?-1:1;
        shore.push({x:a[0],y:a[1],nx:-dy/n*sign,ny:dx/n*sign});
      }
      // Damp fringe supports occasional reeds, not a continuous green border.
      const reed=random(6617+Math.round(cx));
      for(let i=0;i<p.length;i+=2){
        const a=p[i],dx=a[0]-cx,dy=a[1]-cy,len=Math.hypot(dx,dy)||1,rx=a[0]+dx/len*10,ry=a[1]+dy/len*9;
        if(i%6===2)continue;
        for(let k=0;k<3;k++){
          const xx=rx+(reed()-.5)*12,yy=ry+(reed()-.5)*4,l=3+reed()*6;
          c.beginPath();c.moveTo(xx,yy);c.quadraticCurveTo(xx+2,yy-l*.5,xx+3+reed()*2,yy-l);c.lineWidth=.9;c.strokeStyle=k%2?'#7f945c99':'#a9ae6f99';c.stroke();
        }
      }
    }
    c.drawImage(water,0,0);
    // One contact-shadow layer is shared by the standalone preview and client
    // adapter so the same objects never float after presentation integration.
    const shadows=make(w,h),sc=shadows.getContext('2d');
    for(const p of M.objects||[]){
      if(p.kind==='shrub'||p.kind==='skeleton')continue;
      const rx=Math.max(8,p.w*(p.wind==='palm'?.34:.32)),ry=Math.max(4,Math.min(24,p.h*.08));
      sc.save();sc.translate(p.x+p.w*.55+Math.min(24,p.h*.055),p.base+3);sc.scale(1,ry/rx);
      const g=sc.createRadialGradient(0,0,2,0,0,rx);g.addColorStop(0,'#67523c38');g.addColorStop(.55,'#67523c23');g.addColorStop(1,'#67523c00');
      sc.fillStyle=g;sc.fillRect(-rx,-rx,rx*2,rx*2);sc.restore();
    }
    const oasisBounds=Number.isFinite(minX)?{x:minX,y:minY,w:maxX-minX,h:maxY-minY}:null;
    function clipWater(ctx){ctx.beginPath();for(const p of waterAreas)path(ctx,p,false);ctx.clip();}
    // The colour surface is also an alpha mask; sharing it avoids another 28 MB
    // full-world canvas. Consumers must treat both references as immutable.
    return{ground,water,waterMask:water,shadows,waterAreas,shore,oasisBounds,waterAt:isWater,clipWater,materials:6,worldMaterialTile:176};
  }
  const api={build};root.AlabastaTerrain=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
