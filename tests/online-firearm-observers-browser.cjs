'use strict';

// Real Chromium component integration. Two isolated contexts use the shipped
// V6 compositor, signed WebP resources, wardrobe selectors and gameplay/peer
// clocks. Confirmed snapshots are fixtures: this is NOT authenticated E2E.
// MARE_CHROMIUM_HELPER may point to an optional @sparticuz/chromium module.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const {createHash} = require('node:crypto');
const {createServer} = require('node:http');
const {pathToFileURL} = require('node:url');
const {installFirearmFixture} = require('./helpers/online-firearm-fixture.cjs');
const {playerV6Evidence,installPeerPixelProbe,armPeerComparison,comparePeerFrames,assertAppliedPeerPosition} = require('./helpers/peer-visual-pixels.cjs');
const repo = path.resolve(__dirname, '..'), published = path.join(repo, 'dist');
const output = path.resolve(process.env.MARE_QA_DIR || path.join(os.tmpdir(), 'mare-firearm-observers'));
const weaponlessOnly = process.env.MARE_FIREARM_WEAPONLESS === '1';
const skinsOnly = process.env.MARE_FIREARM_SKINS === '1';
const zoroOnly = process.env.MARE_FIREARM_ZORO === '1';
const skinSmoke = process.env.MARE_FIREARM_SKIN_SMOKE === '1';
const viewport = process.env.MARE_QA_NARROW === '1' ? {width: 390, height: 844} : {width: 1000, height: 820};
const mime = {'.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.html': 'text/html', '.css': 'text/css'};
const weapons = [4, 5, 113, 115, 116], genders = ['masculino', 'feminino'];
// Eight orthogonal rows cover every pair among the four binary garment slots.
// This deliberately records pairwise browser coverage, not all 16 combinations.
const outfits = Array.from({length: 8}, (_, n) => ({coat: n & 1 ? 6 : 151,
  legs: n & 2 ? 22 : 21, boots: n & 4 ? 148 : 9,
  gloves: ((n & 1) ^ ((n >> 1) & 1) ^ ((n >> 2) & 1)) ? 26 : 25}));
const hash = value => createHash('sha256').update(Buffer.from(value.split(',')[1], 'base64')).digest('hex');
async function fixtureHTML(role, {install = true} = {}) {
  const index = await fs.readFile(path.join(repo, 'index.html'), 'utf8');
  const scripts = [...index.matchAll(/<script[^>]* src="([^"]+)"/g)].map(m => m[1]).filter(file =>
    /^(?:player-v6[\/.-]|player-visual\.js|character-appearance|headgear-visibility|cosmetics?(?:-art)?\.js|combat-animation\.js|(?:luffy|coby)-animation\.js|visual-completo)/.test(file));
  return '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Atirador — comparação ' + role + '</title>' +
    '<link rel="icon" href="data:,"><style>body{margin:24px;background:#17202d;color:#e3e7ef;font:16px system-ui}canvas{width:512px;height:512px;image-rendering:pixelated;background:repeating-conic-gradient(#28364b 0% 25%,#233045 0% 50%) 50%/32px 32px}p{max-width:850px}</style>' +
    '<h1>Atirador · ' + role + '</h1><p>Compositor, recursos e relógios reais. Transporte confirmado por fixture.</p><p id="label">Preparando…</p><canvas id="worldCanvas" width="256" height="256"></canvas>' +
    ['apps/account-client/game-ui.js', ...scripts].map(file => '<script src="/' + file + '"></script>').join('') +
    (install ? '<script>(' + installFirearmFixture.toString() + ')(' + JSON.stringify(role) + ')</script>' : '') + '</html>';
}
async function main() {
  await fs.mkdir(output, {recursive: true});
  const errors = [], missing = [], records = [], contexts = [], pages = [], races = [];
  const approved = await playerV6Evidence();
  let server, browser;
  const writeReport = async (status, error) => fs.writeFile(path.join(output, 'report.json'), JSON.stringify({status,
    scope: 'Real Chromium, two isolated browser contexts, production compositor and original resources; fixture transport/state, not authenticated E2E',
    wardrobeCoverage: zoroOnly ? 'Sword-only Zoro full visual, 7 requested actions and 4 requested directions; hurt resolves the authored south-only clip'
      : weaponlessOnly ? 'Confirmed weaponless fruit body: Mosquete4, boots8/148/155, both genders, four directions, coat151/legs21/gloves25'
      : 'Eight pairwise rows across coat151/6, legs21/22, boots9/148, gloves25/26; each firearm and both genders',
    excludedSkin: zoroOnly ? undefined : {item: 187, name: 'Zoro', reason: 'Production compatibility requires sword class; covered separately by MARE_FIREARM_ZORO=1'},
    viewport, records, races, errors, missing, failure: error?.stack,
    clients: await Promise.all(pages.map(page => page.evaluate(() => firearmQA.summary()).catch(e => ({error: e.message}))))}, null, 2));
  try {
    const html = {owner: await fixtureHTML('owner'), observer: await fixtureHTML('observer')};
    server = createServer(async (req, res) => {
      try {
        const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
        if (pathname === '/__owner' || pathname === '/__observer') {res.setHeader('content-type', mime['.html']); res.end(html[pathname.slice(3)]); return;}
        const relative = pathname.slice(1);
        if (!relative || relative.split('/').includes('..')) throw Error('outside fixture');
        let bytes;
        try {bytes = await fs.readFile(path.join(relative.startsWith('tools/') ? published : repo, relative));}
        catch {bytes = await fs.readFile(path.join(repo, relative));}
        res.setHeader('content-type', mime[path.extname(relative)] || 'application/octet-stream'); res.end(bytes);
      } catch {res.statusCode = 404; res.end('not found');}
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const origin = 'http://127.0.0.1:' + server.address().port;
    const {chromium} = require('playwright');
    const launch = {headless: true, executablePath: process.env.CHROME_PATH};
    if (process.env.MARE_CHROMIUM_HELPER) {
      const c = (await import(pathToFileURL(process.env.MARE_CHROMIUM_HELPER).href)).default;
      launch.executablePath = await c.executablePath(); launch.args = c.args;
    }
    browser = await chromium.launch(launch);
    for (const role of ['owner', 'observer']) {
      const context = await browser.newContext({viewport});
      contexts.push(context);
      await installPeerPixelProbe(context, {tracePreparation: true});
      await context.tracing.start({screenshots: true, snapshots: true, sources: true});
      const page = await context.newPage(); pages.push(page); page.setDefaultTimeout(90000);
      page.on('pageerror', e => errors.push({role, message: e.message}));
      page.on('console', m => {if (m.type() === 'error') errors.push({role, message: m.text()});});
      page.on('response', r => {if (r.status() >= 400) missing.push({role, path: new URL(r.url()).pathname, status: r.status()});});
      await page.route('**/*', route => route.request().url().startsWith(origin + '/') || route.request().url().startsWith('data:') ? route.continue() : route.abort());
      await page.goto(origin + '/__' + role);
      await page.evaluate(() => firearmQA.ready);
    }
    const [owner, observer] = pages;
    async function prepare(spec, action = spec.action || 'attack') {
      const results = await Promise.all(pages.map(page => page.evaluate(({spec, action}) => firearmQA.prepare(spec, action), {spec, action})));
      for (const ready of results) {
        assert.equal(ready.state, 'ready', JSON.stringify({spec, action, ready}));
        if (!spec.skin) {
          assert(ready.drawn && ready.pixelCount > 100, 'The prepared V6 pose must paint real body pixels');
          assert.equal(ready.visual.renderer, 'v6');
          assert.equal(ready.visual.direction, spec.direction);
          assert(ready.meta.frameCount >= 8, 'The V6 action has its authored motion clock');
          const expectedSlots = {...spec.outfit, weapon: spec.weaponless ? 'none' : String(spec.weapon)};
          for (const [slot, def] of Object.entries(expectedSlots)) {
            assert.equal(ready.visual.selection[slot], String(def), slot + ' preserves the equipped item in the actual V6 draw');
          }
        }
      }
      return results;
    }
    function compare(a, b, key) {
      assert(a.drawn && b.drawn && a.pixelCount > 100 && b.pixelCount > 100, key + ' must draw real body pixels');
      assert(a.spec.skin || a.displayed?.exact && b.displayed?.exact, key + ' must use exact requested poses');
      assert.equal(hash(a.png), hash(b.png), key + ' local and observed pixels at common phase/anchor');
      assert.deepEqual(a.bounds, b.bounds, key + ' common foot anchor and canvas extent');
      return {phase: a.progress, sha256: hash(a.png), pixelCount: a.pixelCount, bounds: a.bounds, ownerDrawMs: a.drawMs, observerDrawMs: b.drawMs,
        source: a.displayed?.source || a.displayed?.coverage?.[0]?.source || a.displayed?.skinId};
    }
    async function showContact(groups) {
      for (let i = 0; i < pages.length; i++) {
        await pages[i].evaluate(async images => {
          document.querySelector('#contact')?.remove();
          const section = document.createElement('section'); section.id = 'contact';
          section.style = 'display:flex;gap:12px;margin-top:16px';
          const decoding = [];
          for (const [index, png] of images.entries()) {
            const figure = document.createElement('figure'); figure.style = 'margin:0';
            const image = new Image(); image.src = png; image.width = 256;
            image.style = 'background:#28364b;image-rendering:pixelated';
            const label = document.createElement('figcaption'); label.textContent = ['8%', '42%', '80%'][index];
            figure.append(image, label); section.append(figure); decoding.push(image.decode());
          }
          document.body.append(section); await Promise.all(decoding);
        }, groups[i].slice(0, 3).map(capture => capture.png));
      }
    }
    async function runCase(spec) {
      const prepared = await prepare(spec);
      const probeKey = 'firearm-' + records.length;
      if (!spec.skin) await armPeerComparison(owner, observer, {key: probeKey, name: 'Personagem observado',
        action: spec.action || 'attack', direction: spec.direction, coat: spec.outfit.coat});
      const shots = await Promise.all(pages.map(page => page.evaluate(spec => firearmQA.shots(spec), spec)));
      assert.equal(shots[0].captures.length, 6); assert.equal(shots[1].captures.length, 6);
      const frames = shots[0].captures.map((capture, i) => compare(capture, shots[1].captures[i], JSON.stringify(spec) + '/frame' + i));
      for (let i = 0; i < 3; i++) assert.equal(frames[i].sha256, frames[i + 3].sha256, 'A repeated confirmed shot preserves each authored phase');
      assert(new Set(frames.slice(0, 3).map(f => f.sha256)).size >= 2, 'Attack visibly advances beyond a frozen frame');
      const peerPositions = spec.skin ? [] : (await comparePeerFrames(owner, observer, probeKey, {timeout: 5000}))
        .map(frame => assertAppliedPeerPosition(frame, {name: 'Personagem observado', ...approved}));
      records.push({spec, prepared, frames, clocks: shots.map(result => result.clocks), peerPositions});
      if (spec.skin || spec.weapon === 4 && spec.direction === 'north' && (spec.outfit === outfits[0] || spec.weaponless)) {
        await showContact(shots.map(shot => shot.captures));
      }
      if (spec.skin) for (let index = 0; index < pages.length; index++) {
        await pages[index].screenshot({path: path.join(output, 'skin' + spec.skin + '-' + spec.gender + '-' + spec.direction + '-' + (index ? 'observer' : 'owner') + '.png'), fullPage: true});
      }
      console.log(JSON.stringify({case: records.length, gender: spec.gender, weapon: spec.weapon, direction: spec.direction, skin: spec.skin, duration: prepared.map(r => Math.round(r.duration))}));
    }
    async function runZoroPose(spec) {
      const prepared = await prepare(spec, spec.action);
      const captures = await Promise.all(pages.map(page => page.evaluate(spec => [.08, .42, .8, .08, .42, .8].map(phase => firearmQA.frame(spec, spec.action, phase)), spec)));
      const frames = captures[0].map((capture, index) => compare(capture, captures[1][index], 'Zoro/' + spec.action + '/' + spec.direction + '/' + index));
      for (const rows of captures) for (const row of rows) {
        assert.equal(row.displayed.direction, spec.action === 'hurt' ? 'south' : spec.direction, 'Use the authored directional contract');
        assert.equal(row.displayed.action, spec.action === 'idle' ? 'walk' : spec.action);
      }
      for (let index = 0; index < 3; index++) assert.equal(frames[index].sha256, frames[index + 3].sha256, 'Repeated Zoro pose uses the same authored pixels');
      if (spec.action !== 'idle') assert(new Set(frames.slice(0, 3).map(frame => frame.sha256)).size >= 2, 'Zoro action visibly advances');
      records.push({spec, prepared, frames, resolvedDirection: captures[0][0].displayed.direction});
      if (['attack', 'castPalm'].includes(spec.action)) {
        await showContact(captures);
        for (let index = 0; index < pages.length; index++) {
          await pages[index].screenshot({path: path.join(output, 'zoro-' + spec.action + '-' + spec.direction + '-' + (index ? 'observer' : 'owner') + '.png'), fullPage: true});
        }
      }
      console.log(JSON.stringify({case: records.length, skin: 187, action: spec.action, direction: spec.direction, resolvedDirection: captures[0][0].displayed.direction}));
    }
    const selected = zoroOnly || skinsOnly ? [] : weaponlessOnly ? genders.flatMap(gender => [8, 148, 155].flatMap(boots => ['north', 'south', 'east', 'west'].map(direction =>
      ({gender, weapon: 4, direction, action: 'attack-unarmed', weaponless: true, outfit: {...outfits[0], boots}}))))
      : process.env.MARE_FIREARM_SMOKE === '1' ? [{gender: process.env.MARE_FIREARM_GENDER || 'masculino', weapon: 4, direction: 'north', outfit: outfits[0]}]
      : genders.flatMap(gender => weapons.flatMap(weapon => outfits.map(outfit => ({gender, weapon, direction: 'north', outfit}))));
    for (const spec of selected) {
      await runCase(spec);
      if (spec.weapon === 4 && spec.direction === 'north' && (spec.outfit === outfits[0] || spec.weaponless)) for (let i = 0; i < pages.length; i++) await pages[i].screenshot({path: path.join(output, spec.gender + '-w4-north-' + (spec.weaponless ? 'weaponless-boot' + spec.outfit.boots + '-' : '') + (i ? 'observer' : 'owner') + '.png'), fullPage: true});
    }
    if (zoroOnly) for (const direction of ['north', 'south', 'east', 'west']) for (const action of ['idle', 'walk', 'attack', 'castPalm', 'specialTide', 'specialHorizon', 'hurt']) {
      await runZoroPose({gender: 'masculino', classId: 'sword', weapon: 0, direction, action, outfit: outfits[0], skin: 187});
    }
    if (process.env.MARE_FIREARM_SMOKE !== '1' && !weaponlessOnly && !zoroOnly) {
      if (!skinsOnly) for (const gender of genders) for (const direction of ['south', 'east', 'west']) await runCase({gender, weapon: 4, direction, outfit: outfits[0]});
      for (const skin of [246, 251]) for (const gender of skinSmoke ? ['masculino'] : genders) for (const direction of skinSmoke ? ['north'] : ['north', 'south', 'east', 'west']) await runCase({gender, weapon: 4, direction, outfit: outfits[1], skin});
      // Withhold a real V6 preparation only after its actual images were decoded.
      // This probes stale completion/publication. It is not a network-latency benchmark.
      if (!skinSmoke) {
      const old = {gender: 'masculino', weapon: 4, direction: 'north', outfit: outfits[0]};
      const next = {gender: 'masculino', weapon: 115, direction: 'east', outfit: outfits[7]};
      await owner.evaluate(spec => firearmQA.armRace(spec), old);
      await owner.waitForFunction(() => firearmQA.gate.hit);
      const replacement = await owner.evaluate(spec => firearmQA.prepare(spec), next);
      assert.equal(replacement.state, 'ready', 'New owner loadout finishes while obsolete decoded preparation is held');
      await observer.evaluate(spec => firearmQA.prepare(spec), next);
      const before = await Promise.all(pages.map(page => page.evaluate(spec => firearmQA.frame(spec, 'attack', .42), next)));
      compare(before[0], before[1], 'replacement before late completion');
      await owner.evaluate(() => firearmQA.releaseRace());
      const after = await Promise.all(pages.map(page => page.evaluate(spec => firearmQA.frame(spec, 'attack', .42), next)));
      const proof = compare(after[0], after[1], 'replacement after late completion');
      assert.equal(hash(before[0].png), hash(after[0].png), 'Obsolete weapon/direction/wardrobe cannot overwrite current owner pixels');
      races.push({kind: 'actual-v6-preparation-completion-held', old, next, replacement, proof, stalePublication: false});
      for (const action of ['idle', 'walk', 'attack']) {
        await prepare(next, action);
        const result = await Promise.all(pages.map(page => page.evaluate(({spec, action}) => firearmQA.frame(spec, action, .42), {spec: next, action})));
        races.push({kind: 'post-replacement-' + action, ...compare(result[0], result[1], action)});
      }
      for (let i = 0; i < pages.length; i++) await pages[i].screenshot({path: path.join(output, 'replacement-' + (i ? 'observer' : 'owner') + '.png')});
      }
    }
    assert.deepEqual(errors, [], 'No browser/runtime sprite errors');
    assert.deepEqual(missing, [], 'All original resources available');
    await writeReport('passed');
    console.log(JSON.stringify({status: 'passed', cases: records.length, comparedFrames: records.reduce((sum, record) => sum + record.frames.length, 0), output}));
  } catch (error) {
    await writeReport('failed', error);
    await Promise.all(pages.map((page, i) => page.screenshot({path: path.join(output, 'failure-' + (i ? 'observer' : 'owner') + '.png')}).catch(() => {})));
    throw error;
  } finally {
    for (let i = 0; i < contexts.length; i++) await contexts[i].tracing.stop({path: path.join(output, 'trace-' + (i ? 'observer' : 'owner') + '.zip')}).catch(() => {});
    await browser?.close();
    if (server) await new Promise(resolve => server.close(resolve));
  }
}
if (require.main === module) main().catch(error => {console.error(error); process.exitCode = 1;});
module.exports = {fixtureHTML, outfits};
