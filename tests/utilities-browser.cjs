'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {createServer} = require('node:http');
const {chromium} = require('playwright');

// This catches a missing service route, a non-functional transfer button, a lost
// item attribute after reload, and a warehouse that cannot be used on a phone.
// The game and its save/transfer functions are real; only QA accessors are
// injected into the response, as in the inventory/forge browser regressions.
const root = path.resolve(__dirname, '..');
const evidence = process.env.MARE_QA_DIR;
const mime = {'.html':'text/html','.js':'text/javascript','.cjs':'text/javascript',
  '.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp',
  '.svg':'image/svg+xml','.woff2':'font/woff2','.ttf':'font/ttf','.zip':'application/zip'};

async function serve(req, res) {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const file = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(root + path.sep)) return res.writeHead(403).end();
    const body = await fs.readFile(file);
    res.writeHead(200, {'Content-Type': mime[path.extname(file)] || 'application/octet-stream'}).end(body);
  } catch { res.writeHead(404).end(); }
}

async function capture(page, name) {
  if (evidence) await page.screenshot({path:path.join(evidence, name + '.png')});
}

async function fits(page, label) {
  const viewport = page.viewportSize();
  const box = await page.locator('#panelOverlay > .dialog').boundingBox();
  assert(box && box.x >= -1 && box.y >= -1 && box.x + box.width <= viewport.width + 1 &&
    box.y + box.height <= viewport.height + 1, label + ' fits inside the viewport: ' + JSON.stringify(box));
  const overflow = await page.locator('#dialogBody').evaluate(node => node.scrollWidth - node.clientWidth);
  assert(overflow <= 1, label + ' does not require horizontal scrolling: ' + overflow);
}

async function run() {
  if (evidence) await fs.mkdir(evidence, {recursive:true});
  const server = createServer(serve);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    browser = await chromium.launch({headless:true, executablePath:process.env.CHROME_PATH});
    const page = await browser.newPage({viewport:{width:1440,height:900}, reducedMotion:'reduce'});
    const errors = [], missing = new Set();
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => { if (response.status() === 404) missing.add(new URL(response.url()).pathname); });
    page.setDefaultTimeout(15000);
    await page.route('**/api/akuma/catalog', route => route.fulfill({status:404,body:'{}'}));
    await page.route('**/__dev_version', route => route.fulfill({body:'stable'}));
    await page.route('**/game.js*', async route => {
      const response = await route.fetch();
      const source = (await response.text()).replace('  window.__mareDiagnostics=',
        '  window.__utilitiesQA={get game(){return game},defs:itemDefs,newItem,openPanel,closePanel,render:renderPanel,refresh:updateUI,save:saveGame};\n  window.__mareDiagnostics=')
        .replaceAll('requestAnimationFrame(frame)', 'window.__testFrame=frame');
      await route.fulfill({response,body:source});
    });
    try {
      await page.goto(process.env.MARE_TEST_URL || 'http://127.0.0.1:' + server.address().port, {waitUntil:'domcontentloaded'});
      const launcher = page.locator('#mainMenu [data-panel="utilities"]');
      assert.equal(await launcher.count(), 1, 'The main HUD exposes Utilities in the former Forge position');
      await page.waitForFunction(() => window.__utilitiesQA, null, {timeout:45000});
      await page.locator('#gameLoading').waitFor({state:'hidden',timeout:90000});
      await page.locator('#characterName').fill('Nauta Cofre');
      await page.locator('#nextToClass').click();
      await page.locator('#nextToAppearance').click();
      await page.locator('#createCharacter').click();
      await page.locator('[data-confirm-accept]').click();
      await page.waitForFunction(() => window.__utilitiesQA.game);
      const skip = page.locator('[data-kaizoku-guide=skip]');
      if (await skip.isVisible()) await skip.click();

      const original = await page.evaluate(() => {
        const q = __utilitiesQA, game = q.game;
        game.level = 30; game.gold = 10000;
        const definition = q.defs.find(item => item.slot === 'weapon' && item.type === 'sword');
        const item = q.newItem(definition, 21, false, 'epic');
        item.plus = 4; item.sockets = ['pearl_int_1', null, null];
        // Real imbues include provenance; legacy sockets gain it on reload.
        item.socketBindings = [game.characterId, null, null];
        game.inventory = [item]; game.warehouse = [];
        q.save(); q.refresh();
        return JSON.parse(JSON.stringify(item));
      });

      if (evidence) await page.locator('#mainMenu').screenshot({path:path.join(evidence, 'utilidades-menu.png')});

      await launcher.click();
      assert.match(await page.locator('#dialogTitle').innerText(), /Utilidades/i);
      await page.keyboard.press('f');
      assert(await page.locator('#panelOverlay').evaluate(node=>node.classList.contains('hidden')), 'F closes Utilities when already open');
      await page.keyboard.press('f');
      assert.match(await page.locator('#dialogTitle').innerText(), /Utilidades/i);
      for (const [key,title] of [['i',/Inventário/i],['c',/Contratos/i]]) {
        await page.keyboard.press(key);
        assert.match(await page.locator('#dialogTitle').innerText(), title, key + ' opens its existing destination');
        await page.keyboard.press(key);
        assert(await page.locator('#panelOverlay').evaluate(node=>node.classList.contains('hidden')), key + ' closes that panel');
      }
      for (const [key,menu] of [['m','#modesQuickMenu'],['p','#characterQuickMenu']]) {
        await page.keyboard.press(key);assert(await page.locator(menu).isVisible());
        await page.keyboard.press(key);assert(!(await page.locator(menu).isVisible()), key + ' closes its menu');
      }
      await page.keyboard.press('p');
      await page.locator('#characterQuickMenu [data-character-section="status"]').click();
      await page.keyboard.press('p');
      assert(await page.locator('#panelOverlay').evaluate(node=>node.classList.contains('hidden')), 'P closes the Character page');
      await page.keyboard.press('f');
      for (const service of ['forge','shop','warehouse']) assert(await page.locator('[data-utility-open="' + service + '"]').isVisible());
      await fits(page, 'Utilities desktop');
      await capture(page, 'utilidades-desktop');

      await page.locator('[data-utility-open=forge]').click();
      assert.match(await page.locator('#dialogTitle').innerText(), /Forja das Correntes/i);
      assert(await page.locator('[data-forge-tab=upgrade]').isVisible());
      await page.locator('#utilitiesBack').click();
      await page.locator('[data-utility-open=shop]').click();
      assert(await page.locator('[data-merchant-order=health]').isVisible());
      const stock = await page.evaluate(() => ({gold:__utilitiesQA.game.gold,potions:__utilitiesQA.game.potions}));
      await page.locator('[data-merchant-order=health] input').fill('2');
      await page.locator('[data-buy-potion=health]').click();
      const bought = await page.evaluate(() => ({gold:__utilitiesQA.game.gold,potions:__utilitiesQA.game.potions}));
      assert.equal(bought.potions, stock.potions + 2, 'The Utilities shop completes a real potion purchase');
      assert.equal(bought.gold, stock.gold - 70, 'Two health potions cost 70 Berry');

      await page.locator('#utilitiesBack').click();
      await page.locator('[data-utility-open=warehouse]').click();
      const bagItem = page.locator('[data-warehouse-side=inventory][data-warehouse-item="' + original.id + '"]');
      await bagItem.click();
      await page.locator('[data-warehouse-action=deposit]').click();
      await page.waitForFunction(id => __utilitiesQA.game.warehouse.some(item => item.id === id), original.id);
      let stored = await page.evaluate(id => ({bag:__utilitiesQA.game.inventory.filter(item => item.id === id),warehouse:__utilitiesQA.game.warehouse.filter(item => item.id === id)}), original.id);
      assert.equal(stored.bag.length, 0, 'Deposit removes the original item from the bag');
      assert.deepEqual(stored.warehouse, [original], 'Deposit preserves the exact item, refinement and sockets');
      await fits(page, 'Warehouse desktop');
      await capture(page, 'armazem-desktop');

      await page.reload({waitUntil:'domcontentloaded'});
      await page.waitForFunction(() => window.__utilitiesQA?.game, null, {timeout:45000});
      await page.locator('#gameLoading').waitFor({state:'hidden',timeout:90000});
      stored = await page.evaluate(id => ({bag:__utilitiesQA.game.inventory.filter(item => item.id === id),warehouse:__utilitiesQA.game.warehouse.filter(item => item.id === id)}), original.id);
      assert.equal(stored.bag.length, 0);
      assert.deepEqual(stored.warehouse, [original], 'Reload retains the warehouse item without duplicating it');
      await page.setViewportSize({width:390,height:844});
      await launcher.click();
      await fits(page, 'Utilities mobile');
      await capture(page, 'utilidades-mobile');
      await page.locator('[data-utility-open=warehouse]').click();
      await fits(page, 'Warehouse mobile');
      const titleLines = await page.locator('#dialogTitle').evaluate(node => {
        const range = document.createRange(); range.selectNodeContents(node);
        return range.getClientRects().length;
      });
      assert.equal(titleLines, 1, 'The short warehouse title stays readable on one line beside the navigation controls');
      await page.locator('[data-warehouse-side=warehouse][data-warehouse-item="' + original.id + '"]').click();
      const withdraw = page.locator('[data-warehouse-action=withdraw]');
      await withdraw.scrollIntoViewIfNeeded();
      await capture(page, 'armazem-mobile');
      await withdraw.click();
      const retrieved = await page.evaluate(id => ({bag:__utilitiesQA.game.inventory.filter(item => item.id === id),warehouse:__utilitiesQA.game.warehouse.filter(item => item.id === id)}), original.id);
      assert.deepEqual(retrieved.bag, [original], 'Withdrawal restores the original item');
      assert.equal(retrieved.warehouse.length, 0, 'Withdrawal removes the stored copy');
      assert.deepEqual(errors, [], 'No browser runtime errors');
      console.log('PASS Utilities navigation, Forge, Donquixote purchase, warehouse deposit/reload/withdraw, desktop and mobile layout');
    } catch (error) {
      await capture(page, 'utilidades-falha');
      console.error('Browser errors:', JSON.stringify(errors));
      console.error('Missing assets:', JSON.stringify([...missing].slice(0,60)));
      throw error;
    }
  } finally {
    await browser?.close();
    await new Promise(resolve => server.close(resolve));
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
