/* Sabaody presentation only. Navigation and encounter data remain authoritative. */
'use strict';
((root)=>{
  const islands=[
    [[600,180],[870,190],[1110,290],[1260,470],[1320,690],[1380,900],[1310,1100],[1130,1240],[900,1300],[670,1300],[420,1200],[240,1040],[150,820],[180,590],[340,410],[460,260]],
    [[2110,170],[2380,200],[2600,350],[2790,560],[2870,810],[2820,1070],[2640,1230],[2390,1300],[2180,1300],[1980,1200],[1800,1080],[1680,900],[1720,680],[1820,460],[1960,310]],
    [[250,1620],[490,1510],[720,1500],[950,1660],[1190,1750],[1360,1950],[1410,2180],[1390,2350],[1370,2500],[1180,2610],[880,2680],[600,2610],[360,2490],[180,2280],[140,2010],[180,1800]],
    [[2110,1510],[2360,1500],[2590,1630],[2760,1820],[2880,2040],[2850,2290],[2680,2510],[2450,2630],[2180,2630],[1950,2490],[1740,2290],[1670,2050],[1780,1810],[1920,1660]]
  ];
  const bridges=[
    {id:'north',x:1264,y:848,w:464,h:112,vertical:false},
    {id:'west',x:688,y:1264,w:80,h:288,vertical:true},
    {id:'east',x:2272,y:1248,w:96,h:304,vertical:true},
    {id:'south',x:1280,y:2048,w:448,h:112,vertical:false},
    {id:'pier-neck',x:2176,y:2464,w:112,h:288,vertical:true},
    {id:'pier',x:2176,y:2736,w:560,h:80,vertical:false}
  ];
  function inside(poly,x,y){let hit=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])hit=!hit;}return hit;}
  const floor=(s,x,y)=>s.rows[Math.floor(y/16)]?.[Math.floor(x/16)]==='g';
  const kinds=[['bar_shakky','bar'],['roda_gigante','wheel'],['loja_sabaody','shop'],['oficina_revestimento','workshop'],['barco_revestimento','boat'],['mangue_gigante','mangroveA'],['mangue_medio','mangroveB'],['raizes_resina','resinRoot'],['canteiro_tropical','planter'],['poste_bolha','lamp'],['bonchari','bonchari'],['bolhas_resina','bubbles']];
  function objects(source){
    let sequence=0;
    const list=source.props.map((s,i)=>{
      let kind=kinds.find(([needle])=>s.id.includes(needle))?.[1];
      if(!kind)throw new Error('Objeto Sabaody sem apresentação: '+s.id);
      if(kind==='mangroveB'&&i%2===0)kind='mangroveC';
      const isTree=kind.startsWith('mangrove'),h=isTree?Math.min(s.base-25,s.h*(kind==='mangroveA'?1.14:1.08)):s.h;
      const p={id:'sabaody-living-'+String(i+1).padStart(3,'0'),sourceId:s.id,kind,cx:s.x+s.w/2,base:s.base,w:s.w,h,
        x:s.x,y:s.base-h,ground:{...s.ground},decoration:!!s.decoration,
        ...(s.feet?{feet:s.feet.map(f=>({...f}))}:{}),foliage:isTree,vegetation:kind==='planter',
        wind:{amplitude:kind==='planter'?2.2:3,speed:.9},bubbles:kind==='bubbles'||kind==='resinRoot',
        ...(kind==='mangroveA'?{grove:'41'}:{})};
      return p;
    });
    const goals=[source.spawn,...source.goals];
    const clear=(cx,base,w,h)=>{
      if(!islands.some(poly=>inside(poly,cx,base)))return false;
      if(goals.some(p=>Math.hypot(cx-p.x,base-p.y)<95))return false;
      // Low plants and extra roots live in the gardens, not over walkable approaches.
      for(let y=base-Math.min(h,36);y<=base+8;y+=16)for(let x=cx-w*.45;x<=cx+w*.45;x+=16)if(floor(source,x,y))return false;
      return !source.props.some(p=>!p.decoration&&(p.feet||[p.ground]).some(g=>cx+w*.4>g.x-12&&cx-w*.4<g.x+g.w+12&&base>g.y-8&&base-24<g.y+g.h+12));
    };
    const add=(kind,cx,base,w,h,extra={})=>{
      const p={id:'sabaody-detail-'+(++sequence),kind,cx,base,w,h,x:cx-w/2,y:base-h,decoration:true,...extra};list.push(p);return p;
    };
    for(const [cx,base,w,h]of [[280,580,260,520],[1240,650,260,520],[1870,560,270,500],[2780,720,250,510],[290,1810,260,500],[1310,1820,270,510],[1940,1780,260,510],[2830,1910,240,500]]){
      if(clear(cx,base,w*.45,40))add(sequence%2?'mangroveB':'mangroveC',cx,base,w,h,{foliage:true,wind:{amplitude:2.4,speed:.92}});
    }
    let plants=0;
    for(let y=360;y<2610;y+=106)for(let x=220;x<2860;x+=112){
      const n=Math.sin(x*12.9898+y*78.233)*43758.5453,seed=n-Math.floor(n);
      const cx=x+(seed-.5)*44,base=y+Math.sin(x*.07+y*.03)*26,w=66+seed*46,h=44+seed*30;
      if(plants>=104||!clear(cx,base,w,h))continue;
      add(plants%3===0?'flowers':'fern',cx,base,w,h,{vegetation:true,wind:{amplitude:1.8+seed,speed:.9+seed*.16},flip:plants%2===0});plants++;
    }
    for(const [cx,base]of [[2780,2090],[2740,2320],[260,2300],[1190,1200]])if(clear(cx,base,120,35))add('coatingSupplies',cx,base,130,140);
    for(const [cx,base]of [[1245,790],[1940,1190],[1240,2470],[2800,2220]])if(clear(cx,base,80,30))add('sign',cx,base,112,170);
    return list;
  }
  const api={assetPath:'assets/sabaody/living-groves/',islands,bridges,inside,objects};
  root.MareSabaodyLivingData=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
