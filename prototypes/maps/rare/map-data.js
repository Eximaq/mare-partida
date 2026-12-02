/* Kaizoku Idle — Ilha dos Animais Raros. Original island layout and asset placement.
 * The review scene is isolated: authoritative rare encounters and saves are untouched. */
'use strict';
((root)=>{
  const width=3072,height=2304,step=16;
  const outline=[
    [370,650],[470,430],[720,270],[1050,225],[1340,280],[1635,200],
    [1910,250],[2190,350],[2430,580],[2650,720],[2790,1020],[2770,1330],
    [2630,1550],[2470,1690],[2340,1880],[2130,1980],[1960,1950],
    [1870,1815],[1770,1775],[1640,1865],[1565,1970],[1450,1995],
    [1330,2090],[1110,2120],[900,2050],[770,1990],[550,1810],
    [365,1650],[280,1420],[310,1130],[260,910]
  ];
  // Curved coast and trail samples are the common geometry for drawing and navigation.
  function curve(points,closed=false,spacing=24){
    const result=[],count=closed?points.length:points.length-1;
    const at=i=>points[closed?(i+points.length)%points.length:Math.max(0,Math.min(points.length-1,i))];
    for(let i=0;i<count;i++){
      const a=at(i-1),b=at(i),c=at(i+1),d=at(i+2),steps=Math.max(4,Math.ceil(Math.hypot(c[0]-b[0],c[1]-b[1])/spacing));
      for(let j=0;j<steps;j++){const t=j/steps,t2=t*t,t3=t2*t;result.push([0,1].map(k=>.5*((2*b[k])+(-a[k]+c[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t2+(-a[k]+3*b[k]-3*c[k]+d[k])*t3)));}
    }
    if(!closed)result.push(points.at(-1).slice());return result;
  }
  const land=curve(outline,true,26);
  const pier={x:1456,y:1935,w:96,h:225};
  const roadDefinitions=[
    {width:76,closed:true,points:[[1380,1530],[1150,1410],[950,1180],[940,940],[1100,760],[1350,660],[1640,650],[1920,790],[2115,1030],[2160,1300],[1950,1510],[1640,1590]]},
    {width:70,points:[[1504,1970],[1510,1820],[1510,1690],[1380,1530]]},
    {width:54,points:[[1380,1530],[1430,1400],[1510,1295],[1510,1210]]},
    {width:52,points:[[950,1180],[755,1150],[640,1090]]},
    {width:48,points:[[1150,1410],[1000,1630],[870,1770]]},
    {width:48,points:[[2115,1030],[2350,1065],[2520,1180]]},
    {width:52,points:[[1920,790],[2030,690],[2180,660]]},
    {width:45,points:[[1510,1690],[1715,1700],[1840,1690]]}
  ];
  const roads=roadDefinitions.map((road,index)=>{
    const points=curve(road.points,!!road.closed,18);if(road.closed)points.push(points[0].slice());
    const halfWidths=points.map(([x,y])=>road.width*.5*(1+.11*Math.sin(x*.014+y*.019+index*2)+.045*Math.sin(x*.048-y*.023)));
    const left=[],right=[];
    for(let i=0;i<points.length;i++){
      const previous=points[i===0?(road.closed?points.length-2:0):i-1],next=points[i===points.length-1?(road.closed?1:i):i+1];
      const dx=next[0]-previous[0],dy=next[1]-previous[1],length=Math.hypot(dx,dy)||1,nx=-dy/length,ny=dx/length,r=halfWidths[i];
      left.push([points[i][0]+nx*r,points[i][1]+ny*r]);right.push([points[i][0]-nx*r,points[i][1]-ny*r]);
    }
    return{...road,points,halfWidths,left,right,polygon:[...left,...right.slice().reverse()]};
  });
  const inside=(x,y,poly)=>{let value=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])value=!value;}return value;};
  function distanceToSegment(x,y,a,b){const dx=b[0]-a[0],dy=b[1]-a[1],u=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1)));return Math.hypot(x-a[0]-u*dx,y-a[1]-u*dy);}
  function onRoad(x,y,margin=0){return roads.some(r=>r.points.slice(1).some((b,i)=>{const a=r.points[i],dx=b[0]-a[0],dy=b[1]-a[1],u=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1))),half=r.halfWidths[i]*(1-u)+r.halfWidths[i+1]*u;return Math.hypot(x-a[0]-u*dx,y-a[1]-u*dy)<half+margin;}));}
  const atlas={"treeCanopy":{"sheet":"flora","rect":[0,7,511,503]},"fanPalm":{"sheet":"flora","rect":[554,10,428,494]},"bottleTree":{"sheet":"flora","rect":[1035,17,493,486]},"fern":{"sheet":"flora","rect":[6,570,501,416]},"flowers":{"sheet":"flora","rect":[515,530,506,471]},"mushrooms":{"sheet":"flora","rect":[1062,539,404,460]},"treasureMesa":{"sheet":"landmarks","rect":[20,11,446,495]},"vineArch":{"sheet":"landmarks","rect":[512,19,506,454]},"guardianChest":{"sheet":"landmarks","rect":[1080,6,421,502]},"treasurePile":{"sheet":"landmarks","rect":[5,576,488,424]},"canoe":{"sheet":"landmarks","rect":[515,527,492,490]},"driftwood":{"sheet":"landmarks","rect":[1032,576,500,383]},"foxRooster":{"sheet":"fauna","rect":[42,75,441,400]},"rabbitKangaroo":{"sheet":"fauna","rect":[536,15,437,477]},"duckCrocodile":{"sheet":"fauna","rect":[1042,84,475,385]},"zebraToucan":{"sheet":"fauna","rect":[532,531,460,473]},"lionTortoise":{"sheet":"fauna","rect":[15,586,470,388]},"shellCrab":{"sheet":"fauna","rect":[1061,588,424,393]}};
  const objects=[];
  function prop(id,kind,cx,base,w,h,options={}){
    const tree=['treeCanopy','fanPalm','bottleTree'].includes(kind),p={id:'rare-'+id,kind,x:Math.round(cx-w/2),y:Math.round(base-h),w,h,base,pivotY:base,feet:[],...options};
    if(tree){p.foliage=true;p.tall=true;p.feet=[{x:cx-16,y:base-16,w:32,h:20}];}
    p.ground=p.feet[0]||null;objects.push(p);return p;
  }
  prop('mesa-dos-cinco-baus','treasureMesa',1510,1120,520,577,{feet:[{x:1248,y:936,w:524,h:184}],tall:true,landmark:true});
  prop('arco-das-cipoes','vineArch',2180,660,390,330,{feet:[{x:2015,y:604,w:56,h:58},{x:2287,y:600,w:54,h:64}],tall:true,landmark:true});
  prop('guardiao','guardianChest',1598,1290,120,128,{feet:[{x:1562,y:1264,w:72,h:25}],interactable:'guardiao',breathe:true});
  prop('madeira-naufraga','driftwood',785,1830,145,111,{flip:true,feet:[{x:740,y:1804,w:90,h:23}],interactable:'naufragio'});
  prop('barca-da-enseada','canoe',1720,2175,245,244,{water:true});
  prop('tronco-praia-oeste','driftwood',615,1760,190,108,{feet:[{x:550,y:1737,w:130,h:22}]});
  prop('tronco-praia-leste','driftwood',2290,1810,165,96,{flip:true,feet:[{x:2230,y:1789,w:120,h:20}]});
  prop('tronco-musgo','driftwood',880,1320,145,87,{flip:true,feet:[{x:832,y:1300,w:96,h:20}]});
  const treeGroups={
    norte:[[670,565,320,340],[900,500,330,355],[1165,520,265,335],[1400,455,280,330],[1685,465,310,345],[1900,540,325,350],[2140,520,270,325]],
    oeste:[[525,715,280,340],[755,735,310,370],[430,940,300,365],[620,940,255,335],[435,1215,285,365],[560,1370,325,385],[710,1465,260,340],[500,1525,260,320],[760,1660,280,345]],
    leste:[[2410,825,300,370],[2570,1020,290,365],[2410,1245,280,355],[2600,1400,255,330],[2420,1530,320,365],[2230,1615,270,330],[2070,1740,285,340]],
    interior:[[1100,1170,245,320],[1115,1000,220,295],[1810,1220,240,305],[1880,960,220,300],[1280,1840,245,300],[1040,1880,300,330],[1840,1420,215,295]]
  };
  let treeIndex=0;
  for(const [group,entries]of Object.entries(treeGroups))for(const [cx,base,w,h]of entries){
    const kind=treeIndex%5===0?'bottleTree':treeIndex%3===0?'fanPalm':'treeCanopy';
    if(onRoad(cx,base,24)){treeIndex++;continue;}
    prop('arvore-'+treeIndex,kind,cx,base,w,h,{group,flip:treeIndex%4===1});treeIndex++;
  }
  // Palms grow in small irregular coastal groups, never an evenly spaced border.
  for(const [i,[cx,base,w,h]]of [[400,1510,210,310],[545,1655,215,300],[1150,2010,190,265],[1360,1950,165,250],[2395,1770,205,285],[2660,1280,185,280]].entries())prop('palmeira-costa-'+i,'fanPalm',cx,base,w,h,{group:'costa',flip:i%2===0});
  const fauna=[
    ['raposa-cacarejante','foxRooster',736,1085,114,112],['coelho-saltador','rabbitKangaroo',1088,1560,92,110],
    ['pato-da-mare','duckCrocodile',1880,1695,140,95],['tartaruga-leao','lionTortoise',2255,1240,135,110],
    ['ave-zebrada','zebraToucan',1970,700,114,142],['caranguejo-concha','shellCrab',1392,2010,80,74],
    ['raposa-curiosa','foxRooster',820,1205,103,103],['coelho-filhote','rabbitKangaroo',1150,1615,70,85],
    ['tartaruga-musgo','lionTortoise',2290,1380,108,88],['pato-filhote','duckCrocodile',1980,1775,92,62],
    ['caranguejo-areia','shellCrab',1745,1815,74,68],['ave-norte','zebraToucan',1320,725,92,118]
  ];
  fauna.forEach(([id,kind,cx,base,w,h],i)=>prop(id,kind,cx,base,w,h,{fauna:true,flip:i%3===0,feet:[],phase:i*.91}));
  const interactions=[
    {id:'guardiao',title:'O guardião da ilha',x:1510,y:1295,radius:100,text:'O morador de cabelo verde protege este refúgio de criaturas improváveis. Os cinco baús no alto da rocha já estão vazios; a riqueza desta ilha está espalhada pela floresta.'},
    {id:'raposas',title:'Clareira dos Cocox',x:730,y:1160,radius:84,text:'Entre as samambaias, uma cauda de raposa e uma crista de galo se movem juntas. Observe de longe: aqui a vida selvagem tem seu próprio ritmo.'},
    {id:'coelhos',title:'Tocas do sub-bosque',x:1080,y:1650,radius:85,text:'Orelhas altas surgem entre as flores, e pequenas patas espreitam a trilha. O caminho contorna as tocas sem invadir o abrigo dos animais.'},
    {id:'tartarugas',title:'A sombra das copas',x:2260,y:1315,radius:85,text:'Cascos robustos e jubas douradas cruzam esta clareira tranquila. A vegetação mais densa oferece abrigo nas horas quentes.'},
    {id:'arco',title:'Arco dos cipós',x:2178,y:688,radius:78,text:'As raízes abraçam a passagem antiga. Por baixo do arco, a brisa carrega folhas até a praia do leste.'},
    {id:'naufragio',title:'Vestígios da maré',x:850,y:1830,radius:85,text:'Madeira salgada, cordas gastas e marcas na areia contam a história de quem passou por aqui. Nenhum tesouro foi retirado desta ilha.'},
    {id:'enseada',title:'Enseada tranquila',x:1815,y:1695,radius:80,text:'As ondas chegam baixas à curva da praia. Pássaros, caranguejos e criaturas de bico largo dividem este pequeno abrigo.'},
    {id:'return',title:'Retorno ao porto',x:1504,y:2112,radius:48,text:'A canoa aguarda além do trapiche. Nesta prévia, o retorno leva ao ponto de chegada.',actionLabel:'Voltar à chegada'}
  ];
  // Deterministic clumps bring the ground into the same detailed art language as the trees.
  let seed=91421;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const clearings=[[730,1160,150],[1080,1650,140],[2260,1315,140],[1510,1295,135],[1815,1695,90]];
  const pockets=[[610,610,260,200],[1080,560,300,130],[1850,540,350,180],[2410,920,180,350],[2410,1470,230,160],[2070,1680,220,180],[1040,1830,310,140],[530,1280,160,300],[1730,1310,180,260],[920,1310,140,220]];
  for(let i=0;i<195;i++){
    const region=pockets[i%pockets.length],cx=region[0]+(random()-.5)*region[2]*2,base=region[1]+(random()-.5)*region[3]*2;
    const kind=i%6===0?'mushrooms':i%4===0?'flowers':'fern',w=kind==='fern'?58+random()*58:45+random()*35,h=w*(kind==='mushrooms'?.74:.85);
    if(!inside(cx,base,land)||!inside(cx-30,base,land)||!inside(cx+30,base,land)||onRoad(cx,base,w*.45+12))continue;
    if(clearings.some(([x,y,r])=>Math.hypot(x-cx,y-base)<r))continue;
    if(objects.some(p=>p.feet.some(f=>cx>f.x-20&&cx<f.x+f.w+20&&base>f.y-20&&base<f.y+f.h+20)))continue;
    prop('vegetacao-'+i,kind,cx,base,w,h,{vegetation:true,foliage:kind!=='mushrooms',feet:[],flip:i%3===1,wind:{amplitude:kind==='flowers'?1.7:2.4,speed:.91+(i%3)*.07}});
  }
  const districts=[
    {id:'entrada',name:'Enseada dos Viajantes',x:1504,y:1870},
    {id:'subbosque',name:'Clareira dos Cocox',x:730,y:1160},
    {id:'mata-fechada',name:'Jardim das Criaturas',x:1080,y:1650},
    {id:'copa-antiga',name:'Rocha dos Cinco Baús',x:1510,y:1210}
  ];
  const goals=[...districts.map(p=>({...p})),{id:'caminho-norte',x:1560,y:650},{id:'passagem-leste',x:2150,y:1130},{id:'arco-passagem',x:2178,y:650},{id:'chegada-trapiche',x:1504,y:1952}];
  const sandZones=[{id:'areia-naufragio',x:720,y:1920,w:180,h:24,count:5},{id:'areia-enseada',x:1590,y:1870,w:55,h:20,count:4},{id:'areia-leste',x:2270,y:1860,w:100,h:22,count:4}];
  const map={id:'rare',areaId:'rare',version:'original-modular-preview-1',approved:false,productionEnabled:false,
    width,height,step,land,outline,pier,roads,atlas,objects,interactions,goals,districts,sandZones,
    spawn:{x:1504,y:1952},returnPoint:{id:'return',x:1504,y:2112,radius:48},
    terrainMode:'materials',terrainIsGround:true,terrainSource:{width:1536,height:1024,cell:512,worldTile:192},
    assets:{materials:'assets/rare-materials.png',flora:'assets/rare-flora.png',landmarks:'assets/rare-landmarks.png',fauna:'assets/rare-fauna-v1.png',
      luffyIdleSouth:'../dawn/assets/luffy/luffy-idle-south.png',luffyIdleNorth:'../dawn/assets/luffy/luffy-idle-north.png',luffyIdleEast:'../dawn/assets/luffy/luffy-idle-east.png',
      luffyWalkSouth:'../dawn/assets/luffy/luffy-walk-south.png',luffyWalkNorth:'../dawn/assets/luffy/luffy-walk-north.png',luffyWalkEast:'../dawn/assets/luffy/luffy-walk-east.png'},
    inside,onRoad,distanceToSegment};
  root.RareMap=map;if(typeof module!=='undefined')module.exports=map;
})(globalThis);
