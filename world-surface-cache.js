/* Immutable scene surfaces and bounded, shared atlas decoding. No PNG round trip. */
'use strict';
((root)=>{
  async function freeze(surface,{releaseSource=false}={}){
    if(typeof root.createImageBitmap!=='function')return surface;
    try{
      const image=await root.createImageBitmap(surface);
      // A canvas fallback is the drawable itself. Never resize it on failure.
      if(releaseSource&&image!==surface&&typeof surface.getContext==='function'){
        surface.width=1;surface.height=1;
      }
      return image;
    }catch{return surface;}
  }

  function create({maxBytes=32*1024*1024}={}){
    const budget=Number.isFinite(maxBytes)?Math.max(0,maxBytes):32*1024*1024;
    const entries=new Map();let bytes=0;
    function trim(){
      for(const [url,entry]of entries){
        if(bytes<=budget)break;
        if(!entry.image)continue;
        entries.delete(url);bytes-=entry.bytes;
        // Other prepared maps can still hold this image. Eviction drops only our
        // reference; closing or resizing the drawable would corrupt those maps.
      }
    }
    function load(source){
      const url=String(source),found=entries.get(url);
      if(found){entries.delete(url);entries.set(url,found);return found.promise;}
      const image=new root.Image(),entry={image:null,bytes:0,promise:null};
      let resolve,reject,settled=false;
      entry.promise=new Promise((yes,no)=>{resolve=yes;reject=no;});
      entries.set(url,entry);
      const fail=error=>{
        if(settled)return;settled=true;
        entries.delete(url);image.onload=null;image.onerror=null;
        reject(error instanceof Error?error:new Error('Não foi possível carregar '+url));
      };
      const complete=()=>{
        if(settled)return;settled=true;image.onload=null;image.onerror=null;
        entry.image=image;entry.bytes=(image.naturalWidth||image.width)*(image.naturalHeight||image.height)*4;
        bytes+=entry.bytes;trim();resolve(image);
      };
      const decodes=typeof image.decode==='function';
      image.onload=()=>{if(!decodes)complete();};
      image.onerror=fail;image.decoding='async';
      try{
        image.src=url;
        if(decodes)image.decode().then(complete,fail);
      }catch(error){fail(error);}
      return entry.promise;
    }
    return {load,stats:()=>({entries:entries.size,bytes,maxBytes:budget})};
  }
  const api={...create(),freeze,create};
  root.MareWorldSurfaceCache=api;
  if(typeof module!=='undefined')module.exports=api;
})(globalThis);
