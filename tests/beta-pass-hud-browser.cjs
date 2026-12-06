'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const root = path.resolve(__dirname, '..');
(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH});
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('https://qa.invalid/**', async route => {
      const file = new URL(route.request().url()).pathname;
      const source = file.startsWith('/online/') ? 'apps/account-client/'+file.slice(8) : file.slice(1);
      if (file === '/') {
        return route.fulfill({contentType:'text/html',body:`<!doctype html><html><head>
          <link rel="stylesheet" href="/apps/account-client/game.css">
          <link rel="stylesheet" href="/hud-glass.css">
          <link rel="stylesheet" href="/rebrand-character.css">
          <script defer src="/apps/account-client/game-ui.js"></script></head>
          <body class="online-game"><main id="app" class="hud-nautical"><header class="topbar nautical-profile" style="width:120px;height:90px">Teste</header></main></body></html>`});
      }
      const absolute = path.join(root,source);
      if (fs.existsSync(absolute)) return route.fulfill({path:absolute});
      return route.abort();
    });
    await page.goto('https://qa.invalid/');
    await page.evaluate(() => {
      window.testOrder = null;
      window.orders = 0;
      const client = {
        available:true, controlled:true, data:{character:{id:'fixture',name:'Navegante QA'},online:{}},
        subscribe(){}, async read(){}, async renew(){},
        async api(endpoint, command) {
          if (endpoint === '/v1/beta-supporter') return {enabled:true,amountCents:9990,order:window.testOrder};
          if (endpoint === '/v1/beta-supporter/order') {
            if (command.characterId !== 'fixture') throw new Error('Unexpected character');
            window.orders++;
            window.testOrder = {characterId:'fixture',status:'pending',amountCents:9990,qrCode:'PIX-FIXTURE'};
            return {order:window.testOrder};
          }
          throw new Error('Unexpected API call: '+endpoint);
        }
      };
      window.MareOnlineGameUI.mount(client,{sync(){},message(error){throw new Error(error);}});
    });
    // Keep the real dialog and styles. Stub the commerce client so the test cannot create charges.
    for (const [width,height] of [[1366,768],[390,844],[320,740],[844,390]]) {
      await page.setViewportSize({width,height});
      await page.evaluate(() => {window.testOrder = null});
      const offer = page.locator('#betaAnnouncementDialog');
      const trigger = page.locator('#betaAnnouncementToggle');
      const measure = async (limit) => {
        const box = await offer.boundingBox();
        assert(box.width <= limit && box.height <= height-22 && box.x >= 0 && box.y >= 0,
          `Payment dialog exceeded its bounds at ${width}×${height}: ${JSON.stringify(box)}`);
        const material = await offer.evaluate(e => ({color:getComputedStyle(e).backgroundColor,overflow:e.scrollWidth-e.clientWidth}));
        assert.match(material.color,/^rgba\(.*0\.[0-9]+\)$/);
        assert(material.overflow <= 1);
      };
      await trigger.click();
      await page.waitForFunction(() => !document.querySelector('.beta-donate').disabled);
      await offer.locator('.beta-benefits figure img').evaluate(e => e.decode());
      await measure(560);
      await offer.getByRole('button',{name:'Doar agora'}).click();
      await offer.getByRole('heading',{name:'Pague com Pix'}).waitFor();
      assert.equal(await offer.getByLabel('Pix Copia e Cola').inputValue(),'PIX-FIXTURE');
      await measure(400);
      await page.evaluate(() => {window.testOrder = {...window.testOrder,status:'delivered'}});
      if (await offer.getByRole('button',{name:'Atualizar situação'}).isVisible()) await offer.getByRole('button',{name:'Atualizar situação'}).click({timeout:2500}).catch(()=>{});
      await offer.getByRole('heading',{name:'Apoio confirmado'}).waitFor();
      const art = offer.locator('.beta-delivered-art');
      await art.evaluate(e => e.decode());
      const rect = await art.boundingBox();
      assert(rect.width <= 280 && Math.abs(rect.width-rect.height) < 2);
      await measure(352);
      await offer.locator('.beta-close').click();
      await offer.waitFor({state:'hidden'});
      console.log('PASS source payment HUD at '+width+'x'+height);
    }
    assert.equal(await page.evaluate(() => window.orders),4);
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
