'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');
const source = fs.readFileSync(path.join(__dirname, '..', 'social-ui.js'), 'utf8');

function server() {
  let session = null, sequence = 0;
  const history = [];
  const names = {a: 'Navegante A', b: 'Navegante B', c: 'Observador'};
  const reads = [];
  const project = id => session && [session.initiatorId, session.targetId].includes(id) ? {
    ...session, partnerName: names[id === session.initiatorId ? session.targetId : session.initiatorId],
    ownItems: [], peerItems: [], ownLocked: false, peerLocked: false,
    ownConfirmed: false, peerConfirmed: false, offerVersion: 0,
  } : null;
  return {
    names, reads,
    async read(id, query) {
      reads.push([id, query.view]);
      const trade = project(id);
      if (query.view === 'badge') return {
        incomingInvites: trade?.status === 'pending' && session.targetId === id ? [{
          id: trade.id, kind: 'trade', name: names[session.initiatorId], expiresAt: trade.expiresAt,
        }] : [],
        activeTradeId: trade?.status === 'active' ? trade.id : null,
        tradeInvites: trade?.status === 'pending' && session.targetId === id ? 1 : 0,
      };
      if (query.view === 'trade') return {
        trade, invites: trade?.status === 'pending' ? [trade] : [], eligibleItems: [], history: [...history],
      };
      return {friends: [], matches: [], incoming: [], outgoing: [], blocked: [], conversations: []};
    },
    async command(id, action, payload) {
      if (action === 'trade.invite') {
        assert(!session);
        const targetId = payload.targetId || Object.keys(names).find(key => names[key] === payload.name);
        assert(targetId && targetId !== id);
        session = {id: 'trade-' + ++sequence, status: 'pending', initiatorId: id, targetId, expiresAt: new Date(Date.now() + 60000).toISOString()};
      } else if (action === 'trade.respond') {
        assert.equal(payload.tradeId, session.id);
        assert.equal(id, session.targetId);
        if (payload.accept) session.status = 'active';
        else session = null;
      } else if (action === 'trade.cancel') {
        assert.equal(payload.tradeId, session.id);
        session = null;
      } else throw Error('Unexpected fixture command: ' + action);
      return {};
    },
    finish() {
      history.unshift({id: session.id, partnerName: 'Parceiro', completedAt: new Date().toISOString(), sent: [], received: []});
      session = null;
    },
  };
}

function tab(api, id) {
  const dom = new JSDOM('<div id="app"><button id="socialMenuTrigger">Social</button><section id="panelOverlay" class="hidden"><div id="dialogBody"></div></section><section id="chat"><div class="chat-tabs"></div><div id="gameLog"></div><form id="chatForm"><input id="chatInput"></form></section></div>', {runScripts: 'outside-only', url: 'https://kaizoku.invalid/game', pretendToBeVisual: true});
  const {window} = dom, doc = window.document;
  let tick = null, hidden = false, opens = 0, available = true;
  window.setInterval = fn => {tick = fn; return 1;};
  Object.defineProperty(doc, 'hidden', {get: () => hidden});
  window.eval(source);
  let ui;
  const open = panel => {
    assert.equal(panel, 'trade');
    opens++;
    doc.getElementById('panelOverlay').classList.remove('hidden');
    doc.getElementById('dialogBody').dataset.view = 'social-trade';
    ui.open(panel);
  };
  ui = window.MareSocialUI.create({
    body: doc.getElementById('dialogBody'), chat: doc.getElementById('chat'),
    available: () => available, canWrite: () => available, selfId: () => id, selfName: () => api.names[id],
    read: query => api.read(id, query), command: (action, payload) => api.command(id, action, payload),
    openPanel: open, item: item => item, category: () => 'materials', draw() {},
    faction: () => '', className: () => '', alert() {}, mailReceived() {},
  });
  return {
    dom, doc, ui, open,
    get opens() {return opens;},
    get visible() {return !doc.getElementById('panelOverlay').classList.contains('hidden');},
    close() {ui.close(); doc.getElementById('panelOverlay').classList.add('hidden');},
    identity(value) {id = value; available = !!value;},
    start() {ui.start();},
    async tick() {tick?.(); await settle();},
    async visibility(value) {hidden = value; doc.dispatchEvent(new window.Event('visibilitychange')); await settle();},
    submit(name) {
      doc.getElementById('socialTradeName').value = name;
      doc.querySelector('[data-social-form="trade"]').dispatchEvent(new window.Event('submit', {bubbles: true, cancelable: true}));
    },
  };
}
const settle = () => new Promise(resolve => setImmediate(resolve));

test('accepting a received invitation opens both accounts, preserves the window and respects explicit dismissal', async t => {
  const api = server(), a = tab(api, 'a'), b = tab(api, 'b'), c = tab(api, 'c');
  t.after(() => [a, b, c].forEach(x => x.dom.window.close()));
  a.start(); b.start(); c.start();
  a.open('trade'); await settle();
  a.submit(api.names.b); await settle();
  a.close();
  await b.ui.refreshBadge();
  assert.equal(b.doc.querySelectorAll('.activity-invite-card').length, 1);
  b.doc.querySelector('[data-answer="yes"]').click(); await settle();
  assert.equal(b.visible, true, 'accepting directly from the notification opens the recipient');
  await a.ui.refreshBadge(); await settle();
  assert.equal(a.visible, true, 'the inviter must open without manually returning to the trade menu');
  assert(a.doc.querySelector('.trade-desk-active'));
  assert(b.doc.querySelector('.trade-desk-active'));
  const opens = a.opens;
  const search = a.doc.getElementById('socialInventorySearch');
  search.focus(); search.value = 'meu rascunho';
  await a.ui.refreshBadge(); await a.tick();
  assert.equal(a.opens, opens, 'repeated badges must not reopen or steal focus');
  assert.equal(a.doc.activeElement.id, 'socialInventorySearch');
  assert.equal(a.doc.activeElement.value, 'meu rascunho');
  api.finish(); await a.tick(); await b.tick();
  assert.equal(a.visible, true); assert.equal(b.visible, true);
  assert.match(a.doc.querySelector('.trade-outcome').textContent, /Troca concluída/);
  a.close(); await a.ui.refreshBadge();
  assert.equal(a.visible, false, 'completion does not reopen an explicitly closed window');
  a.open('trade'); await settle(); a.submit(api.names.b); await settle(); a.close();
  await b.ui.refreshBadge(); b.doc.querySelector('[data-answer="yes"]').click(); await settle();
  await a.ui.refreshBadge(); await settle();
  assert.equal(a.visible, true, 'a new accepted session opens independently of the previous dismissal');
  a.close(); await a.ui.refreshBadge(); await a.tick();
  assert.equal(a.visible, false, 'explicitly closing an active session is respected');
  await c.ui.refreshBadge();
  assert.equal(c.visible, false, 'an unrelated account must not see this session');
});

test('returning to a background tab refreshes received invitations immediately', async t => {
  const api = server(), a = tab(api, 'a'), b = tab(api, 'b');
  t.after(() => [a, b].forEach(x => x.dom.window.close()));
  a.start(); b.start(); await settle();
  await b.visibility(true);
  await api.command('a', 'trade.invite', {name: api.names.b});
  await b.ui.refreshBadge();
  assert.equal(b.doc.querySelectorAll('.activity-invite-card').length, 0);
  await b.visibility(false);
  assert.equal(b.doc.querySelectorAll('.activity-invite-card').length, 1, 'visibility restores the invite without waiting for three polling ticks');
});

test('an accepted trade waits for a blocking confirmation before opening the inviter', async t => {
  const api = server(), a = tab(api, 'a'), b = tab(api, 'b');
  t.after(() => [a, b].forEach(x => x.dom.window.close()));
  a.start(); b.start(); await settle();
  const confirmation = a.doc.createElement('div');
  confirmation.className = 'confirmation-overlay';
  confirmation.innerHTML = '<button>Confirmar compra</button>';
  a.doc.body.append(confirmation);
  confirmation.firstChild.focus();
  await api.command('a', 'trade.invite', {name: api.names.b});
  await b.ui.refreshBadge();
  b.doc.querySelector('[data-answer="yes"]').click(); await settle();
  await a.ui.refreshBadge();
  assert.equal(a.visible, false, 'incoming acceptance must not replace the panel behind a blocking confirmation');
  assert.equal(a.doc.activeElement, confirmation.firstChild);
  confirmation.remove();
  await a.ui.refreshBadge(); await settle();
  assert.equal(a.visible, true, 'the accepted session is deferred, not dismissed');
  assert(a.doc.querySelector('.trade-desk-active'));
});

test('a late badge cannot open another character, and a fresh identity has its own dismissal state', async t => {
  const api = server(), a = tab(api, 'a');
  t.after(() => a.dom.window.close());
  await api.command('a', 'trade.invite', {targetId: 'b'});
  const active = (await api.read('b', {view:'badge'})).incomingInvites[0];
  await api.command('b', 'trade.respond', {tradeId:active.id, accept:true});
  const opens = a.opens, read = api.read;
  let release;
  api.read = async (id, query) => {
    const result = await read(id, query);
    if (id === 'a' && query.view === 'badge' && !release) return new Promise(resolve => {release = () => resolve(result);});
    return result;
  };
  const flight = a.ui.refreshBadge(); await settle();
  a.identity('c'); release(); await flight; await settle();
  assert.equal(a.visible, false, 'a response belonging to the former character must not open the current character');
  assert.equal(a.opens, opens);
  a.identity('a'); await a.ui.refreshBadge(); await settle();
  assert.equal(a.visible, true);
  a.close();
  a.identity('b'); await a.ui.refreshBadge(); await settle();
  assert.equal(a.visible, true, 'the same trade may open for its other participant after changing character');
  assert.equal(a.opens, opens + 2, 'the previous character dismissal must not suppress this identity');
});

test('a badge delivered after logout cannot reopen the HUD or consume a later login notification', async t => {
  const api = server(), a = tab(api, 'a');
  t.after(() => a.dom.window.close());
  await api.command('a', 'trade.invite', {targetId:'b'});
  const active = (await api.read('b', {view:'badge'})).incomingInvites[0];
  await api.command('b', 'trade.respond', {tradeId:active.id, accept:true});
  const read = api.read;
  let release;
  api.read = async (id, query) => {
    const result = await read(id, query);
    if (query.view === 'badge' && !release) return new Promise(resolve => {release = () => resolve(result);});
    return result;
  };
  const flight = a.ui.refreshBadge(); await settle();
  a.identity(null); release(); await flight; await settle();
  assert.equal(a.visible, false, 'logout invalidates the pending badge before it can open a window');
  assert.equal(a.opens, 0);
  a.identity('a'); await a.ui.refreshBadge(); await settle();
  assert.equal(a.visible, true, 'discarding a stale response must not dismiss the legitimate active trade');
  assert.equal(a.opens, 1);
});

test('an earlier trade badge cannot replace the dismissal state of a newly displayed trade', async t => {
  const api = server(), a = tab(api, 'a');
  t.after(() => a.dom.window.close());
  await api.command('a', 'trade.invite', {targetId:'b'});
  const first = (await api.read('b', {view:'badge'})).incomingInvites[0];
  await api.command('b', 'trade.respond', {tradeId:first.id, accept:true});
  await a.ui.refreshBadge(); await settle();
  const read = api.read;
  let release;
  api.read = async (id, query) => {
    const result = await read(id, query);
    if (id === 'a' && query.view === 'badge' && !release) return new Promise(resolve => {release = () => resolve(result);});
    return result;
  };
  const flight = a.ui.refreshBadge(); await settle();
  api.finish();
  await api.command('a', 'trade.invite', {targetId:'b'});
  const second = (await api.read('b', {view:'badge'})).incomingInvites[0];
  await api.command('b', 'trade.respond', {tradeId:second.id, accept:true});
  a.ui.open('trade'); await settle();
  assert.equal(a.doc.querySelector('[data-social-action="trade-cancel"]').dataset.socialId, second.id);
  release(); await flight; await settle();
  a.close(); const opens = a.opens;
  await a.ui.refreshBadge(); await settle();
  assert.equal(a.visible, false, 'closing the new trade stays effective after the older badge arrives');
  assert.equal(a.opens, opens);
});

test('an unseen old trade badge arriving after a newly displayed trade was closed is discarded', async t => {
  const api = server(), a = tab(api, 'a');
  t.after(() => a.dom.window.close());
  await api.command('a', 'trade.invite', {targetId:'b'});
  const first = (await api.read('b', {view:'badge'})).incomingInvites[0];
  await api.command('b', 'trade.respond', {tradeId:first.id, accept:true});
  const read = api.read;
  let release;
  api.read = async (id, query) => {
    const result = await read(id, query);
    if (id === 'a' && query.view === 'badge' && !release) return new Promise(resolve => {release = () => resolve(result);});
    return result;
  };
  const flight = a.ui.refreshBadge(); await settle();
  api.finish();
  await api.command('a', 'trade.invite', {targetId:'b'});
  const second = (await api.read('b', {view:'badge'})).incomingInvites[0];
  await api.command('b', 'trade.respond', {tradeId:second.id, accept:true});
  a.open('trade'); await settle();
  assert.equal(a.doc.querySelector('[data-social-action="trade-cancel"]').dataset.socialId, second.id);
  a.close(); const opens = a.opens;
  release(); await flight; await settle();
  assert.equal(a.visible, false, 'the late unknown session must not reopen the window after a newer observation');
  assert.equal(a.opens, opens);
  await a.ui.refreshBadge(); await settle();
  assert.equal(a.visible, false);
  assert.equal(a.opens, opens);
});
