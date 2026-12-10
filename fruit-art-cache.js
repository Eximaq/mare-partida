'use strict';
// Shared decoded fruit sheets. A failed request can recover without reloading
// the game; drawing may request one retry only after its bounded backoff.
((root)=>{
 const entries=new Map(),clock=()=>root.performance?.now?.()??Date.now();
 function entry(url){
  if(!url||typeof root.Image!=='function')return null;
  let value=entries.get(url);
  if(value&&(!value.failed||clock()<value.retryAt))return value;
  const image=new root.Image(),attempt=(value?.attempt||0)+1;
  value={image,attempt,failed:false,retryAt:Infinity,promise:null};entries.set(url,value);
  value.promise=new Promise(resolve=>{
   let settled=false;
   const done=ok=>{if(settled)return;settled=true;value.failed=!ok||!image.naturalWidth;
    if(value.failed)value.retryAt=clock()+Math.min(8000,1000*2**Math.min(3,attempt-1));
    resolve(!value.failed);};
   image.onload=()=>done(true);image.onerror=()=>done(false);image.src=url;
   if(image.decode)image.decode().then(()=>done(true),()=>{if(image.complete&&!image.naturalWidth)done(false);});
   if(image.complete&&image.naturalWidth)done(true);
  });
  return value;
 }
 const api={image:url=>entry(url)?.image??null,preload:url=>entry(url)?.promise??Promise.resolve(false)};
 root.MareFruitArtCache=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
