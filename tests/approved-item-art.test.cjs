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
const approved = key => /^item-(33|34|35|36|37)$/.test(key)?`assets/ui/strength-pearls/pearl-for-${Number(key.slice(5))-32}.webp`:`assets/ui/items-approved/${key}.png`;
const regionalIcons = Object.fromEntries([
  'poneglyph-aurora','poneglyph-pluton','poneglyph-poseidon',
  'poneglyph-justica-silenciada','poneglyph-almas-perdidas',
  'poneglyph-correntes-partidas','poneglyph-vontade-herdada',
  'material-capsula-haki-ruivo','material-insignia-okama-kenpo',
  'material-fragmento-tambor-divino','material-nucleo-energia-ciborgue',
  'material-essencia-alma-errante','material-nucleo-magnetico','material-pena-fenix',
].map((name, index) => [262 + index, `assets/ui/regional-relics/${name}.webp`]));
const visualIcons = {
  187:'assets/skins/visual-completo/zoro/icon-96.png',
  246:'assets/skins/visual-completo/luffy/icon.png',
  251:'assets/skins/visual-completo/coby/icon.png',
};
const accessoryIcons = Object.fromEntries(Array.from({length:30},(_,index)=>[276+index,`assets/ui/accessory-sets/accessory-${276+index}.webp`]));
function gameRenderer(registry) {
  const game = fs.readFileSync(require.resolve('../game.js'),'utf8');
  const start = game.indexOf('  function itemIcon(');
  const end = game.indexOf('\n  function drawCharacterStatusPreview',start);
  const context = {itemDefs:catalog.items, potions:require('../item-catalog.js').potions,
    window:{MareItemArt:registry}, MareForge:require('../forge-system.js'),
    escapeHTML:require('../ui-system.js').escape, currentPanel:'inventory'};
  vm.createContext(context);
  vm.runInContext(game.slice(start,end)+'\n globalThis.renderItem = itemIcon;',context);
  return context;
}
function assertPlaceholder(markup, label) {
  assert.match(markup,/role="img"/,'Missing art keeps an accessible image placeholder');
  assert.ok(markup.includes('aria-label="'+label+' · Imagem indisponível"'),markup);
  assert.doesNotMatch(markup,/<img\b|\bsrc=|\burl\(|slot-item-animation/,'Unavailable art must not request a retired image or animation');
}

test('every non-cosmetic catalog item resolves to its own approved icon without mutating saved definitions', () => {
  const before = JSON.stringify(catalog.items);
  const paths = catalog.items.flatMap((def, index) => {
    if (def.kind === 'visual-completo') {
      assert.equal(art.path(index, def), def.icon_path);
      return [];
    }
    const path = art.path(index, def);
    assert.equal(path, accessoryIcons[index] || regionalIcons[index] || approved(`item-${index}`), `${index}: ${def.name}`);
    assert.equal(art.path({def: index, id: 'saved-instance'}), path);
    return [path];
  });
  assert.equal(paths.length, 303);
  assert.equal(new Set(paths).size, 303);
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
  const context = gameRenderer(art), before = JSON.stringify(catalog.items);
  const virtual = {potion:'virtual-potion','mana-potion':'virtual-mana-potion',material:'virtual-item-fragment'};
  for (const panel of ['inventory','warehouse','forge','market','character','shop']) {
    context.currentPanel=panel;
    for (const index of [...catalog.items.keys(),...Object.keys(virtual)]) {
      const markup=context.renderItem(index,'Item',true);
      const expected=visualIcons[index]||accessoryIcons[index]||regionalIcons[index]||approved(virtual[index]||'item-'+index);
      assert.equal(markup.match(/\bsrc="([^"]+)"/)?.[1],expected,`${panel}/${index}`);
      assert.ok(!markup.includes('slot-item-animation'),`${panel}/${index}`);
    }
  }
  assert.equal(JSON.stringify(catalog.items),before);
});

test('missing item-art modules show accessible placeholders instead of every legacy catalog and potion fallback', () => {
  const before=JSON.stringify(catalog.items);
  for (const registry of [undefined,{}]) {
    const context=gameRenderer(registry);
    for (const index of [...catalog.items.keys(), 'potion','mana-potion','material','unregistered-item']) {
      if (visualIcons[index]) continue;
      assertPlaceholder(context.renderItem(index,'Item & "teste"',true),'Item &amp; &quot;teste&quot;');
    }
  }
  assert.equal(JSON.stringify(catalog.items),before);
});

test('an incomplete real registry keeps known artwork and uses placeholders for missing identities', () => {
  const registry=vm.createContext({MareItemArtData:{keys:['item-0'],aliases:{0:'item-0'},legacy:{}}});
  vm.runInContext(fs.readFileSync(require.resolve('../item-art.js'),'utf8'),registry);
  const context=gameRenderer(registry.MareItemArt);
  assert.match(context.renderItem(0,'Espada',true),/src="assets\/ui\/items-approved\/item-0\.png"/);
  for (const key of [1,67,'potion','mana-potion','material','unregistered-item']) {
    assertPlaceholder(context.renderItem(key,'Item',true),'Item');
  }
});

test('a stale art resolver cannot restore retired inventory artwork', () => {
  const context=gameRenderer({path:()=> 'assets/ui/items-hd/0.png?v=20261031-refine'});
  assertPlaceholder(context.renderItem(0,'Espada',true),'Espada');
});

test('full-character cosmetic portraits remain intact even without the item-art registry', () => {
  for (const registry of [art,undefined,{}]) {
    const context=gameRenderer(registry);
    for (const [id,expected] of Object.entries(visualIcons)) {
      assert.equal(context.renderItem(Number(id),'Visual Completo',true).match(/\bsrc="([^"]+)"/)?.[1],expected);
    }
  }
});

test('the actual transfer-medal purchase confirmation uses approved art without changing its fee or state', () => {
  const source=fs.readFileSync(require.resolve('../game.js'),'utf8');
  const start=source.indexOf('  function confirmTransferMedalPurchase(){');
  const end=source.indexOf('\n  function potionDescription(',start);
  const state={characterId:'captain',gold:50000,inventory:[],equipment:{},reservedItemIds:[]};
  const before=JSON.stringify(state),catalogBefore=JSON.stringify(catalog.items);
  let model,markup;
  const context=vm.createContext({ONLINE_GAME:null,game:state,itemDefs:catalog.items,
    MareForge:require('../forge-system.js'),MareItemArt:art,purchaseTransferMedal(){},
    showConfirmation(title,message,accept,acceptLabel,danger,describe){
      model=describe();markup=require('../ui-system.js').confirmation({title,message,acceptLabel,danger,model});
    }});
  vm.runInContext(source.slice(start,end)+'\nconfirmTransferMedalPurchase();',context);
  assert.equal(model.subject.icon,'assets/ui/items-approved/item-261.png');
  assert.match(markup,/src="assets\/ui\/items-approved\/item-261\.png"/);
  assert.equal(model.costs[0].needed,50000);
  assert.equal(JSON.stringify(state),before);
  assert.equal(JSON.stringify(catalog.items),catalogBefore);
});
