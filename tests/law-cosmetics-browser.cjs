'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const {preparePostOnboarding}=require('./helpers/post-onboarding-browser.cjs');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
 try{
  const ctx=await browser.newContext({viewport:{width:1366,height:768}});
  await preparePostOnboarding(ctx);
  const page=await ctx.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/game.js*',async route=>{
   const response=await route.fetch();
   const body=(await response.text()).replace('  window.__mareDiagnostics=',"  window.lawQA={get game(){return game},open:openPanel};window.__mareDiagnostics=");
   await route.fulfill({response,body});
  });
  await page.goto(process.env.MARE_TEST_URL,{waitUntil:'domcontentloaded'});
  await page.locator('#characterName').fill('Marujo');
  for(const sel of ['#nextToClass','#nextToAppearance','#createCharacter','[data-confirm-accept]'])await page.locator(sel).click();
  await page.waitForFunction(()=>document.querySelector('#worldLoading').dataset.state==='ready',null,{timeout:90000});
  await page.keyboard.press('Escape');
  const shot=name=>page.screenshot({path:path.join(process.env.MARE_QA_DIR||'tmp',name+'.png')});
  const ids=['law-hair','law-coat','law-jeans','law-boots','law-kikoku'];
  const art=page.waitForResponse(r=>r.url().endsWith('/law/outfit.webp')&&r.ok(),{timeout:60000});
  const original=await page.evaluate(ids=>{
   const g=lawQA.game;
   g.cosmetics.owned=ids.slice();
   lawQA.open('inventory');
   return JSON.stringify([g.equipment,g.attributes,g.classId]);
  },ids);
  await page.locator('[data-inv-tab="visual"]').click();
  for(const id of ids){
   await page.locator('.op-cosmetic-tile[data-inv-visual-id="'+id+'"]').click();
   await page.locator('[data-inv-cosmetic-action="equip"][data-cosmetic-id="'+id+'"]').click();
   await page.waitForFunction(id=>Object.values(lawQA.game.cosmetics.equipped).includes(id),id);
  }
  await art;
  await page.waitForFunction(()=>[...document.querySelectorAll('img[src*="/law/"]')].every(i=>i.naturalWidth));
  await page.waitForTimeout(500);
  const checkIcons=async()=>{
   for(const selector of ['.op-cosmetic-tile .item-icon','.op-cosmetic-slot .item-icon','.op-detail-icon .item-icon']){
    const icons=page.locator('[data-inv-view=visual] '+selector);
    assert.equal(await icons.count(),selector.includes('detail')?1:5);
    for(const background of await icons.evaluateAll(images=>images.map(i=>getComputedStyle(i).backgroundImage))){
     assert.match(background,/rgb\(255, 150, 208\)/,selector+' needs the cosmetic pearl highlight');
    }
   }
  };
  await checkIcons();
  await shot('law-game');
  await page.setViewportSize({width:390,height:844});
  await page.waitForTimeout(450);await shot('law-mobile');
  await checkIcons();
  await page.setViewportSize({width:1366,height:768});
  await page.locator('[data-inv-visual-id="law-kikoku"]').first().click();
  await page.locator('[data-inv-cosmetic-action="unequip"]').click();
  await page.waitForFunction(()=>!lawQA.game.cosmetics.equipped.weapon);
  assert.equal(await page.evaluate(()=>Object.keys(lawQA.game.cosmetics.equipped).length),4);
  assert.equal(await page.evaluate(()=>JSON.stringify([lawQA.game.equipment,lawQA.game.attributes,lawQA.game.classId])),original);
  assert.deepEqual(errors,[]);
  console.log('Five Law cosmetics equipped independently. Restored weapon, equipment and attributes intact.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
