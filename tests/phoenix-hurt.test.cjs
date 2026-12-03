'use strict';
// Regression: the real game draw path must not disappear while Phoenix takes damage.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const draws = [];
class FileImage {
  set src(file) {
    this.url = file;
    const bytes = fs.readFileSync(path.join(root, file));
    assert.equal(bytes.subarray(8, 12).toString(), 'WEBP');
    const clip = Object.values(sandbox.MareSpriteCombatV2Data.phoenix.clips)
      .flatMap(directions => Object.values(directions)).find(clip => clip.image === file);
    this.naturalWidth = clip.atlas.width;
    this.naturalHeight = clip.atlas.height;
    this.complete = true;
  }
}
const sandbox = {
  console, Image: FileImage,
  MareZoanArt: { draw() {}, attackTiming() {} },
  world: { hero: { direction: 'north' }, time: 10 }, game: { hp: 100 }, session: {},
  basicAttackPose: () => null,
  ryuSkillActive: () => false, wolfSkillActive: () => false,
  ushiSkillActive: () => false, nekoSkillActive: () => false, bisonSkillActive: () => false,
};
vm.createContext(sandbox);
vm.runInContext(read('sprite-combat-v2-data.js'), sandbox);
vm.runInContext(read('sprite-combat-v2.js'), sandbox);
const source = read('game.js');
const start = source.indexOf('  function zoanVisualScale(');
const end = source.indexOf('  let worldActionPlanKey=', start);
assert.ok(start >= 0 && end > start, 'exercise the current production draw function');
vm.runInContext(source.slice(start, end), sandbox);
const S = sandbox.MareSpriteCombatV2;
const context = { save() {}, restore() {}, drawImage(...args) { draws.push(args); } };
const actor = sandbox.world.hero;
function drawAt(time, moving = false) {
  sandbox.world.time = time;
  draws.length = 0;
  assert.equal(sandbox.drawUpdatedZoan(context, { id: 'akuma_tori_phoenix' }, 200, 200, moving), true,
    'Phoenix must remain visible before, during and after damage');
  assert.equal(draws.length, 1);
  return draws[0];
}
assert.match(drawAt(10)[0].url, /phoenix-idle\.webp$/);
for (const direction of ['south', 'north', 'east', 'west', 'front', 'back', 'left', 'right']) {
  actor.direction = direction;
  const clip = S.resolve('phoenix', 'hurt', direction).clip;
  assert.equal(S.hurt(actor, 5, 20), true);
  for (const time of [20, 20.05, 20.10, 20.15]) {
    const drawn = drawAt(time);
    const frame = S.frameAt(clip, {progress:S.hurtProgress(actor, time)});
    assert.match(drawn[0].url, /phoenix-hurt\.webp$/);
    assert.equal(drawn[1], clip.atlas.seq[frame]*clip.atlas.cell[0]);
    assert.equal(drawn[2], clip.atlas.row*clip.atlas.cell[1]);
    assert.equal(actor.direction, direction, 'visual reaction must not turn the actor');
  }
  assert.equal(S.hurt(actor, 5, 20.16), false, 'another hit cannot extend the reaction');
  assert.match(drawAt(20.181, true)[0].url, /phoenix-walk\.webp$/);
}
assert.equal(sandbox.game.hp, 100, 'rendering cannot change HP');
assert.equal(S.diagnostics().length, 0);
console.log('Phoenix renders the directional HD recoil and returns to locomotion after 180ms.');
