/* Approved PR #422 environments, rendered as independent layers by the game.
 * The prototype hero, camera, input handlers and animation loop are not loaded. */
'use strict';
((root)=>{
  const base=typeof document==='undefined'?null:document.currentScript?.src;
  const definitions={dawn:['DawnMap','DawnWorld'],conchas:['ConchasMap','ConchasWorld'],orange:['OrangeMap','OrangeWorld'],rare:['RareMap','RareWorld']};
  const key=id=>id==='beach'?'dawn':id==='swamp'?'conchas':id;
  const renderers=new Map();
  function create(id){
    const [mapName,worldName]=definitions[id],data=root[mapName],world=root[worldName];
    const clock=root.MareAmbientMotion.createClock();
    let pending=null,status='loading',error=null,viewport=null,ambientTime=0,paused=false;
    const objects=(data?.objects||[]).map(source=>{
      const pivot=data.atlas[source.kind]?.pivotX??.5;
      const x=id==='rare'?source.x:source.x+source.w*(.5-(source.flip?1-pivot:pivot));
      return {...source,x,tall:source.tall??(source.h>56&&!source.vegetation),source};
    });
    function asset(url){
      // Conchas and Orange use byte-identical Dawn sheets. Share one URL/cache.
      const owner=/^assets\/dawn-/.test(url)?'dawn':id;
      const path='prototypes/maps/'+owner+'/'+url;
      return base?new URL(path,base).href:path;
    }
    function prepare(){
      if(pending)return pending;
      pending=(async()=>{
        if(!data||!world?.layers)throw new Error('Camadas modulares incompletas: '+id);
        await world.init({includeHero:false,resolveAsset:asset});
        // A single clock freezes all stages together, preserving the last pose.
        world.setWaterMotion?.(true);world.setAmbientMotion?.(true);
        status='ready';
      })().catch(e=>{status='failed';error=e.message;throw e;});return pending;
    }
    function time(seconds,reduced){
      paused=!!reduced||!!root.document?.hidden;
      ambientTime=clock.sample(seconds,paused);return ambientTime*1000;
    }
    function visible(p){return !viewport||p.x+p.w+160>=viewport.x&&p.x-160<=viewport.x+viewport.width&&p.base+160>=viewport.y&&p.y-160<=viewport.y+viewport.height;}
    function ground(ctx,camera,w,h,seconds=0,reduced=false){
      if(status!=='ready')return false;
      viewport={x:camera.x,y:camera.y,width:camera.width||w,height:camera.height||h};
      return world.layers.ground(ctx,viewport,time(seconds,reduced));
    }
    function prop(ctx,p,seconds=0,reduced=false){
      if(status!=='ready'||!visible(p))return false;
      world.layers.prop(ctx,p.source||p,time(seconds,reduced),viewport);return true;
    }
    function foreground(ctx,camera,w,h,seconds=0,reduced=false){
      if(status!=='ready')return false;
      world.layers.foreground(ctx,{x:camera.x,y:camera.y,width:camera.width||w,height:camera.height||h},time(seconds,reduced));return true;
    }
    return {prepare,state:()=>status,props:()=>objects,ground,prop,foreground,
      snapshot:()=>({id,status,error,objects:objects.length,ambientTime,paused})};
  }
  function get(id){id=key(id);if(!Object.hasOwn(definitions,id))return null;if(!renderers.has(id))renderers.set(id,create(id));return renderers.get(id);}
  const api={has:id=>Object.hasOwn(definitions,key(id)),get};
  root.MareEastBlueLiving=api;
  if(typeof module!=='undefined')module.exports=api;
})(globalThis);
