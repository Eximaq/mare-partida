'use strict';
/* Real browser check for the map review page. Run from any directory. */
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const root=path.resolve(__dirname,'../../../..');
let playwright;
for(const candidate of [process.env.PLAYWRIGHT_MODULE,'playwright','playwright-core',process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES&&path.join(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES,'playwright')].filter(Boolean)){
  try{playwright=require(candidate);break;}catch{}
}
if(!playwright)throw new Error('Playwright indisponível. Defina PLAYWRIGHT_MODULE para sua instalação.');
const contentTypes={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg'};
const output=process.env.BARATIE_REVIEW_DIR;

test('Baratie preview loads its own renderer and preserves navigation, camera, pause and mobile controls',async()=>{
  const server=http.createServer((req,res)=>{
    let pathname;
    try{pathname=decodeURIComponent(new URL(req.url,'http://local').pathname);}catch{res.writeHead(400).end();return;}
    const file=path.resolve(root,'.'+pathname);
    if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
    fs.readFile(file,(error,body)=>{
      if(error){res.writeHead(404).end();return;}
      res.writeHead(200,{'Content-Type':contentTypes[path.extname(file)]||'application/octet-stream'});res.end(body);
    });
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;
  const errors=[];
  try{
    browser=await playwright.chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
    const page=await browser.newPage({viewport:{width:1366,height:768},deviceScaleFactor:1});
    page.on('pageerror',e=>errors.push(e.message));
    const url='http://127.0.0.1:'+server.address().port+'/prototypes/maps/baratie/index.html';
    const response=await page.goto(url);
    assert.equal(response.status(),200,'the standalone Baratie review must be available');
    await page.waitForFunction(()=>globalThis.__baratiePreview?.state.ready,null,{timeout:20000});
    assert.equal(await page.title(),'Baratie · Kaizoku Idle');
    const initial=await page.evaluate(()=>({x:__baratiePreview.hero.x,y:__baratiePreview.hero.y,zoom:__baratiePreview.camera.zoom,storage:localStorage.length}));
    assert.equal(initial.x,1536);assert.equal(initial.y,1952);assert.equal(initial.zoom,1);assert.equal(initial.storage,0);
    const routes=await page.evaluate(()=>{
      const p=__baratiePreview;const report=[];p.state.paused=true;
      for(const district of p.districts){
        p.reset();const result=p.goTo(district.x,district.y);
        for(let i=0;i<2000&&p.state.route.length;i++)p.step(.1);
        report.push({id:district.id,ok:result.ok,distance:Math.hypot(p.hero.x-district.x,p.hero.y-district.y),walkable:p.navigation.walkable(p.hero.x,p.hero.y)});
      }
      p.reset();return report;
    });
    assert.deepEqual(routes.map(p=>p.id),['entrada','salão','convés','cozinha']);
    for(const route of routes){assert.ok(route.ok,route.id);assert.ok(route.walkable,route.id);assert.ok(route.distance<24,route.id+' destination reachable');}
    assert.equal(await page.evaluate(()=>__baratiePreview.navigation.walkable(100,2000)),false,'sea stays blocked');
    await page.getByRole('button',{name:'Visão geral',exact:true}).click();
    assert.equal(await page.evaluate(()=>__baratiePreview.state.overview),true);
    if(output){fs.mkdirSync(output,{recursive:true});await page.screenshot({path:path.join(output,'baratie-overview.png')});}
    await page.getByRole('button',{name:'Acompanhar',exact:true}).click();
    await page.getByRole('button',{name:'Aumentar zoom'}).click();
    assert.equal(await page.evaluate(()=>__baratiePreview.state.zoom),1.05);
    await page.getByRole('button',{name:'Diminuir zoom'}).click();
    await page.getByRole('button',{name:/Ambiente/}).click();
    const pause=await page.evaluate(()=>{
      const p=__baratiePreview;p.renderAt(10);const before=MareBaratieLiving.snapshot().ambientTime;p.renderAt(15);return{before,after:MareBaratieLiving.snapshot().ambientTime,ambient:p.state.ambient};
    });
    assert.equal(pause.ambient,false);assert.equal(pause.after,pause.before,'pausing retains ambient time');
    if(output)await page.screenshot({path:path.join(output,'baratie-desktop.png')});
    const mobile=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:'reduce'});
    mobile.on('pageerror',e=>errors.push(e.message));await mobile.goto(url);
    await mobile.waitForFunction(()=>globalThis.__baratiePreview?.state.ready,null,{timeout:20000});
    assert.equal(await mobile.evaluate(()=>__baratiePreview.state.ambient),false,'reduced-motion initially freezes environment');
    assert.equal(await mobile.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'mobile toolbar stays inside viewport');
    const up=mobile.getByRole('button',{name:'Caminhar para cima'});
    assert.ok(await up.isVisible(),'touch controls are visible');
    const movement=await mobile.evaluate(()=>{
      const p=__baratiePreview;p.state.paused=true;const y=p.hero.y;
      const button=document.querySelector('[data-key="ArrowUp"]');
      button.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:7}));
      for(let i=0;i<10;i++)p.step(.1);
      button.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerId:7}));return{before:y,after:p.hero.y};
    });
    assert.ok(movement.after<movement.before-20,'touch input moves along the gangway');
    if(output)await mobile.screenshot({path:path.join(output,'baratie-mobile.png')});
    assert.deepEqual(errors,[],'no browser errors');
    assert.equal(await mobile.evaluate(()=>localStorage.length),0,'preview does not write saves');
  }finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
});
