'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const catalog = require('../../item-catalog.js').create({
  forge: require('../../forge-system.js'), prison: require('../../prison-system.js'),
  haki: require('../../haki-system.js'), akuma: require('../../akuma-system.js'),
  hakiProgression: require('../../haki-progression.js'),
});
const game = fs.readFileSync(require.resolve('../../game.js'), 'utf8');
const start = game.indexOf('  function itemIcon(');
const end = game.indexOf('\n  function ', start + 3);
assert.ok(start >= 0 && end > start);
const scope = vm.createContext({
  itemDefs: catalog.items, potions: require('../../item-catalog.js').potions,
  window: {MareItemArt: require('../../item-art.js')}, escapeHTML: require('../../ui-system.js').escape,
});
vm.runInContext(game.slice(start, end), scope);
module.exports = function checkWeapon(name) {
  const index = catalog.items.findIndex(def => def.name === name);
  assert.ok(index >= 0, name);
  for (const slot of [false, true]) {
    const icon = scope.itemIcon(index, name, slot);
    assert.ok(icon.includes('src="assets/ui/items-approved/item-' + index + '.webp"'), name);
    assert.equal(icon.includes('loading="lazy"'), slot);
    assert.doesNotMatch(icon, /slot-item-animation|items-pixellab/);
  }
};
