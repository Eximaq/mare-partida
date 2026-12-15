const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');const {chromium}=require('playwright');
const out=process.env.MARE_QA_DIR||path.join(require('node:os').tmpdir(),'mare-contracts-hd');
(async()=>{await fs.mkdir(out,{recursive:true});const b=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});try{
const context=await b.newContext({hasTouch:true,viewport:{width:1672,height:940}}),p=await context.newPage(),errors=[],missing=[];
p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.status()===404&&/assets\/ui\/contracts-hd/.test(r.url()))missing.push(r.url())});
await p.route('**/api/akuma/catalog',r=>r.fulfill({status:404,body:'{}'}));await p.route('**/__dev_version',r=>r.fulfill({body:'stable'}));
await p.route('**/game.js*',async r=>{const a=await r.fetch();await r.fulfill({response:a,body:(await a.text()).replace('  window.__mareDiagnostics=','  window.__contractsQA={get game(){return game},defs:questDefs,openPanel,refresh:updateUI,claim:claimQuest};\n  window.__mareDiagnostics=').replaceAll('requestAnimationFrame(frame)','window.__testFrame=frame')})});
await p.goto(process.env.MARE_TEST_URL||'http://127.0.0.1:8123/');await p.waitForFunction(()=>window.__contractsQA&&__mareDiagnostics().lobby96.state==='ready',null,{timeout:90000});
await p.locator('#characterName').fill('Contratos QA');await p.locator('#nextToClass').click();await p.locator('#nextToAppearance').click();await p.locator('#createCharacter').click();await p.locator('[data-confirm-accept]').click();
await p.locator('[data-kaizoku-guide=skip]').click();
await p.evaluate(()=>{const q=__contractsQA,g=q.game;g.level=20;g.stats.crab=3;g.stats.bandit=5;g.stats.boss=1;g.claimed=['boss'];g.hunts.areas.beach.kills=3;g.hunts.areas.beach.bosses=1;q.openPanel('contracts')});
await p.evaluate(()=>document.fonts.ready);await p.waitForFunction(()=>[...document.querySelectorAll('#panelOverlay img')].every(i=>i.complete&&i.naturalWidth));
assert.equal(await p.locator('[data-contract-id]').count(),2);
const goal=async id=>Number(await p.locator('[data-contract-id="'+id+'"] [role=progressbar]').getAttribute('aria-valuemax'));
const dailyGoals=[await goal('daily-combat'),await goal('daily-berry')];
await p.locator('[data-contract-period="weekly"]').click();assert.equal(await p.locator('[data-contract-id]').count(),2);assert.deepEqual([await goal('weekly-combat'),await goal('weekly-berry')],dailyGoals.map(n=>n*7));assert.equal(await p.locator('[data-contract-id="weekly-combat"] h3').innerText(),'Monstros derrotados');
await p.locator('[data-contract-period="journey"]').click();assert.equal(await p.locator('[data-contract-id]').count(),10);assert.equal(await p.locator('[data-contract-total]').innerText(),'3 / 10');
assert.equal(await p.locator('[data-contract-id="crab"] [data-contract-count]').innerText(),'3 / 6');assert.equal(await p.locator('[data-contract-id="crab"] [role=progressbar] i').evaluate(e=>e.style.width),'50%');
assert.equal(await p.locator('[data-contract-id="boss"]').getAttribute('data-state'),'claimed');assert.equal(await p.locator('[data-contract-id="bandit"]').getAttribute('data-state'),'ready');
for(const [selector,ratio] of [['[data-contract-id="crab"] .contract-progress',.5],['[data-contract-total-bar]',.3]]){
 const {track,fill}=await p.locator(selector).evaluate(el=>({track:el.getBoundingClientRect().width,fill:el.firstElementChild.getBoundingClientRect().width}));
 assert(track>0&&Math.abs(fill-track*ratio)<1,'A barra deve refletir a contagem visível '+selector+' '+JSON.stringify({track,fill}));
}
const before=await p.evaluate(()=>JSON.stringify(__contractsQA.game));await p.evaluate(()=>{window.__list=document.querySelector('.contracts-list');window.__card=document.querySelector('[data-contract-id="crab"]');window.__nami=document.querySelector('.contracts-art img');});
for(const period of ['monthly']){await p.locator('[data-contract-period="'+period+'"]').click();assert.equal(await p.locator('[data-contract-id]').count(),0);assert.equal(await p.locator('[data-contract-total]').innerText(),'0 / 0');assert.equal(await p.locator('[data-claim]').count(),0);assert.equal(await p.locator('[data-contract-total-bar] i').evaluate(e=>e.style.width),'0%');assert(await p.locator('.contracts-empty').isVisible());}
await p.locator('[data-contract-period="journey"]').click();assert.equal(await p.locator('[data-contract-total]').innerText(),'3 / 10');assert.equal(await p.evaluate(()=>JSON.stringify(__contractsQA.game)),before);
assert(await p.evaluate(()=>window.__list===document.querySelector('.contracts-list')&&window.__nami===document.querySelector('.contracts-art img')));
await p.evaluate(()=>{window.__card=document.querySelector('[data-contract-id="crab"]');__contractsQA.game.stats.crab=6;__contractsQA.refresh()});assert.equal(await p.locator('[data-contract-total]').innerText(),'4 / 10');assert(await p.evaluate(()=>window.__card===document.querySelector('[data-contract-id="crab"]')));
await p.evaluate(()=>{window.__mutations=[];window.__watch=new MutationObserver(xs=>__mutations.push(...xs));__watch.observe(document.querySelector('[data-contract-board]'),{subtree:true,attributes:true,childList:true,characterData:true});__contractsQA.refresh()});assert.equal(await p.evaluate(()=>__mutations.length),0);await p.evaluate(()=>__watch.disconnect());
const reward=await p.evaluate(()=>({gold:__contractsQA.game.gold,xp:__contractsQA.game.xp,inventory:JSON.stringify(__contractsQA.game.inventory)}));
await p.locator('[data-contract-id="bandit"] [data-claim]').click();assert.equal(await p.evaluate(()=>__contractsQA.game.gold),reward.gold+125);assert.equal(await p.evaluate(()=>__contractsQA.game.xp),reward.xp+100);assert.equal(await p.locator('[data-contract-id="bandit"]').getAttribute('data-state'),'claimed');
const paid=await p.evaluate(()=>JSON.stringify(__contractsQA.game));await p.evaluate(()=>__contractsQA.claim('bandit'));assert.equal(await p.evaluate(()=>JSON.stringify(__contractsQA.game)),paid);
await p.evaluate(()=>{const q=__contractsQA;for(const d of q.defs){if(d.area)q.game.hunts.areas[d.area][d.metric]=Math.max(q.game.hunts.areas[d.area][d.metric]||0,d.target);else q.game.stats[d.stat]=d.target;}q.refresh()});
assert.equal(await p.locator('[data-contract-total]').innerText(),'10 / 10');assert.equal(await p.evaluate(()=>JSON.stringify(__contractsQA.game.inventory)),reward.inventory);assert.equal(await p.locator('[data-claim-final]').count(),0);assert.equal(await p.locator('.contracts-final').isVisible(),false,'Jornada has no final reward placeholder');
// The bulk action reaches pending rewards in other tabs, survives a failed save, and pays each only once.
await p.locator('[data-contract-period="monthly"]').click();
const bulkBefore=await p.evaluate(()=>{const q=__contractsQA;return {gold:q.game.gold,claimed:[...q.game.claimed],reward:q.defs.filter(d=>!q.game.claimed.includes(d.id)).reduce((sum,d)=>sum+d.gold,0)}});
assert(await p.locator('[data-contract-claim-all]').isVisible());
assert.equal(await p.locator('[data-contract-period="journey"] .reward-pending-dot').count(),1);
await p.evaluate(()=>{window.__originalSetItem=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key==='mare-partida-save-v1')throw Error('Fixture: storage unavailable');return __originalSetItem.call(this,key,value)};document.querySelector('[data-contract-claim-all]').click()});
await p.waitForFunction(()=>!MareContractsBoard.claiming);
assert.equal(await p.evaluate(()=>__contractsQA.game.gold),bulkBefore.gold);
assert.deepEqual(await p.evaluate(()=>__contractsQA.game.claimed),bulkBefore.claimed);
await p.evaluate(()=>{Storage.prototype.setItem=__originalSetItem;const button=document.querySelector('[data-contract-claim-all]');button.click();button.click()});
await p.waitForFunction(()=>!MareContractsBoard.claiming&&document.querySelector('[data-contract-claim-all]')?.disabled);
assert.equal(await p.evaluate(()=>__contractsQA.game.gold),bulkBefore.gold+bulkBefore.reward);
assert.equal(await p.evaluate(()=>__contractsQA.game.claimed.length),10);
assert.equal(await p.locator('[data-contract-board] .reward-pending-dot').count(),0);
await p.locator('[data-contract-period="weekly"]').click();await p.keyboard.press('Escape');await p.keyboard.press('c');assert.equal(await p.locator('[data-contract-period="weekly"]').getAttribute('aria-pressed'),'true');await p.locator('[data-contract-period="journey"]').click();
// Jornada claims persist across reload and recurring cycle rollover.
await p.reload();await p.locator('#gameLoading').waitFor({state:'hidden'});await p.waitForFunction(()=>window.__contractsQA&&document.getElementById('startOverlay').classList.contains('hidden'));await p.keyboard.press('c');await p.locator('[data-contract-period="journey"]').click();assert.equal(await p.locator('[data-contract-id="bandit"]').getAttribute('data-state'),'claimed');
await p.evaluate(()=>{Date.now=()=>9999999999999;__contractsQA.refresh()});assert.equal(await p.locator('[data-contract-id="bandit"]').getAttribute('data-state'),'claimed');
const initialCount=await p.evaluate(()=>document.querySelectorAll('[data-contract-board]').length);assert.equal(initialCount,1);
for(let i=0;i<12;i++){await p.keyboard.press('Escape');await p.keyboard.press('c')}assert.equal(await p.locator('[data-contract-board]').count(),1);assert.equal(await p.locator('.contracts-art img').count(),1);
for(const [width,height] of [[1920,1080],[1672,940],[1366,768],[1280,720],[1024,768],[393,852],[360,800],[320,568],[844,390]]){
 await p.setViewportSize({width,height});await p.locator('[data-contract-period="daily"]').click();
 const layout=await p.locator('[data-contract-board]').evaluate(e=>{const r=e.getBoundingClientRect(),d=e.closest('.dialog').getBoundingClientRect(),a=e.querySelector('.contracts-art').getBoundingClientRect(),list=e.querySelector('.contracts-list'),footer=e.querySelector('.contracts-footer').getBoundingClientRect();return {columns:new Set([...list.querySelectorAll(".contract-card")].map(row=>Math.round(row.getBoundingClientRect().left))).size,overflow:e.scrollWidth>e.clientWidth+1,contained:r.x>=d.x&&r.right<=d.right&&r.bottom<=d.bottom,art:a.width? a.x>list.getBoundingClientRect().right:true,footer:footer.bottom<=d.bottom,artPointer:getComputedStyle(e.querySelector('.contracts-art')).pointerEvents}});
 assert(!layout.overflow&&layout.contained&&layout.art&&layout.footer,JSON.stringify({width,height,...layout}));assert.equal(layout.artPointer,'none');if(width>=980)assert.equal(layout.columns,1,'Contratos aparecem em uma lista ao lado da ilustração');
 await p.mouse.move(1,1);await p.screenshot({path:out+'/contracts-'+width+'x'+height+'.png'});
}
await p.setViewportSize({width:1672,height:940});await p.evaluate(()=>{const g=__contractsQA.game;g.stats.crab=3;g.stats.bandit=5;g.stats.boss=1;g.claimed=['boss'];for(const a of Object.values(g.hunts.areas)){a.kills=0;a.bosses=0}g.hunts.areas.beach.kills=3;g.hunts.areas.beach.bosses=1;__contractsQA.refresh()});await p.mouse.move(1,1);await p.waitForFunction(()=>document.getElementById('toastContainer').childElementCount===0,null,{timeout:5000});await p.screenshot({path:out+'/contracts-final.png'});
console.log('Typography',await p.locator('#dialogTitle').evaluate(e=>getComputedStyle(e).fontFamily));
assert.deepEqual(errors,[]);assert.deepEqual(missing,[]);console.log('Contracts: real catalog/rewards, weekly ×7, Jornada, empty monthly, aggregate, claim once, claim-all across tabs, duplicate clicks, failed-save rollback, progress refresh without rebuilding, no final prize, persistence across recurring cycle rollover, repeated opens, 9 viewports passed');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
