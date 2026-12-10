'use strict';

// Execute the shipped strategy UI. Only the server transport and native browser
// surfaces are replaced; selectors and interactions are the real player flow.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM, VirtualConsole } = require('jsdom');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const W = require('../kingdom-war.js');
const NOW = Date.parse('2026-12-05T17:10:00Z');
const ROOT = path.resolve(__dirname, '..');

function snapshot() {
  const person = (id, name, state = 'available') => ({ id, name, classId: 'sword', level: 100,
    crew: 'crew-one', online: true, present: true, state, appearance96: { bodyType: 'male' } });
  return {
    now: NOW, phase: 'open', times: W.calendar(NOW), arena: null,
    me: { id: 'captain', crew: 'crew-one', leader: true, registered: true,
      roster: ['captain', 'sailor', 'returning'], player: { present: true } },
    crews: [{ id: 'crew-one', name: 'Navegantes', tag: 'NAV', faction: 'pirate', valid: true },
      { id: 'crew-two', name: 'Guardiões', tag: 'GRD', faction: 'marine', valid: true }],
    roster: [person('captain', 'Capitão'), person('sailor', 'Navegante'), person('returning', 'Retornando', 'returning')],
    islands: W.islands.map(({ id }) => ({ id, owner: null, confirmed: null, queue: [], garrison: [], frozen: false, battle: null, window: null })),
    notes: [], offers: [], support: []
  };
}

async function boot(initial = snapshot()) {
  let state = structuredClone(initial), clock = 0;
  const timers = [], commands = [], painted = [], failures = [];
  const console = new VirtualConsole();
  console.on('jsdomError', error => failures.push(error));
  const dom = new JSDOM('<button id="modesMenuTrigger">Modos</button><nav id="modesQuickMenu"></nav>',
    { url: 'https://kingdom-strategy.invalid/', runScripts: 'outside-only', virtualConsole: console });
  const w = dom.window, d = w.document;
  Object.defineProperty(d, 'readyState', { get: () => 'complete' });
  Object.defineProperty(d, 'hidden', { get: () => false });
  Object.defineProperty(w.performance, 'now', { value: () => clock });
  w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  w.CSS = { escape: value => String(value).replace(/[^a-zA-Z0-9_-]/g, '\\$&') };
  w.setInterval = fn => { timers.push(fn); return timers.length; };
  w.requestAnimationFrame = () => 1; w.cancelAnimationFrame = () => {};
  w.HTMLElement.prototype.scrollIntoView = function () {};
  w.HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  const surfaces = new WeakMap();
  const surface = canvas => {
    if (!surfaces.has(canvas)) surfaces.set(canvas, createCanvas(canvas.width, canvas.height));
    return surfaces.get(canvas);
  };
  w.HTMLCanvasElement.prototype.getContext = function () { return surface(this).getContext('2d'); };
  w.HTMLCanvasElement.prototype.toDataURL = function () { return surface(this).toDataURL('image/png'); };
  w.MareKingdomWar = W;
  w.MareKingdomWarPresentation = { create: () => ({
    name: () => 'Bastião dos Reinos', state: () => 'ready', prepare: async () => true, pause() {}
  }) };
  w.MarePaperDoll96Lobby = { create: () => ({ draw() {} }), portraitPlayer: p => p };
  w.MareSocialUI = { createPortraits: () => (surface, p) => { painted.push(p.id); surface.dataset.ready = 'true'; } };
  w.MareGameSession = {
    controlled: true, data: { character: { id: 'captain' } },
    async api() { return { ...structuredClone(state), now: initial.now + clock }; },
    async command(action, payload) { commands.push({ action, payload: structuredClone(payload) }); }
  };
  w.eval(fs.readFileSync(path.join(ROOT, 'crew-flag.js'), 'utf8'));
  w.eval(fs.readFileSync(path.join(ROOT, 'crew-vessel.js'), 'utf8'));
  w.eval(fs.readFileSync(path.join(ROOT, 'kingdom-war-ui.js'), 'utf8'));
  const flush = async () => { await new Promise(resolve => setImmediate(resolve)); assert.deepEqual(failures, []); };
  const click = async selector => { const element = d.querySelector(selector); assert.ok(element, selector); element.click(); await flush(); return element; };
  await click('.war-entry');
  return { w, d, commands, painted, flush, click,
    async poll(next = state) { state = structuredClone(next); clock += 1800; for (const fn of timers) fn(); await flush(); },
    close: () => dom.window.close() };
}

test('selecting attackers updates the count and survives polling without replacing the focused checkbox', async t => {
  const h = await boot(); t.after(h.close);
  await h.click('[data-war-op="select-attack"]');
  assert.equal(h.d.querySelector('[data-war-op="apply"]').disabled, true, 'empty formations cannot be submitted');
  const checkbox = h.d.querySelector('[name="war-member"][value="captain"]');
  checkbox.focus(); checkbox.click(); await h.flush();
  assert.equal(h.d.querySelector('[data-war-selection-count]')?.textContent, '1/12');
  assert.equal(h.d.querySelector('[data-war-op="apply"]').disabled, false);
  const orders = h.d.querySelector('.war-orders'); orders.scrollTop = 142;
  await h.poll();
  assert.equal(h.d.querySelector('[name="war-member"][value="captain"]'), checkbox, 'polling must preserve the active selection element');
  assert.equal(h.d.activeElement, checkbox);
  assert.equal(orders.scrollTop, 142);
  assert.equal(checkbox.checked, true);
  assert.equal(h.d.querySelector('[name="war-member"][value="returning"]').disabled, true);
  await h.click('[data-war-op="apply"]');
  assert.deepEqual(h.commands, [{ action: 'war.execute', payload: { op: 'attack', members: ['captain'], territory: 'loguetown' } }]);
});

test('island selection preserves the persistent sailing layer', async t => {
  const h = await boot(); t.after(h.close);
  const sailing = h.d.createElement('div'); sailing.className = 'war-voyages';
  h.d.querySelector('.war-map').append(sailing);
  await h.click('[data-war-island="dawn"]');
  assert.equal(sailing.isConnected, true, 'a map redraw must not restart boats already sailing');
  assert.equal(h.d.querySelectorAll('[data-war-island]').length, 9);
});

test('an occupied enemy island shows real defender identities and paints their portraits', async t => {
  const state = snapshot(), island = state.islands.find(i => i.id === 'loguetown');
  Object.assign(island, { owner: 'crew-two', confirmed: 'crew-two', garrison: [
    { id: 'enemy', crew: 'crew-two', name: 'Guarda do Porto', classId: 'gunner', level: 120,
      online: true, appearance96: { bodyType: 'female' }, hideHeadgear: true }
  ] });
  const h = await boot(state); t.after(h.close);
  assert.ok(h.d.querySelector('.war-island-garrison [data-war-portrait="enemy"]'), 'map identifies the installed defender');
  assert.ok(h.d.querySelector('.war-garrison [data-war-portrait="enemy"]'), 'island details show the defender face');
  assert.match(h.d.querySelector('.war-garrison').textContent, /Guarda do Porto/);
  assert.ok(h.painted.includes('enemy'), 'portrait resolver must include public island defenders, not only the local roster');
});

test('an unavailable selected member is removed while the remaining selection keeps its focus and scroll', async t => {
  const state = snapshot(), h = await boot(state); t.after(h.close);
  await h.click('[data-war-op="select-attack"]');
  await h.click('[name="war-member"][value="captain"]');
  await h.click('[name="war-member"][value="sailor"]');
  h.d.querySelector('[name="war-member"][value="sailor"]').focus();
  h.d.querySelector('.war-orders').scrollTop = 110;
  state.roster[0].state = 'returning';
  await h.poll(state);
  assert.equal(h.d.querySelector('[data-war-selection-count]')?.textContent, '1/12');
  assert.equal(h.d.activeElement?.value, 'sailor');
  assert.equal(h.d.querySelector('.war-orders').scrollTop, 110);
  await h.click('[data-war-op="apply"]');
  assert.deepEqual(h.commands[0].payload.members, ['sailor']);
});

test('the visible island countdown keeps the map available during boarding and opens the arena at departure', async t => {
  const state = snapshot(), island = state.islands.find(i => i.id === 'loguetown');
  island.battle = { id: 'battle-42', crew: 'crew-one', phase: 'loading', startsAt: NOW + 5000,
    until: NOW + 20000, attackers: 2, defenders: 1 };
  state.arena = { ...island.battle, mapId: W.rules.arena, ready: true, actors: [], preview: [] };
  const h = await boot(state); t.after(h.close);
  const departure = h.d.querySelector('[data-war-departure]');
  assert.equal(departure.hidden, false);
  assert.equal(departure.textContent, 'Ataque em 5 s');
  assert.equal(h.d.querySelector('.war-arena').hidden, true, 'the map remains in view while boats arrive');
  await h.poll();
  assert.equal(h.d.querySelector('[data-war-departure]').textContent, 'Ataque em 4 s');
  await h.poll(); await h.poll();
  assert.equal(h.d.querySelector('.war-arena').hidden, false);
  assert.equal(h.d.querySelector('[data-war-departure]').textContent, 'Aguardando jogadores…');
  assert.deepEqual(h.commands, [], 'the display does not issue another attack');
});

test('retained journey history does not show an arrival wait after the island is already defended', async t => {
  const state = snapshot(), island = state.islands.find(i => i.id === 'loguetown');
  Object.assign(island, { owner: 'crew-one', confirmed: 'crew-one', garrison: [state.roster[0]] });
  state.voyages = [{ id: 'captain', name: 'Capitão', crew: 'crew-one', journey: {
    from: 'port', to: 'loguetown', startedAt: NOW - 6000, arrivesAt: NOW - 1000, kind: 'occupy'
  } }];
  const h = await boot(state); t.after(h.close);
  assert.equal(h.d.querySelector('[data-war-departure]').hidden, true);
});

test('automatic incoming defense shows its arrival time without presenting the fallback deadline as a wait', async t => {
  const state = snapshot(), island = state.islands.find(i => i.id === 'loguetown');
  Object.assign(island, { owner: 'crew-one', window: { until: NOW + 90000, kind: 'capture' } });
  state.voyages = [{ id: 'captain', name: 'Capitão', crew: 'crew-one', journey: {
    from: 'port', to: 'loguetown', startedAt: NOW, arrivesAt: NOW + 5000, kind: 'occupy'
  } }];
  const h = await boot(state); t.after(h.close);
  assert.equal(h.d.querySelector('.war-deadline'), null, 'arrival is the action timer; the technical fallback is not another preparation stage');
  assert.equal(h.d.querySelector('[data-war-departure]').textContent, 'Chegada em 5 s');
  state.voyages = [];
  await h.poll(state);
  assert.ok(h.d.querySelector('.war-deadline'), 'an abandoned island still explains the actual deadline to provide defense');
  island.garrison = [{ ...state.roster[0], crew: 'crew-one', online: true }];
  await h.poll(state);
  assert.equal(h.d.querySelector('.war-deadline'), null, 'an installed own defender is ready to confirm, not waiting for the deadline');
});

test('choosing across roster pages keeps selections and removes an unavailable member on a hidden page', async t => {
  const state = snapshot();
  state.roster = Array.from({ length: 12 }, (_, i) => ({ ...state.roster[0], id: 'member-' + i, name: 'Navegante ' + i }));
  state.me.roster = state.roster.map(p => p.id);
  const h = await boot(state); t.after(h.close);
  await h.click('[data-war-op="select-attack"]');
  assert.equal(h.d.querySelectorAll('[name="war-member"]').length, 6, 'the formation fits without a scrolling roster');
  await h.click('[name="war-member"][value="member-0"]');
  await h.click('[data-war-op="roster-next"]');
  await h.click('[name="war-member"][value="member-7"]');
  state.roster[0].state = 'garrison'; state.roster[0].at = 'dawn';
  await h.poll(state);
  assert.equal(h.d.querySelector('[name="war-member"][value="member-7"]').checked, true);
  assert.equal(h.d.querySelector('[data-war-selection-count]').textContent, '1/12');
  assert.equal(h.d.querySelector('[name="war-member"][value="member-0"]'), null, 'polling must preserve the current page');
  await h.click('[data-war-op="apply"]');
  assert.deepEqual(h.commands[0].payload.members, ['member-7'], 'a defender on a hidden page cannot join the attack');
});

test('select all considers every roster page while leaving installed defenders unavailable', async t => {
  const state = snapshot();
  state.roster = Array.from({ length: 12 }, (_, i) => ({ ...state.roster[0], id: 'member-' + i, name: 'Navegante ' + i,
    state: i === 9 ? 'garrison' : 'available', at: i === 9 ? 'dawn' : null }));
  state.me.roster = state.roster.map(p => p.id);
  const h = await boot(state); t.after(h.close);
  await h.click('[data-war-op="select-attack"]');
  await h.click('[data-war-op="select-all"]');
  assert.equal(h.d.querySelector('[data-war-selection-count]').textContent, '11/12');
  await h.click('[data-war-op="roster-next"]');
  assert.equal(h.d.querySelector('[name="war-member"][value="member-9"]').disabled, true);
  assert.equal(h.d.querySelector('[name="war-member"][value="member-11"]').checked, true);
  await h.click('[data-war-op="apply"]');
  assert.deepEqual(h.commands[0].payload.members, ['member-0','member-1','member-2','member-3','member-4','member-5','member-6','member-7','member-8','member-10','member-11']);
});

test('a territory update preserves other island controls and shows the owner faction as visible text', async t => {
  const state = snapshot(), h = await boot(state); t.after(h.close);
  const dawn = h.d.querySelector('[data-war-island="dawn"]');
  const sixis = h.d.querySelector('[data-war-island="sixis"]');
  Object.assign(state.islands.find(i => i.id === 'sixis'), { owner: 'crew-two', confirmed: 'crew-two' });
  await h.poll(state);
  assert.equal(h.d.querySelector('[data-war-island="dawn"]'), dawn, 'unrelated status changes must not replace map controls');
  assert.equal(h.d.querySelector('[data-war-island="sixis"]'), sixis, 'ownership updates preserve the focusable island');
  assert.match(sixis.textContent, /Guardiões/);
  assert.match(sixis.querySelector('.war-owner-faction').textContent, /Marinha/);
});

test('island flags preserve the crew editor palette and its thirty-two-pixel grid', async t => {
  const state = snapshot();
  state.crews[0].flag = '3'.repeat(1024);
  Object.assign(state.islands.find(i => i.id === 'dawn'), { owner: 'crew-one', confirmed: 'crew-one' });
  const h = await boot(state); t.after(h.close);
  const image = h.d.querySelector('[data-war-island="dawn"] img[data-war-crew-flag]');
  assert.ok(image, 'territory identity must use the shared crew flag image');
  const decoded = await loadImage(image.src);
  assert.equal(decoded.width, 32); assert.equal(decoded.height, 32);
  const canvas = createCanvas(32, 32), ctx = canvas.getContext('2d'); ctx.drawImage(decoded, 0, 0);
  assert.deepEqual([...ctx.getImageData(31, 31, 1, 1).data], [181, 45, 56, 255], 'palette index 3 is carmine, not an RGBA quartet');
});
