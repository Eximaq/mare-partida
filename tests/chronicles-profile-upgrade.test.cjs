'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../world-battle.cjs');
const R = require('../chronicles-rules.cjs');
const S = require('../chronicles-battle.cjs');
const F = require('../tools/class-balance/fixtures.cjs');
const World = require('../chronicles-world.js');

const nav = {
  map: World.map, walkable: World.isWalkable,
  projectileClear(a, b) {
    const steps = Math.max(1, Math.ceil(Math.hypot(a.x - b.x, a.y - b.y) / 4));
    for (let i = 0; i <= steps; i++) {
      if (!World.isWalkable(a.x + (b.x - a.x) * i / steps, a.y + (b.y - a.y) * i / steps)) return false;
    }
    return true;
  },
};
const previousEngineHash = '65dc4cc0d736f39f0fcb3ff555535fb78883f3ea52ff012ab71b19938e5252ca';

function legacyEncounter() {
  const f = F.fighter('brawler', 'participant', {level: 66});
  const stats = {...f.stats, maxHP: 12169, defense: 891, magicDefense: 891,
    evasion: 0, mitigation: 0, impactResistancePercent: 0,
    healthRegen: 0, vitalityHealthRegen: 0, vitalityRegenRate: 0};
  delete stats.hierarchyTier;
  const room = R.createRoom('benn-beckman', 'persisted-encounter', 1, 1000);
  const boss = room.mobs[0];
  const b = E.create(null, stats, 1000, () => .999999);
  Object.assign(b, {area: 'santuario-poneglyphs', chroniclesInstanceId: room.id, mobs: room.mobs,
    hp: 10000, energy: 383, cooldowns: [2, 7], potionReadyAt: 45678,
    rewardReceipts: ['existing-receipt'], chroniclesLastImpacts: ['already-resolved'], auto: false, autoSkills: false});
  const actor = {...f, stats, baseStats: stats, b, connected: true,
    hero: {x: boss.x + 40, y: boss.y, direction: 'left'},
    preferences: {autoHealthPotion: false, autoManaPotion: false}};
  assert.equal(S.beginAction(boss, [actor], R.getGuardian('benn-beckman').skills[0], 1000, nav), true);
  boss.hp = 333333;
  // Literal persisted values from the pre-recalibration profile, not values
  // derived by the new profile builder that the migration is meant to apply.
  const oldDamage = {attack: 1200604, magicAttack: 1200604, damageLimit: 16000,
    pressureAfterMs: 38000, pressureWarningMs: 5000, pressureMultiplier: 12};
  Object.assign(boss, oldDamage);
  Object.assign(boss.profile, oldDamage);
  delete boss.balanceVersion; delete boss.profile.balanceVersion;
  delete boss.basicDamageLimit; delete boss.profile.basicDamageLimit;
  boss.profile.tuning = {...boss.profile.tuning, attack: 160, damageLimit: 16000, pressureMultiplier: 12};
  boss.tuning = boss.profile.tuning;
  boss.chronicles.pressureElapsedMs = 38000;
  boss.chroniclesPressure = {phase: 'active', startsAt: 1000, multiplier: 12};
  room.contributions[actor.id] = {damage: 1234, healing: 56, support: 2, combatMs: 10000, lastSeen: 1000};
  room.lastStepAt = 1000;
  return {room, boss, b, actor};
}

function durableState({room, boss, b, actor}) {
  return structuredClone({
    encounter: {id: room.id, guardianId: room.guardianId, status: room.status,
      startedAt: room.startedAt, lastStepAt: room.lastStepAt, contributions: room.contributions},
    guardian: {id: boss.id, spawnId: boss.spawnId, guardianId: boss.guardianId,
      hp: boss.hp, maxHP: boss.maxHP, alive: boss.alive, x: boss.x, y: boss.y,
      anchorX: boss.anchorX, anchorY: boss.anchorY, defense: boss.defense, magicDefense: boss.magicDefense,
      action: boss.action, telegraph: boss.telegraph, chroniclesAction: boss.chroniclesAction, chronicles: boss.chronicles,
      pressurePhase: boss.chroniclesPressure.phase, pressureStartsAt: boss.chroniclesPressure.startsAt},
    participant: {hp: b.hp, energy: b.energy, cooldowns: b.cooldowns, potionReadyAt: b.potionReadyAt,
      rewardReceipts: b.rewardReceipts, chroniclesLastImpacts: b.chroniclesLastImpacts, hero: actor.hero},
  });
}

test('resuming a persisted guardian applies current damage without refilling HP or restarting the encounter', () => {
  const fixture = legacyEncounter(), before = durableState(fixture);
  const {room, boss, actor} = fixture;
  const fresh = R.createRoom('benn-beckman', 'fresh-reference', 1, 1000).mobs[0];
  S.step(room, [actor], {nav, now: 1000, dt: 0, rng: () => .999999});
  assert.equal(room.mobs[0], boss, 'A resume must preserve the guardian identity');
  for (const key of ['attack', 'magicAttack', 'damageLimit', 'basicDamageLimit', 'pressureMultiplier']) {
    assert.equal(boss[key], fresh[key], 'The resumed guardian must use the same ' + key + ' as a newly created guardian');
    assert.equal(boss.profile[key], fresh.profile[key], 'The persisted profile must refresh ' + key);
  }
  assert.equal(boss.chroniclesPressure.multiplier, fresh.profile.pressureMultiplier);
  assert.deepEqual(durableState(fixture), before, 'Damage refresh must preserve live progress, pending actions and receipts');
  const after = structuredClone(room);
  S.step(room, [actor], {nav, now: 1000, dt: 0, rng: () => .999999});
  assert.deepEqual(room, after, 'Repeated resumes must not restart clocks or compound changes');
});

test('a pending legacy guardian cast is recalibrated before its first resumed impact and cannot be replayed', () => {
  const {room, boss, b, actor} = legacyEncounter();
  const pulse = boss.action.pulses[0], before = b.hp;
  const hits = S.advanceGuardian(boss, [actor], {nav, now: pulse.at, dt: 0});
  assert.equal(hits.length, 1);
  assert.equal(hits[0].pulseId, pulse.id, 'Recalibration must preserve the pending pulse identity');
  const context = {...actor, nav, now: pulse.at, dt: 0, rng: () => .999999,
    shared: {actorId: actor.id, owns: () => true}, chroniclesDamage: hits};
  E.step(b, context);
  assert.ok(b.hp > 0 && b.hp < before, 'The already-announced Haki shot must use the new budget immediately');
  const after = b.hp;
  E.step(b, context);
  assert.equal(b.hp, after, 'Replaying a resumed hit must not damage the character twice');
  assert.equal(room.contributions[actor.id].damage, 1234);
});

test('the previous engine hash upgrades without discarding live guardian or participant state', () => {
  const {b} = legacyEncounter();
  b.rulesHash = previousEngineHash;
  const before = structuredClone(b); delete before.rulesHash;
  E.upgradeBalance(b);
  assert.equal(b.rulesHash, E.rulesHash);
  const after = structuredClone(b); delete after.rulesHash;
  assert.deepEqual(after, before, 'An accepted engine signature must not reset the saved battle');
});
