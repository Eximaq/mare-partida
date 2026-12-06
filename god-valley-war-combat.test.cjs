'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('./god-valley-war-rules.cjs');
const E = require('./world-battle.cjs');
const chars = require('./character-system.js');
const catalog = require('./character-catalog.js').create({characters: chars});
const nav = require('./world-catalog.cjs').load().navigation('good-valley');
function combat() {
  let value;
  try { value = require('./god-valley-war-combat.cjs'); } catch (error) { if (error.code !== 'MODULE_NOT_FOUND') throw error; }
  assert.ok(value, 'God Valley needs the original server combat engine adapter');
  return value;
}
function fixture(classes = {}) {
  const C = combat();
  const rows = R.policy.factions.flatMap((factionId, index) => Array.from({length: 5}, (_, n) => ({id: `${factionId}-${n}`, accountId: `account-${index}-${n}`, factionId, level: 20})));
  const inputs = Object.fromEntries(rows.map(row => {
    const classId = classes[row.id] || 'sword';
    const stats = chars.derive({classId, level: 20, attributes: chars.empty()}, catalog.classes[classId], catalog.factions[row.factionId], {attack: 0, defense: 0, hp: 0});
    Object.assign(stats, {maxHP: 1000, maxEnergy: 1000, attack: 100, elemental: 100, defense: 0, magicDefense: 0, accuracy: 1000, evasion: 0, healthRegen: 0, vitalityHealthRegen: 0, vitalityRegenRate: 0, speed: 1, healing: 1000});
    return [row.id, {stats, classId, factionId: row.factionId, level: 20, potions: 0, manaPotions: 0}];
  }));
  const room = R.create({...R.calendar(Date.parse('2026-12-03T21:00:00Z')), startsAt: 0, endsAt: 1200000});
  room.participants = Object.fromEntries(rows.map(row => [row.id, row]));
  R.start(room, 0);
  room.actors = C.create(rows, 0, inputs, {nav});
  const all = Object.values(room.actors);
  const tick = end => { while (room.tick < end) C.step(room, Math.min(end, room.tick + 1000), id => room.actors[id].connected !== false, {nav, rng: () => 0.5}); };
  function isolate(ids) {
    for (const actor of all) {
      actor.connected = ids.includes(actor.id);
      actor.battle.autoSkills = false;
      actor.battle.auto = false;
      actor.protectedUntil = 0;
      if (!actor.connected) actor.battle.hp = actor.hp = 0;
    }
    for (const [index, id] of ids.entries()) Object.assign(room.actors[id].hero, nav.nearest({x: 1820 + index * 30, y: 1536}));
  }
  return {C, room, rows, inputs, all, tick, isolate};
}
test('all 20 participants spawn at their own faction base and target only the 15 enemies', () => {
  const f = fixture();
  const base = require('./good-valley-map-data.js');
  for (const a of f.all) {
    const p = base.spawnForFaction(a.factionId);
    assert(Math.hypot(a.hero.x - p.x, a.hero.y - p.y) < 150);
    assert(nav.walkable(a.hero.x, a.hero.y));
    a.protectedUntil = 0;
  }
  for (const a of f.all) {
    const enemies = f.C.targets(f.room, a, 0);
    assert.equal(enemies.length, 15);
    assert(enemies.every(v => f.room.actors[v.id].factionId !== a.factionId));
  }
  f.tick(250);
  assert.equal(f.room.tick, 250);
  assert(f.all.some(a => a.hero.moving));
  assert(f.all.every(a => Number.isFinite(a.battle.hp) && a.battle.hp >= 0));
});
test('a player from a parallel room cannot receive or select this room\'s targets', () => {
  const f = fixture(), elsewhere = fixture();
  const stranger = elsewhere.room.actors['pirate-0'];
  stranger.id = 'parallel-room-player';
  assert.deepEqual(f.C.targets(f.room, stranger, 10000), []);
  for (const actor of f.all) actor.protectedUntil = 0;
  const ids = new Set(f.C.targets(f.room, f.room.actors['pirate-0'], 10000).map(t => t.id));
  assert.equal(ids.size, 15);
  assert(!ids.has(stranger.id));
});
test('pursuit progresses past shared route anchors when hostile targets keep moving', () => {
  const f = fixture(), actor = f.room.actors['pirate-0'];
  for (const a of f.all) a.protectedUntil = 0;
  const distance = () => Math.hypot(actor.hero.x - 1920, actor.hero.y - 1536);
  const initial = distance();
  f.tick(5000);
  assert(distance() < initial - 100, 'route refresh must not send the character backwards to the same anchor');
  assert(nav.walkable(actor.hero.x, actor.hero.y));
});
test('basic attacks keep the original hit frame and credit only actual hostile damage', () => {
  const f = fixture();
  f.isolate(['pirate-0', 'marine-0', 'pirate-1']);
  const a = f.room.actors['pirate-0'], victim = f.room.actors['marine-0'], friend = f.room.actors['pirate-1'];
  a.battle.auto = true;
  a.battle.targetId = victim.id;
  a.stats.physical = a.stats.attack = 10000;
  victim.battle.hp = victim.hp = 50;
  f.tick(50);
  assert(a.battle.pending, 'the attack should wait for the authored impact timing');
  assert.equal(victim.battle.hp, 50);
  f.tick(1000);
  assert.equal(victim.battle.hp, 0);
  assert.equal(a.metrics.damageDealt, 50, 'overkill does not inflate participation');
  assert.equal(a.metrics.damageNormalized, 0.05);
  assert.equal(victim.metrics.damageReceived, 50);
  assert.equal(a.metrics.kills, 1);
  assert.equal(f.room.scores.pirate, 1);
  assert.equal(friend.battle.hp, 1000);
  assert.equal(friend.metrics.damageReceived, 0);
  assert.equal(Object.values(a.battle.hunts.areas).reduce((total, area) => total + area.kills + area.bosses, 0), 0, 'PvP must not create regional hunt kills');
  assert.equal(Object.hasOwn(a.battle.hunts.areas, 'good-valley'), false);
});
test('death waits fifteen seconds and returns to the correct base without wiping metrics', () => {
  const f = fixture();
  f.isolate(['pirate-0', 'marine-0']);
  const a = f.room.actors['pirate-0'], victim = f.room.actors['marine-0'];
  a.battle.auto = true; a.stats.physical = a.stats.attack = 10000; victim.battle.hp = victim.hp = 50;
  f.tick(1000);
  const diedAt = victim.diedAt;
  assert(Number.isFinite(diedAt));
  a.battle.auto = false;
  f.tick(diedAt + 14950);
  assert.equal(victim.battle.hp, 0);
  f.tick(diedAt + 15000);
  assert.equal(victim.battle.hp, 1000);
  const base = require('./good-valley-map-data.js').spawnForFaction('marine');
  assert(Math.hypot(victim.hero.x - base.x, victim.hero.y - base.y) < 150);
  assert.equal(victim.metrics.deaths, 1);
  assert.equal(victim.metrics.damageReceived, 50);
  assert(victim.protectedUntil > f.room.tick);
  assert(!f.C.targets(f.room, a, f.room.tick).some(t => t.id === victim.id));
});
test('original healer skill credits effective allied PvP recovery, excluding overheal', () => {
  const f = fixture({'pirate-0': 'healer'});
  f.isolate(['pirate-0', 'pirate-1', 'marine-0']);
  const healer = f.room.actors['pirate-0'], ally = f.room.actors['pirate-1'];
  ally.battle.hp = ally.hp = 500;
  ally.metrics.pvpWounds = 500;
  healer.battle.auto = true; healer.battle.autoSkills = true;
  f.tick(1000);
  assert.equal(ally.battle.hp, 1000);
  assert.equal(healer.metrics.healingDone, 500);
  assert.equal(healer.metrics.healingNormalized, 0.5);
  assert.equal(ally.metrics.pvpWounds, 0);
  f.tick(2000);
  assert.equal(healer.metrics.healingDone, 500);
});
test('potions consume finite stock and only restore score from real PvP wounds', () => {
  const f = fixture();
  f.isolate(['pirate-0']);
  const a = f.room.actors['pirate-0'];
  a.battle.hp = a.hp = 500; a.potions = 1;
  a.preferences = {autoHealthPotion: true, healthPotionPercent: 70};
  f.tick(250);
  assert.equal(a.potions, 0);
  assert.equal(a.metrics.healingDone, 0, 'an externally missing HP bar is not PvP healing');
  const consumed = a.potionsUsed;
  assert.equal(consumed, 1);
  f.tick(1000);
  assert.equal(a.potionsUsed, consumed);
  a.battle.hp = a.hp = 500; a.metrics.pvpWounds = 500; a.potions = 1;
  f.tick(4000);
  assert.equal(a.potions, 0);
  assert(a.metrics.healingDone > 0 && a.metrics.healingDone <= 500);
  assert.equal(a.metrics.healingDone, 500 - a.metrics.pvpWounds);
});
test('Mato marks survive the worker and a manual free cast consumes the shared charge', () => {
  const f = fixture(); f.isolate(['pirate-0', 'marine-0']);
  const a = f.room.actors['pirate-0'], enemy = f.room.actors['marine-0'];
  a.fruitId = 'akuma_mato_mato';
  a.battle.mobs = f.C.targets(f.room, a, 0); a.battle.targetId = enemy.id;
  assert(E.fruitCast(a.battle, '2', {...a, nav, now: 0}));
  a.battle.mobs = [];
  f.tick(1000);
  const marked = f.C.targets(f.room, a, 1000).find(t => t.id === enemy.id);
  assert.equal(globalThis.MareRankC.marked(marked, 1000), true);
  assert.equal(marked.matoCharges, 4);
  a.battle.mobs = f.C.targets(f.room, a, 1000);
  const before = structuredClone(a.battle.mobs), energy = a.battle.energy;
  assert(E.fruitCast(a.battle, '1', {...a, nav, now: 1000}));
  assert.equal(a.battle.energy, energy);
  f.C.persistTargetEffects(f.room, a.battle.mobs, before, 1000);
  a.battle.mobs = [];
  assert.equal(f.C.targets(f.room, a, 1000).find(t => t.id === enemy.id).matoCharges, 3);
});
test('Armament state crosses the player impact boundary and bypasses Logia reduction', () => {
  for (const [armament, expectedHP] of [[false, 930], [true, 900]]) {
    const f = fixture(); f.isolate(['pirate-0', 'marine-0']);
    const a = f.room.actors['pirate-0'], defender = f.room.actors['marine-0'];
    defender.fruitId = 'akuma_mera_mera';
    a.battle.hakiRuntime.active = armament ? 'armament' : null;
    const source = f.C.targets(f.room, defender, 0).find(t => t.id === a.id);
    assert.equal(source.hasHaki, armament);
    E.step(defender.battle, {...defender, nav, dt: 0, now: 0, rng: () => 0.5,
      shared: {actorId: defender.id, owns: () => false}, pvp: {hit() {}, impacts: [{source, amount: 100, physical: true}]}});
    assert.equal(defender.battle.hp, expectedHP);
  }
});
test('starting an offensive action ends spawn protection before its impact', () => {
  const f = fixture(); f.isolate(['pirate-0', 'marine-0']);
  const a = f.room.actors['pirate-0'], victim = f.room.actors['marine-0'];
  a.protectedUntil = 5000; a.battle.auto = true; a.battle.targetId = victim.id;
  f.tick(50);
  assert(a.battle.pending);
  assert.equal(a.protectedUntil, 0);
  assert.equal(victim.battle.hp, 1000, 'losing protection does not bypass the hit frame');
});
test('periodic talent, ultimate and fruit damage advance once and credit only their owner', () => {
  const f = fixture(); f.isolate(['pirate-0', 'pirate-1', 'marine-0']);
  const attacker = f.room.actors['pirate-0'], bystander = f.room.actors['pirate-1'], victim = f.room.actors['marine-0'];
  attacker.fruitId = bystander.fruitId = 'akuma_mato_mato';
  const sourceId = attacker.id;
  Object.assign(victim.control, {
    talentPoison: {power: 25, remaining: 4, clock: 0, sourceId},
    clonePoison: {power: 10, remaining: 4, clock: 0, sourceId},
    ultimateBurn: {power: 15, remaining: 4, clock: 0, sourceId},
    wolfBleed: {started: 0, nextTick: 1, attack: 100, sourceId},
  });
  f.tick(1000);
  assert.equal(victim.battle.hp, 984, 'PvP scales each tick once: floor(25/4) poison + floor(10/4) clone + floor(15/4) burn + 20/4 bleed');
  assert.equal(attacker.metrics.damageDealt, 16);
  assert.equal(bystander.metrics.damageDealt, 0, 'observers must not tick or claim another player\'s damage');
  assert.equal(victim.metrics.damageReceived, 16);
  assert.equal(victim.control.wolfBleed.nextTick, 2);
  for (const key of ['talentPoison', 'clonePoison', 'ultimateBurn']) {
    assert(Math.abs(victim.control[key].remaining - 3) < 1e-9);
    assert(Math.abs(victim.control[key].clock) < 1e-9);
    assert.equal(victim.control[key].sourceId, sourceId);
  }
});
test('a real poison strike records its caster and survives the persisted room snapshot', () => {
  const f = fixture({'pirate-0': 'rogue'}); f.isolate(['pirate-0', 'marine-0', 'pirate-1']);
  const attacker = f.room.actors['pirate-0'], victim = f.room.actors['marine-0'];
  attacker.build = {nodes: {'rogue-0-0': 5, 'rogue-0-1': 5}, keystone: 'poison', ultimate: null};
  attacker.battle.pending = {targetId: victim.id, remaining: 0};
  f.tick(50);
  assert.equal(victim.control.talentPoison.sourceId, attacker.id);
  const dealt = attacker.metrics.damageDealt;
  f.room.actors = JSON.parse(JSON.stringify(f.room.actors));
  f.tick(1050);
  assert(f.room.actors[attacker.id].metrics.damageDealt > dealt);
  assert.equal(f.room.actors['pirate-1'].metrics.damageDealt, 0);
  assert.equal(f.room.actors[victim.id].control.talentPoison.sourceId, attacker.id);
});

test('persisted God Valley actors resume the audited live revision without losing wounds, metrics or potions', () => {
  const f = fixture(); f.isolate(['pirate-0', 'marine-0']);
  const actor = f.room.actors['pirate-0'];
  actor.battle.rulesHash = '7c488c5157959ffdfa0aec67e9c3ed8bc8512f947c123b15033fde6f17092d24';
  actor.hp = actor.battle.hp = 123; actor.energy = actor.battle.energy = 47;
  actor.battle.cooldowns = [2, 4]; actor.metrics.damageDealt = 100; actor.potions = 3;
  const before = structuredClone(actor);
  f.C.step(f.room, f.room.tick, () => true, {nav, rng: () => 0.5});
  assert.deepEqual(actor, {...before, battle: {...before.battle, rulesHash: E.rulesHash}});
  assert.doesNotThrow(() => f.tick(50));
  actor.battle.rulesHash = 'unknown';
  assert.throws(() => f.tick(100), /battle_rules_changed/);
});
