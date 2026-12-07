'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {closeInitialJournal, journalCloseAccepted} = require('./helpers/close-initial-journal.cjs');

function acceptedState(overrides = {}) {
  return {
    sameDocument: true, sameURL: true, sameSession: true, sameCharacter: true,
    initialOpen: true, initiallyAuthenticated: true, trustedClicks: 1,
    panelPresent: true, samePanel: true, hiddenClass: true, panelHidden: true,
    authenticated: true, controlled: true, mapId: 'lobby', controlsUsable: true,
    ...overrides,
  };
}

function clickTimeout() {
  const error = new Error('locator.click: Timeout 30000ms exceeded.\n- performing click action');
  error.name = 'TimeoutError';
  return error;
}

// These doubles exercise only the automation recovery boundary. The separate
// authenticated browser suite remains the evidence that the game really closes.
function pageWithState(state, error) {
  const calls = [];
  const page = {
    calls,
    locator(selector) {
      return {
        async waitFor(options) { calls.push([selector, options.state]); },
        async click() { calls.push([selector, 'click']); if (error) throw error; },
      };
    },
    async evaluate(fn) {
      calls.push(['evaluate', fn.name]);
      return fn.name === 'readJournalCloseProbe' ? state : undefined;
    },
  };
  return page;
}

test('accepts a click-completion timeout only after the trusted click closed the same authenticated journal', async () => {
  const page = pageWithState(acceptedState(), clickTimeout()), recovered = [];
  const result = await closeInitialJournal(page, {onRecovery: state => recovered.push(state)});
  assert.equal(result.recovered, true);
  assert.equal(recovered.length, 1);
  assert.deepEqual(page.calls.filter(call => call[0].startsWith('#')), [
    ['#panelOverlay[data-ui-panel=journal]', 'visible'],
    ['#closePanel', 'click'],
    ['#panelOverlay[data-ui-panel=journal]', 'hidden'],
  ]);
});

test('successful click still requires both journal visibility assertions and the authenticated port', async () => {
  const page = pageWithState(acceptedState());
  assert.equal((await closeInitialJournal(page)).recovered, false);
  assert.deepEqual(page.calls.filter(call => call[0].startsWith('#')), [
    ['#panelOverlay[data-ui-panel=journal]', 'visible'],
    ['#closePanel', 'click'],
    ['#panelOverlay[data-ui-panel=journal]', 'hidden'],
  ]);
  await assert.rejects(closeInitialJournal(pageWithState(acceptedState({controlled: false}))), /authenticated port/);
});

test('each missing proof rejects timeout recovery, including detached panels and inert controls', async () => {
  const invalid = [
    null,
    ...['sameDocument', 'sameURL', 'sameSession', 'sameCharacter', 'initialOpen',
      'initiallyAuthenticated', 'panelPresent', 'samePanel', 'hiddenClass',
      'panelHidden', 'authenticated', 'controlled', 'controlsUsable'].map(key => acceptedState({[key]: false})),
    acceptedState({trustedClicks: 0}), acceptedState({trustedClicks: '1'}),
    acceptedState({mapId: 'quest-dungeons'}),
  ];
  for (const state of invalid) {
    assert.equal(journalCloseAccepted(state), false, JSON.stringify(state));
    const error = clickTimeout();
    await assert.rejects(closeInitialJournal(pageWithState(state, error)), actual => actual === error);
  }
});

test('a closed page or unreadable proof keeps the original click timeout', async () => {
  const error = clickTimeout(), page = pageWithState(acceptedState(), error);
  const evaluate = page.evaluate;
  page.evaluate = async fn => {
    if (fn.name === 'readJournalCloseProbe') throw new Error('Target page has been closed');
    return evaluate(fn);
  };
  await assert.rejects(closeInitialJournal(page), actual => actual === error);
});

test('non-timeout click errors remain fatal even with a closed panel', async () => {
  const error = new Error('browser disconnected');
  await assert.rejects(closeInitialJournal(pageWithState(acceptedState(), error)), actual => actual === error);
});

test('the initial journal must actually be visible before attempting any click', async () => {
  const page = pageWithState(acceptedState()), error = new Error('journal was never visible');
  page.locator = () => ({async waitFor() { throw error; }});
  await assert.rejects(closeInitialJournal(page), actual => actual === error);
  assert.deepEqual(page.calls, []);
});
