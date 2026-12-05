'use strict';

// Real Chromium component smoke: shipped UI, presenter, terrain, animation and
// atlas files. The session and avatar drawing are isolated QA boundaries; this
// does not claim backend combat or Paper Doll coverage. No production requests.
// NODE_PATH=<isolated playwright node_modules> node tests/kingdom-war-arena-browser.cjs
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const repo = path.resolve(__dirname, '..');
const W = require(path.join(repo, 'kingdom-war.js'));
const output = path.resolve(process.env.MARE_QA_DIR || path.join(os.tmpdir(), 'mare-kingdom-war-arena'));
const SELF = '11111111-1111-4111-8111-111111111111';
const NOW = Date.parse('2026-12-05T17:10:00Z');
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.json': 'application/json' };

function fixtureState() {
  const character = { id: SELF, name: 'Navegante', classId: 'sword', factionId: 'pirate' };
  const state = W.project(W.create(W.calendar(NOW)), NOW, character, {}, null);
  const actors = Array.from({ length: 24 }, (_, i) => ({
    id: i ? 'fighter-' + i : SELF, name: 'Combatente ' + (i + 1), side: i < 12 ? 'attack' : 'defend',
    classId: ['sword', 'gunner', 'healer', 'brawler'][i % 4], hp: 1000, maxHP: 1000, energy: 100, maxEnergy: 100, level: 100,
    hero: { x: i < 12 ? 512 : 1792, y: 650 + (i % 12) * 32, direction: i < 12 ? 'right' : 'left', moving: false },
    pose: null, transformed: false, fruitId: null, appearance96: null, hideHeadgear: false
  }));
  Object.assign(state, { phase: 'prepare', arena: null,
    crews: [{ id: 'attack-crew', name: 'Tripulação Atacante', tag: 'AT', faction: 'pirate', valid: true },
      { id: 'defend-crew', name: 'Tripulação Defensora', tag: 'DF', faction: 'marine', valid: true }],
    roster: actors.slice(0, 12).map(a => ({ ...a, online: true, present: true, state: 'loading' })) });
  Object.assign(state.me, { id: SELF, crew: 'attack-crew', leader: false, registered: true,
    player: { id: SELF, present: true, state: 'loading' }, roster: actors.slice(0, 12).map(a => a.id) });
  return { character, state, actors };
}

function fixtureHTML() {
  const data = JSON.stringify(fixtureState()).replace(/</g, '\\u003c');
  const modules = ['world-ambient-motion.js', 'kingdom-war.js', 'kingdom-war-map-data.js', 'kingdom-war-art-data.js',
    'kingdom-war-terrain.js', 'kingdom-war-arena.js', 'kingdom-war-presentation.js'];
  return '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>Guerra dos Reinos — QA local</title><link rel="icon" href="data:,">' +
    ['ui-tokens.css', 'styles.css', 'kingdom-war-ui.css'].map(file => '<link rel="stylesheet" href="/' + file + '">').join('') +
    '<body><button id="modesMenuTrigger" aria-expanded="true">Modos</button><nav id="modesQuickMenu" aria-label="Modos de Jogo"></nav>' +
    modules.map(file => '<script src="/' + file + '"></script>').join('') +
    '<script>\n' +
    'const fixture = ' + data + ';\n' +
    'window.kingdomWarQA = {commands: [], peers: new Set(), enterArena() { fixture.state.phase = "open"; fixture.state.arena = {id: "qa-arena-42", mapId: "kingdom-war-bastion", phase: "loading", until: ' + (NOW + 120000) + ', ready: false, actors: [], preview: fixture.actors}; }};\n' +
    'window.MareGameSession = {controlled: true, data: {character: fixture.character}, async api(url) { if(url !== "/v1/characters/' + SELF + '/kingdom-war") throw Error("Unexpected fixture endpoint: " + url); return structuredClone(fixture.state); }, async command(action, payload) { if(action !== "war.execute" || payload.op !== "ready" || payload.target !== fixture.state.arena?.id) throw Error("Unexpected fixture command"); kingdomWarQA.commands.push({action, payload: structuredClone(payload)}); Object.assign(fixture.state.arena, {ready: true, phase: "fighting", actors: fixture.actors, preview: null}); }};\n' +
    '// QA silhouettes exercise the real UI actor callback without loading unrelated avatar systems.\n' +
    'window.MarePaperDoll96Lobby = {create: () => ({retainPeers() {}, drawPeer(ctx, peer, pose) { if(pose.x < 0) return true; kingdomWarQA.peers.add(peer.id); ctx.save(); ctx.fillStyle = peer.side === "attack" ? "#ef8272" : "#8dc1ff"; ctx.fillRect(pose.x - 16, pose.y - 80, 32, 80); ctx.beginPath(); ctx.arc(pose.x, pose.y - 94, 14, 0, Math.PI * 2); ctx.fill(); ctx.restore(); return true; }})};\n' +
    '</script><script src="/kingdom-war-ui.js"></script></body></html>';
}

async function main() {
  await fs.mkdir(output, { recursive: true });
  const surfaces = [], errors = [], requests = [];
  let browser, server, page;
  const save = (status, error) => fs.writeFile(path.join(output, 'report.json'), JSON.stringify({
    status, kind: 'component-browser', scope: 'real arena UI, Canvas, renderer and PNGs; fixture session and avatar silhouettes',
    surfaces, errors, requests, ...(error ? { failure: error.stack || String(error) } : {})
  }, null, 2) + '\n');
  try {
    const { chromium } = require('playwright');
    server = createServer(async (req, res) => {
      try {
        const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
        if (pathname === '/__kingdom-war-qa') { res.writeHead(200, { 'content-type': mime['.html'] }); res.end(fixtureHTML()); return; }
        const file = path.resolve(repo, '.' + pathname), relative = path.relative(repo, file);
        if (!relative || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) throw Error('outside fixture');
        const data = await fs.readFile(file);
        res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }); res.end(data);
      } catch { res.writeHead(404); res.end('Not found'); }
    });
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
    const origin = 'http://127.0.0.1:' + server.address().port;
    browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });

    async function open(options, { holdAssets = false, failAsset = false } = {}) {
      const context = await browser.newContext(options), p = await context.newPage();
      page = p; p.setDefaultTimeout(30000);
      const loaded = new Set(), held = new Set();
      let releaseAssets;
      const gate = new Promise(resolve => { releaseAssets = resolve; });
      p.on('pageerror', error => errors.push(error.message));
      p.on('response', response => {
        const url = response.url();
        if (url.includes('/assets/kingdom-war/bastion/') && url.endsWith('.png') && response.status() === 200) loaded.add(url);
        if (response.status() >= 400 && !(failAsset && url.endsWith('/materials.png'))) requests.push({ url, status: response.status() });
      });
      p.on('requestfailed', request => requests.push({ url: request.url(), error: request.failure()?.errorText }));
      await context.route('**/*', async route => {
        const url = route.request().url();
        if (!url.startsWith(origin + '/') && !url.startsWith('data:')) {
          requests.push({ url, error: 'unexpected external request' }); return route.abort();
        }
        if (url.includes('/assets/kingdom-war/bastion/') && url.endsWith('.png')) {
          held.add(url);
          if (failAsset && url.endsWith('/materials.png')) return route.fulfill({ status: 503, body: 'intentional QA asset failure' });
          if (holdAssets) await gate;
        }
        return route.continue();
      });
      await p.goto(origin + '/__kingdom-war-qa');
      await p.locator('#modesQuickMenu .war-entry').click();
      return { context, page: p, loaded, held, releaseAssets };
    }
    async function fits(label) {
      const geometry = await page.evaluate(() => {
        const dialog = document.querySelector('.kingdom-war'), arena = document.querySelector('.war-arena'), canvas = arena.querySelector('canvas');
        return { page: document.documentElement.scrollWidth, viewport: innerWidth, dialog: dialog.scrollWidth, dialogViewport: dialog.clientWidth,
          arena: arena.scrollWidth, arenaViewport: arena.clientWidth, canvas: canvas.getBoundingClientRect().width };
      });
      assert(geometry.page <= geometry.viewport, label + ' page overflow: ' + JSON.stringify(geometry));
      assert(geometry.dialog <= geometry.dialogViewport + 1, label + ' dialog overflow: ' + JSON.stringify(geometry));
      assert(geometry.arena <= geometry.arenaViewport + 1, label + ' arena overflow: ' + JSON.stringify(geometry));
      assert(geometry.canvas > 200 && geometry.canvas <= geometry.arenaViewport, label + ' visible responsive canvas');
      return geometry;
    }
    async function ready() {
      await page.waitForFunction(() => MareKingdomWarArena.state() === 'ready' && kingdomWarQA.commands.length === 1 &&
        document.querySelector('[data-war-arena-phase]')?.textContent.startsWith('Em combate'));
      assert.deepEqual(await page.evaluate(() => kingdomWarQA.commands), [{ action: 'war.execute', payload: { op: 'ready', target: 'qa-arena-42' } }]);
      assert.equal(await page.locator('[data-war-arena-name]').textContent(), 'Bastião dos Reinos');
      assert.equal(await page.locator('.war-arena-teams [data-side="attack"] .war-fighter').count(), 12);
      assert.equal(await page.locator('.war-arena-teams [data-side="defend"] .war-fighter').count(), 12);
      const colors = await page.evaluate(() => {
        const canvas = document.querySelector('.war-arena canvas'), pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data, unique = new Set();
        for (let i = 0; i < pixels.length; i += 844) unique.add(pixels[i] + ':' + pixels[i + 1] + ':' + pixels[i + 2]);
        return unique.size;
      });
      assert(colors > 100, 'the real Canvas must contain textured artwork');
    }

    const desktop = await open({ viewport: { width: 1366, height: 900 } }, { holdAssets: true });
    await page.waitForFunction(() => MareKingdomWarArena.state() === 'loading');
    assert.equal((await page.evaluate(() => kingdomWarQA.commands)).length, 0, 'preloading without an arena is not a command');
    await page.evaluate(() => kingdomWarQA.enterArena());
    await page.locator('.war-arena').waitFor({ state: 'visible' });
    assert.equal((await page.evaluate(() => kingdomWarQA.commands)).length, 0, 'undecoded atlases must block readiness');
    assert.equal(await page.locator('[data-war-arena-camera]').isDisabled(), true);
    desktop.releaseAssets(); await ready();
    await page.waitForFunction(() => kingdomWarQA.peers.size === 24);
    assert.equal(desktop.loaded.size, 5, 'all five original atlases load over the local server');
    const camera = page.getByRole('button', { name: 'Seguir personagem', exact: true });
    await camera.focus(); await page.keyboard.press('Enter');
    assert.equal(await camera.getAttribute('aria-pressed'), 'true', 'keyboard activates the camera toggle');
    assert(await camera.evaluate(node => node === document.activeElement), 'camera control keeps keyboard focus');
    await page.keyboard.press('Enter');
    surfaces.push({ view: 'desktop', ...await fits('desktop'), originalAtlases: desktop.loaded.size, actors: 24, keyboard: true });
    await page.screenshot({ path: path.join(output, 'arena-desktop.png'), fullPage: true });

    const mobile = await open({ viewport: { width: 400, height: 844 }, isMobile: true, hasTouch: true });
    await page.evaluate(() => kingdomWarQA.enterArena()); await ready();
    assert(await page.evaluate(() => matchMedia('(pointer: coarse)').matches), 'the mobile run uses touch input');
    const mobileCamera = page.getByRole('button', { name: 'Seguir personagem', exact: true });
    const motion = page.getByRole('button', { name: 'Pausar ambiente', exact: true });
    assert.equal(await mobileCamera.getAttribute('aria-pressed'), 'true', 'mobile defaults to follow');
    for (const control of [mobileCamera, motion]) assert((await control.boundingBox()).height >= 44, 'arena controls have 44px touch targets');
    await motion.tap();
    await page.waitForFunction(() => MareKingdomWarArena.diagnostics().paused);
    const still = await page.locator('.war-arena canvas').first().evaluate(canvas => canvas.toDataURL());
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.equal(await page.locator('.war-arena canvas').first().evaluate(canvas => canvas.toDataURL()), still, 'the ambient pause freezes real Canvas scenery');
    assert.equal(await motion.getAttribute('aria-pressed'), 'true');
    assert.equal(await motion.textContent(), 'Pausar ambiente', 'toggle accessible name remains stable');
    surfaces.push({ view: 'mobile-follow', ...await fits('mobile follow'), touch: true, ambientPause: true });
    await page.screenshot({ path: path.join(output, 'arena-mobile-follow.png'), fullPage: true });
    await mobileCamera.tap();
    assert.equal(await mobileCamera.getAttribute('aria-pressed'), 'false');
    surfaces.push({ view: 'mobile-overview', ...await fits('mobile overview') });
    await page.screenshot({ path: path.join(output, 'arena-mobile-overview.png'), fullPage: true });
    assert.equal((await page.evaluate(() => kingdomWarQA.commands)).length, 1, 'camera and ambient controls send no combat orders');
    await mobile.context.close(); await desktop.context.close();

    const broken = await open({ viewport: { width: 400, height: 844 } }, { failAsset: true });
    await page.evaluate(() => kingdomWarQA.enterArena());
    await page.waitForFunction(() => MareKingdomWarArena.state() === 'failed' && document.querySelector('.war-arena:not([hidden])'));
    assert.equal((await page.evaluate(() => kingdomWarQA.commands)).length, 0, 'an actual failed atlas response never acknowledges readiness');
    assert.match(await page.locator('[data-war-arena-status]').textContent(), /não carregou/i);
    surfaces.push({ view: 'asset failure', readyCommands: 0 });
    await page.screenshot({ path: path.join(output, 'arena-asset-failure.png'), fullPage: true });
    assert.deepEqual(errors, [], 'no browser exceptions');
    assert.deepEqual(requests, [], 'no unexpected missing assets or external requests');
    await save('passed');
    await broken.context.close();
    console.log('PASS kingdom war arena: original atlas loading, correct ready target, 24 actors, desktop/touch layout, keyboard, camera, ambient pause and asset failure. Fixture transport and avatar silhouettes; no production service calls.');
  } catch (error) {
    if (page && !page.isClosed()) {
      await page.screenshot({ path: path.join(output, 'failure.png'), fullPage: true }).catch(() => {});
      await fs.writeFile(path.join(output, 'failure.html'), await page.content().catch(() => '')).catch(() => {});
    }
    await save('failed', error); throw error;
  } finally {
    await browser?.close();
    if (server?.listening) await new Promise(resolve => server.close(resolve));
  }
}

module.exports = { fixtureState, fixtureHTML };
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
