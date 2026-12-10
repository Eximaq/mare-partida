'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');
const {gzipSync} = require('node:zlib');
const {webcrypto, createHash} = require('node:crypto');

const path = 'tools/rework-modular-outfits-hd/index.json';
const bytes = Buffer.from('{"parts":["A","B"]}');
const hash = createHash('sha256').update(bytes).digest('hex');
const unit = [path, bytes.length, hash];
const catalog = {gzip: {[path]: 'loading-packs/test.gz'}};

function loadWorker(fetch) {
  const source = readFileSync(join(__dirname, '..', 'game-content-worker.js'), 'utf8');
  const self = {registration: {scope: 'https://example.org/game/'}, addEventListener() {}};
  return runInNewContext(source + '\nrequestUnit', {
    self, URL, fetch, crypto: webcrypto, Response, Blob, AbortSignal, DecompressionStream,
  });
}

test('Pages decompresses local HD indexes before verification, even with HTTP decoding', async () => {
  for (const decoded of [false, true]) {
    const calls = [];
    const request = loadWorker(async url => {
      calls.push(url.pathname);
      return decoded ? new Response(bytes, {headers: {'Content-Encoding': 'gzip'}})
        : new Response(gzipSync(bytes));
    });
    const result = await request(catalog, unit, null);
    assert.equal(await result.text(), bytes.toString());
    assert.deepEqual(calls, ['/game/loading-packs/test.gz']);
  }
});

test('Pages retries bad gzip, rejects altered bytes and never caches the mismatch', async () => {
  const attempts = [];
  const request = loadWorker(async (_, options) => {
    attempts.push(options.cache);
    return new Response(attempts.length === 1 ? 'broken gzip' : gzipSync(Buffer.alloc(bytes.length)));
  });
  let cached = false;
  await assert.rejects(request(catalog, unit, {put() { cached = true; }}), /content_unit_mismatch/);
  assert.deepEqual(attempts, ['no-cache', 'reload']);
  assert.equal(cached, false);
});

test('Ordinary releases retain their direct JSON requests', async () => {
  const calls = [];
  const request = loadWorker(async url => { calls.push(url.pathname); return new Response(bytes); });
  assert.equal(await (await request({}, unit, null)).text(), bytes.toString());
  assert.deepEqual(calls, ['/game/' + path]);
});
