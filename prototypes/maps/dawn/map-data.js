/* Kaizoku Idle — Vila Dawn V4. Approved V3 composition with gentle vegetation additions.
 * The ground is assembled from six reusable materials and editable paths. Every building and tree below is
 * an independent object, sorted by its base; the road data is for navigation/tools. */
'use strict';
((root) => {
  const width=3072,height=2304,step=16;
  // Conservative top-of-shore contour: cliff faces, surf and offshore rocks are not floor.
  // North and west intentionally continue beyond this playable crop.
  const land=[
    [0,0],[2725,0],[2695,90],[2674,200],[2695,375],[2740,485],
    [2710,602],[2630,690],[2588,764],[2535,870],[2514,997],[2478,1135],
    [2387,1219],[2291,1294],[2206,1379],[2122,1474],[1952,1581],
    [1803,1644],[1676,1719],[1612,1793],[1583,1835],[1506,1841],
    [1421,1803],[1294,1771],[1145,1740],[976,1665],[827,1665],
    [700,1686],[594,1686],[488,1655],[382,1634],[255,1634],[106,1605],[0,1630]
  ];
  const pier={x:1460,y:1790,w:152,h:420};
  // Editable road geometry is rendered as dirt with irregular grass transitions.
  const roads=[
    {width:98,points:[[1536,1810],[1515,1700],[1440,1560],[1350,1440],[1170,1330],[1015,1215],[1010,1150]]},
    {width:96,points:[[0,1120],[220,1100],[420,1110],[660,1130],[880,1150],[1030,1210]]},
    {width:72,points:[[1100,1240],[1210,1130],[1215,1030],[1200,900],[1100,840],[1120,680],[1240,540],[1430,350],[1530,190],[1610,0]]},
    {width:58,points:[[1110,710],[1010,610],[900,490],[840,400]]},
    {width:62,points:[[1240,540],[1440,610],[1600,675],[1740,650],[1880,600],[1970,580]]},
    {width:72,points:[[1350,1440],[1520,1380],[1700,1300],[1840,1200],[1960,1100],[2018,1070]]},
    {width:54,points:[[1520,1380],[1470,1310],[1430,1210]]},
    {width:58,points:[[420,1110],[490,980],[530,880],[553,800]]},
    {width:52,points:[[1110,840],[1210,850],[1348,810]]},
    {width:54,points:[[360,1120],[300,1250],[315,1420],[430,1455],[492,1405]]},
    {width:52,points:[[1440,1560],[1330,1630],[1190,1660],[1135,1640]]},
    {width:64,points:[[930,1090],[930,1140]]}
  ];
  // Small irregular well yard, built from local dirt and stepping-stone elements.
  const plaza=[[790,1060],[835,1028],[905,1045],[970,1060],[1035,1080],
    [1110,1108],[1170,1150],[1182,1195],[1135,1235],[1060,1258],
    [995,1245],[930,1230],[865,1198],[818,1160],[803,1115]];
  // Filled by the art import step after the new sprite atlas is available.
  const atlas={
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
  function prop(id,kind,cx,base,w,h,options={}){
    const x=Math.round(cx-w/2),y=Math.round(base-h);
    let foot;
    if(/^tree[ABC]$/.test(kind)){
      const trunk=Math.max(25,Math.min(42,w*.12));
      foot={x:cx-trunk/2,y:base-20,w:trunk,h:20};
    }else if(kind==='mill')foot={x:cx-w*.34,y:base-h*.14,w:w*.68,h:h*.14};
    else if(['bar','cottage','cottageGreen','fisher','market'].includes(kind))foot={x:cx-w*.41,y:base-h*.21,w:w*.82,h:h*.2};
    else if(kind==='well')foot={x:cx-w*.38,y:base-h*.35,w:w*.76,h:h*.33};
    else if(kind==='rock')foot={x:cx-w*.4,y:base-h*.43,w:w*.8,h:h*.38};
    else if(kind==='supplies')foot={x:cx-w*.4,y:base-h*.35,w:w*.8,h:h*.32};
    else if(kind==='lamp')foot={x:cx-6,y:base-9,w:12,h:10};
    else if(kind==='sign')foot={x:cx-7,y:base-10,w:14,h:12};
    else if(kind==='fence')foot={x:x+3,y:base-10,w:w-6,h:10};
    else if(kind==='post')foot={x:cx-8,y:base-10,w:16,h:12};
    else if(kind==='bench')foot={x:cx-w*.45,y:base-16,w:w*.9,h:16};
    const p={id:'dawn-'+id,kind,x,y,w,h,base,pivotY:base,feet:foot?[foot]:[],...options};
    p.ground=p.feet[0]||null;objects.push(p);return p;
  }
  // A loose settlement around the worn paths, with open lawns between destinations.
  prop('partys-bar','bar',880,1090,480,380,{interactable:'makino'});
  prop('west-home','cottage',530,790,330,330);
  prop('north-home','cottageGreen',1320,795,330,320);
  prop('fisher-workshop','fisher',1940,1055,320,280,{interactable:'forge'});
  prop('southwest-home','cottage',470,1390,320,320);
  prop('garden-home','cottageGreen',1100,1620,320,320);
  prop('market','market',1430,1195,200,170,{interactable:'supplies'});
  prop('east-windmill','mill',1970,565,220,370,{interactable:'mill'});
  prop('west-windmill','mill',840,390,175,290);
  prop('village-well','well',1090,1170,100,90,{interactable:'well'});
  const inside=(x,y,poly)=>{let n=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])n=!n;}return n;};
  function distanceToSegment(x,y,a,b){const dx=b[0]-a[0],dy=b[1]-a[1],u=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1)));return Math.hypot(x-a[0]-u*dx,y-a[1]-u*dy);}
  function onRoad(x,y,margin=0){return roads.some(r=>r.points.slice(1).some((b,i)=>distanceToSegment(x,y,r.points[i],b)<r.width/2+margin));}
  const forestGroups={
    northwest:[
      [80,150,320,360],[300,110,285,320],[520,100,320,350],[740,155,290,335],
      [50,360,310,350],[240,360,320,360],[430,290,280,320],[630,330,330,360],
      [0,570,300,350],[180,565,300,330],[340,530,285,320],[420,430,300,340]
    ],
    northeast:[
      [2250,140,290,330],[2480,100,320,360],[2660,210,260,310],[2150,315,280,320],
      [2370,340,310,350],[2585,450,275,320],[2660,420,280,330],[2300,520,260,310]
    ],
    southwest:[
      [0,1380,315,350],[170,1450,290,335],[40,1570,300,340],
      [230,1600,310,350],[340,1550,280,320],[170,1600,260,310]
    ],
    eastGrove:[[2240,1130,250,300],[2320,1160,270,310],[2195,1230,245,285]]
  };
  // Overlapping canopies form irregular groups; border crops imply a larger forest.
  let treeIndex=0;
  for(const [group,trees]of Object.entries(forestGroups))for(const [index,[cx,base,w,h]]of trees.entries()){
    const kind=['treeA','treeB','treeC'][(treeIndex++)%3];
    prop('forest-'+group+'-'+index,kind,cx,base,w,h,{group,flip:index%4===2});
  }
  prop('village-tree','treeB',690,1450,260,310,{group:'isolated'});
  prop('east-lane-tree','treeC',1650,920,285,330,{group:'isolated'});
  // Short fences enclose actual yards, always leaving the door approaches open.
  for(const [id,x,y,w]of [
    ['west-home-garden-left',345,830,100],['west-home-garden-right',710,822,100],
    ['bar-garden',610,1160,90],['south-home-left',340,1455,85],
    ['south-home-right',595,1460,90],['garden-home-left',920,1640,90],
    ['fisher-yard',2180,1100,90]
  ])prop(id,'fence',x,y,w,48);
  prop('bar-supply','supplies',630,1085,95,77);
  prop('workshop-supply','supplies',2130,1070,100,82);
  prop('south-home-supply','supplies',660,1390,90,73);
  prop('pier-supply','supplies',1660,1632,130,106,{interactable:'cargo'});
  prop('forest-rock','rock',920,230,92,59);
  prop('shore-rock','rock',1860,1540,100,64);
  prop('moored-boat','boat',1700,2110,115,180,{feet:[],water:true});
  prop('pirate-ship','pirateShip',2370,2070,580,430,{feet:[],water:true});
  prop('direction-sign','sign',1476,1535,72,86,{interactable:'sign'});
  prop('bar-bench','bench',760,1160,90,43);
  prop('well-bench','bench',1215,1210,85,43);
  for(const [id,x,y]of [
    ['bar',1140,1095],['market',1560,1220],['fork',1470,1715],['pier-end',1598,2200]
  ])prop('lamp-'+id,'lamp',x,y,42,114,{lit:true,interactable:id==='fork'?'lantern':undefined});
  for(const y of [1820,1950,2080,2200])for(const x of [1470,1600])prop('pier-post-'+x+'-'+y,'post',x,y,28,64);
  const interactions=[
    {id:'makino',title:'Bar da Makino',kind:'bar',x:880,y:1120,radius:74,text:'O Partys Bar recebe os viajantes que chegam a Foosha. Descanse à sombra da varanda antes de continuar pela vila.',actionLabel:'Descansar na varanda'},
    {id:'well',title:'Poço da vila',kind:'well',x:1090,y:1205,radius:60,text:'A corda desce até a água fresca. O poço serve às casas e aos viajantes que passam pela praça.',actionLabel:'Puxar o balde'},
    {id:'supplies',title:'Banca de provisões',kind:'supplies',x:1430,y:1230,radius:65,text:'Frutas, verduras e cestos de mantimentos abastecem os moradores e os barcos da vila.',actionLabel:'Inspecionar provisões'},
    {id:'forge',title:'Estaleiro da vila',kind:'sign',x:1940,y:1100,radius:64,text:'Redes, cordas e ferramentas secam junto à casa. Aqui os pescadores preparam os barcos para sair ao mar.'},
    {id:'mill',title:'Moinho de Dawn',kind:'mill',x:1970,y:600,radius:65,text:'As velas giram com a brisa do East Blue. O caminho atravessa os campos e segue até as casas da vila.'},
    {id:'sign',title:'Caminhos de Dawn',kind:'sign',x:1430,y:1545,radius:68,text:'NORTE · Poço, provisões e moinhos\nOESTE · Bar da Makino\nLESTE · Estaleiro\nSUL · Cais de Dawn'},
    {id:'lantern',title:'Lanterna do cais',kind:'lantern',x:1510,y:1740,radius:64,text:'A pequena lanterna guia os barcos e marca o início do caminho pela vila.',actionLabel:'Acender / apagar'},
    {id:'fishing',title:'Pesca no cais',kind:'fishing',x:1555,y:2070,radius:66,text:'A água é calma neste trecho. Lance a linha e acompanhe a boia ao lado do cais.',actionLabel:'Lançar a linha'},
    {id:'cargo',title:'Cargas do porto',kind:'supplies',x:1660,y:1668,radius:67,text:'Cordas enroladas, tecido de vela e barris aguardam os próximos barcos.'},
    {id:'return',title:'Retorno ao porto',kind:'return',x:1536,y:2112,radius:48,text:'O cais conecta a vila à rota marítima. Nesta prévia, voltar leva você ao ponto de chegada.',actionLabel:'Voltar à chegada'}
  ];
  // Small, traversable vegetation in authored groups; open lanes and door approaches stay clear.
  const plantedGroups={
    forest:[
      ['shrub',730,432,104],['fern',682,411,72],['shrub',1005,325,88],
      ['broadleaf',720,520,74],['coastalGrass',752,570,52],
      ['shrub',2380,725,100],['fern',2330,762,70],['broadleaf',2450,580,80],
      ['shrub',2540,640,94],['coastalGrass',2610,585,64],
      ['shrub',2210,690,100],['fern',2130,735,78],
      ['broadleaf',2080,1340,72],['fern',2150,1275,82],
      ['fern',280,1530,70],['fern',540,1550,78],['shrub',630,1550,92]
    ],
    meadow:[
      ['coastalGrass',1140,255,66],['yellowFlowers',1202,267,53],
      ['shrub',1360,225,96],['coastalGrass',1320,258,50],
      ['broadleaf',1720,318,70],['coastalGrass',1778,338,54],
      ['shrub',1530,480,90],['yellowFlowers',1585,515,50],
      ['coastalGrass',1030,450,52],['coastalGrass',1860,735,60],
      ['coastalGrass',200,930,60],['shrub',105,970,90],
      ['shrub',1530,1015,90],['fern',1590,1050,66],
      ['broadleaf',1645,1140,70],['shrub',1850,1335,104],
      ['broadleaf',1710,1435,80],['coastalGrass',1780,1400,55],
      ['shrub',855,1430,86],['coastalGrass',900,1530,54]
    ],
    garden:[
      ['flowerShrub',315,900,86],['coastalGrass',285,920,52],
      ['flowerShrub',740,885,94],['yellowFlowers',782,918,50],
      ['flowerShrub',320,955,92],['flowerShrub',1510,860,80],
      ['flowerShrub',1340,970,90],['coastalGrass',1395,930,54],
      ['yellowFlowers',2050,685,70],['flowerShrub',2135,1175,84],
      ['flowerShrub',760,1510,90],['yellowFlowers',805,1548,52],
      ['flowerShrub',1330,1610,84],['yellowFlowers',1288,1690,50]
    ],
    shore:[
      ['coastalGrass',400,1545,58],['coastalGrass',700,1575,50],
      ['coastalGrass',840,1590,64],['coastalGrass',1335,1742,62],
      ['coastalGrass',1367,1717,50],['broadleaf',1780,1500,70],
      ['coastalGrass',1930,1435,60],['coastalGrass',2225,1320,56],
      ['coastalGrass',2480,850,62],['coastalGrass',2485,990,54]
    ]
  };
  const existingFeet=objects.flatMap(p=>p.feet),buildings=objects.filter(p=>['bar','cottage','cottageGreen','fisher','mill','market'].includes(p.kind));
  function plantSpace(cx,base,w,h){
    const x=cx-w/2,y=base-h,r=Math.max(w/2,h*.45)+8;
    if(![[cx-23,base-12],[cx+23,base+12],[x,base],[x+w,base]].every(p=>inside(...p,land)))return false;
    if(onRoad(cx,base-h*.33,r)||inside(cx,base,plaza))return false;
    if(existingFeet.some(f=>cx+24>f.x&&cx-24<f.x+f.w&&base+12>f.y&&base-12<f.y+f.h))return false;
    if(buildings.some(p=>x+w>p.x-4&&x<p.x+p.w+4&&base>p.y-4&&y<p.base+4))return false;
    return !interactions.some(p=>Math.hypot(Math.max(x-p.x,0,p.x-x-w),Math.max(y-p.y,0,p.y-base))<=p.radius+10);
  }
  for(const [group,entries]of Object.entries(plantedGroups))for(const [i,[kind,cx,base,w]]of entries.entries()){
    const rect=atlas[kind].rect,h=Math.round(w*rect[3]/rect[2]);if(!plantSpace(cx,base,w,h))continue;
    prop('plants-'+group+'-'+i,kind,cx,base,w,h,{vegetation:true,group:'plants-'+group,feet:[],flip:i%3===1,
      wind:{amplitude:kind==='coastalGrass'?2.8:kind==='yellowFlowers'?1.6:2.2,speed:.87+(i%4)*.07}});
  }
  const goals=[
    {id:'partys-bar-door',x:880,y:1120},{id:'west-windmill-door',x:840,y:430},
    {id:'east-windmill-door',x:1970,y:600},{id:'west-trail',x:100,y:1120},
    {id:'north-trail',x:1610,y:100},{id:'east-trail',x:2040,y:1150},
    {id:'village-tree-behind',x:690,y:1417},{id:'village-tree-front',x:690,y:1483},
    {id:'pier-approach',x:1536,y:1760}
  ];
  const districts=[
    {id:'cais',name:'Cais de Dawn',x:1536,y:1920},{id:'corsarios',name:'Jardim do Bar',x:880,y:1150},
    {id:'estaleiro',name:'Praia dos Barqueiros',x:1940,y:1120},{id:'mercado',name:'Praça de Foosha',x:1260,y:1210},
    {id:'ancoras',name:'Rua dos Moinhos',x:1300,y:720},{id:'farol',name:'Moinho do Leste',x:1970,y:600},
    {id:'caldeira',name:'Trilha do Colubo',x:1560,y:230}
  ];
  const map={id:'dawn',areaId:'beach',version:'modular-preview-4',approved:false,approvedBaseVersion:'modular-preview-3',productionEnabled:false,
    width,height,step,land,pier,roads,plaza,atlas,objects,interactions,goals,districts,
    spawn:{x:1536,y:1808},returnPoint:{id:'return',x:1536,y:2112,radius:48},
    terrainIsGround:true,terrainMode:'materials',terrainSource:{width:1536,height:1024,cell:512,worldTile:192},
    assets:{
      materials:'assets/dawn-materials-v3.png',groundDetails:'assets/dawn-ground-details-v3.png',plants:'assets/dawn-plants-v4.png',buildings:'assets/dawn-buildings-v2.png',nature:'assets/dawn-nature-v2.png',objects:'assets/dawn-objects.png',props:'assets/dawn-props-v2.png',
      luffyIdleSouth:'assets/luffy/luffy-idle-south.png',luffyIdleNorth:'assets/luffy/luffy-idle-north.png',luffyIdleEast:'assets/luffy/luffy-idle-east.png',
      luffyWalkSouth:'assets/luffy/luffy-walk-south.png',luffyWalkNorth:'assets/luffy/luffy-walk-north.png',luffyWalkEast:'assets/luffy/luffy-walk-east.png'
    },inside,onRoad,distanceToSegment};
  root.DawnMap=map;if(typeof module!=='undefined')module.exports=map;
})(globalThis);
