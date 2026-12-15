'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const {preparePostOnboarding}=require('./helpers/post-onboarding-browser.cjs');
const trees=require('../combat-styles.js');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
 try{
  const ctx=await browser.newContext({viewport:{width:1366,height:768}});
  await preparePostOnboarding(ctx);
  const page=await ctx.newPage(),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(r.method()==='POST')writes.push(r.url())});
  await page.route('**/game.js*',async route=>{
   const response=await route.fetch();
   const body=(await response.text()).replace('  window.__mareDiagnostics=',"  window.styleAudit=()=>JSON.stringify([game.classId,game.attributes,game.talents,game.equipment,game.styles,game.combatStyles]);window.__mareDiagnostics=");
   await route.fulfill({response,body});
  });
  await page.goto(process.env.MARE_TEST_URL,{waitUntil:'domcontentloaded'});
  await page.locator('#characterName').fill('Gaivota');
  for(const sel of ['#nextToClass','#nextToAppearance','#createCharacter','[data-confirm-accept]'])await page.locator(sel).click();
  await page.waitForFunction(()=>document.querySelector('#worldLoading').dataset.state==='ready',null,{timeout:90000});
  await page.keyboard.press('Escape');
  assert(!await page.evaluate(()=>!!window.MareCombatStylePreview));
  const before=await page.evaluate(()=>styleAudit());
  await page.locator('#characterMenuTrigger').click();
  await page.locator('[data-character-section=styles]').click();
  const host=page.locator('.cs-preview');
  await host.locator('[data-node="0"]').waitFor({timeout:10000});
  writes.length=0;
  const shot=async name=>{if(process.env.MARE_QA_DIR)await page.screenshot({path:path.join(process.env.MARE_QA_DIR,name+'.png')})};
  for(const [i,t] of trees.entries()){
   if(i%3===0)await host.locator('select').selectOption(t.classId);
   await host.locator('[data-style-index]').nth(i%3).click();
   await host.locator('img').evaluateAll(images=>Promise.all(images.map(img=>img.decode())));
   assert.equal(await host.locator('.cs-art').count(),3);
   await shot('estilo-'+i);
   assert.equal(await host.locator('strong').innerText(),'Em breve');
   await host.evaluate((el,t)=>{
    for(const [j,n] of t.nodes.entries()){
     el.querySelector('[data-node="'+j+'"]').click();
     if(el.querySelector('h3').textContent!==n.name||!el.querySelector('aside').textContent.includes(n.text))throw Error(n.name);
    }
   },t);
  }
  for(const [width,height] of [[1366,768],[390,844],[320,740],[844,390],[568,320]]){
   await page.setViewportSize({width,height});
   const hidden=await host.evaluate(el=>{
    const failures=[];
    const select=el.querySelector('select');
    for(const option of select.options){
     select.value=option.value;select.dispatchEvent(new Event('change'));
     for(const button of el.querySelectorAll('nav button')){
      button.click();
      const area=el.querySelector('.cs-map').getBoundingClientRect();
      const frame=el.parentElement.getBoundingClientRect();
      const nodes=el.querySelectorAll('[data-node]');
      const outside=Array.from(nodes).some(node=>{
       const r=node.getBoundingClientRect();
       return r.top<area.top-1||r.bottom>Math.min(area.bottom,frame.bottom)+1||r.left<area.left||r.right>area.right;
      });
      if(outside||nodes.length!==12||button.querySelector('span').scrollWidth>button.querySelector('span').clientWidth+2)failures.push(button.textContent);
     }
    }
    return failures;
   });
   assert.deepEqual(hidden,[],'Todos os nós visíveis a '+width);
   await host.locator('select').selectOption('sword');
   await host.locator('[data-node="7"]').click();
   await shot('previa-'+width);
   const issues=await host.evaluate(el=>[el,...el.querySelectorAll('nav,aside,.cs-tree,.cs-map,button')].filter(x=>x.scrollWidth>x.clientWidth+2||x.scrollHeight>x.clientHeight+2).map(x=>[x.className||x.tagName,x.clientWidth,x.scrollWidth,x.clientHeight,x.scrollHeight]));
   assert.deepEqual(issues.filter(([name])=>name==='cs-map'||name==='cs-tree'||name==='NAV'),[],String(width));
   assert(await host.locator('[data-node]').count()===12);
  }
  await page.locator('#closePanel').click();
  assert(!await host.isVisible());
  assert.equal(await page.evaluate(()=>styleAudit()),before);
  await page.setViewportSize({width:1366,height:768});
  await page.locator('#characterMenuTrigger').click();
  await page.locator('[data-character-section=styles]').click();
  await host.locator('select').waitFor();
  assert.equal(await host.locator('select').inputValue(),JSON.parse(before)[0]);
  await page.locator('#closePanel').click();
  assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
  console.log('21 árvores, 252 descrições e 5 tamanhos verificados.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
