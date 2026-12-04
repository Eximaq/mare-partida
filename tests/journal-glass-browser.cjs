'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
(async()=>{
 const out=process.env.MARE_QA_DIR||'tmp/journal-glass';fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
 try{
  const p=await browser.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
  const source=fs.readFileSync(path.join(__dirname,'../game.js'),'utf8').replace('  window.__mareDiagnostics=','  window.__journalQA={open:openPanel};window.__mareDiagnostics=');
  await p.route('**/game.js*',r=>r.fulfill({contentType:'application/javascript',body:source}));
  const feed=Array.from({length:18},(_,i)=>({id:'qa-'+i,type:['event','update','notice'][i%3],date:'14/11/2026',title:'Publicação de teste '+i,summary:'Conteúdo de validação das categorias e da leitura em telas pequenas. '.repeat(3)}));
  await p.route('**/journal-feed.json',r=>r.fulfill({json:feed}));
  await p.goto(process.env.MARE_TEST_URL);await p.waitForFunction(()=>window.__journalQA);
  await p.locator('#characterName').fill('Navegante');await p.locator('#nextToClass').click();await p.locator('#nextToAppearance').click();await p.locator('#createCharacter').click();await p.locator('[data-confirm-accept]').click();
  for(const [width,height] of [[1920,1080],[1366,768],[1280,720],[1024,768],[768,1024],[390,844],[360,800],[844,390]]){
   await p.setViewportSize({width,height});
   await p.evaluate(()=>__journalQA.open('journal'));
   await p.locator('[data-journal-view="welcome"]').click();await p.evaluate(()=>document.fonts.ready);
   assert.equal(await p.locator('[data-journal-view="welcome"]').getAttribute('aria-pressed'),'true');
   assert(await p.locator('.journal-welcome-hero img').evaluate(e=>e.complete&&e.naturalWidth>0),'Welcome reuses approved Morgan art');
   assert(await p.locator('.journal-welcome-content').evaluate(e=>e.scrollWidth<=e.clientWidth+1),'Welcome content fits horizontally '+width);
   assert.equal(await p.locator('.journal-welcome-card details[open]').count(),0,'Welcome information is collapsed initially');
   await p.screenshot({path:path.join(out,'journal-welcome-'+width+'.png')});
   await p.locator('[data-journal-view="updates"]').click();await p.waitForSelector('.captain-news-item');
   const panel=p.locator('#panelOverlay > .dialog'),r=await panel.boundingBox();
   assert(r&&r.width>0&&r.height>0&&r.x>=0&&r.y>=0&&r.x+r.width<=width+1&&r.y+r.height<=height+1,'Journal frame fits viewport '+width);
   assert.equal(await panel.evaluate(e=>getComputedStyle(e).borderImageSource),'none');
   assert(await p.locator('#dialogBody').evaluate(e=>e.scrollWidth<=e.clientWidth+1&&e.scrollHeight<=e.clientHeight+1),'Only news scrolls at '+width);
   assert(await p.locator('.captain-morgan').evaluate(e=>e.complete&&e.naturalWidth>0),'Approved Morgan art loads');
   assert(await p.locator('.captain-news-item').evaluateAll(es=>es.every(e=>e.scrollHeight<=e.clientHeight+1)),'Each news card contains its complete text');
   for(const tab of ['event','update','notice','all']){
    await p.locator('[data-journal-tab='+tab+']').click();
    const current=await panel.boundingBox();
    assert(['x','y','width','height'].every(key=>Math.abs(current[key]-r[key])<2),'Journal frame remains stable across filters '+width+' '+tab);
    assert.equal(await p.locator('[data-journal-tab='+tab+']').getAttribute('aria-pressed'),'true');
    assert.equal(await p.locator('[data-journal-tab][aria-pressed=true]').count(),1,'Exactly one news filter is active');
    assert.equal(await p.locator('.captain-news-item').count(),tab==='all'?18:6);
    const editorial=await p.locator('.captain-editorial').boundingBox(),filters=await p.locator('.captain-journal > .captain-tabs').boundingBox(),news=await p.locator('.captain-news').boundingBox();
    assert(editorial.y+editorial.height<=filters.y+1&&filters.y+filters.height<=news.y+1,'V4 journal keeps editorial, filters and readable news in order '+width+' '+tab);
    assert(news.height>0&&news.y+news.height<=current.y+current.height+1,'News viewport remains inside the journal frame');
   }
   await p.locator('.captain-news').evaluate(e=>{e.scrollTop=e.scrollHeight;});
   assert(await p.locator('.captain-news-item').last().isVisible());
   const last=await p.locator('.captain-news-item').last().boundingBox();assert(last.y+last.height<=r.y+r.height,'Last publication reachable');
   await p.locator('.captain-news').evaluate(e=>{e.scrollTop=0;});await p.mouse.move(1,1);
   await p.screenshot({path:path.join(out,'journal-'+width+'.png')});
  }
  assert.deepEqual(errors,[]);console.log('PASS journal V4: welcome and updates in eight viewports, original art, all news filters and contained scrolling.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
