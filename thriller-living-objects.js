/* Original Thriller Bark sprites; existing collision feet are references only. */
'use strict';
((root)=>{
  const source=(root.MareLateArchipelagoData||(typeof require==='function'?require('./late-archipelago-map-data.js'):{}))['thriller-bark'];
  const terrainData=root.MareThrillerLivingData||(typeof require==='function'?require('./thriller-living-data.js'):null);
  if(!source||!terrainData)return;
  const atlas={"mastMansion":{"sheet":"mast","rect":[22,58,979,1428]},"hogbackMansion":{"sheet":"hogback","rect":[178,9,1192,992]},"chapel":{"sheet":"architecture","rect":[1114,1,338,502]},"mouthGate":{"sheet":"architecture","rect":[16,512,478,473]},"mausoleum":{"sheet":"architecture","rect":[600,517,341,472]},"hauntedHouse":{"sheet":"architecture","rect":[1070,520,418,470]},"skeletalOak":{"sheet":"nature","rect":[16,15,396,436]},"hauntedWillow":{"sheet":"nature","rect":[437,16,381,435]},"cypress":{"sheet":"nature","rect":[959,4,171,446]},"rootStump":{"sheet":"nature","rect":[10,561,405,269]},"thornBush":{"sheet":"nature","rect":[454,525,355,279]},"fernBed":{"sheet":"nature","rect":[849,526,391,298]},"reeds":{"sheet":"nature","rect":[52,867,311,370]},"mossRock":{"sheet":"nature","rect":[434,910,372,299]},"mushrooms":{"sheet":"nature","rect":[895,958,299,244]},"gravestone":{"sheet":"props","rect":[46,5,263,328]},"graveCross":{"sheet":"props","rect":[475,5,201,332]},"coffin":{"sheet":"props","rect":[856,4,204,333]},"ironFence":{"sheet":"props","rect":[1163,76,363,213]},"lantern":{"sheet":"props","rect":[155,348,76,334]},"anchor":{"sheet":"props","rect":[428,350,286,327]},"wheelbarrow":{"sheet":"props","rect":[788,397,350,261]},"brazier":{"sheet":"props","rect":[1250,355,187,321]},"carriage":{"sheet":"props","rect":[18,699,354,317]},"brokenColumn":{"sheet":"props","rect":[487,695,186,323]},"fountain":{"sheet":"props","rect":[787,719,340,295]},"bench":{"sheet":"props","rect":[1169,720,351,276]},"mastSail":{"sheet":"details","rect":[9,30,482,307]},"banner":{"sheet":"details","rect":[668,16,200,353]},"rowboat":{"sheet":"details","rect":[1167,10,230,341]},"hollow":{"sheet":"details","rect":[135,387,248,242]},"wisp":{"sheet":"details","rect":[620,401,297,188]},"bat":{"sheet":"details","rect":[1074,421,400,150]},"ivy":{"sheet":"details","rect":[79,652,350,361]},"candles":{"sheet":"details","rect":[603,672,293,304]},"signpost":{"sheet":"details","rect":[1119,651,327,354]}};
  const sheets=Object.fromEntries(['architecture','nature','props','details','mast','hogback'].map(key=>[key,'assets/thriller-bark/living-island/thriller-'+key+'.png']));
  const kinds={mast_mansion:'mastMansion',mansao_hogback:'hogbackMansion',igreja:'chapel',portao_boca:'mouthGate',mausoleu:'mausoleum',casa_assombrada:'hauntedHouse',arvore_morta:'skeletalOak',arvore_horror:'hauntedWillow',arvore_sombria:'cypress',cruz_tumular:'graveCross',lapide:'gravestone',caixao:'coffin',grade_ferro_horizontal:'ironFence',lampiao:'lantern',tronco_raizes:'rootStump',rocha_musgosa:'mossRock',espinheiro:'thornBush',ancora_corrente:'anchor'};
  const leaves=new Set(['skeletalOak','hauntedWillow','cypress','thornBush','fernBed','reeds','mushrooms']);
  function dimensions(kind,width,height){const r=atlas[kind].rect;return width?{w:width,h:width*r[3]/r[2]}:{w:height*r[2]/r[3],h:height};}
  function inside(x,y,shape){let yes=false;for(let i=0,j=shape.length-1;i<shape.length;j=i++){const a=shape[i],b=shape[j];if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)yes=!yes;}return yes;}
  const dry=(x,y)=>terrainData.dryShapes.some(shape=>inside(x,y,shape));
  const walking=(x,y)=>source.rows[Math.floor(y/16)]?.[Math.floor(x/16)]==='g';
  const objects=source.props.map((p,index)=>{
    const kind=kinds[p.id.replace(/^thriller-/,'').replace(/-\d+$/,'')];
    if(!kind)throw new Error('Unmapped Thriller scenery '+p.id);
    const fixedWidth=['mastMansion','hogbackMansion','ironFence','coffin','thornBush','rootStump','mossRock','anchor'].includes(kind);
    const size=kind==='mouthGate'?{w:p.w,h:p.h}:dimensions(kind,fixedWidth?p.w:null,fixedWidth?null:p.h);
    const item={id:'living-'+p.id,originalId:p.id,kind,x:p.x+p.w/2-size.w/2,y:p.base-size.h,w:size.w,h:size.h,base:p.base,ground:{...p.ground},tall:!['rootStump','thornBush','mossRock','coffin'].includes(kind)};
    if(p.feet)item.feet=p.feet.map(f=>({...f}));
    if(leaves.has(kind)){item.animation='foliage';item.vegetation=kind==='thornBush';item.wind={amplitude:kind==='skeletalOak'?.6:kind==='hauntedWillow'?2:1.2,speed:.7};}
    if(kind==='lantern'){item.animation='lantern';item.emitter={x:item.x+item.w*.5,y:item.y+item.h*.24,w:4,h:9};item.glowRadius=38;}
    if(kind==='mouthGate')item.portal={leftWidth:136,rightWidth:136};
    if(kind==='hogbackMansion')item.smoke={x:item.x+item.w*.255,y:item.y+item.h*.10,w:24,h:85};
    return item;
  });
  const byOriginal=new Map(objects.map(p=>[p.originalId,p]));
  function add(id,kind,cx,base,width,extra={}){
    const size=dimensions(kind,width),item={id,kind,x:cx-size.w/2,y:base-size.h,...size,base,tall:size.h>100,...extra};
    if(leaves.has(kind)){item.animation='foliage';item.vegetation=true;item.wind={amplitude:1.5,speed:.65};}
    objects.push(item);return item;
  }
  function safeGround(cx,base,width=20,height=12){
    const g={x:cx-width/2,y:base-height,w:width,h:height};
    for(let y=g.y+2;y<base;y+=8)for(let x=g.x+2;x<g.x+width;x+=8)if(walking(x,y)||!dry(x,y))return null;
    return g;
  }
  function decorate(id,kind,cx,base,width,extra={}){
    for(let radius=0;radius<=160;radius+=16)for(let n=0;n<(radius?12:1);n++){
      const angle=n/12*Math.PI*2,x=cx+Math.cos(angle)*radius,y=base+Math.sin(angle)*radius;
      const ground=safeGround(x,y,Math.min(64,width*.42),16);
      if(!ground||objects.some(p=>p.ground&&Math.abs(p.x+p.w/2-x)<Math.min(60,p.w*.3)&&Math.abs(p.base-y)<36))continue;
      return add(id,kind,x,y,width,{ground,...extra});
    }return null;
  }
  // A top-anchored sail belongs to the mast building; its ironwork stays fixed.
  const mast=byOriginal.get('thriller-mast_mansion-001');
  add('mast-sail','mastSail',mast.x+mast.w*.5,mast.base+.08,650,{y:mast.y+42,animation:'cloth',anchor:'top',amplitude:3.2,parentId:mast.id,attachment:true,tall:false});
  const hogback=byOriginal.get('thriller-mansao_hogback-002');
  for(const [i,fraction]of [.18,.82].entries())add('hogback-banner-'+i,'banner',hogback.x+hogback.w*fraction,hogback.base+.08,58,{y:hogback.y+hogback.h*.42,animation:'cloth',anchor:'top',amplitude:2,parentId:hogback.id,attachment:true,tall:false});
  const church=byOriginal.get('thriller-igreja-003');
  add('chapel-ivy','ivy',church.x+church.w*.12,church.base+.1,86,{y:church.y+church.h*.42,animation:'cloth',anchor:'top',amplitude:1.3,parentId:church.id,attachment:true,tall:false});
  // New low vegetation follows the banks. Solid bases never occupy walking cells.
  let plants=0;
  for(const shape of terrainData.landShapes)for(let i=0;i<shape.length&&plants<84;i++){
    const a=shape[i],b=shape[(i+1)%shape.length],dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1;
    for(const u of [.28,.69]){
      const x=a.x+dx*u-dy/len*30,y=a.y+dy*u+dx/len*30;
      const kind=['fernBed','reeds','mushrooms','thornBush'][plants%4],g=safeGround(x,y,16,8);
      if(!g||source.goals.some(p=>Math.hypot(p.x-x,p.y-y)<70))continue;
      add('bank-plant-'+plants,kind,x,y,42+(plants%5)*6,{ground:g,tall:false});plants++;
    }
  }
  // Small stone/wood details remain outside the authoritative travel lanes.
  const extras=[
    ['grave-wheelbarrow','wheelbarrow',533,3208,112],['chapel-bench','bench',3118,3410,135],
    ['grave-column','brokenColumn',488,2990,70],['garden-fountain','fountain',3260,2250,160],
    ['gate-sign','signpost',2220,4770,82],['west-carriage','carriage',449,2480,195],
    ['gate-brazier-west','brazier',1450,4655,65],['gate-brazier-east','brazier',2290,4655,65],
    ['garden-brazier','brazier',3275,2460,70],['grave-brazier','brazier',495,3400,64],
    ['crypt-candles','candles',1400,3480,54],['chapel-candles','candles',3150,3270,52],
    ['entry-candles','candles',1510,4770,52]
  ];
  for(const args of extras){
    const p=decorate(...args);if(!p)continue;
    if(p.kind==='brazier'){p.animation='fire';p.emitter={x:p.x+p.w*.5,y:p.y+p.h*.15,w:p.w*.43,h:p.h*.3};p.smoke={x:p.emitter.x,y:p.emitter.y-p.emitter.h,w:20,h:65};}
    if(p.kind==='candles'){p.animation='candles';p.emitters=[{x:p.x+p.w*.22,y:p.y+p.h*.5,w:2.5,h:7},{x:p.x+p.w*.52,y:p.y+p.h*.12,w:3,h:8},{x:p.x+p.w*.83,y:p.y+p.h*.42,w:2.5,h:7}];}
    if(p.kind==='fountain'){p.animation='fountain';p.emitter={x:p.x+p.w*.5,y:p.y+p.h*.55,w:p.w*.35,h:p.h*.28};}
  }
  for(const [i,[x,y,w]]of [[1420,4190,86],[2200,4100,78],[1190,4610,98]].entries())add('moat-boat-'+i,'rowboat',x,y,w,{animation:'ship',tall:false});
  for(const [i,[x,y]]of [[808,3010],[1105,3520],[1410,1970],[3060,2360],[2590,3310],[1810,4050]].entries())
    add('hollow-'+i,i%2?'wisp':'hollow',x,y,46+(i%3)*6,{animation:'ghost',phase:i*.93,tall:false,opacity:.57});
  for(const [i,[x,y]]of [[1160,1470],[2600,1740],[540,2230],[3080,2690],[1200,2960],[2330,3620]].entries())
    add('bat-'+i,'bat',x,y,44,{animation:'bat',phase:i*1.17,tall:false});
  const mistZones=[
    {id:'moat',x:1100,y:3940,w:1600,h:520,count:7,opacity:.045},
    {id:'graveyard',x:550,y:2940,w:890,h:580,count:6,opacity:.035},
    {id:'forest',x:550,y:1760,w:830,h:620,count:5,opacity:.032},
    {id:'garden',x:2730,y:2010,w:510,h:560,count:4,opacity:.027}
  ];
  const leafZones=[{x:700,y:1600,w:650,h:900,count:5},{x:2560,y:1900,w:650,h:740,count:5},{x:680,y:3070,w:700,h:550,count:4}];
  const api={sheets,atlas,objects,mistZones,leafZones};
  root.MareThrillerLivingObjects=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
