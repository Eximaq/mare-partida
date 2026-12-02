/* Presentation only: the daily challenge keeps its authoritative arena data. */
'use strict';
((root)=>{
  const remap={
    'export-5c92bda731e737db11d00f54':'gate',
    'export-0b3bb856124d8f2a407e843d':'bladeMonument',
    'export-1e23b38ebc207b64965aca78':'pineA',
    'export-76aa937162e63d1a770aa588':'ruinedPillar',
    'export-e2ff69063941a225168440f8':'banner',
    'export-d1a9fce9f4092210236abde0':'brazier',
    'export-a7cb3ccc76cdd16473bb7000':'swordRack',
    'export-4a66e25468fba8f6dfe90e5f':'mossRocks'
  };
  const sizes={gate:[560,424],bladeMonument:[246,396],pineA:[388,428],pineB:[380,425],ruinedPillar:[145,303],banner:[126,276],brazier:[92,154],swordRack:[250,195]};
  const planting=[
    [400,290],[485,430],[765,225],[880,255],[1180,245],[1500,275],[1545,440],
    [210,485],[205,765],[245,875],[240,990],[265,1190],[330,1300],
    [1840,510],[1860,755],[1825,875],[1830,995],[1780,1200],[1750,1310],
    [480,1580],[580,1625],[710,1640],[1330,1660],[1455,1630],[1570,1580]
  ];
  const inPolygon=(points,x,y)=>{
    let inside=false;for(let i=0,j=points.length-1;i<points.length;j=i++){
      const a=points[i],b=points[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])inside=!inside;
    }return inside;
  };
  function objects(source){
    let pine=0;
    const list=source.props.map((p,i)=>{
      let kind=remap[p.assetId];if(!kind)throw new Error('Objeto da arena sem arte: '+p.assetId);
      if(kind==='pineA')kind=pine++%2?'pineB':'pineA';
      const [w,h]=sizes[kind]||[p.w,p.h],cx=p.ground.x+p.ground.w/2;
      return {id:'seven-'+p.id,sourceId:p.id,kind,cx,x:cx-w/2,y:p.base-h,w,h,base:p.base,
        ground:{...p.ground},feet:(p.feet||[p.ground]).map(f=>({...f})),
        tall:p.h>56,foliage:kind.startsWith('pine'),vegetation:false,seed:i};
    });
    const targets=[source.spawn,source.bossSpawn,...source.entryPoints,...source.goals];
    const kinds=['coastalGrass','bamboo','floweringShrub','coastalGrass'];
    for(let g=0;g<planting.length;g++)for(let j=0;j<4;j++){
      const cx=Math.round(planting[g][0]+Math.sin(g*4.73+j*2.51)*39);
      const base=Math.round(planting[g][1]+Math.cos(g*2.73+j*3.97)*30);
      const kind=kinds[(g+j)%kinds.length],w=kind==='floweringShrub'?64:kind==='bamboo'?43:39+(g+j)%3*6;
      const h=kind==='floweringShrub'?43:kind==='bamboo'?52:32+(g+j)%3*4;
      const x=cx-w/2,y=base-h;
      if(source.rows[Math.floor(base/16)]?.[Math.floor(cx/16)]!=='g')continue;
      if(targets.some(a=>Math.hypot(cx-a.x,base-a.y)<105))continue;
      if(cx>=900&&cx<=1150&&base<570)continue;
      if([[x-14,y-14],[x+w+14,y-14],[x-14,base+14],[x+w+14,base+14],[cx,base]].some(p=>inPolygon(source.combatArea,...p)))continue;
      if(source.props.some(p=>x<p.ground.x+p.ground.w+12&&x+w>p.ground.x-12&&base>p.ground.y-16&&y<p.ground.y+p.ground.h+10))continue;
      list.push({id:'seven-garden-'+g+'-'+j,kind,cx,x,y,w,h,base,ground:null,feet:[],tall:false,vegetation:true,wind:{amplitude:1.8,speed:.95},seed:g*4+j});
    }
    return list;
  }
  root.MareSevenBladesData={version:1,mapId:'arena-espadachins',remap,sizes,objects};
  if(typeof module!=='undefined')module.exports=root.MareSevenBladesData;
})(globalThis);
