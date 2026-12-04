/* Good Valley: authored terrain, drawn once. Geometry is shared with navigation. */
'use strict';
((root)=>{
  const TAU=Math.PI*2;
  function contains(points,x,y){let result=false;for(let i=0,j=points.length-1;i<points.length;j=i++){
    const a=points[i],b=points[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])result=!result;
  }return result;}
  const waterAt=(data,x,y)=>!contains(data.layout.land,x,y);
  function polygon(c,points){c.beginPath();c.moveTo(...points[0]);for(const p of points.slice(1))c.lineTo(...p);c.closePath();}
  function ellipse(c,x,y,rx,ry,color){c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);c.fill();}
  function rng(seed){let v=seed>>>0;return()=>{v=(Math.imul(v,1664525)+1013904223)>>>0;return v/4294967296;};}
  function pattern(c,image,rect,size,make){
    const tile=make(size*2,size*2),t=tile.getContext('2d');
    for(let y=0;y<2;y++)for(let x=0;x<2;x++){
      t.save();t.translate(x?size*2:0,y?size*2:0);t.scale(x?-1:1,y?-1:1);t.drawImage(image,...rect,0,0,size,size);t.restore();
    }return c.createPattern(tile,'repeat');
  }
  function shoreSegments(points){
    const result=[];let area=0;for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length];area+=a[0]*b[1]-b[0]*a[1];}
    const direction=area>=0?1:-1;
    for(let i=0;i<points.length;i++){
      const a=points[i],b=points[(i+1)%points.length],dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy),n=Math.ceil(length/44);
      if(!length)continue;
      for(let j=0;j<n;j++)result.push({ax:a[0]+dx*j/n,ay:a[1]+dy*j/n,bx:a[0]+dx*(j+1)/n,by:a[1]+dy*(j+1)/n,nx:direction*dy/length,ny:-direction*dx/length});
    }return result;
  }
  function road(c,points,width,fill){
    c.beginPath();c.moveTo(...points[0]);for(const p of points.slice(1))c.lineTo(...p);c.lineWidth=width;c.strokeStyle=fill;c.stroke();
  }
  function baseFloor(c,base,images,materials){
    const p=base.plaza,x=base.spawn.x,y=base.spawn.y;
    c.save();c.beginPath();c.roundRect(p.x,p.y,p.w,p.h,32);c.fillStyle=base.material==='wood'?materials.wood:base.material==='dirt'?materials.campEarth:materials.paving;c.fill();
    c.strokeStyle=base.material==='wood'?'#56402e':'#888775';c.lineWidth=6;c.stroke();c.restore();
    const tint={pirate:'#9f3935',marine:'#326496',revolutionary:'#477844',government:'#efe8d3'}[base.id]||base.color;
    c.save();c.beginPath();c.roundRect(p.x+8,p.y+8,p.w-16,p.h-16,28);c.fillStyle=tint;c.globalAlpha=.36;c.fill();c.globalAlpha=1;
    c.lineWidth=3;c.strokeStyle=tint;c.stroke();c.lineWidth=1;c.strokeStyle='#edcf935e';c.stroke();
    ellipse(c,x,y,158,94,'#33413126');ellipse(c,x,y-3,151,89,tint);
    c.beginPath();c.ellipse(x,y-3,143,82,0,0,TAU);c.lineWidth=2.4;c.strokeStyle='#e5c584a8';c.stroke();
    c.beginPath();c.ellipse(x,y-3,131,72,0,0,TAU);c.lineWidth=1.2;c.strokeStyle='#182e3152';c.stroke();
    const emblem=images.emblems?.[base.id];if(emblem){c.globalAlpha=base.id==='government'?.7:.67;c.drawImage(emblem,x-68,y-48,136,88);c.globalAlpha=1;}
    // Direction marks lead to both exits; no collision or VFX over player silhouettes.
    for(const exit of base.exits){
      const angle=Math.atan2(exit.y-y,exit.x-x),px=x+Math.cos(angle)*184,py=y+Math.sin(angle)*112;
      c.save();c.translate(px,py);c.rotate(angle);c.beginPath();c.moveTo(-8,-6);c.lineTo(4,0);c.lineTo(-8,6);c.strokeStyle='#e8d8a7b3';c.lineWidth=3;c.stroke();c.restore();
    }c.restore();
  }
  function centralFloor(c,center,stone){
    const {x,y,w,h}=center,cx=center.cx,cy=center.cy,random=rng(1001987);
    c.save();c.beginPath();c.ellipse(cx,cy,w*.53,h*.53,0,0,TAU);c.fillStyle='#47503b36';c.fill();
    c.beginPath();c.ellipse(cx,cy,w*.5,h*.5,0,0,TAU);c.clip();
    c.fillStyle=stone;c.fillRect(x-30,y-30,w+60,h+60);
    const dark=c.createRadialGradient(cx,cy,35,cx,cy,380);dark.addColorStop(0,'#4b4b3d4c');dark.addColorStop(.55,'#6a69583b');dark.addColorStop(1,'#6a695800');c.fillStyle=dark;c.fillRect(x,y,w,h);
    for(const scale of [.97,.85,.64]){c.beginPath();c.ellipse(cx,cy,w*.5*scale,h*.5*scale,0,0,TAU);c.strokeStyle=scale>.9?'#ded1a29c':'#62675a70';c.lineWidth=scale>.9?6:3;c.stroke();}
    for(let i=0;i<11;i++){
      const a=i/11*TAU+.2,points=[[cx+Math.cos(a)*40,cy+Math.sin(a)*34]];
      for(let j=1;j<6;j++){const r=55+j*60+random()*18,aa=a+(random()-.5)*.16;points.push([cx+Math.cos(aa)*r,cy+Math.sin(aa)*r*.8]);}
      road(c,points,4,'#d8caab82');road(c,points,1.8,'#454a3eb3');
      const p=points[3];road(c,[p,[p[0]+Math.cos(a+.65)*53,p[1]+Math.sin(a+.65)*41]],1,'#4f554593');
    }
    ellipse(c,cx,cy,65,48,'#75715c40');c.beginPath();c.ellipse(cx,cy,56,40,0,0,TAU);c.strokeStyle='#d4bb7d99';c.lineWidth=2;c.stroke();
    for(let i=0;i<5;i++){const a=i/5*TAU-Math.PI/2;c.beginPath();c.arc(cx+Math.cos(a)*33,cy+Math.sin(a)*24,4,0,TAU);c.fillStyle='#d5bc8780';c.fill();}
    c.restore();
  }
  function build(data,images,make){
    const ground=make(data.width,data.height),c=ground.getContext('2d'),land=data.layout.land,random=rng(19790538);
    c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';c.lineCap='round';c.lineJoin='round';
    const source=images.materials,materials={
      grass:pattern(c,source,[280,160,180,135],192,make),grassB:pattern(c,source,[780,210,180,90],192,make),
      dirt:pattern(c,source,[1024,0,512,512],256,make),sand:pattern(c,source,[0,512,512,512],256,make),
      water:pattern(c,source,[512,512,512,512],320,make),stone:pattern(c,source,[1024,512,512,512],192,make)
    };
    for(const [key,tile]of Object.entries(images.materialData.tiles))materials[key]=pattern(c,images.valleyMaterials,tile.rect,256,make);
    c.fillStyle=materials.water;c.fillRect(0,0,data.width,data.height);
    const sea=c.createLinearGradient(0,0,0,data.height);sea.addColorStop(0,'#123d651f');sea.addColorStop(1,'#66d7bd12');c.fillStyle=sea;c.fillRect(0,0,data.width,data.height);
    for(const [width,color]of [[200,'#16537527'],[128,'#45b6b355'],[74,'#79d4c76b'],[30,'#b8e6cf80']]){polygon(c,land);c.strokeStyle=color;c.lineWidth=width;c.stroke();}
    c.save();c.translate(0,13);polygon(c,land);c.fillStyle='#4a645a70';c.fill();c.restore();
    polygon(c,land);c.fillStyle=materials.sand;c.fill();c.save();polygon(c,land);c.clip();
    c.fillStyle=materials.grass;c.fillRect(0,0,data.width,data.height);
    for(let i=0;i<210;i++){
      const x=random()*data.width,y=random()*data.height;if(!contains(land,x,y))continue;
      const rx=35+random()*120,ry=20+random()*70,points=[];for(let j=0;j<13;j++){const a=j/13*TAU;points.push([x+Math.cos(a)*rx*(.8+random()*.2),y+Math.sin(a)*ry*(.8+random()*.2)]);}
      polygon(c,points);c.fillStyle=i%3?'#567b3920':'#c0bf6420';c.fill();
    }
    polygon(c,land);c.lineWidth=95;c.strokeStyle=materials.sand;c.stroke();
    polygon(c,land);c.lineWidth=4;c.strokeStyle='#ead8ab';c.stroke();
    for(const p of data.layout.paths)road(c,p.points,p.width+12,'#74694c25');
    for(const p of data.layout.paths)road(c,p.points,p.width,p.material==='stone'?materials.battleStone:materials.dirt);
    for(const p of data.layout.plazas.filter(p=>!p.faction&&p.id!==data.layout.central.id)){
      c.fillStyle=p.material==='stone'?materials.paving:materials.dirt;c.beginPath();c.roundRect(p.x,p.y,p.w,p.h,50);c.fill();
    }
    centralFloor(c,data.layout.central,materials.battleStone);
    for(const base of data.bases)baseFloor(c,base,images,materials);
    // Fine, deterministic wear is baked once and does not become a moving floor texture.
    for(let i=0;i<3400;i++){
      const x=80+random()*(data.width-160),y=80+random()*(data.height-160);if(!contains(land,x,y))continue;
      const onRoad=data.layout.paths.some(p=>p.points.slice(1).some((b,j)=>{
        const a=p.points[j],dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1)));
        return Math.hypot(x-a[0]-dx*t,y-a[1]-dy*t)<p.width*.5;
      }));
      if(data.bases.some(b=>x>b.plaza.x&&x<b.plaza.x+b.plaza.w&&y>b.plaza.y&&y<b.plaza.y+b.plaza.h))continue;
      const center=data.layout.central;if(Math.hypot((x-center.cx)/450,(y-center.cy)/380)<1.05)continue;
      if(onRoad){
        if(random()>.25)continue;
        ellipse(c,x,y,1.3+random()*3.4,1+random()*1.6,'#70664b44');c.fillStyle='#e7d2a88c';c.fillRect(x-1,y-2,3,1);
      }else{
        c.strokeStyle=random()>.5?'#c0ce7b70':'#3d743f46';c.lineWidth=.8;
        c.beginPath();c.moveTo(x-2,y);c.quadraticCurveTo(x-5,y-5,x-6,y-4);c.moveTo(x,y);c.quadraticCurveTo(x,y-7,x+2,y-8);c.moveTo(x+1,y);c.quadraticCurveTo(x+4,y-3,x+5,y-3);c.stroke();
      }
    }
    // Visible foot contact anchors props; the sprite itself remains independent.
    for(const p of data.props){if(p.kind==='shipwreck')continue;ellipse(c,p.cx+6,p.base+3,Math.max(12,p.w*.29),Math.min(22,p.h*.065),'#253e3530');}
    c.restore();
    const shore=shoreSegments(land),sandZones=[];
    for(let i=0;i<shore.length;i+=11){const s=shore[i],x=(s.ax+s.bx)/2-s.nx*31,y=(s.ay+s.by)/2-s.ny*31;
      if(contains(land,x,y))sandZones.push({id:'good-valley-sand-'+i,x:x-25,y:y-10,w:50,h:20,count:3});
    }
    return {ground,shore,sandZones,waterAt:(x,y)=>waterAt(data,x,y)};
  }
  const api={build,contains,waterAt,shoreSegments};root.MareGoodValleyTerrain=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
