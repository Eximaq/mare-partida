'use strict';
// Real voyage rendering and loot controls; only preference persistence is a fixture.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path');
const {createServer}=require('node:http');
const {chromium}=require('playwright');
const V=require('../voyage-ui.js'),A=require('../archipelago.js');
const root=path.resolve(__dirname,'..'),evidence=process.env.MARE_QA_DIR;
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2','.svg':'image/svg+xml'};
async function fixture(){
 const index=await fs.readFile(path.join(root,'index.html'),'utf8');
 const styles=[...index.matchAll(/<link[^>]+rel="stylesheet"[^>]*>/g)].map(m=>m[0]).join('\n');
 const region=A.regions[0],selected=A.get('conchas');
 const ui=V.voyage({region,regions:A.regions,islands:A.list(region.id),selected,game:{level:50,area:'beach',preferences:{}},scene:'lobby',canTravel:true,travelReady:true,huntXpMultiplier:.5});
 return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,">${styles}</head><body><main id="app" class="app-shell hud-nautical"><div id="panelOverlay" class="overlay hud-density voyage-hd-mode voyage-mode" data-ui-panel="map" role="dialog" aria-modal="true" aria-label="Mapa do Arquipélago"><div class="dialog"><div class="dialog-header"><div><small>KAIZOKU IDLE · MENU</small><h2 id="dialogTitle">Mapa do Arquipélago</h2>${ui.tabs}</div><button id="closePanel" class="close-button" type="button" aria-label="Fechar janela">×</button></div><div id="dialogBody" class="dialog-body">${ui.body}</div></div></div></main><script src="/ui-system.js"></script><script src="/hud-context-help.js"></script><script src="/berry-costs.js"></script><script src="/forge-system.js"></script><script src="/inventory-batch.js"></script><script src="/loot-automation.js"></script><script src="/loot-automation-ui.js"></script><script>
 window.qa={calls:[],fail:false,ready:true,pending:null,mapCloses:0};
 window.currentSettings=JSON.parse(localStorage.getItem('loot-fixture')||'null');
 MareUI.upgrade(document.getElementById('panelOverlay'));
 MareUI.bindModal(document.getElementById('panelOverlay'),()=>qa.mapCloses++);
 window.bindLootFixture=()=>MareLootAutomationUI.bind(document.getElementById('dialogBody'),{
   getSettings:()=>currentSettings,canSave:()=>qa.ready,
   onSave:async value=>{qa.calls.push(value);if(qa.pending)await qa.pending;if(qa.fail)return false;currentSettings=value;localStorage.setItem('loot-fixture',JSON.stringify(value));return true;}
 });bindLootFixture();</script></body></html>`;
}
const viewports=[
 {width:1440,height:900},{width:1366,height:768},{width:390,height:844},{width:360,height:640},
 {width:320,height:568},{width:844,height:390},{width:667,height:375},{width:568,height:320}
];
async function layoutProblems(page){
 return page.evaluate(()=>{
  const issues=[],form=document.getElementById('huntLootSettings'),rect=el=>el.getBoundingClientRect();
  const describe=el=>el.id||el.getAttribute('name')||el.getAttribute('data-loot-save')||el.className||el.tagName;
  const rounded=r=>({x:Math.round(r.x),y:Math.round(r.y),width:Math.round(r.width),height:Math.round(r.height)});
  const inside=(a,b)=>a.left>=b.left-1&&a.right<=b.right+1&&a.top>=b.top-1&&a.bottom<=b.bottom+1;
  const viewport={left:0,top:0,right:innerWidth,bottom:innerHeight};
  const actions=document.querySelector('.voyage-destination-actions'),travel=actions.querySelector('.dungeon-travel'),gear=actions.querySelector('[data-loot-settings-toggle]');
  const ar=rect(actions),tr=rect(travel),gr=rect(gear),as=getComputedStyle(actions);
  const scale=ar.width/actions.offsetWidth;
  const right=ar.right-(parseFloat(as.paddingRight)+parseFloat(as.borderRightWidth))*scale;
  const left=ar.left+(parseFloat(as.paddingLeft)+parseFloat(as.borderLeftWidth))*scale;
  const gap=(parseFloat(as.columnGap)||0)*scale;
  if(Math.abs(tr.left-left)>1||Math.abs(gr.right-right)>1||Math.abs(gr.left-tr.right-gap)>1)
   issues.push({problem:'Travel must fill the available row beside its gear',actions:rounded(ar),travel:rounded(tr),gear:rounded(gr),gap});
  if(!inside(tr,viewport)||!inside(gr,viewport))issues.push({problem:'Travel and gear must remain visible',travel:rounded(tr),gear:rounded(gr)});
  if(form.hidden)return issues;
  const fr=rect(form);
  if(!inside(fr,viewport))issues.push({problem:'Loot HUD must fit the viewport',bounds:rounded(fr)});
  // Measure before clicking/focusing a control: Playwright auto-scroll must not hide clipping.
  for(const el of [form,...form.querySelectorAll('div,fieldset,header,p')]){
   if(!el.getClientRects().length)continue;
   const style=getComputedStyle(el),x=el.scrollWidth-el.clientWidth,y=el.scrollHeight-el.clientHeight;
   if((x>1&&['auto','scroll'].includes(style.overflowX))||(y>1&&['auto','scroll'].includes(style.overflowY)))
    issues.push({problem:'Loot HUD must not have a scrollable content area',element:describe(el),overflowX:x,overflowY:y});
   if(el.scrollTop||el.scrollLeft)issues.push({problem:'Loot controls must be visible without scrolling',element:describe(el),scrollTop:el.scrollTop,scrollLeft:el.scrollLeft});
  }
  const controls=[...form.querySelectorAll('button,input')].map(el=>el.matches('[type=radio],[type=checkbox]')?el.closest('label'):el);
  for(const el of new Set(controls)){
   const r=rect(el),name=el.textContent.trim()||describe(el);
   if(r.width<=0||r.height<=0||!inside(r,fr)||!inside(r,viewport))issues.push({problem:'Loot control is clipped or hidden',control:name,bounds:rounded(r)});
   // Hit testing also detects clipping by ancestors and another control covering this one.
   const cx=r.left+r.width/2,cy=r.top+r.height/2;
   for(const [x,y] of [[r.left+2,cy],[r.right-2,cy],[cx,r.top+2],[cx,r.bottom-2],[cx,cy]]){
    const hit=document.elementFromPoint(x,y);
    if(!hit||!el.contains(hit)){
     issues.push({problem:'Loot control is obscured',control:name,at:[Math.round(x),Math.round(y)],hit:hit&&describe(hit)});
     break;
    }
   }
  }
  // Hidden overflow is not an acceptable substitute for fitting the actual information.
  const walker=document.createTreeWalker(form,NodeFilter.SHOW_TEXT);
  for(let text; (text=walker.nextNode());){
   if(!text.textContent.trim()||!text.parentElement.getClientRects().length)continue;
   const style=getComputedStyle(text.parentElement);
   if(style.visibility==='hidden'||style.display==='none')continue;
   const range=document.createRange();range.selectNodeContents(text);
   for(const r of range.getClientRects())if(r.width&&r.height&&(!inside(r,fr)||!inside(r,viewport))){
    issues.push({problem:'Loot information is clipped',text:text.textContent.trim(),bounds:rounded(r)});break;
   }
  }
  return issues;
 });
}
async function verifyLayouts(page,toggle,form,{withStatus=false}={}){
 const failures=[];
 const measure=async(viewport,state)=>{
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const problems=await layoutProblems(page);
  if(problems.length)failures.push({viewport,state,problems});
 };
 if(evidence)await fs.mkdir(evidence,{recursive:true});
 for(const viewport of viewports){
  await page.setViewportSize(viewport);
  if(evidence&&!withStatus&&[1440,390,320].includes(viewport.width))await page.screenshot({path:path.join(evidence,'voyage-'+viewport.width+'x'+viewport.height+'.png')});
  await toggle.click();
  await measure(viewport,'saved');
  if(evidence)await page.screenshot({path:path.join(evidence,'loot-'+(withStatus?'active-':'')+viewport.width+'x'+viewport.height+'.png')});
  if(withStatus){
   await page.evaluate(()=>qa.fail=true);
   await page.locator('[data-loot-save]').click();
   await page.waitForFunction(()=>!document.getElementById('huntLootSettings').hasAttribute('aria-busy'));
   assert.match(await page.locator('[data-loot-status]').textContent(),/salvar/);
   await measure(viewport,'failed');
   await page.evaluate(()=>{qa.fail=false;qa.pending=new Promise(resolve=>qa.resolve=resolve);});
   await page.locator('[data-loot-save]').click();
   assert.equal(await form.getAttribute('aria-busy'),'true');
   await measure(viewport,'pending');
   await page.evaluate(()=>qa.resolve());
   await form.waitFor({state:'hidden'});
   await page.evaluate(()=>{qa.pending=null;qa.ready=false;});
   await toggle.click();
   assert(await page.locator('[data-loot-save]').isDisabled());
   await measure(viewport,'waiting');
  }
  // Escape closes even a broken layout, so the remaining viewports are still diagnosed.
  await page.keyboard.press('Escape');
  assert(await form.isHidden(),'Escape closes only the loot editor with the real modal keyboard handler installed');
  assert.equal(await page.evaluate(()=>qa.mapCloses),0,'Closing loot settings must leave the map open');
  assert(await toggle.evaluate(el=>document.activeElement===el),'Closing settings restores gear focus');
  await page.evaluate(()=>qa.ready=true);
 }
 assert.equal(failures.length,0,'Travel width and the complete loot HUD must fit without scrolling: '+JSON.stringify(failures,null,2));
}
async function choose(page,name,value,checked=true){
 const input=page.locator(`[name="${name}"][value="${value}"]`);
 if(await input.isChecked()!==checked)await input.locator('xpath=ancestor::label[1]').click();
 assert.equal(await input.isChecked(),checked);
}
async function verifyHelp(page,toggle,form){
 const trigger=form.locator('[data-hud-help]'),help=page.locator('#hudContextHelp');
 await trigger.click();
 assert(await help.isVisible(),'The compact editor keeps the full rule explanation available');
 assert(await form.isVisible(),'Opening rule help does not dismiss the editor');
 assert(await help.locator('[data-hud-help-close]').evaluate(el=>{
  const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
  return el.contains(hit);
 }),'Help is above the editor and its close control is reachable');
 await page.keyboard.press('Escape');
 assert(await help.isHidden(),'The first Escape dismisses help');
 assert(await form.isVisible(),'The first Escape keeps the editor open');
 assert(await trigger.evaluate(el=>document.activeElement===el));
 await page.keyboard.press('Escape');
 assert(await form.isHidden(),'The second Escape dismisses the editor');
 assert(await toggle.evaluate(el=>document.activeElement===el));
 assert.equal(await page.evaluate(()=>qa.mapCloses),0,'Neither help nor editor Escape closes the map');
}
async function run(){
 const server=createServer(async(req,res)=>{
  try{const pathname=new URL(req.url,'http://localhost').pathname;
   if(pathname==='/'){res.writeHead(200,{'content-type':'text/html'}).end(await fixture());return;}
   const file=path.resolve(root,'.'+decodeURIComponent(pathname));
   if(!file.startsWith(root+path.sep))return res.writeHead(403).end();
   const data=await fs.readFile(file);
   res.writeHead(200,{'content-type':mime[path.extname(file)]||'application/octet-stream'}).end(data);
  }catch{res.writeHead(404).end();}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
 const errors=[];
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto('http://127.0.0.1:'+server.address().port,{waitUntil:'networkidle'});
  const toggle=page.locator('[data-loot-settings-toggle]'),form=page.locator('#huntLootSettings');
  await page.waitForFunction(()=>document.querySelector('[data-loot-settings-toggle]')?.classList.contains('ui-button'));
  assert.equal(await toggle.count(),1,'The selected destination offers the loot gear beside travel');
  assert.equal(await toggle.locator('..').locator('[data-travel-island="conchas"]').count(),1);
  await verifyLayouts(page,toggle,form);
  await page.setViewportSize({width:1440,height:900});
  await toggle.click();
  assert(await form.isVisible());
  for(const key of ['Tab','Shift+Tab']){
   for(let step=0;step<16;step++){
    await page.keyboard.press(key);
    assert(await form.evaluate(el=>el.contains(document.activeElement)),'Keyboard navigation stays inside the open loot editor');
   }
  }
  await choose(page,'lootAction','dismantle');
  await page.locator('[name="lootMinPotential"]').fill('80');
  await choose(page,'lootRarity','rare');
  assert.match(await page.locator('[data-loot-summary]').textContent(),/abaixo de 80%/);
  await page.locator('[data-loot-save]').click();
  assert.deepEqual(await page.evaluate(()=>qa.calls),[{action:'dismantle',minPotential:80,rarities:['common','uncommon','rare']}]);
  assert(await form.isHidden());
  await page.reload({waitUntil:'networkidle'});
  await toggle.click();
  assert(await page.locator('[name="lootAction"][value="dismantle"]').isChecked());
  assert.equal(await page.locator('[name="lootMinPotential"]').inputValue(),'80');
  assert(await page.locator('[name="lootRarity"][value="rare"]').isChecked());
  await choose(page,'lootAction','sell');
  await choose(page,'lootRarity','legendary');
  await page.locator('[name="lootMinPotential"]').fill('20');
  await page.locator('[data-loot-close]').click();
  await toggle.click();
  assert(await page.locator('[name="lootAction"][value="dismantle"]').isChecked(),'Closing without saving discards the action draft');
  assert.equal(await page.locator('[name="lootMinPotential"]').inputValue(),'80','Closing without saving discards the potential draft');
  assert.equal(await page.locator('[name="lootRarity"][value="legendary"]').isChecked(),false,'Closing without saving discards the rarity draft');
  await page.locator('[name="lootMinPotential"]').fill('20');
  await page.keyboard.press('Escape');
  assert(await form.isHidden());
  assert(await toggle.evaluate(el=>document.activeElement===el));
  assert.equal(await page.evaluate(()=>qa.mapCloses),0,'Escape from the editor never closes its parent map');
  await toggle.click();
  assert.equal(await page.locator('[name="lootMinPotential"]').inputValue(),'80','Escape discards unsaved changes');
  for(const invalid of ['-1','101','80.5','']){
   await page.locator('[name="lootMinPotential"]').fill(invalid);
   await page.locator('[data-loot-save]').click();
   assert.equal(await page.evaluate(()=>qa.calls.length),0,'Invalid potential never saves: '+JSON.stringify(invalid));
  }
  await page.locator('[name="lootMinPotential"]').fill('65');
  await page.evaluate(()=>qa.fail=true);
  await page.locator('[data-loot-save]').click();
  assert(await form.isVisible(),'Failed persistence keeps the form available for retry');
  assert.match(await page.locator('[data-loot-status]').textContent(),/salvar/);
  assert.equal(await page.evaluate(()=>currentSettings.minPotential),80,'Failed persistence preserves the last confirmed preference');
  await page.evaluate(()=>qa.fail=false);
  await choose(page,'lootAction','sell');
  await page.locator('[data-loot-save]').click();
  assert.equal(await page.evaluate(()=>currentSettings.action),'sell');
  assert.equal(await page.evaluate(()=>currentSettings.minPotential),65);
  for(const potential of [0,100]){
   await toggle.click();
   await page.locator('[name="lootMinPotential"]').fill(String(potential));
   for(const rarity of ['common','uncommon','rare','epic','legendary','supreme'])await choose(page,'lootRarity',rarity);
   await page.locator('[data-loot-save]').click();
   assert(await form.isHidden());
   assert.equal(await page.evaluate(()=>currentSettings.minPotential),potential,'Potential boundary is saved as a number');
   assert.equal(await toggle.evaluate(el=>el.classList.contains('is-active')),potential>0,'Zero potential keeps every item');
  }
  await toggle.click();
  await page.locator('[name="lootMinPotential"]').fill('75');
  const beforePending=await page.evaluate(()=>qa.calls.length);
  await page.evaluate(()=>{qa.pending=new Promise(resolve=>qa.resolve=resolve);});
  await page.locator('[data-loot-save]').click();
  assert.equal(await form.getAttribute('aria-busy'),'true');
  assert(await page.locator('[data-loot-save]').isDisabled());
  assert(await page.locator('[name="lootMinPotential"]').isDisabled(),'Pending save prevents editing the in-flight preference');
  await form.evaluate(el=>el.requestSubmit());
  assert.equal(await page.evaluate(()=>qa.calls.length),beforePending+1,'Repeated submit never duplicates a pending save');
  assert.equal(await page.evaluate(()=>currentSettings.minPotential),100,'The confirmed preference does not change before persistence succeeds');
  await page.evaluate(()=>qa.resolve());
  await form.waitFor({state:'hidden'});
  assert.equal(await page.evaluate(()=>currentSettings.minPotential),75);
  await page.evaluate(()=>qa.pending=null);
  await verifyLayouts(page,toggle,form,{withStatus:true});
  await page.evaluate(()=>qa.ready=false);await toggle.click();
  assert(await page.locator('[data-loot-save]').isDisabled(),'A disconnected controller cannot save preferences');
  const beforeOffline=await page.evaluate(()=>qa.calls.length);
  await form.evaluate(el=>el.requestSubmit());
  assert.equal(await page.evaluate(()=>qa.calls.length),beforeOffline,'Disconnected settings never reach persistence');
  assert.equal(await page.evaluate(()=>currentSettings.minPotential),75);
  await page.keyboard.press('Escape');
  await page.reload({waitUntil:'networkidle'});
  await toggle.click();
  assert.equal(await page.locator('[name="lootMinPotential"]').inputValue(),'75');
  assert.equal(await page.locator('[name="lootRarity"]:checked').count(),6,'All rarity choices survive reload');
  await verifyHelp(page,toggle,form);
  await toggle.click();
  await page.evaluate(()=>document.getElementById('panelOverlay').classList.add('hidden'));
  await form.waitFor({state:'hidden'});
  await page.evaluate(()=>document.getElementById('panelOverlay').classList.remove('hidden'));
  await toggle.click();
  await page.evaluate(()=>document.getElementById('panelOverlay').dataset.uiPanel='inventory');
  await form.waitFor({state:'hidden'});
  await page.evaluate(()=>document.getElementById('panelOverlay').dataset.uiPanel='map');
  // Older engines lack native popovers; the fallback must escape the clipped card too.
  await page.addInitScript(()=>{
   Object.defineProperty(HTMLElement.prototype,'showPopover',{value:undefined,configurable:true});
   Object.defineProperty(HTMLElement.prototype,'hidePopover',{value:undefined,configurable:true});
   // An old engine ignores the attribute as well as lacking its JS methods.
   // Leaving it on modern Chromium would retain its native display:none rule.
   const setAttribute=Element.prototype.setAttribute;
   Element.prototype.setAttribute=function(name,value){if(name.toLowerCase()!=='popover')return setAttribute.call(this,name,value);};
   document.addEventListener('DOMContentLoaded',()=>document.querySelectorAll('[popover]').forEach(el=>el.removeAttribute('popover')),{once:true});
  });
  await page.reload({waitUntil:'networkidle'});
  for(const viewport of [{width:320,height:568},{width:568,height:320}]){
   await page.setViewportSize(viewport);await toggle.click();
   const problems=await layoutProblems(page);
   assert.equal(problems.length,0,'Fallback controls must remain visible without scrolling: '+JSON.stringify({viewport,problems}));
   assert(await form.evaluate(el=>el.parentElement.id==='panelOverlay'),'Fallback remains inside the map modal and outside its clipped detail card');
   if(evidence)await page.screenshot({path:path.join(evidence,'loot-fallback-'+viewport.width+'x'+viewport.height+'.png')});
   await verifyHelp(page,toggle,form);
   assert(await form.evaluate(el=>el.parentElement.classList.contains('voyage-destination-actions')),'Closing restores the fallback editor to its original location');
  }
  const replacement=await page.locator('#dialogBody').innerHTML();
  await toggle.click();
  await page.evaluate(markup=>{
   qa.previousEditor=document.getElementById('huntLootSettings');
   document.getElementById('dialogBody').innerHTML=markup;
   bindLootFixture();
  },replacement);
  await page.waitForFunction(()=>!qa.previousEditor.isConnected);
  assert.equal(await form.count(),1,'Rebuilding the map removes the old fallback editor instead of leaving a duplicate ID');
  await toggle.click();
  await page.locator('[name="lootMinPotential"]').fill('80');
  await page.locator('[data-loot-save]').click();
  assert(await form.isHidden());
  assert.equal(await page.evaluate(()=>currentSettings.minPotential),80,'A rebuilt map binds and saves through its new editor');
  assert.deepEqual(errors,[]);
  console.log('Loot settings: real HUD cascade/UI system, full travel width, all controls without scrolling in eight viewports, save/reload, cancel, valid boundaries, failed/pending/offline saves, keyboard/help layering and legacy popover fallback passed.');
 }finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
