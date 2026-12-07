'use strict';

// Actual Chromium canvases and published native assets. The actors/transport
// are fixtures; these two browser contexts are not authenticated game sessions.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const {createServer} = require('node:http');
const {createHash} = require('node:crypto');
const {pathToFileURL} = require('node:url');
const {fixtureHTML} = require('./online-firearm-observers-browser.cjs');
const repo = path.resolve(__dirname, '..');
const sourceRoot = path.resolve(process.env.MARE_QA_SOURCE_ROOT || repo);
const assets = path.resolve(process.env.HD_ASSET_ROOT || path.join(repo, 'dist'));
const output = path.resolve(process.env.MARE_QA_DIR || path.join(os.tmpdir(), 'mare-owned-contacts'));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const pngHash = data => sha(Buffer.from(data.split(',')[1], 'base64'));
const genders = ['masculino', 'feminino'];
const skins = ['porcelain', 'light', 'warm', 'olive', 'copper', 'brown', 'dark', 'ebony'];
const cases = genders.flatMap(gender => skins.map(skinColor =>
  ({weapon: 15, classId: 'cyborg', direction: 'south', gender, skinColor, outfit: {}})));
// The attack plan also warms carry poses. Await and draw them explicitly so
// an asynchronous idle/walk rejection cannot escape a passing attack check.
for (const spec of [...cases]) for (const action of ['idle', 'walk']) cases.push({...spec, action});
if (process.env.MARE_QA_CANNON_ONLY !== '1') for (const [weapon, classId, directions] of [
  [117, 'cyborg', ['south']], [112, 'brawler', ['south']], [32, 'healer', ['east', 'west']],
  ...[71, 72, 73, 74].map(weapon => [weapon, 'rogue', ['south']]),
  [119, 'cyborg', ['east', 'west']]
]) for (const direction of directions) for (const gender of genders)
  cases.push({weapon, classId, direction, gender, skinColor: 'light', outfit: {}});

async function main() {
  const startedAt = new Date().toISOString(), started = performance.now();
  await fs.mkdir(output, {recursive: true});
  let server, browser;
  const pages = [], contexts = [], rows = [], errors = [], missing = [];
  const sources = {};
  for (const file of ['player-rework-native-hd.js', 'player-rework-weapon-native-hd.js',
    'player-rework-weapon-carry-hd.js', 'player-rework-female-shared-base-hd.js', 'paper-doll-96-lobby.js'])
    sources[file] = sha(await fs.readFile(path.join(sourceRoot, file)));
  const write = (status, failure) => fs.writeFile(path.join(output, 'report.json'), JSON.stringify({
    status, scope: 'Two isolated Chromium contexts; real production compositor and original PNGs; actor and transport fixtures, not authenticated E2E',
    sourceRoot, sources, startedAt, recordedAt: new Date().toISOString(), elapsedMs: performance.now() - started,
    harnessSHA256: sha(require('node:fs').readFileSync(__filename)),
    browser: browser?.version(), plannedConfigurations: cases.length, rows, errors, missing, failure: failure?.stack
  }, null, 2));
  try {
    const html = {owner: await fixtureHTML('owner'), observer: await fixtureHTML('observer')};
    server = createServer(async (req, res) => {
      try {
        const file = decodeURIComponent(new URL(req.url, 'http://localhost').pathname).slice(1);
        if (file === '__owner' || file === '__observer') {
          res.setHeader('content-type', 'text/html'); res.end(html[file.slice(2)]); return;
        }
        if (!file || file.split('/').includes('..')) throw Error('outside fixture');
        let bytes;
        try {bytes = await fs.readFile(path.join(file.startsWith('tools/') ? assets : sourceRoot, file));}
        catch {bytes = await fs.readFile(path.join(repo, file));}
        res.setHeader('content-type', file.endsWith('.js') ? 'text/javascript' : file.endsWith('.json')
          ? 'application/json' : file.endsWith('.png') ? 'image/png' : 'application/octet-stream');
        res.end(bytes);
      } catch {res.statusCode = 404; res.end('not found');}
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const origin = 'http://127.0.0.1:' + server.address().port;
    const {chromium} = require('playwright');
    const launch = {headless: true, executablePath: process.env.CHROME_PATH};
    if (process.env.MARE_CHROMIUM_HELPER) {
      const helper = (await import(pathToFileURL(process.env.MARE_CHROMIUM_HELPER).href)).default;
      launch.executablePath = await helper.executablePath(); launch.args = helper.args;
    }
    browser = await chromium.launch(launch);
    for (const role of ['owner', 'observer']) {
      const context = await browser.newContext({viewport: {width: 760, height: 780}});
      contexts.push(context);
      const page = await context.newPage(); pages.push(page);
      page.on('pageerror', error => errors.push({role, message: error.message}));
      page.on('console', message => {if (message.type() === 'error') errors.push({role, message: message.text()});});
      page.on('response', response => {if (response.status() >= 400) missing.push({role,
        path: new URL(response.url()).pathname, status: response.status()});});
      await page.route('**/*', route => route.request().url().startsWith(origin + '/') ||
        route.request().url().startsWith('data:') ? route.continue() : route.abort());
      await page.goto(origin + '/__' + role);
      await page.evaluate(() => firearmQA.ready);
    }
    for (const spec of cases) {
      const row = {spec, prepared: [], frames: []}; rows.push(row);
      row.prepared = await Promise.all(pages.map(page => page.evaluate(spec => firearmQA.prepare(spec), spec)));
      for (const result of row.prepared) {
        assert.equal(result.state, 'ready', JSON.stringify({spec, result}));
        assert(result.coverage.length && result.coverage.every(value => value.frames > 0 &&
          !value.omitted?.length && !value.unsupported?.length), 'All requested slots have native coverage');
      }
      for (let phase = 0; phase < 8; phase++) {
        const progress = (phase + .25) / 8;
        const [owner, observer] = await Promise.all(pages.map(page => page.evaluate(({spec, progress}) =>
          firearmQA.frame(spec, spec.action || 'attack', progress), {spec, progress})));
        assert(owner.drawn && observer.drawn && owner.pixelCount > 100 && observer.pixelCount > 100,
          'The complete actor is visible: ' + JSON.stringify({spec, phase}));
        assert(owner.displayed?.exact && observer.displayed?.exact, 'Exact requested native pose on both clients');
        assert.equal(pngHash(owner.png), pngHash(observer.png), 'Local/observer RGBA at the same phase and anchor');
        assert.deepEqual(owner.bounds, observer.bounds, 'Local/observer bounds');
        row.frames.push({phase, progress, sha256: pngHash(owner.png), pixelCount: owner.pixelCount, bounds: owner.bounds});
        if (phase === 3 && spec.skinColor === 'light') for (const [role, capture] of [['owner', owner], ['observer', observer]])
          await fs.writeFile(path.join(output, `w${spec.weapon}-${spec.gender}-${spec.direction}-${spec.action || 'attack'}-${role}.png`),
            Buffer.from(capture.png.split(',')[1], 'base64'));
      }
      if (spec.action === 'idle') assert.equal(new Set(row.frames.map(frame => frame.sha256)).size, 1, 'Idle keeps its authored static pose');
      else assert(new Set(row.frames.map(frame => frame.sha256)).size > 1, 'Attack/walk visibly changes across its clock');
      row.status = 'passed';
      console.log(JSON.stringify({case: rows.length, ...spec, comparisons: row.frames.length}));
      await write('running');
    }
    assert.deepEqual(errors, [], 'No browser errors'); assert.deepEqual(missing, [], 'No missing assets');
    await write('passed');
    console.log(JSON.stringify({status: 'passed', configurations: rows.length,
      comparisons: rows.reduce((sum, row) => sum + row.frames.length, 0), output}));
  } catch (error) {await write('failed', error); throw error;}
  finally {await Promise.all(contexts.map(context => context.close())); await browser?.close();
    if (server) await new Promise(resolve => server.close(resolve));}
}
if (require.main === module) main().catch(error => {console.error(error); process.exitCode = 1;});
