'use strict';
// Real Chromium regression fixture for the independently shipped weapons and
// extra VFX. It does not log in, simulate a battle, or measure device FPS.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = fs.promises;
const http = require('node:http');
const path = require('node:path');
const crypto = require('node:crypto');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');
const output = path.resolve(process.env.MARE_WEAPON_VFX_QA_DIR || path.join(root, 'artifacts/weapon-extra-vfx-browser'));
const modules = [
  'skill-remake-runtime.js', 'weapon-projectile-data.js', 'weapon-projectile-art.js',
  'extra-combat-vfx-data.js', 'extra-combat-vfx.js', 'combat-vfx-data.js',
  'combat-vfx.js', 'class-weapon-vfx.js', 'weekly-admirals.js', 'weekly-admiral-art.js',
  'tests/fixtures/weapon-extra-vfx-browser.js',
];
const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Kaizoku Idle · projéteis e efeitos</title><style>
*{box-sizing:border-box}body{margin:0;background:#101923;color:#ecf2f6;font:15px system-ui,sans-serif}header{padding:28px 24px;border-bottom:1px solid #40515d;background:#17232f}h1{font-size:25px;margin:0 0 8px;color:#ead399}header p{max-width:960px;margin:0;line-height:1.5;color:#b8c9d7}main{padding:18px 24px 32px;max-width:1600px;margin:auto}h2{font-size:20px;margin:20px 0 14px;color:#ead399}.grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px}article{background:#1b2b38;border:1px solid #40515d;border-radius:8px;min-width:0;overflow:hidden}h3{font-size:14px;line-height:1.35;min-height:52px;margin:0;padding:14px 14px 0}article p{color:#b3c5d2;font-size:12px;margin:0;padding:5px 14px 0}article canvas{width:100%;height:auto;display:block;image-rendering:pixelated}#probe{display:none}@media(max-width:800px){.grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:480px){header{padding:22px 18px}main{padding:10px 18px 24px}.grid{grid-template-columns:minmax(0,1fr)}h1{font-size:22px}}
</style></head><body><header><h1>Kaizoku Idle · projéteis e efeitos adicionais</h1><p>16 armas e 12 efeitos adicionais. Amostras dos consumidores reais, com atlas WebP. Os projéteis são ampliados 2× nesta revisão; posição, dano e recarga continuam sob controle do combate.</p></header><canvas id="probe" width="420" height="420"></canvas><main><h2>Projéteis por arma</h2><section id="weapons" class="grid"></section><h2>Talentos, campos e chefes</h2><section id="extras" class="grid"></section><h2>Talentos vistos por outros jogadores e no replay</h2><section id="public-talents" class="grid"></section></main>${modules.map(file => '<script src="/' + file + '"></script>').join('')}</body></html>`;
const report = {
  kind: 'real-chromium-weapon-and-extra-consumer-regression',
  generatedAt: new Date().toISOString(),
  authenticatedCombatVerified: false, gameplaySimulationVerified: false,
  deviceFpsVerified: false, independentOfRemake528: true,
  sourceSha256: Object.fromEntries(modules.map(file => [file, crypto.createHash('sha256').update(fs.readFileSync(path.join(root, file))).digest('hex')])),
  viewports: [], failures: [],
};
const server = http.createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    if (pathname === '/') { response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); response.end(html); return; }
    if (pathname === '/favicon.ico') { response.writeHead(204); response.end(); return; }
    const file = path.resolve(root, '.' + pathname);
    if (!file.startsWith(root + path.sep)) { response.writeHead(403); response.end(); return; }
    const body = await fsp.readFile(file);
    response.writeHead(200, { 'Content-Type': file.endsWith('.js') ? 'text/javascript' : file.endsWith('.webp') ? 'image/webp' : file.endsWith('.png') ? 'image/png' : 'application/octet-stream', 'Cache-Control': 'public,max-age=3600' });
    response.end(body);
  } catch { response.writeHead(404); response.end(); }
});
const assetRequests = requests => requests.filter(url => /\/assets\//.test(url));
const legacyPngs = requests => requests.filter(url => /\/assets\/effects\/class-weapons\/projectile-\d+\.png/.test(url));
function observe(page, expectedErrors = []) {
  const requests = [], errors = [];
  page.on('request', request => requests.push(request.url()));
  page.on('pageerror', error => errors.push(error.message));
  page.on('requestfailed', request => { if (!expectedErrors.some(pattern => pattern.test(request.url()))) errors.push(request.url() + ': ' + request.failure()?.errorText); });
  page.on('response', response => { if (response.status() >= 400 && !expectedErrors.some(pattern => pattern.test(response.url()))) errors.push(response.url() + ': HTTP ' + response.status()); });
  return { requests, errors };
}
async function transportCase(browser, url, viewport, failed) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  const page = await context.newPage(), blocked = [], patterns = [/\/monsoon-shot\.webp$/, /\/weekly-frost-32\.webp$/];
  let bothHeld;
  const transportsHeld = new Promise(resolve => { bothHeld = resolve; });
  const observed = observe(page, failed ? patterns : []);
  for (const pattern of patterns) await page.route(pattern, async route => {
    if (failed) { await route.fulfill({ status: 503, contentType: 'text/plain', body: 'Intentional unavailable WebP for regression' }); return; }
    await new Promise(resolve => { blocked.push({ route, resolve }); if (blocked.length === 2) bothHeld(); });
  });
  try {
    await page.goto(url, { waitUntil: 'load' });
    assert.equal(assetRequests(observed.requests).length, 0, 'Boot must not request unused image assets');
    const pending = await page.evaluate(() => ({
      weapon: VfxBrowserQA.paintWeapon('monsoon-shot', { repeat: 20 }),
      extra: VfxBrowserQA.paintExtra('talent:ice', { repeat: 20 }),
    }));
    for (const result of Object.values(pending)) {
      assert.ok(result.visible > 0, 'A pending atlas must retain visible fallback');
      assert.equal(result.statePreserved, true);
    }
    if (!failed) {
      await page.waitForFunction(() => MareSkillRemake.stats().activeDecodes === 2);
      await transportsHeld;
      assert.equal(blocked.length, 2, 'Both real WebP loads must be held in transport');
      assert.equal(legacyPngs(observed.requests).length, 0, 'Pending WebP must not start a parallel PNG');
      for (const hold of blocked.splice(0)) { await hold.route.continue(); hold.resolve(); }
    }
    await page.evaluate(() => MareSkillRemake.preload(['weapon:monsoon-shot', 'talent:ice']));
    const fallbackResponse = failed ? page.waitForResponse(response => /\/projectile-121\.png$/.test(response.url()), { timeout: 10000 }) : null;
    const settled = await page.evaluate(() => ({
      weapon: VfxBrowserQA.paintWeapon('monsoon-shot', { repeat: 20 }),
      extra: VfxBrowserQA.paintExtra('talent:ice', { repeat: 20 }),
    }));
    if (fallbackResponse) assert.equal((await fallbackResponse).status(), 200);
    for (const result of Object.values(settled)) {
      assert.ok(result.visible > 0, 'Failed/successful decode must preserve visible presentation');
      assert.equal(result.statePreserved, true);
      if (!failed) assert.ok(result.stats.draws > 0, 'The settled atlas must replace the fallback');
    }
    assert.equal(observed.requests.filter(path => /\/monsoon-shot\.webp$/.test(path)).length, 1, 'Repeated frames must not create another WebP request');
    assert.equal(observed.requests.filter(path => /\/weekly-frost-32\.webp$/.test(path)).length, 1, 'The same extra atlas is requested once');
    assert.equal(legacyPngs(observed.requests).length, failed ? 1 : 0, 'Legacy PNG is used once only after failure');
    assert.deepEqual(observed.errors, []);
    return { status: 'passed', pending, settled, imageRequests: assetRequests(observed.requests).map(path => new URL(path).pathname), expectedHttpFailures: failed ? 2 : 0, errors: observed.errors };
  } finally {
    for (const hold of blocked.splice(0)) { await hold.route.abort().catch(() => {}); hold.resolve(); }
    await context.close();
  }
}
(async () => {
  await fsp.mkdir(output, { recursive: true });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = 'http://127.0.0.1:' + server.address().port + '/';
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH || (fs.existsSync('/tmp/chromium') ? '/tmp/chromium' : fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  try {
    report.browserVersion = browser.version();
    for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
      const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
      const page = await context.newPage(), observed = observe(page), result = { viewport };
      try {
        await page.goto(url, { waitUntil: 'load' });
        assert.equal(assetRequests(observed.requests).length, 0, 'No unused assets may load on boot');
        result.initialImageRequests = 0;
        await page.evaluate(() => MareWeaponProjectileArt.preload(['wind-shot']));
        assert.deepEqual(assetRequests(observed.requests).map(path => new URL(path).pathname), ['/assets/effects/weapon-projectiles-v1/wind-shot.webp']);
        const before = assetRequests(observed.requests).length;
        const repeated = await page.evaluate(() => VfxBrowserQA.paintWeapon('wind-shot', { repeat: 30 }));
        assert.ok(repeated.stats.draws >= 30); assert.ok(repeated.visible); assert.equal(repeated.statePreserved, true);
        assert.equal(assetRequests(observed.requests).length, before, 'Repeated frames reuse the decoded atlas');
        result.onDemand = { requestedStyles: ['wind-shot'], repeatedFrames: 30, duplicateImageRequests: 0 };
        if (process.env.MARE_VFX_QA_MUTATION === 'disable-weapon-painter') await page.evaluate(() => { MareWeaponProjectileArt = { ...MareWeaponProjectileArt, draw: () => false }; });
        result.weapons = await page.evaluate(() => VfxBrowserQA.runWeapons());
        result.extras = await page.evaluate(() => VfxBrowserQA.runExtras());
        result.publicTalents = await page.evaluate(() => VfxBrowserQA.runPublicTalents());
        result.budget = await page.evaluate(() => VfxBrowserQA.runBudget());
        result.gallery = await page.evaluate(() => VfxBrowserQA.gallery());
        result.imageRequests = assetRequests(observed.requests).map(path => new URL(path).pathname);
        result.legacyPngRequests = legacyPngs(observed.requests).map(path => new URL(path).pathname);
        result.errors = observed.errors;
        result.failures = [...result.weapons.failures, ...result.extras.failures, ...result.publicTalents.failures, ...result.budget.failures, ...observed.errors];
        if (result.gallery.horizontalOverflow) result.failures.push('Gallery overflows the viewport horizontally');
        if (result.gallery.cards !== 37) result.failures.push('Gallery must contain 16 weapons, 12 extra consumers and 9 public talent projections');
        if (result.legacyPngRequests.length) result.failures.push('Ready authored atlas unexpectedly requested legacy PNG');
        result.screenshot = 'weapon-extra-' + viewport.width + '.png';
        await page.screenshot({ path: path.join(output, result.screenshot), fullPage: true, animations: 'disabled' });
        result.pendingTransport = await transportCase(browser, url, viewport, false);
        result.failedTransport = await transportCase(browser, url, viewport, true);
        report.viewports.push(result);
        report.failures.push(...result.failures.map(failure => viewport.width + ': ' + failure));
      } finally { await context.close(); }
    }
    report.status = report.failures.length ? 'failed' : 'passed';
    await fsp.writeFile(path.join(output, 'browser-validation.json'), JSON.stringify(report, null, 2) + '\n');
    console.log(JSON.stringify({ status: report.status, browserVersion: report.browserVersion, viewports: report.viewports.map(value => ({ width: value.viewport.width, weapons: value.weapons.samples.length, extras: value.extras.samples.length, publicTalents: value.publicTalents.samples.length, failures: value.failures.length })), failureCount: report.failures.length, failures: report.failures.slice(0, 20), output }, null, 2));
    assert.equal(report.failures.length, 0, 'Real browser VFX regressions failed');
  } catch (error) {
    report.status = 'failed'; report.fatalError = error.stack || String(error);
    await fsp.writeFile(path.join(output, 'browser-validation.json'), JSON.stringify(report, null, 2) + '\n');
    throw error;
  } finally {
    await browser.close(); await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; server.close(); });
