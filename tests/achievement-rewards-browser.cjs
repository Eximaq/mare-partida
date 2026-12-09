'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH}),page=await browser.newPage({viewport:{width:1366,height:900}}),errors=[];
 const out=process.env.MARE_QA_DIR||'tmp/achievement-rewards';fs.mkdirSync(out,{recursive:true});
 page.on('pageerror',error=>errors.push(error.message));
 try{
  const source=fs.readFileSync(path.join(__dirname,'../game.js'),'utf8').replace('  window.__mareDiagnostics=','  window.__rewardQA={get game(){return game},open:openPanel,update:updateUI,openWithModalFocus(){currentPanel="character";characterTab="achievements";$("panelOverlay").classList.remove("hidden");renderPanel();}};window.__mareDiagnostics=');
  await page.route('**/game.js*',route=>route.fulfill({contentType:'application/javascript',body:source}));
  await page.goto(process.env.MARE_TEST_URL,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__rewardQA);
  await page.locator('#characterName').fill('Feitos QA');await page.locator('#nextToClass').click();await page.locator('#nextToAppearance').click();await page.locator('#createCharacter').click();await page.locator('[data-confirm-accept]').click();
  await page.waitForFunction(()=>__rewardQA.game);
  await page.locator('#kaizokuGuide').waitFor({state:'visible'});
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await page.locator('[data-kaizoku-guide=skip]').click();
  // The authenticated opening delegates initial focus to MareUI. Exercise the
  // real renderer without the offline branch's explicit focus on a body action.
  await page.evaluate(()=>{const g=__rewardQA.game;g.level=10;g.stats.kills=0;g.achievements.claimed=[];__rewardQA.update();__rewardQA.openWithModalFocus();});
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const collection=page.getByRole('region',{name:'Pontos e resgates de conquistas'});
  assert.equal(await collection.locator('[data-achievement-claim-all]').count(),1,'The points summary offers the global collection action');
  const contextHelp=page.getByRole('button',{name:'Ajuda: Conquistas e resgates'});
  assert.equal(await contextHelp.getAttribute('aria-expanded'),'false','Automatic modal focus must not open secondary help');
  assert.equal(await page.locator('#hudContextHelp').isVisible(),false,'Conquistas opens with the approved uncluttered view');
  assert.equal(await contextHelp.evaluate(el=>document.activeElement===el),false,'The new help trigger must not take automatic opening focus');
  async function checkContextHelp(){
   assert.equal(await contextHelp.count(),1,'The achievements header has one contextual explanation');
   assert.equal(await page.locator('#panelOverlay .kaizoku-context-help:visible').count(),0,'The generic help is replaced only in this view');
   assert.equal(await page.locator('#honorsHeaderNote').count(),0,'The complete general rule is available through contextual help');
   await contextHelp.focus();
   const popup=page.locator('#hudContextHelp');await popup.waitFor({state:'visible'});
   assert.match(await popup.innerText(),/Cada recompensa só pode ser resgatada uma vez\./);
   const box=await popup.boundingBox(),viewport=page.viewportSize();assert(box.x>=0&&box.y>=0&&box.x+box.width<=viewport.width+1&&box.y+box.height<=viewport.height+1);
   await page.keyboard.press('Escape');assert.equal(await popup.isVisible(),false);
   assert.equal(await contextHelp.evaluate(el=>document.activeElement===el),true,'Escape returns focus to the contextual trigger');
   assert.equal(await page.locator('#panelOverlay').isVisible(),true,'Closing the explanation keeps Conquistas open');
   await contextHelp.evaluate(el=>el.blur());
  }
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
  await page.evaluate(()=>document.fonts.ready);await checkContextHelp();await page.screenshot({path:path.join(out,'achievements-desktop.png')});
  for(const viewport of [{width:390,height:844},{width:320,height:700},{width:844,height:390}]){
   await page.setViewportSize(viewport);
   const button=await page.locator('[data-achievement-claim-all]').boundingBox();assert(button&&button.x>=0&&button.x+button.width<=viewport.width);
   assert(await page.locator('#dialogBody').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
   await checkContextHelp();
   await page.screenshot({path:path.join(out,`achievements-${viewport.width}.png`)});
  }
  await page.locator('[data-achievement-category=wealth]').click();
  assert.equal(await contextHelp.count(),1,'Changing the category cannot duplicate the header help');
  assert.equal(await page.locator('.achievement-list [data-achievement-claim]').count(),0,'The filtered category has no ready reward');
  await collection.locator('[data-achievement-claim-all]').evaluate(b=>{b.click();b.click();});
  await page.waitForFunction(()=>document.querySelector('[data-achievement-claim-all]')?.disabled);
  assert.equal(await collection.locator('[data-achievement-points]').textContent(),'4 PT','The global action collects other categories and updates the points summary');
  assert.equal(await page.locator('.achievement-journal .reward-pending-dot').count(),0);
  assert.equal(await page.evaluate(()=>MareAchievements.bonus(__rewardQA.game)),4);
  await checkContextHelp();
  await contextHelp.click();await page.evaluate(()=>__rewardQA.open('character','status'));
  assert.equal(await contextHelp.count(),0,'Leaving Conquistas removes its contextual trigger');
  assert.equal(await page.locator('#hudContextHelp').isVisible(),false,'Leaving Conquistas dismisses the active explanation');
  const claimed=await page.evaluate(()=>[...__rewardQA.game.achievements.claimed]);
  await page.reload();await page.waitForFunction(()=>__rewardQA.game);assert.deepEqual(await page.evaluate(()=>__rewardQA.game.achievements.claimed),claimed);
  assert.deepEqual(errors,[]);console.log('Achievement rewards: ready-first ordering, live dots, single and global collection, duplicate click, persistence, initial modal focus, contextual header/focus/Escape/lifecycle and four viewports passed.');
 }catch(error){await page.screenshot({path:path.join(out,'failure.png')}).catch(()=>{});console.error({pageErrors:errors});throw error;}finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
