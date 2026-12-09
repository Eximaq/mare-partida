'use strict';
// Browser harness: node --test tests/native-frame-cache.browser.cjs (Playwright + Chromium required).
const {test,before,after}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
let server,browser,origin;
before(async()=>{
 const file=path.join(__dirname,'../player-rework-frame-cache.js');
 server=http.createServer((req,res)=>{
  res.setHeader('Content-Type',req.url==='/cache.js'?'text/javascript':'text/html');
  res.end(req.url==='/cache.js'?(fs.existsSync(file)?fs.readFileSync(file):''):'<!doctype html><script src="/cache.js"></script>');
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
});
after(async()=>{await browser?.close();await new Promise(resolve=>server?.close(resolve));});
async function page(){
 const context=await browser.newContext(),page=await context.newPage();await page.goto(origin);
 assert.equal(await page.evaluate(()=>typeof MareReworkFrameCache),'object','published native frames need the persistent cache provider');
 await page.evaluate(()=>{
  globalThis.MareNativeRuntimeRevision='native-runtime-1111111111111111';
  globalThis.MareNativeIndexTransport={'tools/rework-base-hd/index.json':{url:'tools/rework-base-hd/index.2222222222222222.json.gz',encoding:'gzip'}};
  globalThis.keyOptions={baseURL:location.href,assetRevision:'native96-3333333333333333',sourceKey:'approved-current-pose',direction:'south',weaponless:false,bake:true,compact:true};
  globalThis.fixture=()=>{
   const canvas=document.createElement('canvas');canvas.width=canvas.height=8;
   const ctx=canvas.getContext('2d');ctx.fillStyle='rgba(210,130,88,.37)';ctx.fillRect(1,1,5,6);
   const result={canvas,info:{width:16,height:16,density:4,pivot:{x:8,y:15},visualHeight:12},offset:[3,4],rasterSize:[16,16]};
   return {frames:new Map([[0,result],[1,result]]),diagnostics:[]};
  };
  globalThis.pixels=c=>Array.from(c.getContext('2d').getImageData(0,0,c.width,c.height).data);
 });
 return {page,context};
}

test('PNG frame cache round-trips exact alpha and gives each consumer independent canvases',async()=>{
 const p=await page();try{
  const result=await p.page.evaluate(async()=>{
   const api=MareReworkFrameCache,key=await api.key(keyOptions),f=fixture(),expected=pixels(f.frames.get(0).canvas);
   const saved=await api.save(key,f);await api.whenIdle();
   const first=await api.load(key,{expectedFrames:[0,1]});
   const second=await api.load(key,{expectedFrames:[0,1]});
   const same=JSON.stringify(pixels(first.frames.get(0).canvas))===JSON.stringify(expected);
   const alias=first.frames.get(0)===first.frames.get(1);
   const independent=first.frames.get(0).canvas!==second.frames.get(0).canvas;
   first.frames.get(0).canvas.width=0;f.frames.get(0).canvas.width=0;
   const third=await api.load(key,{expectedFrames:[0,1]});
   return {saved,same,alias,independent,afterRelease:JSON.stringify(pixels(third.frames.get(0).canvas))===JSON.stringify(expected),offset:third.frames.get(0).offset,info:third.frames.get(0).info,pending:api.snapshot().pendingWrites};
  });
  assert.deepEqual(result,{saved:true,same:true,alias:true,independent:true,afterRelease:true,offset:[3,4],info:{width:16,height:16,density:4,pivot:{x:8,y:15},visualHeight:12},pending:0});
 }finally{await p.context.close();}
});

test('runtime, metadata, appearance, adjustment and asset revisions invalidate persisted poses',async()=>{
 const p=await page();try{
  const result=await p.page.evaluate(async()=>{
   const api=MareReworkFrameCache,initial=await api.key(keyOptions);await api.save(initial,fixture());
   const keys=[initial];
   keys.push(await api.key({...keyOptions,sourceKey:'changed-appearance-or-approved-adjustment'}));
   keys.push(await api.key({...keyOptions,assetRevision:'native96-4444444444444444'}));
   keys.push(await api.key({...keyOptions,baseURL:location.origin+'/other/'}));
   MareNativeRuntimeRevision='native-runtime-5555555555555555';keys.push(await api.key(keyOptions));
   MareNativeIndexTransport['tools/rework-base-hd/index.json'].url='tools/rework-base-hd/index.6666666666666666.json.gz';keys.push(await api.key(keyOptions));
   const misses=[];for(const key of keys.slice(1))misses.push(await api.load(key,{expectedFrames:[0,1]})===null);
   delete globalThis.MareNativeRuntimeRevision;const unpublished=await api.key(keyOptions);
   return {distinct:new Set(keys).size,misses,unpublished};
  });
  assert.equal(result.distinct,6);assert(result.misses.every(Boolean));assert.equal(result.unpublished,null);
 }finally{await p.context.close();}
});

test('corrupt geometry, coverage, and PNG payloads fall back without publishing cached pixels',async()=>{
 const p=await page();try{
  const result=await p.page.evaluate(async()=>{
   const api=MareReworkFrameCache,key=await api.key(keyOptions);await api.save(key,fixture());
   const missing=await api.load(key,{expectedFrames:[0,1,2]});
   await api.save(key,fixture());
   const mutate=fn=>new Promise((resolve,reject)=>{const request=indexedDB.open(api.snapshot().database);request.onsuccess=()=>{const db=request.result,tx=db.transaction('poses','readwrite'),store=tx.objectStore('poses'),get=store.get(key);get.onsuccess=()=>{const value=get.result;fn(value);store.put(value);};tx.oncomplete=()=>{db.close();resolve();};tx.onerror=()=>reject(tx.error);};request.onerror=()=>reject(request.error);});
   await mutate(value=>{value.frames[0].width=0;});const dimensions=await api.load(key,{expectedFrames:[0,1]});
   await api.save(key,fixture());
   await mutate(value=>{value.frames[0].info.pivot.x=9;});const geometry=await api.load(key,{expectedFrames:[0,1]});
   await api.save(key,fixture());
   await mutate(value=>{value.bytes=1;});const byteCount=await api.load(key,{expectedFrames:[0,1]});
   await api.save(key,fixture());
   await mutate(value=>{value.frames[0].sha256='0'.repeat(64);});const integrity=await api.load(key,{expectedFrames:[0,1]});
   await api.save(key,fixture());
   await mutate(value=>{value.frames[0].blob=new Blob(['broken'],{type:'image/png'});});const png=await api.load(key,{expectedFrames:[0,1]});
   return {missing:missing===null,dimensions:dimensions===null,geometry:geometry===null,byteCount:byteCount===null,integrity:integrity===null,png:png===null};
  });
  assert.deepEqual(result,{missing:true,dimensions:true,geometry:true,byteCount:true,integrity:true,png:true});
 }finally{await p.context.close();}
});

test('cached PNGs also decode exactly when createImageBitmap is unavailable',async()=>{
 const p=await page();try{
  const result=await p.page.evaluate(async()=>{
   Object.defineProperty(globalThis,'createImageBitmap',{configurable:true,value:undefined});
   const api=MareReworkFrameCache,key=await api.key(keyOptions),f=fixture(),expected=pixels(f.frames.get(0).canvas);
   await api.save(key,f);const loaded=await api.load(key,{expectedFrames:[0,1]});
   return !!loaded&&JSON.stringify(pixels(loaded.frames.get(0).canvas))===JSON.stringify(expected);
  });assert.equal(result,true);
 }finally{await p.context.close();}
});

test('unavailable browser storage quietly preserves the rendering fallback',async()=>{
 const p=await page();try{
  const result=await p.page.evaluate(async()=>{
   Object.defineProperty(globalThis,'indexedDB',{configurable:true,value:{open(){throw new DOMException('disabled','SecurityError');}}});
   const api=MareReworkFrameCache,key=await api.key(keyOptions);
   return {read:await api.load(key,{expectedFrames:[0,1]}),write:await api.save(key,fixture()),pending:api.snapshot().pendingWrites};
  });
  assert.deepEqual(result,{read:null,write:false,pending:0});
 }finally{await p.context.close();}
});

test('a slow database open falls back for the first read and still accepts later completed frames',async()=>{
 const p=await page();try{
  const result=await p.page.evaluate(async()=>{
   const nativeOpen=indexedDB.open.bind(indexedDB);let openedAt=0,opens=0;
   Object.defineProperty(indexedDB,'open',{configurable:true,value(...args){
    opens++;const request=nativeOpen(...args),deferred={get result(){return request.result;}};
    request.onupgradeneeded=event=>deferred.onupgradeneeded?.(event);
    request.onerror=event=>deferred.onerror?.(event);
    request.onblocked=event=>deferred.onblocked?.(event);
    request.onsuccess=event=>setTimeout(()=>{openedAt=performance.now();deferred.onsuccess?.(event);},650);
    return deferred;
   }});
   const api=MareReworkFrameCache,key=await api.key(keyOptions),started=performance.now();
   const first=await api.load(key,{expectedFrames:[0,1]}),firstAt=performance.now();
   await new Promise(resolve=>setTimeout(resolve,250));
   const saved=await api.save(key,fixture()),restored=await api.load(key,{expectedFrames:[0,1]});
   return {fallback:first===null,readBeforeOpen:firstAt<openedAt,elapsed:firstAt-started,opens,saved,restored:!!restored,pending:api.snapshot().pendingWrites};
  });
  assert.equal(result.fallback,true);assert.equal(result.readBeforeOpen,true);
  assert(result.elapsed<650,'the first cache read must retain its bounded wait');
  assert.equal(result.opens,1,'a late successful request is reused without duplicate opens');
  assert.equal(result.saved,true);assert.equal(result.restored,true);assert.equal(result.pending,0);
 }finally{await p.context.close();}
});

test('persisted pose history stays within the origin byte and entry budgets',async()=>{
 const p=await page();try{
  const result=await p.page.evaluate(async()=>{
   const api=MareReworkFrameCache,keys=[];
   for(let i=0;i<27;i++){const key=await api.key({...keyOptions,sourceKey:'pose-'+i});keys.push(key);await api.save(key,fixture());}
   const entries=await new Promise((resolve,reject)=>{const request=indexedDB.open(api.snapshot().database);request.onsuccess=()=>{const db=request.result,tx=db.transaction('poses'),get=tx.objectStore('poses').getAll();get.onsuccess=()=>{resolve(get.result);db.close();};get.onerror=()=>reject(get.error);};});
   return {count:entries.length,bytes:entries.reduce((n,e)=>n+e.bytes,0),old:await api.load(keys[0],{expectedFrames:[0,1]})===null,current:!!(await api.load(keys.at(-1),{expectedFrames:[0,1]}))};
  });
  assert(result.count<=24);assert(result.bytes<=12*1024*1024);assert(result.old);assert(result.current);
 }finally{await p.context.close();}
});
