'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '../../../..');
const context = vm.createContext({console});
for (const file of ['world-map-exports-data.js', 'marineford-map-data.js', 'late-archipelago-map-data.js', 'world-map-exports.js', 'late-archipelago-world.js', 'world-system.js']) {
  vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), context, {filename: file});
}
const controlsFile = path.join(__dirname, '../controls.js');
if (fs.existsSync(controlsFile)) vm.runInContext(fs.readFileSync(controlsFile, 'utf8'), context, {filename: controlsFile});
function create(options = {}) {
  assert.equal(typeof context.MareThrillerPreviewControls?.create, 'function', 'preview controls must be implemented');
  return context.MareThrillerPreviewControls.create({worlds: context.MareLateArchipelago.worlds, Navigation: context.MareWorld.Navigation, ...options});
}
const snapshot = value => JSON.parse(JSON.stringify(value));

test('camera starts at game scale and clamps zoom without losing the actor', () => {
  const q = create({width: 390, height: 844});
  assert.deepEqual(snapshot({x:q.hero.x,y:q.hero.y}), {x:1896,y:4822});
  assert.equal(q.camera.zoom, 1);
  assert.equal(q.setZoom(.2), .9);
  assert.equal(q.camera.width, 390/.9);
  assert.equal(q.setZoom(4), 1.1);
  q.setZoom(1);
  assert(q.hero.x >= q.camera.x && q.hero.x <= q.camera.x + q.camera.width);
  assert(q.hero.y >= q.camera.y && q.hero.y <= q.camera.y + q.camera.height);
  assert.equal(q.state.minimap, false);
});

test('changing destination replaces encounters while preserving position and shared source data', () => {
  const q = create(), original = snapshot(context.MareLateArchipelago.specs);
  q.visit('cemiterio');
  const position = {x:q.hero.x,y:q.hero.y};
  for (const [id, monster, min, max] of [['thriller-bark-02','Perona',118,121], ['thriller-bark-03','Ryuma',122,126], ['thriller-bark-04','Oars',127,130], ['thriller-bark-01','Absalom',114,117]]) {
    assert(q.selectDestination(id));
    assert.equal(q.spec.monster, monster);
    assert.equal(q.spec.min, min);
    assert.equal(q.spec.max, max);
    assert.equal(q.map.id, id);
    assert.equal(q.encounters.length, 6);
    assert(q.encounters.every(p => p.id.startsWith(id + '-') && p.type === q.spec.type));
    assert.deepEqual({x:q.hero.x,y:q.hero.y}, position);
  }
  assert.equal(q.selectDestination('sabaody-01'), false);
  assert.equal(q.map.id, 'thriller-bark-01');
  assert.deepEqual(snapshot(context.MareLateArchipelago.specs), original);
});

test('routes from the arrival to each visit remain on the real walkable floor', () => {
  const q = create(), reached = [];
  for (const id of ['cemiterio', 'mansao', 'jardim']) {
    q.visit('entrada');
    const end = q.locations[id];
    const result = q.goTo(end);
    assert.equal(result.ok, true, id + ' has a path');
    for (let i = 0; i < 1600 && q.state.route.length; i++) {
      q.step(.05);
      assert(q.navigation.walkable(q.hero.x, q.hero.y), id + ' crossed blocked floor');
    }
    assert(Math.hypot(q.hero.x-end.x, q.hero.y-end.y) < 2, id + ' arrived');
    reached.push(id);
  }
  assert.equal(reached.length, 3);
});

test('outside-map and invalid pointer destinations cannot change the route', () => {
  const q = create();
  assert.equal(q.goTo(-20, 4822).ok, false);
  assert.equal(q.goTo(1896, 5000).ok, false);
  assert.equal(q.goTo(NaN, 4800).ok, false);
  assert.equal(q.state.route.length, 0);
  assert.equal(q.hero.x, 1896);
  assert.equal(q.hero.y, 4822);
});

test('keyboard movement cancels an existing route and releasing input stops movement', () => {
  const q = create();
  assert(q.goTo(q.locations.cemiterio).ok);
  q.hold('KeyW', true);
  q.step(.1);
  assert(q.hero.y < 4822);
  assert.equal(q.hero.dir, 'north');
  assert.equal(q.state.route.length, 0);
  q.clearMovement();
  const y = q.hero.y;
  q.step(.1);
  assert.equal(q.hero.y, y);
  assert.equal(q.hero.walking, false);
});

test('overview contains the complete tall world and pointer conversion uses its zoom', () => {
  const q = create({width:1366,height:900});
  q.overview(true);
  assert(q.camera.width >= 3840 && q.camera.height >= 4992);
  assert(q.camera.x <= 0 && q.camera.y <= 0);
  const world = q.screenToWorld((1896-q.camera.x)*q.camera.zoom, (4822-q.camera.y)*q.camera.zoom);
  assert(Math.abs(world.x-1896) < .001 && Math.abs(world.y-4822) < .001);
  q.overview(false);
  assert.equal(q.camera.zoom, 1);
});

test('ambient pause preserves movement while reduced motion prevents reactivation', () => {
  const q = create();
  q.setAmbient(false);
  q.hold('KeyW', true);
  q.step(.1);
  assert(q.hero.y < 4822);
  assert.equal(q.state.ambient, false);
  q.setReducedMotion(true);
  assert.equal(q.setAmbient(true), false);
  q.setReducedMotion(false);
  assert.equal(q.setAmbient(true), true);
});

test('suspending the preview freezes time and clears held movement', () => {
  const q = create();
  q.hold('KeyW', true);
  q.setPaused(true);
  q.step(.1);
  assert.equal(q.state.time, 0);
  assert.equal(q.hero.y, 4822);
  q.setPaused(false);
  q.step(.1);
  assert.equal(q.hero.y, 4822);
});
