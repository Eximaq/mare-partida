'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const layoutPath = path.join(__dirname, '../dressrosa-colosseum-map-data.js');

function loadLayout() {
  assert.ok(fs.existsSync(layoutPath), 'the independent colosseum layout is available');
  return require(layoutPath);
}

function navigationEngines(layout) {
  assert.equal(typeof layout.toNavigationMap, 'function', 'the prepared layout adapts to the real navigation engine');
  const browser = vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../world-system.js'), 'utf8'), browser);
  const Navigation = browser.MareWorld.Navigation;
  const { indexedNavigation } = require('../server-navigation.cjs');
  return [
    ['client', new Navigation(layout.toNavigationMap(), 16, 14)],
    ['server', indexedNavigation(Navigation, layout.toNavigationMap(), 16, 14)]
  ];
}

function followRoute(nav, from, to, label) {
  const actor = { ...from }, route = nav.path(actor, to);
  assert.ok(route.length, label + ' has a route');
  for (const next of route) {
    assert.ok(nav.clear(actor, next), label + ' avoids water and walls');
    nav.move(actor, next.x - actor.x, next.y - actor.y);
    assert.ok(Math.hypot(actor.x - next.x, actor.y - next.y) < 0.1, label + ' follows the real movement solver');
  }
  assert.ok(Math.hypot(actor.x - to.x, actor.y - to.y) < 0.1, label + ' reaches the requested point');
}

test('loading the colosseum exposes its own contract without activating a world destination', () => {
  const layout = loadLayout();
  const catalog = Object.freeze({ existing: Object.freeze({ id: 'existing' }) });
  const worldMaps = Object.freeze({ lobby: Object.freeze({ id: 'lobby' }) });
  const browser = vm.createContext({ MareMapExportData: catalog, MareWorld: { maps: worldMaps } });
  vm.runInContext(fs.readFileSync(layoutPath, 'utf8'), browser, { filename: layoutPath });

  assert.ok(browser.MareDressrosaColosseumLayout, 'a browser consumer can opt in explicitly');
  assert.deepEqual(Object.keys(browser.MareMapExportData), ['existing']);
  assert.deepEqual(Object.keys(browser.MareWorld.maps), ['lobby']);
  assert.equal(layout.productionEnabled, false, 'a future mode must explicitly activate the map');
  assert.equal(layout.id, 'dressrosa-colosseum');
  assert.equal(globalThis.MareDressrosaColosseumLayout, undefined, 'CommonJS import has no browser-global side effect');
});

test('the fighting floor and four entrances exclude the moat, decorative rim and stands', () => {
  const layout = loadLayout();
  assert.equal(typeof layout.containsWalkable, 'function', 'the shared geometry exposes its floor predicate');
  // Independently placed against the agreed drawing, not derived from the builder.
  const probes = [
    [1536, 1180, true, 'combat center'],
    [1536, 496, true, 'north entry'], [1536, 2208, true, 'south entry'],
    [96, 1184, true, 'west entry'], [2976, 1184, true, 'east entry'],
    [1536, 624, true, 'north bridge'], [1536, 1800, true, 'south bridge'],
    [320, 1184, true, 'west bridge'], [2768, 1184, true, 'east bridge'],
    [600, 1180, true, 'west fighting flank'], [2460, 1180, true, 'east fighting flank'],
    [1536, 780, true, 'north fighting flank'], [1536, 1580, true, 'south fighting flank'],
    [0, 0, false, 'outside arena'], [900, 500, false, 'northwest stands'],
    [1300, 1850, false, 'water beside south bridge'], [1770, 1850, false, 'opposite moat'],
    [400, 900, false, 'water beside west bridge'], [2672, 900, false, 'water beside east bridge'],
    [2000, 1680, false, 'decorative rim is not a second fighting floor'],
    [1280, 2200, false, 'south pad wall'], [2500, 1420, false, 'east rim'],
    [2400, 1400, true, 'inside east floor']
  ];
  for (const [x, y, expected, label] of probes) assert.equal(layout.containsWalkable(x, y), expected, label);
  for (const [x, y] of [[-1, 1180], [3072, 1180], [1536, 2304], [NaN, 1180], [1536, Infinity]]) {
    assert.equal(layout.containsWalkable(x, y), false, 'out-of-world and nonfinite coordinates are rejected');
  }
});

test('the 16-unit mask preserves the connected floor while visual coverage includes water and stands', () => {
  const layout = loadLayout();
  assert.ok(layout.source?.rows, 'the shared source exposes the navigation mask');
  const { rows, coverage } = layout.source;
  assert.equal(rows.length, 144);
  assert.ok(rows.every(row => row.length === 192 && /^[g.]+$/.test(row)));
  assert.equal(rows[0][0], '.', 'a visible corner is blocked ground');
  assert.equal(coverage[0][0], 'g', 'the same corner remains visible to the camera');
  assert.ok(coverage.every(row => row.length === 192 && /^g+$/.test(row)));

  const visited = new Set(), queue = [];
  for (let y = 0; y < rows.length && !queue.length; y++) {
    const x = rows[y].indexOf('g');
    if (x >= 0) { queue.push([x, y]); visited.add(y * 192 + x); }
  }
  for (let i = 0; i < queue.length; i++) {
    const [x, y] = queue[i];
    for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
      const id = ny * 192 + nx;
      if (rows[ny]?.[nx] === 'g' && !visited.has(id)) { visited.add(id); queue.push([nx, ny]); }
    }
  }
  assert.equal(visited.size, rows.join('').replaceAll('.', '').length, 'there are no isolated walkable pockets');
  assert.ok(visited.size > 6500, 'the wide central combat space is available');
});

test('a fourteen-unit actor fits the bridges without spilling over their edges', () => {
  const layout = loadLayout();
  assert.equal(typeof layout.terrainWalkable, 'function', 'actor clearance is part of the shared contract');
  assert.equal(layout.terrainWalkable(1536, 1800), true, 'center of south bridge');
  assert.equal(layout.terrainWalkable(1424, 1800), false, 'actor overlaps the west edge');
  assert.equal(layout.terrainWalkable(1648, 1800), false, 'actor overlaps the east edge');
  assert.equal(layout.terrainWalkable(1536, 2208), true, 'spawn has safe clearance');
  assert.equal(layout.terrainWalkable(96, 1184), true, 'west pad has safe clearance');
  assert.equal(layout.terrainWalkable(1536, 1180, -1), false);
  assert.equal(layout.terrainWalkable(1536, 1180, NaN), false);
  assert.equal(layout.terrainWalkable(1536, 1180, Infinity), false);
});

test('both real navigation engines connect all entries to the center and the south return', () => {
  const layout = loadLayout();
  const center = { x: 1536, y: 1180 }, south = { x: 1536, y: 2208 };
  const entries = [
    ['north', { x: 1536, y: 496 }], ['south', south],
    ['west', { x: 96, y: 1184 }], ['east', { x: 2976, y: 1184 }]
  ];
  for (const [kind, nav] of navigationEngines(layout)) {
    for (const [name, entry] of entries) {
      assert.ok(nav.walkable(entry.x, entry.y), kind + ' ' + name + ' has actor clearance');
      followRoute(nav, entry, center, kind + ' ' + name + ' entry');
      followRoute(nav, center, entry, kind + ' ' + name + ' return');
      followRoute(nav, entry, south, kind + ' ' + name + ' to south return');
    }
  }
});

test('movement and projectile sight cannot shortcut through water between neighboring bridges', () => {
  const layout = loadLayout();
  const south = { x: 1536, y: 2208 }, west = { x: 96, y: 1184 };
  const north = { x: 1536, y: 496 }, east = { x: 2976, y: 1184 };
  for (const [kind, nav] of navigationEngines(layout)) {
    for (const [from, to] of [[south, west], [west, north], [north, east], [east, south]]) {
      assert.equal(nav.clear(from, to), false, kind + ' diagonal crosses moat');
      assert.equal(nav.projectileClear(from, to), false, kind + ' cannot shoot across the moat');
      assert.equal(nav.projectileClear(to, from), false, kind + ' reverse shot cannot cross moat');
      followRoute(nav, from, to, kind + ' follows bridges instead of diagonal shortcut');
    }
    assert.equal(nav.projectileClear({ x: 800, y: 1180 }, { x: 2200, y: 1180 }), true, kind + ' central combat has no artificial blockers');
    assert.equal(nav.clear(south, north), true, kind + ' central axis stays open');
    assert.equal(nav.walkable(1424, 1800), false, kind + ' keeps a foot off the bridge edge');
    assert.equal(nav.walkable(1300, 1850), false, kind + ' water is impassable');
  }
});

test('browser and server build the same geometry without sharing mutable runtime maps', () => {
  const layout = loadLayout();
  assert.equal(typeof layout.toNavigationMap, 'function', 'the browser and server use the same adapter');
  const browser = vm.createContext({});
  vm.runInContext(fs.readFileSync(layoutPath, 'utf8'), browser);
  const browserMap = browser.MareDressrosaColosseumLayout.toNavigationMap();
  const serverMap = layout.toNavigationMap();
  assert.deepEqual(JSON.parse(JSON.stringify(browserMap)), JSON.parse(JSON.stringify(serverMap)));
  assert.deepEqual(JSON.parse(JSON.stringify(browser.MareDressrosaColosseumLayout.source.rows)), layout.source.rows);
  serverMap.spawn.x = -100;
  serverMap.colliders[0].x = -100;
  const nextMap = layout.toNavigationMap();
  assert.equal(nextMap.spawn.x, 1536, 'one consumer cannot move subsequent entry spawns');
  assert.ok(nextMap.colliders[0].x >= 0, 'one consumer cannot move the shared walls');
});
