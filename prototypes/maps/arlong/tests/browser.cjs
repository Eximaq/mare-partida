'use strict';
/* Real-browser checks for the review page. No account data, backend or saves. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { createRequire } = require('node:module');
const repo = path.resolve(__dirname, '../../../..');
const output = process.env.MARE_QA_DIR || path.resolve(repo, '../arlong-preview-review');
let playwright;
try { playwright = require('playwright'); }
catch {
  if (!process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES) throw new Error('Playwright is required for this optional browser check.');
  playwright = createRequire(path.join(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES, 'runtime.cjs'))('playwright');
}
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.png':'image/png', '.jpg':'image/jpeg', '.json':'application/json' };
const server = http.createServer((req,res) => {
  let file;
  try { file = path.resolve(repo, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname)); }
  catch { res.writeHead(400).end(); return; }
  if (!file.startsWith(repo + path.sep)) { res.writeHead(403).end(); return; }
  fs.stat(file, (error, stat) => {
    if (error || !stat.isFile()) { res.writeHead(404).end('Not found'); return; }
    res.writeHead(200, {'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control':'no-store'});
    fs.createReadStream(file).pipe(res);
  });
});
const overlap = (a,b) => Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x)>1 && Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y)>1;
async function checkNoOverlap(page, selectors) {
  const rectangles = await Promise.all(selectors.map(async selector => ({selector,box:await page.locator(selector).boundingBox()})));
  for (let i=0;i<rectangles.length;i++) for(let j=i+1;j<rectangles.length;j++) {
    const a=rectangles[i],b=rectangles[j];
    if(a.box && b.box) assert(!overlap(a.box,b.box), `Controls overlap: ${a.selector} / ${b.selector}`);
  }
}
(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  const errors=[],missing=[];
  const report={browser:'Chromium / Playwright',desktop:{},mobile:{},errors,missing};
  try {
    const executable = process.env.CHROMIUM_PATH || (fs.existsSync('/usr/lib/chromium/chromium') ? '/usr/lib/chromium/chromium' : undefined);
    browser = await playwright.chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
    const address=`http://127.0.0.1:${server.address().port}/prototypes/maps/arlong/index.html`;
    const context=await browser.newContext({viewport:{width:1366,height:768},deviceScaleFactor:1});
    const page=await context.newPage();
    page.on('pageerror',error=>errors.push(error.message));
    page.on('response',response=>{if(response.status()>=400)missing.push({status:response.status(),url:response.url()});});
    const response=await page.goto(address,{waitUntil:'load'});
    assert.equal(response.status(),200,'Arlong review page must be available');
    await page.waitForFunction(()=>globalThis.__arlongPreview?.state.ready,{timeout:60000});
    fs.mkdirSync(output,{recursive:true});
    const starting=await page.evaluate(()=>{
      const p=__arlongPreview;
      return {hero:{x:p.hero.x,y:p.hero.y},walkable:p.navigation.walkable(p.hero.x,p.hero.y),renderer:MareArlongPark.state(),objects:p.objects.length};
    });
    assert(starting.walkable,'The arrival point must be walkable');
    assert.equal(starting.renderer,'ready');
    assert(starting.objects>0,'The real modular renderer must supply scenery objects');
    report.desktop.starting=starting;
    await page.screenshot({path:path.join(output,'Arlong_Porto_Desktop.png')});
    await page.getByRole('button',{name:'Pátio',exact:true}).click();
    const courtyard=await page.evaluate(()=>({x:__arlongPreview.hero.x,y:__arlongPreview.hero.y}));
    assert(courtyard.y<1200,'Pátio must show the northern courtyard without a long walk');
    await page.screenshot({path:path.join(output,'Arlong_Patio_Desktop.png')});
    await page.locator('#park-canvas').focus();
    await page.keyboard.down('ArrowDown');
    await page.waitForTimeout(250);
    await page.keyboard.up('ArrowDown');
    const moved=await page.evaluate(()=>({x:__arlongPreview.hero.x,y:__arlongPreview.hero.y}));
    assert(moved.y>courtyard.y+10,'Keyboard input must move the avatar on the actual navigation mesh');
    const routes=await page.evaluate(()=>{
      const p=__arlongPreview;
      return MareMapExportData.arlong.districts.map(d=>({id:d.id,length:p.navigation.path(p.hero,d).length}));
    });
    assert(routes.every(route=>route.length>0),'All four districts must remain reachable');
    report.desktop.routes=routes;
    for(let i=0;i<5;i++) await page.getByRole('button',{name:'Aumentar zoom',exact:true}).click({force:true,timeout:1000}).catch(()=>{});
    assert.equal(await page.locator('#zoom-value').textContent(),'110%','Zoom must stop at 110%');
    for(let i=0;i<6;i++) await page.getByRole('button',{name:'Diminuir zoom',exact:true}).click({force:true,timeout:1000}).catch(()=>{});
    assert.equal(await page.locator('#zoom-value').textContent(),'90%','Zoom must stop at 90%');
    await page.getByRole('button',{name:'Visão geral',exact:true}).click();
    await page.screenshot({path:path.join(output,'Arlong_Visao_Geral.png')});
    assert.equal(await page.locator('#overview').getAttribute('aria-pressed'),'true');
    await page.getByRole('button',{name:'Ambiente',exact:false}).click();
    assert.equal(await page.locator('#ambient').getAttribute('aria-pressed'),'false');
    const mobileContext=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:'reduce'});
    const mobile=await mobileContext.newPage();
    mobile.on('pageerror',error=>errors.push(error.message));
    mobile.on('response',response=>{if(response.status()>=400)missing.push({status:response.status(),url:response.url()});});
    await mobile.goto(address,{waitUntil:'load'});
    await mobile.waitForFunction(()=>globalThis.__arlongPreview?.state.ready,{timeout:60000});
    assert.equal(await mobile.locator('#ambient').getAttribute('aria-pressed'),'false','Reduced motion must pause the environment on entry');
    assert(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'The mobile page must not overflow horizontally');
    await checkNoOverlap(mobile,['.brand','.controls','.map-card','.touch-pad']);
    await mobile.getByRole('button',{name:'Pátio',exact:true}).tap();
    const target=await mobile.evaluate(()=>{
      const p=__arlongPreview,rect=document.getElementById('park-canvas').getBoundingClientRect();
      return {x:rect.left+(p.hero.x-p.camera.x)*p.camera.zoom,y:rect.top+(p.hero.y+80-p.camera.y)*p.camera.zoom};
    });
    await mobile.touchscreen.tap(target.x,target.y);
    await mobile.waitForTimeout(700);
    const mobileMove=await mobile.evaluate(()=>({x:__arlongPreview.hero.x,y:__arlongPreview.hero.y,walkable:__arlongPreview.navigation.walkable(__arlongPreview.hero.x,__arlongPreview.hero.y)}));
    assert(mobileMove.walkable && mobileMove.y>1035,'Touching the floor must move the avatar along the real walkable area');
    report.mobile={viewport:{width:390,height:844},reducedMotion:true,movement:mobileMove,controlsOverlap:false,horizontalOverflow:false};
    await mobile.screenshot({path:path.join(output,'Arlong_Patio_Mobile.png')});
    assert.deepEqual(errors,[],'No browser errors');
    assert.deepEqual(missing,[],'No missing preview dependencies');
    fs.writeFileSync(path.join(output,'browser-verification.json'),JSON.stringify(report,null,2)+'\n');
    console.log(JSON.stringify({...report,output},null,2));
  } finally { await browser?.close(); await new Promise(resolve=>server.close(resolve)); }
})().catch(error=>{console.error(error);process.exitCode=1;});
