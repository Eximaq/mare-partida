'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH}),page=await browser.newPage({viewport:{width:1366,height:900}}),errors=[];
 const out=process.env.MARE_QA_DIR||'tmp/achievement-rewards';fs.mkdirSync(out,{recursive:true});
 page.on('pageerror',error=>errors.push(error.message));
 try{
  const source=fs.readFileSync(path.join(__dirname,'../game.js'),'utf8').replace('  window.__mareDiagnostics=','  window.__rewardQA={get game(){return game},open:openPanel,update:updateUI};window.__mareDiagnostics=');
  await page.route('**/game.js*',route=>route.fulfill({contentType:'application/javascript',body:source}));
  await page.goto(process.env.MARE_TEST_URL,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__rewardQA);
  await page.locator('#characterName').fill('Feitos QA');await page.locator('#nextToClass').click();await page.locator('#nextToAppearance').click();await page.locator('#createCharacter').click();await page.locator('[data-confirm-accept]').click();
  await page.waitForFunction(()=>__rewardQA.game);
  await page.locator('#kaizokuGuide').waitFor({state:'visible'});
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await page.locator('[data-kaizoku-guide=skip]').click();
  await page.evaluate(()=>{const g=__rewardQA.game;g.level=10;g.stats.kills=0;g.achievements.claimed=[];__rewardQA.update();__rewardQA.open('character','achievements');});
  assert.equal(await page.locator('[data-achievement-id]').first().getAttribute('data-achievement-id'),'level-0');
  assert.equal(await page.locator('[data-achievement-category=level] .reward-pending-dot').count(),1);
  assert.equal(await page.locator('[data-achievement-category=kills] .reward-pending-dot').count(),0);
  assert.equal(await page.locator('[data-achievement-id=level-0] h3 .reward-pending-dot').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(255, 59, 69)');
  await page.locator('[data-achievement-claim=level-0]').click();
  assert.equal(await page.locator('[data-achievement-id]').first().getAttribute('data-achievement-id'),'level-1');
  assert.equal(await page.locator('[data-achievement-id=level-0] .reward-pending-dot').count(),0);
  await page.evaluate(()=>{window.__priorAchievementCard=document.querySelector('[data-achievement-id=kills-0]');__rewardQA.game.stats.kills=100;__rewardQA.update();});
  assert.equal(await page.locator('[data-achievement-id]').first().getAttribute('data-achievement-id'),'kills-0');
  assert(await page.evaluate(()=>__priorAchievementCard===document.querySelector('[data-achievement-id=kills-0]')));
  assert.equal(await page.locator('[data-achievement-category=kills] .reward-pending-dot').count(),1);
  await page.evaluate(()=>document.fonts.ready);await page.screenshot({path:path.join(out,'achievements-desktop.png')});
  for(const viewport of [{width:390,height:844},{width:844,height:390}]){
   await page.setViewportSize(viewport);
   const button=await page.locator('[data-achievement-claim-all]').boundingBox();assert(button&&button.x>=0&&button.x+button.width<=viewport.width);
   assert(await page.locator('#dialogBody').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
   await page.screenshot({path:path.join(out,`achievements-${viewport.width}.png`)});
  }
  await page.locator('[data-achievement-category=wealth]').click();
  await page.evaluate(()=>{const b=document.querySelector('[data-achievement-claim-all]');b.click();b.click();});
  await page.waitForFunction(()=>document.querySelector('[data-achievement-claim-all]')?.disabled);
  assert.equal(await page.locator('.achievement-journal .reward-pending-dot').count(),0);
  assert.equal(await page.evaluate(()=>MareAchievements.bonus(__rewardQA.game)),4);
  const claimed=await page.evaluate(()=>[...__rewardQA.game.achievements.claimed]);
  await page.reload();await page.waitForFunction(()=>__rewardQA.game);assert.deepEqual(await page.evaluate(()=>__rewardQA.game.achievements.claimed),claimed);
  assert.deepEqual(errors,[]);console.log('Achievement rewards: ready-first ordering, live dots, single and global collection, duplicate click, persistence, desktop/mobile/landscape passed.');
 }catch(error){await page.screenshot({path:path.join(out,'failure.png')}).catch(()=>{});console.error({pageErrors:errors});throw error;}finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
