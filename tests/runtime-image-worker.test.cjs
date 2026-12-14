'use strict';
const assert = require('node:assert/strict');
const { createHash, webcrypto } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const scope = 'https://game.test/mare-partida/';
const webp = Buffer.from('verified WebP payload');
const avif = Buffer.from('verified preferred AVIF payload');
const png = Buffer.from('previous release PNG payload');
const webpPath = 'assets/ui/background.webp';
const avifPath = 'assets/ui/background.avif';
const aliasPath = 'assets/pets/icons/chouchou.png';
const sha = value => createHash('sha256').update(value).digest('hex');
const unit = (name, bytes) => [name, bytes.length, sha(bytes)];
const current = { units: [unit(webpPath, webp), unit(avifPath, avif)], files: {
  [webpPath]: [0, 0, webp.length, 'image/webp'],
  [aliasPath]: [0, 0, webp.length, 'image/webp'],
  [avifPath]: [1, 0, avif.length, 'image/avif'],
}, imageFallbacks: { [avifPath]: webpPath } };
const previous = { units: [unit(aliasPath, png)],
  files: { [aliasPath]: [0, 0, png.length, 'image/png'] } };

function fixture() {
  const handlers = {}, stores = new Map(), releases = new Map(), requests = [];
  const responseBytes = new Map([[webpPath, webp], [avifPath, avif], [aliasPath, webp]]);
  const state = { windows: ['current-tab'] };
  const cache = async name => {
    if (!stores.has(name)) stores.set(name, new Map());
    const values = stores.get(name), key = value => typeof value === 'string' ? value : value.url;
    return { async match(value) { return values.get(key(value))?.clone(); },
      async put(value, response) { values.set(key(value), response.clone()); },
      async delete(value) { return values.delete(key(value)); },
      async keys() { return [...values.keys()].map(url => new Request(url)); } };
  };
  const context = vm.createContext({ URL, Request, Response, Blob, TextDecoder, AbortSignal, crypto: webcrypto,
    self: { registration: { scope }, location: { href: scope + 'game-content-worker.js' },
      addEventListener(type, handler) { handlers[type] = handler; },
      clients: { async matchAll() { return state.windows.map(id => ({ id })); } } },
    caches: { open: cache },
    async fetch(value) {
      const url = new URL(value.url || String(value));
      const file = url.pathname.slice(new URL(scope).pathname.length);
      if (releases.has(file)) return new Response(releases.get(file));
      requests.push(file);
      const bytes = responseBytes.get(file);
      return new Response(bytes, { status: bytes === undefined ? 404 : 200 });
    },
  });
  vm.runInContext(fs.readFileSync(process.env.KAIZOKU_TEST_WORKER || path.join(__dirname, '../game-content-worker.js'), 'utf8'), context);
  return { requests, responseBytes, state,
    async seed(bytes) {
      await (await cache('kaizoku-content-bytes:' + scope)).put(scope + 'loading-data/' + sha(bytes), new Response(bytes));
    },
    async cached(bytes) { return !!await (await cache('kaizoku-content-bytes:' + scope)).match(scope + 'loading-data/' + sha(bytes)); },
    async bind(manifest, id = 'current-tab') {
      const raw = JSON.stringify(manifest), name = 'game-content-' + sha(raw).slice(0, 24) + '.json';
      releases.set(name, raw);
      let pending, acknowledged;
      handlers.message({ data: { type: 'bind', catalog: name, onDemand: true }, source: { id },
        ports: [{ postMessage(value) { acknowledged = value; } }], waitUntil(value) { pending = value; } });
      await pending;
      assert.equal(acknowledged, true);
    },
    async read(file, { id = 'current-tab', image = true, range, integrity } = {}) {
      const request = new Request(scope + file, { headers: range ? { Range: range } : {}, integrity });
      Object.defineProperty(request, 'destination', { value: image ? 'image' : '' });
      let pending;
      handlers.fetch({ request, clientId: id, respondWith(value) { pending = value; } });
      assert(pending, 'Production worker must handle the actual published asset path');
      return pending;
    },
  };
}

test('unavailable or invalid AVIF uses independently verified WebP bytes', async () => {
  for (const unavailable of [undefined, Buffer.from('corrupt preferred')]) {
    const env = fixture();
    env.responseBytes.set(avifPath, unavailable);
    await env.bind(current);
    const response = await env.read(avifPath);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Content-Type'), 'image/webp');
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), webp);
    assert.deepEqual(env.requests, [avifPath, avifPath, webpPath]);
    assert.equal(await env.cached(webp), true);
    assert.equal(await env.cached(avif), false);
  }
});

test('valid AVIF keeps its MIME and explicit WebP is never promoted', async () => {
  const env = fixture();
  await env.bind(current);
  const fallback = await env.read(webpPath);
  assert.equal(fallback.headers.get('Content-Type'), 'image/webp');
  assert.deepEqual(env.requests, [webpPath]);
  const preferred = await env.read(avifPath);
  assert.equal(preferred.headers.get('Content-Type'), 'image/avif');
  assert.deepEqual(Buffer.from(await preferred.arrayBuffer()), avif);
});

test('the new release uses WebP even while an old tab retains a cached PNG', async () => {
  const env = fixture();
  env.state.windows = ['old-tab', 'current-tab'];
  await env.seed(png);
  await env.bind(previous, 'old-tab');
  await env.bind(current);
  const currentResponse = await env.read(aliasPath);
  assert.equal(currentResponse.headers.get('Content-Type'), 'image/webp');
  assert.deepEqual(Buffer.from(await currentResponse.arrayBuffer()), webp);
  const previousResponse = await env.read(aliasPath, { id: 'old-tab' });
  assert.equal(previousResponse.headers.get('Content-Type'), 'image/png');
  assert.deepEqual(Buffer.from(await previousResponse.arrayBuffer()), png);
  assert.deepEqual(env.requests, [webpPath]);
  assert.equal(await env.cached(png), true);
  env.state.windows = ['current-tab'];
  await env.bind(current);
  assert.equal(await env.cached(png), false);
  assert.equal(await env.cached(webp), true);
});

test('raw reads, SRI and byte ranges cannot silently change image formats', async () => {
  for (const options of [{ image: false }, { integrity: 'sha256-' + Buffer.alloc(32).toString('base64') },
    { range: 'bytes=1-3' }]) {
    const env = fixture();
    env.responseBytes.delete(avifPath);
    await env.bind(current);
    assert.equal((await env.read(avifPath, options)).status, 503);
    assert.deepEqual(env.requests, [avifPath, avifPath]);
  }
  const env = fixture();
  await env.bind(current);
  const range = await env.read(avifPath, { range: 'bytes=1-3' });
  assert.equal(range.status, 206);
  assert.deepEqual(Buffer.from(await range.arrayBuffer()), avif.subarray(1, 4));
});

test('invalid fallback never exposes unverified bytes or requests retired PNG', async () => {
  const env = fixture();
  env.responseBytes.set(avifPath, Buffer.from('corrupt AVIF'));
  env.responseBytes.set(webpPath, Buffer.from('corrupt WebP'));
  await env.bind(current);
  const response = await env.read(avifPath);
  assert.equal(response.status, 503);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  assert.deepEqual(env.requests, [avifPath, avifPath, webpPath, webpPath]);
  assert.equal(await env.cached(webp), false);
});
