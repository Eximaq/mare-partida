'use strict';
/* Good Valley — shared, authored geometry for the game and its server.
 * Four faction arrivals connect to a broad neutral arena and a separate flank
 * ring. Rendering consumes these same paths and object feet. No event clock,
 * rewards, damage rules or player state belong to this scene definition. */
((root)=>{
  const id='good-valley',name='Good Valley',width=3840,height=3072,step=16;
  const land=[
    [220,520],[330,350],[600,210],[1040,180],[1370,230],[1630,180],
    [1920,145],[2200,210],[2600,175],[3080,220],[3420,335],[3630,560],
    [3650,950],[3590,1260],[3670,1510],[3590,1770],[3630,2110],
    [3510,2520],[3340,2760],[3050,2890],[2600,2870],[2210,2920],
    [1920,2960],[1600,2920],[1260,2890],[830,2910],[500,2780],
    [310,2560],[200,2150],[245,1780],[175,1536],[250,1250],[190,910]
  ];
  const inside=(x,y,polygon=land)=>{
    if(!Number.isFinite(x)||!Number.isFinite(y))return false;
    let hit=false;
    for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
      const a=polygon[i],b=polygon[j];
      if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])hit=!hit;
    }
    return hit;
  };
  const inRect=(x,y,r,margin=0)=>x>=r.x-margin&&y>=r.y-margin&&x<=r.x+r.w+margin&&y<=r.y+r.h+margin;
  const segmentDistance=(x,y,a,b)=>{
    const dx=b[0]-a[0],dy=b[1]-a[1],u=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1)));
    return Math.hypot(x-a[0]-dx*u,y-a[1]-dy*u);
  };
  const central={id:'battle-plaza',x:1470,y:1156,w:900,h:760,cx:1920,cy:1536,material:'stone'};
  const bases=[
    {id:'pirate',name:'Posto dos Piratas',color:'#b9343e',spawn:{x:740,y:660},
      exits:[{x:1080,y:660},{x:740,y:960}],material:'wood'},
    {id:'marine',name:'Posto da Marinha',color:'#397ab5',spawn:{x:3100,y:660},
      exits:[{x:2760,y:660},{x:3100,y:960}],material:'stone'},
    {id:'revolutionary',name:'Posto Revolucionário',color:'#42875a',spawn:{x:740,y:2412},
      exits:[{x:1080,y:2412},{x:740,y:2112}],material:'dirt'},
    {id:'government',name:'Posto do Governo Mundial',color:'#e5e8df',spawn:{x:3100,y:2412},
      exits:[{x:2760,y:2412},{x:3100,y:2112}],material:'stone'}
  ].map(base=>({...base,plaza:{id:base.id+'-plaza',x:base.spawn.x-320,y:base.spawn.y-240,w:640,h:480,material:base.material,faction:base.id,color:base.color}}));
  const factions=Object.fromEntries(bases.map(base=>[base.id,base]));
  function spawnForFaction(faction){
    return typeof faction==='string'&&Object.hasOwn(factions,faction)?{...factions[faction].spawn}:null;
  }
  const paths=[
    {id:'pirate-east',role:'main',width:320,material:'dirt',points:[[740,660],[1240,660],[1520,940],[1920,940],[1920,1536]]},
    {id:'pirate-south',role:'main',width:320,material:'dirt',points:[[740,660],[740,1110],[1320,1536],[1920,1536]]},
    {id:'marine-west',role:'main',width:320,material:'stone',points:[[3100,660],[2600,660],[2320,940],[1920,940],[1920,1536]]},
    {id:'marine-south',role:'main',width:320,material:'dirt',points:[[3100,660],[3100,1110],[2520,1536],[1920,1536]]},
    {id:'revolutionary-east',role:'main',width:320,material:'dirt',points:[[740,2412],[1240,2412],[1520,2132],[1920,2132],[1920,1536]]},
    {id:'revolutionary-north',role:'main',width:320,material:'dirt',points:[[740,2412],[740,1962],[1320,1536],[1920,1536]]},
    {id:'government-west',role:'main',width:320,material:'stone',points:[[3100,2412],[2600,2412],[2320,2132],[1920,2132],[1920,1536]]},
    {id:'government-north',role:'main',width:320,material:'dirt',points:[[3100,2412],[3100,1962],[2520,1536],[1920,1536]]},
    {id:'arena-ring',role:'flank',width:240,material:'stone',points:[[1320,940],[2520,940],[2520,2132],[1320,2132],[1320,940]]},
    {id:'north-coast',role:'flank',width:240,material:'dirt',points:[[740,660],[1320,660],[1920,550],[2520,660],[3100,660]]},
    {id:'west-coast',role:'flank',width:240,material:'dirt',points:[[740,660],[430,1140],[430,1932],[740,2412]]},
    {id:'east-coast',role:'flank',width:240,material:'dirt',points:[[3100,660],[3410,1140],[3410,1932],[3100,2412]]},
    {id:'south-coast',role:'flank',width:240,material:'dirt',points:[[740,2412],[1320,2412],[1920,2562],[2520,2412],[3100,2412]]},
    {id:'return-landing',role:'main',width:320,material:'stone',points:[[1920,2132],[1920,2784]]}
  ];
  const onPath=(x,y,margin=0)=>paths.some(path=>path.points.slice(1).some((b,i)=>segmentDistance(x,y,path.points[i],b)<path.width/2+margin));
  const plazas=[central,...bases.map(base=>base.plaza),{id:'return-terrace',x:1660,y:2592,w:520,h:260,material:'stone'}];
  const props=[];
  function prop(key,kind,cx,base,w,h,options={}){
    const x=Math.round(cx-w/2),y=Math.round(base-h);let feet=[];
    if(kind.endsWith('Outpost'))feet=[{x:cx-w*.4,y:base-64,w:w*.8,h:64}];
    else if(kind==='watchtower')feet=[{x:cx-w*.3,y:base-45,w:w*.6,h:45}];
    // Ground-level stone follows the two opaque lobes of the source atlas.
    // Keeping them separate preserves the real opening instead of filling it.
    else if(kind==='ancientArch')feet=[{x:x+w*.015,y:base-48,w:w*.405,h:48},{x:x+w*.598,y:base-48,w:w*.39,h:48}];
    else if(kind==='splitCliff')feet=[{x:x+w*.015,y:base-60,w:w*.445,h:60},{x:x+w*.525,y:base-60,w:w*.46,h:60}];
    else if(kind==='mossRock')feet=[{x:cx-w*.34,y:base-30,w:w*.68,h:30}];
    else if(kind==='palm'||kind==='tropicalTree')feet=[{x:cx-16,y:base-18,w:32,h:18}];
    else if(kind==='brazier'||kind==='factionBanner')feet=[{x:cx-7,y:base-12,w:14,h:12}];
    else if(kind==='brokenColumn')feet=[{x:cx-w*.3,y:base-30,w:w*.6,h:30}];
    else if(kind==='fallenMonument')feet=[{x:cx-w*.36,y:base-56,w:w*.72,h:56}];
    else if(kind==='supplies')feet=[{x:cx-w*.37,y:base-32,w:w*.74,h:32}];
    else if(kind==='cannon')feet=[{x:cx-w*.35,y:base-26,w:w*.7,h:26}];
    else if(kind==='shipwreck')feet=[{x:cx-w*.3,y:base-52,w:w*.6,h:52}];
    const p={id:'good-valley-'+key,kind,cx,base,x,y,w,h,pivotY:base,feet,ground:feet[0]||null,tall:h>=96,...options};
    props.push(p);return p;
  }
  // Outposts sit behind each colored arrival, leaving both combat approaches
  // wide enough for groups. Southern buildings sit farther out to avoid hiding
  // their arrivals behind a roof in the game's oblique camera.
  for(const base of bases){
    const west=base.spawn.x<1920,north=base.spawn.y<1536;
    const px=x=>west?x:width-x,py=y=>north?y:height-y;
    const theme={faction:base.id};
    const heights={pirate:287,marine:301,revolutionary:288,government:332};
    prop(base.id+'-headquarters',base.id==='pirate'?'pirateOutpost':base.id==='marine'?'marineOutpost':base.id==='revolutionary'?'revolutionaryOutpost':'governmentOutpost',base.spawn.x,north?450:2800,420,heights[base.id],theme);
    prop(base.id+'-watchtower','watchtower',px(360),py(850),160,221,theme);
    prop(base.id+'-cannon-coast','cannon',px(470),py(560),140,115,{...theme,flip:!west});
    prop(base.id+'-cannon-inner','cannon',px(1030),py(450),140,115,{...theme,flip:west});
    prop(base.id+'-flag','factionBanner',px(470),py(820),96,200,theme);
    prop(base.id+'-standard','factionBanner',px(1080),py(950),80,170,theme);
    prop(base.id+'-stores','supplies',px(1040),py(1040),160,142,theme);
    prop(base.id+'-beacon','brazier',px(970),py(1000),58,58,theme);
  }
  prop('rocks-wreck','shipwreck',330,730,310,311,{faction:'pirate'});
  prop('split-cliff','splitCliff',1920,420,420,400);
  prop('royal-arch','ancientArch',1920,780,400,379);
  prop('fallen-west','fallenMonument',850,1550,220,171);
  prop('fallen-east','fallenMonument',2990,1550,220,171,{flip:true});
  for(const [i,x,y]of [[0,1660,760],[1,2180,760],[2,700,1536],[3,3140,1536],[4,1660,2312],[5,2180,2312]])
    prop('column-'+i,'brokenColumn',x,y,150,128,{flip:i%2===1});
  for(const [i,x,y]of [[0,1560,1138],[1,2280,1138],[2,1560,1950],[3,2280,1950]])
    prop('arena-flame-'+i,'brazier',x,y,58,58);
  for(const [i,[x,y]]of [[650,1390],[650,1700],[3190,1390],[3190,1700],
    [1090,1050],[2750,1050],[1090,2022],[2750,2022],[1440,300],[2400,300]].entries())
    prop('moss-rock-'+i,'mossRock',x,y,120,90,{flip:i%2===1});
  // Trees occupy authored pockets and the coast. Never put their physical feet
  // into the broad lane envelopes, the central battle floor or faction pads.
  const vegetation=[
    [500,355],[1200,330],[1400,370],[2440,370],[2640,330],[3300,355],
    [270,990],[300,1240],[265,1510],[295,1760],[275,2070],[345,2400],
    [3570,990],[3540,1240],[3575,1510],[3545,1760],[3565,2070],[3495,2400],
    [455,2745],[1120,2770],[1380,2780],[2460,2780],[2720,2770],[3385,2745],
    [1110,1020],[1070,1110],[1160,1160],[2730,1020],[2770,1110],[2680,1160],
    [1110,2052],[1070,1962],[1160,1912],[2730,2052],[2770,1962],[2680,1912],
    [1020,1470],[1040,1640],[2820,1470],[2800,1640],
    [1620,770],[2220,770],[1620,2302],[2220,2302],
    [300,600],[280,780],[280,1080],[260,1900],[300,2290],
    [3540,600],[3560,780],[3560,1080],[3580,1900],[3540,2290],
    [950,300],[1080,250],[1270,330],[1500,280],[2340,280],[2570,330],[2760,250],[2890,300],
    [1000,2800],[1200,2730],[2640,2730],[2840,2800],
    [1020,1010],[1110,900],[2820,1010],[2730,900],
    [1020,2062],[1110,2172],[2820,2062],[2730,2172]
  ];
  for(const [i,[x,y]]of vegetation.entries()){
    if(!inside(x,y)||onPath(x,y,44)||plazas.some(p=>inRect(x,y,p,48)))continue;
    prop('tree-'+i,i%3===0?'palm':'tropicalTree',x,y,i%3===0?160:190,i%3===0?171:179,{flip:i%2===1,vegetation:true});
  }
  const colliders=props.flatMap(p=>p.feet.map((foot,i)=>({id:p.id+(p.feet.length>1?'-support-'+i:''),...foot,
    blocksMovement:true,blocksProjectiles:!['brazier','factionBanner'].includes(p.kind)})));
  const probes=Array.from({length:8},(_,i)=>[Math.cos(i*Math.PI/4),Math.sin(i*Math.PI/4)]);
  const terrainWalkable=(x,y,r=10)=>inside(x,y)&&probes.every(([dx,dy])=>inside(x+dx*r,y+dy*r));
  const returnPoint={id:'return',kind:'return',x:1920,y:2784,radius:56};
  function surfaceAt(x,y){
    if(!inside(x,y))return null;
    const plaza=plazas.find(p=>inRect(x,y,p));if(plaza)return plaza.material;
    return paths.find(p=>p.points.slice(1).some((b,i)=>segmentDistance(x,y,p.points[i],b)<p.width/2))?.material||'grass';
  }
  const map={id,name,width,height,origin:{x:0,y:0},navigationCell:step,playerFootprint:null,
    spawn:{x:1920,y:2672},returnPoint,colliders,terrainWalkable,
    interactions:[returnPoint],spawnZones:[],safeZones:[],
    navigationGoals:[{id:'central-arena',x:1920,y:1536},returnPoint,...bases.flatMap(base=>[
      {id:base.id+'-arrival',...base.spawn},...base.exits.map((p,i)=>({id:base.id+'-exit-'+i,...p}))])],
    visualCoverage:{width,height,tile:step,version:1},land,props,surfaceAt};
  const layout={land,shoreline:land,paths,plazas,central};
  const api={id,name,width,height,step,map,layout,bases,factions,props,spawnForFaction,inside,onPath,surfaceAt};
  root.MareGoodValleyData=api;
  if(typeof module!=='undefined')module.exports=api;
})(globalThis);
