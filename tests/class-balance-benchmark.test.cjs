'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const entry = path.join(__dirname, '../tools/class-balance-benchmark.cjs');
const B = fs.existsSync(entry) ? require(entry) : {};

// These tests protect the measurement contract, not any chosen balance value.
// A missing/ignored CLI option could silently compare different loadouts.
test('benchmark CLI separates PvE seeds from PvP repetitions and pairs relative gear levels', () => {
  assert.equal(typeof B.parseArgs, 'function', 'benchmark argument parser is available');
  const options = B.parseArgs(['--mode', 'all', '--levels', '20,40,80,120',
    '--gear-levels', 'match', '--seeds', '3', '--repetitions', '5', '--mirrors', '2',
    '--seed-base', '17', '--pvp-seed-base', '29', '--gear-seeds', 'control,second',
    '--output', '/tmp/class-balance-test.json']);
  assert.deepEqual(options.loadouts, [
    {level: 20, equipmentLevel: 20}, {level: 40, equipmentLevel: 40},
    {level: 80, equipmentLevel: 80}, {level: 120, equipmentLevel: 120},
  ]);
  assert.equal(options.seeds, 3);
  assert.equal(options.repetitions, 5);
  assert.equal(options.mirrors, 2);
  assert.equal(options.seedBase, 17);
  assert.equal(options.pvpSeedBase, 29);
  assert.deepEqual(options.gearSeeds, ['control', 'second']);
});

// Silently accepting an unknown flag, zero sample, fractional level, locked map
// or equipment above the character level makes a benchmark invalid.
test('benchmark rejects invalid scenarios before running combat or writing files', () => {
  assert.equal(typeof B.parseArgs, 'function');
  for (const args of [[], ['--seeds', '0'], ['--levels', '20.5'], ['--classes', 'missing'],
    ['--levels', '20', '--gear-levels', '40'], ['--levels', '20', '--areas', 'alabasta'],
    ['--levels', '20,40', '--gear-levels', '10,20,30'], ['--mode', 'duel'],
    ['--repetitions', '0'], ['--seconds', '0'], ['--unknown', '1']]) {
    assert.throws(() => B.parseArgs(args.length ? [...args, '--output', '/tmp/unused.json'] : args));
  }
});

// Reusing the level-40 fixture or sharing a mutable template across runs would
// break the point budgets, equipment levels, or next caller's loadout.
test('controlled fixtures use the official budgets and full legal gear for each requested level', () => {
  assert.equal(typeof B.fighter, 'function');
  for (const [level, points] of [[20, 95], [40, 195], [80, 395], [120, 595]]) {
    const f = B.fighter('healer', 'first', {level, equipmentLevel: level});
    assert.equal(f.level, level);
    assert.equal(f.metadata.usedPoints, points);
    const items = Object.values(f.equipment).filter(Boolean);
    assert.equal(items.length, 11);
    assert.ok(items.every(item => item.level === level && item.plus === 0));
    assert.equal(items.filter(item => item.rarity === 'rare').length, 10);
    f.stats.maxHP = 0;
    f.equipment.weapon.level = 999;
    const fresh = B.fighter('healer', 'second', {level, equipmentLevel: level});
    assert.ok(fresh.stats.maxHP > 0);
    assert.equal(fresh.equipment.weapon.level, level);
  }
});

// A requested refinement must be legal and visible in both the CLI and fixtures;
// silently falling back to +0 would invalidate a gear sensitivity comparison.
test('benchmark accepts legal refinement levels and rejects invalid values before combat', () => {
  const Forge = require('../forge-system.js');
  assert.equal(B.parseArgs(['--output', '/tmp/unused.json']).plus, 0);
  for (const plus of [0, 3, Forge.refinement.max]) {
    assert.equal(B.parseArgs(['--plus', String(plus), '--output', '/tmp/unused.json']).plus, plus);
    assert.equal(B.fighter('sword', 'test', {plus}).equipment.weapon.plus, plus);
  }
  for (const plus of [-1, 1.5, Forge.refinement.max + 1]) {
    assert.throws(() => B.parseArgs(['--plus', String(plus), '--output', '/tmp/unused.json']));
    assert.throws(() => B.fighter('sword', 'test', {plus}));
  }
});

// Refining a chosen item cannot reroll its quality lines or change its identity.
// The authoritative forge transition supplies the expected +3 equipment, so the
// benchmark cannot invent a separate stat growth formula.
test('plus three fixtures match real forge upgrades and preserve the original item rolls', () => {
  const Forge = require('../forge-system.js');
  const defs = require('../item-catalog.js').create({forge: Forge,
    prison: require('../prison-system.js'), haki: require('../haki-system.js'),
    akuma: require('../akuma-system.js'), hakiProgression: require('../haki-progression.js')}).items;
  for (const classId of B.classIds) {
    const base = B.fighter(classId, classId, {potential: 50});
    const refined = B.fighter(classId, classId, {potential: 50, plus: 3});
    assert.deepEqual(B.fighter(classId, classId, {potential: 50, plus: 0}), base);
    for (const [slot, item] of Object.entries(base.equipment).filter(([, item]) => item)) {
      let state = {inventory: [item], equipment: {}, forgeSeq: 0, gold: 1e8, materials: 1e8};
      for (let step = 0; step < 3; step++) {
        const result = Forge.execute(state, {type: 'upgrade', itemId: item.id,
          expectedSeq: state.forgeSeq}, defs, () => 0, 0);
        assert.equal(result.ok, true, result.message);
        assert.equal(result.result.success, true);
        state = result.state;
      }
      assert.deepEqual(refined.equipment[slot], state.inventory[0]);
      assert.deepEqual(refined.equipment[slot].extras, item.extras);
      assert.deepEqual(refined.equipment[slot].generation, item.generation);
      assert.equal(refined.equipment[slot].potential, item.potential);
      assert.equal(Forge.durabilityOf(refined.equipment[slot]), Forge.maxDurability);
    }
    assert.ok(refined.stats.attack > base.stats.attack);
    assert.ok(refined.stats.maxHP > base.stats.maxHP);
    assert.deepEqual(refined.allocated, base.allocated);
    assert.deepEqual(B.fighter(classId, classId), base, 'refining must not contaminate the +0 template');
  }
});

// A global patrol RNG left unseeded or not restored would contaminate repeats.
// Counting only engaged time would inflate the published rate.
test('PvE measures elapsed time, restores randomness and repeats the real seeded encounter', () => {
  assert.equal(typeof B.runPve, 'function');
  const originalRandom = Math.random;
  const options = {area: 'alabasta', seconds: 30, seed: 31513,
    fixtureOptions: {level: 40, equipmentLevel: 40}};
  const a = B.runPve('rogue', options);
  assert.equal(Math.random, originalRandom);
  const b = B.runPve('rogue', options);
  assert.deepEqual(a, b);
  assert.equal(a.level, 40);
  assert.equal(a.seconds, 30);
  assert.ok(a.kills > 0 && a.xp > 0);
  assert.equal(a.killsPerMinute, a.kills * 2);
  assert.equal(a.xpPerMinute, a.xp * 2);
  assert.ok(a.travelDistance > 0 && a.eventsCount > 0);
  assert.ok(a.combatTtk > 0 && a.combatTtk < a.seconds);
});

// The harness must not change the authored Coliseu inputs, duration, AI or RNG.
test('PvP measurement keeps the full real Coliseu replay and accounts for damage without consumables', () => {
  assert.equal(typeof B.runPvp, 'function');
  const job = {classA: 'sword', classB: 'gunner', level: 20, equipmentLevel: 20,
    seed: 12345, side: 0, gearSeed: 'control'};
  const {result, replay, inputs} = B.runPvp(job, {retainReplay: true});
  const before = structuredClone(inputs);
  const C = require('../coliseu-combat.cjs');
  let state = 12345;
  const raw = C.simulate('challenger', 'defender', inputs, {startedAt: 1796860800000,
    rng: () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296)});
  assert.deepEqual(replay, raw);
  assert.deepEqual(inputs, before);
  assert.ok(result.durationMs > 0 && result.durationMs <= 90000);
  assert.ok(result.a.effectiveDamage > 0 && result.b.effectiveDamage > 0);
  assert.equal(result.a.effectiveDamage, result.b.receivedDamage);
  assert.equal(result.b.effectiveDamage, result.a.receivedDamage);
  assert.ok(replay.frames.every(frame => frame.events.every(event => !/potion/i.test(event.type))));
});

// Two runs cannot justify the same narrow interval as a large normal sample.
test('small-sample PvE intervals use Student t and leave missing observations null', () => {
  assert.equal(typeof B.summarizePve, 'function');
  const rows = [0, 2].map(xpPerMinute => ({classId: 'sword', name: 'Sword',
    level: 40, equipmentLevel: 40, area: 'alabasta', gearSeed: 'control', xpPerMinute}));
  const [summary] = B.summarizePve(rows);
  assert.equal(summary.xpPerMinute.mean, 1);
  assert.ok(Math.abs(summary.xpPerMinute.ci95 - 12.7062047364) < 1e-8);
  assert.equal(summary.combatTtk.mean, null);
  assert.equal(summary.combatTtk.ci95, null);
});

// The public command must actually execute both modes, emit both starting sides,
// and write just the selected output (no scratch imports or replay dump required).
test('CLI writes a portable report with the requested sample counts and both duel sides', () => {
  const os = require('node:os');
  const {spawnSync} = require('node:child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'class-balance-'));
  try {
    const output = path.join(dir, 'nested', 'result.json');
    const child = spawnSync(process.execPath, [entry, '--mode', 'all', '--classes', 'sword,gunner',
      '--levels', '20', '--plus', '3', '--seconds', '0.5', '--seeds', '2', '--repetitions', '1',
      '--mirrors', '0', '--output', output], {encoding: 'utf8', cwd: dir});
    assert.equal(child.status, 0, child.stderr);
    assert.ok(fs.existsSync(output), 'the command writes the requested result');
    const result = JSON.parse(fs.readFileSync(output, 'utf8'));
    assert.equal(result.pve.rows.length, 4);
    assert.equal(result.pvp.rows.length, 2);
    assert.equal(result.options.plus, 3);
    assert.ok(result.loadouts.every(row => row.equipment.every(item => item.plus === 3)));
    assert.deepEqual(result.pvp.rows.map(row => row.side).sort(), [0, 1]);
    assert.ok(result.pve.rows.every(row => row.level === 20 && row.equipmentLevel === 20));
    assert.ok(result.pvp.rows.every(row => row.level === 20 && row.equipmentLevel === 20));
    assert.equal(result.methodology.levelFrozen, true);
    assert.ok(result.source.engineRulesHash.length === 64);
    assert.equal(result.pve.summary.length, 2);
    assert.equal(result.pvp.summary.length, 1);
  } finally {
    fs.rmSync(dir, {recursive: true, force: true});
  }
});

// A caller may select classes in either order; that cannot drop a duel from the
// pair table or swap which class won.
test('PvP pair summary preserves results when selected classes use the reverse order', () => {
  const metrics = {effectiveDamage: 10, receivedDamage: 10, effectiveHealing: 0,
    endingHpPct: 50, basicAttacks: 1, casts: [0, 0], misses: 0, firstDamageMs: 500, manaEmptyFrames: 0};
  const [summary] = B.summarizePvp([{level: 40, equipmentLevel: 40, gearSeed: 'control',
    classA: 'gunner', classB: 'sword', resultA: 'win', winnerSide: 'challenger',
    drawKind: null, durationMs: 1000, a: metrics, b: metrics}]);
  assert.equal(summary.pairs.length, 1);
  assert.equal(summary.pairs[0].a, 'sword');
  assert.equal(summary.pairs[0].aSummary.losses, 1);
  assert.equal(summary.pairs[0].bSummary.wins, 1);
});

// A gear seed is data, including the string "default". A legacy alias in one
// mode must not give the two modes different equipment for the same input.
test('PvP passes every requested gear seed unchanged to the common fixture builder', () => {
  const {inputs} = B.runPvp({classA: 'sword', classB: 'gunner', level: 20,
    equipmentLevel: 20, gearSeed: 'default', plus: 3, seed: 73}, {retainReplay: true});
  const expected = B.fighter('sword', 'challenger', {level: 20, equipmentLevel: 20, gearSeed: 'default', plus: 3});
  assert.deepEqual(inputs.challenger, expected);
  assert.equal(inputs.challenger.equipment.weapon.plus, 3);
  assert.equal(inputs.defender.equipment.weapon.plus, 3);
});
