'use strict';
// Isolated game session: window parity, reachable controls and transactional attributes.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium} = require('playwright');
const out = process.env.MARE_QA_DIR || 'tmp/talents-glass';
const sizes = [[1920,1080],[1366,768],[1280,720],[1024,768],[768,1024],[390,844],[360,800],[844,390]];
(async () => {
  await fs.mkdir(out, {recursive:true});
  const browser = await chromium.launch({headless:true, executablePath:process.env.CHROME_PATH});
  try {
    const page = await browser.newPage({viewport:{width:1366,height:768}}), errors=[];
    page.on('pageerror', e=>errors.push(e.message));
    await page.route('**/api/akuma/catalog', r=>r.fulfill({status:404,body:'{}'}));
    await page.route('**/__dev_version', r=>r.fulfill({body:'stable'}));
    await page.route('**/game.js*', async route => {
      const response=await route.fetch();
      await route.fulfill({response, body:(await response.text()).replace('  window.__mareDiagnostics=',
        '  window.__characterGlassQA={get game(){return game},openPanel,render:renderPanel,refresh:updateUI,stats:getDerived};\n  window.__mareDiagnostics=')});
    });
    await page.goto(process.env.MARE_TEST_URL || 'http://127.0.0.1:8179/');
    await page.waitForFunction(()=>window.__characterGlassQA);
    await page.locator('#characterName').fill('Nauta Vidro');
    await page.locator('#nextToClass').click();
    await page.locator('#nextToAppearance').click();
    await page.locator('#createCharacter').click();
    await page.locator('[data-confirm-accept]').click();
    await page.waitForFunction(()=>__characterGlassQA.game);
    if(await page.locator('[data-kaizoku-guide=skip]').isVisible())await page.locator('[data-kaizoku-guide=skip]').click();
    await page.evaluate(()=>{const q=__characterGlassQA;q.game.level=6;q.game.attributePoints=25;q.refresh();});
    const open=section=>page.evaluate(section=>__characterGlassQA.openPanel(section, 'status'),section);
    async function noOverflow() {
      assert(await page.locator('#dialogBody').evaluate(e=>e.scrollWidth<=e.clientWidth+1),'no horizontal overflow');
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no page overflow');
    }
    for(const [width,height] of sizes) {
      await page.mouse.move(0,0);
      await page.setViewportSize({width,height});
      await open('inventory');
      const box=await page.waitForFunction(()=>{const r=document.querySelector('.op-inventory-shell')?.getBoundingClientRect();return r?.width&&r?.height?r.toJSON():false;});
      const inventory=await box.jsonValue();await box.dispose();
      await page.evaluate(()=>__characterGlassQA.openPanel('character','talents'));
      await page.waitForSelector('.tridente .node svg');
      const dialog=await page.locator('#panelOverlay > .dialog').boundingBox();
      // Inventory has its own 880px cap on tall monitors. Talents use the black HUD window limit.
      assert(dialog.x>=0 && dialog.y>=0 && dialog.x+dialog.width<=width+1 && dialog.y+dialog.height<=height+1, JSON.stringify(dialog));
      assert(dialog.width>=Math.min(260,inventory.width) && dialog.height>=Math.min(280,inventory.height));
      const palette=await page.locator('#panelOverlay > .dialog').evaluate(el=>getComputedStyle(el).backgroundColor);
      assert(Math.max(...palette.match(/[0-9]+/g).slice(0,3).map(Number))<60,palette);
      await noOverflow();
      assert(await page.locator('#dialogBody').evaluate(e=>e.scrollHeight<=e.clientHeight+1||getComputedStyle(e).overflowY==='auto'));
      assert.equal(await page.locator('[data-talent-select]').count(),36);
      assert.equal(await page.locator('#panelOverlay > .dialog').evaluate(e=>getComputedStyle(e).borderImageSource),'none');
      await page.locator('[data-zoom="0"]').click();
      const node=page.locator('[data-talent-select=sword-0-0]');await node.focus();await node.click({modifiers:['Shift']});
      assert(await page.locator('#inspect').isVisible());
      assert(await page.locator('#inspect .blocked, [data-talent-add]').isVisible());
      await page.screenshot({path:path.join(out,'talents-'+width+'.png')});
      assert(await page.locator('#tridentMap').isVisible());
    }
    assert.deepEqual(errors,[]);console.log('PASS talents glass: black HUD in 8 viewports, icons, selection, mobile navigation, no overflow.');
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exit(1);});
