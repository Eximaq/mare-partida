/* Local, bounded cache of final approved world rasters. It never owns a save. */
(function(root){
'use strict';
const database='mare-native-world-frames-v1',storeName='poses',schema=1;
const maxEntries=24,maxBytes=12*1024*1024,maxRasterBytes=32*1024*1024,maxFrames=512;
const pending=new Map(),stats={reads:0,hits:0,misses:0,writes:0,failures:0,openTimeouts:0};
let opened=null,databaseState='unopened',writeTail=Promise.resolve();
const validKey=value=>typeof value==='string'&&/^wf1:[a-f0-9]{64}$/.test(value);
const dimension=n=>Number.isSafeInteger(n)&&n>0&&n<=4096;
const pair=value=>Array.isArray(value)&&value.length===2&&value.every(Number.isFinite);
const makeCanvas=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h});
const digest=async bytes=>Array.from(new Uint8Array(await root.crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
function getDatabase(){
 if(opened)return opened;
 databaseState='opening';
 opened=new Promise(resolve=>{
  let settled=false,request;
  const finish=db=>{
   // A busy first paint may delay IndexedDB events past the read deadline.
   // Keep that read bounded, then retain a late connection for background saves
   // and future reads instead of permanently memoizing a cache miss.
   if(db){databaseState='ready';if(settled){opened=Promise.resolve(db);return;}}
   if(settled)return;settled=true;clearTimeout(timer);resolve(db);
  };
  const timer=setTimeout(()=>{databaseState='timed-out';stats.openTimeouts++;finish(null);},500);
  try{
   request=root.indexedDB.open(database,schema);
   request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains(storeName))request.result.createObjectStore(storeName,{keyPath:'key'});};
   request.onsuccess=()=>{const db=request.result;db.onversionchange=()=>{db.close();opened=null;databaseState='unopened';};finish(db);};
   request.onerror=request.onblocked=()=>{databaseState='unavailable';finish(null);};
  }catch{databaseState='unavailable';finish(null);}
 });
 return opened;
}
async function key({baseURL=root.location?.href,assetRevision,sourceKey,direction,weaponless=false,bake,compact}={}){
 try{
  if(!bake||!compact||!/^native-runtime-[a-f0-9]{16}$/.test(root.MareNativeRuntimeRevision||'')||
     typeof assetRevision!=='string'||!assetRevision||assetRevision.length>256||
     typeof sourceKey!=='string'||!sourceKey||sourceKey.length>1024*1024||
     !['north','east','south','west'].includes(direction)||!root.crypto?.subtle||!root.indexedDB)return null;
  const base=new URL('.',baseURL),transport=Object.entries(root.MareNativeIndexTransport||{}).sort(([a],[b])=>a.localeCompare(b));
  if(base.origin!==root.location?.origin||!transport.length)return null;
  const indexes=transport.map(([path,value])=>{
   const url=new URL(value.url,base);
   if(value.encoding!=='gzip'||url.origin!==base.origin||!/\.[a-f0-9]{16,64}\.json\.gz$/.test(url.pathname))throw Error('Unversioned native metadata');
   return [path,url.href];
  });
  return 'wf1:'+await digest(new TextEncoder().encode(JSON.stringify([
   schema,base.href,root.MareNativeRuntimeRevision,indexes,assetRevision,sourceKey,direction,!!weaponless,!!bake,!!compact
  ])));
 }catch{return null;}
}
function requestRow(db,key){
 return new Promise(resolve=>{
  let done=false;
  const finish=row=>{if(done)return;done=true;clearTimeout(timer);resolve(row);};
  const timer=setTimeout(()=>finish(null),500);
  try{const request=db.transaction(storeName).objectStore(storeName).get(key);request.onsuccess=()=>finish(request.result||null);request.onerror=()=>finish(null);}
  catch{finish(null);}
 });
}
function remove(db,key){try{db.transaction(storeName,'readwrite').objectStore(storeName).delete(key);}catch{}}
function touch(db,key){
 try{const store=db.transaction(storeName,'readwrite').objectStore(storeName),request=store.get(key);
  request.onsuccess=()=>{if(request.result){const row={...request.result,lastUsed:Date.now()};row.bytes=recordBytes(row);store.put(row);}};
 }catch{}
}
function frameInfo(info){
 if(!info||!dimension(info.width)||!dimension(info.height)||!Number.isFinite(info.density)||info.density<=0||info.density>16||
    !Number.isFinite(info.pivot?.x)||!Number.isFinite(info.pivot?.y)||Math.abs(info.pivot.x)>8192||Math.abs(info.pivot.y)>8192||
    !Number.isFinite(info.visualHeight)||info.visualHeight<0||info.visualHeight>8192)throw Error('Invalid cached frame geometry');
 // Only paint geometry is stored. Player IDs, character data and saves never
 // enter this database; current source selection supplies routing/diagnostics.
 const value={width:info.width,height:info.height,density:info.density,pivot:{x:info.pivot.x,y:info.pivot.y},visualHeight:info.visualHeight};
 if(info.cosmeticPasses!==undefined){
  if(!Array.isArray(info.cosmeticPasses)||info.cosmeticPasses.length>32||info.cosmeticPasses.some(v=>typeof v!=='string'||v.length>64))throw Error('Invalid cached cosmetics');
  value.cosmeticPasses=[...info.cosmeticPasses];
 }
 return value;
}
function geometry(frame){
 if(!dimension(frame.width)||!dimension(frame.height))throw Error('Invalid cached canvas size');
 frameInfo(frame.info);
 if(frame.offset!==undefined||frame.rasterSize!==undefined){
  if(!pair(frame.offset)||!frame.offset.every(n=>Number.isSafeInteger(n)&&n>=0)||
     !pair(frame.rasterSize)||!frame.rasterSize.every(dimension)||
     frame.offset[0]+frame.width>frame.rasterSize[0]||frame.offset[1]+frame.height>frame.rasterSize[1])throw Error('Invalid cached crop');
 }
}
function recordBytes(row){
 const metadata=JSON.stringify({schema:row.schema,key:row.key,aliases:row.aliases,diagnostics:row.diagnostics,lastUsed:row.lastUsed,
  metadataSHA256:row.metadataSHA256,frames:row.frames.map(({blob,...frame})=>frame)});
 return row.frames.reduce((sum,frame)=>sum+frame.blob.size,0)+new TextEncoder().encode(metadata).byteLength;
}
const metadataBytes=row=>new TextEncoder().encode(JSON.stringify({schema:row.schema,key:row.key,aliases:row.aliases,diagnostics:row.diagnostics,
 frames:row.frames.map(({blob,...frame})=>frame)}));
function validate(row,expectedFrames){
 if(row?.schema!==schema||!validKey(row.key)||!Number.isSafeInteger(row.bytes)||row.bytes<1||row.bytes>maxBytes||
    !/^[a-f0-9]{64}$/.test(row.metadataSHA256)||
    !Array.isArray(row.frames)||!row.frames.length||row.frames.length>maxFrames||
    !Array.isArray(row.aliases)||!row.aliases.length||row.aliases.length>maxFrames||
    !Number.isFinite(row.lastUsed)||row.lastUsed<0||!Array.isArray(row.diagnostics)||row.diagnostics.length>128||row.diagnostics.some(s=>typeof s!=='string'||s.length>4096))throw Error('Invalid cached pose');
 let rasterBytes=0;
 for(const frame of row.frames){
  geometry(frame);rasterBytes+=frame.width*frame.height*4;
  if(!(frame.blob instanceof Blob)||frame.blob.type!=='image/png'||frame.blob.size<24||frame.blob.size>maxBytes||!/^[a-f0-9]{64}$/.test(frame.sha256))throw Error('Invalid cached PNG');
 }
 if(rasterBytes>maxRasterBytes)throw Error('Cached pose raster budget exceeded');
 const bytes=recordBytes(row);if(bytes>maxBytes||bytes!==row.bytes)throw Error('Cached pose byte budget differs');
 const ids=new Set();
 for(const alias of row.aliases){
  if(!Array.isArray(alias)||alias.length!==2||!Number.isSafeInteger(alias[0])||alias[0]<0||alias[0]>4095||
     !Number.isSafeInteger(alias[1])||alias[1]<0||alias[1]>=row.frames.length||ids.has(alias[0]))throw Error('Invalid cached frame coverage');
  ids.add(alias[0]);
 }
 if(expectedFrames&&(!(expectedFrames instanceof Array)||new Set(expectedFrames).size!==ids.size||expectedFrames.some(f=>!ids.has(f))))throw Error('Cached pose clock changed');
}
function pngSize(bytes,width,height){
 const signature=[137,80,78,71,13,10,26,10];
 if(bytes.byteLength<24||signature.some((n,i)=>new Uint8Array(bytes)[i]!==n))throw Error('Invalid cached PNG header');
 const view=new DataView(bytes);
 if(view.getUint32(12)!==0x49484452||view.getUint32(16)!==width||view.getUint32(20)!==height)throw Error('Cached PNG dimensions differ');
}
async function decode(blob){
 if(typeof root.createImageBitmap==='function')return root.createImageBitmap(blob);
 const url=URL.createObjectURL(blob);
 try{const image=new Image();image.src=url;await image.decode();return image;}
 finally{URL.revokeObjectURL(url);}
}
async function load(cacheKey,{makeCanvas:make=makeCanvas,expectedFrames,signal}={}){
 if(!validKey(cacheKey))return null;
 stats.reads++;const canvases=[];
 let db;
 try{
  signal?.throwIfAborted();db=await getDatabase();if(!db){stats.misses++;return null;}
  const row=await requestRow(db,cacheKey);if(!row){stats.misses++;return null;}
  validate(row,expectedFrames);if(await digest(metadataBytes(row))!==row.metadataSHA256)throw Error('Cached geometry integrity mismatch');signal?.throwIfAborted();
  const results=new Array(row.frames.length);let next=0;
  const decoded=await Promise.allSettled(Array.from({length:Math.min(4,row.frames.length)},async()=>{
   while(next<row.frames.length){
    const index=next++,frame=row.frames[index],bytes=await frame.blob.arrayBuffer();
    signal?.throwIfAborted();pngSize(bytes,frame.width,frame.height);
    if(await digest(bytes)!==frame.sha256)throw Error('Cached PNG integrity mismatch');
    const image=await decode(frame.blob);
    try{
     signal?.throwIfAborted();if(image.width!==frame.width||image.height!==frame.height)throw Error('Decoded cached size differs');
     const canvas=make(frame.width,frame.height);canvases.push(canvas);const ctx=canvas.getContext('2d');ctx.imageSmoothingEnabled=false;ctx.drawImage(image,0,0);
     results[index]={canvas,info:frameInfo(frame.info),...(frame.offset?{offset:[...frame.offset],rasterSize:[...frame.rasterSize]}:{})};
    }finally{image.close?.();}
   }
  }));
  const failed=decoded.find(result=>result.status==='rejected');if(failed)throw failed.reason;
  signal?.throwIfAborted();stats.hits++;touch(db,cacheKey);
  return {frames:new Map(row.aliases.map(([id,index])=>[id,results[index]])),diagnostics:[...row.diagnostics]};
 }catch{
  for(const canvas of canvases)canvas.width=canvas.height=0;
  if(db&&!signal?.aborted)remove(db,cacheKey);
  stats.misses++;stats.failures++;return null;
 }
}
const afterPaint=()=>new Promise(resolve=>{
 const run=()=>setTimeout(resolve,0);
 if(typeof root.requestAnimationFrame==='function'&&root.document?.visibilityState!=='hidden')root.requestAnimationFrame(run);else run();
});
function png(canvas){
 if(typeof canvas.convertToBlob==='function')return canvas.convertToBlob({type:'image/png'});
 return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Frame PNG unavailable')),'image/png'));
}
async function encode(cacheKey,{frames,diagnostics=[]}){
 if(!(frames instanceof Map)||!frames.size||frames.size>maxFrames)throw Error('Invalid world frames');
 const unique=new Map(),aliases=[],encoded=[];let rasterBytes=0,bytes=0;
 for(const [id,result]of frames){
  if(!unique.has(result)){
   const {canvas}=result,frame={width:canvas.width,height:canvas.height,info:frameInfo(result.info),
    ...(result.offset?{offset:[...result.offset],rasterSize:[...result.rasterSize]}:{})};
   geometry(frame);rasterBytes+=frame.width*frame.height*4;if(rasterBytes>maxRasterBytes)throw Error('World frames exceed cache budget');
   frame.blob=await png(canvas);bytes+=frame.blob.size;if(bytes>maxBytes)throw Error('World PNGs exceed cache budget');
   const data=await frame.blob.arrayBuffer();pngSize(data,frame.width,frame.height);frame.sha256=await digest(data);
   unique.set(result,encoded.length);encoded.push(frame);
  }
  aliases.push([id,unique.get(result)]);
 }
 const row={schema,key:cacheKey,frames:encoded,aliases,diagnostics:[...diagnostics],lastUsed:Date.now(),bytes};
 row.metadataSHA256=await digest(metadataBytes(row));
 row.bytes=recordBytes(row);
 validate(row);return row;
}
function commit(db,row){
 return new Promise(resolve=>{
  let tx,done=false;
  const finish=value=>{if(done)return;done=true;clearTimeout(timer);resolve(value);};
  const timer=setTimeout(()=>{try{tx?.abort();}catch{}finish(false);},1500);
  try{
   tx=db.transaction(storeName,'readwrite');const store=tx.objectStore(storeName),request=store.getAll();
   request.onsuccess=()=>{
    const entries=request.result.filter(value=>value.key!==row.key).sort((a,b)=>a.lastUsed-b.lastUsed);
    let bytes=row.bytes,count=1;
    for(const value of entries){try{validate(value);bytes+=value.bytes;count++;}catch{store.delete(value.key);value.discard=true;}}
    for(const value of entries){if(value.discard)continue;if(bytes<=maxBytes&&count<=maxEntries)break;store.delete(value.key);bytes-=value.bytes;count--;}
    store.put(row);
   };
   tx.oncomplete=()=>finish(true);tx.onerror=tx.onabort=()=>finish(false);
  }catch{finish(false);}
 });
}
function save(cacheKey,payload){
 if(!validKey(cacheKey))return Promise.resolve(false);
 if(pending.has(cacheKey))return pending.get(cacheKey);
 if(pending.size>=maxEntries)return Promise.resolve(false);
 const task=writeTail.then(async()=>{
  await afterPaint();const db=await getDatabase();if(!db)return false;
  const row=await encode(cacheKey,payload),stored=await commit(db,row);
  if(stored)stats.writes++;else stats.failures++;
  return stored;
 }).catch(()=>{stats.failures++;return false;}).finally(()=>pending.delete(cacheKey));
 pending.set(cacheKey,task);writeTail=task.then(()=>{});return task;
}
const api={key,load,save,whenIdle:()=>Promise.all([...pending.values()]),snapshot:()=>({...stats,pendingWrites:pending.size,database,databaseState})};
root.MareReworkFrameCache=api;
if(typeof module!=='undefined')module.exports=api;
})(globalThis);
