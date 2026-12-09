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
 return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,">${styles}</head><body><main id="app"><div id="panelOverlay" class="overlay voyage-hd-mode voyage-mode" data-ui-panel="map" role="dialog" aria-modal="true" aria-label="Mapa do Arquipélago"><div class="dialog"><div class="dialog-header"><div><small>KAIZOKU IDLE · MENU</small><h2 id="dialogTitle">Mapa do Arquipélago</h2>${ui.tabs}</div><button id="closePanel" type="button">×</button></div><div id="dialogBody" class="dialog-body">${ui.body}</div></div></div></main><script src="/forge-system.js"></script><script src="/inventory-batch.js"></script><script src="/loot-automation.js"></script><script src="/loot-automation-ui.js"></script><script>
 window.qa={calls:[],fail:false,ready:true,pending:null};
 window.currentSettings=JSON.parse(localStorage.getItem('loot-fixture')||'null');
 if(window.MareLootAutomationUI)MareLootAutomationUI.bind(document.getElementById('dialogBody'),{
   getSettings:()=>currentSettings,canSave:()=>qa.ready,
   onSave:async value=>{qa.calls.push(value);if(qa.pending)await qa.pending;if(qa.fail)return false;currentSettings=value;localStorage.setItem('loot-fixture',JSON.stringify(value));return true;}
 });</script></body></html>`;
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
  assert.equal(await toggle.count(),1,'The selected destination offers the loot gear beside travel');
  assert.equal(await toggle.locator('..').locator('[data-travel-island="conchas"]').count(),1);
  await toggle.click();
  assert(await form.isVisible());
  await page.locator('[name="lootAction"][value="dismantle"]').check();
  await page.locator('[name="lootMinPotential"]').fill('80');
  await page.locator('[name="lootRarity"][value="rare"]').check();
  assert.match(await page.locator('[data-loot-summary]').textContent(),/abaixo de 80%/);
  await page.locator('[data-loot-save]').click();
  assert.deepEqual(await page.evaluate(()=>qa.calls),[{action:'dismantle',minPotential:80,rarities:['common','uncommon','rare']}]);
  assert(await form.isHidden());
  await page.reload({waitUntil:'networkidle'});
  await toggle.click();
  assert(await page.locator('[name="lootAction"][value="dismantle"]').isChecked());
  assert.equal(await page.locator('[name="lootMinPotential"]').inputValue(),'80');
  assert(await page.locator('[name="lootRarity"][value="rare"]').isChecked());
  await page.keyboard.press('Escape');
  assert(await form.isHidden());
  assert(await toggle.evaluate(el=>document.activeElement===el));
  await toggle.click();
  await page.locator('[name="lootMinPotential"]').fill('101');
  await page.locator('[data-loot-save]').click();
  assert.equal(await page.evaluate(()=>qa.calls.length),0,'Invalid potential never saves');
  await page.locator('[name="lootMinPotential"]').fill('65');
  await page.evaluate(()=>qa.fail=true);
  await page.locator('[data-loot-save]').click();
  assert(await form.isVisible(),'Failed persistence keeps the form available for retry');
  assert.match(await page.locator('[data-loot-status]').textContent(),/salvar/);
  assert.equal(await page.evaluate(()=>currentSettings.minPotential),80,'Failed persistence preserves the last confirmed preference');
  await page.evaluate(()=>qa.fail=false);
  await page.locator('[name="lootAction"][value="sell"]').check();
  await page.locator('[data-loot-save]').click();
  assert.equal(await page.evaluate(()=>currentSettings.action),'sell');
  assert.equal(await page.evaluate(()=>currentSettings.minPotential),65);
  if(evidence)await fs.mkdir(evidence,{recursive:true});
  for(const viewport of [{width:1440,height:900},{width:390,height:844},{width:844,height:390}]){
   await page.setViewportSize(viewport);await toggle.click();
   const geometry=await form.evaluate(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,overflow:el.scrollWidth-el.clientWidth};});
   assert(geometry.x>=-1&&geometry.right<=viewport.width+1&&geometry.overflow<=1,JSON.stringify({viewport,geometry}));
   await page.locator('[data-loot-save]').scrollIntoViewIfNeeded();
   assert(await page.locator('[data-loot-save]').isVisible());
   if(evidence)await page.screenshot({path:path.join(evidence,'loot-'+viewport.width+'x'+viewport.height+'.png')});
   await page.locator('[data-loot-close]').click();
  }
  await page.evaluate(()=>qa.ready=false);await toggle.click();
  assert(await page.locator('[data-loot-save]').isDisabled(),'A disconnected controller cannot save preferences');
  assert.deepEqual(errors,[]);
  console.log('Loot settings: actual voyage gear, selection, validation, saved preferences/reload, failed save, keyboard focus and desktop/mobile layout passed.');
 }finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
