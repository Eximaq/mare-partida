'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { make, cv } = require('./rework-integration-support.cjs');
const ROOT = path.resolve(process.env.HD_PUBLISHED_ROOT || path.join(__dirname, '..'));
const ASSETS = path.resolve(process.env.HD_ASSET_ROOT || ROOT);
for (const file of [
  'player-rework-hair-anatomy-hd', 'player-rework-skin-hd',
  'player-rework-female-head-palette-data', 'player-rework-female-head-materials',
  'player-rework-female-hair-parts-hd', 'player-rework-female-shared-appearance-hd',
  'player-rework-female-base-garment-hd', 'player-rework-female-body-skin-hd',
  'player-rework-female-atomic-north-hd', 'player-rework-female-atomic-weapon-hd',
  'player-rework-female-signed-garment-hd', 'player-rework-female-shared-base-hd'
]) require(path.join(ROOT, file + '.js'));
const appearance = require(path.join(ROOT, 'character-appearance.js'));
const world = require(path.join(ROOT, 'paper-doll-96-lobby.js'));
const weapons = JSON.parse(fs.readFileSync(path.join(ASSETS, 'tools/paper-doll-96-v3/weapons.json')));
const maleBaseline = require('./fixtures/w119-male-lateral-main.json');
const api = make();
before(async () => { await api.ready; });
const actor = gender => appearance.commit({ classId: 'cyborg', equipment: { weapon: { def: 119 } } }, {
  gender, skinColor: 'light', hairColor: 'black', eyeColor: 'blue', hairStyle: 'original', eyeStyle: 'original'
}, () => true);
const pixels = canvas => Buffer.from(canvas.getContext('2d').getImageData(0, 0, 640, 640).data);
const sourceFor = (player, options) => world.selectWorldHDOnly(api, weapons, player, options);
const prepare = (player, options, source) => api.prepareConfiguration([{ player, options }], {
  resolve: pose => ({ ...pose, source })
});

for (const direction of ['east', 'west']) {
  const options = { action: 'attack', direction, consumer: 'world' };
  test('female W119 ' + direction + ' retains body, face, hair and garment throughout the approved clock', async () => {
    const player = actor('feminino'), saved = JSON.stringify(player), source = sourceFor(player, options);
    assert.ok(source?.femaleSharedBase);
    assert.ok(source.femaleSharedBase.source.ownW119SideNative);
    assert.equal(source.slotRoutes.weapon.item, 119);
    assert.equal(source.slotRoutes.weapon.quality, 'hd');
    assert.equal(source.states.length, 8);
    assert.equal(source.fps, 12);
    assert.deepEqual(source.timeline, ['0', '1', '2', '3', '4', '5', '6', ...Array(13).fill('7')]);
    const bare = { ...player, equipment: {} }, bareOptions = { ...options, action: 'attack-unarmed' };
    const bundle = await prepare(player, options, source);
    const reference = await prepare(bare, bareOptions, sourceFor(bare, bareOptions));
    const actual = cv.createCanvas(640, 640), expected = cv.createCanvas(640, 640);
    try {
      for (let tick = 0; tick < 20; tick++) {
        const phase = Number(source.timeline[tick]), ctx = actual.getContext('2d'), ref = expected.getContext('2d');
        ctx.clearRect(0, 0, 640, 640); ref.clearRect(0, 0, 640, 640);
        const info = bundle.drawNative(ctx, { ...options, progress: (tick + .1) / 20 });
        assert.equal(info.femaleSharedRig, true);
        assert.equal(info.femaleHeadIdentity, true);
        assert.equal(info.baseGarment, true);
        assert.ok(info.baseGarmentPixels > 0);
        assert.deepEqual([info.width, info.height, info.pivot], [640, 640, { x: 320, y: 512 }]);
        // The approved W119 head is two physical pixels below its source rig.
        // Compare its exposed face/hair to the real shared female bare receiver.
        ref.save(); ref.translate(0, 2);
        reference.drawNative(ref, { ...bareOptions, progress: (phase + .1) / 8 });
        ref.restore();
        const a = pixels(actual), b = pixels(expected), headBytes = 640 * 232 * 4;
        assert.ok(a.subarray(0, headBytes).some((value, i) => i % 4 === 3 && value), 'head must have visible pixels');
        assert.ok(a.subarray(0, headBytes).equals(b.subarray(0, headBytes)), 'real female face/hair at tick ' + tick);
        assert.ok(a.subarray(640 * 260 * 4).some((value, i) => i % 4 === 3 && value), 'body must remain visible');
      }
      assert.deepEqual(bundle.coverage[0].omitted, []);
      assert.equal(JSON.stringify(player), saved);
    } finally { bundle.release(); reference.release(); actual.width = expected.width = 1; }
  });

  test('male W119 ' + direction + ' remains pixel-identical to the main world renderer in all eight phases', async () => {
    const player = actor('masculino'), source = sourceFor(player, options);
    assert.ok(source?.ownW119SideNative);
    const bundle = await prepare(player, options, source), actual = cv.createCanvas(640, 640);
    try {
      for (let phase = 0; phase < 8; phase++) {
        actual.getContext('2d').clearRect(0, 0, 640, 640);
        bundle.drawNative(actual.getContext('2d'), { ...options, progress: (phase + .1) / 20 });
        assert.equal(crypto.createHash('sha256').update(pixels(actual)).digest('hex'), maleBaseline.hashes[direction][phase], direction + ' male main phase ' + phase);
      }
    } finally { bundle.release(); actual.width = 1; }
  });

  test('female W119 ' + direction + ' rejects a changed authored head source or anchor', async () => {
    const player = actor('feminino');
    for (const change of ['source', 'anchor']) {
      const source = structuredClone(sourceFor(player, options));
      const body = source.femaleSharedBase.source.ownW119SideNative.base.pack.directions[direction];
      if (change === 'source') body.layers.find(layer => layer.id === 'headBase').source = body.layers.find(layer => layer.id === 'face').source;
      else body.poses[0].NECK.y += .25;
      await assert.rejects(prepare(player, options, source), /Unverified W119 authored head rig/);
    }
  });
}
