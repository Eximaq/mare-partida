#!/usr/bin/env node
'use strict';
// Offline measurements around the real world/Coliseu engines. No saves are loaded.
const fs = require('node:fs');
const path = require('node:path');
const {parseArgs: nodeParseArgs} = require('node:util');
const fixtures = require('./class-balance/fixtures.cjs');
const pve = require('./class-balance/pve.cjs');
const pvp = require('./class-balance/pvp.cjs');
const catalog = require('../character-catalog.js');
const atlas = require('../archipelago.js');
const {group, summarizePve} = require('./class-balance/statistics.cjs');

const help = `Usage: node tools/class-balance-benchmark.cjs --output /tmp/balance.json [options]
  --mode pve|pvp|all       Default: pve; both modes use the actual game engine
  --levels 20,40,80,120    Default: 40; character level stays frozen
  --gear-levels match     match, one level for all, or one level per character level
  --classes sword,...     Default: all seven classes
  --gear-seeds name,...   Default: kaizoku-lv40-v1; independent legal item rolls
  --potential 50          Item potential, no pearls; default: 50
  --plus 0                Refinement 0..${fixtures.maxPlus}; real forge upgrades, conditioned success
  --attributes-mode profile|uniform|none  Default: official class profile
  --areas latest          PvE only; latest unlocked map per level, or area IDs
  --seconds 30            PvE seconds per run (includes travel/respawn)
  --seeds 1               PvE seeds per class/map/loadout
  --seed-base 914700      PvE seed i = base + i * 7919
  --potions true|false    PvE consumables; default: true (40% HP / 30% mana)
  --repetitions 1         PvP repetitions per pair AND per starting side
  --mirrors 0             PvP mirror repetitions per class AND per starting side
  --pvp-seed-base 914700  Independent PvP hash domain (pair/level/gear/side/repetition)
  --pvp-gear-seeds names  Optional separate gear rolls for PvP
  --output path.json     Required; results are never written by default
  --help                 Show this message
Only controlled solo hunts and Coliseu 1v1 are measured; no fruit, Haki or talents.
Gear has 11 slots (10 rare and the catalog's uncommon necklace). No level-up/wear.
`;

function parseArgs(args) {
  const names = ['mode', 'levels', 'gear-levels', 'classes', 'gear-seeds', 'potential', 'plus',
    'attributes-mode', 'areas', 'seconds', 'seeds', 'seed-base', 'potions',
    'repetitions', 'mirrors', 'pvp-seed-base', 'pvp-gear-seeds', 'output'];
  const {values: v} = nodeParseArgs({args, options: {
    ...Object.fromEntries(names.map(name => [name, {type: 'string'}])), help: {type: 'boolean'},
  }, strict: true, allowPositionals: false});
  if (v.help) return {help: true};
  if (!v.output?.trim()) throw Error('--output is required (use --help for the measurement options)');
  const list = (value, name) => {
    const result = value.split(',').map(s => s.trim());
    if (result.some(s => !s) || new Set(result).size !== result.length) throw Error(`Invalid ${name} list`);
    return result;
  };
  const integer = (value, name, min = 1) => {
    const n = Number(value);
    if (!Number.isSafeInteger(n) || n < min) throw Error(`${name} must be an integer >= ${min}`);
    return n;
  };
  const mode = v.mode ?? 'pve';
  if (!['pve', 'pvp', 'all'].includes(mode)) throw Error('Invalid --mode');
  const levels = list(v.levels ?? '40', '--levels').map(n => integer(n, '--levels'));
  const gear = v['gear-levels'] ?? 'match';
  const gearLevels = gear === 'match' ? levels : list(gear, '--gear-levels').map(n => integer(n, '--gear-levels'));
  if (gearLevels.length !== 1 && gearLevels.length !== levels.length) throw Error('Provide one gear level or one per character level');
  const loadouts = levels.map((level, i) => ({level, equipmentLevel: gearLevels.length === 1 ? gearLevels[0] : gearLevels[i]}));
  if (loadouts.some(row => row.equipmentLevel > row.level)) throw Error('Equipment cannot exceed the character level');
  const classes = list(v.classes ?? fixtures.classIds.join(','), '--classes');
  if (classes.some(id => !fixtures.classIds.includes(id))) throw Error('Unknown class ID');
  if (mode !== 'pve' && classes.length < 2 && Number(v.mirrors ?? 0) === 0) throw Error('PvP requires two classes or mirrors');
  const areas = v.areas === undefined || v.areas === 'latest' ? 'latest' : list(v.areas, '--areas');
  if (mode !== 'pvp') for (const {level} of loadouts) {
    for (const area of areas === 'latest' ? [catalog.latestHuntMap(level)?.area] : areas) {
      const island = atlas.byArea(area);
      if (!island || !atlas.canTravel(island.id, level)) throw Error(`Area ${area} is not unlocked at level ${level}`);
    }
  }
  const attributesMode = v['attributes-mode'] ?? 'profile';
  if (!['profile', 'uniform', 'none'].includes(attributesMode)) throw Error('Invalid --attributes-mode');
  const seconds = Number(v.seconds ?? 30);
  if (!Number.isFinite(seconds) || seconds <= 0) throw Error('--seconds must be positive');
  const potential = integer(v.potential ?? 50, '--potential', 0);
  if (potential > 100) throw Error('--potential must be between 0 and 100');
  const plus = integer(v.plus ?? 0, '--plus', 0);
  if (plus > fixtures.maxPlus) throw Error(`--plus must be between 0 and ${fixtures.maxPlus}`);
  if (v.potions !== undefined && !['true', 'false'].includes(v.potions)) throw Error('--potions must be true or false');
  const gearSeeds = list(v['gear-seeds'] ?? fixtures.config.gearSeed, '--gear-seeds');
  return {mode, loadouts, classes, areas, seconds, potential, plus, attributesMode, gearSeeds,
    pvpGearSeeds: v['pvp-gear-seeds'] ? list(v['pvp-gear-seeds'], '--pvp-gear-seeds') : gearSeeds,
    potions: v.potions !== 'false', seeds: integer(v.seeds ?? 1, '--seeds'),
    repetitions: integer(v.repetitions ?? 1, '--repetitions'), mirrors: integer(v.mirrors ?? 0, '--mirrors', 0),
    seedBase: integer(v['seed-base'] ?? 914700, '--seed-base', 0),
    pvpSeedBase: integer(v['pvp-seed-base'] ?? 914700, '--pvp-seed-base', 0),
    output: path.resolve(v.output)};
}

function sourceInfo() {
  const {execFileSync} = require('node:child_process');
  const {createHash} = require('node:crypto');
  const root = path.resolve(__dirname, '..');
  const hash = files => createHash('sha256').update(files.map(file => file + '\0' +
    fs.readFileSync(path.join(root, file), 'utf8').replaceAll('\r\n', '\n')).join('\0')).digest('hex');
  let commit = null, dirty = null;
  try {
    commit = execFileSync('git', ['rev-parse', 'HEAD'], {cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']}).trim();
    dirty = !!execFileSync('git', ['status', '--porcelain'], {cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']}).trim();
  } catch { /* Extracted source trees can still be identified by their hashes. */ }
  return {commit, dirty, engineRulesHash: require('../world-battle.cjs').rulesHash,
    worldRulesHash: require('../world-catalog.cjs').load().rulesHash,
    pvpAdapterHash: hash(['coliseu-combat.cjs', 'coliseu-rules.js', 'kingdom-war-combat.cjs']),
    benchmarkHash: hash(['tools/class-balance-benchmark.cjs', ...[
      'fixtures.cjs', 'pve.cjs', 'pvp.cjs', 'statistics.cjs', 'student-t-95.json',
    ].map(file => 'tools/class-balance/' + file)])};
}

function summarizePvp(rows) {
  return group(rows, ['level', 'equipmentLevel', 'gearSeed']).map(({key, rows}) => ({
    ...key, fights: rows.length, ...pvp.summarize(rows),
  }));
}

function runBenchmark(options, progress = () => {}) {
  const pveRows = [], pvpRows = [], started = performance.now();
  const source = sourceInfo();
  const loadouts = [];
  for (const row of options.loadouts) {
    const equipmentOptions = {...row, attributesMode: options.attributesMode, potential: options.potential, plus: options.plus ?? 0};
    for (const gearSeed of new Set([...options.gearSeeds, ...options.pvpGearSeeds])) {
      for (const classId of options.classes) {
        const f = fixtures.fighter(classId, classId, {...equipmentOptions, gearSeed});
        loadouts.push({classId, name: f.name, ...row, gearSeed, allocated: f.allocated,
          stats: f.stats, equipment: fixtures.describeEquipment(f), metadata: f.metadata});
      }
    }
    if (options.mode !== 'pvp') {
      const areas = options.areas === 'latest' ? [catalog.latestHuntMap(row.level).area] : options.areas;
      for (const gearSeed of options.gearSeeds) for (const area of areas) for (const classId of options.classes) {
        for (let rep = 0; rep < options.seeds; rep++) {
          pveRows.push(pve.run(classId, {area, seconds: options.seconds, potions: options.potions,
            seed: options.seedBase + rep * 7919, fixtureOptions: {...equipmentOptions, gearSeed}}));
          progress({mode: 'pve', completed: pveRows.length, classId, level: row.level, area});
        }
      }
    }
    if (options.mode !== 'pve') {
      for (const gearSeed of options.pvpGearSeeds) for (let i = 0; i < options.classes.length; i++) {
        for (let j = i; j < options.classes.length; j++) {
          const repetitions = i === j ? options.mirrors : options.repetitions;
          for (let rep = 0; rep < repetitions; rep++) for (const side of [0, 1]) {
            pvpRows.push(pvp.measure({...equipmentOptions, classA: options.classes[i], classB: options.classes[j],
              gearSeed, rep, side, seedBase: options.pvpSeedBase}));
            progress({mode: 'pvp', completed: pvpRows.length, level: row.level});
          }
        }
      }
    }
  }
  return {schemaVersion: 1, source, options, loadouts,
    methodology: {levelFrozen: true, equipmentDurability: 'full, wear excluded',
      controlledBonuses: 'No fruits, Haki, talents, crew, collection, territory, VIP or quest rewards',
      fixtureDefaults: fixtures.getConfig(),
      refinement: {plus: options.plus ?? 0, maxPlus: fixtures.maxPlus,
        method: 'Forge.execute upgrades, conditioned success (RNG 0); actual costs paid, original item rolls preserved',
        acquisitionCostEstimate: false},
      pve: {engine: 'world-battle.cjs step', elapsedSeconds: options.seconds, outerStepSeconds: .25,
        engineSubstepSeconds: .05, travelAndRespawnIncluded: true,
        ttk: 'First offensive action to death; excludes approach and may overlap for area attacks',
        seedsPerClassMapLoadout: options.seeds, seedFormula: 'seedBase + i * 7919',
        combatRng: 'Mulberry32', patrolRng: 'Mulberry32(seed xor 0xA87C31F9)',
        stock: '100000 HP and mana potions per run',
        potions: options.potions, healthPotionPercent: 40, manaPotionPercent: 30,
        potionRules: require('../item-catalog.js').potionRules,
        monsterRespawnMs: require('../monster-behavior.js').RESPAWN_MS,
        ci95: 'Two-sided Student t, df=n-1 (conservative df=199 when n>200); null for n<2'},
      pvp: {engine: 'coliseu-combat.cjs simulate', potions: false,
        durationLimitMs: require('../coliseu-rules.js').policy.durationMs,
        repetitionsPerPairPerSide: options.repetitions, mirrorsPerClassPerSide: options.mirrors,
        seedFormula: 'FNV1a(class-balance-pvp-v1, pvpSeedBase, level, gear, pair, repetition, side) + LCG1664525/1013904223',
        ci95: 'Wilson intervals for wins; draws shown separately; score=(wins+0.5*draws)/n',
        scope: 'Frozen maxHP, no self-damage; effective healing inferred from HP conservation'}},
    pve: {summary: summarizePve(pveRows), rows: pveRows},
    pvp: {summary: summarizePvp(pvpRows), rows: pvpRows},
    wallSeconds: (performance.now() - started) / 1000};
}

module.exports = {parseArgs, help, fighter: fixtures.fighter, classIds: fixtures.classIds,
  runPve: pve.run, runPvp: pvp.measure, runBenchmark, summarizePve, summarizePvp};

if (require.main === module) {
  try {
    const options = parseArgs(process.argv.slice(2));
    if (options.help) process.stdout.write(help);
    else {
      let lastProgress = performance.now();
      const result = runBenchmark(options, row => {
        if (performance.now() - lastProgress < 10000) return;
        lastProgress = performance.now();
        process.stderr.write(JSON.stringify({event: 'progress', ...row}) + '\n');
      });
      fs.mkdirSync(path.dirname(options.output), {recursive: true});
      fs.writeFileSync(options.output, JSON.stringify(result, null, 2) + '\n');
      process.stdout.write(JSON.stringify({output: options.output, pveRuns: result.pve.rows.length,
        pvpFights: result.pvp.rows.length, wallSeconds: result.wallSeconds}) + '\n');
    }
  } catch (error) {
    process.stderr.write(error.message + '\n');
    process.exitCode = 1;
  }
}
