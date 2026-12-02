'use strict';
/* Inspection state only. All routes and collisions belong to MareWorld. */
((root)=>{
  const ids=Object.freeze(['sabaody-01','sabaody-02','sabaody-03','sabaody-04']);
  function createPreview(world,archipelago,initial=ids[0]){
    if(!world?.Navigation||!archipelago?.worlds)throw new Error('Os contratos de Sabaody não carregaram.');
    const state={id:null,viewpoint:'arrival',route:[],destination:null,lastRouteResult:null};
    const hero={x:0,y:0,dir:'south',walking:false},navigations=new Map();
    let map=null,spec=null,navigation=null;
    function stop(){state.route=[];state.destination=null;hero.walking=false;}
    function place(point,viewpoint){
      hero.x=point.x;hero.y=point.y;hero.dir='south';stop();
      state.viewpoint=viewpoint;state.lastRouteResult=null;
    }
    function select(id){
      if(!ids.includes(id))return false;
      const contract=archipelago.worlds[id],next=world.maps[id];
      if(!contract||!next)throw new Error('Instância indisponível: '+id);
      let nextNavigation=navigations.get(id);
      if(!nextNavigation){nextNavigation=new world.Navigation(next,16);navigations.set(id,nextNavigation);}
      if(!nextNavigation.walkable(next.spawn.x,next.spawn.y))throw new Error('A chegada da instância não está acessível: '+id);
      map=next;spec=contract.spec;navigation=nextNavigation;state.id=id;place(next.spawn,'arrival');return true;
    }
    function visit(id='arrival'){
      const requested=id==='arrival'?map.spawn:map.navigationGoals.find(point=>point.id===id);
      if(!requested)return false;
      const point=navigation.walkable(requested.x,requested.y)?requested:navigation.nearest(requested);
      if(!point)return false;
      place(point,id);return true;
    }
    function goTo(x,y){
      const requested=typeof x==='object'&&x?{x:Number(x.x),y:Number(x.y)}:{x:Number(x),y:Number(y)};
      if(!Number.isFinite(requested.x)||!Number.isFinite(requested.y))return {ok:false,reason:'unavailable'};
      const route=navigation.path(hero,requested);
      if(!route.length){state.lastRouteResult={ok:false,requested,reason:'no-path'};return state.lastRouteResult;}
      state.route=route;state.destination={...route[route.length-1]};state.viewpoint='custom';
      state.lastRouteResult={ok:true,requested,target:{...state.destination},steps:route.length};return state.lastRouteResult;
    }
    if(!select(initial))throw new Error('Instância inválida: '+initial);
    return {ids,state,hero,select,visit,goTo,stop,get map(){return map;},get spec(){return spec;},get navigation(){return navigation;}};
  }
  root.MareSabaodyPreviewState=createPreview;
  if(typeof module!=='undefined')module.exports=createPreview;
})(globalThis);
