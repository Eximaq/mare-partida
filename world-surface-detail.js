/* World-resolution floor detail, independent of combat and navigation.
 * Stable authored-material accents: no moving floor, random frame noise,
 * full-map canvas, image filter or replacement of approved textures. */
'use strict';
((root)=>{
  const MAX_DETAILS=420,TAU=Math.PI*2,RADIUS=24;
  const profiles={lobby:'earth',dawn:'earth',conchas:'stone',orange:'stone',rare:'earth',syrup:'earth',baratie:'wood',arlong:'stone',loguetown:'stone',alabasta:'sand',alubarna:'stone',skypiea:'cloud',enies:'stone',thriller:'moss',sabaody:'earth',marineford:'stone',boss:'stone',impel:'darkStone',seven:'stone'};
  function family(id){
    if(profiles[id])return id;
    if(id==='quest-dungeons'||id==='santuario-poneglyphs')return 'boss';if(id==='impel-down')return 'impel';if(id==='arena-espadachins')return 'seven';
    return /^(alubarna|skypiea|sabaody|marineford)-0[1-6]$/.exec(id)?.[1]||(/^enies-lobby(?:-0[1-5])?$/.test(id)?'enies':/^thriller-bark-0[1-4]$/.test(id)?'thriller':null);
  }
  function hash(value){let h=2166136261;for(const c of String(value))h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;}
  function random(value){let s=hash(value);return()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};}
  function inside(points,x,y){
    if(!points?.length)return false;let hit=false;
    for(let i=0,j=points.length-1;i<points.length;j=i++){
      const a=points[i],b=points[j],ax=a.x??a[0],ay=a.y??a[1],bx=b.x??b[0],by=b.y??b[1];
      if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)hit=!hit;
    }return hit;
  }
  function materialAt(map,key,x,y){
    if(key==='orange'){
      const kind=root.MareOrangeTownLayout?.surfaceAt(x,y);
      if(kind==='madeira')return 'wood';if(kind==='areia')return 'sand';if(kind==='grama')return 'earth';
    }
    if(key==='loguetown'&&root.MareLoguetownLivingData?.surfaces.some(s=>s.material==='wood'&&inside(s.polygon,x,y)))return 'wood';
    if(key==='syrup'){
      const areas=root.MareSyrupLayout?.source?.walkableAreas;
      if(inside(areas?.[4],x,y))return 'wood';if(inside(areas?.[3],x,y))return 'sand';
    }
    if(key==='baratie'&&inside(root.MareBaratieLayout?.source?.walkableAreas?.[2],x,y))return 'stone';
    if(key==='sabaody'&&root.MareSabaodyLivingData?.bridges.some(b=>x>b.x&&x<b.x+b.w&&y>b.y&&y<b.y+b.h))return 'wood';
    if(key==='lobby'&&x>=2340&&y>=1000&&y<=1740)return 'wood';
    // The southern landings of these paintings are wooden piers.
    if(['dawn','conchas','orange','rare','arlong'].includes(key)&&y>map.height*.87&&Math.abs(x-map.width*.5)<130)return 'wood';
    return profiles[key];
  }
  function clear(map,x,y){
    if(x<RADIUS||y<RADIUS||x>map.width-RADIUS||y>map.height-RADIUS||typeof map.terrainWalkable!=='function'||!map.terrainWalkable(x,y,RADIUS))return false;
    for(const p of map.colliders||[])if(p.isSolid!==false&&p.blocksMovement!==false&&x+RADIUS>p.x&&x-RADIUS<p.x+p.w&&y+RADIUS>p.y&&y-RADIUS<p.y+p.h)return false;
    for(const p of [map.spawn,map.returnPoint,...(map.interactions||[])])if(p&&Math.hypot(x-p.x,y-p.y)<(p.radius||32)+RADIUS+28)return false;
    return true;
  }
  function build(map){
    const key=family(map?.id);if(!key||!Number.isFinite(map.width)||!Number.isFinite(map.height))return [];
    const rng=random(key),items=[];
    for(let y=48;y<map.height;y+=88)for(let x=48;x<map.width;x+=88){
      const xx=Math.round(x+(rng()-.5)*38),yy=Math.round(y+(rng()-.5)*38),rank=rng();
      if(!clear(map,xx,yy))continue;
      const material=materialAt(map,key,xx,yy),marks=[];
      for(let i=0;i<5;i++)marks.push({x:(rng()-.5)*28,y:(rng()-.5)*20,r:.9+rng()*2.3,a:rng()*TAU});
      items.push({x:xx,y:yy,material,rank,marks,angle:(rng()-.5)*.7,length:13+rng()*17});
    }
    // Even distribution across the full world; never truncate the southern half.
    items.sort((a,b)=>a.rank-b.rank);return items.slice(0,MAX_DETAILS);
  }
  function ellipse(c,x,y,rx,ry,angle,color){c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,angle,0,TAU);c.fill();}
  function stroke(c,x,y,dx,dy,color){c.strokeStyle=color;c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+dx*.5,y+dy-1.2,x+dx,y+dy);c.stroke();}
  function stamp(c,p){
    const {x,y,material:m}=p;
    if(m==='sand'){
      for(let i=0;i<3;i++){
        const yy=y-6+i*5,xx=x-16+i*3;
        stroke(c,xx,yy,27-i*3,1,'#99714532');stroke(c,xx,yy-1,27-i*3,1,'#f8e2b863');
      }
      for(const a of p.marks)ellipse(c,x+a.x,y+a.y,a.r*.42,.5,0,'#9c744040');
    }else if(m==='wood'){
      stroke(c,x-18,y-4,34,1,'#4b362c3e');stroke(c,x-14,y-2,27,.6,'#efc99252');
      stroke(c,x-10,y+8,19,-1,'#593a3032');
      if(p.rank<.28){ellipse(c,x+13,y-8,1.25,1,0,'#433c345f');ellipse(c,x+12.8,y-8.5,.7,.4,0,'#e0c59470');}
    }else if(m==='cloud'){
      stroke(c,x-17,y+3,30,-2,'#88b3c831');stroke(c,x-14,y+1,25,-2,'#f5ffff99');
      ellipse(c,x+10,y-4,2.4,.8,-.2,'#d0e7ed83');
    }else{
      const earth=m==='earth'||m==='moss',dark=m==='darkStone'||m==='moss';
      if(!earth){
        stroke(c,x-15,y-3,19,4,dark?'#101c2661':'#4b514c38');
        stroke(c,x-15,y-4,19,4,dark?'#b2bbaf40':'#eee2c76e');
        stroke(c,x+4,y+1,8,-3,dark?'#101c264a':'#4b514c29');
      }
      for(const a of p.marks){
        const xx=x+a.x,yy=y+a.y;
        ellipse(c,xx+.5,yy+1,a.r,a.r*.52,a.a,dark?'#12232a48':'#3c453b38');
        ellipse(c,xx,yy,a.r*.9,a.r*.45,a.a,earth?(m==='moss'?'#83916b65':'#c5c49a80'):(dark?'#9aa49b60':'#d2d1bda0'));
        if(earth&&a.r>2.3){
          c.fillStyle=m==='moss'?'#6786568c':'#75804468';c.beginPath();c.moveTo(xx-2,yy);
          c.quadraticCurveTo(xx-4,yy-4,xx-6,yy-5);c.quadraticCurveTo(xx+1,yy-5,xx+2,yy);c.fill();
        }
      }
    }
  }
  function create(){
    const cache=new WeakMap();
    function details(map){if(!map||typeof map!=='object')return [];if(!cache.has(map))cache.set(map,build(map));return cache.get(map);}
    function draw(c,map,camera,w,h){
      if(!c||![camera?.x,camera?.y,w,h].every(Number.isFinite)||w<=0||h<=0)return 0;
      const items=details(map);let count=0;
      c.save();c.beginPath();c.rect(camera.x,camera.y,w,h);c.clip();c.lineWidth=.9;c.lineCap='round';
      for(const p of items){
        if(p.x+RADIUS<camera.x||p.y+RADIUS<camera.y||p.x-RADIUS>camera.x+w||p.y-RADIUS>camera.y+h)continue;
        stamp(c,p);count++;
      }
      c.restore();return count;
    }
    return {details,draw};
  }
  const api={create,MAX_DETAILS,...create()};root.MareWorldSurface=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
