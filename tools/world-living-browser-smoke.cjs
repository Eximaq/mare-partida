'use strict';
// Real Chromium + shipped Dawn/Baratie renderers, optional loader and sprite art.
// This is a presentation fixture, not a login or authoritative combat simulation.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const repo=path.resolve(__dirname,'..'),web=process.env.WORLD_LIVING_WEB_ROOT||repo,out=path.join(repo,'artifacts/world-living');
const scripts=['world-map-exports-data.js','baratie-map-data.js','rare-animals-map-data.js',
 'prototypes/maps/dawn/map-data.js','prototypes/maps/conchas/map-data.js','prototypes/maps/orange/map-data.js','prototypes/maps/rare/map-data.js',
 'east-blue-modular-map-data.js','world-map-exports.js','world-ambient-motion.js','world-surface-cache.js','world-detail-loader.js',
 'map-player-hud.js','ambient-weather.js','prototypes/maps/dawn/terrain.js','prototypes/maps/dawn/wind.js','prototypes/maps/dawn/shore-motion.js',
 'prototypes/maps/dawn/world.js','east-blue-modular-world.js','baratie-living-data.js','baratie-living.js'];
function fixture(){
 const canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d',{alpha:false});
 let map,renderer,living,weather,time=0,firstFrame=0,camera={x:0,y:0},npc,encodes=0;
 const original=HTMLCanvasElement.prototype.toDataURL;
 HTMLCanvasElement.prototype.toDataURL=function(...args){encodes++;return original.apply(this,args);};
 function render(options={}){
  if(!map)return;
  const w=canvas.width=innerWidth,h=canvas.height=innerHeight;
  camera.width=w;camera.height=h;camera.x=Math.max(0,Math.min(map.width-w,camera.x));camera.y=Math.max(0,Math.min(map.height-h,camera.y));
  const frame={seconds:time,frameMs:16,reduced:!!options.reduced,paused:!!options.paused,hidden:!!options.hidden,
   hero:{x:npc.x+180,y:npc.y+130},npcs:[npc],camera,width:w,height:h,actorCount:4};
  living.update(map,1/60,frame);weather.update(map.id,1/60,{...frame,environment:living.conditions()});
  ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#164c68';ctx.fillRect(0,0,w,h);ctx.translate(-camera.x,-camera.y);ctx.imageSmoothingEnabled=false;
  MareMapPlayerHud.beginFrame(ctx);renderer.ground(ctx,camera,w,h,time,options.paused||options.reduced);
  living.ground(ctx,map,camera,w,h);
  const entries=renderer.props().map(p=>({base:p.base,p}));
  for(const a of living.actors())entries.push({base:a.base,a});entries.push({base:npc.y,npc});entries.sort((a,b)=>a.base-b.base);
  for(const e of entries){
   if(e.p)renderer.prop(ctx,e.p,time,options.paused||options.reduced);
   else if(e.a)living.drawActor(ctx,e.a,camera,w,h);
   else {living.drawNPC(ctx,npc,null,{left:npc.x-24,top:npc.y-105,width:48,height:105});MareMapPlayerHud.drawNPCName(ctx,npc.x,npc.y-112,'Kozaburo · ação e escala');}
  }
  renderer.foreground(ctx,camera,w,h,time,options.paused||options.reduced);
  weather.draw(ctx,camera,w,h);living.lighting(ctx,map,camera,w,h);living.foreground(ctx,map,camera,w,h);
  MareMapPlayerHud.flush(ctx);ctx.setTransform(1,0,0,1,0,0);
  if(!firstFrame){firstFrame=performance.now();living.presented();}
 }
 async function boot(id){
  living?.dispose();map=MareMapExports.build(id);renderer=id==='dawn'?MareEastBlueLiving.get(id):MareBaratieLiving;
  const start=performance.now();await renderer.prepare();const prepareMs=performance.now()-start;
  living=MareWorldDetailLoader.createScene({audio:false});weather=MareAmbientWeather.create();time=0;firstFrame=0;
  const center=id==='dawn'?{x:1300,y:1330}:{x:1870,y:1070};camera={x:center.x-innerWidth/2,y:center.y-innerHeight/2};npc={id:'qa-smith',art:'ryuma',x:center.x,y:center.y,visualHeight:105,visualWidth:48};
  render();return{prepareMs,encodes,firstFrame};
 }
 async function advance(count=1,options={}){for(let i=0;i<count;i++){time+=1/60;render(options);await new Promise(requestAnimationFrame);}}
 function pixels(){let hash=2166136261;for(const n of ctx.getImageData(0,0,canvas.width,canvas.height).data){hash=Math.imul(hash^n,16777619);}return hash>>>0;}
 globalThis.qa={boot,advance,render,pixels,get time(){return time;},get map(){return map;},snapshot:()=>({firstFrame,encodes,scene:living?.snapshot(),resources:performance.getEntriesByType('resource').map(r=>({name:r.name,startTime:r.startTime,transferSize:r.transferSize}))})};
}
const html='<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;background:#164c68;overflow:hidden}canvas{display:block;image-rendering:pixelated}</style></head><body><canvas></canvas>'+scripts.map(s=>'<script src="/'+s+(s==='world-detail-loader.js'?'?v=smoke':'')+'"></script>').join('')+'<script>('+fixture.toString()+')()</script></body></html>';
const mime={'.js':'text/javascript','.json':'application/json','.png':'image/png','.webp':'image/webp','.css':'text/css','.html':'text/html'};
const server=http.createServer((req,res)=>{
 const name=new URL(req.url,'http://localhost').pathname;
 if(name==='/fixture'){res.setHeader('Content-Type','text/html');res.end(html);return;}
 if(name==='/favicon.ico'){res.writeHead(204).end();return;}
 const file=path.resolve(web,'.'+decodeURIComponent(name));
 if(!file.startsWith(path.resolve(web)+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return;}
 res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);
});
(async()=>{
 fs.mkdirSync(out,{recursive:true});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const report={scope:'Real browser presentation fixture; no login, server simulation or mobile device performance claim.',checks:[],scenes:[],errors:[]};let browser;
 try{
  browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox','--disable-dev-shm-usage']});
  for(const viewport of [{width:1366,height:768},{width:390,height:844}]){
   const page=await browser.newPage({viewport,deviceScaleFactor:1});page.on('pageerror',e=>report.errors.push(e.message));
   page.on('response',r=>{if(r.status()>=400)report.errors.push(r.status()+' '+r.url());});
   await page.goto('http://127.0.0.1:'+server.address().port+'/fixture',{waitUntil:'load'});
   for(const id of ['dawn','baratie']){
    const initial=await page.evaluate(id=>qa.boot(id),id);assert.equal(initial.encodes,0,'scene initialization must not encode PNG');
    if(id==='dawn')assert(initial.prepareMs<5000,'Dawn preparation regressed: inspect unbounded filters on the full-map shadow surface');
    await page.waitForFunction(()=>qa.snapshot().scene.loading.state==='ready',null,{timeout:20000});
    await page.evaluate(()=>qa.advance(40));
    await page.waitForFunction(()=>qa.snapshot().scene.actors.assets.services==='ready'&&qa.snapshot().scene.actors.assets.actions==='ready',null,{timeout:10000});
    await page.evaluate(()=>qa.advance(2));const state=await page.evaluate(()=>qa.snapshot());
    assert.equal(state.scene.actors.assets.actions,'ready');assert(state.scene.actors.actions.sources>=1);assert.equal(state.scene.environment.prepared,true);assert(state.scene.environment.cachePixels<=100000);
    if(id==='dawn')for(const resource of state.resources.filter(r=>/(?:world-(?:environment|ambient-actions|ambient-actors|actor-expression|ambient-audio|reactions).*\.js|assets\/world-living\/.*\.webp)/.test(r.name)))assert(resource.startTime>=state.firstFrame,'optional module requested before playable frame');
    const before=await page.evaluate(()=>qa.pixels());await page.evaluate(()=>qa.advance(25));const moving=await page.evaluate(()=>qa.pixels());assert.notEqual(before,moving,'world details must animate');
    await page.evaluate(()=>qa.advance(1,{paused:true}));const paused=await page.evaluate(()=>qa.pixels());await page.evaluate(()=>qa.advance(15,{paused:true}));assert.equal(await page.evaluate(()=>qa.pixels()),paused,'paused scene must retain its pose');
    await page.screenshot({path:path.join(out,id+'-'+viewport.width+'.png')});
    await page.evaluate(()=>qa.advance(1,{reduced:true}));const reduced=await page.evaluate(()=>qa.pixels());await page.evaluate(()=>qa.advance(10,{reduced:true}));assert.equal(await page.evaluate(()=>qa.pixels()),reduced,'reduced motion must remain still');
    report.scenes.push({id,viewport,prepareMs:initial.prepareMs,initializationEncodes:initial.encodes,environment:state.scene.environment,actors:state.scene.actors});
   }
   await page.close();
  }
  assert.deepEqual(report.errors,[]);report.checks=['No PNG encode during real map preparation','Optional downloads start after the playable frame','Animated pixels change; pause/reduced motion freeze them','Dawn and Baratie at desktop and 390px width','No browser script errors or missing resources'];
  process.stdout.write(JSON.stringify(report,null,2)+'\n');
 }finally{fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));await browser?.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
