/* Kaizoku Idle — Orange Town. An independent modular town and pirate terrace.
 * Only Dawn's reusable ground materials, vegetation and existing Luffy are shared.
 * This art review package never registers or changes online world navigation. */
'use strict';
((root)=>{
 const width=3072,height=2304,step=16;
 const land=[[0,0],[2810,0],[2820,170],[2805,355],[2800,560],[2780,755],[2740,930],
  [2690,1125],[2615,1350],[2490,1480],[2290,1600],[2070,1695],[1830,1780],
  [1670,1830],[1590,1875],[1500,1878],[1390,1805],[1220,1750],[1030,1775],
  [840,1750],[650,1705],[430,1670],[230,1678],[0,1700]];
 const pier={x:1450,y:1730,w:172,h:390};
 const roads=[
  {id:'harbor-avenue',width:122,material:'cobble',points:[[1536,1760],[1510,1640],[1530,1480],[1480,1340],[1445,1200],[1450,1070],[1510,920],[1495,770]]},
  {id:'terrace-approach',width:100,material:'cobble',points:[[1495,800],[1490,715],[1480,650],[1430,580],[1310,545]]},
  {id:'west-street',width:112,material:'cobble',points:[[1450,1270],[1280,1290],[1090,1280],[950,1255],[790,1240],[625,1205],[480,1160],[305,1115]]},
  {id:'east-street',width:108,material:'cobble',points:[[1450,1270],[1630,1270],[1835,1260],[2040,1235],[2245,1285],[2435,1280],[2580,1335]]},
  {id:'upper-east-street',width:92,material:'cobble',points:[[1510,920],[1680,940],[1900,940],[2070,915],[2240,830],[2435,770],[2595,760]]},
  {id:'north-east-lane',width:80,material:'cobble',points:[[1680,940],[1665,785],[1735,660],[1935,685],[2160,700],[2435,595]]},
  {id:'north-west-lane',width:82,material:'cobble',points:[[1090,1280],[1000,1120],[925,1010],[850,920],[735,920],[565,960],[365,955]]},
  {id:'western-climb',width:76,material:'cobble',points:[[850,920],[900,780],[875,650],[735,610],[560,605],[420,565]]},
  {id:'terrace-west',width:72,material:'cobble',points:[[900,780],[1070,745],[1245,755],[1400,760],[1490,715]]},
  {id:'southwest-row',width:82,material:'cobble',points:[[625,1205],[570,1360],[585,1500],[675,1625],[810,1640],[1030,1590],[1210,1585],[1435,1640],[1536,1712]]},
  {id:'warehouse-lane',width:88,material:'cobble',points:[[1630,1270],[1610,1410],[1780,1580],[1990,1625],[2215,1560],[2410,1430],[2435,1280]]},
  {id:'upper-warehouse-lane',width:70,material:'cobble',points:[[2435,1280],[2590,1140],[2635,995],[2490,920]]},
  {id:'garden-walk',width:56,material:'dirt',points:[[305,1115],[265,1220],[250,1370],[250,1530],[375,1540],[585,1500]]},
  {id:'pet-food-door',width:62,material:'cobble',points:[[790,1240],[710,1210]]},
  {id:'pub-door',width:60,material:'cobble',points:[[1835,1260],[1860,1220]]}
 ];
 const plaza=[[1000,950],[1135,905],[1320,900],[1485,955],[1540,1080],[1500,1235],
  [1370,1310],[1165,1325],[1010,1265],[950,1125]];
 const terrace={points:[[950,230],[1150,212],[1375,220],[1570,270],[1595,550],[1535,655],[1135,665],[965,605],[930,430]],stairs:{x:1380,y:650,w:200,h:105}};
 const pavedZones=[{id:'fountain-square',material:'cobble',points:plaza},
  {id:'buggy-terrace',material:'terrace',points:terrace.points},
  {id:'harbor-quay',material:'cobble',points:[[1370,1590],[1560,1568],[1690,1650],[1705,1770],[1600,1870],[1490,1873],[1385,1795],[1320,1690]]},
  {id:'warehouse-yard',material:'cobble',points:[[2300,1190],[2550,1170],[2620,1350],[2480,1455],[2350,1390],[2250,1280]]}];
 const atlas={
  petFood:{sheet:'architecture',rect:[36,95,435,408]},pub:{sheet:'architecture',rect:[533,14,434,489]},mayorHouse:{sheet:'architecture',rect:[1046,42,468,456]},
  townHouseA:{sheet:'architecture',rect:[71,518,312,491]},townHouseB:{sheet:'architecture',rect:[480,562,502,448]},warehouse:{sheet:'architecture',rect:[1030,567,496,430]},
  buggyShip:{sheet:'landmarks',rect:[19,13,484,504]},piratePavilion:{sheet:'landmarks',rect:[547,80,443,433]},buggy:{sheet:'landmarks',rect:[1118,15,298,506]},
  chouchou:{sheet:'landmarks',rect:[90,572,315,400]},buggyCannon:{sheet:'landmarks',rect:[497,604,486,375]},fountain:{sheet:'landmarks',rect:[1039,576,472,412]},
  marketStall:{sheet:'townProps',rect:[48,47,439,445]},cargo:{sheet:'townProps',rect:[549,115,454,355]},lamp:{sheet:'townProps',rect:[1194,7,185,493],pivotX:.75},
  bench:{sheet:'townProps',rect:[9,650,469,279]},railing:{sheet:'townProps',rect:[527,635,482,275]},skiff:{sheet:'townProps',rect:[1114,525,327,490]},post:{sheet:'townProps',rect:[527,635,110,275]},
  treeA:{sheet:'nature',rect:[48,62,418,389],pivotX:.478},treeB:{sheet:'nature',rect:[553,79,426,368],pivotX:.354},treeC:{sheet:'nature',rect:[1123,37,322,431],pivotX:.5},
  shrub:{sheet:'plants',rect:[60,164,434,232]},coastalGrass:{sheet:'plants',rect:[570,128,364,279]},fern:{sheet:'plants',rect:[1030,164,442,244]},
  flowerShrub:{sheet:'plants',rect:[51,667,435,205]},broadleaf:{sheet:'plants',rect:[569,647,398,243]},yellowFlowers:{sheet:'plants',rect:[1084,687,363,172]}
 };
 const objects=[],buildingKinds=['petFood','pub','mayorHouse','townHouseA','townHouseB','warehouse','piratePavilion'];
 function prop(id,kind,cx,base,w,h,options={}){
  if(atlas[kind]&&['architecture','landmarks','townProps'].includes(atlas[kind].sheet))h=Math.round(w*atlas[kind].rect[3]/atlas[kind].rect[2]);
  const x=Math.round(cx-w/2),y=Math.round(base-h);let feet=[];
  if(/^tree[ABC]$/.test(kind)){const tw=Math.max(25,Math.min(42,w*.12));feet=[{x:cx-tw/2,y:base-20,w:tw,h:20}];}
  else if(buildingKinds.includes(kind))feet=[{x:cx-w*.41,y:base-h*.20,w:w*.82,h:h*.19}];
  else if(kind==='fountain')feet=[{x:cx-w*.43,y:base-h*.20,w:w*.86,h:h*.20}];
  else if(kind==='buggyCannon'||kind==='cargo'||kind==='marketStall')feet=[{x:cx-w*.37,y:base-h*.26,w:w*.74,h:h*.25}];
  else if(kind==='lamp'||kind==='pirateFlag')feet=[{x:cx-6,y:base-10,w:12,h:10}];
  else if(kind==='post')feet=[{x:cx-8,y:base-10,w:16,h:12}];
  else if(kind==='railing')feet=[{x:x+3,y:base-10,w:w-6,h:10}];
  else if(kind==='bench')feet=[{x:cx-w*.43,y:base-16,w:w*.86,h:16}];
  const p={id:'orange-'+id,kind,x,y,w,h,base,pivotY:base,feet,building:buildingKinds.includes(kind),...options};
  p.ground=p.feet[0]||null;objects.push(p);return p;
 }
 const inside=(x,y,poly)=>{let n=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])n=!n;}return n;};
 function distanceToSegment(x,y,a,b){const dx=b[0]-a[0],dy=b[1]-a[1],u=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1)));return Math.hypot(x-a[0]-u*dx,y-a[1]-u*dy);}
 function onRoad(x,y,margin=0){return roads.some(r=>r.points.slice(1).some((b,i)=>distanceToSegment(x,y,r.points[i],b)<r.width/2+margin));}
 // New town plan: the northern stage, central public square and southern shipping streets are distinct blocks.
 prop('northern-ridge','cliffBoundary',1400,66,2800,66,{feet:[{x:0,y:0,w:2800,h:66}]});
 prop('western-ridge','cliffBoundary',31,1670,62,1604,{feet:[{x:0,y:66,w:62,h:1604}]});
 prop('buggy-pavilion','piratePavilion',1230,460,360,352,{clothRegions:[{x:52/443,y:105/433,w:347/443,h:45/433,anchor:'top',role:'awning',amplitude:.65}]});
 prop('buggy','buggy',1230,575,78,132,{feet:[],breathing:{amplitude:.006,speed:1.7,fixedFootFraction:.14},interactable:'buggy'});
 prop('stage-cannon-left','buggyCannon',1040,595,140,115,{flip:true});
 prop('stage-cannon-right','buggyCannon',1505,595,140,115,{interactable:'cannon'});
 prop('stage-left-flag','pirateFlag',987,575,38,155,{flag:{x:.5,y:.08,width:68,height:42,pole:145,emblem:'buggy'}});
 prop('stage-right-flag','pirateFlag',1570,565,38,155,{flag:{x:.5,y:.08,width:68,height:42,pole:145,emblem:'buggy'}});
 for(const [i,x]of [1030,1230,1430].entries())prop('terrace-back-rail-'+i,'railing',x,280,210,70);
 prop('pet-food','petFood',710,1170,310,300,{interactable:'pet-food'});
 prop('chouchou','chouchou',735,1235,50,63,{feet:[],breathing:{amplitude:.006,speed:2.2,fixedFootFraction:.18},interactable:'chouchou'});
 prop('drinker-pub','pub',1860,1190,290,327,{interactable:'pub',smoke:{x:.85,y:.03,width:24,height:110},clothRegions:[{x:43/434,y:314/489,w:347/434,h:20/489,anchor:'top',role:'awning',amplitude:.65}]});
 prop('mayors-house','mayorHouse',2160,640,340,325,{interactable:'mayor'});
 prop('warehouse-east','warehouse',2445,1210,340,280,{interactable:'warehouse',smoke:{x:.90,y:.025,width:19,height:95}});
 prop('warehouse-south','warehouse',2215,1510,345,280,{smoke:{x:.90,y:.025,width:19,height:95}});
 prop('warehouse-upper','warehouse',2490,870,320,265);
 const houses=[
  ['north-west','townHouseA',430,520,210,330],['north-lane','townHouseB',725,560,245,280],
  ['upper-east','townHouseA',1740,600,210,330],['seaward-upper','townHouseB',2490,525,245,280],
  ['west-row','townHouseA',350,900,210,330],['pet-food-neighbor','townHouseB',665,875,225,250],
  ['pub-neighbor','townHouseA',1920,890,210,330],['east-row','townHouseB',2250,1035,245,280],
  ['garden-home','townHouseA',400,1410,220,346],['south-square','townHouseB',1070,1500,240,275],
  ['south-avenue','townHouseA',1720,1500,210,330],['western-quay','townHouseB',770,1570,230,270],
  ['eastern-quay','townHouseA',1950,1550,200,315],['terrace-neighbor','townHouseB',1320,865,240,214]
 ];
 for(const [id,kind,cx,base,w,h]of houses)prop(id,kind,cx,base,w,h);
 prop('town-fountain','fountain',1270,1110,196,230,{interactable:'fountain',fountain:{x:.505,y:.548,rx:.385,ry:.119,occluders:[[[.37,0],[.65,0],[.65,.55],[.66,.57],[.66,.59],[.63,.615],[.55,.63],[.46,.625],[.39,.61],[.365,.585],[.365,.56],[.38,.54]]],streams:[{from:[.403,.08],to:[.27,.55],bend:[.16,.025],width:1.7}]}});
 prop('market-citrus','marketStall',1395,1270,180,163,{interactable:'supplies',clothRegions:[{x:44/439,y:98/445,w:343/439,h:51/445,anchor:'top',role:'awning',amplitude:.7}]});
 prop('market-west','marketStall',920,1395,155,142,{clothRegions:[{x:44/439,y:98/445,w:343/439,h:51/445,anchor:'top',role:'awning',amplitude:.7}]});
 for(const [id,x,y,w]of [['square-west',1030,1050,114],['square-east',1475,1030,114],['garden',330,1210,105],['pub',2050,1220,105],['waterfront',1900,1680,110]])prop('bench-'+id,'bench',x,y,w,w*.55);
 for(const [id,x,y,w]of [['pub',2050,1185,86],['warehouse',2600,1210,105],['south-store',2355,1515,95],['quay',1810,1650,118],['pet-food',555,1165,80],['stage',1500,430,84]])prop('cargo-'+id,'cargo',x,y,w,w*.8,{interactable:id==='quay'?'cargo':undefined});
 for(const [id,x,y]of [['square-west',1000,1180],['square-east',1570,1160],['pub-lane',2135,1330],['west-street',560,1290],['quay',1380,1690],['dock-end',1608,2100],['stage',1350,590]])prop('lamp-'+id,'lamp',x,y,45,126,{interactable:id==='quay'?'lantern':undefined,lantern:{x:.23,y:.354,radius:20,darkRx:3.5,darkRy:5}});
 for(const [id,x,y,w]of [['garden',160,1330,180],['pub-garden',2060,1120,155],['quay-east',2000,1670,170]])prop('rail-'+id,'railing',x,y,w,w*.33);
 for(const y of [1870,1980,2100])for(const x of [1460,1612])prop('pier-post-'+x+'-'+y,'post',x,y,25,60);
 prop('tied-skiff','skiff',1710,2035,108,168,{feet:[],water:true,clothRegions:[{x:52/327,y:38/490,w:114/327,h:176/490,anchor:'right',role:'sail',amplitude:.9}]});
 prop('big-top-ship','buggyShip',2610,2140,575,510,{feet:[],water:true,clothRegions:[{x:260/484,y:9/504,w:106/484,h:43/504,role:'flag',amplitude:1.7},{x:397/484,y:76/504,w:74/484,h:27/504,role:'flag',amplitude:1.0}]});
 const groves={
  northwest:[[135,210,255,305],[330,185,250,300],[550,145,245,285],[820,165,235,285],[130,475,250,300]],
  north:[[1770,165,240,290],[1995,150,230,280],[2230,150,240,285],[2660,170,235,285]],
  westGardens:[[130,795,230,280],[140,1050,230,280],[150,1540,240,285],[560,1660,210,260]],
  seaGarden:[[2715,450,220,265],[2700,720,220,265],[2650,1050,210,250],[2530,1460,200,245]],
  plazaGarden:[[995,850,210,250],[1780,1060,200,245]]
 };
 let ti=0;for(const [group,items]of Object.entries(groves))for(const [i,[x,y,w,h]]of items.entries())prop('tree-'+group+'-'+i,['treeA','treeB','treeC'][ti++%3],x,y,w,h,{group,flip:i%3===1});
 const interactions=[
  {id:'pet-food',title:'Pet Food',kind:'sign',x:710,y:1210,radius:62,text:'A pequena loja de alimentos para animais guarda as lembranças de seu dono. Chouchou permanece por perto, atento à rua e à entrada.'},
  {id:'chouchou',title:'Chouchou',kind:'sign',x:790,y:1280,radius:64,text:'Chouchou protege a loja que considera seu tesouro. A visita à praça passa pelo pequeno guardião de Orange Town.'},
  {id:'pub',title:'Drinker Pub',kind:'bar',x:1860,y:1235,radius:68,text:'O pub abre as portas para os moradores e viajantes. Faça uma pausa antes de seguir pelas ruas da cidade.',actionLabel:'Descansar no pub'},
  {id:'mayor',title:'Casa do prefeito',kind:'sign',x:2160,y:690,radius:68,text:'A casa do prefeito Boodle fica junto às ruas mais antigas. As fachadas e os jardins mostram a vida da cidade além do porto.'},
  {id:'buggy',title:'Terraço do Buggy',kind:'sign',x:1230,y:635,radius:70,text:'Bandeiras, cores de circo e canhões marcam a ocupação dos Piratas do Buggy. O terraço domina os telhados de Orange Town.'},
  {id:'cannon',title:'Canhão dos Piratas do Buggy',kind:'sign',x:1515,y:640,radius:58,text:'A bateria aponta para as ruas abaixo do terraço. O canhão permanece em repouso durante a exploração.'},
  {id:'fountain',title:'Fonte da praça',kind:'well',x:1270,y:1185,radius:62,text:'A água da fonte cai continuamente no espelho central. As ruas da cidade se encontram ao redor da praça.',actionLabel:'Descansar junto à água'},
  {id:'supplies',title:'Banca de frutas',kind:'supplies',x:1395,y:1320,radius:60,text:'Frutas e provisões abastecem a vizinhança e os barcos do porto.',actionLabel:'Examinar provisões'},
  {id:'warehouse',title:'Armazéns do porto',kind:'sign',x:2445,y:1260,radius:65,text:'Caixotes, barris e mantimentos atravessam o pátio dos armazéns antes de seguir para os navios.'},
  {id:'cargo',title:'Cargas da travessia',kind:'supplies',x:1840,y:1690,radius:62,text:'O embarque reúne cordas, barris e cargas para a próxima travessia.'},
  {id:'lantern',title:'Lanterna do cais',kind:'lantern',x:1370,y:1735,radius:60,text:'A luz da lanterna marca o caminho entre as ruas e o porto.',actionLabel:'Acender / apagar'},
  {id:'fishing',title:'Pesca no porto',kind:'fishing',x:1555,y:1915,radius:66,text:'O mar tranquilo contorna o cais. Lance a linha para observar a água junto às embarcações.',actionLabel:'Lançar a linha'},
  {id:'return',title:'Retorno ao porto',kind:'return',x:1536,y:1984,radius:48,text:'Retorne ao ponto de chegada para começar outra volta por Orange Town.',actionLabel:'Voltar à chegada'}
 ];
 const plantGroups={
  north:[[205,260],[350,300],[610,200],[820,300],[1800,290],[2010,280],[2320,265],[2640,330]],
  west:[[195,600],[225,630],[110,865],[200,1000],[110,1150],[145,1430],[255,1590],[470,1605],[625,1660]],
  gardens:[[845,1110],[875,1150],[1025,910],[1090,890],[1580,875],[1640,1080],[1670,1120],[2100,1020],[2080,1070],[1180,1440],[1275,1490],[1360,1520]],
  east:[[2690,840],[2680,895],[2650,1160],[2570,1420],[2440,1495],[2100,1570],[2140,1620],[1900,1700]],
  coast:[[900,1690],[970,1720],[1195,1710],[1270,1725],[1325,1780],[1740,1770],[1820,1745],[395,1620],[680,1680]],
  terrace:[[900,550],[875,595],[1600,420],[1635,510],[1060,710],[1110,715]]
 };
 const physical=objects.flatMap(p=>p.feet),buildings=objects.filter(p=>p.building);
 function plantSpace(cx,base,w,h){
  const x=cx-w/2,y=base-h,r=Math.max(w/2,h*.45)+8;
  if(![[cx-24,base-12],[cx+24,base+12],[x,base],[x+w,base]].every(p=>inside(...p,land)))return false;
  if(onRoad(cx,base-h*.33,r)||pavedZones.some(z=>inside(cx,base,z.points)))return false;
  if(physical.some(f=>cx+24>f.x&&cx-24<f.x+f.w&&base+12>f.y&&base-12<f.y+f.h))return false;
  if(buildings.some(p=>x+w>p.x-4&&x<p.x+p.w+4&&base>p.y-4&&y<p.base+4))return false;
  return !interactions.some(p=>Math.hypot(Math.max(x-p.x,0,p.x-x-w),Math.max(y-p.y,0,p.y-base))<=p.radius+10);
 }
 let pi=0;for(const [group,items]of Object.entries(plantGroups))for(const [i,[x,y]]of items.entries()){
  const kind=['shrub','coastalGrass','fern','flowerShrub','broadleaf','yellowFlowers'][pi++%6],rect=atlas[kind].rect;
  const w=kind==='shrub'?78:kind==='flowerShrub'?74:kind==='fern'?66:kind==='broadleaf'?65:50,h=Math.round(w*rect[3]/rect[2]);
  if(!plantSpace(x,y,w,h))continue;prop('plants-'+group+'-'+i,kind,x,y,w,h,{feet:[],vegetation:true,group:'plants-'+group,flip:i%3===1,wind:{amplitude:kind==='coastalGrass'?2.8:2,speed:.85+(i%4)*.08}});
 }
 const districts=[{id:'cais',name:'Porto de Orange Town',x:1536,y:1750},{id:'rua',name:'Ruas da Cidade',x:1660,y:1310},{id:'praca',name:'Praça da Fonte',x:1370,y:1160},{id:'armazens',name:'Armazéns do Leste',x:2340,y:1370},{id:'jardins',name:'Jardins do Oeste',x:430,y:1200}];
 const goals=[{id:'west-square',x:1110,y:1120},{id:'east-square',x:1450,y:1120},{id:'terrace-steps',x:1470,y:720},{id:'upper-west-street',x:900,y:780},{id:'upper-east-street',x:1910,y:950},{id:'garden-path',x:265,y:1250},{id:'warehouse-yard',x:2410,y:1350},...districts.map(d=>({id:'sector-'+d.id,x:d.x,y:d.y}))];
 const map={id:'orange',areaId:'orange',travelId:'orange-town',version:'modular-preview-1',approved:false,productionEnabled:false,
  width,height,step,land,pier,roads,plaza,pavedZones,terrace,atlas,objects,interactions,goals,districts,
  spawn:{x:1536,y:1712},returnPoint:{id:'return',x:1536,y:1984,radius:48},safeRadius:140,
  terrainIsGround:true,terrainMode:'materials',terrainSource:{width:1536,height:1024,cell:512,worldTile:192},
  edgeRidges:{northLength:2800,westLength:1670,northSolid:66,westSolid:62},overviewPoint:{x:1490,y:1335,dir:'south',walking:false},
  mooredRopes:[{from:[1612,1990],control:[1660,2040],to:[1710,2000]}],
  ambient:{dust:[{x:1280,y:625,rx:200,ry:35},{x:2380,y:1330,rx:130,ry:55}],butterflies:[{x:330,y:1240,rx:125,ry:120},{x:1210,y:1450,rx:100,ry:55}],gulls:[{x:2390,y:1970,rx:500,ry:170}]},
  assets:{architecture:'assets/orange-architecture.png',landmarks:'assets/orange-landmarks.png',townProps:'assets/orange-props.png',
   materials:'assets/dawn-materials-v3.png',groundDetails:'assets/dawn-ground-details-v3.png',nature:'assets/dawn-nature-v2.png',plants:'assets/dawn-plants-v4.png',
   luffyIdleSouth:'assets/luffy/luffy-idle-south.png',luffyIdleNorth:'assets/luffy/luffy-idle-north.png',luffyIdleEast:'assets/luffy/luffy-idle-east.png',
   luffyWalkSouth:'assets/luffy/luffy-walk-south.png',luffyWalkNorth:'assets/luffy/luffy-walk-north.png',luffyWalkEast:'assets/luffy/luffy-walk-east.png'},
  inside,onRoad,distanceToSegment};
 root.OrangeMap=map;if(typeof module!=='undefined')module.exports=map;
})(globalThis);
