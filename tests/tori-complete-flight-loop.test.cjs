'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');

require('../sprite-combat-v2-data.js');
require('../sprite-combat-v2.js');
const sprites = globalThis.MareSpriteCombatV2;

// Regression: truncating the authored flap at frames 3..13 skips the folded
// wings, then jumps back to an already open pose when the source loop wraps.
for (const direction of ['south', 'north']) {
  test(`Albatroz ${direction} plays the complete authored flap in the existing cycle time`, () => {
    const clip = sprites.resolve('tori', 'walk', direction).clip;
    const period = 11 / 24; // Existing visual cycle: 458.333 ms.
    const expected = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
    const observed = expected.map((_, index) => sprites.frameAt(clip, {
      time: period * (index + 0.5) / 15,
    }));
    assert.deepEqual(observed, expected, 'every original pose appears once, in order');
    assert.equal(sprites.frameAt(clip, { time: period - 0.000001 }), 14);
    assert.equal(sprites.frameAt(clip, { time: period }), 0, 'the flap must retain its cycle duration');
    assert.equal(sprites.frameAt(clip, { time: period * 7 }), 0);
  });
}

test('Albatroz side flight excludes the authored takeoff and landing poses', () => {
  for (const direction of ['east', 'west']) {
    const clip = sprites.resolve('tori', 'walk', direction).clip;
    const observed = Array.from({ length: 14 }, (_, index) => sprites.frameAt(clip, {
      time: (index + 0.5) / 24,
    }));
    assert.deepEqual(observed, [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23]);
    assert.equal(sprites.frameAt(clip, { time: 14 / 24 }), 10);
  }
});
