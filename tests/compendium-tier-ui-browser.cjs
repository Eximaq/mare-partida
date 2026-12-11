'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright'),esbuild=require('esbuild');
const root=path.resolve(__dirname,'..'),A=require('../akuma-system.js');
const defs=require('../item-catalog.js').create({forge:require('../forge-system.js'),prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:A,hakiProgression:require('../haki-progression.js')}).items;
const fruit='akuma_supa_supa';
const fixture=()=>({onlineFruits:true,gold:0,equipment:{},inventory:[{id:'owned-supa',type:'akuma_no_mi',fruitId:fruit,def:defs.findIndex(d=>d.fruitId===fruit)}],akumaCompendium:[fruit],akumaCompendiumTiers:{[fruit]:2},akumaCompendiumTiersAvailable:true,fruitAwakening:{version:1,tiers:{[fruit]:5},available:true}});
const screenshots=process.env.AWAKENING_SCREENSHOT_DIR||path.resolve(root,'..');fs.mkdirSync(screenshots,{recursive:true});
const styles=(fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link\b[^>]*rel=["']stylesheet["'][^>]*>/g)||[]).join('\n');
const html='<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+styles+'</head><body><div id="app" class="app-shell hud-nautical"><section id="panelOverlay" class="overlay hud-density compendium-hd-mode" role="dialog" aria-modal="true" aria-label="Janela de jogo"><div class="dialog"><header class="dialog-header"><div><h2 id="dialogTitle">Akuma no Mi</h2></div><button id="closePanel" class="close-button" aria-label="Fechar janela">×</button></header><main class="dialog-body" id="dialogBody"></main></div></section></div></body></html>';
const server=http.createServer((req,res)=>{
 const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
 if(pathname==='/__codex_test__'){res.setHeader('Content-Type','text/html;charset=utf-8');res.end(html);return;}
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
  await page.goto('http://127.0.0.1:'+server.address().port+'/__codex_test__');await page.addScriptTag({content:build.outputFiles[0].text});
  await page.evaluate(({game,defs,fruit})=>{
   window.fixtureGame=game;window.fixtureDefs=defs;window.fixtureCalls=[];window.fixtureState={...MareCompendium.createState(),selected:fruit};
   window.fixtureMount=()=>MareCompendium.mount(document.querySelector('#dialogBody'),{getGame:()=>fixtureGame,defs:fixtureDefs,state:fixtureState,register:async id=>{
    fixtureCalls.push(id);if(window.fixtureHold)await new Promise(resolve=>{window.fixtureResolve=resolve;});
    fixtureGame=MareAkuma.register(fixtureGame,id).state;return true;
   },awaken:async()=>false});fixtureMount();
  },{game:fixture(),defs,fruit});
  assert.match(await page.locator('[data-compendium-results]').innerText(),/2\s*\/\s*110/,'Progress includes both the base and recorded Tier 2');
  assert.equal(await page.locator('[data-compendium-milestone]').count(),5);
  assert.equal(await page.locator('[data-compendium-milestone].is-recorded').count(),2);
  assert.equal(await page.locator('[data-compendium-milestone].is-ready').count(),3);
  assert.match(await page.locator('[data-compendium-hp]').innerText(),/\+0,2%[\s\S]*\+1,1%/);
  assert.equal(await page.locator('[data-compendium-strength-after]').count(),0,'Tier registration does not add strength');
  assert.match(await page.locator('[data-compendium-strength]').innerText(),/^\+0,1%$/);
  assert.equal(await page.locator('[data-fruit-register]').isDisabled(),false);
  assert.match(await page.locator('[data-fruit-register]').innerText(),/TIER 5/);
  assert.match(await page.locator('[data-compendium-fruit="'+fruit+'"]').innerText(),/2\s*\/\s*5/);
  await page.screenshot({path:path.join(screenshots,'compendium_tiers_desktop.png')});
  // A server snapshot can change only the permanent records. The collection
  // must refresh without depending on an unrelated wallet or awakening write.
  await page.locator('[data-compendium-query]').fill('supa');
  await page.locator('.comp-own-effects summary').click();
  await page.evaluate(()=>{fixtureGame.akumaCompendiumTiers.akuma_supa_supa=3;MareCompendium.refresh();});
  assert.equal(await page.locator('[data-compendium-query]').inputValue(),'supa');
  assert.equal(await page.evaluate(()=>fixtureState.selected),'akuma_supa_supa');
  assert.equal(await page.locator('.comp-own-effects').evaluate(el=>el.open),true);
  assert.match(await page.locator('[data-compendium-results]').innerText(),/3\s*\/\s*110/);
  assert.match(await page.locator('[data-compendium-hp]').innerText(),/\+0,4%[\s\S]*\+1,1%/);
  await page.evaluate(()=>{fixtureGame.akumaCompendium.push('akuma_kuku_kuku');MareCompendium.refresh();});
  assert.match(await page.locator('[data-compendium-results]').innerText(),/4\s*\/\s*110/,'A base-only snapshot refreshes permanent totals too');
  // Pending registration survives a game refresh and repeated clicks.
  await page.evaluate(()=>{window.fixtureHold=true;});await page.locator('[data-fruit-register]').click();
  await page.evaluate(()=>{fixtureGame.gold=1;MareCompendium.refresh();});
  assert.equal(await page.locator('[data-fruit-register]').isDisabled(),true);
  await page.locator('[data-fruit-register]').evaluate(el=>{el.click();el.click();});
  assert.deepEqual(await page.evaluate(()=>fixtureCalls),[fruit]);
  await page.evaluate(()=>{window.fixtureHold=false;fixtureResolve();});
  await page.waitForFunction(()=>fixtureGame.akumaCompendiumTiers.akuma_supa_supa===5);
  assert.equal(await page.locator('[data-compendium-milestone].is-recorded').count(),5);
  assert.equal(await page.locator('[data-fruit-register]').isDisabled(),true);
  assert.match(await page.locator('[data-compendium-hp]').innerText(),/^\+1,2%$/);
  assert.equal(await page.locator('[data-compendium-query]').inputValue(),'supa');
  assert.equal(await page.locator('.comp-own-effects').evaluate(el=>el.open),true);
  // Availability-only snapshots invalidate the disabled state.
  await page.evaluate(()=>{fixtureGame.akumaCompendiumTiers.akuma_supa_supa=2;fixtureGame.akumaCompendiumTiersAvailable=false;MareCompendium.refresh();});
  assert.equal(await page.locator('[data-fruit-register]').isDisabled(),true);
  assert.match(await page.locator('.comp-register-action').innerText(),/temporariamente indisponível/);
  await page.evaluate(()=>{fixtureGame.akumaCompendiumTiersAvailable=true;MareCompendium.refresh();});
  assert.equal(await page.locator('[data-fruit-register]').isDisabled(),false);
  // The existing awakening action and selection survive moving between views.
  await page.locator('[data-compendium-awaken]').click();assert.equal(await page.locator('[data-awakening-panel]').count(),1);
  await page.locator('[data-awakening-back]').click();assert.equal(await page.locator('[data-compendium-query]').inputValue(),'supa');
  assert.equal(await page.evaluate(()=>fixtureState.selected),fruit);
  // Mobile uses the same production CSS, panel and canonical artwork.
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(({game})=>{fixtureGame=game;fixtureState={...MareCompendium.createState(),selected:'akuma_supa_supa',query:'supa'};fixtureMount();},{game:fixture()});
  assert.equal(await page.locator('.comp-registered-mark').evaluateAll(labels=>labels.every(label=>label.getBoundingClientRect().right<=label.closest('.comp-card-copy').getBoundingClientRect().right)),true,'Recorded milestone counts remain visible in narrow mobile fruit cards');
  await page.locator('[data-compendium-details]').scrollIntoViewIfNeeded();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.equal(await page.locator('[data-compendium-details]').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true,'Tier details do not overflow the mobile panel');
  const milestones=await page.locator('.comp-codex-milestones').boundingBox();
  assert.ok(milestones.x>=0&&milestones.x+milestones.width<=390);
  const mobileBody=await page.locator('#dialogBody').boundingBox(),primaryAction=await page.locator('[data-fruit-register]').boundingBox();
  assert.ok(primaryAction.y>=mobileBody.y&&primaryAction.y+primaryAction.height<=mobileBody.y+mobileBody.height,'Mobile shows the registration action with its milestone and bonus preview before the long fruit reference');
  await page.screenshot({path:path.join(screenshots,'compendium_tiers_mobile.png')});
  await page.locator('[data-fruit-register]').scrollIntoViewIfNeeded();
  const action=await page.locator('[data-fruit-register]').boundingBox();assert.ok(action.y>=0&&action.y+action.height<=844,'Registration stays reachable in the mobile scroll container');
  assert.equal(await page.locator('[data-compendium-awaken]').count(),1);
  assert.deepEqual(errors,[]);
  console.log('PASS: real Códice tiers and permanent totals, separate life/strength preview, record-only snapshot refresh, preserved filters/selection, single pending registration, unavailable gate and mobile layout.');
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(e=>{if(server.listening)server.close();console.error(e.stack);process.exitCode=1;});
