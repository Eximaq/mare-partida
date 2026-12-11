'use strict';
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { test } = require('node:test');
const native = readFileSync(process.env.MARE_NATIVE_RENDER_JS || resolve(__dirname, '../player-rework-native-hd.js'), 'utf8');
const weapon = readFileSync(process.env.MARE_WEAPON_RENDER_JS || resolve(__dirname, '../player-rework-weapon-native-hd.js'), 'utf8');

test('alpha and sword-matte canvases request a readback-friendly context on first use', () => {
  const nativeStart = native.indexOf('  const canvas=makeCanvas(r.hdKind===');
  const nativeRead = native.indexOf("canvas.getContext('2d').getImageData", nativeStart);
  const swordStart = weapon.indexOf(' function renderSwordSleeve(');
  const swordRead = weapon.indexOf('bx.getImageData', swordStart);
  assert(nativeStart >= 0 && nativeRead > nativeStart);
  assert(swordStart >= 0 && swordRead > swordStart);
  assert.match(native.slice(nativeStart, nativeRead), /canvas\.getContext\('2d',\s*\{willReadFrequently:\s*true\}\)/);
  assert.match(weapon.slice(swordStart, swordRead), /blade\.getContext\('2d',\s*\{willReadFrequently:\s*true\}\)/);
});
