'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const {chromium}=require('playwright');
const esbuild=require('esbuild');
const root=path.resolve(__dirname,'..');
const A=require('../akuma-system.js');
const W=require('../awakening-system.js');
const defs=require('../item-catalog.js').create({forge:require('../forge-system.js'),prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:A,hakiProgression:require('../haki-progression.js')}).items;
const item=(fruit,i)=>({id:fruit.id+'-'+i,def:defs.findIndex(d=>d.fruitId===fruit.id),fruitId:fruit.id,type:'akuma_no_mi',level:1,plus:0,locked:false});
const fixture={onlineFruits:true,gold:'1000000000000',fruitAwakening:{version:1,tiers:Object.fromEntries(A.catalog.filter(f=>W.supported(f.id)).map(f=>[f.id,4])),available:true},equipment:{akuma_no_mi:null},inventory:[...A.catalog.flatMap(f=>Array.from({length:6},(_,i)=>item(f,i))),{id:'essence',def:defs.findIndex(d=>d.id==='awakening-essence'),qty:999}]};
const styles=(fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link\b[^>]*rel=["']stylesheet["'][^>]*>/g)||[]).join('\n');
const html='<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+styles+'</head><body><div id="app" class="app-shell hud-nautical"><section id="panelOverlay" class="overlay hud-density compendium-hd-mode" role="dialog" aria-modal="true"><div class="dialog"><header class="dialog-header"><div><h2 id="dialogTitle">Akuma no Mi</h2></div><button id="closePanel" class="close-button" aria-label="Fechar janela">×</button></header><main class="dialog-body" id="dialogBody"></main></div></section></div></body></html>';
const screenshots=process.env.AWAKENING_LAYOUT_SCREENSHOT_DIR;
if(screenshots)fs.mkdirSync(screenshots,{recursive:true});
const server=http.createServer((req,res)=>{
 const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
 if(pathname==='/__awakening_layout__'){res.setHeader('Content-Type','text/html;charset=utf-8');res.end(html);return;}
 const filename=path.resolve(root,'.'+pathname);
 if(!filename.startsWith(root+path.sep)||!fs.existsSync(filename)||!fs.statSync(filename).isFile()){res.writeHead(404);res.end();return;}
 res.setHeader('Content-Type',({'.css':'text/css','.js':'text/javascript','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp','.woff2':'font/woff2'})[path.extname(filename)]||'application/octet-stream');fs.createReadStream(filename).pipe(res);
});
(async()=>{
 const build=await esbuild.build({entryPoints:[path.join(root,'awakening-ui.js')],bundle:true,write:false,platform:'browser',format:'iife',logLevel:'silent'});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(fs.existsSync('/tmp/chromium')?'/tmp/chromium':undefined),headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  const page=await browser.newPage();page.setDefaultTimeout(3000);
  const errors=[],fontRequests=[];page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.url().endsWith('/InterVariable.woff2'))fontRequests.push(r.status());});
  await page.goto('http://127.0.0.1:'+server.address().port+'/__awakening_layout__');
  await page.addScriptTag({content:build.outputFiles[0].text});
  await page.evaluate(async({game,defs})=>{
   window.layoutGame=game;window.layoutDefs=defs;
   window.layoutMount=(id,options={})=>{window.layoutState=Object.assign(MareAwakeningUI.createState(),{selected:id},options);MareAwakeningUI.mount(document.querySelector('#dialogBody'),{getGame:()=>layoutGame,defs:layoutDefs,state:layoutState,awaken:async()=>false});};
   await document.fonts.load('400 13px "Kaizoku Inter"');await document.fonts.ready;
  },{game:fixture,defs});
  assert.equal(await page.evaluate(()=>document.fonts.check('400 13px "Kaizoku Inter"')),true);
  assert.ok(fontRequests.includes(200),'The actual Inter font loaded successfully');
  const fit=async(label)=>{
   const violations=await page.evaluate(()=>{
    const selectors=['.dialog','#dialogBody','.awakening-panel','.awakening-workspace','.awakening-collection','.awakening-picker','.awakening-fruit-list','.awakening-detail','.awakening-resources','.awakening-resource','.awakening-resource-copy','.awakening-comparison-section','.awakening-gain-heading','.awakening-gain-tabs','.awakening-gain-cards','.awakening-gain-card','.awakening-pagination','.awakening-action','dialog[open]'];
    const problems=[],dialog=document.querySelector('#panelOverlay>.dialog').getBoundingClientRect();
    if(dialog.top<-.5||dialog.bottom>innerHeight+.5||dialog.left<-.5||dialog.right>innerWidth+.5)problems.push('window outside viewport');
    for(const el of document.querySelectorAll(selectors.join(','))){
     if(!el.checkVisibility())continue;
     if(el.scrollHeight>el.clientHeight+1||el.scrollWidth>el.clientWidth+1)problems.push(el.className+': overflow '+el.scrollWidth+'/'+el.clientWidth+' × '+el.scrollHeight+'/'+el.clientHeight);
    }
    const body=document.querySelector('#dialogBody').getBoundingClientRect();
    for(const el of document.querySelectorAll('.awakening-fruit,.awakening-fruit-copy strong,.awakening-resource-copy>*,.awakening-gain-card h4,.awakening-gain-card dl>div,.awakening-pagination button,[data-awakening-evolve],.awakening-action-note')){
     if(!el.checkVisibility()||el.closest('dialog:not([open])'))continue;
     const box=el.getBoundingClientRect();
     if(box.top<body.top-.5||box.bottom>body.bottom+.5||box.left<body.left-.5||box.right>body.right+.5)problems.push(el.className+': clipped by body');
     const card=el.closest('.awakening-resource,.awakening-gain-card,.awakening-fruit');
     if(card&&card!==el){const bounds=card.getBoundingClientRect();if(box.left<bounds.left-.5||box.right>bounds.right+.5||box.top<bounds.top-.5||box.bottom>bounds.bottom+.5)problems.push(el.className+': outside card');}
    }
    const gains=document.querySelector('[data-awakening-comparison]'),action=document.querySelector('.awakening-action');
    if(gains?.checkVisibility()&&action?.checkVisibility()&&action.getBoundingClientRect().top-gains.getBoundingClientRect().bottom>20)problems.push('large gap before action');
    return problems;
   });
   assert.deepEqual(violations,[],label);
   await page.locator('.awakening-panel img:visible').evaluateAll(async images=>{await Promise.all(images.map(img=>img.decode().catch(()=>{})));});
   const missing=await page.locator('.awakening-panel img:visible').evaluateAll(images=>images.filter(img=>!img.complete||img.naturalWidth===0).map(img=>img.getAttribute('src')));
   assert.deepEqual(missing,[],label+' uses loaded real artwork');
  };
  const shot=async name=>{if(screenshots)await page.screenshot({path:path.join(screenshots,name+'.png')});};
  await page.setViewportSize({width:1366,height:900});await page.evaluate(()=>layoutMount('akuma_supa_supa'));
  await page.locator('[data-awakening-query]').focus();await page.keyboard.press('Tab');
  assert.deepEqual(await page.evaluate(()=>({rank:document.activeElement.dataset.awakeningRank,pressed:document.activeElement.getAttribute('aria-pressed'),outline:getComputedStyle(document.activeElement).outlineStyle})),{rank:'all',pressed:'true',outline:'solid'},'An active rank keeps its visible keyboard focus');
  await page.locator('[data-awakening-page="fruit:next"]').focus();await page.keyboard.press('Tab');
  assert.deepEqual(await page.evaluate(()=>({tier:document.activeElement.dataset.awakeningTier,pressed:document.activeElement.getAttribute('aria-pressed'),outline:getComputedStyle(document.activeElement).outlineStyle})),{tier:'5',pressed:'true',outline:'solid'},'The selected target Tier keeps its visible keyboard focus');
  await page.setViewportSize({width:320,height:700});
  await page.waitForFunction(()=>document.querySelectorAll('[data-awakening-fruit]').length===4);
  assert.equal(await page.locator('.awakening-gain-card').count(),1,'Resizing updates pagination without reopening the window');
  await page.locator('[data-awakening-picker]').click();
  assert.equal(await page.evaluate(()=>document.activeElement.hasAttribute('data-awakening-query')),true,'Opening the fruit picker focuses its search');
  while(!await page.locator('[data-awakening-page="fruit:next"]').isDisabled())await page.locator('[data-awakening-page="fruit:next"]').click();
  assert.equal(await page.evaluate(()=>document.activeElement.dataset.awakeningPage),'fruit:prev','Finishing a page sequence retains focus on an enabled control');
  await page.locator('[data-awakening-fruit]').first().click();
  assert.equal(await page.evaluate(()=>document.activeElement.hasAttribute('data-awakening-title')),true,'Picking a fruit focuses its detail heading');
  await page.locator('[data-awakening-help="rules"]').click();await page.locator('[data-awakening-help="drop"]').click();
  while(!await page.locator('[data-awakening-page="help:next"]').isDisabled())await page.locator('[data-awakening-page="help:next"]').click();
  assert.equal(await page.evaluate(()=>document.activeElement.dataset.awakeningPage),'help:prev','The contextual pager retains keyboard focus');
  await page.locator('[data-awakening-help-close]').click();
  for(const viewport of [{width:1366,height:900},{width:390,height:844},{width:320,height:700}]){
   await page.setViewportSize(viewport);
   for(const fruit of A.catalog){
    await page.evaluate(id=>layoutMount(id),fruit.id);
    await fit(viewport.width+' '+fruit.id);
    if(!W.supported(fruit.id)){
     assert.match(await page.locator('[data-awakening-detail]').innerText(),/Em breve/);assert.equal(await page.locator('[data-awakening-evolve]').count(),0);continue;
    }
    const allGroups=[];
    for(const tab of ['skills','passives']){
     const button=page.locator('[data-awakening-gain-tab="'+tab+'"]');if(await button.isDisabled())continue;
     await button.click();
     do{
      allGroups.push(...await page.locator('.awakening-gain-card h4').allTextContents());
      await fit(viewport.width+' '+fruit.id+' '+tab);
      const next=page.locator('[data-awakening-page="gain:next"]');if(!await next.count()||await next.isDisabled())break;await next.click();
     }while(true);
    }
    const expected=[...new Set(W.comparison(fruit.id,4,5).filter(r=>r.scale!=='fixed').map(r=>r.label.split(' · ')[0]))];
    assert.deepEqual(allGroups.sort(),expected.sort(),fruit.id+' exposes every improvement through pages');
   }
   await page.evaluate(()=>layoutMount('akuma_jiki_jiki'));
   await fit(viewport.width+' ready');await shot('awakening_ready_'+viewport.width);
   await page.locator('[data-awakening-evolve]').click();await fit(viewport.width+' confirmation');await shot('awakening_confirmation_'+viewport.width);await page.keyboard.press('Escape');
   await page.locator('.resource-essence').click();await fit(viewport.width+' essence help');await shot('awakening_essence_'+viewport.width);
   await page.locator('[data-awakening-help="drop"]').click();const guardians=[];
   do{guardians.push(...await page.locator('.awakening-help-list strong').allTextContents());await fit(viewport.width+' drop help');const next=page.locator('[data-awakening-page="help:next"]');if(!await next.count()||await next.isDisabled())break;await next.click();}while(true);
   assert.deepEqual(guardians,W.essenceDrops.map(d=>d.guardian));await page.locator('[data-awakening-help-close]').click();
   if(viewport.width<761)await page.locator('[data-awakening-picker]').click();
   const fruits=[];
   do{fruits.push(...await page.locator('[data-awakening-fruit]').evaluateAll(nodes=>nodes.map(n=>n.dataset.awakeningFruit)));await fit(viewport.width+' fruit picker');const next=page.locator('[data-awakening-page="fruit:next"]');if(!await next.count()||await next.isDisabled())break;await next.click();}while(true);
   assert.equal(fruits.length,30);assert.equal(new Set(fruits).size,30);await shot('awakening_picker_'+viewport.width);
   await page.evaluate(()=>{layoutGame.gold='0';layoutGame.inventory=layoutGame.inventory.filter(i=>i.fruitId?i.id.endsWith('-0'):false);layoutMount('akuma_jiki_jiki');});
   await fit(viewport.width+' missing resources');assert.equal(await page.locator('[data-awakening-evolve]').isDisabled(),true);await shot('awakening_missing_'+viewport.width);
   await page.evaluate(()=>{layoutGame.fruitAwakening.tiers.akuma_jiki_jiki=5;MareAwakeningUI.refresh();});await fit(viewport.width+' maximum');assert.equal(await page.locator('[data-awakening-evolve]').count(),0);
   await page.evaluate(({game})=>{layoutGame=game;},{game:fixture});
  }
  assert.deepEqual(errors,[]);
  console.log('PASS: all 30 fruits at 1366×900, 390×844 and 320×700; every gain and fruit page, real icons/font, exact deficits, contextual drop pages, maximum/standby, confirmation and no scrolling or clipped content.');
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{if(server.listening)server.close();console.error(error.stack);process.exitCode=1;});
