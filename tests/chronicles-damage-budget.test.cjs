'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../world-battle.cjs');
const R = require('../chronicles-rules.cjs');
const S = require('../chronicles-battle.cjs');
const F = require('../tools/class-balance/fixtures.cjs');
const World = require('../chronicles-world.js');

const nav = {
  map: World.map,
  walkable: World.isWalkable,
  projectileClear(a, b) {
    const steps = Math.max(1, Math.ceil(Math.hypot(a.x - b.x, a.y - b.y) / 4));
    for (let i = 0; i <= steps; i++) {
      if (!World.isWalkable(a.x + (b.x - a.x) * i / steps, a.y + (b.y - a.y) * i / steps)) return false;
    }
    return true;
  },
};

// The user's 2026-12-11 level-66 brawler screenshots are the HP/armor reference.
// Regeneration, evasion and reactive defenses are disabled to measure a landed
// cast, not the chance of escaping it. No account or equipped items are changed.
const reportedStats = {
  maxHP: 12169, defense: 891, magicDefense: 891,
  physical: 1931, elemental: 1287, attack: 1931, speed: 1.95,
  maxEnergy: 788, energyRegen: 3.39, healing: 107,
  protection: .713, accuracy: .99, crit: .333, damageCooldownReduction: .083,
  attributes: {strength: 647, dexterity: 346, vitality: 491, intelligence: 144, spirit: 160},
};
const unprotected = {
  evasion: 0, mitigation: 0, impactResistancePercent: 0,
  healthRegen: 0, vitalityHealthRegen: 0, vitalityRegenRate: 0,
};
const receiverStats = {maxHP: 100000000, defense: 0, magicDefense: 0};
const skillList = guardian => [guardian.basicAttack, ...guardian.skills];

function resolveCast(guardianId, skillId, {stats = reportedStats, pressure = false, phase = false, partySize = 1, currentHP} = {}) {
  const guardian = R.getGuardian(guardianId);
  const skill = skillList(guardian).find(entry => entry.id === skillId);
  assert.ok(skill, 'The fixture must use an authored guardian action');
  const f = F.fighter('brawler', 'recipient', {level: 66});
  const measuredStats = {...f.stats, ...stats, ...unprotected};
  // These are already-final HUD values; do not apply a hierarchy bonus twice.
  delete measuredStats.hierarchyTier;
  const room = R.createRoom(guardianId, 'cast-budget', partySize, 1000);
  const boss = room.mobs[0];
  const b = E.create(null, measuredStats, 1000, () => .999999);
  if (currentHP !== undefined) b.hp = currentHP;
  const initialHP = b.hp;
  Object.assign(b, {area: 'santuario-poneglyphs', chroniclesInstanceId: room.id, mobs: room.mobs, auto: false, autoSkills: false});
  const distance = skill.shape === 'ring'
    ? (skill.innerRadius + skill.radius) / 2
    : Math.min(40, (skill.range || skill.radius || 100) / 2);
  const actor = {
    ...f, stats: measuredStats, baseStats: measuredStats, b,
    hero: {x: boss.x + distance, y: boss.y, direction: 'left'}, connected: true,
    preferences: {autoHealthPotion: false, autoManaPotion: false},
  };
  assert.equal(E.combatStats(b, actor).maxHP, measuredStats.maxHP, 'HP fixture must reach the real incoming pipeline unchanged');
  assert.equal(E.combatStats(b, actor).defense, measuredStats.defense, 'armor fixture must reach the real incoming pipeline unchanged');
  if (skill.belowHp) boss.hp = boss.maxHP * skill.belowHp;
  if (pressure) boss.chronicles.pressureElapsedMs = boss.profile.pressureAfterMs;
  if (phase) {
    const authoredPhase = guardian.skills.find(entry => entry.phaseAttack);
    assert.ok(authoredPhase, 'Only a guardian with an authored attack phase can enter it');
    boss.chronicles.phaseUntil = 100000;
    boss.chronicles.phaseAttack = authoredPhase.phaseAttack;
  }
  assert.equal(S.beginAction(boss, [actor], skill, 1000, nav), true);
  if (skill.shape === 'ring') {
    // Amaru is announced around the target, whose original position is the
    // safe hole. Move into the announced ring before measuring a landed hit.
    const shape = boss.action.pulses[0].shapes[0];
    actor.hero.x = shape.center.x + (shape.innerRadius + shape.radius) / 2;
    actor.hero.y = shape.center.y;
    assert.equal(nav.walkable(actor.hero.x, actor.hero.y), true);
    assert.equal(S.contains(shape, actor.hero), true);
  }
  const pulses = [...boss.action.pulses];
  const losses = [];
  for (const pulse of pulses) {
    const hits = S.advanceGuardian(boss, [actor], {nav, now: pulse.at, dt: 0});
    if (b.hp <= 0) break;
    assert.equal(hits.length, 1, guardianId + ':' + skillId + ' must land each authored pulse once');
    const before = b.hp;
    E.step(b, {...actor, nav, now: pulse.at, dt: 0, rng: () => .999999,
      shared: {actorId: actor.id, owns: () => true}, chroniclesDamage: hits});
    losses.push(before - b.hp);
  }
  return {hp: b.hp, damage: initialHP - b.hp, losses, pulseCount: pulses.length};
}

for (const pressure of [false, true]) {
  for (const skill of skillList(R.getGuardian('benn-beckman'))) {
    test('Benn ' + skill.name + (pressure ? ' under pressure' : ' before pressure') + ' cannot kill the reported full-health brawler in one cast', () => {
      const result = resolveCast('benn-beckman', skill.id, {pressure});
      assert.ok(result.hp > 0, skill.name + ' removed all 12,169 HP in a single cast');
      assert.equal(result.losses.length, result.pulseCount, 'Survival must include the complete burst, not only its first pulse');
      assert.ok(result.damage > 0, 'A surviving character must still receive meaningful damage');
    });
  }
}

test('Benn can still defeat an injured character instead of forcing every hit to leave one HP', () => {
  const result = resolveCast('benn-beckman', R.getGuardian('benn-beckman').basicAttack.id, {currentHP: 1});
  assert.equal(result.hp, 0);
  assert.equal(result.damage, 1);
});

for (const guardian of R.guardians) {
  test(guardian.name + ' keeps its full-cast ceiling during pressure and attack phases', () => {
    const profile = R.combatProfile(guardian.id, 1);
    for (const skill of skillList(guardian)) {
      const normal = resolveCast(guardian.id, skill.id, {stats: receiverStats});
      const pressured = resolveCast(guardian.id, skill.id, {
        stats: receiverStats, pressure: true, phase: guardian.skills.some(entry => entry.phaseAttack),
      });
      assert.ok(normal.damage > 0, skill.name + ' must actually damage the receiver');
      assert.equal(normal.losses.length, normal.pulseCount);
      assert.equal(pressured.losses.length, pressured.pulseCount);
      const castBudget = skill.id === guardian.basicAttack.id ? profile.basicDamageLimit : profile.damageLimit;
      assert.ok(normal.damage <= castBudget, skill.name + ' must share its budget across the entire cast, not spend it once per pulse');
      assert.equal(pressured.damage, normal.damage, skill.name + ' must not multiply its saturated damage ceiling with pressure or Amaru');
    }
  });

  test(guardian.name + ' does not raise outgoing damage for a higher-HP recipient or a larger party', () => {
    const skill = guardian.skills.find(entry => entry.pulses > 1) || guardian.skills[0];
    const alone = resolveCast(guardian.id, skill.id, {stats: receiverStats, pressure: true});
    const moreHP = resolveCast(guardian.id, skill.id, {stats: {...receiverStats, maxHP: 200000000}, pressure: true});
    const party = resolveCast(guardian.id, skill.id, {stats: receiverStats, pressure: true, partySize: 4});
    assert.deepEqual(moreHP.losses, alone.losses, 'The boss budget must not read the recipient maximum HP');
    assert.deepEqual(party.losses, alone.losses, 'The boss budget must stay fixed for one to four participants');
  });
}
