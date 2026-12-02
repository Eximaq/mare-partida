/* Original Marineford presentation objects; all authoritative footprints stay intact. */
'use strict';
((root)=>{
  function objects(source){
    const result=source.props.map((p,index)=>{
      const key=p.id.replace(/^marineford-/,''),kind=key==='platform-back-rail'?'scaffold-back':key==='platform-left'?'scaffold-left':key==='platform-right'?'scaffold-right':key.includes('cannon-tower')?'tower':key.includes('sea-wall')?'parapet':key.includes('barricade')?'barricade':'ammunition';
      const x=Math.min(p.x,...p.feet.map(f=>f.x)),right=Math.max(p.x+p.w,...p.feet.map(f=>f.x+f.w));
      const y=Math.min(p.y,...p.feet.map(f=>f.y)),bottom=Math.max(p.y+p.h,...p.feet.map(f=>f.y+f.h));
      const out={id:'living-'+p.id,sourceId:p.id,kind,x,y,w:right-x,h:bottom-y,cx:(x+right)/2,base:p.base,
        ground:{...p.ground},feet:p.feet.map(f=>({...f})),tall:p.h>100,seed:index,flip:key.startsWith('east-')||key.startsWith('southeast-')};
      // A source sea wall or supply group may have physically separated bases.
      // Draw one section on each base, without painting a fictitious solid span.
      if(kind==='parapet'||kind==='ammunition'&&p.feet.length>1){
        const rise=kind==='parapet'?100:55;
        out.segments=p.feet.map(f=>({x:f.x,y:f.y-rise,w:f.w,h:f.h+rise}));
        out.y=Math.min(out.y,...out.segments.map(s=>s.y));out.h=bottom-out.y;
      }
      return out;
    });
    let serial=0;
    function add(kind,cx,base,w,h,extra={}){
      const p={id:'marineford-scene-'+serial++,kind,x:cx-w/2,y:base-h,w,h,cx,base,ground:null,feet:[],tall:h>100,seed:100+serial,...extra};
      result.push(p);return p;
    }
    add('fortress',1536,560,1632,544);
    // Low original parapets tie the headquarters wings to the outer defenses.
    for(const [cx,flip]of [[400,false],[2672,true]]){
      const wall=add('parapet',cx,650,640,112,{flip});
      wall.segments=Array.from({length:4},(_,i)=>({x:wall.x+i*160,y:wall.y,w:162,h:wall.h}));
    }
    add('ox-bell',1000,670,145,146);
    const pines=[[100,420,200,195],[250,340,230,225],[420,260,215,210],
      [660,190,170,166],[2780,330,220,215],[2945,425,230,225],
      [2660,250,215,210],[2420,185,170,166]];
    for(const [x,y,w,h]of pines)add('pine',x,y,w,h,{foliage:true});
    for(const [x,y]of [[630,635],[2440,635],[1110,650],[1955,650]])add('planter',x,y,90,64,{vegetation:true});
    // Flags belong to the tower's depth layer while their poles remain fixed.
    for(const p of result.filter(o=>o.kind==='tower')){
      add('signal-flag',p.cx+p.w*.2,p.base,128,198,{x:p.cx+p.w*.2-64,y:p.y-106,base:p.base,ownerId:p.id});
    }
    // All new armament stands on the blocked outer defense strip, leaving the
    // square, approaches and the weekly boss's complete central arena readable.
    add('cannon-sw',325,1350,124,93);add('cannon-se',2747,1350,124,96);
    add('cannon-sw',510,1630,128,96);add('cannon-se',2562,1630,128,100);
    for(const [x,y]of [[332,1180],[2740,1180],[450,1510],[2622,1510]])add('brazier',x,y,55,64);
    for(const [x,y]of [[1178,2190],[1894,2190]])add('bollard',x,y,48,44);
    // Ships are water-only scenery. Their hulls never occupy the southern quay.
    add('warship-east',155,1680,330,337,{water:true,tall:true});
    add('warship-west',2917,1680,330,352,{water:true,tall:true});
    add('whale-ship',515,2280,580,583,{water:true,tall:true});
    add('patrol-boat',2540,2210,320,363,{water:true,tall:true});
    return result;
  }
  root.MareMarinefordLivingData={version:1,objects};
  if(typeof module!=='undefined')module.exports=root.MareMarinefordLivingData;
})(globalThis);
