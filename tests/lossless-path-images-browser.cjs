/* Exercise content-addressed path variants through real browser image requests. */
'use strict';
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readFile } = require('node:fs/promises');
const { createServer } = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const redPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAwAAAAMCAYAAABWdVznAAACV0lEQVR4AQFMArP9AbRkKP8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQOsCV3KOEaEAAAAASUVORK5CYII=', 'base64');
const bluePng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAwAAAAMCAYAAABWdVznAAACV0lEQVR4AQFMArP9AShktP8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP9MCV8aOl5IAAAAASUVORK5CYII=', 'base64');
const redWebp = Buffer.from('UklGRh4AAABXRUJQVlA4TBEAAAAvC8ACAAdQstIWpf+BiOh/AAA=', 'base64');
const blueWebp = Buffer.from('UklGRh4AAABXRUJQVlA4TBEAAAAvC8ACAAdQsqKUtv+BiOh/AAA=', 'base64');
const sha = data => createHash('sha256').update(data).digest('hex');
const mapPath = 'prototypes/maps/alabasta/assets/alabasta-structures.png';
const redPath = 'assets/ui/packed-red.png';
const bluePath = 'assets/ui/packed-blue.png';
const prefix = Buffer.from('non-image member\0');
const pack = Buffer.concat([prefix, redPng, bluePng]);
const packPath = 'loading-packs/' + sha(pack).slice(0, 24) + '.bin';
const variant = data => ['loading-packs/images/' + sha(data) + '.webp', data.length, sha(data)];
const redVariant = variant(redWebp), blueVariant = variant(blueWebp);
const manifest = {
  units: [[mapPath, redPng.length, sha(redPng)], [packPath, pack.length, sha(pack)]],
  files: {
    [mapPath]: [0, 0, redPng.length, 'image/png'],
    [redPath]: [1, prefix.length, redPng.length, 'image/png'],
    [bluePath]: [1, prefix.length + redPng.length, bluePng.length, 'image/png'],
  },
  imageVariantsByPath: { [mapPath]: redVariant, [redPath]: redVariant, [bluePath]: blueVariant },
};
const catalog = JSON.stringify(manifest);
const version = 'game-content-' + sha(catalog).slice(0, 24) + '.json';

async function run() {
  const worker = await readFile(process.env.KAIZOKU_TEST_WORKER || path.join(__dirname, '../game-content-worker.js'));
  const counts = new Map();
  let corruptBlue = false;
  const resources = new Map([
    [mapPath, ['image/png', redPng]], [redPath, ['image/png', redPng]],
    [bluePath, ['image/png', bluePng]], [packPath, ['application/octet-stream', pack]],
    [redVariant[0], ['image/webp', redWebp]], [blueVariant[0], ['image/webp', blueWebp]],
  ]);
  const server = createServer((req, res) => {
    const resource = req.url.slice(1).split('?')[0];
    res.setHeader('Cache-Control', 'no-store');
    if (resource === 'game-content-worker.js') return res.writeHead(200, { 'Content-Type': 'text/javascript' }).end(worker);
    if (resource === version) return res.writeHead(200, { 'Content-Type': 'application/json' }).end(catalog);
    if (!resource) return res.writeHead(200, { 'Content-Type': 'text/html' }).end('<!doctype html><title>Path image test</title>');
    const entry = resources.get(resource);
    if (!entry) return res.writeHead(404).end();
    counts.set(resource, (counts.get(resource) || 0) + 1);
    res.writeHead(200, { 'Content-Type': entry[0] }).end(
      corruptBlue && resource === blueVariant[0] ? Buffer.alloc(blueWebp.length) : entry[1]);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined });
    for (const damaged of [false, true]) {
      corruptBlue = damaged;
      counts.clear();
      const context = await browser.newContext();
      const page = await context.newPage();
      await page.goto('http://127.0.0.1:' + server.address().port);
      const message = async type => page.evaluate(async ({ type, catalog }) => {
        const channel = new MessageChannel();
        const result = new Promise(resolve => { channel.port1.onmessage = e => resolve(e.data); });
        navigator.serviceWorker.controller.postMessage({ type, catalog, onDemand: true }, [channel.port2]);
        if (!await result) throw Error(type + ' catalog');
      }, { type, catalog: version });
      await page.evaluate(async () => {
        await navigator.serviceWorker.register('/game-content-worker.js');
        await navigator.serviceWorker.ready;
        if (!navigator.serviceWorker.controller) await new Promise(resolve =>
          navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }));
      });
      await message('bind');
      let drawCount = 0;
      async function draw(file) {
        const suffix = ++drawCount;
        const response = page.waitForResponse(r => r.url().endsWith('?view=' + suffix));
        const pixels = await page.evaluate(async ({ file, suffix }) => {
          const image = new Image();
          image.src = file + '?view=' + suffix;
          await image.decode();
          const canvas = document.createElement('canvas');
          canvas.width = canvas.height = 12;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(image, 0, 0);
          return [...ctx.getImageData(0, 0, 12, 12).data];
        }, { file, suffix });
        return { pixels, type: (await response).headers()['content-type'] };
      }
      const map = await draw(mapPath);
      assert.equal(map.type, 'image/webp', 'published map PNGs outside assets use their path variant');
      assert.deepEqual(map.pixels, Array.from({ length: 144 }, () => [180, 100, 40, 255]).flat());
      const red = await draw(redPath);
      assert.deepEqual(red, map, 'a member of a pack reuses the same verified content hash');
      assert.equal(counts.get(redVariant[0]), 1, 'the same WebP bytes transfer only once');
      assert.equal(counts.get(mapPath) || 0, 0);
      assert.equal(counts.get(packPath) || 0, 0, 'drawing an icon must not download its original pack');
      const blue = await draw(bluePath);
      assert.equal(blue.type, damaged ? 'image/png' : 'image/webp');
      assert.deepEqual(blue.pixels, Array.from({ length: 144 }, () => [40, 100, 180, 255]).flat());
      assert.equal(counts.get(blueVariant[0]), damaged ? 2 : 1);
      assert.equal(counts.get(packPath) || 0, damaged ? 1 : 0);
      const beforeRepeat = [...counts];
      assert.deepEqual(await draw(bluePath), blue);
      assert.deepEqual([...counts], beforeRepeat);

      // Cleanup must retain hashes used only by path variants; it must not
      // discard their bytes merely because the legacy hash map is absent.
      await message('installed');
      const keys = await page.evaluate(async () => {
        const cache = await caches.open('kaizoku-content-bytes:' + location.origin + '/');
        return (await cache.keys()).map(request => new URL(request.url).pathname);
      });
      assert(keys.includes('/loading-data/' + redVariant[2]));
      if (!damaged) assert(keys.includes('/loading-data/' + blueVariant[2]));

      const raw = await page.evaluate(async ({ file, integrity }) => {
        const response = await fetch(file, { integrity });
        return [response.headers.get('Content-Type'), [...new Uint8Array(await response.arrayBuffer())]];
      }, { file: bluePath, integrity: 'sha256-' + createHash('sha256').update(bluePng).digest('base64') });
      assert.equal(raw[0], 'image/png');
      assert.deepEqual(raw[1], [...bluePng], 'fetch with integrity returns the original member, including its exact bytes');
      assert.equal(counts.get(packPath), 1);
      const range = await page.evaluate(async file => {
        const response = await fetch(file, { headers: { Range: 'bytes=1-3' } });
        return [response.status, ...new Uint8Array(await response.arrayBuffer())];
      }, redPath);
      assert.deepEqual(range, [206, ...redPng.subarray(1, 4)]);
      assert.equal(counts.get(packPath), 1, 'raw reads and byte ranges share the verified original pack');
      await context.close();
    }
    console.log('PASS: path variants, map roots, packed PNGs, exact pixels, shared cache, cleanup, corrupt fallback, integrity and ranges');
  } finally {
    await browser?.close();
    await new Promise(resolve => server.close(resolve));
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
