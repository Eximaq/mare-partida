/* Verify actual browser decoding, release bindings and explicit format fallbacks. */
'use strict';
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs/promises');
const { createServer } = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const bluePng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAwAAAAMCAYAAABWdVznAAACV0lEQVR4AQFMArP9AShktP8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP9MCV8aOl5IAAAAASUVORK5CYII=', 'base64');
const redWebp = Buffer.from('UklGRh4AAABXRUJQVlA4TBEAAAAvC8ACAAdQstIWpf+BiOh/AAA=', 'base64');
const blueWebp = Buffer.from('UklGRh4AAABXRUJQVlA4TBEAAAAvC8ACAAdQsqKUtv+BiOh/AAA=', 'base64');
const redAvif = Buffer.from('AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAADrbWV0YQAAAAAAAAAhaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAAAAAAAOcGl0bQAAAAAAAQAAAB5pbG9jAAAAAEQAAAEAAQAAAAEAAAETAAAAIQAAAChpaW5mAAAAAAABAAAAGmluZmUCAAAAAAEAAGF2MDFDb2xvcgAAAABqaXBycAAAAEtpcGNvAAAAFGlzcGUAAAAAAAAADAAAAAwAAAAQcGl4aQAAAAADCAgIAAAADGF2MUOBAAwAAAAAE2NvbHJuY2x4AAEADQAGgAAAABdpcG1hAAAAAAAAAAEAAQQBAoMEAAAAKW1kYXQSAAoJGAzu2CAhoNCAMhIQAAAAFLnadqAxInVHVtARkqA=', 'base64');
const sha = data => createHash('sha256').update(data).digest('hex');
const source = 'assets/pets/icons/chouchou.png';
const runtime = 'assets/pets/icons/chouchou.webp';
const fallback = 'assets/ui/scene.webp';
const preferred = 'assets/ui/scene.avif';
const wrap = manifest => {
  const data = JSON.stringify(manifest);
  return { data, name: 'game-content-' + sha(data).slice(0, 24) + '.json' };
};

async function run() {
  const fixture = await fs.mkdtemp(path.join(os.tmpdir(), 'runtime-image-delivery-'));
  let server, browser;
  try {
    async function put(name, data) {
      const target = path.join(fixture, name);
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.writeFile(target, data);
    }
    await put(source, bluePng);
    await put(runtime, redWebp);
    await put(fallback, blueWebp);
    await put(preferred, redAvif);
    await put('assets/runtime-image-formats/manifest.json', JSON.stringify({ version: 1, entries: [
      { source, runtime, runtimeSha256: sha(redWebp), alias: true },
      { source: fallback, runtime: fallback, runtimeSha256: sha(blueWebp), preferred,
        preferredSha256: sha(redAvif) },
    ] }));
    const catalog = JSON.parse(execFileSync(process.env.PYTHON || 'python3', ['-c', [
      'import json,sys', 'from pathlib import Path',
      'sys.path.insert(0, sys.argv[1])',
      'from game_loading_catalog import build_catalog',
      'from runtime_image_delivery import publish_runtime_images',
      'root=Path(sys.argv[2])', 'catalog=build_catalog(root)',
      'publish_runtime_images(root,root)', 'print(json.dumps(catalog))',
    ].join('\n'), path.join(root, 'tools'), fixture], { encoding: 'utf8' }));
    const current = wrap(catalog);
    const old = wrap({ units: [[source, bluePng.length, sha(bluePng)]],
      files: { [source]: [0, 0, bluePng.length, 'image/png'] }, patches: {} });
    const worker = await fs.readFile(process.env.KAIZOKU_TEST_WORKER || path.join(root, 'game-content-worker.js'));
    const counts = new Map();
    let avifState = 'valid', webpState = 'valid';
    server = createServer(async (req, res) => {
      const url = new URL(req.url, 'http://localhost');
      const file = decodeURI(url.pathname.slice(1));
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      if (!file) return res.writeHead(200, { 'Content-Type': 'text/html' }).end('<!doctype html><title>Runtime images</title>');
      if (file === 'game-content-worker.js') return res.writeHead(200, { 'Content-Type': 'text/javascript' }).end(worker);
      for (const release of [old, current]) {
        if (file === release.name) return res.writeHead(200, { 'Content-Type': 'application/json' }).end(release.data);
      }
      counts.set(file, (counts.get(file) || 0) + 1);
      if (file === preferred && avifState === 'missing') return res.writeHead(404).end();
      try {
        const data = await fs.readFile(path.join(fixture, file));
        const mime = (file === source && !url.searchParams.has('fixed-png-host')) || file.endsWith('.webp') ? 'image/webp' :
          file.endsWith('.avif') ? 'image/avif' : file.endsWith('.png') ? 'image/png' : 'application/octet-stream';
        const corrupt = (file === preferred && avifState === 'corrupt') || (file === fallback && webpState === 'corrupt');
        res.writeHead(200, { 'Content-Type': mime }).end(corrupt ? Buffer.alloc(data.length) : data);
      } catch { res.writeHead(404).end(); }
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const origin = 'http://127.0.0.1:' + server.address().port;
    browser = await chromium.launch({ headless: true, executablePath:
      process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || process.env.CHROME_PATH || undefined });
    let sequence = 0;
    async function draw(page, file) {
      const query = '?view=' + ++sequence;
      const response = page.waitForResponse(r => r.url().includes(query));
      const pixel = await page.evaluate(async url => {
        const image = new Image();
        image.src = url;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 12;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(image, 0, 0);
        return [...ctx.getImageData(0, 0, 1, 1).data];
      }, file.split('?')[0] + query + (file.includes('?') ? '&' + file.split('?')[1] : ''));
      return { pixel, type: (await response).headers()['content-type'] };
    }
    // Static hosts still decode the WebP bytes when an old extension fixes MIME to PNG.
    const plain = await browser.newContext({ serviceWorkers: 'block' });
    const plainPage = await plain.newPage();
    await plainPage.goto(origin);
    assert.deepEqual(await draw(plainPage, source), { pixel: [180, 100, 40, 255], type: 'image/webp' });
    assert.deepEqual(await draw(plainPage, source + '?fixed-png-host=1'),
      { pixel: [180, 100, 40, 255], type: 'image/png' });
    await plain.close();
    counts.clear();

    const context = await browser.newContext();
    const oldPage = await context.newPage();
    await oldPage.goto(origin);
    await oldPage.evaluate(async () => {
      await navigator.serviceWorker.register('/game-content-worker.js');
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) await new Promise(resolve =>
        navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }));
    });
    async function bind(page, release, type = 'bind') {
      await page.evaluate(async ({ name, type }) => {
        const channel = new MessageChannel();
        const response = new Promise(resolve => { channel.port1.onmessage = e => resolve(e.data); });
        navigator.serviceWorker.controller.postMessage({ type, catalog: name, onDemand: true }, [channel.port2]);
        if (!await response) throw Error('Failed to ' + type);
      }, { name: release.name, type });
    }
    await oldPage.evaluate(async ({ bytes, hash }) => {
      const cache = await caches.open('kaizoku-content-bytes:' + location.origin + '/');
      await cache.put(location.origin + '/loading-data/' + hash, new Response(new Uint8Array(bytes)));
    }, { bytes: [...bluePng], hash: sha(bluePng) });
    await bind(oldPage, old);
    assert.deepEqual(await draw(oldPage, source), { pixel: [40, 100, 180, 255], type: 'image/png' });

    const page = await context.newPage();
    await page.goto(origin);
    await bind(page, current);
    assert.deepEqual(await draw(page, source), { pixel: [180, 100, 40, 255], type: 'image/webp' },
      'The new release must ignore the old cached PNG');
    assert.deepEqual(await draw(oldPage, source), { pixel: [40, 100, 180, 255], type: 'image/png' },
      'An open old tab keeps its own verified release');
    assert.equal(counts.get(source) || 0, 0, 'Neither tab needs unversioned PNG network bytes');
    await oldPage.close();
    await bind(page, current, 'installed');
    const oldCached = await page.evaluate(async hash => {
      const cache = await caches.open('kaizoku-content-bytes:' + location.origin + '/');
      return !!await cache.match(location.origin + '/loading-data/' + hash);
    }, sha(bluePng));
    assert.equal(oldCached, false, 'Obsolete PNG content is removed when no old tab needs it');

    assert.deepEqual(await draw(page, fallback), { pixel: [40, 100, 180, 255], type: 'image/webp' });
    assert.equal(counts.get(preferred) || 0, 0, 'An explicit WebP fallback is never promoted to AVIF');
    const preferredImage = await draw(page, preferred);
    assert.equal(preferredImage.type, 'image/avif');
    for (const [i, value] of [180, 100, 40, 255].entries()) assert(Math.abs(preferredImage.pixel[i] - value) <= 2);
    async function evict(hash) {
      await page.evaluate(async hash => {
        const cache = await caches.open('kaizoku-content-bytes:' + location.origin + '/');
        await cache.delete(location.origin + '/loading-data/' + hash);
      }, hash);
    }
    for (const state of ['corrupt', 'missing']) {
      avifState = state;
      await evict(sha(redAvif));
      const before = counts.get(preferred) || 0;
      assert.deepEqual(await draw(page, preferred), { pixel: [40, 100, 180, 255], type: 'image/webp' },
        'Unavailable or invalid AVIF uses the independently verified WebP fallback');
      assert.equal(counts.get(preferred) - before, 2, 'Both preferred transfers fail integrity/availability');
    }
    const rawStatuses = await page.evaluate(async file => {
      const raw = await fetch(file);
      const range = await fetch(file, { headers: { Range: 'bytes=1-3' } });
      return [raw.status, range.status];
    }, preferred);
    assert.deepEqual(rawStatuses, [503, 503], 'Raw reads and ranges may not silently change formats');
    avifState = 'valid';
    const range = await page.evaluate(async file => {
      const response = await fetch(file, { headers: { Range: 'bytes=1-3' } });
      return [response.status, ...new Uint8Array(await response.arrayBuffer())];
    }, preferred);
    assert.deepEqual(range, [206, ...redAvif.subarray(1, 4)]);
    await evict(sha(redAvif));
    await evict(sha(blueWebp));
    avifState = webpState = 'corrupt';
    const failed = await page.evaluate(async file => {
      const image = new Image();
      image.src = file + '?both-failed=1';
      try { await image.decode(); return false; } catch { return true; }
    }, preferred);
    assert.equal(failed, true, 'Neither invalid preferred nor invalid fallback bytes may be drawn');
    assert.equal(counts.get(source) || 0, 0, 'Failure must never fall through to a retired PNG');
    await context.close();
    console.log('PASS: static aliases, nosniff decoding, old PNG cache isolation, tab releases, cleanup, AVIF MIME, independent verified WebP fallback and ranges');
  } finally {
    await browser?.close();
    if (server) await new Promise(resolve => server.close(resolve));
    await fs.rm(fixture, { recursive: true, force: true });
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
