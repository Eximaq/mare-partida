'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Audit = require('../tools/chronicles/sustain-audit.cjs');
const F = require('../tools/chronicles/normal-fixtures.cjs');
const E = require('../world-battle.cjs');
const T = require('../talent-system.js');
const Forge = require('../forge-system.js');

// A fixed seed is a regression reference, not a claim about every build or
// composition. Broader seed/guardian coverage belongs to the audit report.
const runs = new Map();
function encounter(kind) {
  if (!runs.has(kind)) {
    const step = E.step;
    const result = Audit.run({kind, level: 70, seed: 1, seconds: 300});
    assert.equal(E.step, step, 'The audit must restore its observation wrapper');
    runs.set(kind, result);
  }
  return runs.get(kind);
}

test('the ordinary level-66 fixture remains comparable to the supplied player instead of substituting a veteran build', () => {
  const f = F.fighter('brawler', 'reported-reference', {level: 66});
  // Independent literals from the two supplied screenshots.
  for (const [key, reported] of [['maxHP', 12169], ['defense', 891], ['power', 24774]]) {
    assert.ok(Math.abs(f.stats[key] - reported) / reported <= .1,
      key + ' must remain within 10% of the reported normal player');
  }
});

test('ordinary DPS, tank and healer fixtures use legal equipment and earned talent budgets with Haki unlocked', () => {
  for (const classId of ['brawler', 'cyborg', 'healer']) {
    const f = F.fighter(classId, classId, {level: 70});
    const fruit = F.items[f.equipment.akuma_no_mi.def];
    assert.equal(fruit.type, 'akuma_no_mi');
    assert.equal(fruit.fruitId, f.fruitId);
    for (const item of Object.values(f.equipment).filter(item => item && Forge.hasDurability(item, F.items))) {
      assert.ok(F.items[item.def], 'The equipment definition must exist');
      assert.ok(item.level >= 1 && item.level <= f.level, 'Equipment cannot exceed the character level');
      assert.ok(item.plus >= 0 && item.plus <= Forge.refinement.max, 'Refinement must fit the native limit');
    }
    assert.equal(f.metadata.talentLegacyBudget, 0, 'Normal fixtures must not receive a legacy veteran grant');
    assert.ok(f.metadata.talentSpent > 0 && f.metadata.talentSpent <= f.metadata.talentBudget);
    assert.equal(T.validate(classId, f.build, f.metadata.talentBudget, f.build), '');
    assert.equal(f.haki.unlocked, true);
  }
});

test('normal level-70 solo loses despite using potions but has time to fight instead of being killed on entry', () => {
  const solo = encounter('solo-brawler');
  assert.equal(solo.outcome, 'defeat');
  assert.ok(solo.seconds > 10, 'A normal equipped solo must have a reaction window');
  assert.ok(solo.healthPotions >= 1, 'The defeat must include actual potion use');
  assert.equal(solo.actors[0].fullHealthCastDeaths, 0);
  assert.equal(solo.actors[0].respawns, 0);
  assert.ok(solo.actors[0].haki.activations > 0, 'Unlocked Haki must actually activate in the simulation');
  assert.ok(solo.actors[0].haki.willpowerSpent > 0, 'Haki cannot be a cosmetic fixture flag');
});

test('normal level-70 DPS, tank and healer defeat Benn together with all three alive and real healing and tanking', () => {
  const trio = encounter('trio');
  assert.equal(trio.outcome, 'victory');
  assert.equal(trio.survivors, 3);
  const tank = trio.actors.find(actor => actor.role === 'tank');
  const dps = trio.actors.find(actor => actor.role === 'dps');
  const healer = trio.actors.find(actor => actor.role === 'support');
  assert.ok(healer.healing > 0 && tank.alliedHealingReceived > 0, 'The healer must restore an ally, not only itself');
  assert.ok(tank.damageReceived > dps.damageReceived && tank.damageReceived > healer.damageReceived,
    'The tank must absorb more incoming damage than either teammate');
  for (const actor of trio.actors) {
    assert.equal(actor.respawns, 0);
    assert.ok(actor.haki.activations > 0 && actor.haki.willpowerSpent > 0);
  }
});

test('a normal level-70 tank and healer can win as a duo while the complete trio wins faster', () => {
  const duo = encounter('duo-tank-healer'), trio = encounter('trio');
  assert.equal(duo.outcome, 'victory');
  assert.ok(duo.seconds > trio.seconds, 'The extra DPS must improve the reference encounter');
  assert.ok(duo.healing > 0);
});

test('potions do not replace the healer: suppressing only allied healing makes the same reference trio lose', () => {
  const normal = encounter('trio'), withoutHealing = encounter('trio-no-heals');
  assert.deepEqual(withoutHealing.actors.map(actor => actor.initialStats), normal.actors.map(actor => actor.initialStats),
    'The ablation must retain the same players, equipment and derived attributes');
  assert.deepEqual(withoutHealing.actors.map(actor => actor.fruitId), normal.actors.map(actor => actor.fruitId));
  assert.ok(withoutHealing.suppressedHealing > 0, 'The healer must attempt real allied healing for the ablation to mean anything');
  assert.ok(withoutHealing.healthPotions > 0, 'Potions remain available and are actually used');
  assert.equal(withoutHealing.outcome, 'defeat', 'The reference trio must require allied healing to win');
});
