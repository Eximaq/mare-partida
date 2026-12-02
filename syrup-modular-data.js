/* Syrup's original objects keep their authoritative footprints; all new art is local. */
'use strict';
((root)=>{
 const kinds={
  'kaya-mansion':'mansion','kaya-wall-west':'estateSideWall','kaya-wall-east':'estateSideWall',
  'kaya-front-wall-west':'estateWall','kaya-front-wall-east':'estateWall',
  'kaya-gate-west':'gatePillar','kaya-gate-east':'gatePillar','kaya-gate-leaf-west':'gateLeaf','kaya-gate-leaf-east':'gateLeaf',
  'cottage-northwest':'cottageThatch','cottage-north':'cottageTile','village-tavern':'tavern','cottage-slate':'cottageSlate','cottage-thatch':'cottageThatch',
  'village-well':'well','square-oak':'oakA','grove-sapling':'groveTree','grove-north-oak':'oakB',
  'tavern-barrels':'barrels','tavern-bench':'bench','northwest-garden':'garden','slate-garden':'garden',
  'thatch-fence-west':'fence','thatch-fence-east':'fence','grove-logs':'logs','grove-fence':'fence',
  'west-coast-rock':'rock','grove-rock':'rock'
 };
 const foliage=new Set(['oakA','oakB','groveTree']),vegetation=new Set(['shrub','flowers','fernGrass']);
 function objects(source){
  const result=source.props.map((p,i)=>{
   const key=p.id.replace(/^syrup-/,''),kind=kinds[key]||(key.startsWith('pier-')?'bollard':null);
   if(!kind)throw new Error('Syrup art missing: '+p.id);
   // Include all physical base rectangles, including posts extending past old art.
   const x=Math.min(p.x,...p.feet.map(f=>f.x)),right=Math.max(p.x+p.w,...p.feet.map(f=>f.x+f.w));
   const y=Math.min(p.y,...p.feet.map(f=>f.y)),bottom=Math.max(p.y+p.h,...p.feet.map(f=>f.y+f.h));
   return {id:'modular-'+p.id,sourceId:p.id,kind,x,y,w:right-x,h:bottom-y,cx:(x+right)/2,base:p.base,
    ground:{...p.ground},feet:p.feet.map(f=>({...f})),foliage:foliage.has(kind),vegetation:vegetation.has(kind),
    flip:key==='kaya-gate-leaf-west',tall:p.h>115,seed:i};
  });
  const targets=[source.spawn,source.returnPoint,...source.goals];
  let serial=0;
  function add(kind,cx,base,w,h,extras={}){
   if(targets.some(g=>Math.hypot(g.x-cx,g.y-base)<=95))return;
   result.push({id:'syrup-detail-'+serial++,kind,x:cx-w/2,y:base-h,cx,base,w,h,ground:null,foliage:foliage.has(kind),vegetation:vegetation.has(kind),tall:h>115,...extras});
  }
  // Dense tree groups describe the blocked upland and the outer grove, never a random grid.
  const trees=[
   [-36,390,330,340],[124,310,330,345],[310,277,340,345],[490,220,335,350],[692,205,340,350],[895,207,340,345],
   [1120,160,310,330],[2440,175,340,350],[2625,225,350,365],[2825,290,365,380],[3006,375,370,390],[3115,585,330,365],
   [-48,760,310,340],[-90,1030,310,330],[3058,874,325,375],[3080,1162,335,350],
   [2513,461,275,300],[2890,560,280,325],[3008,920,290,330]
  ];
  trees.forEach(([x,y,w,h],i)=>add(['oakA','oakB','groveTree'][i%3],x,y,w,h));
  // Only small soft plants occupy open floor. Entrances, spawn, gate and route goals stay visible.
  const clusters=[
   [80,840],[80,935],[480,680],[895,620],[1018,570],[1005,780],[965,962],
   [625,1110],[695,1280],[1250,1245],[1340,1120],[1480,890],[1650,1010],
   [1740,1180],[2245,865],[2360,980],[2410,1260],[2600,1250],[2860,1320],
   [2485,688],[2820,740],[970,1360],[480,1405],[170,1380],
   [1210,550],[1340,530],[2050,525],[2200,570],[1605,1330],
   [1180,1715],[1850,1740],[1100,1870],[1960,1895]
  ];
  clusters.forEach(([x,y],i)=>{
   for(let j=0;j<3;j++){
    const px=x+Math.sin(i*2.6+j*2.4)*38,py=y+Math.cos(i*1.9+j*2.7)*23;
    if(source.props.some(p=>p.feet.some(f=>px>=f.x-10&&px<=f.x+f.w+10&&py>=f.y-10&&py<=f.y+f.h+10)))continue;
    const kind=['shrub','flowers','fernGrass'][(i+j)%3],w=kind==='shrub'?65:42+(i*7+j*11)%24,h=w*(kind==='shrub'?.58:kind==='flowers'?.86:.67);
    add(kind,px,py,w,h);
   }
  });
  // Estate flower borders are independent, low decorations with a generous open central court.
  [1185,1280,1375,2040,2135,2220].forEach((x,i)=>add(i%2?'flowers':'shrub',x,615,64,42));
  // Rural storytelling props sit beside houses, outside the main walking lines.
  add('laundry',2820,475,190,143);add('toolShed',2810,304,188,155);
  add('rowboat',1755,2135,124,154,{water:true,tall:false});
  // Foot-of-cliff boulders tie the mineral bank to the surf without obstructing the ramp.
  [[145,1740,160],[390,1830,150],[650,1940,145],[887,1990,135],[2180,2020,140],[2420,1930,160],[2680,1850,145],[2940,1800,170]].forEach(([x,y,w])=>add('rock',x,y,w,w*.63));
  return result;
 }
 root.MareSyrupModularData={version:1,objects};
 if(typeof module!=='undefined')module.exports=root.MareSyrupModularData;
})(globalThis);
