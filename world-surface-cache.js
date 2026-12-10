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

  // Only this layer owns these surfaces. Atlas images shared between maps never enter it.
  function tiles({width,height,size=512,capacity=12,make,pad=0}){
    const resident=new Map();
    function drop(key){
      const image=resident.get(key);
      resident.delete(key);
      if(typeof image.close==='function')image.close();
      else if(image.getContext){image.width=1;image.height=1;}
    }
    let pending=0,latest=null;
    function get(left,top){
      const key=top+':'+left;
      const image=resident.get(key)||make(left-pad,top-pad,Math.min(size,width-left)+2*pad,Math.min(size,height-top)+2*pad);
      resident.delete(key);resident.set(key,image);
      return image;
    }
    function warm(x,y,w,h){
      const left=Math.max(0,Math.floor(x/size)*size),top=Math.max(0,Math.floor(y/size)*size);
      const right=Math.min(width,x+w),bottom=Math.min(height,y+h);
      for(let j=top;j<bottom;j+=size)for(let i=left;i<right;i+=size)get(i,j);
      while(resident.size>capacity)drop(resident.keys().next().value);
    }
    function prime(deadline){
      pending=0;
      if(!latest||deadline.timeRemaining()<5||root.document?.hidden)return;
      const {x,y,w,h}=latest;
      const candidates=[];
      for(let top=Math.max(0,Math.floor((y-96)/size)*size);top<Math.min(height,y+h+96);top+=size){
        for(let left=Math.max(0,Math.floor((x-96)/size)*size);left<Math.min(width,x+w+96);left+=size){
          const key=top+':'+left;
          if(!resident.has(key))candidates.push([left,top]);
        }
      }
      if(!candidates.length)return;
      // Only displace a block outside the warm margin. Do one per idle callback.
      if(resident.size>=capacity){
        const stale=[...resident.keys()].find(key=>{
          const [t,l]=key.split(':').map(Number);
          return l+size<=x-96||t+size<=y-96||l>=x+w+96||t>=y+h+96;
        });
        if(stale===undefined)return;
        drop(stale);
      }
      get(...candidates[0]);
      if(candidates.length>1)pending=root.requestIdleCallback(prime);
    }
    function draw(c,x,y,w,h){
      if(root.requestIdleCallback&&(!latest||latest.x!==x||latest.y!==y||latest.w!==w||latest.h!==h)){
        latest={x,y,w,h};
        if(!pending)pending=root.requestIdleCallback(prime);
      }
      const right=Math.min(width,x+w),bottom=Math.min(height,y+h);
      const startX=Math.max(0,Math.floor(x/size)*size),startY=Math.max(0,Math.floor(y/size)*size);
      for(let top=startY;top<bottom;top+=size)for(let left=startX;left<right;left+=size){
        const image=get(left,top);
        const l=Math.max(x,left),t=Math.max(y,top),sw=Math.min(left+size,right)-l,sh=Math.min(top+size,bottom)-t;
        c.drawImage(image,l-left+pad,t-top+pad,sw,sh,l,t,sw,sh);
      }
      // A zoomed-out camera must never evict its own tiles on each frame.
      const visible=Math.ceil((right-startX)/size)*Math.ceil((bottom-startY)/size);
      while(resident.size>Math.max(capacity,visible))drop(resident.keys().next().value);
    }
    return {draw,warm,size:()=>resident.size,release(){
      if(pending)root.cancelIdleCallback?.(pending);
      pending=0;latest=null;
      for(const key of resident.keys())drop(key);
    }};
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
  const api={...create(),freeze,create,tiles};
  root.MareWorldSurfaceCache=api;
  if(typeof module!=='undefined')module.exports=api;
})(globalThis);
