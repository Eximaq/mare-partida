import { test } from 'node:test';
import assert from 'node:assert/strict';
import { originalItemSchema, originalInventorySchema, originalSlotSchema } from '../../packages/shared/src/schemas/original-inventory.js';
import { getGameCatalog } from '../../apps/game-server/src/gameplay/catalog.js';

test('the server accepts the stable Coby index and preserves owned instances across reload', () => {
  const item = { id: 'owned-coby', def: 251, level: 1, plus: 0, locked: false, obtainedAt: 0,
    binding: 'character', boundToCharacter: '00000000-0000-4000-8000-000000000001' };
  assert.equal(originalItemSchema.safeParse(item).success, true);
  for (const def of [-1, 251.5, getGameCatalog().items.length]) assert.equal(originalItemSchema.safeParse({ ...item, def }).success, false, String(def));
  const equipment = Object.fromEntries(originalSlotSchema.options.map(slot => [slot, null]));
  const backpack = { catalogId: 'original-game-v1', inventory: [item], equipment,
    potions: 0, materials: 0, forgeVersion: 5, forgeSeq: 0, forgeHistory: [] };
  assert.deepEqual(originalInventorySchema.parse(JSON.parse(JSON.stringify(backpack))).inventory, [item]);
  const equipped = { ...backpack, inventory: [], equipment: { ...equipment, visual_completo: item } };
  assert.deepEqual(originalInventorySchema.parse(JSON.parse(JSON.stringify(equipped))).equipment.visual_completo, item);
  assert.equal(originalInventorySchema.parse(backpack).equipment.visual_completo, null, 'reading the catalog does not equip or grant the skin');
});

test('the authoritative Coby definition carries class eligibility and no gameplay bonuses', () => {
  const catalog = getGameCatalog(), definition = catalog.items[251];
  assert.equal(definition?.id, 'visual_completo_coby');
  assert.equal(definition?.defIndex, 251);
  assert.deepEqual(definition?.requiredClasses, ['sword', 'brawler', 'gunner', 'rogue', 'cyborg', 'strategist', 'healer']);
  assert.equal(definition?.cosmeticOnly, true);
  assert.equal(definition?.attack, undefined);
  assert.equal(definition?.defense, undefined);
  assert.equal(definition?.hp, undefined);
  assert.equal(catalog.items[246]?.id, 'visual_completo_luffy');
  assert.equal(catalog.items[187]?.id, 'visual_completo_zoro');
});
