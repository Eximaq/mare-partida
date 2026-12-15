'use strict';
// Controlled benchmark inputs derived only by the public game systems. No combat formulas.
const path = require('node:path');
const assert = require('node:assert/strict');
const SOURCE_ROOT = path.resolve(__dirname, '../..');
const req = name => require(path.join(SOURCE_ROOT, name));
const Characters = req('character-system.js');
const Attributes = req('attribute-rules.js');
const CharacterCatalog = req('character-catalog.js');
const Forge = req('forge-system.js');
const Akuma = req('akuma-system.js');
const AkumaPassives = req('akuma-passives.js');
const Haki = req('haki-system.js');
const Items = req('item-catalog.js').create({
  forge: Forge,
  prison: req('prison-system.js'),
  haki: Haki,
  akuma: Akuma,
  hakiProgression: req('haki-progression.js'),
});
const catalog = CharacterCatalog.create({characters: Characters});
const classIds = Object.freeze(['sword', 'brawler', 'gunner', 'rogue', 'cyborg', 'strategist', 'healer']);
const weapons = Object.freeze({sword: 0, brawler: 2, gunner: 4, rogue: 12, cyborg: 14, strategist: 16, healer: 31});
const sharedItems = Object.freeze({head: 19, necklace: 20, coat: 130, legs: 22, boots: 9, cloak: 24, gloves: 138, ring: 28, belt: 30, charm: 11});
const config = Object.freeze({
  level: 40, equipmentLevel: 40, potential: 50, plus: 0,
  gearSeed: 'kaizoku-lv40-v1', factionId: 'pirate', hierarchyTier: 1,
  attributesMode: 'profile', talents: 'none', fruit: null, pearls: false,
  equipmentSlots: 11, rareItems: 10, uncommonItems: 1,
  healthPotionPercent: 40, manaPotionPercent: 30, healThreshold: 0.6,
  notes: [
    'Armas básicas de todas as classes promovidas a raro pela família basic da fusão real.',
    'Colar das Marés permanece incomum: não existe colar raro nativo nem base comum para fusão.',
    'Proteções e acessórios iguais entre classes; uma peça Corsário e uma Peregrino não ativam conjuntos.',
    'Todos os itens gerados pelo gerador real, potencial 50, +0, durabilidade cheia e sem pérolas.',
    'Extras mantêm os pesos de classe do gerador real. gearSeed permite repetir com outros sorteios legais.',
    'Hierarquia inicial 1 igual para todos: bônus obrigatório de 1% aplicado pela função real finalize.',
    'Não há fruta, Haki desbloqueado, talentos, coleção de espadas, compêndio, tripulação ou território.',
  ],
});

function rng(text) {
  let state = 2166136261;
  for (const c of String(text)) state = Math.imul(state ^ c.charCodeAt(0), 16777619);
  return () => {state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296;};
}

function refine(item, plus) {
  if (plus === 0) return item;
  // Compare obtained equipment, not acquisition luck/cost: condition each real
  // upgrade on success, while paying the actual quoted resources. Item rolls
  // use a separate RNG and are never regenerated during refinement.
  const budget = Array.from({length: plus}, (_, step) => Forge.upgradeCost({...item, plus: step}))
    .reduce((sum, cost) => ({gold: sum.gold + cost.gold, materials: sum.materials + cost.materials}),
      {gold: 0, materials: 0});
  let state = {...budget, inventory: [item], equipment: {}, forgeSeq: 0};
  for (let step = 0; step < plus; step++) {
    const result = Forge.execute(state, {type: 'upgrade', itemId: item.id,
      expectedSeq: state.forgeSeq}, Items.items, () => 0, 0);
    assert.equal(result.ok, true, result.message);
    assert.equal(result.result.success, true);
    assert.equal(result.result.after, step + 1);
    state = result.state;
  }
  assert.equal(state.gold, 0);
  assert.equal(state.materials, 0);
  return state.inventory[0];
}

function generate(def, slot, options, weapon = false) {
  const definition = Items.items[def];
  const rarity = weapon ? 'rare' : definition.rarity;
  const item = Forge.generateItem({
    id: `benchmark-${slot}`, def, level: options.equipmentLevel, rarity,
    plus: 0, locked: false, obtainedAt: 0, origin: weapon ? 'Fusão de equipamentos' : 'Catálogo controlado',
    extras: [],
  }, Items.items, rng(`${options.gearSeed}:${slot}`), {
    potential: options.potential,
    ...(weapon ? {family: 'basic', nativeRarity: 'common', source: 'fusion'} : {source: 'catalog'}),
  });
  assert.equal(item.rarity, rarity);
  assert.equal(item.potential, options.potential);
  assert.equal(item.plus, 0);
  assert.equal(item.level, options.equipmentLevel);
  assert.equal(Forge.durabilityOf(item), Forge.maxDurability);
  assert.equal(item.extras.reduce((sum, e) => sum + e.points, 0), item.generation.extraBudget);
  return refine(item, options.plus);
}

function legalFusion(classId, def, level) {
  const inventory = Array.from({length: Forge.equipmentFusionCount}, (_, i) => ({
    id: `fusion-${i}`, def, rarity: 'uncommon', level, plus: 0, locked: false, sockets: [],
  }));
  const result = Forge.equipmentFusion({classId, inventory}, inventory.map(i => i.id), 'weapon', Items.items);
  assert.equal(result.error, undefined);
  assert.ok(result.pool.includes(def));
  assert.equal(result.target, 'rare');
  assert.equal(result.level, level);
}

function equipmentFor(classId, options) {
  legalFusion(classId, weapons[classId], options.equipmentLevel);
  const equipment = Object.fromEntries(Object.entries(sharedItems).map(([slot, def]) => [slot, generate(def, slot, options)]));
  equipment.weapon = generate(weapons[classId], 'weapon', options, true);
  equipment.akuma_no_mi = null;
  equipment.visual_completo = null;
  assert.equal(Object.values(equipment).filter(Boolean).length, 11);
  assert.deepEqual(req('equipment-sets.js').aggregate(equipment, Items.items), {});
  return equipment;
}

const templates = new Map();
function fighter(classId, id = classId, options = {}) {
  assert.ok(classIds.includes(classId), `Unknown class ${classId}`);
  const opt = {...config, ...options};
  if (options.level !== undefined && options.equipmentLevel === undefined) opt.equipmentLevel = opt.level;
  assert.ok(Number.isSafeInteger(opt.level) && opt.level >= 1, 'Character level must be a positive integer');
  assert.ok(Number.isSafeInteger(opt.equipmentLevel) && opt.equipmentLevel >= 1 && opt.equipmentLevel <= opt.level, 'Equipment level must fit the character');
  assert.ok(Number.isSafeInteger(opt.plus) && opt.plus >= 0 && opt.plus <= Forge.refinement.max, `Refinement must be an integer from 0 to ${Forge.refinement.max}`);
  assert.ok(['profile', 'none', 'uniform'].includes(opt.attributesMode), 'Invalid attribute profile');
  const key = JSON.stringify([classId, opt]);
  if (!templates.has(key)) {
    const budget = Characters.earned(opt.level);
    const allocated = opt.allocated ?? (opt.attributesMode === 'none'
      ? Attributes.empty()
      : opt.attributesMode === 'uniform'
        ? Object.fromEntries(Attributes.keys.map(k => [k, budget / Attributes.keys.length]))
        : Attributes.distribute(budget, classId).allocation);
    for (const value of Object.values(allocated)) assert.ok(Number.isInteger(value) && value >= 0);
    assert.ok(Characters.spent(allocated) <= budget);
    const equipment = equipmentFor(classId, opt);
    const gear = Akuma.applyGear(Forge.aggregate(equipment, Items.items), null, Items.items);
    gear.akumaRegistered = 0;
    // This is the same public-function pipeline used by deriveOriginalFighter in
    // apps/game-server/src/gameplay/character.ts, without DB/shared-schema imports.
    const baseStats = Characters.derive({classId, level: opt.level, attributes: allocated},
      catalog.classes[classId], catalog.factions[opt.factionId], gear, {legacyCadence: false, crewVitality: 0});
    const build = opt.build ?? {nodes: {}, keystone: null, ultimate: null};
    const withTalents = Object.values(build.nodes).some(Number) || build.keystone || build.ultimate
      ? req('talent-system.js').applyStats(baseStats, {classId, talentBuilds: {[classId]: build}})
      : baseStats;
    const haki = Haki.migrate({}).haki;
    const withHaki = Haki.stats(withTalents, {has_haki_unlocked: false, haki}, Haki.start());
    const modified = AkumaPassives.apply(withHaki, null, {magic: !!Characters.roles[classId].magic, healer: classId === 'healer'});
    const stats = Attributes.finalize(modified, opt.hierarchyTier);
    templates.set(key, {
      classId, name: CharacterCatalog.classNames[classId], factionId: opt.factionId, level: opt.level,
      rulesetId: 'original-character-v1', stats, baseStats: {...baseStats, hierarchyTier: opt.hierarchyTier},
      fruitId: null, build, haki, allocated, equipment, gear,
      maxHp: stats.maxHP, damageType: Characters.roles[classId].magic ? 'elemental' : 'physical',
      preferences: {healThreshold: opt.healThreshold, autoHealthPotion: true, autoManaPotion: true,
        healthPotionPercent: opt.healthPotionPercent, manaPotionPercent: opt.manaPotionPercent},
      metadata: {attributesMode: opt.attributesMode, availablePoints: budget, usedPoints: Characters.spent(allocated),
        gearSeed: opt.gearSeed, hierarchyTier: opt.hierarchyTier},
    });
  }
  return {...structuredClone(templates.get(key)), id};
}

function describeEquipment(f) {
  return Object.entries(f.equipment).filter(([, item]) => item).map(([slot, item]) => ({
    slot, def: item.def, name: Items.items[item.def].name, level: item.level, rarity: item.rarity,
    potential: item.potential, plus: item.plus, family: item.generation.family,
    extraBudget: item.generation.extraBudget, extras: item.extras,
    stats: Forge.itemStats(item, Items.items),
  }));
}

function getConfig() {return structuredClone(config);}
function fixtures(options = {}) {return classIds.map(classId => fighter(classId, classId, options));}

module.exports = {classIds, fighter, fixtures, getConfig, config, describeEquipment, rng, SOURCE_ROOT, maxPlus: Forge.refinement.max};
