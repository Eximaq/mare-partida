'use strict';

const {readFileSync} = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const {test} = require('node:test');

const source = readFileSync(require.resolve('../game.js'), 'utf8');
const start = source.indexOf('  const vfx_aura=');
const end = source.indexOf('  function clearSupaProtection', start);
assert(start >= 0 && end > start);

const rankS = new Set(['yami_yami', 'mera_mera', 'gura_gura', 'hie_hie', 'tori_phoenix']);
const rankB = new Set(['beta_beta', 'hana_hana']);
const zoans = new Set(['tori_phoenix', 'tori_albatroz', 'inu_wolf']);
const draw = vm.runInNewContext(source.slice(start, end) + '\nvfx_aura.draw;', {
  MareAkuma: {isZoan: fruit => zoans.has(fruit.id.slice(6))},
  MareRankS: {
    has: id => rankS.has(id.slice(6)),
    rules: {phoenix: {id: 'akuma_tori_phoenix'}},
    drawAura: (ctx, ...args) => ctx.events.push(['rankS', ...args]),
  },
  MareRankB: {has: id => rankB.has(id.slice(6))},
  MareHoya: {rules: {id: 'akuma_hoya_hoya'}},
  fruitAuraImage: fruit => fruit.vfx_sprite_sheet ? {complete: true, naturalWidth: 96, naturalHeight: 48} : null,
});

function events(id, {sheet = false, layer = 'back', transformed = false} = {}) {
  const ctx = {events: [], save(){}, restore(){}, globalAlpha: 1,
    fillRect(){this.events.push(['particle']);}, drawImage(){this.events.push(['sheet']);}};
  draw(ctx, 10, 20, 1, 1, {id: 'akuma_' + id, vfx_sprite_sheet: sheet ? 'aura.png' : ''}, layer, transformed);
  return ctx.events;
}

test('fruits without a dedicated sheet draw no generic gold particles', () => {
  for (const id of ['ope_ope','mero_mero','bari_bari','doku_doku','ito_ito','jiki_jiki',
    'horu_horu','mato_mato','bomu_bomu','kobu_kobu','doru_doru','future_unspecified']) {
    assert.deepEqual(events(id), [], id);
  }
});

test('Kuku and Beri have no passive aura, with or without loaded art', () => {
  for (const id of ['kuku_kuku', 'beri_beri']) {
    for (const sheet of [true, false]) {
      for (const layer of ['back', 'front']) assert.deepEqual(events(id, {sheet, layer}), [], id);
    }
  }
  assert.deepEqual(events('future_authored', {sheet: true}), [['sheet']]);
  assert.deepEqual(events('future_authored', {sheet: true, layer: 'front'}), []);
});

test('Rank S keeps its existing renderer and Phoenix human scale', () => {
  for (const id of rankS) assert.equal(events(id)[0][0], 'rankS');
  assert.equal(events('tori_phoenix')[0][5], .7);
  assert.equal(events('tori_phoenix', {layer:'front', transformed:true})[0][5], 1);
  assert.deepEqual(events('beta_beta'), []);
  assert.deepEqual(events('inu_wolf'), []);
});
