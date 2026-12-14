'use strict';
/*
 * Browser integration fixture for the approved passive fruit auras.
 * Uses the production aura module, its real HTTP/WebP loader, real Canvas pixels,
 * V6-generated actor poses and an authored broad Phoenix pose. No rendering or
 * image API is mocked. This is not an authenticated multiplayer/gameplay test.
 *
 * Run: MARE_CHROMIUM_EXECUTABLE=/path/to/chromium \
 *      MARE_AURA_QA_DIR=/path/to/output node tests/fruit-body-aura-browser.cjs
 * MARE_AURA_MODULES may provide an explicit comma-separated production script
 * list. Otherwise the aura scripts are read in their published index.html order.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const vm = require('node:vm');
const { chromium } = require('playwright');
const { fixture, alphaBounds, canvas } = require('./helpers/player-v6-fixture.cjs');

const root = path.resolve(__dirname, '..');
const output = path.resolve(process.env.MARE_AURA_QA_DIR || path.join(root, 'artifacts/fruit-body-aura-browser'));
const fixtureDir = path.join(output, 'actors');
const SAMPLE = Object.freeze({ width: 320, height: 252, x: 160, y: 213, scale: 1.54 });
const expectedIds = ['akuma_yami_yami','akuma_mera_mera','akuma_hie_hie','akuma_beta_beta','akuma_gura_gura','akuma_tori_phoenix'];
const directionNames = ['south','east','north','west'];
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const mime = {'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.cjs':'application/javascript; charset=utf-8','.json':'application/json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml'};

async function prepareActors() {
  await fs.mkdir(fixtureDir, { recursive: true });
  const f = fixture({ profile: 'desktop' }), runtime = f.createRuntime();
  assert.equal(await runtime.ready, true, 'the real V6 fixture must be ready');
  const player = { classId:'sword', equipment:{coat:{def:151},legs:{def:21},boots:{def:8},gloves:{def:25}}, appearance96:{gender:'masculino'} };
  const before = JSON.stringify(player), actors = [];
  async function record(id, surface, metadata) {
    const bounds = alphaBounds(surface);
    assert.ok(bounds.pixels > 100, id+' has real visible actor pixels');
    const bytes = surface.toBuffer('image/png');
    await fs.writeFile(path.join(fixtureDir, id+'.png'), bytes);
    actors.push({id,url:'/__aura-actors/'+id+'.png',width:SAMPLE.width,height:SAMPLE.height,bounds,sha256:hash(bytes),...metadata});
  }
  for (const direction of directionNames) {
    for (const pose of [{action:'idle',progress:0,time:0},{action:'attack',progress:.22,time:.22},{action:'attack',progress:.62,time:.62}]) {
      assert.equal(await runtime.prepare(player, {direction,action:pose.action}), true, 'prepare '+direction+' '+pose.action);
      const surface = canvas.createCanvas(SAMPLE.width,SAMPLE.height), ctx = surface.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      assert.equal(runtime.draw(ctx,player,{x:SAMPLE.x,y:SAMPLE.y,scale:SAMPLE.scale,direction,...pose}), true, 'draw real V6 '+direction+' '+pose.action);
      await record('human-'+direction+'-'+pose.action+(pose.action==='attack'?'-'+Math.round(pose.progress*100):''),surface,{kind:'human',direction,...pose});
    }
  }
  assert.equal(JSON.stringify(player),before,'preparing actor poses cannot modify the saved player');
  const scope = {};
  vm.runInNewContext(await fs.readFile(path.join(root,'sprite-combat-v2-data.js'),'utf8'),scope,{filename:'sprite-combat-v2-data.js'});
  const phoenix = scope.MareSpriteCombatV2Data.phoenix.clips.walk.south;
  const source = await canvas.loadImage(path.join(root,phoenix.image));
  for (const index of [0,10]) {
    const surface=canvas.createCanvas(SAMPLE.width,SAMPLE.height),ctx=surface.getContext('2d');
    ctx.imageSmoothingEnabled=false;
    ctx.drawImage(source,index*phoenix.size,0,phoenix.size,phoenix.size,
      SAMPLE.x-phoenix.anchor[0]*SAMPLE.scale,SAMPLE.y-phoenix.anchor[1]*SAMPLE.scale,
      phoenix.size*SAMPLE.scale,phoenix.size*SAMPLE.scale);
    await record('phoenix-south-wing-'+index,surface,{kind:'zoan',direction:'south',action:'walk',frame:index,source:phoenix.image,sourceFrameSize:phoenix.size,sourceAnchor:phoenix.anchor});
  }
  return {actors,player,sourceLoads:[...new Set(f.loads)].map(url=>new URL(url).pathname.replace(root+'/',''))};
}

async function productionModules() {
  if (process.env.MARE_AURA_MODULES) return process.env.MARE_AURA_MODULES.split(',').map(s=>s.trim()).filter(Boolean);
  const index=await fs.readFile(path.join(root,'index.html'),'utf8');
  const modules=[...index.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)].map(m=>m[1].split('?')[0]).filter(src=>/fruit-body-aura/.test(src));
  if (!modules.length) modules.push('fruit-body-aura.js');
  return [...new Set(modules)];
}

function browserFixture(data) {
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Verificação das auras</title><style>
  *{box-sizing:border-box}body{margin:0;background:#10222f;color:#f0e6cf;font:14px/1.5 system-ui,sans-serif}main{max-width:1220px;margin:auto;padding:20px}h1{font:26px Georgia,serif;margin:0 0 6px}p{color:#afc1cb;margin:0 0 20px}.gallery{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:14px}.gallery.portraits{grid-template-columns:repeat(auto-fit,minmax(min(100%,160px),1fr))}article{min-width:0;background:#172b39;border:1px solid #42515a;border-radius:5px;padding:10px;display:flex;flex-direction:column;align-items:center}h2{font-size:14px;margin:0 0 8px;text-align:center;color:#e4d1a6}canvas{display:block;max-width:100%;height:auto;image-rendering:pixelated}@media(max-width:420px){main{padding:12px}h1{font-size:23px}}
  </style></head><body><main><h1 id="heading">Auras aprovadas</h1><p id="caption">Fixture do módulo de renderização com pixels reais.</p><section id="gallery" class="gallery"></section></main>
  ${data.modules.map(module=>'<script src="/'+module+'"></script>').join('\n')}
  <script type="application/json" id="fixture-data">${JSON.stringify({actors:data.actors,sample:SAMPLE,ids:expectedIds}).replace(/</g,'\\u003c')}</script>
  <script>(${fixtureClient.toString()})();</script></body></html>`;
  return html;
}

function fixtureClient() {
  'use strict';
  const data=JSON.parse(document.getElementById('fixture-data').textContent),{sample}=data;
  const images=new Map(),fruitNames=['Yami','Mera','Hie','Beta','Gura','Fênix'];
  const api=()=>window.MareFruitBodyAura;
  const make=(w=sample.width,h=sample.height)=>Object.assign(document.createElement('canvas'),{width:w,height:h});
  const image=src=>new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(Error('Missing actor image: '+src));im.src=src;});
  const bytes=surface=>surface.getContext('2d').getImageData(0,0,surface.width,surface.height).data;
  function signature(array) {let a=0x811c9dc5,b=0x9e3779b9;for(let i=0;i<array.length;i++){a=Math.imul(a^array[i],0x01000193);b=Math.imul(b^(array[i]+i),0x27d4eb2d);}return (a>>>0).toString(16)+':'+(b>>>0).toString(16);}
  const equal=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
  function compare(a,b){let sum=0,changed=0;for(let i=0;i<a.length;i++){const d=Math.abs(a[i]-b[i]);sum+=d;if(d)changed++;}return{changed,meanAbsoluteChannelDifference:sum/a.length};}
  function scene(actorId,fruit,time,{portrait=false,reduced=false}={}) {
    const im=images.get(actorId);if(!im)throw Error('Actor was not loaded: '+actorId);
    const scale=portrait?.67:sample.scale,width=portrait?160:sample.width,height=portrait?144:sample.height;
    const x=portrait?80:sample.x,y=portrait?132:sample.y,ratio=scale/sample.scale;
    const aura=make(width,height),subject=make(width,height),composite=make(width,height);
    const drawSubject=(ctx,px,py)=>{ctx.imageSmoothingEnabled=false;ctx.drawImage(im,px-sample.x*ratio,py-sample.y*ratio,sample.width*ratio,sample.height*ratio);return true;};
    drawSubject(subject.getContext('2d'),x,y);
    const ok=api().draw(aura.getContext('2d'),fruit,x,y,time,scale,drawSubject,{reduced});
    const c=composite.getContext('2d');c.imageSmoothingEnabled=false;c.drawImage(aura,0,0);c.drawImage(subject,0,0);
    return{aura,subject,composite,ok,scale};
  }
  function inspect(render) {
    const a=bytes(render.aura),s=bytes(render.subject),c=bytes(render.composite),w=render.aura.width,h=render.aura.height;
    let auraPixels=0,subjectPixels=0,opaqueOverlaps=0,edgeOverlaps=0,solidChanges=0,boundaryPixels=0;
    for(let i=0;i<a.length;i+=4){
      const pixel=i/4,x=pixel%w,y=(pixel/w)|0;
      if(a[i+3]>0){auraPixels++;if(x===0||y===0||x===w-1||y===h-1)boundaryPixels++;}
      if(s[i+3]>0)subjectPixels++;
      if(a[i+3]>8&&s[i+3]>=250)opaqueOverlaps++;
      if(a[i+3]>8&&s[i+3]>5)edgeOverlaps++;
      if(s[i+3]===255&&(c[i]!==s[i]||c[i+1]!==s[i+1]||c[i+2]!==s[i+2]||c[i+3]!==255))solidChanges++;
    }
    return{drawn:render.ok,auraPixels,subjectPixels,opaqueOverlaps,edgeOverlaps,solidChanges,boundaryPixels,signature:signature(a),scale:render.scale};
  }
  function addCard(title,render){const article=document.createElement('article'),heading=document.createElement('h2');heading.textContent=title;article.append(heading,render.composite);document.getElementById('gallery').append(article);}
  window.auraBrowserQA={
    async init(){
      if(!api()||typeof api().draw!=='function'||typeof api().preload!=='function')throw Error('Production aura API draw/preload is unavailable');
      await Promise.all(data.actors.map(async actor=>images.set(actor.id,await image(actor.url))));
      const preloads=await Promise.all(data.ids.map(async id=>({id,loaded:await api().preload(id)})));
      return{preloads,ids:[...api().ids],sample:api().sample||null};
    },
    async preloadAgain(){return Promise.all(data.ids.map(id=>api().preload(id)));},
    run(){
      const rows=[],loops=[],footprints=[];
      const cases=data.actors.map(actor=>({actorId:actor.id,portrait:false}));
      cases.push({actorId:'human-south-idle',portrait:true});
      for(const entry of cases)for(const fruit of data.ids){
        const current=scene(entry.actorId,fruit,.625,entry),metrics=inspect(current);
        const later=scene(entry.actorId,fruit,1.375,entry);
        rows.push({...entry,fruit,...metrics,laterSignature:signature(bytes(later.aura)),animated:!equal(bytes(current.aura),bytes(later.aura))});
      }
      for(const fruit of data.ids){
        const draw=t=>bytes(scene('human-south-idle',fruit,t).aura);
        const start=draw(0),wrap=draw(3),inside=draw(.001),next=draw(1/48+.00001),last=draw(143/48+.00001);
        loops.push({fruit,periodSeconds:3,fps:48,wrapMatches:equal(start,wrap),sameInsideFrame:equal(start,inside),nextFrameChanges:!equal(start,next),lastToFirst:compare(last,start),firstToSecond:compare(start,next)});
        footprints.push({fruit,poses:rows.filter(row=>row.fruit===fruit&&!row.portrait).map(row=>({actorId:row.actorId,signature:row.signature}))});
      }
      return{rows,loops,footprints,horizontalOverflow:document.documentElement.scrollWidth>innerWidth};
    },
    gallery(kind){
      const gallery=document.getElementById('gallery');gallery.replaceChildren();gallery.classList.toggle('portraits',kind==='portraits');
      const titles={idle:'Seis auras — personagem em repouso',attack:'Mudança de direção durante o ataque',zoan:'Forma ampla — Fênix',portraits:'Retratos em escala 0,67'};
      document.getElementById('heading').textContent=titles[kind];
      document.getElementById('caption').textContent='Runtime real e assets carregados pelo navegador. Pose fixa no instante 0,625 s para inspeção visual.';
      if(kind==='attack')for(const direction of ['south','east','north','west'])addCard('Mera • '+direction,scene('human-'+direction+'-attack-62','akuma_mera_mera',.625));
      else for(let i=0;i<data.ids.length;i++)addCard(fruitNames[i],scene(kind==='zoan'?'phoenix-south-wing-10':'human-south-idle',data.ids[i],.625,{portrait:kind==='portraits'}));
      return{cards:gallery.children.length,horizontalOverflow:document.documentElement.scrollWidth>innerWidth};
    }
  };
}

async function serve(html) {
  const server=http.createServer(async(req,res)=>{
    try{
      const pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
      if(pathname==='/'){res.writeHead(200,{'Content-Type':mime['.html'],'Cache-Control':'no-store'});res.end(html);return;}
      if(pathname==='/favicon.ico'){res.writeHead(204);res.end();return;}
      const fixtureRequest=pathname.startsWith('/__aura-actors/');
      const base=fixtureRequest?fixtureDir:root,relative=fixtureRequest?pathname.slice('/__aura-actors/'.length):pathname.slice(1);
      const file=path.resolve(base,relative);
      if(file!==base&&!file.startsWith(base+path.sep)){res.writeHead(403);res.end();return;}
      const content=await fs.readFile(file);res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(content);
    }catch(error){res.writeHead(404,{'Content-Type':'text/plain'});res.end('Missing fixture resource');}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  return{url:'http://127.0.0.1:'+server.address().port,close:()=>new Promise(resolve=>server.close(resolve))};
}

async function main() {
  await fs.mkdir(output,{recursive:true});
  const prepared=await prepareActors(),modules=await productionModules();
  const sourceHashes={};
  for(const module of modules)sourceHashes[module]=hash(await fs.readFile(path.join(root,module)));
  const report={kind:'real-chromium-module-fixture',status:'running',sourceHashes,actors:prepared.actors,player:prepared.player,v6SourceLoads:prepared.sourceLoads,limits:['No authenticated gameplay session or multiplayer account was used.','Actor pose PNGs are generated from the real V6 compositor and authored Phoenix art before the browser run.','This is pixel, loading and layout validation; it is not an FPS benchmark.'],surfaces:[]};
  const host=await serve(browserFixture({...prepared,modules}));
  let browser,page;
  try{
    const executablePath=process.env.MARE_CHROMIUM_EXECUTABLE||process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
    browser=await chromium.launch({headless:true,...(executablePath?{executablePath}:{}),args:['--no-sandbox','--disable-dev-shm-usage']});
    report.browser=browser.version();
    for(const viewport of [{width:1280,height:900},{width:390,height:844}]){
      const context=await browser.newContext({viewport,deviceScaleFactor:1});
      page=await context.newPage();
      const errors=[],failedRequests=[],responses=[],requests=[];
      page.on('pageerror',error=>errors.push(String(error)));
      page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
      page.on('request',request=>requests.push({url:request.url(),type:request.resourceType()}));
      page.on('requestfailed',request=>failedRequests.push({url:request.url(),error:request.failure()?.errorText}));
      page.on('response',response=>responses.push({url:response.url(),status:response.status(),type:response.headers()['content-type']||''}));
      await page.goto(host.url,{waitUntil:'load'});
      const initialization=await page.evaluate(()=>auraBrowserQA.init());
      assert.deepEqual([...initialization.ids].sort(),[...expectedIds].sort(),'all six approved passive auras are exposed');
      assert.ok(initialization.preloads.every(row=>row.loaded===true),'every production WebP preload succeeds');
      const requestsAfterPreload=requests.length;
      assert.deepEqual(await page.evaluate(()=>auraBrowserQA.preloadAgain()),expectedIds.map(()=>true),'repeat preload succeeds');
      assert.equal(requests.length,requestsAfterPreload,'repeat preload reuses cached resources without new requests');
      const pixels=await page.evaluate(()=>auraBrowserQA.run());
      const surface={viewport,initialization,...pixels,errors,failedRequests,responses,requestCount:requests.length,screenshots:[]};
      report.surfaces.push(surface);
      for(const row of pixels.rows){
        const label=[row.actorId,row.fruit,row.portrait?'portrait':'world'].join(' / ');
        assert.equal(row.drawn,true,label+' draws');
        assert.ok(row.auraPixels>30,label+' has visible aura pixels');
        assert.ok(row.subjectPixels>100,label+' has a real visible actor');
        assert.equal(row.opaqueOverlaps,0,label+' excludes opaque actor pixels');
        assert.equal(row.solidChanges,0,label+' preserves solid actor colors');
        assert.equal(row.boundaryPixels,0,label+' keeps the effect inside the canvas gutter');
        assert.equal(row.animated,true,label+' changes visual pixels over time');
      }
      for(const loop of pixels.loops){assert.equal(loop.wrapMatches,true,loop.fruit+' closes the approved three-second loop');assert.equal(loop.sameInsideFrame,true,loop.fruit+' respects 48-fps frame sampling');assert.equal(loop.nextFrameChanges,true,loop.fruit+' advances to a distinct next frame');}
      for(const entry of pixels.footprints)assert.equal(new Set(entry.poses.map(pose=>pose.signature)).size,entry.poses.length,entry.fruit+' follows each distinct actor pose');
      for(const kind of ['idle','attack','zoan','portraits']){
        const gallery=await page.evaluate(kind=>auraBrowserQA.gallery(kind),kind);
        assert.equal(gallery.horizontalOverflow,false,kind+' gallery fits '+viewport.width+'px');
        const name=kind+'-'+viewport.width+'.png';await page.screenshot({path:path.join(output,name),fullPage:true});surface.screenshots.push(name);
      }
      assert.deepEqual(errors,[],'browser has no page/console errors');
      assert.deepEqual(failedRequests,[],'browser has no failed requests');
      assert.deepEqual(responses.filter(item=>item.status>=400),[],'all fixture/module/assets return successful HTTP responses');
      const webp=responses.filter(item=>/image\/webp/.test(item.type));
      assert.ok(webp.length>0,'production aura assets are delivered as image/webp');
      surface.webpResources=webp;
      await context.close();page=null;
    }
    report.status='passed';
    await fs.writeFile(path.join(output,'report.json'),JSON.stringify(report,null,2));
    console.log(JSON.stringify({status:report.status,browser:report.browser,poses:report.actors.length,surfaces:report.surfaces.map(s=>({viewport:s.viewport,cases:s.rows.length,loops:s.loops.length,webpResources:s.webpResources.length,errors:s.errors.length})),output}));
  }catch(error){
    report.status='failed';report.error=error.stack;
    if(page)await page.screenshot({path:path.join(output,'failure.png'),fullPage:true}).catch(()=>{});
    await fs.writeFile(path.join(output,'report.json'),JSON.stringify(report,null,2));
    throw error;
  }finally{await browser?.close();await host.close();}
}

main().catch(error=>{console.error(error);process.exitCode=1;});
