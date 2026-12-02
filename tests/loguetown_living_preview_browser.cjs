'use strict';
// Optional real-browser smoke for the standalone art preview. Run in an
// environment with Chromium; it does not load game.js or any player save.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const runtime=process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES;
const {chromium}=runtime?require(path.join(runtime,'playwright')):require('playwright');
const root=path.resolve(__dirname,'..'),out=process.env.MARE_QA_DIR||path.join(root,'.maintenance-local/browser/loguetown-living');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.json':'application/json'};
const server=http.createServer((req,res)=>{
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname),relative=pathname.endsWith('/')?pathname+'index.html':pathname;
  const file=path.resolve(root,'.'+relative);
  if(!file.startsWith(root+path.sep)){res.writeHead(403);res.end();return;}
  fs.readFile(file,(error,bytes)=>{res.writeHead(error?404:200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'});res.end(error?'Not found':bytes);});
});
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base='http://127.0.0.1:'+server.address().port,url=base+'/prototypes/maps/loguetown/';
  let browser;
  try{
    const executablePath=process.env.CHROMIUM_EXECUTABLE||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined);
    browser=await chromium.launch({headless:true,executablePath,args:['--no-sandbox']});
    fs.mkdirSync(out,{recursive:true});const failures=[],requests=[];
    async function page(options){
      const p=await browser.newPage(options);
      p.on('pageerror',error=>failures.push(error.message));
      p.on('response',response=>{if(response.status()>=400)failures.push(response.status()+' '+response.url());});
      p.on('request',request=>requests.push(request.url()));
      await p.goto(url);await p.waitForFunction(()=>window.__loguetownPreview?.state.ready||window.__loguetownPreview?.state.error);
      assert.equal(await p.evaluate(()=>__loguetownPreview.state.error),null);return p;
    }
    const p=await page({viewport:{width:1366,height:900}});
    assert.deepEqual(await p.evaluate(()=>({x:__loguetownPreview.hero.x,y:__loguetownPreview.hero.y})),{x:2048,y:2736});
    await p.locator('#city-canvas').focus();await p.keyboard.down('w');await p.waitForTimeout(180);await p.keyboard.up('w');
    assert(await p.evaluate(()=>__loguetownPreview.hero.y<2730&&__loguetownPreview.navigation.walkable(__loguetownPreview.hero.x,__loguetownPreview.hero.y)));
    const point=await p.evaluate(()=>({x:(2048-__loguetownPreview.camera.x)*__loguetownPreview.camera.zoom,y:(2520-__loguetownPreview.camera.y)*__loguetownPreview.camera.zoom}));
    await p.mouse.click(point.x,point.y);
    assert(await p.evaluate(()=>__loguetownPreview.state.lastRouteResult?.ok));
    await p.evaluate(()=>{__loguetownPreview.state.paused=true;for(let i=0;i<80;i++)__loguetownPreview.step(.05);__loguetownPreview.render();});
    assert(await p.evaluate(()=>Math.hypot(__loguetownPreview.hero.x-2048,__loguetownPreview.hero.y-2520)<3));
    const routes=await p.evaluate(()=>Object.entries(__loguetownPreview.locations).map(([id,point])=>({id,segments:__loguetownPreview.navigation.path(__loguetownPreview.map.spawn,point).length})));
    assert(routes.every(route=>route.segments>0));
    await p.locator('[data-visit=porto]').click();await p.evaluate(()=>__loguetownPreview.resume());
    await p.locator('#ambient').click();const frozen=await p.evaluate(()=>__loguetownPreview.renderer.time);await p.waitForTimeout(160);
    assert.equal(await p.evaluate(()=>__loguetownPreview.renderer.time),frozen);
    await p.locator('#ambient').click();await p.waitForTimeout(160);assert(await p.evaluate(time=>__loguetownPreview.renderer.time>time,frozen));
    assert.equal(await p.evaluate(()=>__loguetownPreview.setZoom(.1)),.9);assert.equal(await p.evaluate(()=>__loguetownPreview.setZoom(4)),1.1);await p.evaluate(()=>__loguetownPreview.setZoom(1));
    await p.locator('#minimap-toggle').click();assert(await p.locator('#minimap-panel').isHidden());await p.locator('#minimap-toggle').click();assert(await p.locator('#minimap-panel').isVisible());
    await p.evaluate(()=>{__loguetownPreview.renderAt(5);document.getElementById('status').classList.remove('visible');});await p.screenshot({path:path.join(out,'harbor-100.png')});
    await p.locator('[data-visit=praca]').click();await p.evaluate(()=>{__loguetownPreview.render();document.getElementById('status').classList.remove('visible');});await p.screenshot({path:path.join(out,'plaza-100.png')});
    await p.locator('#overview').click();
    const overview=await p.evaluate(()=>{const q=__loguetownPreview;q.render();const before=q.renderer.terrain.stats.builtChunks;for(let i=0;i<3;i++)q.render();return {width:q.camera.width,height:q.camera.height,before,after:q.renderer.terrain.stats.builtChunks};});
    assert(overview.width>=4096&&overview.height>=3072);assert.equal(overview.before,overview.after);await p.screenshot({path:path.join(out,'overview.png')});
    const mobile=await page({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});
    assert(await mobile.evaluate(()=>document.documentElement.scrollWidth<=390));assert(await mobile.locator('.touch-pad').isVisible());assert(await mobile.locator('#minimap-panel').isHidden());
    const bounds=await mobile.evaluate(()=>{const a=document.querySelector('.brand').getBoundingClientRect(),b=document.querySelector('.toolbar').getBoundingClientRect();return {brandRight:a.right,toolbarLeft:b.left,toolbarRight:b.right};});assert(bounds.brandRight<=bounds.toolbarLeft&&bounds.toolbarRight<=390);
    const up=await mobile.locator('[data-key=ArrowUp]').boundingBox();await mobile.mouse.move(up.x+up.width/2,up.y+up.height/2);await mobile.mouse.down();await mobile.waitForTimeout(180);await mobile.mouse.up();assert(await mobile.evaluate(()=>__loguetownPreview.hero.y<2730));
    await mobile.locator('#visits summary').tap();await mobile.locator('[data-visit=praca]').tap();assert(await mobile.evaluate(()=>!document.getElementById('visits').open));
    await mobile.evaluate(()=>{__loguetownPreview.renderAt(5);document.getElementById('status').classList.remove('visible');});await mobile.screenshot({path:path.join(out,'mobile-390.png')});
    assert(requests.every(request=>request.startsWith(base)||request.startsWith('data:')),'preview must request local files only');assert.deepEqual(failures,[]);
    const report={mode:'real Chromium browser',desktop:[1366,900],mobile:[390,844],checks:['local resources','spawn','keyboard movement','click route','four destinations','ambient pause/resume','zoom limits','minimap','overview chunk cache','mobile layout','mobile directional input'],routes,overview,errors:failures};
    fs.writeFileSync(path.join(out,'browser-verification.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
  }finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
