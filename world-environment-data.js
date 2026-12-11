/* Authored atmosphere only. These profiles never own navigation, saves or actors. */
'use strict';
((root)=>{
  const common={outdoor:true,daylight:1,night:.53,cycle:1,sun:.037,cloud:.36,rain:.16,wind:1,tint:'#fff0cf'};
  const define=(id,values)=>Object.freeze({id,...common,...values});
  const profiles={
    coast:define('coast',{cloud:.34,rain:.13}),
    village:define('village',{cloud:.3,rain:.12,wind:.85}),
    forest:define('forest',{cloud:.42,rain:.2,night:.56,wind:.72}),
    port:define('port',{cloud:.38,rain:.17,wind:1.12}),
    stormPort:define('stormPort',{daylight:.89,night:.57,cloud:.67,rain:.9,sun:.016,wind:1.22,tint:'#d8e5ec'}),
    desert:define('desert',{daylight:1,night:.59,cloud:.16,rain:0,wind:1.15,sun:.055,tint:'#ffe8b4'}),
    sky:define('sky',{night:.78,cycle:.4,cloud:.24,rain:0,wind:1.1,sun:.032,tint:'#eef8ff'}),
    eternalDay:define('eternalDay',{night:.96,cycle:0,cloud:.25,rain:0,wind:1.15,sun:.027,tint:'#eef8ff'}),
    haunted:define('haunted',{daylight:.68,night:.55,cycle:.45,cloud:.56,rain:.52,wind:.57,sun:0,tint:'#cbd6e6'}),
    groves:define('groves',{daylight:.96,night:.61,cloud:.38,rain:.11,wind:.64,tint:'#ecf4d2'}),
    fortress:define('fortress',{daylight:.93,night:.62,cloud:.4,rain:.24,wind:1.18,tint:'#e4edf2'}),
    arena:define('arena',{night:.73,cloud:.24,rain:0,wind:.85,sun:.03}),
    ruins:define('ruins',{daylight:.83,night:.6,cloud:.3,rain:.07,wind:.7,sun:.018,tint:'#ebd9bd'}),
    prison:define('prison',{outdoor:false,daylight:.65,night:.65,cycle:0,cloud:0,rain:0,wind:0,sun:0}),
    dungeon:define('dungeon',{outdoor:false,daylight:.75,night:.75,cycle:0,cloud:0,rain:0,wind:0,sun:0}),
    unknown:define('unknown',{outdoor:false,daylight:1,night:1,cycle:0,cloud:0,rain:0,wind:0,sun:0})
  };
  const names={lobby:'port',hunt:'forest',dawn:'village',beach:'village',conchas:'port',swamp:'port',orange:'port','orange-town':'port',rare:'forest','animais-raros':'forest',syrup:'forest',baratie:'coast',arlong:'coast',loguetown:'stormPort',alabasta:'desert','alabasta-desert':'desert',embers:'ruins','impel-down':'prison','quest-dungeons':'dungeon','santuario-poneglyphs':'dungeon','arena-espadachins':'arena','dressrosa-colosseum':'arena','kingdom-war-bastion':'coast','good-valley':'coast'};
  function profile(id){
    id=typeof id==='string'?id:'';
    if(names[id])return profiles[names[id]];
    if(/^alubarna(?:-0[1-5])?$/.test(id))return profiles.desert;
    if(/^skypiea(?:-0[1-4])?$/.test(id))return profiles.sky;
    if(/^enies-lobby(?:-0[1-5])?$/.test(id))return profiles.eternalDay;
    if(/^thriller-bark(?:-0[1-4])?$/.test(id))return profiles.haunted;
    if(/^sabaody(?:-0[1-4])?$/.test(id))return profiles.groves;
    if(/^marineford(?:-0[1-6])?$/.test(id))return profiles.fortress;
    return profiles.unknown;
  }
  function polygon(value){
    if(value&&Number.isFinite(value.x)&&Number.isFinite(value.y)&&value.w>0&&value.h>0)return[[value.x,value.y],[value.x+value.w,value.y],[value.x+value.w,value.y+value.h],[value.x,value.y+value.h]];
    if(!Array.isArray(value))return null;
    const points=value.map(p=>Array.isArray(p)?[p[0],p[1]]:[p?.x,p?.y]);
    return points.length>=3&&points.every(p=>p.every(Number.isFinite))?points:null;
  }
  function inside(x,y,shape){
    let yes=false;
    for(let i=0,j=shape.length-1;i<shape.length;j=i++){
      const a=shape[i],b=shape[j];
      if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])yes=!yes;
    }
    return yes;
  }
  const geometryCache=new WeakMap();
  function geometry(map){
    if(!map||typeof map!=='object')return{profile:profiles.unknown,covered:[],sky:false};
    if(geometryCache.has(map))return geometryCache.get(map);
    const p=profile(map.id),covered=[];let sky=p.outdoor,ready=true;
    for(const item of map.environment?.coveredAreas||map.coveredAreas||[]){const shape=polygon(item);if(shape)covered.push(shape);}
    if(map.id==='baratie'){
      // These exact cutaway rooms are also the live map's navigation polygons.
      const rooms=root.MareBaratieLayout?.source?.walkableAreas||root.MareMapExportData?.baratie?.walkableAreas;
      if(rooms?.[1]&&rooms?.[2])for(const room of [rooms[1],rooms[2]]){const shape=polygon(room);if(shape)covered.push(shape);}
      else{sky=false;ready=false;} // Retry optional geometry without leaking weather indoors.
    }
    const result={profile:p,covered,sky};if(ready)geometryCache.set(map,result);return result;
  }
  function openSky(map,x,y,g=geometry(map)){
    return g.sky&&Number.isFinite(x)&&Number.isFinite(y)&&x>=0&&y>=0&&x<=map.width&&y<=map.height&&!g.covered.some(p=>inside(x,y,p));
  }
  const waterCache=new WeakMap();
  function waterMask(map){
    if(waterCache.has(map))return waterCache.get(map);
    let predicate=null;
    const modular=root[{dawn:'DawnMap',conchas:'ConchasMap',orange:'OrangeMap',rare:'RareMap'}[map.id]];
    if(modular?.land){
      const land=polygon(modular.land),pier=polygon(modular.pier);
      if(land)predicate=(x,y)=>!inside(x,y,land)&&(!pier||!inside(x,y,pier));
    }else if(map.id==='baratie'&&root.MareBaratieLivingData?.hull){
      const hull=polygon(root.MareBaratieLivingData.hull);if(hull)predicate=(x,y)=>!inside(x,y,hull);
    }else if(map.id==='good-valley'&&root.MareGoodValleyData?.layout?.land){
      const land=polygon(root.MareGoodValleyData.layout.land);if(land)predicate=(x,y)=>!inside(x,y,land);
    }else{
      const source=root.MareMapExportData?.[map.id]||(/^marineford-/.test(map.id)?root.MareMarinefordLayout?.source:null);
      const terrain=map.id==='syrup'?root.MareSyrupModularTerrain:map.id==='arlong'?root.MareArlongParkTerrain:/^marineford(?:-0[1-6])?$/.test(map.id)?root.MareMarinefordLivingTerrain:map.id==='lobby'?root.MareLobbyHarborTerrain:null;
      if(source&&terrain?.geometry){
        const shape=terrain.geometry(source);
        if(typeof shape.waterAt==='function')predicate=shape.waterAt;
        else if(Array.isArray(shape.land)){
          const land=shape.land.map(polygon).filter(Boolean),docks=(shape.docks||[]).map(polygon).filter(Boolean);
          predicate=(x,y)=>!land.some(p=>inside(x,y,p))&&!docks.some(p=>inside(x,y,p));
        }
      }
    }
    // Absence of a mask is not water. Keep it retryable while map modules load.
    if(predicate)waterCache.set(map,predicate);return predicate;
  }
  function waterAt(map,x,y){
    if(!map||![x,y,map.width,map.height].every(Number.isFinite)||x<0||y<0||x>=map.width||y>=map.height)return false;
    const predicate=waterMask(map);return predicate?!!predicate(x,y):false;
  }
  function objects(map){
    const id=map.id;
    if(map.environment?.lights)return null;
    if(['dawn','conchas','orange','rare'].includes(id))return root[{dawn:'DawnMap',conchas:'ConchasMap',orange:'OrangeMap',rare:'RareMap'}[id]]?.objects||[];
    const renderer=id==='lobby'?root.MareLobbyHarbor:id==='baratie'?root.MareBaratieLiving:id==='impel-down'?root.MareImpelLiving:id==='syrup'?root.MareSyrupModular:id==='good-valley'?root.MareGoodValley:root.MareMarinefordLiving?.has(id)?root.MareMarinefordLiving:root.MareSabaodyLiving?.has(id)?root.MareSabaodyLiving:root.MareThrillerLiving?.has(id)?root.MareThrillerLiving:null;
    return renderer?.props?.()||map.props||[];
  }
  function lights(map){
    if(Array.isArray(map.environment?.lights))return map.environment.lights.filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)).slice(0,48).map(p=>({x:p.x,y:p.y,radius:Math.max(24,Math.min(120,p.radius||60))}));
    const result=[];
    for(const p of objects(map)||[]){
      if(!/^(?:lamp|lantern|brazier|torch|streetLamp|prisonLantern)$/i.test(p.kind||''))continue;
      if(![p.x,p.y,p.w,p.h].every(Number.isFinite))continue;
      result.push({x:p.x+p.w*(p.kind==='lamp'?.75:.5),y:p.y+p.h*.3,radius:Math.min(100,Math.max(40,p.h*.8))});
      if(result.length===48)break;
    }
    return result;
  }
  const api={profile,geometry,openSky,waterAt,lights};root.MareWorldEnvironmentData=api;
  if(typeof module!=='undefined')module.exports=api;
})(globalThis);
