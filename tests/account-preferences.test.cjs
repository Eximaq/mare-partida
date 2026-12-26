'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {test} = require('node:test');

const first = 'a1783c9d-3c18-4e35-87cb-c26ffc244f15';
const second = 'b1783c9d-3c18-4e35-87cb-c26ffc244f15';

function browser(server, accountId, storage = new Map()) {
  const events = new EventTarget();
  const localStorage = {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: key => storage.delete(key)
  };
  const context = vm.createContext({
    URL, AbortSignal, TextEncoder, Event, CustomEvent, console, setTimeout, clearTimeout,
    localStorage, sessionStorage: localStorage, performance: {now: () => performance.now(), getEntriesByType: () => []},
    requestAnimationFrame: () => 1, cancelAnimationFrame() {},
    Audio: class {}, addEventListener() {},
    document: {
      baseURI: 'https://game.example/game', readyState: 'loading',
      documentElement: {dataset: {}}, body: {classList: {add() {}, contains() {return false;}}},
      addEventListener: events.addEventListener.bind(events),
      dispatchEvent: events.dispatchEvent.bind(events), querySelector() {}, getElementById() {}
    },
    fetch: async (url, options) => {
      if (url === '/v1/me') return Response.json({
        account: {id: accountId}, character: null, preferences: server.get(accountId) ?? null
      });
      if (url === '/v1/auth/csrf') return Response.json({csrfToken: 'fixture'});
      if (url === '/v1/me/preferences') {
        const {accountId: expected, patch, initial} = JSON.parse(options.body);
        assert.equal(expected, accountId);
        const preferences = {...(server.get(accountId) ?? initial), ...patch};
        server.set(accountId, preferences);
        return Response.json({preferences});
      }
      throw Error('Unexpected endpoint ' + url);
    }
  });
  const root = path.join(__dirname, '..');
  for (const name of ['apps/account-client/game-session.js', 'account-preferences.js', 'player-hub.js', 'audio-system.js']) {
    const source = path.join(root, name);
    if (name === 'account-preferences.js' && !fs.existsSync(source)) continue;
    vm.runInContext(fs.readFileSync(source, 'utf8'), context, {filename: name});
  }
  return context;
}

test('audio, interface and tutorial preferences load on another device after login', async () => {
  const server = new Map();
  const desktop = browser(server, first);
  await desktop.MareGameSession.load();
  desktop.MareAudio.setMuted(true);
  desktop.MareAudio.setEffectsVolume(.27);
  desktop.MarePlayerHub.saveInterface({hudMinimized: true, chatExpanded: false, tutorialStatus: 'complete'});
  desktop.MarePlayerHub.saveHudPositions({'portrait/block/mainMenu': {x: 20, y: 40}});
  await desktop.MareAccountPreferences?.flush();

  const mobile = browser(server, first);
  await mobile.MareGameSession.load();
  assert.equal(mobile.MareAudio.getState().muted, true);
  assert.equal(mobile.MareAudio.getState().effectsVolume, .27);
  assert.equal(mobile.MarePlayerHub.getPreferences().hudMinimized, true);
  assert.equal(mobile.MarePlayerHub.getPreferences().chatExpanded, false);
  assert.equal(mobile.MarePlayerHub.getPreferences().tutorialStatus, 'complete');
  assert.equal(mobile.MarePlayerHub.readHudPositions()['portrait/block/mainMenu'].y, 40);
});

test('existing browser preferences import once without leaking into a second account', async () => {
  const server = new Map();
  const shared = new Map([['mare-partida-audio-v1', JSON.stringify({muted: true, volume: .2})]]);
  const existing = browser(server, first, shared);
  await existing.MareGameSession.load();
  await existing.MareAccountPreferences?.flush();
  assert.equal(server.get(first)?.muted, true);
  const other = browser(server, second, shared);
  await other.MareGameSession.load();
  assert.equal(other.MareAudio.getState().muted, false);
  assert.equal(other.MareAudio.getState().volume, .30);
});
