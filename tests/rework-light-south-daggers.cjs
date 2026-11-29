'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const root = process.env.HD_PUBLISHED_ROOT;
assert(root, 'Point HD_PUBLISHED_ROOT at the built game');
const load = file => require(path.resolve(root, file));
const { make } = require('./rework-integration-support.cjs');
const world = load('paper-doll-96-lobby.js');
const appearance = load('character-appearance.js');
const weapons = load('tools/paper-doll-96-v3/weapons.json');
const api = make();
const options = { action: 'attack', direction: 'south', consumer: 'world' };
const withoutCoat = { legs: 168, boots: 169, gloves: 166, head: 164 };
const sanctuary = { ...withoutCoat, coat: 165 };

function player(weapon, wardrobe, look = {}) {
 const equipment = Object.fromEntries(Object.entries({ weapon, ...wardrobe }).map(([slot, def]) => [slot, { def }]));
 return appearance.commit({ classId: 'rogue', equipment }, { gender: 'masculino', skinColor: 'light', ...look }, () => true);
}

function select(actor, pose = options) {
 const source = world.selectWorldHDOnly(api, weapons, actor, pose);
 assert(source, 'Expected the signed South dagger cycle');
 assert.equal(source.resolvedAction ?? source.action, 'attack-daggers');
 assert.equal(source.direction, 'south');
 assert(!source.appearanceAdapted && !source.visualDegraded && !source.omitted?.length,
  JSON.stringify({ weapon: actor.equipment.weapon.def, look: actor.appearance96, omitted: source.omitted, resolution: source.slotResolution }));
 for (const [slot, item] of Object.entries(actor.equipment)) {
  assert.equal(source.slotRoutes[slot]?.quality, 'hd', slot);
  assert.equal(source.slotRoutes[slot]?.item, item.def, slot);
 }
 return source;
}

async function frames(actor) {
 const source = select(actor);
 const bundle = await api.prepareConfiguration([{ player: actor, options }], {
  resolve: () => ({ player: actor, options, source })
 });
 try {
  assert.equal(bundle.coverage[0].frames, 9);
  assert.deepEqual(bundle.coverage[0].omitted, []);
  return Array.from({ length: 9 }, (_, i) => {
   let image;
   assert(bundle.draw({ save() {}, restore() {}, drawImage(frame) { image = frame; } }, actor,
    { ...options, progress: (i + 0.25) / 9 }));
   return Buffer.from(image.getContext('2d').getImageData(0, 0, image.width, image.height).data);
  });
 } finally {
  bundle.release();
 }
}

(async () => {
 await api.ready;
 for (const weapon of [12, 13]) {
  const bare = select(player(weapon, {}));
  assert(!bare.ownedDaggersSouth, 'Keep the original light-skin cycle without attachments');
  const actor = player(weapon, sanctuary);
  const saved = JSON.stringify(actor);
  assert.equal(select(actor).id, select(actor, { ...options, action: 'skill' }).id);
  for (const field of ['hairStyle', 'eyeStyle']) {
   for (const style of Object.keys(appearance.choices[field])) {
    if (style === 'original') continue;
    const look = { [field]: style, eyeColor: 'green', hairColor: 'blue' };
    select(player(weapon, sanctuary, look));
    assert.notEqual(select(player(weapon, {}, look)).id, bare.id);
   }
  }
  const cropped = player(weapon, sanctuary, { hairStyle: 'hair-cropped', eyeStyle: 'face-calm' });
  const [worn, removed, styled] = [await frames(actor), await frames(player(weapon, withoutCoat)), await frames(cropped)];
  for (let i = 0; i < 9; i++) {
   assert(!worn[i].equals(removed[i]), 'The equipped coat must change the rendered frame');
   assert(!worn[i].equals(styled[i]), 'The saved hair and eye styles must reach the rendered frame');
  }
  assert.equal(JSON.stringify(actor), saved);
 }
 console.log('54 South dagger frames preserve clothing, saved appearance and the bare original route');
})().catch(error => { console.error(error); process.exitCode = 1; });
