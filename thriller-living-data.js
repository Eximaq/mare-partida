/* Original presentation geography for Thriller Bark. Navigation, collision,
 * destinations, encounters and the shared source remain authoritative elsewhere. */
'use strict';
((root)=>{
  if(!root.MareLateArchipelagoData&&typeof require==='function')require('./late-archipelago-map-data.js');
  const source=root.MareLateArchipelagoData?.['thriller-bark'];if(!source)return;
  const p=values=>values.map(([x,y])=>({x,y}));
  const land=p([[1900,1080],[2220,1140],[2525,1220],[2670,1380],[2820,1550],
    [2875,1680],[3100,1780],[3335,1870],[3415,2130],[3490,2450],[3490,2790],
    [3450,3130],[3335,3420],[2980,3600],[2760,3780],[2450,3835],[2200,3910],
    [1950,3990],[1660,3990],[1400,3900],[1120,3900],[860,3830],[680,3670],
    [540,3500],[485,3310],[425,3080],[385,2775],[415,2560],[420,2300],
    [400,2080],[610,1940],[815,1805],[800,1575],[980,1435],[1070,1290],
    [1260,1210],[1550,1140]]);
  const entrance=p([[1720,4420],[2030,4420],[2280,4490],[2370,4635],
    [2380,4755],[2120,4825],[2040,4910],[1730,4910],[1650,4820],
    [1390,4770],[1370,4630],[1480,4480]]);
  const bridge=p([[1806,3820],[1950,3820],[1950,4495],[1806,4495]]);
  const moat=p([[1000,3690],[2630,3720],[2820,4140],[2710,4520],
    [2270,4730],[1570,4720],[1030,4500],[920,4100]]);
  const materials={
    water:{cell:0,color:'#211b36'},soil:{cell:1,color:'#433a50'},
    moss:{cell:2,color:'#49524a'},path:{cell:3,color:'#626774'},
    court:{cell:4,color:'#65616a'},wood:{cell:5,color:'#493d4e'},
    grave:{cell:6,color:'#3d3340'},ruins:{cell:7,color:'#514e63'},
    moat:{cell:8,color:'#243f41'}
  };
  // The delivered sheet has no gutters. Preserve its original pixel density;
  // callers can still provide a scaled atlas without changing world geometry.
  for(const material of Object.values(materials)){
    material.size=418;
    material.rect=[material.cell%3*418,Math.floor(material.cell/3)*418,418,418];
  }
  const roads=[
    {id:'arrival',width:142,points:p([[1896,4860],[1896,4760],[1886,4580],[1884,4445]])},
    {id:'courtyard-spine',width:170,points:p([[1884,3980],[1885,3785],[1890,3520],[1889,3200],[1889,2852]])},
    {id:'hogback-west',width:128,points:p([[1889,2852],[1590,2850],[1300,2835],[1190,2620],[1220,2350],[1190,2120],[1310,1870],[1570,1800],[1896,1798]])},
    {id:'hogback-east',width:128,points:p([[1889,2852],[2240,2855],[2530,2800],[2590,2520],[2620,2190],[2550,1900],[2300,1800],[1896,1798]])},
    {id:'perona',width:114,points:p([[2590,2490],[2830,2470],[2951,2281]])},
    {id:'haunted',width:112,points:p([[1200,2505],[950,2525],[664,2488],[600,2330]])},
    {id:'dead-forest',width:96,points:p([[1190,2120],[1163,2085],[1020,1920],[1120,1730]])},
    {id:'church',width:126,points:p([[1889,3198],[2210,3200],[2510,3300],[2895,3305]])},
    {id:'graveyard',width:116,points:p([[1889,3198],[1610,3205],[1450,3370],[1264,3439],[1080,3380],[932,3279],[735,3170]])}
  ];
  const patches=[
    {id:'perona-garden',material:'moss',polygon:p([[2720,1975],[3060,1990],[3250,2130],[3200,2380],[3030,2510],[2765,2490],[2660,2250]])},
    {id:'deadwood-soil',material:'grave',polygon:p([[750,1625],[1155,1535],[1365,1800],[1340,2200],[1170,2420],[680,2370],[525,2130]])},
    {id:'cemetery',material:'grave',polygon:p([[490,2840],[980,2800],[1410,2890],[1510,3220],[1390,3535],[1040,3650],[680,3500],[470,3160]])},
    {id:'church-foundation',material:'ruins',polygon:p([[2590,3110],[3000,3095],[3155,3250],[3100,3415],[2800,3460],[2540,3340]])},
    {id:'mast-foundation',material:'ruins',polygon:p([[1480,1490],[2310,1490],[2360,1800],[2240,1865],[1500,1865],[1435,1760]])},
    {id:'central-courtyard',material:'court',polygon:p([[1680,2925],[1995,2920],[2170,3000],[2210,3200],[2150,3375],[1960,3450],[1730,3405],[1600,3250],[1605,3075]])}
  ];
  const coastSegments=[];
  for(const [index,shape]of [land,entrance].entries())for(let i=0;i<shape.length;i++){
    const a=shape[i],b=shape[(i+1)%shape.length],dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy),n=Math.max(1,Math.ceil(len/80));
    for(let j=0;j<n;j++)coastSegments.push({ax:a.x+dx*j/n,ay:a.y+dy*j/n,bx:a.x+dx*(j+1)/n,by:a.y+dy*(j+1)/n,nx:dy/len,ny:-dx/len,id:index+'-'+i+'-'+j});
  }
  const api={version:1,width:source.width,height:source.height,
    sheets:{materials:'assets/thriller-bark/living-island/thriller-materials.png'},
    materialSheet:{width:1254,height:1254},materials,land,entrance,bridge,moat,
    moatFalloff:{x:1875,y:4195,inner:400,outer:1020,ratioY:.66},
    landShapes:[land,entrance],dryShapes:[land,entrance,bridge],roads,patches,coastSegments,
    spawn:{...source.spawn},goals:source.goals.map(g=>({...g})),returnPoint:{...source.returnPoint},
    courtyard:{x:1889,y:3198,rx:270,ry:175},
    description:'Original gothic soil, roads, graveyard and moat; no authoritative geometry mutations.'};
  root.MareThrillerLivingData=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
