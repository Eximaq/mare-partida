'use strict';

// One Chromium client rendering synthetic populations, not N authenticated
// players. Each population gets a fresh browser context and native pose cache.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const {createServer} = require('node:http');
const {pathToFileURL} = require('node:url');
const {createHash} = require('node:crypto');
const {fixtureHTML} = require('./online-firearm-observers-browser.cjs');
const repo = path.resolve(__dirname, '..'), dist = path.join(repo, 'dist');
const sourceRoot = path.resolve(process.env.MARE_QA_SOURCE_ROOT || repo);
const output = path.resolve(process.env.MARE_QA_DIR || path.join(os.tmpdir(), 'mare-firearm-render-benchmark'));
const mime = {'.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp'};
async function main() {
  await fs.mkdir(output, {recursive: true});
  let server, browser, context;
  const records = [], errors = [], missing = [];
  try {
    const html = await fixtureHTML('observer');
    const scripts = [...html.matchAll(/<script src="\/([^"?]+)/g)].map(match => match[1]);
    const sourceHashes = Object.fromEntries(await Promise.all(scripts.map(async file => [file,
      createHash('sha256').update(await fs.readFile(path.join(sourceRoot, file))).digest('hex')])));
    server = createServer(async (req, res) => {
      try {
        const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
        if (pathname === '/__benchmark') {res.setHeader('content-type', 'text/html'); res.end(html); return;}
        const relative = pathname.slice(1);
        if (!relative || relative.split('/').includes('..')) throw Error('outside fixture');
        let bytes;
        if (relative.endsWith('.js')) bytes = await fs.readFile(path.join(sourceRoot, relative));
        else {
          try {bytes = await fs.readFile(path.join(relative.startsWith('tools/') ? dist : repo, relative));}
          catch {bytes = await fs.readFile(path.join(repo, relative));}
        }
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
    for (const count of [1, 10, 25, 50, 100]) {
      context = await browser.newContext({viewport: {width: 1366, height: 1480}});
      await context.tracing.start({screenshots: true, snapshots: true, sources: true});
      const page = await context.newPage();
      page.on('pageerror', error => errors.push({count, message: error.message}));
      page.on('console', message => {if (message.type() === 'error') errors.push({count, message: message.text()});});
      page.on('response', response => {if (response.status() >= 400) missing.push({count, path: new URL(response.url()).pathname, status: response.status()});});
      await page.route('**/*', route => route.request().url().startsWith(origin + '/') || route.request().url().startsWith('data:') ? route.continue() : route.abort());
      await page.goto(origin + '/__benchmark'); await page.bringToFront();
      const result = await page.evaluate(count => firearmQA.benchmarkPopulation(count), count);
      assert.equal(result.warm.minDrawn, count); assert(result.warm.frames > 0);
      result.diagnostics = await page.evaluate(() => firearmQA.summary());
      result.navigation = await page.evaluate(() => {
        const nav = performance.getEntriesByType('navigation')[0];
        const scripts = performance.getEntriesByType('resource').filter(resource => resource.initiatorType === 'script');
        return {domInteractiveMs: nav?.domInteractive, domContentLoadedMs: nav?.domContentLoadedEventEnd,
          loadEventMs: nav?.loadEventEnd, responseEndMs: nav?.responseEnd,
          scriptTransferredBytes: scripts.reduce((sum, script) => sum + script.transferSize, 0),
          scriptDecodedBytes: scripts.reduce((sum, script) => sum + script.decodedBodySize, 0),
          limitation: 'NavigationTiming includes fetching and page initialization; it is not an isolated JavaScript parse measurement. The cold RAF sample starts after renderer readiness.'};
      });
      records.push(result);
      await page.screenshot({path: path.join(output, 'population-' + count + '.png'), fullPage: true});
      await context.tracing.stop({path: path.join(output, 'trace-' + count + '.zip')});
      await context.close(); context = null;
      console.log(JSON.stringify({count, firstAllExactMs: result.firstAllExactMs, cold: result.cold, warm: result.warm}));
    }
    assert.deepEqual(errors, []); assert.deepEqual(missing, []);
    await fs.writeFile(path.join(output, 'report.json'), JSON.stringify({status: 'passed', browser: browser.version(),
      scope: 'Synthetic 1/10/25/50/100 entities in one real Chromium client; two repeated native appearances; no network/authenticated-client load',
      measurement: 'Cold first 2 seconds after renderer initialization; warm 2 seconds after every peer is exact and background pose preparation is settled; trace recording enabled',
      limitations: 'Shared local execution host, headless Chromium, no production latency or FPS guarantee. Each population uses a fresh isolated browser context. Actual server capacity is assessed separately.',
      sourceRoot, sourceHashes, harnessSHA256: createHash('sha256').update(await fs.readFile(__filename)).digest('hex'),
      fixtureSHA256: createHash('sha256').update(await fs.readFile(path.join(__dirname, 'helpers/online-firearm-fixture.cjs'))).digest('hex'),
      records, errors, missing}, null, 2));
  } catch (error) {
    await fs.writeFile(path.join(output, 'failure.json'), JSON.stringify({error: error.stack, records, errors, missing}, null, 2));
    throw error;
  } finally {
    await context?.close(); await browser?.close();
    if (server) await new Promise(resolve => server.close(resolve));
  }
}
if (require.main === module) main().catch(error => {console.error(error); process.exitCode = 1;});
