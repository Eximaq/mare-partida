/* Original Baratie presentation. The established navigation contract is read only. */
'use strict';
((root)=>{
  const scale=3072/1448;
  const px=points=>points.map(([x,y])=>({x:x*scale,y:y*scale}));
  // Authored hull support joins the existing floor regions underneath walls.
  const hull=px([[280,239],[1168,239],[1198,255],[1236,278],[1274,319],[1293,353],[1300,393],[1288,451],
    [1328,479],[1368,516],[1397,556],[1406,594],[1390,631],[1354,671],[1306,699],
    [1254,721],[1208,729],[1135,726],[1074,694],[1075,747],[1032,760],[851,768],
    [789,761],[784,951],[874,951],[882,1022],[570,1022],[579,951],[668,951],
    [660,762],[600,769],[407,757],[369,744],[371,695],[309,729],[250,730],
    [193,721],[136,696],[89,666],[59,630],[40,588],[44,555],[64,523],[101,496],
    [178,461],[227,449],[225,430],[224,363],[237,312],[256,274]]);
  function inside(x,y,poly){let hit=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const a=poly[i],b=poly[j];if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)hit=!hit;
  }return hit;}
  function objects(source,frames){
    const list=[];
    function add(id,kind,cx,base,w,h,extra={}){
      const p={id:'baratie-live-'+id,kind,cx,x:cx-w/2,y:base-h,w,h,base,tall:h>90,...extra};list.push(p);return p;
    }
    for(const p of source.props){
      const id=p.id.replace(/^baratie-/,''),cx=p.x+p.w/2;
      const extra={sourceId:p.id,ground:p.ground,feet:p.feet};
      if(id==='restaurant-house')add(id,'restaurant',1536,p.base,1960,448,extra);
      else if(id==='fish-head')add(id,'fishHead',265,p.base,465,430,extra);
      else if(id==='fish-tail')add(id,'fishTail',2835,p.base,420,535,extra);
      else if(id==='galley-back-wall')add(id,'galleyWall',2100,p.base,805,220,extra);
      else if(id.startsWith('dining-table-'))add(id,'diningTable',cx,p.base,208,174,extra);
      else if(id==='galley-range')add(id,'range',cx,p.base,352,238,extra);
      else if(id==='galley-side-counter')add(id,'sink',cx,p.base,157,160,extra);
      else if(id==='galley-prep-table')add(id,'prepCounter',cx,p.base,126,111,extra);
      else if(id.endsWith('barrels-crates'))add(id,'barrels',cx,p.base,145,156,extra);
      else if(id.endsWith('mooring-post'))add(id,'lamp',p.ground.x+p.ground.w/2,p.base,100,251,extra);
      else if(id.startsWith('landing-')||id.startsWith('gangway-'))add(id,'bollard',cx,p.base,p.w,Math.max(p.h,66),extra);
      else if(id==='dining-bench')add(id,'bench',cx,p.base,p.w,p.h,extra);
      else{
        const height=id.startsWith('foredeck-')?65:98;
        add(id,'wall',cx,p.base,p.w,p.h,{...extra,wallHeight:height,rail:id.startsWith('foredeck-')});
      }
    }
    // Rigging is independently anchored; only the fabric moves.
    for(const [i,x]of [775,1530,2290].entries()){
      add('mast-'+i,'mast',x,505,153,493,{base:490});
      add('sail-'+i,'sail',x,225,245,i===1?205:184,{base:491,cloth:'top',amplitude:3.3});
      add('pennant-'+i,'pennant',x+66,47,125,46,{base:492,cloth:'left',amplitude:4});
    }
    for(const [i,x]of [1000,2030].entries())add('chimney-'+i,'chimney',x,238,55,116,{base:522});
    // Decorations occupy furniture, wall bases or water, never a new walk obstacle.
    add('wine-cabinet','wineCabinet',897,699,182,172,{base:718});
    add('galley-herbs','herbs',2315,673,88,72,{base:751,foliage:true});
    add('dining-herbs','herbs',665,695,84,70,{base:716,foliage:true});
    add('service-tray','servingCart',1465,590,85,78,{base:595});
    add('galley-provisions','provisions',2422,922,100,72,{base:997});
    add('starboard-net','fishing',2850,1170,115,136,{base:1188});
    add('port-anchor','anchor',305,1012,100,124,{base:1048});
    add('stern-life-ring','lifeRing',2755,1005,72,105,{base:1010});
    add('dining-entry','arch',1081,1118,350,176,{base:1144,overhead:true});
    add('galley-entry','arch',2052,1122,230,162,{base:1145,overhead:true});
    for(const [id,x,y,w,h,rotation]of [['supply',1160,1880,156,196,-.19],['guest',1910,1915,150,190,.14],['fisher',2800,1760,128,164,.24]])
      add('boat-'+id,'dinghy',x,y,w,h,{water:true,rotation});
    add('floating-ring','lifeRing',1015,2050,56,79,{water:true,rotation:.08});
    for(const p of list){
      if(p.kind==='wall'){
        const minY=Math.min(...p.feet.map(r=>r.y))-p.wallHeight;
        p.y=Math.min(p.y,minY);p.h=p.base-p.y;
      }
      p.seed=list.indexOf(p);
    }
    return list;
  }
  root.MareBaratieLivingData={version:1,width:3072,height:2304,hull,inside,objects};
  if(typeof module!=='undefined')module.exports=root.MareBaratieLivingData;
})(globalThis);
