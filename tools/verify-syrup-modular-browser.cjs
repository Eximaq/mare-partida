'use strict';
// Start a root static server first: python -m http.server 8765 --bind 127.0.0.1
// Then: NODE_PATH="$CODEX_PRIMARY_RUNTIME_NODE_MODULES" node tools/verify-syrup-modular-browser.cjs
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const out=path.resolve(process.env.SYRUP_REVIEW_DIR||path.join(root,'docs/review/syrup'));
const url=process.env.SYRUP_PREVIEW_URL||'http://127.0.0.1:8765/prototypes/maps/syrup/';
const report={url,scope:'Isolated preview using the shipped Syrup renderer, navigation and camera; no login, production server or save tests.',checks:[],errors:[],requestsFailed:[],screenshots:[]};
const waitFrames=page=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
const snapshot=page=>page.evaluate(()=>SyrupPreview.snapshot());
async function seaHash(page){
  return page.evaluate(()=>{
    const {camera:c}=SyrupPreview.snapshot(),canvas=document.querySelector('#world'),ctx=canvas.getContext('2d');
    const ratio=canvas.width/innerWidth,x=Math.round((40-c.x)*c.zoom*ratio),y=Math.round((1900-c.y)*c.zoom*ratio);
    const pixels=ctx.getImageData(x,y,Math.max(1,Math.round(850*c.zoom*ratio)),Math.max(1,Math.round(300*c.zoom*ratio))).data;
    let hash=2166136261;for(const n of pixels){hash^=n;hash=Math.imul(hash,16777619);}return hash>>>0;
  });
}
async function capture(page,name){await page.screenshot({path:path.join(out,name),animations:'allow'});report.screenshots.push(name);}
(async()=>{
  fs.mkdirSync(out,{recursive:true});
  let browser;
  try{
    browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox','--disable-dev-shm-usage']});
    const context=await browser.newContext({viewport:{width:1536,height:1152},deviceScaleFactor:1,reducedMotion:'no-preference'});
    const page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));
    page.on('requestfailed',r=>report.requestsFailed.push({url:r.url(),error:r.failure()?.errorText}));
    const response=await page.goto(url,{waitUntil:'domcontentloaded'});assert.equal(response.status(),200);
    await page.waitForFunction(()=>globalThis.SyrupPreview?.snapshot().ready||globalThis.SyrupPreview?.snapshot().error,null,{timeout:30000});
    let s=await snapshot(page);assert.equal(s.error,null);assert.equal(s.ready,true);assert.equal(s.walkable,true);report.initial=s;
    report.checks.push('Renderer and Luffy assets ready at the unchanged spawn.');

    await page.getByRole('button',{name:'Visão geral',exact:true}).click();await waitFrames(page);
    const movingA=await seaHash(page);await page.waitForTimeout(450);const movingB=await seaHash(page);
    assert.notEqual(movingA,movingB,'water changes while ambience is active');
    await page.locator('#ambient').click();await waitFrames(page);
    const pausedA=await seaHash(page);await page.waitForTimeout(450);const pausedB=await seaHash(page);
    assert.equal(pausedA,pausedB,'pausing ambience freezes existing water pixels');
    await page.locator('#ambient').click();await page.waitForTimeout(450);assert.notEqual(await seaHash(page),pausedB,'water resumes');
    report.checks.push('Water pixels animate, pause without changing the pose and resume.');

    await page.getByRole('button',{name:'Câmera 100%',exact:true}).click();await waitFrames(page);
    const before=await snapshot(page);await page.keyboard.down('ArrowUp');await page.waitForTimeout(650);await page.keyboard.up('ArrowUp');
    s=await snapshot(page);assert.ok(s.player.y<before.player.y-70,'keyboard movement goes north');assert.equal(s.walkable,true);
    report.checks.push('Keyboard movement uses the real collision navigator.');

    await page.getByRole('button',{name:'Visão geral',exact:true}).click();await waitFrames(page);
    const target=await page.evaluate(()=>MareSyrupLayout.source.goals.find(g=>g.id==='kaya-gate'));
    s=await snapshot(page);await page.mouse.click((target.x-s.camera.x)*s.camera.zoom,(target.y-s.camera.y)*s.camera.zoom);
    await page.waitForFunction(goal=>{const s=SyrupPreview.snapshot();return s.pathLength===0&&Math.hypot(s.player.x-goal.x,s.player.y-goal.y)<1;},target,{timeout:20000});
    s=await snapshot(page);assert.equal(s.walkable,true);report.atGate=s;report.checks.push('Click navigation reaches Kaya’s open gate from the south pier.');
    await capture(page,'Syrup_Visao_Geral.png');

    await page.setViewportSize({width:1366,height:768});await page.getByRole('button',{name:'Câmera 100%',exact:true}).click();await waitFrames(page);
    s=await snapshot(page);assert.equal(s.camera.zoom,1);assert.ok(s.camera.y<before.camera.y-500,'camera follows the journey north');
    await capture(page,'Syrup_Camera_Desktop.png');report.desktop=s;
    await page.locator('#collisions').click();assert.equal(await page.locator('#collisions').getAttribute('aria-pressed'),'true');
    await page.locator('#collisions').click();report.checks.push('Camera follows at 100% and collision overlay toggles.');

    await page.setViewportSize({width:393,height:852});await waitFrames(page);s=await snapshot(page);
    assert.equal(s.camera.zoom,1);assert.equal(s.camera.width,393);
    const layout=await page.evaluate(()=>{
      const controls=document.querySelector('.map-controls').getBoundingClientRect(),help=document.querySelector('.help').getBoundingClientRect();
      return {width:document.documentElement.scrollWidth,controls:{x:controls.x,right:controls.right,bottom:controls.bottom},help:{top:help.top}};
    });
    assert.ok(layout.width<=393);assert.ok(layout.controls.x>=0&&layout.controls.right<=393);assert.ok(layout.controls.bottom<layout.help.top);
    await capture(page,'Syrup_Camera_Mobile.png');report.mobile=s;
    report.checks.push('393 × 852 mobile view stays at 100%, with controls inside the viewport and no overlapping footer.');
    assert.deepEqual(report.errors,[]);assert.deepEqual(report.requestsFailed,[]);
    report.passed=true;console.log(JSON.stringify({passed:true,checks:report.checks.length,output:out},null,2));
  }catch(error){report.passed=false;report.failure=error.stack||String(error);console.error(error);process.exitCode=1;}
  finally{fs.writeFileSync(path.join(out,'browser-verification.json'),JSON.stringify(report,null,2)+'\n');await browser?.close();}
})();
