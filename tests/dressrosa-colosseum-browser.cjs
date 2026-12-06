'use strict';
// Explicit browser gate for the isolated map fixture; not included in production.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const root = path.resolve(__dirname,'..');
const dependency = name => {
  try { return require(name); }
  catch(error) {
    if(!process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES)throw error;
    return require(require.resolve(name,{paths:[process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES]}));
  }
};
const { chromium } = dependency('playwright');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.png':'image/png','.jpg':'image/jpeg','.json':'application/json'};

async function server() {
  const listener=http.createServer((request,response)=>{
    const pathname=decodeURIComponent(new URL(request.url,'http://localhost').pathname);
    if(pathname==='/favicon.ico'){response.writeHead(204);response.end();return;}
    const file=path.resolve(root,'.'+pathname);
    if(file!==root&&!file.startsWith(root+path.sep)){response.writeHead(403);response.end();return;}
    fs.stat(file,(error,stat)=>{
      if(error||!stat.isFile()){response.writeHead(404);response.end('Not found');return;}
      response.writeHead(200,{'content-type':types[path.extname(file)]||'application/octet-stream','cache-control':'no-store'});
      fs.createReadStream(file).pipe(response);
    });
  });
  await new Promise((resolve,reject)=>{listener.once('error',reject);listener.listen(0,'127.0.0.1',resolve);});
  return{listener,url:'http://127.0.0.1:'+listener.address().port};
}

async function inspectViewport(browser,url,viewport,mobile) {
  const context=await browser.newContext({viewport,isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1});
  const page=await context.newPage();
  const requests=[],failures=[],errors=[];
  page.on('request',r=>requests.push(new URL(r.url()).pathname));
  page.on('requestfailed',r=>failures.push(r.url()+': '+r.failure()?.errorText));
  page.on('response',r=>{if(r.status()>=400)failures.push(r.status()+' '+r.url());});
  page.on('pageerror',error=>errors.push(error.message));
  try {
    await page.goto(url+'/tests/fixtures/dressrosa-colosseum.html',{waitUntil:'networkidle'});
    assert.equal(requests.filter(p=>/^\/dressrosa-colosseum-(?:map-data|data|terrain|world)\.js$/.test(p)).length,0,
      'no map dependency is requested before explicit loading');
    assert.equal(requests.filter(p=>p.startsWith('/assets/dressrosa-colosseum/')).length,0,
      'no map image is requested before explicit loading');
    await page.locator('#load').click();
    await page.waitForFunction(()=>window.__dressrosaReview||window.__dressrosaError,null,{timeout:30000});
    const loadError=await page.evaluate(()=>window.__dressrosaError||null);
    assert.equal(loadError,null,'map assets must load');
    assert.equal(await page.evaluate(()=>window.__dressrosaReview.renderer.state()),'ready');
    const before=await page.evaluate(()=>({...window.__dressrosaReview.player}));
    if(!mobile) {
      await page.keyboard.down('ArrowUp');await page.waitForTimeout(180);await page.keyboard.up('ArrowUp');
      const after=await page.evaluate(()=>({...window.__dressrosaReview.player}));
      assert(after.y<before.y,'keyboard moves the actual actor on the southern entrance');
    }
    await page.locator('#overview').click();
    await page.waitForTimeout(40);
    const target=await page.evaluate(()=>{
      const r=window.__dressrosaReview,c=r.snapshot().camera,b=document.querySelector('#scene').getBoundingClientRect();
      return{x:b.left+(r.layout.combatCenter.x-c.x)*c.zoom,y:b.top+(r.layout.combatCenter.y-c.y)*c.zoom};
    });
    if(mobile)await page.touchscreen.tap(target.x,target.y);else await page.mouse.click(target.x,target.y);
    const route=await page.evaluate(()=>{
      const r=window.__dressrosaReview;
      const initiallyMoving=r.snapshot().pathLength>0;
      let samples=0;
      for(let i=0;i<800&&r.snapshot().pathLength;i++){
        r.step(.02);samples++;
        if(!r.navigation.walkable(r.player.x,r.player.y))throw new Error('Actor entered blocked terrain');
      }
      return{initiallyMoving,samples,player:{...r.player},target:r.layout.combatCenter};
    });
    assert(route.initiallyMoving,'pointer/touch requests a real route');
    assert(Math.hypot(route.player.x-route.target.x,route.player.y-route.target.y)<.1,'pointer route reaches the ring');
    const traversals=await page.evaluate(()=>{
      const r=window.__dressrosaReview,results=[];
      for(const entry of r.layout.entries){
        if(!r.goTo(entry))throw new Error('Unreachable entry '+entry.id);
        for(let i=0;i<1500&&r.snapshot().pathLength;i++){
          r.step(.02);
          if(!r.navigation.walkable(r.player.x,r.player.y))throw new Error('Water crossing '+entry.id);
        }
        if(Math.hypot(r.player.x-entry.x,r.player.y-entry.y)>.1)throw new Error('Stuck before '+entry.id);
        results.push(entry.id);
      }
      r.goTo(r.layout.combatCenter);
      for(let i=0;i<1500&&r.snapshot().pathLength;i++)r.step(.02);
      return results;
    });
    assert.equal(traversals.length,4,'all cardinal approaches can be traversed');
    await page.locator('#ambient').click();await page.waitForTimeout(40);
    const pausedBefore=await page.evaluate(()=>window.__dressrosaReview.renderer.snapshot().ambientTime);
    await page.waitForTimeout(140);
    const pausedAfter=await page.evaluate(()=>window.__dressrosaReview.renderer.snapshot().ambientTime);
    assert.equal(pausedAfter,pausedBefore,'ambient control freezes the renderer clock');
    await page.locator('#ambient').click();
    await page.emulateMedia({reducedMotion:'reduce'});await page.waitForTimeout(40);
    const reducedBefore=await page.evaluate(()=>window.__dressrosaReview.renderer.snapshot().ambientTime);
    await page.waitForTimeout(140);
    assert.equal(await page.evaluate(()=>window.__dressrosaReview.renderer.snapshot().ambientTime),reducedBefore,
      'reduced motion freezes the environment');
    const bounds=await page.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,
      height:innerHeight,scrollHeight:document.documentElement.scrollHeight,
      canvas:document.querySelector('#scene').getBoundingClientRect().toJSON()}));
    assert(bounds.scrollWidth<=bounds.width,'fixture fits the viewport width');
    assert(bounds.scrollHeight<=bounds.height,'fixture fits the viewport height');
    assert.equal(errors.length,0,errors.join('\n'));
    assert.equal(failures.length,0,failures.join('\n'));
    const output=process.env.MARE_QA_DIR||path.join(require('node:os').tmpdir(),'mare-dressrosa-colosseum');fs.mkdirSync(output,{recursive:true});
    const image=mobile?'browser-mobile.png':'browser-desktop.png';
    await page.screenshot({path:path.join(output,image)});
    return{viewport,mobile,keyboard:!mobile,pointer:true,traversals,pause:true,reducedMotion:true,
      requests:requests.length,errors,failures,capture:image,snapshot:await page.evaluate(()=>window.__dressrosaReview.snapshot())};
  }finally{await context.close();}
}

async function main() {
  const host=await server();let browser;
  try {
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
    const results=[];
    results.push(await inspectViewport(browser,host.url,{width:1366,height:900},false));
    results.push(await inspectViewport(browser,host.url,{width:390,height:844},true));
    const report={executed:true,browser:'Chromium / Playwright',results,
      scope:'Local fixture using the production loader, renderer and movement. No online combat or multiplayer.'};
    const output=process.env.MARE_QA_DIR||path.join(require('node:os').tmpdir(),'mare-dressrosa-colosseum');
    fs.writeFileSync(path.join(output,'browser-verification.json'),JSON.stringify(report,null,2)+'\n');
    console.log(JSON.stringify(report,null,2));
  }finally{if(browser)await browser.close();await new Promise(resolve=>host.listener.close(resolve));}
}

if(require.main===module)main().catch(error=>{console.error(error);process.exitCode=1;});
