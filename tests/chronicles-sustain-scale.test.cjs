'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Audit = require('../tools/chronicles/sustain-audit.cjs');

// Boss + 30 is the same progression reference as Benn 40 / normal party 70.
// These legal fixtures keep equipment at level 180 for the Marco 210 party.
// A fixed seed protects the reference encounter; it is not an all-build claim.
const references = [
  ['bon-clay', 110],
  ['enel', 125],
  ['franky', 144],
  ['brook', 160],
  ['eustass-kid', 180],
  ['marco', 210]
];

for (const [guardianId, level] of references) {
  test('normal level-' + level + ' DPS, tank and healer survive ' + guardianId + ' together', () => {
    const result = Audit.run({guardianId, kind: 'trio', level, seed: 1, seconds: 360});
    const context = JSON.stringify({guardianId, level, outcome: result.outcome,
      seconds: result.seconds, survivors: result.survivors,
      remainingGuardianHP: result.remainingGuardianHP});

    assert.equal(result.outcome, 'victory', context);
    assert.equal(result.survivors, 3, context);
    const healer = result.actors.find(actor => actor.role === 'support');
    assert.ok(healer.healing > 0, 'Victory must include effective allied healing');
    assert.ok(result.actors.some(actor => actor.role !== 'support' && actor.alliedHealingReceived > 0));
    for (const actor of result.actors) {
      assert.equal(actor.fullHealthCastDeaths, 0, actor.id + ' must survive a complete cast from full health');
      assert.equal(actor.respawns, 0, actor.id + ' must not respawn to satisfy the survival check');
    }
  });
}
