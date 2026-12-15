'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const path=require('node:path');
const {preparePostOnboarding}=require('./helpers/post-onboarding-browser.cjs');

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
 try{
  const context=await browser.newContext({viewport:{width:1366,height:768}});
  await preparePostOnboarding(context);
  const page=await context.newPage(),errors=[],failures=[];
  page.on('pageerror',error=>errors.push(error.message));
  const capture=async name=>{
   if(process.env.MARE_QA_DIR)await page.screenshot({path:path.join(process.env.MARE_QA_DIR,name+'.png')});
  };
  await page.route('**/game.js*',async route=>{
   const response=await route.fetch();
   await route.fulfill({response,body:(await response.text()).replace('  window.__mareDiagnostics=',
    '  window.panelsQA={get game(){return game},openPanel,closePanel,renderPortrait,updateUI};window.__mareDiagnostics=')});
  });
  await page.goto(process.env.MARE_TEST_URL||'http://127.0.0.1:8271/',{waitUntil:'domcontentloaded',timeout:120000});
  await page.waitForFunction(()=>window.panelsQA&&__mareDiagnostics().lobby96.state==='ready',null,{timeout:90000});
  await page.locator('#characterName').fill('Bento');
  for(const selector of ['#nextToClass','#nextToAppearance','#createCharacter','[data-confirm-accept]'])await page.locator(selector).click();
  await page.waitForFunction(()=>document.querySelector('#worldLoading').dataset.state==='ready',null,{timeout:90000});
  await page.evaluate(()=>{panelsQA.closePanel();panelsQA.game.level=35;panelsQA.updateUI()});
  for(const [width,height] of [[1366,768],[390,844]]){
   await page.setViewportSize({width,height});
   await page.locator('#characterPosterToggle').click();
   await page.waitForFunction(()=>{
    panelsQA.renderPortrait();
    const c=document.querySelector('#wantedPortrait');
    return c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4===3&&v>0);
   });
   await capture('cartaz-'+width);
   const face=await page.locator('#wantedPortrait').evaluate(c=>{
    const ctx=c.getContext('2d'),pixels=ctx.getImageData(0,0,c.width,c.height).data;
    let top=c.height,bottom=0;
    for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++)if(pixels[4*(y*c.width+x)+3]>128){top=Math.min(top,y);bottom=Math.max(bottom,y)}
    const style=getComputedStyle(c),clip=style.clipPath.match(/[0-9.]+/g)?.map(Number)||[0,0,0];
    const chin=top+(bottom-top)*.44;
    return {top,bottom,visible:clip[0]*c.height/100<=top+2&&chin<=c.height*(1-clip[2]/100),
      height:(chin-top)/c.height*c.getBoundingClientRect().height};
   });
   if(!face.visible||face.height<32)failures.push({width,face});
   await page.keyboard.press('Escape');
   await page.evaluate(()=>panelsQA.openPanel('character','achievements'));
   await page.locator('.achievement-entry').first().waitFor();
   await capture('conquistas-'+width);
   const levels=page.locator('[data-achievement-category=level]');
   if(!await levels.locator('[data-category-count]').count())failures.push({width,missing:'category progress'});
   else{
    await levels.click();
    const list=page.locator('.achievement-list');
    const total=await list.locator('article:not([data-state=unavailable])').count();
    const done=await list.locator('article:is([data-state=claimed],[data-state=ready])').count();
    assert.equal(await levels.locator('[data-category-count]').innerText(),done+' / '+total);
   }
   await page.evaluate(()=>{
    panelsQA.closePanel();
    Object.assign(panelsQA.game.impelDown,{cleared:24,dailyStart:15,dailyCleared:24,claimed:[15,16,17,18,19,20,21,22,23]});
    panelsQA.openPanel('prison');
   });
   await page.locator('.prison-window').waitFor();
   await capture('prisao-'+width);
   const aligned=await page.locator('.voyage-hd-mode .dialog-header').evaluate(el=>{
    const center=q=>{const r=el.querySelector(q).getBoundingClientRect();return r.top+r.height/2};
    return Math.abs(center('.kaizoku-context-help')-center('#closePanel'))<=4;
   });
   if(!aligned)failures.push({width,missing:'help in header'});
   const selected=await page.locator('[data-prison-floor][aria-pressed=true]').getAttribute('data-prison-floor');
   const mark=page.locator('[data-prison-milestone="'+selected+'"]');
   if(await mark.getAttribute('aria-current')!=='true')failures.push({width,missing:'selected reward'});
   if(!await mark.evaluate(el=>{const r=el.getBoundingClientRect(),parent=el.parentElement.getBoundingClientRect();return r.top>=parent.top-1&&r.bottom<=parent.bottom+1}))failures.push({width,missing:'reward in view'});
   assert.equal(await page.locator('.prison-window').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
   await page.evaluate(()=>panelsQA.closePanel());
  }
  assert.deepEqual(errors,[]);
  assert.deepEqual(failures,[]);
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
