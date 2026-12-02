/* Original Loguetown artwork, composed as independent city sprites.
 * Source geometry is consulted only for existing physical feet; no painting,
 * other-map atlas, item icon, or historical scenery is used by this scene. */
'use strict';
((root)=>{
  const layout=root.MareLoguetownLayout||(typeof require==='function'?require('./loguetown-map-data.js'):null);
  if(!layout)return;
  const s=4096/1448,objects=[];
  const sheets=Object.fromEntries(['architecture','shops','props','harbor'].map(k=>[k,'assets/loguetown/living-city/loguetown-'+k+'.png']));
  const atlas={"platform":{"sheet":"architecture","rect":[22,85,468,410]},"clockTower":{"sheet":"architecture","rect":[681,3,174,503]},"marineOffice":{"sheet":"architecture","rect":[1042,14,478,481]},"civicHall":{"sheet":"architecture","rect":[5,555,502,439]},"swordShop":{"sheet":"architecture","rect":[556,537,431,473]},"inn":{"sheet":"architecture","rect":[1063,521,438,491]},"tailor":{"sheet":"shops","rect":[69,6,374,499]},"bakery":{"sheet":"shops","rect":[568,7,397,499]},"chandler":{"sheet":"shops","rect":[1082,7,414,500]},"townhouse":{"sheet":"shops","rect":[82,518,358,500]},"customs":{"sheet":"shops","rect":[523,527,489,484]},"fishmonger":{"sheet":"shops","rect":[1069,518,421,500]},"fountain":{"sheet":"props","rect":[26,6,331,324]},"planeTree":{"sheet":"props","rect":[397,5,358,335]},"cypress":{"sheet":"props","rect":[909,5,102,335]},"hedge":{"sheet":"props","rect":[1162,174,365,149]},"lantern":{"sheet":"props","rect":[150,342,83,340]},"bollard":{"sheet":"props","rect":[397,432,352,207]},"produce":{"sheet":"props","rect":[778,398,363,254]},"cargo":{"sheet":"props","rect":[1181,374,339,288]},"railing":{"sheet":"props","rect":[15,777,354,191]},"steps":{"sheet":"props","rect":[393,730,365,262]},"bench":{"sheet":"props","rect":[778,781,362,211]},"stove":{"sheet":"props","rect":[1210,688,259,326]},"merchantShip":{"sheet":"harbor","rect":[93,7,202,334]},"patrolShip":{"sheet":"harbor","rect":[482,7,195,334]},"dinghy":{"sheet":"harbor","rect":[882,62,154,265]},"marineFlag":{"sheet":"harbor","rect":[1204,90,286,193]},"sail":{"sheet":"harbor","rect":[34,341,325,319]},"awningGold":{"sheet":"harbor","rect":[403,421,345,187]},"awningBlue":{"sheet":"harbor","rect":[786,421,348,187]},"swordSign":{"sheet":"harbor","rect":[1209,390,278,230]},"hydrangea":{"sheet":"harbor","rect":[27,702,336,301]},"herbs":{"sheet":"harbor","rect":[420,704,317,297]},"rocks":{"sheet":"harbor","rect":[799,747,322,197]},"newspaper":{"sheet":"harbor","rect":[1177,718,336,264]}};
  const original=new Map(layout.props.map(p=>[p.id.replace('loguetown-',''),p]));
  function add(id,kind,cx,base,w,h,extra={}){
    const p={id:'loguetown-living-'+id,kind,x:(cx-w/2)*s,y:(base-h)*s,w:w*s,h:h*s,base:base*s,...extra};
    objects.push(p);return p;
  }
  function aligned(id,kind,opts={}){
    const p=original.get(id);
    const w=opts.w??p.w/s,h=opts.h??p.h/s,cx=opts.cx??(p.x+p.w/2)/s;
    return add(id,kind,cx,p.base/s,w,h,{sourcePropId:p.id,...opts.extra});
  }
  function row(id,kinds){
    const p=original.get(id),part=p.w/kinds.length;
    kinds.forEach((kind,i)=>add(id+'-'+i,kind,(p.x+part*(i+.5))/s,p.base/s,part/s+2,
      kind==='townhouse'?145:kind==='inn'?151:135,{sourcePropId:p.id}));
  }
  function cloth(id,kind,cx,top,w,h,base,extra={}){
    const p=add(id,kind,cx,top+h,w,h,{animation:'cloth',anchor:'top',amplitude:2.2,...extra});
    // Cloth is painted just after its supporting front, including equal-depth cases.
    p.base=base*s+.08;return p;
  }
  function lamp(p){
    p.animation='lantern';p.emitter={x:p.x+p.w*.49,y:p.y+p.h*.22,w:p.w*.11,h:p.h*.075};
    return p;
  }
  function greenery(id,kind,cx,base,w,h,extra={}){
    return add(id,kind,cx,base,w,h,{animation:'foliage',vegetation:kind!=='planeTree',wind:{amplitude:1.8,speed:.8},...extra});
  }
  // The recognizable square: a separate civic backdrop, scaffold, clock, fountain and offices.
  add('civic-hall','civicHall',718,133,216,128);
  aligned('execution-platform','platform',{w:238,h:164});
  aligned('clock-tower','clockTower',{w:78,h:260});
  aligned('marine-headquarters','marineOffice',{w:296,h:197});
  aligned('custom-house','customs',{w:64,h:105});
  const fountain=aligned('square-fountain','fountain',{w:112,h:103});
  fountain.animation='fountain';fountain.emitter={x:883*s,y:337*s,w:58*s,h:53*s};
  cloth('marine-office-flag','marineFlag',1166,64,42,27,251,{anchor:'left',amplitude:3.4,
    pole:{x:1145*s,y:57*s,h:81*s,width:3,color:'#72706a'}});
  // Every historical base is covered by newly drawn separate facades.
  row('west-upper-block',['tailor','bakery','townhouse','chandler']);
  row('west-upper-east-houses',['inn','townhouse']);
  row('east-upper-houses',['tailor','chandler']);
  aligned('east-garden-shops','bakery',{w:78,h:135});
  aligned('west-lower-house','townhouse',{w:95,h:151});
  row('east-lower-west-block',['inn','tailor']);
  row('east-lower-commercial-block',['bakery','chandler']);
  aligned('east-lower-coast-houses','fishmonger',{w:103,h:176});
  aligned('market-armorer','swordShop',{w:123,h:146});
  row('market-shops',['tailor','bakery','fishmonger']);
  aligned('harbor-office-west','customs',{w:84,h:75});
  row('harbor-houses-east',['customs','fishmonger']);
  // The wide shop blocks contain three distinct fronts, each given its own awning.
  cloth('armorer-awning','awningGold',307,652,83,35,706);
  cloth('armorer-hanging-sign','swordSign',363,634,25,22,706,{anchor:'top',amplitude:1.4});
  for(const [id,x,y,w,base,color]of [
    ['tailor-west',186,485,64,532,'Blue'],['bakery-west',277,486,62,532,'Gold'],
    ['chandler-west',453,483,63,532,'Blue'],['inn-east',888,724,76,790,'Gold'],
    ['bakery-east',1074,705,70,757,'Gold'],['fish-east',1257,739,73,792,'Blue'],
    ['market-cloth',413,690,50,739,'Blue'],['market-bread',493,691,48,739,'Gold'],
    ['market-fish',570,693,55,739,'Blue']
  ])cloth(id+'-awning','awning'+color,x,y,w,27,base);
  // Stalls at the original obstacle bases, with cloth independent from their stable tables.
  const westStall=aligned('market-west-stall','produce',{w:78,h:46});
  cloth('market-west-canopy','awningGold',290,744,83,32,811);
  const eastStall=original.get('market-east-stalls');
  for(const [i,x]of [439,521,582].entries()){
    add('market-east-table-'+i,'produce',x,eastStall.base/s,62,43,{sourcePropId:eastStall.id});
    cloth('market-east-canopy-'+i,i%2?'awningBlue':'awningGold',x,762,65,29,eastStall.base/s);
  }
  // Garden enclosure and the two open gate wings remain aligned with their physical walls.
  const garden=original.get('garden-enclosure');
  for(let i=0;i<5;i++)add('garden-front-railing-'+i,'railing',974+i*61,garden.base/s,64,42,{sourcePropId:garden.id});
  for(const id of ['marine-courtyard-wall-west','marine-courtyard-wall-east']){
    const p=original.get(id);aligned(id,'railing',{h:54,w:p.w/s});
  }
  // Narrow tree and lamp feet preserve the existing main avenue and approaches.
  for(const [id,p]of original){
    if(id.includes('tree')){
      const q=aligned(id,id==='market-lane-tree'?'cypress':'planeTree',{w:p.w/s,h:p.h/s});
      q.animation='foliage';q.wind={amplitude:2.2,speed:.7};
    }else if(id.includes('lamp'))lamp(aligned(id,'lantern',{w:14,h:p.h/s}));
    else if(id.startsWith('pier-left')||id.startsWith('pier-right'))aligned(id,'bollard',{w:21,h:20});
  }
  // City skyline and tight back streets. All bases lie outside the unchanged walking lanes.
  for(const [id,kind,x,y,w,h]of [
    ['northwest-01','townhouse',288,146,99,143],['northwest-02','inn',385,146,101,144],
    ['northwest-03','tailor',486,137,91,137],['northwest-04','bakery',545,211,96,141],
    ['north-01','townhouse',910,225,85,138],['north-02','chandler',973,135,86,131],
    ['north-03','inn',1024,95,74,126],['north-04','townhouse',1191,62,81,132],
    ['north-05','tailor',1284,107,84,128],
    ['west-01','fishmonger',226,418,103,140],['west-02','chandler',329,420,103,145],
    ['harbor-west-house','customs',488,863,91,88],
    ['east-rooftop','townhouse',1304,341,72,125]
  ])add(id,kind,x,y,w,h);
  // Formal plantings, unlike Dawn's forest. Pot bases and hedges remain stable.
  for(const [i,x]of [280,330,378].entries()){
    greenery('northwest-cypress-'+i,'cypress',x,285,21,85);
    greenery('northwest-hydrangea-'+i,'hydrangea',x,337,34,27);
    greenery('northwest-hedge-'+i,'hedge',x,353,54,24);
  }
  for(const [i,x]of [976,1035,1094,1153,1212].entries()){
    greenery('garden-back-'+i,'hedge',x,417,62,25);
    greenery('garden-front-'+i,'hedge',x,515,62,25);
    greenery('garden-cypress-'+i,'cypress',x,477,19,74);
    greenery('garden-bloom-'+i,'hydrangea',x,505,30,26);
  }
  for(const [i,x,y,w,h]of [
    [0,502,218,34,31],[1,842,245,30,25],[2,1009,382,28,24],
    [3,567,531,20,23],[4,624,715,22,25],[5,1230,801,24,27],
    [6,243,787,20,21],[7,159,531,18,21],[8,410,862,23,21]
  ])greenery('street-herbs-'+i,'herbs',x,y,w,h);
  // Shore landscaping fills the visual city edge without obstructing a route.
  for(const [i,x,y,w,h]of [
    [0,171,190,52,52],[1,141,292,50,53],[2,90,419,42,50],[3,91,625,37,47],
    [4,104,741,39,48],[5,198,840,45,44],[6,1338,310,39,48],
    [7,1371,474,39,52],[8,1380,633,42,50],[9,1345,746,47,50],
    [10,1295,818,47,48],[11,1248,855,40,43]
  ])greenery('coast-tree-'+i,'planeTree',x,y,w,h);
  for(const [i,x,y]of [[0,226,845],[1,441,877],[2,906,880],[3,1092,872],[4,1320,817]])
    greenery('coast-blooms-'+i,'hydrangea',x,y,30,26);
  // Small original port goods, street furniture and a warm stove behind the food market.
  for(const [i,x,y,w,h]of [[0,250,858,24,24],[1,603,866,27,28],[2,816,876,25,27],
    [3,1120,863,24,26],[4,1198,894,21,21],[5,245,724,20,21],[6,591,788,21,22]])
    add('cargo-'+i,'cargo',x,y,w,h);
  for(const [i,x,y]of [[0,554,232],[1,936,236],[2,1044,513],[3,1203,513],[4,322,353]])
    add('bench-'+i,'bench',x,y,32,20);
  const stove=add('market-stove','stove',589,718,25,35,{animation:'fire'});
  stove.emitter={x:589*s,y:713*s,w:9*s,h:9*s};stove.smoke={x:590*s,y:685*s,w:11*s,h:42*s};
  // Bakery chimney: only smoke moves, never the facade.
  const bakery=objects.find(p=>p.id==='loguetown-living-west-upper-block-1');
  bakery.smoke={x:bakery.x+bakery.w*.78,y:bakery.y+bakery.h*.04,w:30,h:95};
  add('old-news','newspaper',807,848,14,10);
  // The three piers use their own stairs and mooring equipment.
  add('western-quay-stairs','steps',282,882,29,31,{base:884*s});
  add('eastern-quay-stairs','steps',1166,883,33,30,{base:884*s});
  // Water-only silhouettes: every boat is original, its cloth is a separate child.
  const merchant=add('merchant-sloop','merchantShip',938,1038,123,213,{animation:'ship',water:true});
  cloth('merchant-sail','sail',945,837,93,100,1038,{anchor:'top',amplitude:3,parentId:merchant.id});
  const patrol=add('marine-launch','patrolShip',1290,995,88,157,{animation:'ship',water:true});
  cloth('patrol-flag','marineFlag',1304,844,28,19,995,{anchor:'left',amplitude:2,parentId:patrol.id});
  add('fishing-dinghy','dinghy',343,997,41,76,{animation:'ship',water:true});
  add('small-dinghy','dinghy',577,1034,33,58,{animation:'ship',water:true,flip:true});
  for(const [i,x,y,w]of [[0,1380,785,32],[1,1393,716,23],[2,119,843,29],[3,202,896,26],
    [4,397,902,23],[5,1030,943,27],[6,1125,924,25]])add('tidal-rocks-'+i,'rocks',x,y,w,w*.61,{water:true});
  const paperZones=[{x:1930,y:1130,w:240,h:120,count:3},{x:770,y:2050,w:700,h:100,count:3}];
  const gullRoutes=[{x:2450,y:2530,w:1300,h:250,count:3,speed:.016,scale:1.1},
    {x:210,y:2580,w:1300,h:180,count:2,speed:.014}];
  const api={version:1,sheets,atlas,objects,paperZones,gullRoutes};
  root.MareLoguetownLivingObjects=api;
  if(typeof module!=='undefined')module.exports=api;
})(globalThis);
