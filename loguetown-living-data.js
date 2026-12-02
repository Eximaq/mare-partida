/* Loguetown presentation geometry. The authoritative floor/feet stay in
 * loguetown-map-data.js; this file only assembles new city materials. */
'use strict';
((root)=>{
  const layout=root.MareLoguetownLayout||(typeof require==='function'?require('./loguetown-map-data.js'):null);
  if(!layout)return;
  const width=4096,height=3072,scale=width/1448;
  const points=p=>p.map(([x,y])=>({x:x*scale,y:y*scale}));
  const copy=p=>p.map(q=>({x:q.x,y:q.y}));
  const sheets={materials:'assets/loguetown/living-city/loguetown-materials.png'};
  const materials={
    street:{cell:0,size:160,color:'#75818a'},
    plaza:{cell:1,size:192,color:'#d2ccb5'},
    quay:{cell:2,size:160,color:'#64717a'},
    wood:{cell:3,size:224,color:'#ad8057'},
    grass:{cell:4,size:128,color:'#788b55'},
    water:{cell:5,size:256,color:'#286f7d'},
    sidewalk:{cell:6,size:128,color:'#c5b58d'},
    wall:{cell:7,size:128,color:'#8e907c'},
    sand:{cell:8,size:128,color:'#d2bf91'}
  };
  // The shore follows the city silhouette, leaving room for its retaining wall.
  // The north edge deliberately continues beyond the camera crop.
  const land=points([[245,0],[1260,0],[1298,100],[1344,255],[1358,340],
    [1394,470],[1406,600],[1375,750],[1300,830],[1210,870],[1050,886],
    [840,892],[805,891],[795,884],[600,884],[558,878],[425,870],[243,868],
    [180,842],[135,810],[101,748],[84,674],[86,603],[76,530],[65,490],
    [77,433],[110,350],[146,246],[166,179],[209,118]]);
  const piers=[0,16,18].map(i=>copy(layout.source.walkableAreas[i]));
  const surfaces=layout.source.walkableAreas.map((polygon,index)=>({
    id:'loguetown-surface-'+index,polygon:copy(polygon),
    material:[0,16,18].includes(index)?'wood':index===3||index===6?'plaza':index===1||index===11||index===17?'quay':'street'
  }));
  const gardens=[
    {id:'enclosed-east-garden',polygon:points([[950,393],[1257,393],[1257,526],[950,526]])},
    {id:'northwest-courtyard',polygon:points([[262,155],[400,155],[400,355],[188,355],[215,253]])},
    {id:'north-plaza-parterre',polygon:points([[540,25],[864,25],[884,103],[530,103]])}
  ];
  const waterline=land.map(p=>({...p}));
  const coastSegments=[];
  for(let i=1;i<waterline.length;i++){
    const a=waterline[i],b=waterline[(i+1)%waterline.length],dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
    if(!len)continue;
    const nx=dy/len,ny=-dx/len,count=Math.max(1,Math.ceil(len/70));
    for(let k=0;k<count;k++){
      const u=k/count,v=(k+1)/count;
      coastSegments.push({ax:a.x+dx*u,ay:a.y+dy*u,bx:a.x+dx*v,by:a.y+dy*v,nx,ny});
    }
  }
  const api={version:1,width,height,scale,sheets,materials,land,piers,surfaces,gardens,coastSegments,
    plazaCenter:{x:720*scale,y:321*scale},plazaRadius:148*scale,
    description:'Original modular city ground; presentation only, no navigation changes.'};
  root.MareLoguetownLivingData=api;
  if(typeof module!=='undefined')module.exports=api;
})(globalThis);
