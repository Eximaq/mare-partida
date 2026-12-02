/* Navigation for the vertical Enies Lobby review. It consumes the game's physical map and never writes a save. */
'use strict';
((root)=>{
  const clamp=(n,low,high)=>Math.max(low,Math.min(high,n));
  function create(worlds,Navigation,initial='enies-lobby-01'){
    if(!worlds[initial])throw new Error('Instância de Enies Lobby não encontrada.');
    let active=worlds[initial],map=active.map;
    const navigators=new Map();
    let navigation=new Navigation(map,16);navigators.set(initial,navigation);
    const hero={...map.spawn,walking:false,direction:'front'};
    const state={ready:false,error:null,time:0,ambient:true,zoom:1,overview:false,paused:false,route:[],destination:null,encounter:initial};
    const camera={x:0,y:0,width:1366,height:768,zoom:1};
    const viewport={width:1366,height:768};
    function cameraUpdate(dt=0,snap=false){
      if(state.overview){
        const zoom=Math.min(viewport.width/map.width,viewport.height/map.height);
        Object.assign(camera,{zoom,width:viewport.width/zoom,height:viewport.height/zoom});
        camera.x=(map.width-camera.width)/2;camera.y=(map.height-camera.height)/2;return;
      }
      camera.zoom=state.zoom;camera.width=viewport.width/state.zoom;camera.height=viewport.height/state.zoom;
      const x=camera.width>=map.width?(map.width-camera.width)/2:clamp(hero.x-camera.width/2,0,map.width-camera.width);
      const y=camera.height>=map.height?(map.height-camera.height)/2:clamp(hero.y-camera.height*.58,0,map.height-camera.height);
      const mix=snap?1:1-Math.exp(-10*Math.max(0,dt));camera.x+=(x-camera.x)*mix;camera.y+=(y-camera.y)*mix;
    }
    function resize(width,height){
      if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)return;
      viewport.width=width;viewport.height=height;cameraUpdate(0,true);
    }
    function setZoom(value){
      if(!Number.isFinite(value))return state.zoom;
      state.zoom=clamp(Math.round(value*20)/20,.9,1.1);state.overview=false;cameraUpdate(0,true);return state.zoom;
    }
    function overview(value=!state.overview){state.overview=!!value;cameraUpdate(0,true);return state.overview;}
    function reset(){
      const start=navigation.walkable(map.spawn.x,map.spawn.y)?map.spawn:navigation.nearest(map.spawn);
      if(!start)throw new Error('O ponto de chegada não está acessível.');
      Object.assign(hero,start,{walking:false,direction:'front'});state.route=[];state.destination=null;state.overview=false;cameraUpdate(0,true);return true;
    }
    function setEncounter(id){
      if(!worlds[id])return false;
      const next=worlds[id];let nav=navigators.get(id);
      if(!nav){nav=new Navigation(next.map,16);navigators.set(id,nav);}
      const position=nav.walkable(hero.x,hero.y)?{x:hero.x,y:hero.y}:nav.nearest(hero);
      if(!position)return false;
      active=next;map=next.map;navigation=nav;state.encounter=id;state.route=[];state.destination=null;Object.assign(hero,position);cameraUpdate(0,true);return true;
    }
    function goTo(x,y){
      if(typeof x==='object'&&x!==null){y=x.y;x=x.x;}
      if(!Number.isFinite(x)||!Number.isFinite(y))return{ok:false,reason:'invalid-position'};
      const route=navigation.path(hero,{x,y});
      if(!route.length)return{ok:false,reason:'no-path'};
      state.route=route;state.destination={...route.at(-1)};state.overview=false;cameraUpdate(0,true);
      return{ok:true,target:{...state.destination},steps:route.length};
    }
    function advance(seconds,input={x:0,y:0}){
      const dt=Number.isFinite(seconds)?clamp(seconds,0,.1):0;state.time+=dt;
      const before={x:hero.x,y:hero.y};
      const x=Number.isFinite(input.x)?input.x:0,y=Number.isFinite(input.y)?input.y:0;
      const magnitude=Math.hypot(x,y);
      if(magnitude){
        state.route=[];state.destination=null;state.overview=false;
        navigation.move(hero,x/magnitude*210*dt,y/magnitude*210*dt);
      }else if(state.route.length){
        navigation.follow(hero,state.route,210,dt);if(!state.route.length)state.destination=null;
      }
      const dx=hero.x-before.x,dy=hero.y-before.y;hero.walking=Math.hypot(dx,dy)>.01;
      if(hero.walking)hero.direction=Math.abs(dx)>Math.abs(dy)?(dx<0?'left':'right'):(dy<0?'back':'front');
      cameraUpdate(dt);return{...hero};
    }
    reset();return{get map(){return map;},get encounter(){return active.spec;},get navigation(){return navigation;},hero,state,camera,viewport,resize,setZoom,overview,reset,goTo,advance,cameraUpdate,setEncounter};
  }
  root.EniesPreviewController={create};
  if(typeof module!=='undefined')module.exports=root.EniesPreviewController;
})(globalThis);
