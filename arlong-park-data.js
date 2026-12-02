/* Arlong Park living scenery. New art; the authoritative map is read-only. */
'use strict';
((root)=>{
  const assetPath='assets/arlong-park/living-park/';
  const land=[
    [0,0],[3072,0],[3072,1380],[3036,1485],[3008,1640],[2990,1755],
    [2905,1890],[2750,1985],[2490,2035],[2240,2015],[2020,2040],
    [1800,2010],[1700,1960],[1360,1960],[1260,2015],[1030,2040],
    [810,2005],[610,2030],[390,1985],[235,1890],[110,1770],[55,1570],[0,1490]
  ];
  function objects(source){
    const result=[];
    function add(id,kind,cx,base,w,h,options={}){
      const p={id:'arlong-living-'+id,kind,cx,base,x:cx-w/2,y:base-h,w,h,tall:h>130,
        feet:[],ground:null,...options};result.push(p);return p;
    }
    for(const original of source.props){
      const key=original.id.replace(/^arlong-/,''),feet=original.feet.map(f=>({...f}));
      let kind,w=original.w,h=original.h,cx=original.x+w/2,foliage=false;
      if(key==='shark-palace'){kind='palace';w=1518;h=899;}
      else if(key.startsWith('south-gate')){kind='gatePier';w=234;h=385;}
      else if(key.startsWith('south-wall')){kind='wall';h=Math.min(221,w*.43);}
      else if(key.endsWith('palm')){
        kind=key.includes('east')?'palmB':'palmA';w=key.startsWith('north')?365:370;h=key.startsWith('north')?440:452;
        cx=original.ground.x+original.ground.w/2;foliage=true;
      }else if(key.startsWith('pier-')){kind='bollard';cx=original.ground.x+original.ground.w/2;w=original.w;h=original.h;}
      else{kind='cargo';w=Math.max(125,w+12);h=Math.max(106,h*.85);}
      add(key,kind,cx,original.base,w,h,{sourceId:original.id,feet,ground:{...original.ground},foliage,
        flip:foliage&&key.includes('east'),wind:{amplitude:kind==='palmB'?3.3:2.5,speed:.62},tall:foliage||h>135});
    }
    // Tall additions occupy the non-walkable gardens, never a patrol or the pier.
    const palms=[
      [95,255,340,425],[430,215,325,410],[720,390,330,425],
      [160,655,350,440],[90,1025,310,410],
      [2355,325,330,425],[2700,245,340,430],[2985,385,345,438],
      [2890,720,355,450],[3020,1095,325,430]
    ];
    palms.forEach(([x,y,w,h],i)=>add('garden-palm-'+i,i%2?'palmB':'palmA',x,y,w,h,
      {foliage:true,flip:i%3===1,wind:{amplitude:2.6+(i%3)*.35,speed:.58+(i%4)*.03}}));
    add('north-wall-west','wall',641,902,310,143);
    add('north-wall-east','wall',2421,902,300,140);
    add('west-watch','pavilion',250,500,245,255);
    add('east-watch','pavilion',2800,505,245,255);
    add('west-guardian','sharkStatue',306,815,134,174);
    add('east-guardian','sharkStatue',2788,845,134,174);
    add('west-net','netRack',260,1160,148,136,{tall:false});
    add('east-net','netRack',2834,1140,148,136,{tall:false,flip:true});
    add('west-banner','pennant',715,865,132,224);
    add('east-banner','pennant',2345,865,132,224);
    add('gate-banner-west','pennant',881,1970,132,224);
    add('gate-banner-east','pennant',2168,1970,132,224);
    add('western-brazier','brazier',345,952,75,85,{tall:false});
    add('eastern-brazier','brazier',2768,955,75,85,{tall:false});
    // Coral outcrops make the shore's irregular shape tangible, not a straight tile edge.
    [[75,1700,145],[172,1850,160],[390,1972,130],[675,2010,100],
      [1115,2020,110],[1950,2020,105],[2460,2020,138],[2800,1950,155],
      [2940,1790,140],[3015,1550,100]].forEach(([x,y,w],i)=>
        add('coral-'+i,'coralRock',x,y,w,w*.76,{flip:i%2===1,tall:false}));
    const planted=[
      [145,330,125],[330,277,110],[585,210,122],[700,467,98],[108,560,130],
      [350,608,105],[115,760,138],[280,920,88],[140,1145,110],[220,1350,106],
      [80,1500,95],[220,1710,94],[365,1800,90],[500,1878,96],[720,1900,104],
      [1060,1860,80],[1170,1890,62],[1990,1864,92],[2250,1885,95],[2540,1845,100],
      [2800,1760,108],[2940,1610,103],[2860,1390,95],[2990,1195,105],
      [2775,1030,72],[2930,875,108],[2730,780,96],[2960,585,132],
      [2625,390,110],[2465,320,98],[2875,210,128],[2400,570,76],
      [600,620,84],[640,785,72],[2640,635,90],[1000,60,100],[2035,65,105]
    ];
    const approaches=[source.spawn,source.returnPoint,...source.goals,...Object.values(source.slots)];
    planted.forEach(([x,y,w],i)=>{
      if(approaches.some(p=>Math.hypot(x-p.x,y-p.y)<w*.5+66))return;
      add('coastal-plant-'+i,'coastalPlant',x,y,w,w*.67,{vegetation:true,tall:false,flip:i%3===1,
        wind:{amplitude:1.1+(i%3)*.28,speed:.72+(i%4)*.035}});
    });
    // Low planted stone borders mark the retained non-walkable gardens.
    // Their complete silhouettes sit outside the existing floor, not on patrol routes.
    const floor=source.walkableAreas[0];
    function edgeX(y,west){
      const intersections=[];
      for(let i=0;i<floor.length;i++){
        const a=floor[i],b=floor[(i+1)%floor.length];
        if((a.y<=y&&b.y>y)||(b.y<=y&&a.y>y))intersections.push(a.x+(b.x-a.x)*(y-a.y)/(b.y-a.y));
      }
      return west?Math.min(...intersections):Math.max(...intersections);
    }
    for(const west of [true,false])for(let i=0;i<9;i++){
      const y=1030+i*88,x=edgeX(y,west)+(west?-72:72);
      add('garden-border-'+(west?'west':'east')+'-'+i,'planter',x,y,118,61,
        {vegetation:true,tall:false,flip:!west,wind:{amplitude:1.1,speed:.85}});
    }
    for(const [i,x]of [370,560,750,940,1130,1930,2120,2310,2500,2690].entries()){
      add('south-garden-border-'+i,'planter',x,1843,132,68,{vegetation:true,tall:false,wind:{amplitude:1.1,speed:.9}});
    }
    return result;
  }
  const data={id:'arlong',version:'living-park-1',assetPath,land,objects};
  root.MareArlongParkData=data;if(typeof module!=='undefined')module.exports=data;
})(globalThis);
