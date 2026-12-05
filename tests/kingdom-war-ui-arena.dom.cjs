'use strict';

// Explicit DOM/Canvas integration harness. JSDOM is a QA tool, not a game
// dependency. Install it outside this checkout and run with that NODE_PATH:
// NODE_PATH=/path/to/qa-tools/node_modules node --test tests/kingdom-war-ui-arena.dom.cjs
// This executes the shipped UI; it does not claim browser layout verification.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
let JSDOM, VirtualConsole;
try { ({ JSDOM, VirtualConsole } = require('jsdom')); }
catch (error) {
  throw new Error('JSDOM is required for this explicit QA harness. Install jsdom outside the project and set NODE_PATH to that node_modules directory; no tests were executed.', { cause: error });
}
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const ROOT = path.resolve(__dirname, '..');
const W = require(path.join(ROOT, 'kingdom-war.js'));
const UI = () => fs.readFileSync(path.join(ROOT, 'kingdom-war-ui.js'), 'utf8');
const SELF = '11111111-1111-4111-8111-111111111111';
const NOW = Date.parse('2026-12-05T17:10:00Z');
const BASTION = 'kingdom-war-bastion';
const LEGACY = 'impel-down';

function stateFor(mapId = BASTION, phase = 'loading') {
  const character = { id: SELF, name: 'Navegante', classId: 'sword', factionId: 'pirate' };
  const data = W.project(W.create(W.calendar(NOW)), NOW, character, {}, null);
  const actors = Array.from({ length: 24 }, (_, i) => ({
    id: i === 0 ? SELF : 'fighter-' + i, name: 'Combatente ' + (i + 1),
    side: i < 12 ? 'attack' : 'defend', classId: ['sword', 'gunner', 'healer', 'brawler'][i % 4],
    level: 100, hp: 1000, maxHP: 1000, energy: 100, maxEnergy: 100,
    hero: { x: i < 12 ? 512 : 1792, y: 650 + (i % 12) * 32, direction: i < 12 ? 'right' : 'left', moving: false },
    pose: null, transformed: false, fruitId: null, appearance96: null, hideHeadgear: false
  }));
  Object.assign(data, {
    phase: 'open',
    crews: [{ id: 'attack-crew', name: 'Tripulação Atacante', tag: 'AT', faction: 'pirate', valid: true },
      { id: 'defend-crew', name: 'Tripulação Defensora', tag: 'DF', faction: 'marine', valid: true }],
    roster: actors.slice(0, 12).map(a => ({ ...a, online: true, present: true, state: phase === 'loading' ? 'loading' : 'fighting' })),
    arena: { id: 'server-arena-42', mapId, phase, until: NOW + 120000, ready: false,
      actors: phase === 'loading' ? [] : actors, preview: phase === 'loading' ? actors : null }
  });
  Object.assign(data.me, { id: SELF, crew: 'attack-crew', leader: false, registered: true,
    player: { id: SELF, present: true, state: phase === 'loading' ? 'loading' : 'fighting' }, roster: actors.slice(0, 12).map(a => a.id) });
  return { character, data };
}

async function boot({ mapId = BASTION, phase = 'loading', width = 1366, ready = [], controlled = true, legacyImageReady = true, realPresentation = false } = {}) {
  const initial = stateFor(mapId, phase), commands = [], reads = [], draws = [], pauses = [], preparations = [], failures = [];
  const assetLoads = [], peers = [];
  let releaseAssets, stage;
  const assetGate = new Promise(resolve => { releaseAssets = resolve; });
  let current = initial.data, clock = 0, hidden = false, nextFrame = 1, nextInterval = 1;
  const frames = new Map(), intervals = new Map(), loaded = new Set(ready), pending = new Map(), surfaces = new WeakMap();
  const console = new VirtualConsole();
  console.on('jsdomError', error => failures.push(error));
  const dom = new JSDOM('<!doctype html><button id="modesMenuTrigger" aria-expanded="true">Modos</button><nav id="modesQuickMenu"></nav>', {
    url: 'https://kingdom-war-qa.invalid/', runScripts: 'outside-only', virtualConsole: console
  });
  const window = dom.window, document = window.document;
  Object.defineProperty(document, 'readyState', { configurable: true, get: () => 'complete' });
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => hidden ? 'hidden' : 'visible' });
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
  Object.defineProperty(window.performance, 'now', { configurable: true, value: () => clock });
  window.structuredClone = structuredClone;
  window.matchMedia = query => ({ media: query, matches: /max-width\s*:\s*(\d+)px/.test(query) && width <= Number(query.match(/max-width\s*:\s*(\d+)px/)[1]),
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  window.CSS ??= {};
  window.CSS.escape ??= value => String(value).replace(/[^a-zA-Z0-9_-]/g, character => '\\' + character);
  window.fetch = () => { throw new Error('External fetch is forbidden in the isolated DOM fixture'); };
  window.requestAnimationFrame = callback => { const id = nextFrame++; frames.set(id, callback); return id; };
  window.cancelAnimationFrame = id => frames.delete(id);
  window.setInterval = (callback, ms) => { const id = nextInterval++; intervals.set(id, { callback, ms }); return id; };
  window.clearInterval = id => intervals.delete(id);
  window.HTMLElement.prototype.scrollIntoView = function () {};
  window.HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  window.HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); this.dispatchEvent(new window.Event('close')); };
  const canvasPrototype = window.HTMLCanvasElement.prototype;
  for (const name of ['width', 'height']) {
    const original = Object.getOwnPropertyDescriptor(canvasPrototype, name);
    Object.defineProperty(canvasPrototype, name, { configurable: true,
      get() { return original.get.call(this); },
      set(value) { original.set.call(this, value); if (surfaces.has(this)) surfaces.get(this)[name] = original.get.call(this); }
    });
  }
  canvasPrototype.getContext = function (kind) {
    assert.equal(kind, '2d');
    if (!surfaces.has(this)) surfaces.set(this, createCanvas(this.width, this.height));
    return surfaces.get(this).getContext('2d');
  };
  Object.defineProperty(canvasPrototype, 'clientWidth', { configurable: true, get: () => Math.min(1088, width - 32) });
  canvasPrototype.getBoundingClientRect = function () { const w = Math.min(1088, width - 32); return { x: 0, y: 0, left: 0, top: 0, width: w, height: w * this.height / this.width, right: w, bottom: w * this.height / this.width }; };

  // Transport and asset completion are the external boundaries. The actual UI
  // still creates its DOM, chooses the map, dispatches commands and controls RAF.
  const presentation = {
    prepare(id) {
      preparations.push(id);
      if (![BASTION, LEGACY].includes(id)) return Promise.resolve(false);
      if (loaded.has(id)) return Promise.resolve(true);
      if (!pending.has(id)) { let resolve; const promise = new Promise(done => { resolve = done; }); pending.set(id, { promise, resolve }); }
      return pending.get(id).promise;
    },
    state: id => ![BASTION, LEGACY].includes(id) ? 'unsupported' : loaded.has(id) ? 'ready' : 'loading',
    name: id => id === BASTION ? 'Bastião dos Reinos' : id === LEGACY ? 'Impel Down' : 'Arena indisponível',
    draw(ctx, arena, seconds, options) {
      draws.push({ mapId: arena.mapId, arenaId: arena.id, seconds, options: { ...options } });
      if (!loaded.has(arena.mapId)) return false;
      ctx.fillStyle = arena.mapId === BASTION ? '#526d63' : '#706279';
      ctx.fillRect(0, 0, options.width, options.height);
      return true;
    },
    pause(seconds) { pauses.push(seconds); }
  };
  const legacyImage = createCanvas(4, 4);
  legacyImage.getContext('2d').fillRect(0, 0, 4, 4);
  Object.assign(legacyImage, { complete: legacyImageReady, naturalWidth: legacyImageReady ? 4 : 0 });
  window.MareImpel = { map: { width: 1088, height: 672 }, image: legacyImage };
  window.MarePaperDoll96Lobby = { create: () => ({ drawPeer(peerContext, peer, position) { peers.push({ id: peer.id, x: position.x, y: position.y }); return true; }, retainPeers() {} }) };
  window.MareKingdomWar = W;
  window.MareKingdomWarPresentation = { create: () => presentation };
  if (realPresentation) {
    for (const module of ['world-ambient-motion.js', 'kingdom-war-map-data.js', 'kingdom-war-art-data.js', 'kingdom-war-terrain.js', 'kingdom-war-arena.js', 'kingdom-war-presentation.js']) {
      window.eval(fs.readFileSync(path.join(ROOT, module), 'utf8'));
    }
    stage = window.MareKingdomWarArena.create({ makeCanvas: createCanvas, async loadImage(url) {
      if (url.startsWith('data:image/png;')) return loadImage(url);
      assert.ok(url.startsWith('assets/kingdom-war/bastion/'), 'only the committed arena assets may be loaded');
      assetLoads.push(url);
      await assetGate;
      return loadImage(path.join(ROOT, url));
    } });
    window.MareKingdomWarArena = stage;
  }
  window.MareGameSession = {
    controlled, data: { character: initial.character },
    async api(url) { assert.equal(url, '/v1/characters/' + SELF + '/kingdom-war'); reads.push(url); return structuredClone(current); },
    async command(action, payload) {
      commands.push({ action, payload: structuredClone(payload) });
      assert.equal(action, 'war.execute');
      assert.equal(payload.op, 'ready', 'only the local readiness acknowledgement is allowed');
      if (current.arena?.id === payload.target) current.arena.ready = true;
    }
  };
  window.eval(UI());
  const flush = async () => { await new Promise(resolve => setImmediate(resolve)); assert.deepEqual(failures, [], 'the shipped UI must not raise DOM errors'); };
  await flush();
  const dialog = document.querySelector('.kingdom-war'), entry = document.querySelector('#modesQuickMenu .war-entry');
  assert.ok(dialog && entry, 'the production UI must boot through the existing modes menu');
  const click = async selector => { const element = document.querySelector(selector); assert.ok(element, 'missing interactive control: ' + selector); element.click(); await flush(); };
  const poll = async (ms = 500) => { clock += ms; for (const value of intervals.values()) value.callback(); await flush(); };
  const frame = async (ms = 16) => { clock += ms; const queued = [...frames.values()]; frames.clear(); for (const callback of queued) callback(clock); await flush(); };
  return { window, document, dialog, commands, reads, draws, pauses, preparations, presentation, stage, assetLoads, peers, releaseAssets,
    click, poll, frame, flush, surfaces,
    open: () => click('#modesQuickMenu .war-entry'),
    resolve(id) {
      loaded.add(id);
      if (id === LEGACY) Object.assign(legacyImage, { complete: true, naturalWidth: 4 });
      pending.get(id)?.resolve(true);
    },
    setState(value) { current = structuredClone(value); },
    async hide(value) { hidden = value; document.dispatchEvent(new window.Event('visibilitychange')); await flush(); },
    close() { frames.clear(); intervals.clear(); dom.window.close(); }
  };
}

test('the new arena retains the existing strategic menu, nine islands and both teams of twelve', async t => {
  const h = await boot(); t.after(() => h.close()); await h.open();
  assert.equal(h.document.querySelectorAll('[data-war-island]').length, 9);
  assert.equal(h.document.querySelectorAll('.war-arena-teams [data-side="attack"] .war-fighter').length, 12);
  assert.equal(h.document.querySelectorAll('.war-arena-teams [data-side="defend"] .war-fighter').length, 12);
  assert.equal(h.document.querySelector('#modesMenuTrigger').getAttribute('aria-expanded'), 'false');
});

test('opening the war before a match preloads the configured map without acknowledging a nonexistent arena', async t => {
  for (const phase of ['prepare', 'open']) {
    const h = await boot(); t.after(() => h.close());
    h.setState({ ...stateFor().data, phase, arena: null });
    await h.open();
    assert.ok(h.preparations.includes(BASTION), 'opening the ' + phase + ' panel should warm the dedicated arena assets');
    assert.deepEqual(h.commands, [], 'preloading is not a war command or a readiness acknowledgement');
  }
});

test('the server map ID selects the arena name and pending new art never acknowledges legacy readiness', async t => {
  const h = await boot(); t.after(() => h.close()); await h.open(); await h.frame();
  assert.equal(h.document.querySelector('[data-war-arena-name]')?.textContent, 'Bastião dos Reinos');
  assert.match(h.document.querySelector('.war-arena').getAttribute('aria-label'), /Bastião dos Reinos/);
  assert.deepEqual(h.commands, [], 'an already loaded Impel Down image must not unlock the new arena');
  h.resolve(BASTION); await h.flush(); await h.poll(); await h.poll();
  assert.deepEqual(h.commands, [{ action: 'war.execute', payload: { op: 'ready', target: 'server-arena-42' } }]);
});

test('an unfinished legacy snapshot waits for its own map and keeps Impel Down compatibility', async t => {
  const h = await boot({ mapId: LEGACY, ready: [BASTION], legacyImageReady: false }); t.after(() => h.close()); await h.open();
  assert.equal(h.document.querySelector('[data-war-arena-name]')?.textContent, 'Impel Down');
  assert.deepEqual(h.commands, [], 'new art cannot acknowledge a legacy arena');
  h.resolve(LEGACY); await h.flush(); await h.poll();
  assert.deepEqual(h.commands, [{ action: 'war.execute', payload: { op: 'ready', target: 'server-arena-42' } }]);
});

test('an unknown server map cannot silently use Impel Down or send a readiness acknowledgement', async t => {
  const h = await boot({ mapId: 'unregistered-arena', ready: [BASTION, LEGACY] }); t.after(() => h.close());
  await h.open(); await h.poll(); await h.frame();
  assert.deepEqual(h.commands, []);
  assert.doesNotMatch(h.document.querySelector('[data-war-arena-name]')?.textContent ?? '', /Impel Down|Bastião dos Reinos/);
});

test('a late map preparation cannot acknowledge an arena that the server has already replaced', async t => {
  const h = await boot(); t.after(() => h.close()); await h.open();
  const next = stateFor(LEGACY).data;
  next.arena.id = 'replacement-arena';
  h.setState(next); await h.poll();
  assert.equal(h.document.querySelector('[data-war-arena-name]').textContent, 'Impel Down');
  h.resolve(BASTION); await h.flush();
  assert.deepEqual(h.commands, [], 'an obsolete preparation must not acknowledge either arena');
  h.resolve(LEGACY); await h.flush(); await h.poll();
  assert.deepEqual(h.commands, [{ action: 'war.execute', payload: { op: 'ready', target: 'replacement-arena' } }]);
});

test('a late map preparation cannot send the old character readiness through a replacement session', async t => {
  const h = await boot(); t.after(() => h.close()); await h.open();
  const nextCommands = [], next = stateFor().data;
  const nextId = '22222222-2222-4222-8222-222222222222';
  next.arena.id = 'next-character-arena'; next.me.id = nextId;
  h.window.MareGameSession = {
    controlled: true, data: { character: { id: nextId } },
    async api(url) { assert.equal(url, '/v1/characters/' + nextId + '/kingdom-war'); return structuredClone(next); },
    async command(action, payload) { nextCommands.push({ action, payload: structuredClone(payload) }); next.arena.ready = true; }
  };
  h.resolve(BASTION); await h.flush();
  assert.deepEqual(h.commands, []);
  assert.deepEqual(nextCommands, [], 'resolution before the replacement state arrives must not send an obsolete target');
  await h.poll(); await h.flush();
  assert.deepEqual(h.commands, []);
  assert.deepEqual(nextCommands, [{ action: 'war.execute', payload: { op: 'ready', target: 'next-character-arena' } }]);
});

test('the shipped UI, presenter, renderer and five original atlases render together and gate readiness on real asset decoding', async t => {
  const h = await boot({ realPresentation: true }); t.after(() => h.close()); await h.open();
  assert.equal(h.stage.state(), 'loading');
  assert.equal(h.assetLoads.length, 5, 'the actual renderer must request all five committed sheets');
  assert.deepEqual(h.commands, [], 'pending PNG decoding cannot unlock the arena');
  h.releaseAssets(); await h.stage.prepare(); await h.flush(); await h.poll();
  assert.equal(h.stage.state(), 'ready');
  assert.deepEqual(h.commands, [{ action: 'war.execute', payload: { op: 'ready', target: 'server-arena-42' } }]);
  h.setState(stateFor(BASTION, 'fighting').data); await h.poll(2000); await h.frame();
  assert.equal(new Set(h.peers.filter(peer => peer.x >= 0).map(peer => peer.id)).size, 24, 'the real presenter must invoke the UI actor layer for both full teams');
  const canvas = h.surfaces.get(h.document.querySelector('.war-arena canvas'));
  const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  const colors = new Set();
  for (let i = 0; i < pixels.length; i += 4 * 211) colors.add(pixels[i] + ':' + pixels[i + 1] + ':' + pixels[i + 2]);
  assert.ok(colors.size > 100, 'native Canvas must contain the original textured map, not a placeholder fill');
  assert.equal(h.stage.diagnostics().terrainBuilds, 1);
  await h.click('[data-war-arena-motion]'); await h.frame();
  const paused = canvas.toBuffer('image/png');
  await h.frame(5000);
  assert.ok(paused.equals(canvas.toBuffer('image/png')), 'pausing the environment must freeze the actual rendered scenery');
});

test('closing the arena and selecting the ranking stop environmental drawing without issuing war orders', async t => {
  const h = await boot({ phase: 'fighting', ready: [BASTION] }); t.after(() => h.close());
  await h.open(); await h.poll(); await h.frame(); assert.ok(h.draws.length > 0, 'combat must use the selected presentation');
  const beforeRanking = h.draws.length, paused = h.pauses.length;
  await h.click('[data-war-view="ranking"]'); await h.frame();
  assert.equal(h.draws.length, beforeRanking); assert.ok(h.pauses.length > paused, 'ranking must freeze the environment clock');
  await h.click('[data-war-view="map"]'); await h.frame();
  const beforeClose = h.draws.length, pausedAtClose = h.pauses.length;
  h.dialog.close(); await h.frame();
  assert.equal(h.draws.length, beforeClose); assert.ok(h.pauses.length > pausedAtClose, 'closing must freeze the environment clock');
  assert.deepEqual(h.commands, []);
});

test('hiding the document freezes environmental rendering until visibility returns', async t => {
  const h = await boot({ phase: 'fighting', ready: [BASTION] }); t.after(() => h.close());
  await h.open(); await h.frame(); assert.ok(h.draws.length > 0);
  const count = h.draws.length, paused = h.pauses.length;
  await h.hide(true); await h.frame(10000);
  assert.equal(h.draws.length, count); assert.ok(h.pauses.length > paused);
  await h.hide(false); await h.poll(); await h.frame(); assert.ok(h.draws.length > count);
  assert.deepEqual(h.commands, []);
});

test('a 400px viewport follows the player by default and camera/environment controls stay local', async t => {
  const h = await boot({ phase: 'fighting', width: 400, ready: [BASTION] }); t.after(() => h.close());
  await h.open(); await h.frame();
  assert.ok(h.draws.length > 0, 'the current arena must be rendered');
  assert.equal(h.draws.at(-1).options.mode, 'follow');
  assert.equal(h.draws.at(-1).options.selfId, SELF);
  assert.ok(h.draws.at(-1).options.cssWidth > 0 && h.draws.at(-1).options.cssWidth <= 400);
  const cameraName = h.document.querySelector('[data-war-arena-camera]').textContent;
  const motionName = h.document.querySelector('[data-war-arena-motion]').textContent;
  await h.click('[data-war-arena-camera]'); await h.frame();
  assert.equal(h.draws.at(-1).options.mode, 'overview');
  assert.equal(h.document.querySelector('[data-war-arena-camera]').textContent, cameraName, 'an aria-pressed toggle keeps its accessible name');
  await h.click('[data-war-arena-motion]'); await h.frame();
  assert.equal(h.draws.at(-1).options.paused, true);
  assert.equal(h.document.querySelector('[data-war-arena-motion]').textContent, motionName, 'an aria-pressed toggle keeps its accessible name');
  await h.click('[data-war-arena-motion]'); await h.frame();
  assert.equal(h.draws.at(-1).options.paused, false);
  assert.deepEqual(h.commands, [], 'camera and environment buttons must not send combat or territory orders');
});
