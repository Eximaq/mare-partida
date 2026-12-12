'use strict';
// Real renderer in an isolated local session; no production save or travel API.
const assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path'), {chromium}=require('playwright');
const out=process.env.MARE_QA_DIR||'tmp/voyage-glass';
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
 try {
  const page=await browser.newPage({viewport:{width:1366,height:768}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const source=fs.readFileSync(path.join(__dirname,'../game.js'),'utf8').replace('  window.__mareDiagnostics=',
   '  window.__voyageGlassQA={get game(){return game},open:openPanel};window.__mareDiagnostics=');
  await page.route('**/game.js*',r=>r.fulfill({contentType:'application/javascript',body:source}));
  await page.goto(process.env.MARE_TEST_URL);
  await page.waitForFunction(()=>window.__voyageGlassQA);
  await page.locator('#characterName').fill('Nauta Vidro');
  await page.locator('#nextToClass').click();await page.locator('#nextToAppearance').click();
  await page.locator('#createCharacter').click();await page.locator('[data-confirm-accept]').click();
  await page.locator('[data-kaizoku-guide=skip]').click();
  await page.waitForFunction(()=>__voyageGlassQA.game);
  const open=name=>page.evaluate(name=>__voyageGlassQA.open(name),name);
  for(const [width,height] of [[1920,1080],[1366,768],[1280,720],[1024,768],[768,1024],[390,844],[360,800],[844,390]]){
   await page.setViewportSize({width,height});await open('inventory');
   // ResizeObserver can replace the inventory between visibility and boundingBox.
   // Capture visibility and geometry atomically in the browser's current frame.
   const inventory=await (await page.waitForFunction(()=>{
    const r=document.querySelector('.op-inventory-shell')?.getBoundingClientRect();
    return r?.width&&r?.height?r.toJSON():false;
   })).jsonValue();
   await open('map');await page.evaluate(()=>document.fonts.ready);
   const dialog=await page.locator('#panelOverlay > .dialog').boundingBox();
   assert.equal(await page.locator('#panelOverlay > .dialog').evaluate(e=>getComputedStyle(e).borderImageSource),'none','Map uses the approved thin glass frame');
   const frameHeight=await page.locator('#panelOverlay > .dialog').evaluate(e=>{
     const ruler=document.createElement('div');
     ruler.style.cssText='position:absolute;visibility:hidden;height:calc(var(--glass-window-limit) - 18px)';
     e.append(ruler);try{return ruler.getBoundingClientRect().height;}finally{ruler.remove();}
   });
   assert(Math.abs(dialog.width-inventory.width)<2&&Math.abs(dialog.height-frameHeight)<2,'Map matches the glass layout at '+width);
   assert(dialog.x>=0&&dialog.y>=0&&dialog.x+dialog.width<=width+1&&dialog.y+dialog.height<=height+1);
   for(const region of ['east-blue','alabasta','skypiea']){
    await page.locator('[data-voyage-region='+region+']').click();
    const islands=page.locator('[data-island]');
    if(await islands.count()){
     await islands.first().click();
     const button=await page.locator('[data-travel-island]').boundingBox();
     assert(button.y>=dialog.y&&button.y+button.height<=dialog.y+dialog.height,'Travel action remains visible at '+width);
     await page.locator('[data-voyage-back]').click();
     assert(await islands.first().isVisible(),'Return restores the islands');
    } else assert(await page.locator('.voyage-empty').isVisible());
    assert(await page.locator('#dialogBody').evaluate(e=>e.scrollWidth<=e.clientWidth+1&&e.scrollHeight<=e.clientHeight+1),'Window has no outer scrollbar at '+width);
   }
   await page.locator('[data-voyage-region=east-blue]').click();
   await page.screenshot({path:path.join(out,'map-'+width+'.png')});
   await page.locator('[data-island=dawn]').click();
   await page.screenshot({path:path.join(out,'details-'+width+'.png')});
  }
  await page.evaluate(()=>{__voyageGlassQA.game.level=16;});
  for(const [width,height,suffix] of [[1366,768,'desktop'],[390,844,'celular']]){
   await page.setViewportSize({width,height});await open('map');
   await page.waitForFunction(()=>[...document.querySelectorAll('.voyage-region-emblem')].filter(img=>img.naturalWidth>0).length===7);
   assert.deepEqual(await page.locator('[data-voyage-region][data-available=true]').evaluateAll(tabs=>tabs.map(tab=>tab.dataset.voyageRegion)),['east-blue']);
   await page.locator('[data-island=conchas]').click();
   await page.waitForFunction(()=>document.querySelector('[data-voyage-portrait]')?.naturalWidth>0&&
    document.querySelector('.voyage-region-emblem')?.naturalWidth>0);
   assert.match(await page.locator('.voyage-enemy-banner').innerText(),/Helmeppo[\s\S]*Nv\. 8/);
   assert.doesNotMatch(await page.locator('.voyage-enemy-banner').innerText(),/Patrulha/);
   assert(await page.locator('[data-voyage-portrait]').evaluate(img=>img.width>=img.parentElement.clientWidth-1));
   const info=page.getByRole('button',{name:'Entenda a XP da caçada'});
   const tooltip=page.locator('#gameTooltip');
   assert.equal(await page.locator('.voyage-destination-xp strong').innerText(),'50%');
   const drops=page.locator('.voyage-destination-loot li');
   assert.equal(await drops.count(),5);
   assert.match(await drops.last().innerText(),/Frag(?:mentos|\.) de Akuma[\s\S]*Rank E/i);
   assert.match(await page.locator('[data-travel-island=conchas]').evaluate(e=>getComputedStyle(e).backgroundImage),/^linear-gradient/);
   assert(await page.locator('.voyage-destination-about summary').evaluate(el=>el.getBoundingClientRect().bottom<=el.closest('.voyage-detail-scroll').getBoundingClientRect().bottom));
   await page.locator('#panelOverlay > .dialog').screenshot({path:path.join(out,'conchas-piloto-'+suffix+'.png')});
   if(suffix==='desktop')await info.hover();else await info.click();
   await tooltip.waitFor({state:'visible'});
   assert.match(await tooltip.innerText(),/nível já liberou uma caçada mais avançada.*metade/);
   if(suffix==='desktop')await page.screenshot({path:path.join(out,'conchas-piloto-info-xp.png')});
   await page.keyboard.press('Escape');
   assert(await tooltip.isHidden());
   await page.getByText('Sobre esta ilha',{exact:true}).click();
   assert(await page.locator('.voyage-destination-about p').isVisible());
   assert(await page.locator('[data-travel-island=conchas]').isEnabled());
   assert(await page.locator('#dialogBody').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
   await page.locator('[data-voyage-back]').click();
   assert(await page.locator('[data-island=conchas]').isVisible());
  }
  await page.setViewportSize({width:1366,height:768});
  await page.locator('[data-island=orange-town]').click();
  await page.waitForFunction(()=>[...document.querySelectorAll('[data-voyage-portrait]')].filter(img=>img.naturalWidth>0).length===2);
  assert.deepEqual(await page.locator('.voyage-enemy-caption strong').allTextContents(),['Mr. 3','Cabaji']);
  await page.locator('#panelOverlay > .dialog').screenshot({path:path.join(out,'orange-town-dois-monstros.png')});
  await page.locator('[data-voyage-region=marineford]').click();
  await page.locator('[data-island=marineford-06]').click();
  assert(await page.locator('[data-travel-island=marineford-06]').isDisabled());
  await page.evaluate(()=>{__voyageGlassQA.game.level=180;});
  await open('map');
  assert.equal(await page.locator('[data-voyage-region][data-available=true]').count(),7);
  await page.locator('[data-voyage-region=marineford]').click();
  await page.locator('[data-island=marineford-06]').click();
  await page.waitForFunction(()=>document.querySelector('[data-voyage-portrait]')?.naturalWidth>0);
  assert(await page.locator('[data-travel-island=marineford-06]').isEnabled());
  const [gear,,fragment]=await page.locator('[aria-label="Drops possíveis"] li').evaluateAll(items=>items.map(item=>item.getBoundingClientRect().toJSON()));
  assert(fragment.y>=gear.bottom&&fragment.width>gear.width,'the fragment has a full row without overlapping equipment');
  await page.locator('#panelOverlay > .dialog').screenshot({path:path.join(out,'marineford-disponivel.png')});
  assert.deepEqual(errors,[]);
  console.log('PASS map glass: inventory width and glass height, three regions, selection/back, visible travel and no outer scroll in eight viewports.');
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
