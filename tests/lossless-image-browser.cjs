/* Run against the real service worker and its normal browser image requests. */
'use strict';
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {readFile} = require('node:fs/promises');
const {createServer} = require('node:http');
const path = require('node:path');
const {chromium} = require('playwright');

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAYAAACp8Z5+AAAAFklEQVR4nGMIqJj2H4QZoIAJxiAeAAAqsQS9RUETdAAAAABJRU5ErkJggg==','base64');
const webp = Buffer.from('UklGRiQAAABXRUJQVlA4TBgAAAAvA8AAEA8weAM1lvMf8FAIIAAKmoj+xwM=','base64');
const sha = data => createHash('sha256').update(data).digest('hex');
const logical = 'assets/test.png';
const variant = 'loading-packs/images/' + sha(webp) + '.webp';
const catalog = JSON.stringify({
  units: [[logical, png.length, sha(png)]], files: {[logical]: [0,0,png.length,'image/png']},
  imageVariants: {[sha(png)]: [variant,webp.length,sha(webp)]}
});
const version = 'game-content-' + sha(catalog).slice(0,24) + '.json';

async function run() {
  const worker = await readFile(process.env.KAIZOKU_TEST_WORKER || path.join(__dirname,'../game-content-worker.js'));
  let originals = 0, variants = 0, corrupt = false;
  const server = createServer((req, res) => {
    const resource = req.url.slice(1).split('?')[0];
    res.setHeader('Cache-Control','no-store');
    if (resource === 'game-content-worker.js') return res.writeHead(200,{'Content-Type':'text/javascript'}).end(worker);
    if (resource === version) return res.end(catalog);
    if (resource === logical) { originals++; return res.writeHead(200,{'Content-Type':'image/png'}).end(png); }
    if (resource === variant) { variants++; return res.writeHead(200,{'Content-Type':'image/webp'}).end(corrupt ? Buffer.alloc(webp.length) : webp); }
    if (!resource) return res.writeHead(200,{'Content-Type':'text/html'}).end('<!doctype html><title>Image test</title>');
    res.writeHead(404).end();
  });
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  let browser;
  try {
    browser = await chromium.launch({headless:true, executablePath:process.env.CHROME_PATH || undefined});
    for (const damage of [false, true]) {
      corrupt = damage; originals = variants = 0;
      const context = await browser.newContext();
      const page = await context.newPage();
      await page.goto('http://127.0.0.1:' + server.address().port);
      await page.evaluate(async catalog => {
        await navigator.serviceWorker.register('/game-content-worker.js');
        await navigator.serviceWorker.ready;
        if (!navigator.serviceWorker.controller) await new Promise(resolve =>
          navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true}));
        const channel = new MessageChannel();
        const bound = new Promise(resolve => {channel.port1.onmessage = e => resolve(e.data);});
        navigator.serviceWorker.controller.postMessage({type:'bind',catalog,onDemand:true},[channel.port2]);
        if (!await bound) throw Error('catalog bind');
      },version);
      async function draw(suffix) {
        const response = page.waitForResponse(r => r.url().endsWith('?view=' + suffix));
        const pixels = await page.evaluate(async ({file,suffix}) => {
          const image = new Image(); image.src = file + '?view=' + suffix; await image.decode();
          const canvas = document.createElement('canvas'); canvas.width = canvas.height = 4;
          const ctx = canvas.getContext('2d'); ctx.drawImage(image,0,0);
          return [...ctx.getImageData(0,0,4,4).data];
        },{file:logical,suffix});
        return {pixels,type:(await response).headers()['content-type']};
      }
      const first = await draw('first');
      assert.equal(first.type, damage ? 'image/png' : 'image/webp');
      assert.equal(originals,damage ? 1 : 0);
      assert.equal(variants,damage ? 2 : 1);
      const counts = [originals,variants];
      const repeat = await draw('second');
      assert.deepEqual(repeat,first);
      assert.deepEqual([originals,variants],counts);
      const raw = await page.evaluate(async url => {
        const r = await fetch(url); return [r.headers.get('Content-Type'), [...new Uint8Array(await r.arrayBuffer())]];
      },logical);
      assert.equal(raw[0],'image/png'); assert.deepEqual(raw[1],[...png]);
      const cached = await draw('original-in-cache');
      assert.equal(cached.type,'image/png');
      assert.deepEqual(cached.pixels,first.pixels);
      const range = await page.evaluate(async url => {
        const r = await fetch(url,{headers:{Range:'bytes=1-3'}});
        return [r.status, ...new Uint8Array(await r.arrayBuffer())];
      },logical);
      assert.deepEqual(range,[206,...png.subarray(1,4)]);
      await context.close();
    }
    console.log('PASS: WebP, decoded pixels, warm cache, verified PNG fallback, fetch integrity and byte ranges');
  } finally {
    await browser?.close();
    await new Promise(resolve => server.close(resolve));
  }
}
run().catch(error => { console.error(error); process.exitCode=1; });
