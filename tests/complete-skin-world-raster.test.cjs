'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const tick = () => new Promise(resolve => setImmediate(resolve));
const actor = (item, classId = 'gunner', weapon = 4, id = 'owner') => ({id, characterId: id, classId,
  appearance96: {gender: 'feminino', skinColor: 'ebony'}, equipment: {visual_completo: {def: item}, weapon: {def: weapon}}});
async function until(check, message) {
  for (let count = 0; count < 100; count++) {if (check()) return; await tick();}
  assert(check(), message);
}
function browser(name, bitmapHook, decodeHook) {
  const atlas = require('../assets/skins/visual-completo/' + name + '/atlas.json');
  const images = [], bitmaps = [], failures = [];
  class Image {
    constructor() {this.kind = 'original'; images.push(this);}
    set src(value) {this.url = value;}
    async decode() {
      const source = Object.values(atlas.sources).find(source => this.url.split('?')[0].endsWith(source.file));
      assert(source); await decodeHook?.(source.file); [this.naturalWidth, this.naturalHeight] = source.size;
    }
  }
  const box = {Image, Date, console: {error: (...args) => failures.push(args)},
    fetch: async () => ({ok: true, json: async () => atlas}),
    createImageBitmap: async (image, options) => {
      await bitmapHook?.(image, options);
      const bitmap = {kind: 'bitmap', url: image.url, width: options.resizeWidth, height: options.resizeHeight,
        quality: options.resizeQuality, closed: 0, close() {this.closed++;}};
      bitmaps.push(bitmap); return bitmap;
    }};
  for (const filename of [...(name === 'coby' ? ['luffy-animation.js'] : []), name + '-animation.js', 'visual-completo-' + name + '.js']) {
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', filename), 'utf8'), box, {filename});
  }
  const api = box[name === 'luffy' ? 'MareLuffyVisual' : 'MareCobyVisual'];
  const ctx = {canvas: {width: 256, height: 256}, calls: [], save() {}, restore() {}, translate() {}, scale() {},
    drawImage(image, ...args) {assert(!image.closed, 'A live consumer must never draw a disposed bitmap'); this.calls.push({image, args});}};
  const warm = async player => {
    api.warmClass(player, 'north');
    await until(() => {const state = api.snapshot(); return state.warm && state.warm.ready === state.warm.total && !state.pendingSources;}, 'Class warmup must settle');
    assert(api.draw(ctx, player, {consumer: 'world', action: 'idle', direction: 'north', x: 128, y: 194}));
  };
  return {api, atlas, ctx, images, bitmaps, failures, warm};
}

for (const [name, item, quality] of [['luffy', 246, 'high'], ['coby', 251, 'pixelated']]) {
  test(name + ': independent owner and observer worlds use the same raster dimensions and frame rectangles', async () => {
    const owner = browser(name), observer = browser(name), player = actor(item), before = structuredClone(player);
    await owner.warm(player);
    await observer.warm(actor(item, 'sword', 0, 'other-local-player'));
    for (const direction of ['north', 'south', 'east', 'west']) {
      const options = {action: 'attack', direction, x: 128, y: 194, timing: {hitFrameRatio: .45}};
      assert(await observer.api.prepare(player, {...options, consumer: 'shared-lobby'}));
      for (const progress of [.08, .42, .8, .08, .42, .8]) {
        assert(owner.api.draw(owner.ctx, player, {...options, progress, consumer: 'world'}));
        assert(observer.api.draw(observer.ctx, player, {...options, progress, consumer: 'shared-lobby'}));
        const a = owner.ctx.calls.at(-1), b = observer.ctx.calls.at(-1);
        assert.equal(b.image.kind, 'bitmap', 'Observed world sprites use the approved world raster, not the original preview atlas');
        assert.equal(a.image.kind, b.image.kind); assert.equal(a.image.quality, quality); assert.equal(b.image.quality, quality);
        assert.deepEqual([a.image.width, a.image.height], [b.image.width, b.image.height]);
        assert.deepEqual(a.args, b.args, 'Same frame crop, scale and anchor in independent clients');
      }
    }
    assert.equal(observer.api.snapshot().warm.classId, 'sword', 'Rendering a peer must not change the local class plan');
    assert.deepEqual(player, before);
  });

  test(name + ': an inventory request arriving during world resize preserves the original atlas', async () => {
    let entered = false, release;
    const gate = new Promise(resolve => {release = resolve;});
    const env = browser(name, async () => {entered = true; await gate;});
    const player = actor(item), pose = {action: 'attack', direction: 'north', x: 128, y: 194, progress: .42};
    const world = env.api.prepare(player, {...pose, consumer: 'shared-lobby'});
    await until(() => entered, 'A world-only peer request must create its world raster');
    const inventory = env.api.prepare(player, {...pose, consumer: 'inventory'});
    release(); assert(await world); assert(await inventory);
    assert(env.api.draw(env.ctx, player, {...pose, consumer: 'shared-lobby'}));
    const map = env.ctx.calls.at(-1);
    assert(env.api.draw(env.ctx, player, {...pose, consumer: 'inventory'}));
    const preview = env.ctx.calls.at(-1);
    assert.equal(map.image.kind, 'bitmap'); assert.equal(preview.image.kind, 'original');
    assert.equal(preview.image.naturalWidth, map.image.width * 2);
    assert.equal(preview.image.naturalHeight, map.image.height * 2);
    assert.equal(preview.args[2], map.args[2] * 2, 'Inventory samples the full original source width');
    assert.equal(preview.args[3], map.args[3] * 2, 'Inventory samples the full original source height');
    assert.equal(env.images.length, 1, 'One network/decode request serves both consumers');
  });

  test(name + ': bounded peer churn cannot dispose an active local or held raster', async () => {
    const env = browser(name), player = actor(item);
    await env.warm(player);
    const idle = {action: 'idle', direction: 'north', x: 128, y: 194, time: 0, consumer: 'shared-lobby'};
    assert(env.api.draw(env.ctx, {...player, id: 'peer', characterId: 'peer'}, idle));
    const pinned = env.ctx.calls.at(-1).image;
    for (const [classId, weapon] of [['sword', 0], ['healer', 31], ['rogue', 12]]) {
      for (const action of ['idle', 'walk', 'attack', 'hurt']) for (const direction of ['north', 'south', 'east', 'west']) {
        const peer = actor(item, classId, weapon, classId), options = {action, direction, consumer: 'shared-lobby', progress: .42, x: 128, y: 194};
        assert(await env.api.prepare(peer, options)); assert(env.api.draw(env.ctx, peer, options));
      }
    }
    const state = env.api.snapshot();
    assert(state.worldCachedSources <= state.maxWorldCachedSources, 'Peer cache obeys its entry bound');
    assert(state.worldBytes <= state.maxWorldBytes, 'Approved peer atlases obey the byte budget');
    assert.equal(pinned.closed, 0, 'Local ownership survives unrelated remote eviction');
    assert(env.api.draw(env.ctx, player, {...idle, consumer: 'world'}));
    assert.equal(env.ctx.calls.at(-1).image, pinned);
    env.api.warmClass(null);
    assert.equal(pinned.closed, 1, 'The uncached local raster retires exactly once after unequip');
    assert(env.bitmaps.every(bitmap => bitmap.closed <= 1), 'No shared bitmap is disposed twice');
    assert(env.bitmaps.filter(bitmap => !bitmap.closed).length <= state.maxWorldCachedSources, 'Only bounded remote cache ownership survives');
  });

  test(name + ': an inventory preview remains visible while its original replaces a cached world raster', async () => {
    let blocked = false, release;
    const gate = new Promise(resolve => {release = resolve;});
    const env = browser(name, undefined, () => blocked ? gate : undefined), player = actor(item);
    const pose = {action: 'attack', direction: 'north', progress: .42};
    assert(await env.api.prepare(player, {...pose, consumer: 'shared-lobby'}));
    assert(env.api.draw(env.ctx, player, {...pose, consumer: 'shared-lobby'}));
    const visible = env.ctx.calls.at(-1).image;
    blocked = true;
    const original = env.api.prepare(player, {...pose, consumer: 'inventory'});
    assert(env.api.draw(env.ctx, player, {...pose, consumer: 'inventory'}), 'An already visible body stays available during original atlas loading');
    assert.equal(env.ctx.calls.at(-1).image, visible);
    release(); assert(await original);
    assert(env.api.draw(env.ctx, player, {...pose, consumer: 'inventory'}));
    assert.equal(env.ctx.calls.at(-1).image.kind, 'original');
  });

  test(name + ': a late background resize after unequip closes its bitmap and never revives a plan', async () => {
    const releases = [];
    const env = browser(name, () => new Promise(resolve => releases.push(resolve)));
    env.api.warmClass(actor(item), 'north');
    await until(() => releases.length > 0, 'Warmup must start a real resize request');
    env.api.warmClass(null);
    releases.forEach(resolve => resolve());
    await until(() => env.api.snapshot().pendingSources === 0, 'Late background tasks must settle');
    assert.equal(env.api.snapshot().warm, null);
    assert(env.bitmaps.length > 0); assert(env.bitmaps.every(bitmap => bitmap.closed === 1));
    assert.equal(env.api.snapshot().worldCachedSources, 0, 'Obsolete background work does not enter the peer cache');
  });

  test(name + ': a held frame survives a class switch until its owner releases it', async () => {
    let blockSword = false;
    const releases = [];
    const env = browser(name, image => blockSword && image.url.includes('_sword_') ? new Promise(resolve => releases.push(resolve)) : undefined);
    const player = actor(item);
    await env.warm(player);
    const held = env.ctx.calls.at(-1).image;
    blockSword = true;
    const replacement = actor(item, 'sword', 0);
    env.api.warmClass(replacement, 'north');
    await until(() => releases.length > 0, 'Replacement class has a delayed source');
    assert.equal(held.closed, 0, 'Held prior class frame stays live while the replacement is pending');
    assert(env.api.draw(env.ctx, replacement, {consumer: 'world', action: 'attack', direction: 'north'}));
    assert.equal(env.ctx.calls.at(-1).image, held);
    env.api.warmClass(null);
    assert.equal(held.closed, 1, 'Unequip releases the retained prior-class frame');
    blockSword = false;
    releases.forEach(resolve => resolve());
    await until(() => env.api.snapshot().pendingSources === 0, 'Obsolete replacement completes safely');
    assert(env.bitmaps.every(bitmap => bitmap.closed <= 1));
  });

  test(name + ': concurrent original and world requests only report ready after their own raster exists', async () => {
    for (let microtasks = 0; microtasks < 24; microtasks++) {
      const env = browser(name), player = actor(item), pose = {action: 'attack', direction: 'north', progress: .42};
      const original = env.api.prepare(player, {...pose, consumer: 'inventory'});
      for (let turn = 0; turn < microtasks; turn++) await Promise.resolve();
      const world = env.api.prepare(player, {...pose, consumer: 'shared-lobby'});
      assert(await original); assert(await world);
      assert(env.api.draw(env.ctx, player, {...pose, consumer: 'shared-lobby'}), 'A successful world prepare must be drawable at interleaving ' + microtasks);
      assert.equal(env.ctx.calls.at(-1).image.kind, 'bitmap');
    }
  });

  test(name + ': unsupported bitmap resize keeps a usable original fallback for both world consumers', async () => {
    const env = browser(name, async () => {throw Error('resize unavailable');}), player = actor(item);
    const options = {consumer: 'shared-lobby', action: 'attack', direction: 'north', progress: .42};
    assert(await env.api.prepare(player, options));
    assert(env.api.draw(env.ctx, player, options));
    const original = env.ctx.calls.at(-1).image;
    assert.equal(original.kind, 'original');
    assert(env.api.draw(env.ctx, player, {...options, consumer: 'world'}));
    assert.equal(env.ctx.calls.at(-1).image, original);
    assert.deepEqual(env.failures, []);
  });
}
