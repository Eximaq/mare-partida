/* Alubarna's original modular presentation. Physics stays exclusively in
 * alubarna-city-map-data.js; every existing footprint is represented below. */
'use strict';
((root)=>{
  const layout=root.MareAlubarnaCityLayout||(typeof require==='function'?require('./alubarna-city-map-data.js'):null);
  function inside(x,y,polygon){let yes=false;for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){const a=polygon[i],b=polygon[j];if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)yes=!yes;}return yes;}
  function onFloor(source,x,y){return source.walkableAreas.some(p=>inside(x,y,p))&&!source.props.some(p=>p.feet.some(f=>x>=f.x&&y>=f.y&&x<f.x+f.w&&y<f.y+f.h));}
  const targets=source=>[source.spawn,source.returnPoint,...source.goals,...Object.values(source.slots)];
  function objects(source=layout.source,frames={}){
    const output=[];
    function size(kind,w,h){const rect=frames[kind]?.rect;if(!rect)return{w,h};const ratio=rect[2]/rect[3],scale=Math.min(w/rect[2],h/rect[3]);return{w:rect[2]*scale,h:rect[3]*scale,ratio};}
    function solid(original,kind,options={}){
      const feet=(options.feet||original.feet).map(f=>({...f})),left=Math.min(...feet.map(f=>f.x)),right=Math.max(...feet.map(f=>f.x+f.w));
      const cx=options.cx??(left+right)/2,base=original.base;
      let w=options.w||Math.max(original.w,(right-left)*1.15),h=options.h||original.h;
      if(!options.exact&&!options.assembly){const fit=size(kind,w,h);w=Math.max(fit.w,right-left);h=Math.max(fit.h,Math.max(...feet.map(f=>base-f.y)));}
      const p={...original,...options,id:original.id+(options.suffix||''),sourceId:original.id,mapId:'alubarna',type:'alubarna-living',kind,cx,x:cx-w/2,y:base-h,w,h,base,feet,ground:feet[0],tall:true};
      // Descriptive options never replace the original collision values.
      p.feet=feet;p.ground=feet[0];p.base=base;output.push(p);return p;
    }
    for(const p of source.props){
      const id=p.id.replace('alubarna-city-','');
      if(id==='south-arch')solid(p,'gateArch',{exact:true,w:p.w,h:p.h,cx:p.x+p.w/2,clipPolygon:p.polygon.map(q=>({...q}))});
      else if(id.includes('inner-palms'))p.feet.forEach((foot,i)=>solid(p,i?'fanPalm':'datePalm',{feet:[foot],suffix:'-palm-'+i,cx:foot.x+foot.w/2,w:225,h:365,foliage:true}));
      else if(id==='clock-tower')solid(p,'clockTower',{w:420,h:1080});
      else if(id.includes('palace-')&&id.endsWith('tower'))solid(p,'minaret',{w:190,h:680});
      else if(id.includes('gate-tower'))solid(p,'minaret',{w:195,h:520});
      else if(id.includes('palace-garden'))solid(p,'wall',{assembly:'gardenWall',w:p.w,h:154});
      else if(id.includes('balustrade'))solid(p,'wall',{assembly:'stairRail',w:p.w,h:p.h});
      else if(id.includes('wall')||id.includes('gate-wing'))solid(p,'wall',{assembly:'wall',w:p.w,h:id.includes('wing')?235:260});
      else if(id==='west-market-front')solid(p,'bazaarStall',{w:290,h:255});
      else if(id==='west-market-middle')solid(p,'houseFlat',{w:250,h:265});
      else if(id==='west-market-north')solid(p,'bazaarStall',{w:215,h:210});
      else if(id==='west-south-shop')solid(p,'houseDome',{w:310,h:310});
      else if(id==='east-south-shop')solid(p,'houseFlat',{w:280,h:285});
      else solid(p,'houseDome',{w:205,h:270});
    }
    const protectedPoints=targets(source);
    function add(id,kind,cx,base,w,h,options={}){
      const fitted=size(kind,w,h);w=fitted.w;h=fitted.h;
      const p={id:'alubarna-living-'+id,kind,type:'alubarna-living',mapId:'alubarna',cx,x:cx-w/2,y:base-h,w,h,base,feet:[],ground:null,tall:h>58,decorative:true,...options};
      if(!p.low){
        // New volumes never acquire hidden collisions or cover an encounter/goal.
        if(onFloor(source,cx,base))return null;
        if(protectedPoints.some(q=>q.x>p.x-8&&q.x<p.x+p.w+8&&q.y>p.y-6&&q.y<p.base+8))return null;
      }
      output.push(p);return p;
    }
    add('royal-palace','palace',1536,595,1470,575,{landmark:true});
    add('northeast-stair-house','houseFlat',2608,255,230,220);
    for(const [id,cx,base,w,h]of [['west-north',340,460,300,275],['west-quarter',200,790,275,270],['west-lane',135,1450,250,275],['east-north',2865,655,310,285],['east-quarter',2960,1020,220,245]])add('house-'+id,'houseDome',cx,base,w,h);
    const palms=[[1044,696,230,310],[1240,660,210,290],[1854,680,230,310],[2040,702,220,295],[305,1640,190,270],[2800,1850,180,265],[885,1764,210,290],[2252,1762,210,290],[335,620,190,260],[2780,750,190,260]];
    palms.forEach(([x,y,w,h],i)=>add('palm-'+i,i%3?'datePalm':'fanPalm',x,y,w,h,{foliage:true}));
    const display=[
      ['market-pottery','pottery',270,1380,90,95],['market-produce','produceCart',385,1380,140,155],['market-north-stall','bazaarStall',140,980,150,160],['market-north-pottery','pottery',180,1035,75,80],['east-pottery','pottery',2870,1485,100,105],
      ['west-cistern','waterCistern',1145,710,145,135],['east-cistern','waterCistern',1940,710,145,135],
      ['gate-banner-west','royalBanner',1100,2130,150,175],['gate-banner-east','royalBanner',1970,2130,150,175],
      ['gate-fire-west','brazier',1180,2050,58,102],['gate-fire-east','brazier',1890,2050,58,102],
      ['garden-fire-west','brazier',1000,836,50,88],['garden-fire-east','brazier',2055,836,50,88]
    ];
    for(const [id,kind,x,y,w,h]of display)add(id,kind,x,y,w,h);
    const plantPockets=[[1040,760],[1180,770],[1820,770],[2020,765],[390,1370],[250,1500],[2780,1390],[2920,1750],[910,1800],[2210,1800],[380,490],[2680,670]];
    plantPockets.forEach(([cx,base],i)=>{
      add('flower-pot-'+i,i%2?'terracottaPlant':'oleander',cx,base,80,90,{vegetation:true});
      for(let k=0;k<3;k++)add('garden-detail-'+i+'-'+k,k===0?'agave':'desertGrass',cx-44+k*42,base+15+(k%2)*11,37+(k%2)*10,31+(k%2)*9,{low:true,vegetation:true,tall:false,wind:{amplitude:1.5,speed:.94}});
    });
    return output.sort((a,b)=>a.base-b.base||a.id.localeCompare(b.id));
  }
  const sandZones=[
    {id:'alubarna-avenue-south',x:1410,y:1518,w:245,h:28,count:5},
    {id:'alubarna-avenue-west',x:1060,y:1295,w:300,h:20,count:4},
    {id:'alubarna-square-east',x:1935,y:1390,w:270,h:22,count:4},
    {id:'alubarna-palace-breeze',x:1365,y:930,w:310,h:18,count:4}
  ];
  const api={version:1,mapId:'alubarna',assetPath:'assets/alubarna-city/modular-hd/',objects,onFloor,inside,sandZones,
    description:'Original presentation on unchanged Alubarna source footprints, goals, five destinations and encounters.'};
  root.MareAlubarnaLivingData=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
