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
      const index = await fetch(document.documentElement.dataset.gameContent).then(response => response.json());
      const release = globalThis.MarePlayerV6Release;
      if (!release?.manifestURL) throw Error('Personagem V6 sem revisão publicada.');
      const manifestResponse = await fetch(release.manifestURL);
      if (!manifestResponse.ok) throw Error('Manifesto V6 indisponível.');
      const manifest = await manifestResponse.json();
      const paths = [{path:'assets/player-v6/manifest.json',
        revision:new URL(release.manifestURL, location.href).searchParams.get('v')}];
      for (const profile of ['desktop', 'mobile', 'economy']) {
        const source = Object.values(manifest.lods?.[profile]?.sources || {})[0];
        if (!source?.url || !source.sha256) throw Error('Perfil V6 incompleto: ' + profile);
        paths.push({path:'assets/player-v6/' + source.url, hash:source.sha256,
          width:source.width, height:source.height});
      }
      if (document.documentElement.hasAttribute('data-remote-game-assets')) paths.push({
        path:'assets/skins/visual-completo/luffy/atlases/attack_brawler_bare/east.png', external:true,
      });
      const digest = async bytes => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
        value => value.toString(16).padStart(2, '0')).join('');
      return Promise.all(paths.map(async expected => {
        const {path} = expected;
        const entry = index.files[path];
        if (!entry) throw Error('Recurso publicado ausente do catálogo: ' + path);
        const [unitIndex, offset, size, mime] = entry;
        const [unitPath, unitSize, unitHash, external] = index.units[unitIndex];
        const response = await fetch(path);
        const bytes = await response.arrayBuffer();
        const actual = await digest(bytes);
        const unitBytes = unitPath === path ? bytes : await fetch(unitPath).then(result => {
          if (!result.ok) throw Error('Pacote publicado indisponível: ' + unitPath);
          return result.arrayBuffer();
        });
        let decoded = true;
        if (expected.width) {
          const bitmap = await createImageBitmap(new Blob([bytes], {type:mime}));
          decoded = bitmap.width === expected.width && bitmap.height === expected.height;
          bitmap.close();
        }
        return {path, ok:response.ok && bytes.byteLength === size && decoded &&
          unitBytes.byteLength === unitSize && await digest(unitBytes) === unitHash &&
          await digest(unitBytes.slice(offset, offset + size)) === actual &&
          (!expected.hash || actual === expected.hash) &&
          (!expected.revision || actual.startsWith(expected.revision)) &&
          (!expected.external || external === true)};
      }));
    });
    assert(verification.every(entry => entry.ok), JSON.stringify(verification));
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

