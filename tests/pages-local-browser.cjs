const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');
const {assertHudHeading, headingViewports} = require('./hud-heading-browser-asserts.cjs');

async function verify() {
  const url = new URL(process.env.MARE_TEST_URL);
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
  try {
    const page = await browser.newPage();
    const backendRequests = [];
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    await page.route('**/*', route => {
      const target = new URL(route.request().url());
      if (target.origin !== url.origin || !target.pathname.startsWith(url.pathname) ||
          /\/(?:api|v1|account-client|online)\//.test(target.pathname)) {
        backendRequests.push(target.pathname);
        return route.abort();
      }
      return route.continue();
    });
    await page.goto(url.href);
    await page.locator('#gameLoading').waitFor({ state: 'hidden', timeout: 240000 });
    const verification = await page.evaluate(async () => {
      if (!document.documentElement.hasAttribute('data-remote-game-assets')) return null;
      const index = await fetch(document.documentElement.dataset.gameContent).then(response => response.json());
      const paths = [
        'assets/skins/visual-completo/luffy/atlases/attack_brawler_bare/east.png',
        'tools/rework-base-hd/archives/male-idle-south-0.zip',
      ];
      return Promise.all(paths.map(async path => {
        const [, size, hash, external] = index.units[index.files[path][0]];
        const response = await fetch(path);
        const bytes = await response.arrayBuffer();
        const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
        const actual = Array.from(digest, value => value.toString(16).padStart(2, '0')).join('');
        return {path, ok: response.ok && external && bytes.byteLength === size && actual === hash};
      }));
    });
    if (verification) assert(verification.every(entry => entry.ok), JSON.stringify(verification));
    await page.locator('#characterName').fill('Nauta Local');
    await page.locator('#nextToClass').click();
    await page.locator('#nextToAppearance').click();
    await page.locator('#createCharacter').click();
    const confirmation = page.getByRole('alertdialog');
    assert.equal(await confirmation.evaluate(el => getComputedStyle(el).borderImageSource), 'none');
    await confirmation.locator('[data-confirm-accept]').click();
    await page.locator('#startOverlay').waitFor({ state: 'hidden' });
    await page.locator('[data-kaizoku-guide=skip]').click();
    // Use the real game windows and the built Pages cascade, including the
    // inventory's separate heading. Capture the old design before a RED failure.
    if (await page.locator('#panelOverlay').isVisible()) await page.locator('#closePanel').click();
    const out = process.env.MARE_QA_DIR || path.join(__dirname, '../tmp/event-announcements');
    for (const panel of [
      {name:'personagem', text:'Personagem', header:'#panelOverlay .dialog-header', title:'#dialogTitle', close:'#closePanel'},
      {name:'inventario', text:'Inventário', header:'#panelOverlay .op-topbar', title:'#panelOverlay .op-title-banner h2', close:'#panelOverlay [data-close-panel]'},
    ]) {
      if (panel.name === 'personagem') {
        await page.locator('#characterMenuTrigger').click();
        await page.locator('[data-character-section="status"]').click();
      } else await page.locator('#mainMenu [data-panel="inventory"]').click();
      for (const viewport of headingViewports) {
        await page.setViewportSize(viewport);
        await assertHudHeading(page, {...panel, dialog:'#panelOverlay > .dialog', out});
      }
      await page.locator(panel.close).click();
    }
    await page.setViewportSize(headingViewports[0]);
    await page.locator('#characterMenuTrigger').click();
    await page.locator('[data-character-section="hierarchy"]').click();
    await page.locator('.hierarchy-board-status').waitFor();
    assert.deepEqual(backendRequests, [], 'O Pages deve funcionar sem consultar APIs');
    assert.match(await page.locator('.hierarchy-board-status').innerText(), /modo online/i);
    assert.equal(await page.locator('[data-hierarchy-retry]').count(), 0);
    await page.reload();
    await page.locator('#startOverlay').waitFor({ state: 'hidden' });
    const name = await page.evaluate(() => JSON.parse(localStorage.getItem('mare-partida-save-v1')).name);
    assert.equal(name, 'Nauta Local');
    assert.deepEqual(backendRequests, []);
    assert.deepEqual(pageErrors, []);
    console.log('Pages local: criação, cabeçalhos de personagem/inventário em 3 larguras, hierarquia e save após recarga passaram sem acesso à API.');
  } finally {
    await browser.close();
  }
}

verify().catch(error => { console.error(error); process.exitCode = 1; });
