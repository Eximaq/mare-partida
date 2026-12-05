/* Presentation only. Four existing destinations share this original sky island. */
'use strict';
((root)=>{
  const width=4608,height=3072;
  function inside(x,y,points){let hit=false;for(let i=0,j=points.length-1;i<points.length;j=i++){
    const a=points[i],b=points[j];if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)hit=!hit;
  }return hit;}
  function geometry(source){
    const floor=source.walkableAreas.map(poly=>poly.map(p=>({...p})));
    // Nonzero winding represents a union, including the overlapping gate path.
    for(const p of floor){let area=0;for(let i=0;i<p.length;i++){const q=p[(i+1)%p.length];area+=p[i].x*q.y-q.x*p[i].y;}if(area<0)p.reverse();}
    const floorAt=(x,y)=>floor.some(p=>inside(x,y,p));
    const waterAt=(x,y)=>!floorAt(x,y)&&![54,110,166].some(dy=>floorAt(x,y-dy));
    const shore=[];
    for(const poly of floor)for(let i=0;i<poly.length;i++){
      const a=poly[i],b=poly[(i+1)%poly.length],length=Math.hypot(b.x-a.x,b.y-a.y),n=Math.max(1,Math.ceil(length/122));
      for(let j=0;j<n;j++){const t=(j+.5)/n,x=a.x+(b.x-a.x)*t,y=a.y+(b.y-a.y)*t;
        // Internal edges at the overlapping entry must not become a second coast.
        const nx=(b.y-a.y)/length,ny=-(b.x-a.x)/length;
        if(floorAt(x+nx*18,y+ny*18))continue;
        shore.push({x,y,nx,ny,seed:shore.length*.713});
      }
    }
    const courts=[];for(const spec of source.specs)for(const d of spec.districts)if(!courts.some(p=>Math.hypot(p.x-d.x,p.y-d.y)<90))courts.push({...d});
    return {floor,shore,courts,floorAt,waterAt};
  }
  function objects(source){
    const list=[];
    for(const original of source.props){
      const foot=source.colliders.find(c=>c.id===original.id+'-base');
      let kind='column',w=original.w,h=original.h,x=original.x,y=original.y;
      if(original.id.startsWith('dais-')){kind='shellLamp';w=43;h=105;x=original.x+original.w/2-w/2;y=original.base-h;}
      else if(original.id==='arrival-left'){kind='gateLeft';w=132;h=224;x=(foot.x+foot.w/2)-w*.66;y=original.base-h;}
      else if(original.id==='arrival-right'){kind='gateRight';w=132;h=224;x=(foot.x+foot.w/2)-w*.34;y=original.base-h;}
      else if(original.id==='arrival-crown'){kind='gateCrown';w=285;h=145;x=source.spawn.x-w/2;y=original.y-45;}
      else if(['south-inner-west','south-inner-east'].includes(original.id)){kind='jungleTree';w=255;h=246;x=original.x+original.w/2-w/2;y=original.base-h;}
      else if(['north-west-low','north-east-low'].includes(original.id)){kind='cloudPalm';w=155;h=255;x=original.x+original.w/2-w/2;y=original.base-h;}
      list.push({...original,id:'sky-'+original.id,sourceId:original.id,kind,x,y,w,h,base:original.base,
        ground:foot?{x:foot.x,y:foot.y,w:foot.w,h:foot.h}:null,tall:true,foliage:kind==='jungleTree'||kind==='cloudPalm',seed:list.length*.93});
    }
    function add(id,kind,cx,base,w,h,extra={}){list.push({id:'sky-'+id,kind,x:cx-w/2,y:base-h,w,h,base,tall:h>60,
      ground:{x:cx-w*.16,y:base-12,w:w*.32,h:12},seed:list.length*.731,...extra});}
    // Habitations occupy the blocked outer shore, leaving every existing route open.
    add('village-01','angelHouse',650,1040,270,304);
    add('village-02','angelHouse',420,1440,254,286);
    add('village-03','angelHouse',490,1880,270,304);
    add('workshop','dialWorkshop',490,2160,292,296);
    add('market','cloudMarket',920,880,318,309);
    add('village-04','angelHouse',1070,760,245,276);
    add('belfry','belfry',2304,472,370,410);
    add('golden-bell','bell',2304,352,165,205,{base:473,swing:true});
    add('north-sanctuary','sanctuary',1710,552,390,260);
    add('north-ruin','stele',3010,635,205,231);
    add('east-ruin','sanctuary',4160,1290,342,228);
    add('south-stele','stele',1800,2820,158,178);
    add('east-stele','stele',3930,2180,160,180);
    add('jack-01','giantJack',3430,717,365,655,{foliage:true});
    add('jack-02','giantJack',4090,1130,390,730,{foliage:true});
    add('jack-03','giantJack',4220,1710,352,660,{foliage:true,flip:true});
    for(const [i,p] of [[1260,720],[2890,536],[3250,680],[3630,850],[4160,1370],[4230,1880],[4030,2110],[3690,2460],[3310,2665],[2770,2830]].entries())
      add('forest-'+i,'jungleTree',...p,320+(i%3)*35,308+(i%3)*30,{foliage:true,flip:i%2===0});
    for(const [i,p] of [[720,870],[380,1200],[350,1620],[430,2350],[800,2540],[1200,2640],[1530,2740]].entries())
      add('palm-'+i,'cloudPalm',...p,180+(i%2)*35,282+(i%2)*50,{foliage:true,flip:i%2===0});
    add('waver-01','waver',885,2600,145,116,{bob:true});
    add('waver-02','waver',330,2230,138,110,{bob:true});
    add('dials','dialBench',380,2090,124,124);
    for(const [i,p] of [[960,1970],[1230,2360],[1980,965],[2600,1050],[3380,1620],[2650,2420]].entries())
      add('pennant-'+i,'pennant',...p,80,103,{cloth:true});
    for(const [i,p] of [[2010,575],[2580,575],[3010,1100],[3490,2050]].entries())add('fire-'+i,'brazier',...p,81,77,{fire:true});
    for(const [i,p] of [[1390,660],[2840,620],[3140,700],[4040,1670],[3780,2300],[3010,2750],[2080,2820]].entries())
      add('ruin-fragment-'+i,i%2?'brokenColumn':'rootRock',...p,90+i%3*14,90+i%3*16);
    // Small ground-cover is permeable decoration, never a new collision footprint.
    const gardens=[{x:1100,y:1400,w:410,h:245},{x:1710,y:1850,w:360,h:290},{x:2640,y:1700,w:330,h:350},
      {x:3350,y:1100,w:450,h:200},{x:3330,y:2130,w:310,h:240},{x:1800,y:1000,w:320,h:225},{x:1130,y:2380,w:380,h:130}];
    const routePoints=source.specs.flatMap(s=>[s.spawn,s.returnPoint,...s.districts,...s.slots]);
    for(let g=0;g<gardens.length;g++)for(let i=0;i<10;i++){
      const area=gardens[g],u=((i*.61803398875+g*.19)%1),v=((i*.41421356237+g*.31)%1),x=area.x+u*area.w,y=area.y+v*area.h;
      if(routePoints.some(p=>Math.hypot(p.x-x,p.y-y)<125)||!source.walkableAreas.some(p=>inside(x,y,p)))continue;
      const size=40+((i*13+g*7)%33);add('garden-'+g+'-'+i,i%3?'fern':'cloudLily',x,y,size,size*.96,{foliage:true,tall:false,ground:null});
    }
    return list;
  }
  root.MareSkypieaLivingData={width,height,geometry,objects};
  if(typeof module!=='undefined')module.exports=root.MareSkypieaLivingData;
})(globalThis);
