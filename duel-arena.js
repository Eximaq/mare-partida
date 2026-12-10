(function(root){
 'use strict';
 let renderer=null,flight=null,status='idle';
 function prepare(){
  if(flight)return flight;status='loading';
  return flight=root.MareDressrosaColosseum.load().then(bundle=>{renderer=bundle.createRenderer();return renderer.prepare();}).then(()=>{status='ready';return renderer;}).catch(error=>{status='failed';flight=null;throw error;});
 }
 root.MareDuelArena={prepare,state:()=>status,ground:(...args)=>renderer?.ground(...args),props:()=>renderer?.props?.()||[],prop:(...args)=>renderer?.prop?.(...args),foreground:(...args)=>renderer?.foreground?.(...args)};
})(globalThis);
