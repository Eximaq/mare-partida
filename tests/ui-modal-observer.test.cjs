'use strict';
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

test('game HUD mutations leave modal focus alone while loader and modal updates still synchronize', () => {
  let observer, modalOpen = false, lookups = 0, modalFocuses = 0;
  const node = properties => ({
    nodeType: 1, children: [], dataset: {}, inert: false,
    setAttribute() {}, querySelector: () => null, querySelectorAll: () => [],
    classList: { contains: () => false }, getClientRects: () => [{}],
    ...properties,
  });
  const hud = node({ id: 'hud' });
  const loader = node({ id: 'gameLoading', hidden: false });
  const overlay = node({
    id: 'panelOverlay',
    classList: { contains: name => name === 'hidden' && !modalOpen },
    contains: () => false,
    querySelectorAll: () => [node({closest: () => null, focus() { modalFocuses++; }})],
    closest: () => overlay,
  });
  const app = node({ id: 'app', children: [hud, loader, overlay], contains: value => value === overlay });
  const document = {
    readyState: 'complete', body: node(),
    getElementById: id => ({ app, gameLoading: loader, panelOverlay: overlay })[id],
    addEventListener() {}, querySelector: () => null,
    querySelectorAll(selector) {
      if (selector.startsWith('#startOverlay,#panelOverlay')) {
        lookups++;
        return [overlay];
      }
      return [];
    },
  };
  runInNewContext(readFileSync(join(__dirname, '../ui-system.js'), 'utf8'), {
    document, innerWidth: 393, addEventListener() {},
    MutationObserver: class {
      constructor(callback) { observer = callback; }
      observe() {}
    },
    ResizeObserver: class {},
  });
  assert(app.inert);
  loader.hidden = true;
  observer([{ type: 'attributes', target: loader, attributeName: 'hidden' }]);
  assert(!app.inert);
  const beforeHud = lookups;
  observer([
    { type: 'attributes', target: hud, attributeName: 'class' },
    { type: 'childList', target: hud, addedNodes: [{ nodeType: 3 }], removedNodes: [] },
  ]);
  assert.equal(lookups, beforeHud);
  modalOpen = true;
  observer([{ type: 'attributes', target: overlay, attributeName: 'class' }]);
  assert(hud.inert);
  assert(!overlay.inert);
  assert.equal(modalFocuses, 1);
  modalOpen = false;
  observer([{ type: 'attributes', target: overlay, attributeName: 'class' }]);
  assert(!hud.inert);
});
