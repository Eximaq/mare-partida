'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const root=path.resolve(__dirname,'..');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'}),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/api/akuma/catalog',route=>route.fulfill({status:404,body:'{}'}));
  await page.route('**/__dev_version',route=>route.fulfill({body:'stable'}));
  await page.route('**/game.js*',async route=>{const response=await route.fetch();await route.fulfill({response,body:(await response.text()).replace('  window.__mareDiagnostics=','  window.__rewardQA={get game(){return game},get ui(){return forgeUI},defs:itemDefs,newItem,openPanel,closePanel,render:renderPanel,select:selectInventoryItem};\n  window.__mareDiagnostics=').replaceAll('requestAnimationFrame(frame)','window.__testFrame=frame')});});
  await page.goto(process.env.MARE_TEST_URL,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__rewardQA&&__mareDiagnostics().lobby96.state==='ready',null,{timeout:120000});
  await page.locator('#characterName').fill('Nauta Diária');
  await page.locator('#nextToClass').click();await page.locator('#nextToAppearance').click();await page.locator('#createCharacter').click();await page.locator('[data-confirm-accept]').click();
  await page.locator('[data-kaizoku-guide=skip]').click();
  await page.evaluate(()=>{
   const q=__rewardQA,g=q.game;g.level=50;g.gold=1000000;g.materials=10000;
   const weapon=q.newItem(q.defs.find(d=>d.slot==='weapon'&&d.type==='sword'),50,false,'rare');weapon.plus=5;g.equipment.weapon=weapon;
   const kinds=['laugh-tale-star','kairoseki-anchor','berry-box-small','berry-box-large','daily-equipment-box','daily-epic-equipment-box'];
   g.inventory=kinds.map(key=>({id:key,def:q.defs.findIndex(d=>d.id===key),qty:key.includes('star')||key.includes('anchor')?2:1,level:1,plus:0,locked:false,origin:'Login diário',...(key.includes('star')||key.includes('anchor')?{binding:'character',boundToCharacter:g.characterId}:{})}));
   q.ui.itemId=weapon.id;q.openPanel('forge');
  });
  const boosterHelp=page.locator('.forge-booster-help[data-hud-help]').first();
  await boosterHelp.focus();await page.keyboard.press('Space');
  assert.equal(await boosterHelp.getAttribute('aria-expanded'),'true','Space opens help in the real game');
  assert.equal(await page.locator('#hudContextHelp').isVisible(),true,'Booster explanation is visible above the forge');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#hudContextHelp').isVisible(),false,'Escape closes only the explanation');
  assert.equal(await boosterHelp.evaluate(e=>e===document.activeElement),true,'Closing help restores its trigger focus');
  assert.equal(await page.locator('#panelOverlay').isVisible(),true,'The forge stays open after closing its help');
  await page.locator('[data-forge-booster=success]').focus();await page.keyboard.press('Space');
  assert.equal(await page.locator('[data-forge-booster=success]').getAttribute('aria-pressed'),'true','Space selects the consumable without a game shortcut');
  await page.locator('[data-forge-booster=protection]').click();
  assert.equal(await page.locator('.forge2-chance strong').innerText(),'100%');
  assert.match(await page.locator('.forge-booster-note').innerText(),/preservada/);
  const evidence=process.env.MARE_REWARDS_EVIDENCE;if(evidence)await fs.mkdir(evidence,{recursive:true});
  await page.evaluate(()=>document.fonts.ready);
  await page.waitForFunction(()=>[...document.querySelectorAll('.forge-upgrade-supplements img')].every(i=>i.complete&&i.naturalWidth));
  if(evidence)await page.screenshot({path:path.join(evidence,'forja-consumiveis-desktop.png')});
  await page.evaluate(()=>{Math.random=()=>.999999;});
  await page.locator('[data-forge-action=upgrade]').click();await page.locator('[data-confirm-accept]').click();
  await page.waitForFunction(()=>__rewardQA.game.equipment.weapon.plus===6);
  assert.deepEqual(await page.evaluate(()=>['laugh-tale-star','kairoseki-anchor'].map(id=>__rewardQA.game.inventory.find(i=>i.id===id)?.qty)),[1,2]);
  await page.locator('.forge-presentation button').click();
  await page.waitForFunction(()=>!document.querySelector('.confirmation-overlay'));
  await page.locator('[data-forge-booster=success]').click();
  const seq=await page.evaluate(()=>__rewardQA.game.forgeSeq);
  await page.locator('[data-forge-action=upgrade]').click();await page.locator('[data-confirm-accept]').click();
  await page.waitForFunction(seq=>__rewardQA.game.forgeSeq===seq+1,seq);
  assert.deepEqual(await page.evaluate(()=>({plus:__rewardQA.game.equipment.weapon.plus,anchors:__rewardQA.game.inventory.find(i=>i.id==='kairoseki-anchor').qty})),{plus:6,anchors:1});
  await page.locator('.forge-presentation button').click();await page.waitForFunction(()=>!document.querySelector('.confirmation-overlay'));
  await page.evaluate(()=>{Math.random=()=>0;__rewardQA.openPanel('inventory');__rewardQA.select('berry-box-small');});
  const beforeGold=await page.evaluate(()=>__rewardQA.game.gold);
  await page.locator('[data-open-reward-box]').click();await page.locator('[data-confirm-accept]').click();
  await page.waitForFunction(gold=>__rewardQA.game.gold===gold+1000,beforeGold);
  assert.equal(await page.evaluate(()=>__rewardQA.game.inventory.some(i=>i.id==='berry-box-small')),false);
  await page.evaluate(()=>__rewardQA.select('daily-epic-equipment-box'));
  await page.locator('[data-open-reward-box]').click();await page.locator('[data-confirm-accept]').click();
  await page.waitForFunction(()=>!__rewardQA.game.inventory.some(i=>i.id==='daily-epic-equipment-box'));
  const received=await page.evaluate(()=>__rewardQA.game.inventory.find(i=>i.id.startsWith('reward-')));
  assert.equal(received.level,50);assert.equal(received.rarity,'epic');
  await page.evaluate(()=>__rewardQA.closePanel());
  await page.addStyleTag({path:path.join(root,'apps/account-client/game.css')});
  // Use the actual referral and offer-dock functions, with transport isolated.
  const source=await fs.readFile(path.join(root,'apps/account-client/game-ui.js'),'utf8');
  const start=source.indexOf('  function mountOfferDock('),end=source.indexOf('  function mountBetaAnnouncement(',start);
  await page.addScriptTag({content:'(()=>{const root=globalThis,labels={};'+source.slice(start,end)+';window.__mountRewardDock=mountOfferDock;window.__mountReferrals=mountReferrals;})();'});
  await page.evaluate(()=>{
   const listeners=new Set(),snapshot=MareDailyLogin.snapshot(Date.parse('2026-12-09T18:00:00Z'),[{dayKey:'2026-12-07',claimed:true},{dayKey:'2026-12-08',claimed:true},{dayKey:'2026-12-09',playedMs:10800000}]);
   window.__dailyClient={available:true,controlled:true,busy:false,pending:null,data:{character:{id:__rewardQA.game.characterId},online:{dailyLogin:snapshot}},subscribe(fn){listeners.add(fn);fn();return()=>listeners.delete(fn);},async read(){for(const fn of listeners)fn();},async api(){return {registered:0,qualified:0,claimed:[],link:'https://example.invalid/referral'};},async command(){throw Error('No live daily claims in visual QA');}};
   window.__rewardDock=__mountRewardDock(document.querySelector('.topbar.nautical-profile'),['mainMenu','targetHud','huntXpTracker','floatingChat','hudUtilities','chatCornerToggle','floatingExpedition','journeyToggle'].map(id=>document.getElementById(id)).concat([document.querySelector('.map-label'),document.querySelector('.action-panel')]));
   const beta=document.createElement('button');
   beta.id='betaAnnouncementToggle';
   beta.textContent='Beta';
   __rewardDock.dock.prepend(beta);
   window.__referralDispose=__mountReferrals(__rewardDock.dock,()=>{},__dailyClient);
   window.__loginUI=MareDailyLoginUI.mount(__rewardDock.dock,()=>{},__dailyClient);
  });
  await page.locator('#dailyLoginToggle').waitFor({state:'visible'});
  const measureDock=()=>page.evaluate(()=>{
   const profile=document.querySelector('.topbar.nautical-profile').getBoundingClientRect();
   const dock=document.getElementById('cobyOfferDock').getBoundingClientRect();
   const toggle=document.getElementById('dailyLoginToggle'),label=toggle.querySelector('.referral-label');
   const text=document.createRange();text.selectNodeContents(label);
   const textBox=text.getBoundingClientRect(),toggleBox=toggle.getBoundingClientRect();
   return {profile:profile.toJSON(),dock:dock.toJSON(),
    labelFits:text.getClientRects().length===1&&textBox.left>=toggleBox.left&&textBox.right<=toggleBox.right};
  });
  for(const [width,height] of [[1440,900],[390,844],[320,740],[844,390]]){
   await page.setViewportSize({width,height});
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   const {profile,dock,labelFits}=await measureDock();
   const gap=4;
   assert.ok(dock.left>=gap-1&&dock.right<=width-gap+1&&dock.top>=gap-1&&dock.bottom<=height-gap+1,
    'offer buttons fit at '+width+': '+JSON.stringify(dock));
   assert.ok(dock.left>=profile.right+gap-1||dock.top>=profile.bottom+gap-1,
    'offer buttons leave a gap beside or below the portrait at '+width+': '+JSON.stringify({profile,dock}));
   assert.ok(labelFits,'the daily-login label stays on one line inside its button at '+width);
  }
  await page.setViewportSize({width:1440,height:900});
  const top=await page.locator('#referralToggle').boundingBox(),below=await page.locator('#dailyLoginToggle').boundingBox();
  assert.ok(below.y>=top.y+top.height&&Math.abs(top.x-below.x)<1,'Daily login is immediately below Indicar in its real dock');
  assert.ok(Math.abs(top.width-below.width)<1&&Math.abs(top.height-below.height)<1,'Companion buttons share the existing dimensions');
  await page.locator('#dailyLoginToggle').click();
  await page.waitForFunction(()=>[...document.querySelectorAll('#dailyLoginDialog img')].every(i=>i.complete&&i.naturalWidth));
  assert.equal(await page.locator('[data-login-day]').count(),7);
  assert.equal(await page.locator('[data-login-claim]').isEnabled(),true);
  for(const [width,height,label] of [[1440,900,'desktop'],[390,844,'mobile']]){
   await page.setViewportSize({width,height});
   assert.equal(await page.locator('#dailyLoginDialog').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
   if(evidence)await page.screenshot({path:path.join(evidence,'login-diario-'+label+'.png')});
  }
  await page.locator('[data-login-close]').click();
  assert.equal(await page.locator('#dailyLoginToggle').isVisible(),true);
  if(evidence)await page.screenshot({path:path.join(evidence,'login-diario-acesso-mobile.png')});
  await page.locator('#dailyLoginToggle').click();
  assert.equal(await page.locator('#dailyLoginDialog').evaluate(el=>el.open),true,'The mobile button remains reachable beside the existing HUD');
  await page.locator('[data-login-close]').click();
  await page.evaluate(()=>{__loginUI.dispose();__referralDispose();__rewardDock.dispose();});
  assert.deepEqual(errors,[]);
  console.log('Actual game flow: selected boosters, guaranteed upgrade, protected failure, Berry opening, level-50 epic equipment and daily HUD below Indicar passed.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
