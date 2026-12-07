'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {test} = require('node:test');
const vm = require('node:vm');

const pixel = 231943 * 4;
const size = 640;
const signedPlanes = {
  body: [149, 94, 59, 0],
  equipment: [108, 79, 52, 253],
  foreground: [154, 91, 60, 190]
};
const source = fs.readFileSync(path.join(__dirname, '../player-rework-weapon-native-hd.js'), 'utf8');
const from = source.indexOf(' function buildW0SouthIndependent(');
const to = source.indexOf(' function removeW0SouthIndependent(', from);
assert.ok(from >= 0 && to > from, 'expected the signed south sword composition');
const build = vm.runInNewContext(source.slice(from, to) + '\nbuildW0SouthIndependent;', {
  case42W0Material: [{layers: Object.keys(signedPlanes)}],
  case42F1OwnVisibleHilt: {phase: 1},
  w0SouthHistoricalHeadCut: []
});

function canvas(rgba = [0, 0, 0, 0], browserAlpha = 255) {
  let pixels = rgba.slice();
  const context = {
    clearRect() { pixels = [0, 0, 0, 0]; },
    drawImage(layer) {
      const incoming = layer.pixel();
      if (!incoming[3]) return;
      // Chromium rounded the signed equipment and foreground composite to 255.
      pixels = pixels[3] ? [142, 88, 58, browserAlpha] : incoming.slice();
    },
    getImageData() {
      const data = new Uint8ClampedArray(size * size * 4);
      data.set(pixels, pixel);
      return {data};
    },
    putImageData({data}) { pixels = Array.from(data.subarray(pixel, pixel + 4)); }
  };
  return {width: size, height: size, getContext: () => context, pixel: () => pixels};
}

function compose(signed, browserAlpha = 255) {
  const record = {
    ownW0SouthIndependent: true, item: 0, body: 'male', direction: 'south',
    approvedSouthHead: true, nativeCanvas: [size, size]
  };
  return build(record, {state: '0'}, canvas(signed), ({url}) => {
    const layer = path.posix.basename(url, '.png');
    return canvas(signedPlanes[layer]);
  }, () => canvas(undefined, browserAlpha));
}

test('south sword recovers only the signed alpha after one level of browser rounding', () => {
  const signed = [142, 88, 58, 254];
  assert.deepEqual(compose(signed).raw.pixel(), signed);
  assert.throws(() => compose([142, 88, 58, 253]), /W0 source-over alpha/);
  assert.throws(() => compose([142, 88, 58, 253], 254), /W0 source-over alpha/);
  assert.throws(() => compose([100, 88, 58, 254]), /W0 source-over color/);
});
