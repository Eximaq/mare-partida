/* Same-origin native PNG archives: SHA256+CRC checked; no third-party runtime dependency. */
(function(root){
'use strict';
const maxResidentBytes=96*1024*1024;
const maxArchives=96;
const hash=async bytes=>Array.from(new Uint8Array(await root.crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
async function fetchArchive(url){
 const response=await fetch(url);
 if(!response.ok)throw Error('HD archive HTTP '+response.status);
 return new Uint8Array(await response.arrayBuffer());
}
async function decodePNG(bytes){
 const url=URL.createObjectURL(new Blob([bytes],{type:'image/png'}));
 try{const image=new Image();image.src=url;await image.decode();return image;}
 finally{URL.revokeObjectURL(url);}
}
function archiveCache(fetchBytes){
 const entries=new Map(),pending=new Map();
 let residentBytes=0;
 function trim(){
  while(residentBytes>maxResidentBytes||entries.size>maxArchives){
   const [key,entry]=entries.entries().next().value;
   entries.delete(key);
   residentBytes-=entry.bytes;
  }
 }
 function acquire(url,spec,key){
  const cached=entries.get(key);
  if(cached){
   entries.delete(key);entries.set(key,cached);
   return Promise.resolve(cached);
  }
  if(!pending.has(key)){
   const task=(async()=>{
    const bytes=await fetchBytes(url);
    if(bytes.length!==spec.bytes)throw Error('HD archive size mismatch');
    const archive=await root.MareReworkZip.loadArchive(bytes,spec.sha256);
    const entry={archive,bytes:bytes.length,retained:new Set()};
    entries.set(key,entry);residentBytes+=entry.bytes;trim();
    return entry;
   })().finally(()=>pending.delete(key));
   pending.set(key,task);
  }
  return pending.get(key);
 }
 async function read(url,spec,source){
  const key=JSON.stringify([url,spec.sha256,spec.bytes]);
  const entry=await acquire(url,spec,key);
  if(entries.get(key)===entry&&!entry.retained.has(source.path)){
   // The ZIP reader memoizes extracted PNG data while this archive is held.
   entry.retained.add(source.path);entry.bytes+=source.bytes;residentBytes+=source.bytes;trim();
  }
  return entry.archive.read(source.path);
 }
 return {read,snapshot:()=>({archives:entries.size,pending:pending.size,residentBytes})};
}
const sharedArchives=archiveCache(fetchArchive);
// PNGs are immutable source images. Share their validated decode between the
// world, portraits and peers; each compositor still owns its painted canvases.
const decodedImages=new Map(),pendingImages=new Map();
const maxDecodedBytes=24*1024*1024;
let decodedBytes=0;
function sharedImage(key,load){
 const cached=decodedImages.get(key);
 if(cached){decodedImages.delete(key);decodedImages.set(key,cached);return Promise.resolve(cached.image);}
 if(!pendingImages.has(key)){
  const task=Promise.resolve().then(load).then(image=>{
   const bytes=(image.naturalWidth||image.width)*(image.naturalHeight||image.height)*4;
   if(Number.isSafeInteger(bytes)&&bytes>0&&bytes<=maxDecodedBytes){
    decodedImages.set(key,{image,bytes});decodedBytes+=bytes;
    while(decodedBytes>maxDecodedBytes||decodedImages.size>128){
     const [oldest,entry]=decodedImages.entries().next().value;
     decodedImages.delete(oldest);decodedBytes-=entry.bytes;
    }
   }
   return image;
  }).finally(()=>pendingImages.delete(key));
  pendingImages.set(key,task);
 }
 return pendingImages.get(key);
}
function create(index,{baseURL=root.location?.href,prefix='tools/rework-base-hd/archives/',fetchBytes=fetchArchive,decode=decodePNG}={}){
 if(index?.schema!=='hd-source-archives-v1')throw Error('Invalid HD archive index');
 const cache=fetchBytes===fetchArchive?sharedArchives:archiveCache(fetchBytes);
 const archives=new Map(index.archives.map(a=>[a.file,a]));
 async function load(path){
  const sha=/\/([a-f0-9]{64})\.png$/.exec(path)?.[1],source=index.sources[sha];
  if(!source||!Number.isSafeInteger(source.bytes)||source.bytes<1)throw Error('Unknown HD source');
  const spec=archives.get(source.archive);
  if(!spec||!/^[a-zA-Z0-9_-]+\.zip$/.test(spec.file)||source.path!==sha+'.png')throw Error('Invalid HD archive path');
  const url=new URL(prefix+spec.file,baseURL).href;
  const load=async()=>{
   const bytes=await cache.read(url,spec,source);
   if(bytes.length!==source.bytes||await hash(bytes)!==sha)throw Error('HD PNG integrity mismatch');
   return decode(bytes);
  };
  // Custom loaders/decoders remain isolated for workbenches and verification.
  return fetchBytes===fetchArchive&&decode===decodePNG
   ?sharedImage(JSON.stringify([url,spec.sha256,spec.bytes,sha,source.bytes]),load):load();
 }
 return {load,snapshot:()=>({...cache.snapshot(),origin:'same-origin',integrity:'SHA256+CRC+PNG-SHA256'})};
}
const api={create};root.MareReworkHDAssets=api;
if(typeof module!=='undefined')module.exports=api;
})(globalThis);
