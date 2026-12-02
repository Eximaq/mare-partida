/* Kaizoku Idle — Cidade das Conchas. Modular Shells Town review map.
 * Authored scenery, foot collision, editable material geometry and independent props.
 * This package does not register or replace the online world's navigation. */
'use strict';
((root)=>{
  const width=3072,height=2304,step=16;
  const land=[
    [0,0],[2780,0],[2785,150],[2740,300],[2790,455],[2770,620],
    [2728,800],[2670,985],[2620,1170],[2530,1335],[2390,1460],
    [2260,1560],[2100,1640],[1940,1730],[1795,1820],[1660,1895],
    [1595,1930],[1505,1938],[1410,1890],[1280,1845],[1130,1840],
    [970,1860],[820,1840],[650,1805],[490,1780],[340,1800],[180,1765],[0,1775]
  ];
  const pier={x:1460,y:1870,w:152,h:370};
  const roads=[
    {width:126,material:'cobble',points:[[1536,1910],[1515,1800],[1495,1670],[1530,1510],[1560,1350],[1620,1200],[1620,1080],[1620,980]]},
    {width:108,material:'cobble',points:[[1510,1560],[1360,1480],[1170,1450],[990,1490],[790,1490],[610,1435],[420,1390],[275,1340]]},
    {width:82,material:'cobble',points:[[1160,1460],[1130,1340],[1080,1230],[850,1190],[665,1190],[445,1180]]},
    {width:74,material:'cobble',points:[[1160,1460],[1220,1590],[1190,1750]]},
    {width:88,material:'cobble',points:[[1530,1510],[1700,1600],[1870,1610],[2050,1510],[2205,1510]]},
    {width:70,material:'dirt',points:[[620,1435],[595,1570],[620,1710],[820,1760],[1020,1750]]},
    {width:60,material:'dirt',points:[[1730,1620],[1830,1700],[1800,1770]]},
    {width:88,material:'stone',points:[[1620,1050],[1830,1020],[2030,940],[2160,840],[2200,770]]},
    {width:90,material:'stone',points:[[1620,1060],[1440,1020],[1270,920],[1180,830],[1170,780]]},
    {width:104,material:'stone',points:[[1610,940],[1630,820],[1700,710],[1700,675]]},
    {width:62,material:'cobble',points:[[790,1490],[790,1455]]}
  ];
  const plaza=[[1010,615],[1210,580],[1440,622],[1720,640],[2020,600],[2300,610],
    [2405,745],[2380,945],[2270,1090],[1950,1135],[1700,1150],[1430,1140],
    [1115,1080],[970,940],[955,760]];
  const pavedZones=[
    {id:'marine-court',material:'sandstone',points:plaza},
    {id:'market-square',material:'cobble',points:[[925,1345],[1040,1275],[1230,1278],[1395,1370],[1420,1500],[1320,1575],[1120,1580],[950,1515],[890,1430]]},
    {id:'quay',material:'stone',points:[[1400,1770],[1555,1745],[1640,1800],[1655,1880],[1590,1930],[1490,1934],[1405,1890],[1350,1830]]}
  ];
  const atlas={
    marineHQ:{sheet:'architecture',rect:[28,7,444,502]},
    watchtower:{sheet:'architecture',rect:[642,90,256,406]},
    barracks:{sheet:'architecture',rect:[1029,232,505,233]},
    wall:{sheet:'architecture',rect:[16,712,472,212]},
    marineGate:{sheet:'architecture',rect:[529,598,478,381]},
    foodFoo:{sheet:'architecture',rect:[1083,569,394,423]},
    marineShip:{sheet:'conchasObjects',rect:[51,7,448,500]},
    zoroCross:{sheet:'conchasObjects',rect:[586,7,364,494]},
    cannon:{sheet:'conchasObjects',rect:[1063,98,435,360]},
    guard:{sheet:'conchasObjects',rect:[182,515,172,501]},
    brazier:{sheet:'conchasObjects',rect:[601,603,317,369]},
    townHouse:{sheet:'conchasObjects',rect:[1041,515,448,501]},
    bar:{sheet:'buildings',rect:[20,56,468,435]},
    cottage:{sheet:'buildings',rect:[528,57,478,437]},
    cottageGreen:{sheet:'buildings',rect:[1054,69,462,421]},
    mill:{sheet:'buildings',rect:[134,506,241,506]},
    fisher:{sheet:'buildings',rect:[488,605,506,365]},
    boatbuilder:{sheet:'buildings',rect:[1021,606,496,363]},
    treeA:{sheet:'nature',rect:[48,62,418,389],pivotX:.478},
    treeB:{sheet:'nature',rect:[553,79,426,368],pivotX:.354},
    treeC:{sheet:'nature',rect:[1123,37,322,431],pivotX:.5},
    market:{sheet:'nature',rect:[95,661,323,277]},
    well:{sheet:'nature',rect:[635,712,233,241]},
    pirateShip:{sheet:'nature',rect:[1047,539,417,414]},
    boat:{sheet:'objects',rect:[73,720,222,366]},
    rock:{sheet:'objects',rect:[720,798,352,228]},
    supplies:{sheet:'props',rect:[1037,591,429,374]},
    fence:{sheet:'props',rect:[44,178,426,212]},
    bench:{sheet:'props',rect:[519,130,436,292]},
    lamp:{sheet:'props',rect:[1156,18,193,478],pivotX:.17},
    sign:{sheet:'props',rect:[101,548,317,454],pivotX:.49},
    post:{sheet:'props',rect:[665,600,143,368]},
    shrub:{sheet:'plants',rect:[60,164,434,232]},
    coastalGrass:{sheet:'plants',rect:[570,128,364,279]},
    fern:{sheet:'plants',rect:[1030,164,442,244]},
    flowerShrub:{sheet:'plants',rect:[51,667,435,205]},
    broadleaf:{sheet:'plants',rect:[569,647,398,243]},
    yellowFlowers:{sheet:'plants',rect:[1084,687,363,172]}
  };
  const objects=[];
  const houseKinds=['marineHQ','barracks','foodFoo','townHouse','cottage','cottageGreen','fisher','market'];
  function prop(id,kind,cx,base,w,h,options={}){
    const x=Math.round(cx-w/2),y=Math.round(base-h);let feet=[];
    if(/^tree[ABC]$/.test(kind)){const tw=Math.max(25,Math.min(42,w*.12));feet=[{x:cx-tw/2,y:base-20,w:tw,h:20}];}
    else if(houseKinds.includes(kind))feet=[{x:cx-w*.41,y:base-h*.21,w:w*.82,h:h*.2}];
    else if(kind==='watchtower')feet=[{x:cx-w*.31,y:base-h*.18,w:w*.62,h:h*.17}];
    else if(kind==='wall')feet=[{x:x+3,y:base-28,w:w-6,h:28}];
    else if(kind==='marineGate')feet=[{x:x+8,y:base-60,w:w*.24,h:60},{x:x+w*.76-8,y:base-60,w:w*.24,h:60}];
    else if(kind==='zoroCross')feet=[{x:cx-14,y:base-18,w:28,h:18}];
    else if(['cannon','supplies','rock','well'].includes(kind))feet=[{x:cx-w*.35,y:base-h*.28,w:w*.7,h:h*.27}];
    else if(kind==='lamp'||kind==='marineFlag')feet=[{x:cx-6,y:base-10,w:12,h:10}];
    else if(kind==='brazier')feet=[{x:cx-w*.2,y:base-15,w:w*.4,h:15}];
    else if(kind==='sign')feet=[{x:cx-7,y:base-10,w:14,h:12}];
    else if(kind==='post')feet=[{x:cx-8,y:base-10,w:16,h:12}];
    else if(kind==='fence')feet=[{x:x+3,y:base-10,w:w-6,h:10}];
    else if(kind==='bench')feet=[{x:cx-w*.43,y:base-16,w:w*.86,h:16}];
    const p={id:'conchas-'+id,kind,x,y,w,h,base,pivotY:base,feet,...options};
    p.ground=p.feet[0]||null;objects.push(p);return p;
  }
  const inside=(x,y,poly)=>{let n=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])n=!n;}return n;};
  function distanceToSegment(x,y,a,b){const dx=b[0]-a[0],dy=b[1]-a[1],u=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1)));return Math.hypot(x-a[0]-u*dx,y-a[1]-u*dy);}
  function onRoad(x,y,margin=0){return roads.some(r=>r.points.slice(1).some((b,i)=>distanceToSegment(x,y,r.points[i],b)<r.width/2+margin));}

  // The coast is closed to the south/east; authored escarpments finish the other edges.
  // These bases match the visible mossy rock ridge drawn by terrain.js.
  prop('north-escarpment','cliffBoundary',1370,82,2740,82,{feet:[{x:0,y:0,w:2740,h:82}]});
  prop('west-escarpment','cliffBoundary',38,1770,76,1688,{feet:[{x:0,y:82,w:76,h:1688}]});
  // Rear masonry appears behind the command building, while its own footprint stays low.
  for(const [i,x]of [1065,1350,1635,1920,2205,2430].entries())prop('rear-wall-'+i,'wall',x,385,300,112);
  prop('headquarters','marineHQ',1710,655,505,571,{interactable:'headquarters'});
  prop('western-tower','watchtower',990,570,245,390,{flag:{x:.49,y:.12,width:68,height:39,pole:98}});
  prop('eastern-tower','watchtower',2410,570,245,390,{flag:{x:.49,y:.12,width:68,height:39,pole:98}});
  prop('western-barracks','barracks',1170,760,380,175,{smoke:{x:.80,y:.17,width:20,height:82}});
  prop('eastern-barracks','barracks',2210,760,380,175,{flip:true});
  // A single controlled opening keeps the court readable and its outer wall traversable only at the gate.
  for(const [i,x]of [1025,1280,1960,2215,2440].entries())prop('front-wall-'+i,'wall',x,1155,270,125);
  prop('main-gate','marineGate',1620,1155,390,311,{interactable:'gate'});
  prop('zoro','zoroCross',1545,810,145,197,{interactable:'zoro'});
  prop('court-cannon-west','cannon',1090,1030,150,124,{interactable:'cannon'});
  prop('court-cannon-east','cannon',2290,1020,150,124,{flip:true});
  prop('training-cannon','cannon',2100,900,140,116);
  prop('west-guard','guard',1500,1240,36,105,{feet:[],breathing:true});
  prop('east-guard','guard',1740,1240,36,105,{feet:[],breathing:true,flip:true});
  for(const [id,x,y]of [['west-gate',1414,1190],['east-gate',1826,1190],['west-court',1360,865],['east-court',1935,865]]){
    prop('brazier-'+id,'brazier',x,y,62,72,{fire:{x:.5,y:.24,width:25,height:45}});
  }
  for(const [id,x,y]of [['west',1190,1075],['east',2130,1075]])prop('flag-'+id,'marineFlag',x,y,42,165,{flag:{x:.5,y:.10,width:76,height:42,pole:150}});

  // Civilian streets surround a small market court instead of copying Foosha's village plan.
  prop('food-foo','foodFoo',785,1420,330,354,{interactable:'food-foo',smoke:{x:.83,y:.12,width:27,height:110}});
  prop('northwest-home','townHouse',440,1160,304,340,{smoke:{x:.76,y:.08,width:21,height:100}});
  prop('west-home','cottage',345,1590,315,300,{smoke:{x:.71,y:.10,width:19,height:86}});
  prop('south-home','townHouse',1120,1720,300,335,{smoke:{x:.76,y:.08,width:20,height:100}});
  prop('east-home','cottageGreen',1910,1550,310,300,{smoke:{x:.72,y:.09,width:19,height:85}});
  prop('quayside-workshop','fisher',2200,1465,330,260,{interactable:'workshop'});
  prop('provisions-stall','market',1220,1370,196,165,{interactable:'supplies'});
  prop('square-well','well',1030,1450,103,93,{interactable:'well'});
  prop('food-foo-bench','bench',575,1465,100,46);
  prop('market-bench','bench',1350,1525,100,46);
  prop('directions','sign',1445,1680,70,88,{interactable:'sign'});
  for(const [id,x,y,w]of [['north-house',580,1190,100],['south-house',1290,1740,100],['west-house',490,1610,90],['cafe-garden',545,1430,90],['east-house',2070,1570,100]])prop('fence-'+id,'fence',x,y,w,48);
  for(const [id,x,y,w]of [['armory',2370,775,104],['cafe',995,1400,92],['workshop',2375,1465,100],['pier',1670,1855,118],['market',1360,1395,86]])prop('supplies-'+id,'supplies',x,y,w,w*.8,{interactable:id==='pier'?'cargo':undefined});
  for(const [id,x,y]of [['gate',1620,1260],['market',1370,1470],['cafe',540,1530],['quay',1435,1840],['pier',1598,2218]])prop('lamp-'+id,'lamp',x,y,42,114,{interactable:id==='quay'?'lantern':undefined});
  for(const y of [1900,2010,2120,2230])for(const x of [1470,1600])prop('pier-post-'+x+'-'+y,'post',x,y,28,64);
  prop('moored-boat','boat',1720,2130,105,168,{feet:[],water:true});
  prop('marine-warship','marineShip',2570,2130,480,536,{feet:[],water:true,sail:{top:.10,bottom:.69,amplitude:2.2}});

  const forestGroups={
    rearGroves:[[1020,180,225,280],[1215,145,220,270],[2180,160,230,280],[2370,150,215,265]],
    northwestern:[[150,210,280,330],[360,185,305,350],[575,155,290,330],[760,225,290,340],[135,420,275,325],[350,435,315,350],[555,395,280,330],[755,495,280,330]],
    westGarden:[[140,790,275,330],[340,780,300,340],[565,790,285,325],[720,985,270,320]],
    westShore:[[120,1660,280,330],[665,1740,255,300],[830,1790,235,285]],
    eastern:[[2630,210,260,320],[2670,425,260,315],[2670,660,250,300],[2560,880,235,285],[2530,1140,230,285]],
    townGarden:[[160,1070,250,300],[850,1650,215,270],[1900,1320,220,275]]
  };
  let ti=0;
  for(const [group,items]of Object.entries(forestGroups))for(const [i,[x,y,w,h]]of items.entries())prop('tree-'+group+'-'+i,['treeA','treeB','treeC'][ti++%3],x,y,w,h,{group,flip:i%4===2});
  for(const [i,[x,y,w,h]]of [[150,1300,130,90],[720,265,100,70],[2620,975,125,90],[1780,1805,92,65],[1010,1790,85,57],[2400,1360,95,65]].entries())prop('rock-'+i,'rock',x,y,w,h);

  const interactions=[
    {id:'zoro',title:'Zoro no pátio',kind:'sign',x:1545,y:860,radius:66,text:'O caçador de piratas aguarda no pátio da 153ª base. As cordas prendem seus braços ao poste, mas a vontade dele continua firme. A cena faz referência à chegada de Luffy à Cidade das Conchas.'},
    {id:'headquarters',title:'Quartel da Marinha',kind:'sign',x:1710,y:695,radius:72,text:'As torres brancas e verdes dominam a Cidade das Conchas. O quartel abriga a 153ª base da Marinha, comandada por Morgan.'},
    {id:'gate',title:'Portão da 153ª base',kind:'sign',x:1620,y:1210,radius:68,text:'O portão liga o pátio às ruas da cidade. As duas colunas são sólidas; o vão central permanece aberto para explorar a base.'},
    {id:'cannon',title:'Bateria costeira',kind:'sign',x:1090,y:1070,radius:60,text:'Os canhões guardam os acessos da base e a entrada do porto. Esta bateria permanece em repouso durante a visita.'},
    {id:'food-foo',title:'Restaurante Food Foo',kind:'bar',x:785,y:1460,radius:72,text:'O cheiro de comida quente atravessa a rua. Um lugar para recuperar o fôlego antes de seguir para o pátio da Marinha.',actionLabel:'Descansar no restaurante'},
    {id:'well',title:'Poço da praça',kind:'well',x:1030,y:1490,radius:62,text:'O poço abastece as casas e as bancas. A corda e o balde esperam os moradores na pequena praça.',actionLabel:'Puxar o balde'},
    {id:'supplies',title:'Provisões do mercado',kind:'supplies',x:1220,y:1410,radius:62,text:'Frutas, verduras e mantimentos chegam dos barcos. Examine as provisões preparadas para a próxima travessia.',actionLabel:'Examinar provisões'},
    {id:'workshop',title:'Oficina do porto',kind:'sign',x:2200,y:1510,radius:65,text:'Os pescadores consertam redes e remos antes de voltar ao East Blue.'},
    {id:'sign',title:'Caminhos da Cidade das Conchas',kind:'sign',x:1445,y:1720,radius:62,text:'NORTE · Base da Marinha e pátio de Zoro\nOESTE · Food Foo e mercado\nLESTE · Oficina dos pescadores\nSUL · Porto'},
    {id:'lantern',title:'Lanterna do porto',kind:'lantern',x:1435,y:1880,radius:60,text:'A luz marca o caminho de volta ao cais.',actionLabel:'Acender / apagar'},
    {id:'cargo',title:'Cargas do cais',kind:'supplies',x:1610,y:1795,radius:62,text:'Barris e rolos de corda aguardam a próxima embarcação.'},
    {id:'fishing',title:'Pesca no cais',kind:'fishing',x:1555,y:2045,radius:66,text:'Pequenos cardumes passam sob a água transparente do porto.',actionLabel:'Lançar a linha'},
    {id:'return',title:'Retorno ao porto',kind:'return',x:1536,y:2112,radius:48,text:'Volte ao ponto de chegada para iniciar outra volta pela cidade.',actionLabel:'Voltar à chegada'}
  ];
  // Reuse Dawn's six plant varieties in authored garden clusters, with clear roads and interaction radii.
  const plantGroups={
    northwest:[[610,550],[695,580],[520,590],[345,610],[225,610],[790,335],[825,655],[480,870],[595,900]],
    west:[[185,1160],[260,1230],[145,1410],[225,1680],[500,1705],[570,1760],[780,1715]],
    town:[[900,1200],[970,1190],[775,1290],[1310,1215],[1370,1280],[910,1595],[990,1620],[1630,1450],[1740,1435],[1740,1710],[1815,1765],[1325,1790]],
    east:[[2545,725],[2580,775],[2600,930],[2460,1020],[2510,1210],[2430,1260],[2390,1340],[2260,1555],[2105,1610],[1990,1675]],
    shore:[[1150,1790],[1225,1805],[1340,1830],[1720,1830],[1850,1735],[1975,1690],[620,1760],[400,1740]]
  };
  const physical=objects.flatMap(p=>p.feet),buildings=objects.filter(p=>houseKinds.includes(p.kind)||p.kind==='watchtower');
  function plantSpace(cx,base,w,h){
    const x=cx-w/2,y=base-h,r=Math.max(w/2,h*.45)+8;
    if(![[cx-24,base-12],[cx+24,base+12],[x,base],[x+w,base]].every(p=>inside(...p,land)))return false;
    if(onRoad(cx,base-h*.33,r)||pavedZones.some(z=>inside(cx,base,z.points)))return false;
    if(physical.some(f=>cx+24>f.x&&cx-24<f.x+f.w&&base+12>f.y&&base-12<f.y+f.h))return false;
    if(buildings.some(p=>x+w>p.x-4&&x<p.x+p.w+4&&base>p.y-4&&y<p.base+4))return false;
    return !interactions.some(p=>Math.hypot(Math.max(x-p.x,0,p.x-x-w),Math.max(y-p.y,0,p.y-base))<=p.radius+10);
  }
  let pi=0;
  for(const [group,entries]of Object.entries(plantGroups))for(const [i,[cx,base]]of entries.entries()){
    const kind=['shrub','coastalGrass','fern','flowerShrub','broadleaf','yellowFlowers'][pi++%6],rect=atlas[kind].rect;
    const w=kind==='shrub'?88:kind==='flowerShrub'?82:kind==='fern'?74:kind==='broadleaf'?72:55,h=Math.round(w*rect[3]/rect[2]);
    if(!plantSpace(cx,base,w,h))continue;
    prop('plants-'+group+'-'+i,kind,cx,base,w,h,{vegetation:true,group:'plants-'+group,feet:[],flip:i%3===1,wind:{amplitude:kind==='coastalGrass'?2.8:2.0,speed:.86+(i%4)*.07}});
  }
  const goals=[{id:'west-garden',x:620,y:1660},{id:'east-street',x:1870,y:1610},{id:'market-center',x:1160,y:1490},{id:'gate-inside',x:1620,y:1060},{id:'gate-outside',x:1620,y:1240},{id:'east-court',x:2160,y:840},{id:'west-court',x:1180,y:830},{id:'pier-approach',x:1536,y:1830}];
  const districts=[{id:'areia-sul',name:'Cais da Cidade das Conchas',x:1536,y:1970},{id:'caminho-central',name:'Avenida da Marinha',x:1550,y:1350},{id:'ruas-do-porto',name:'Ruas do Porto',x:800,y:1480},{id:'praca-das-conchas',name:'Pátio da 153ª Base',x:1660,y:900}];
  const map={id:'conchas',areaId:'swamp',version:'modular-preview-1',approved:false,productionEnabled:false,
    width,height,step,land,pier,roads,plaza,pavedZones,atlas,objects,interactions,goals,districts,
    spawn:{x:1536,y:1968},returnPoint:{id:'return',x:1536,y:2112,radius:48},
    terrainIsGround:true,terrainMode:'materials',terrainSource:{width:1536,height:1024,cell:512,worldTile:192},
    mooring:{from:[1600,2090],control:[1660,2130],to:[1720,2100]},
    ambient:{dust:[{x:1660,y:890,rx:430,ry:160},{x:1300,y:1820,rx:180,ry:26}],butterflies:[{x:630,y:1710,rx:170,ry:65},{x:560,y:865,rx:140,ry:90}],gulls:[{x:2460,y:1950,rx:420,ry:170}]},
    edgeRidges:true,overviewPoint:{x:1755,y:1015,dir:'south',walking:false},
    assets:{architecture:'assets/conchas-architecture.png',conchasObjects:'assets/conchas-objects.png',
      materials:'assets/dawn-materials-v3.png',groundDetails:'assets/dawn-ground-details-v3.png',plants:'assets/dawn-plants-v4.png',buildings:'assets/dawn-buildings-v2.png',nature:'assets/dawn-nature-v2.png',objects:'assets/dawn-objects.png',props:'assets/dawn-props-v2.png',
      luffyIdleSouth:'assets/luffy/luffy-idle-south.png',luffyIdleNorth:'assets/luffy/luffy-idle-north.png',luffyIdleEast:'assets/luffy/luffy-idle-east.png',
      luffyWalkSouth:'assets/luffy/luffy-walk-south.png',luffyWalkNorth:'assets/luffy/luffy-walk-north.png',luffyWalkEast:'assets/luffy/luffy-walk-east.png'},
    inside,onRoad,distanceToSegment};
  root.ConchasMap=map;if(typeof module!=='undefined')module.exports=map;
})(globalThis);
