/* Enies Lobby: original presentation only. Authoritative geometry stays read-only. */
'use strict';
((root)=>{
  const width=3072,height=4736,cell=16;
  const types={ponte_vertical:'bridge',ponte_horizontal:'bridge',portoes_justica:'justiceGates',torre_justica:'justiceTower',tribunal:'courthouse',portao_interno:'innerGate',portao_principal:'mainGate',casa_terracota:'villa',sobrado_terracota:'archive',torre_vigia:'watchtower',arvore_patio:'tree',arbusto:'hedge',grade_horizontal:'railHorizontal',grade_vertical:'railVertical',bandeira_governo:'flagpole',poste_luz:'lamp',canhao:'cannon',barricada_caixotes:'crates',barris:'barrels',posto_den_den_mushi:'communication',alavanca_ponte:'winch',placa_enies_lobby:'sign',rocha_costeira:'rock'};
  const inRect=(x,y,r)=>x>=r.x&&x<=r.x+r.w&&y>=r.y&&y<=r.y+r.h;
  function objects(source){
    const list=[];
    const add=(id,kind,x,y,w,h,base,extra={})=>{const p={id:'enies-live-'+id,kind,x,y,w,h,base,cx:x+w/2,tall:h>90,...extra};list.push(p);return p;};
    for(const p of source.props){
      const type=p.id.replace(/^enies-v2-/,'').replace(/-\d+$/,''),kind=types[type];
      if(!kind)throw new Error('Objeto de Enies sem apresentação: '+p.id);
      const extra={sourceId:p.id,ground:p.ground,feet:p.feet};
      if(kind==='bridge'){
        add(p.id,kind,p.x,p.y,p.w,p.h,p.base,{...extra,floor:true,tall:false,vertical:type==='ponte_vertical'});
        p.feet.forEach((f,i)=>add(p.id+'-rail-'+i,'bridgeRail',f.x,f.y-38,f.w,f.h+38,f.y+f.h,{ground:f,vertical:type==='ponte_vertical',tall:false}));
      }else if(kind==='flagpole'){
        const x=p.ground.x+p.ground.w/2,h=p.h;
        add(p.id,kind,x-25,p.base-h,50,h,p.base,extra);
        add(p.id+'-cloth','flag',x+2,p.base-h+12,105,h*.35,p.base+.1,{cloth:'left',amplitude:4.2,tall:false});
      }else if(kind==='lamp'){
        add(p.id,kind,p.ground.x+p.ground.w/2-26,p.base-p.h,52,p.h,p.base,extra);
      }else{
        add(p.id,kind,p.x,p.base-p.h,p.w,p.h,p.base,{...extra,foliage:kind==='tree'||kind==='hedge',overhead:['courthouse','innerGate','mainGate'].includes(kind)});
      }
    }
    // Banners belong to their own facades; their mounting bars never move.
    for(const [i,x,y,w,h,base]of [[0,1272,2545,49,149,2803.2],[1,1757,2545,49,149,2803.2],[2,1398,1727,43,126,2018.2],[3,1632,1727,43,126,2018.2]])
      add('facade-banner-'+i,'banner',x,y,w,h,base,{cloth:'top',amplitude:2.5,tall:false});
    add('tower-mast','flagpole',1512,1265,42,120,2018.3,{tall:false});
    add('tower-colours','flag',1534,1274,118,74,2018.4,{cloth:'left',amplitude:4,tall:false});
    // Planters sit on already occupied building bases, never in a combat lane.
    for(const [i,x,y,base]of [[0,440,2998,3032],[1,2572,2992,3026],[2,1298,3516,3564],[3,1780,3486,3533]])
      add('planter-'+i,'planter',x,y,76,49,base,{foliage:true,tall:false});
    // Carved arches support the two side bridges below the level of their deck.
    for(const [i,x]of [546,1985].entries())add('bridge-support-'+i,'bridgeArch',x,1928,530,150,1759,{tall:false,underBridge:true});
    for(let i=0;i<list.length;i++)list[i].seed=i;
    return list;
  }
  function contours(mask,cols,rows){
    const edges=new Map(),has=(x,y)=>x>=0&&y>=0&&x<cols&&y<rows&&mask[y*cols+x];
    function edge(ax,ay,bx,by){const key=ax+','+ay,a=edges.get(key)||[];a.push([bx,by]);edges.set(key,a);}
    for(let y=0;y<rows;y++)for(let x=0;x<cols;x++)if(has(x,y)){
      if(!has(x,y-1))edge(x,y,x+1,y);if(!has(x+1,y))edge(x+1,y,x+1,y+1);
      if(!has(x,y+1))edge(x+1,y+1,x,y+1);if(!has(x-1,y))edge(x,y+1,x,y);
    }
    const result=[];
    while(edges.size){
      const start=edges.keys().next().value,points=[],initial=start.split(',').map(Number);let point=initial;
      for(let guard=0;guard<cols*rows*4;guard++){
        points.push({x:point[0]*cell,y:point[1]*cell});const key=point.join(','),options=edges.get(key);if(!options)break;
        point=options.pop();if(!options.length)edges.delete(key);if(point[0]===initial[0]&&point[1]===initial[1])break;
      }
      // Remove collinear points. Rendering retains the exact support boundary.
      result.push(points.filter((p,i)=>{const a=points[(i+points.length-1)%points.length],b=points[(i+1)%points.length];return (p.x-a.x)*(b.y-p.y)!==(p.y-a.y)*(b.x-p.x);}));
    }
    // Fit the visual rim within 12px of the 16px navigation grid. The authored
    // support includes a full cell of margin, leaving every walking cell dry.
    function simplify(points){
      if(points.length<3)return points;const a=points[0],b=points[points.length-1],dx=b.x-a.x,dy=b.y-a.y,length=dx*dx+dy*dy;let far=0,index=0;
      for(let i=1;i<points.length-1;i++){const p=points[i],u=length?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/length)):0,d=(p.x-a.x-u*dx)**2+(p.y-a.y-u*dy)**2;if(d>far){far=d;index=i;}}
      if(far<=144)return[a,b];const left=simplify(points.slice(0,index+1)),right=simplify(points.slice(index));return left.slice(0,-1).concat(right);
    }
    return result.filter(p=>p.length>2).map(p=>simplify(p.concat(p[0])).slice(0,-1));
  }
  function geometry(source){
    const cols=width/cell,rows=height/cell,mask=new Uint8Array(cols*rows),base=new Uint8Array(cols*rows);
    const bridges=source.props.filter(p=>/ponte_(vertical|horizontal)/.test(p.id)).map(p=>({...p.ground,id:p.id,vertical:p.w<p.h}));
    for(let y=0;y<rows;y++)for(let x=0;x<cols;x++)if(source.rows[y]?.[x]==='g')base[y*cols+x]=1;
    // One small stone border around approved floor cells supports walls and trees.
    for(let y=0;y<rows;y++)for(let x=0;x<cols;x++)if(base[y*cols+x])
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if(x+dx>=0&&x+dx<cols&&y+dy>=0&&y+dy<rows)mask[(y+dy)*cols+x+dx]=1;
    // The monumental doors have a fixed plinth below their non-walkable facade.
    for(let y=67;y<79;y++)for(let x=70;x<123;x++)mask[y*cols+x]=1;
    const land=new Uint8Array(mask);
    for(let y=0;y<rows;y++)for(let x=0;x<cols;x++)if(bridges.some(b=>inRect(x*cell+8,y*cell+8,b)))land[y*cols+x]=0;
    const landPolygons=contours(land,cols,rows),floorPolygons=contours(mask,cols,rows);
    function inside(x,y,polygons){let hit=false;for(const p of polygons)for(let i=0,j=p.length-1;i<p.length;j=i++){
      const a=p[i],b=p[j];if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)hit=!hit;
    }return hit;}
    const floorAt=(x,y)=>x>=0&&y>=0&&x<width&&y<height&&(inside(x,y,floorPolygons)||bridges.some(b=>inRect(x,y,b)));
    const abyss={x:1536,y:2290,rx:1450,ry:2030,depth:240};
    const inAbyss=(x,y)=>((x-abyss.x)/abyss.rx)**2+((y-abyss.y)/abyss.ry)**2<1;
    const falls=[];
    for(let i=0;i<320;i++){
      const a=i/320*Math.PI*2,ax=abyss.x+Math.cos(a)*abyss.rx,ay=abyss.y+Math.sin(a)*abyss.ry;
      const bx=abyss.x+Math.cos(a)*(abyss.rx-110),by=abyss.y+Math.sin(a)*(abyss.ry-185)+70;
      falls.push({ax,ay,bx,by,angle:a,seed:i});
    }
    return {land:landPolygons,floor:floorPolygons,bridges,floorAt,
      waterAt:(x,y)=>x>=0&&y>=0&&x<width&&y<height&&!floorAt(x,y)&&!inside(x,y-94,landPolygons)&&!inside(x,y-174,landPolygons),abyss,inAbyss,falls};
  }
  const api={version:1,width,height,cell,objects,geometry};root.MareEniesLivingData=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
