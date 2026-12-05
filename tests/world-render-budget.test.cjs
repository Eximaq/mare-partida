'use strict';
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');
const game = readFileSync(process.env.WORLD_RENDER_SOURCE || resolve(__dirname, '../game.js'), 'utf8');

test('reduced graphics bounds the world canvas without changing the camera or pointer coordinates', () => {
  const fn = game.match(/  function resizeWorldSurface\(\)\{\r?\n[\s\S]+?^  \}/m);
  assert(fn, 'world renderer exposes a separate backing-store resize');
  let width = 1920, height = 1080, writes = 0;
  const canvas = {
    get width() { return width; }, set width(value) { width = value; writes++; },
    get height() { return height; }, set height(value) { height = value; writes++; },
  };
  let transform;
  const ctx = { setTransform(...args) { transform = args; } };
  const logical = { W: 1920, H: 1080, reducedFX: true, canvas, ctx };
  runInNewContext(fn[0] + '\nresizeWorldSurface();', logical);
  assert.deepEqual([width, height], [1280, 720]);
  assert.deepEqual(transform, [2 / 3, 0, 0, 2 / 3, 0, 0]);
  assert.deepEqual([logical.W, logical.H], [1920, 1080]);
  runInNewContext('resizeWorldSurface();', logical);
  assert.equal(writes, 2, 'an unchanged back buffer is never cleared');
  logical.reducedFX = false;
  runInNewContext('resizeWorldSurface();', logical);
  assert.deepEqual([width, height], [1920, 1080]);
  assert.deepEqual(transform, [1, 0, 0, 1, 0, 0]);
  Object.assign(logical, { W: 393, H: 852, reducedFX: true });
  runInNewContext('resizeWorldSurface();', logical);
  assert.deepEqual([width, height], [393, 852]);
  assert.match(game, /camera\.screenToWorld\(\(event\.clientX-rect\.left\)\*W\/rect\.width,\(event\.clientY-rect\.top\)\*H\/rect\.height\)/);
  assert.match(game, /camera\.width=W;camera\.height=H/);
});
