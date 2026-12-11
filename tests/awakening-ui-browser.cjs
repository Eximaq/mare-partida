'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const {chromium}=require('playwright');
const esbuild=require('esbuild');
const root=path.resolve(__dirname,'..');
const A=require('../akuma-system.js');
const defs=require('../item-catalog.js').create({forge:require('../forge-system.js'),prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:A,hakiProgression:require('../haki-progression.js')}).items;
const essence=defs.findIndex(d=>d.id==='awakening-essence');
assert.notEqual(essence,-1,'The real item catalog contains the awakening essence');
const item=(id,i)=>({id:id+'-'+i,def:defs.findIndex(d=>d.fruitId===id),fruitId:id,type:'akuma_no_mi',level:1,plus:0,locked:false});
const fixture=()=>({onlineFruits:true,gold:100000,akumaCompendium:A.catalog.map(f=>f.id),fruitAwakening:{version:1,tiers:{},available:true},equipment:{akuma_no_mi:null},inventory:[item('akuma_supa_supa',0),...Array.from({length:3},(_,i)=>item('akuma_jiki_jiki',i)),item('akuma_ope_ope',0),{id:'essence-stack',def:essence,qty:1}]});
const screenshots=process.env.AWAKENING_SCREENSHOT_DIR||path.resolve(root,'..');
fs.mkdirSync(screenshots,{recursive:true});
const styles=(fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link\b[^>]*rel=["']stylesheet["'][^>]*>/g)||[]).filter(s=>!s.includes('awakening-ui.css')).join('\n')+'\n<link rel="stylesheet" href="awakening-ui.css">';
const html='<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+styles+'</head><body><div id="app" class="app-shell hud-nautical"><section id="panelOverlay" class="overlay hud-density compendium-hd-mode" role="dialog" aria-modal="true" aria-label="Janela de jogo"><div class="dialog"><header class="dialog-header"><div><h2 id="dialogTitle">Akuma no Mi</h2></div><button id="closePanel" class="close-button" aria-label="Fechar janela">×</button></header><main class="dialog-body" id="dialogBody"></main></div></section></div></body></html>';
const server=http.createServer((req,res)=>{
 const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
 if(pathname==='/__awakening_test__'){res.setHeader('Content-Type','text/html;charset=utf-8');res.end(html);return;}
 const filename=path.resolve(root,'.'+pathname);
 if(!filename.startsWith(root+path.sep)||!fs.existsSync(filename)||!fs.statSync(filename).isFile()){res.writeHead(404);res.end();return;}
 res.setHeader('Content-Type',({'.css':'text/css','.js':'text/javascript','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp','.woff2':'font/woff2'})[path.extname(filename)]||'application/octet-stream');fs.createReadStream(filename).pipe(res);
});
(async()=>{
 const build=await esbuild.build({entryPoints:[path.join(root,'compendium-ui.js')],bundle:true,write:false,platform:'browser',format:'iife',logLevel:'silent'});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(fs.existsSync('/tmp/chromium')?'/tmp/chromium':undefined),headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  const page=await browser.newPage({viewport:{width:1366,height:900}});page.setDefaultTimeout(3000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:'+server.address().port+'/__awakening_test__');
  await page.addScriptTag({content:build.outputFiles[0].text});
  await page.evaluate(({game,defs})=>{
   window.fixtureGame=game;window.fixtureDefs=defs;window.fixtureCalls=[];window.fixtureState=MareCompendium.createState();fixtureState.selected='akuma_supa_supa';
   window.fixtureMount=()=>MareCompendium.mount(document.querySelector('#dialogBody'),{getGame:()=>fixtureGame,state:fixtureState,defs:fixtureDefs,register:async()=>false,canAwaken:()=>true,awaken:async(fruitId,expectedTier)=>{
    fixtureCalls.push({fruitId,expectedTier});
    if(window.fixtureHold)await new Promise(resolve=>{window.fixtureResolve=resolve;});
    // An actual domain plan stands in for the server response only inside this test.
    const plan=MareAwakening.plan(fixtureGame,fruitId,fixtureDefs,{expectedTier});
    if(!plan.ok)return false;
    fixtureGame.inventory=plan.inventory;fixtureGame.gold=plan.goldAfter;fixtureGame.fruitAwakening=plan.awakening;
    return true;
   }});fixtureMount();
  },{game:fixture(),defs});
  assert.equal(await page.locator('[data-compendium-awaken]').count(),1,'The awakening action replaces the old information control');
  assert.equal(await page.locator('[data-compendium-info]').count(),0);
  assert.equal(await page.locator('[data-awakening-badge]').innerText(),'1');
  assert.equal(await page.locator('[data-compendium-fruit]').first().getAttribute('data-compendium-fruit'),'akuma_jiki_jiki');
  await page.screenshot({path:path.join(screenshots,'awakening_collection_desktop.png')});
  await page.locator('[data-compendium-awaken]').click();
  assert.equal(await page.locator('[data-awakening-panel]').count(),1);
  assert.equal(await page.locator('#dialogBody').evaluate(el=>el.scrollHeight<=el.clientHeight+1),true,'The main awakening window fits without vertical scrolling or clipped content');
  assert.match(await page.locator('[data-awakening-missing]').innerText(),/Faltam 2 cópias extras de Supa Supa no Mi/);
  assert.equal(await page.locator('[data-awakening-evolve]').isDisabled(),true);
  const desktopBody=await page.locator('#dialogBody').boundingBox();
  await page.screenshot({path:path.join(screenshots,'awakening_panel_desktop.png')});
  for(const selector of ['.resource-copies','.resource-berry','.resource-essence','[data-awakening-evolve]']){
   const box=await page.locator(selector).boundingBox();
   assert.ok(box.y>=desktopBody.y&&box.y+box.height<=desktopBody.y+desktopBody.height,selector+' is visible before scrolling on desktop '+JSON.stringify({box,body:desktopBody}));
  }
  assert.equal(await page.locator('#dialogBody').evaluate(el=>el.scrollHeight<=el.clientHeight+1),true,'Gain pagination replaces a scrolling comparison');
  await page.locator('[data-awakening-fruit="akuma_jiki_jiki"]').click();
  assert.match(await page.locator('[data-awakening-comparison]').innerText(),/275%/);
  await page.locator('[data-awakening-tier="5"]').click();assert.equal(await page.locator('[data-awakening-evolve]').isDisabled(),true);
  await page.locator('[data-awakening-tier="2"]').click();await page.locator('[data-awakening-evolve]').click();
  assert.equal(await page.locator('[data-awakening-confirm]').evaluate(el=>el.open),true);await page.keyboard.press('Escape');
  assert.deepEqual(await page.evaluate(()=>fixtureCalls),[]);
  // Another activity may spend materials while the confirmation is open.
  await page.locator('[data-awakening-evolve]').click();
  await page.evaluate(()=>{fixtureGame.gold=100001;MareCompendium.refresh();});
  assert.equal(await page.locator('[data-awakening-confirm]').evaluate(el=>el.open),true,'Passive Berry income does not dismiss a still-valid confirmation');
  await page.evaluate(()=>{fixtureGame.gold=100000;fixtureGame.inventory.find(i=>fixtureDefs[i.def]?.id==='awakening-essence').qty=0;});
  await page.locator('[data-awakening-confirm-submit]').click();
  assert.deepEqual(await page.evaluate(()=>fixtureCalls),[],'Resources are checked again at confirmation');
  assert.match(await page.locator('[data-awakening-missing]').innerText(),/Falta 1 Essência do Despertar/);
  assert.equal(await page.locator('[data-awakening-feedback]').getAttribute('data-kind'),'error');
  await page.evaluate(()=>{fixtureGame.inventory.find(i=>fixtureDefs[i.def]?.id==='awakening-essence').qty=1;MareCompendium.refresh();});
  await page.evaluate(()=>{window.fixtureHold=true;});
  await page.locator('[data-awakening-evolve]').click();await page.locator('[data-awakening-confirm-submit]').evaluate(el=>{el.click();el.click();});
  assert.deepEqual(await page.evaluate(()=>fixtureCalls),[{fruitId:'akuma_jiki_jiki',expectedTier:1}]);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('[data-awakening-confirm]').evaluate(el=>el.open),true,'Escape cannot submit or dismiss an operation in flight');
  await page.evaluate(()=>fixtureMount());
  assert.equal(await page.locator('[data-awakening-evolve]').isDisabled(),true,'Remounting does not clear the pending operation guard');
  await page.evaluate(()=>{window.fixtureHold=false;fixtureResolve();});
  await page.waitForFunction(()=>!fixtureState.awakening.busy);
  assert.equal(await page.evaluate(()=>fixtureGame.fruitAwakening.tiers.akuma_jiki_jiki),2);
  assert.equal(await page.evaluate(()=>fixtureGame.inventory.filter(i=>i.fruitId==='akuma_jiki_jiki').length),1,'The base fruit survives successful evolution');
  assert.match(await page.locator('[data-awakening-missing]').innerText(),/Faltam 3 cópias extras[\s\S]*Faltam 200\.000 Berry[\s\S]*Faltam 2 Essências/);
  await page.locator('[data-awakening-fruit="akuma_ope_ope"]').click();assert.match(await page.locator('[data-awakening-detail]').innerText(),/Em breve: despertar das Akuma no Mi de Rank A e S\./);assert.equal(await page.locator('[data-awakening-evolve]').count(),0);
  await page.locator('[data-awakening-back]').click();assert.equal(await page.locator('[data-compendium-awaken]').count(),1);
  assert.equal(await page.locator('[data-awakening-badge]').isHidden(),true);
  await page.evaluate(()=>{fixtureGame.fruitAwakening.tiers.akuma_supa_supa=2;MareCompendium.refresh();});
  assert.match(await page.locator('[data-compendium-details]').innerText(),/Tier 2 \/ 5/);
  await page.locator('[data-compendium-tab="passives"]').click();
  assert.match(await page.locator('.comp-own-effects dl').innerText(),/18,9/,'Own effects show the current Tier with readable decimals');
  await page.evaluate(()=>{fixtureGame.gold='1';MareCompendium.refresh();});
  assert.equal(await page.locator('[data-compendium-tab="passives"]').getAttribute('aria-selected'),'true','A live wallet update preserves the selected own-effects tab');
  assert.equal(await page.locator('.comp-own-effects').isVisible(),true);
  // A server without the migration remains consultation-only.
  await page.evaluate(({game})=>{fixtureGame=game;fixtureGame.fruitAwakening.available=false;fixtureState.view='awakening';fixtureState.awakening=MareAwakeningUI.createState();fixtureState.awakening.selected='akuma_jiki_jiki';fixtureMount();},{game:fixture()});
  assert.equal(await page.locator('[data-awakening-evolve]').isDisabled(),true);
  assert.equal(await page.locator('[data-awakening-evolve]').innerText(),'Despertar indisponível');
  assert.match(await page.locator('.awakening-ready-count').innerText(),/Nenhuma fruta pronta/);
  // Mobile uses the same real styles, images and module; no separate sample UI.
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(({game})=>{fixtureGame=game;fixtureState.awakening=MareAwakeningUI.createState();fixtureState.awakening.selected='akuma_jiki_jiki';fixtureMount();},{game:fixture()});
  await page.evaluate(()=>{fixtureGame.fruitAwakeningBerry='9007199254740993';MareCompendium.refresh();});
  await page.locator('.resource-berry').click();
  assert.match(await page.locator('[data-awakening-help-dialog]').innerText(),/Você tem\s*9\.007\.199\.254\.740\.993/,'The contextual resource view preserves an exact online balance beyond Number precision');
  await page.locator('[data-awakening-help-close]').click();
  await page.evaluate(()=>{fixtureGame.fruitAwakeningBerry='100000';MareCompendium.refresh();});
  assert.equal(await page.locator('[data-awakening-picker-body]').isVisible(),false);
  await page.locator('[data-awakening-picker]').click();
  assert.equal(await page.locator('[data-awakening-fruit]').first().getAttribute('data-awakening-fruit'),'akuma_jiki_jiki');
  await page.locator('[data-awakening-rank="D"]').click();
  assert.match(await page.locator('.awakening-ready-count').innerText(),/1 fruta disponível/,'Filtering does not hide the global availability count');
  await page.locator('[data-awakening-rank="all"]').click();
  await page.locator('[data-awakening-fruit="akuma_jiki_jiki"]').click();
  await page.locator('#dialogBody').evaluate(el=>{el.scrollTop=0;});
  assert.ok((await page.locator('.awakening-cost').boundingBox()).y<(await page.locator('[data-awakening-comparison]').boundingBox()).y,'Mobile presents requirements before the long comparison');
  assert.equal(await page.locator('#dialogBody').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true,'The mobile panel has no horizontal overflow');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  const mobileBody=await page.locator('#dialogBody').boundingBox(),mobileAction=await page.locator('[data-awakening-evolve]').boundingBox();
  assert.ok(mobileAction.y>=mobileBody.y&&mobileAction.y+mobileAction.height<=mobileBody.y+mobileBody.height,'Mobile shows the evolve action alongside the first resource view');
  await page.screenshot({path:path.join(screenshots,'awakening_panel_mobile.png')});
  assert.equal(await page.locator('#dialogBody').evaluate(el=>el.scrollHeight<=el.clientHeight+1),true,'The mobile window fits without scrolling');
  await page.locator('[data-awakening-page="gain:next"]').click();
  assert.match(await page.locator('[data-awakening-gains]').innerText(),/Punho Foguete[\s\S]*275%/,'The next skill is reached by an explicit page control');
  await page.locator('[data-awakening-evolve]').click();
  const confirmation=await page.locator('[data-awakening-confirm]').boundingBox();
  assert.ok(confirmation.x>=0&&confirmation.y>=0&&confirmation.x+confirmation.width<=390&&confirmation.y+confirmation.height<=844,'Confirmation fits the mobile viewport');
  await page.screenshot({path:path.join(screenshots,'awakening_confirmation_mobile.png')});
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.awakening-fruit-art').evaluateAll(images=>images.every(img=>img.complete&&img.naturalWidth>0)),true,'The panel renders the official fruit images');
  await page.evaluate(()=>{fixtureGame.fruitAwakening.tiers.akuma_jiki_jiki=5;MareCompendium.refresh();});
  assert.equal(await page.locator('[data-awakening-evolve]').count(),0);
  assert.match(await page.locator('[data-awakening-detail]').innerText(),/Tier máximo atingido/);
  assert.deepEqual(errors,[]);
  console.log('PASS: real HUD styles and artwork, collection entry, readiness, deficits, comparisons, no tier skipping, live confirmation recheck, single execution, own effects, standby/unavailable/max, mobile picker and confirmation.');
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(e=>{if(server.listening)server.close();console.error(e.stack);process.exitCode=1;});
