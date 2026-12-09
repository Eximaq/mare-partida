const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const art = require('../item-art.js');
const catalog = require('../item-catalog.js').create({
  forge: require('../forge-system.js'), prison: require('../prison-system.js'),
  haki: require('../haki-system.js'), akuma: require('../akuma-system.js'),
  hakiProgression: require('../haki-progression.js'),
});
const approved = key => `assets/ui/items-approved/${key}.png`;

test('every non-cosmetic catalog item resolves to its own approved icon without mutating saved definitions', () => {
  const before = JSON.stringify(catalog.items);
  const paths = catalog.items.flatMap((def, index) => {
    if (def.kind === 'visual-completo') {
      assert.equal(art.path(index, def), def.icon_path);
      return [];
    }
    const path = art.path(index, def);
    assert.equal(path, approved(`item-${index}`), `${index}: ${def.name}`);
    assert.equal(art.path({def: index, id: 'saved-instance'}), path);
    return [path];
  });
  assert.equal(paths.length, 259);
  assert.equal(new Set(paths).size, 259);
  assert.equal(JSON.stringify(catalog.items), before);
});

test('shared legacy paths do not collapse six fragment ranks or the three reward boxes', () => {
  for (const [id, index] of [['akuma_fragment_e',103],['akuma_fragment_d',104],['akuma_fragment_c',105],['akuma_fragment_b',106],['akuma_fragment_a',107],['akuma_fragment_s',108],['daily-equipment-box',259],['daily-epic-equipment-box',260]]) {
    assert.equal(art.path({id}), approved(`item-${index}`));
  }
  assert.equal(art.path(null, require('../boss-dungeon-system.js').epicBox), approved('item-188'));
  assert.notEqual(art.path(185), art.path(229));
  assert.notEqual(art.path(186), art.path(247));
});

test('virtual resources, fruit and pearl contextual lookups keep their distinct identities', () => {
  assert.equal(art.path('potion'), approved('virtual-potion'));
  assert.equal(art.path('mana-potion'), approved('virtual-mana-potion'));
  assert.equal(art.path('material'), approved('virtual-item-fragment'));
  assert.equal(art.path(null, {pearlId:'pearl_vit_2'}), approved('item-44'));
  assert.equal(art.path(null, {kind:'haki-book'}), approved('item-61'));
  assert.equal(art.path(null, {kind:'pearl-box', boxLevel:2}), approved('item-59'));
  const fruits = catalog.items.filter(def=>def.fruitId);
  assert.equal(fruits.length,30);
  for (const fruit of fruits) assert.equal(art.path(null,{fruitId:fruit.fruitId}), art.path(catalog.items.indexOf(fruit)));
  assert.equal(art.path(null), null);
  assert.equal(art.path('unknown'), null);
});

test('compendium resolves all forty full swords and never reuses a fragment image', () => {
  const swords = require('../sword-compendium.js').catalog;
  assert.equal(swords.length,40);
  for (const sword of swords) {
    const path = art.path('compendium-'+sword.id);
    assert.ok(path?.startsWith('assets/ui/items-approved/'), sword.id);
    assert.equal(art.pathForLegacy(sword.image),path);
    assert.notEqual(path, art.path({id:'sword-fragment-'+sword.id}));
  }
  assert.equal(art.path('compendium-yoru'),approved('compendium-yoru'));
});

test('legacy URLs and class selection resolve approved art without accepting unknown resources', () => {
  assert.equal(art.pathForLegacy('./assets/ui/items-hd/0.png?v=old#icon'), approved('item-0'));
  assert.equal(art.pathForLegacy('assets/ui/items-pixellab/katana-de-maelstrom.png'), approved('item-67'));
  assert.equal(art.classPath('sword'),approved('item-0'));
  assert.equal(art.classPath('healer'),approved('item-31'));
  assert.equal(art.pathForLegacy('assets/unrelated-world-sprite.png'), null);
});

test('the actual game renderer uses the same approved art in every panel, including animated weapon slots', () => {
  const game = fs.readFileSync(require.resolve('../game.js'),'utf8');
  const start = game.indexOf('  function itemIcon(');
  const end = game.indexOf('\n  function drawCharacterStatusPreview',start);
  const context = {itemDefs:catalog.items, potions:require('../item-catalog.js').potions,
    window:{MareItemArt:art}, MareForge:require('../forge-system.js'), escapeHTML:String, currentPanel:'inventory'};
  vm.createContext(context);
  vm.runInContext(game.slice(start,end)+'\n globalThis.renderItem = itemIcon;',context);
  for (const panel of ['inventory','warehouse','forge','market','character','shop']) {
    context.currentPanel=panel;
    for (const index of [0,67,69,70,74,151,185,229,259,260,'potion','mana-potion','material']) {
      const markup=context.renderItem(index,'Item',true);
      assert.ok(markup.includes('assets/ui/items-approved/'),`${panel}/${index}: ${markup}`);
      assert.ok(!markup.includes('slot-item-animation'),`${panel}/${index}`);
    }
  }
});
