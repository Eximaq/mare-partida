'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const settle = () => new Promise(resolve => setImmediate(resolve));

function ownProfile(save) {
  const dom = new JSDOM('<main id="dialogBody"></main>', {runScripts: 'outside-only', url: 'https://kaizoku.invalid/game'});
  const {window} = dom;
  const game = {characterId: 'own-character', name: 'Navegante', level: 24, classId: 'sword', factionId: 'pirate', preferences: {hideItems: false}};
  const snapshot = {game, online: true, stats: {power: 3401}, equipment: []};
  window.eval(read('player-hub.js'));
  const render = () => {window.document.querySelector('main').innerHTML = window.MarePlayerHub.render('myprofile', snapshot);};
  window.MarePlayerHub.configure({redraw: render, setProfileBanner: id => save(id, snapshot.game)});
  render();
  return {dom, window, game, snapshot, render, click: selector => window.document.querySelector(selector)?.click()};
}

test('banner selection waits for persistence, updates the header and survives rendering again', async t => {
  let complete;
  const ui = ownProfile((id, game) => new Promise(resolve => {complete = () => {game.preferences.profileBanner = id; resolve(true);};}));
  t.after(() => ui.dom.window.close());
  ui.click('[data-profile-tab="custom"]');
  const buttons = [...ui.window.document.querySelectorAll('[data-profile-banner-choice]')];
  assert.equal(buttons.length, 3, 'three selectable test banners are available');
  assert.deepEqual(buttons.map(button => button.dataset.profileBannerChoice), ['ocean', 'ember', 'forest']);
  assert.equal(ui.window.document.querySelector('.captain-profile-banner').dataset.profileBanner, 'ocean');
  ui.click('[data-profile-banner-choice="ember"]');
  assert.equal(ui.game.preferences.profileBanner, undefined, 'pending writes must not alter authoritative state');
  assert.equal(ui.window.document.querySelector('[data-profile-banner-choice="forest"]').disabled, true);
  complete(); await settle();
  assert.equal(ui.window.document.querySelector('.captain-profile-banner').dataset.profileBanner, 'ember');
  assert.equal(ui.window.document.querySelector('[data-profile-banner-choice="ember"]').getAttribute('aria-pressed'), 'true');
  ui.render();
  assert.equal(ui.window.document.querySelector('.captain-profile-banner').dataset.profileBanner, 'ember');
});

test('a rejected banner save retains the previous color and permits retry', async t => {
  const ui = ownProfile(async () => {throw new Error('connection lost');});
  t.after(() => ui.dom.window.close());
  ui.game.preferences.profileBanner = 'forest'; ui.render();
  ui.click('[data-profile-tab="custom"]'); ui.click('[data-profile-banner-choice="ember"]');
  await settle();
  assert.equal(ui.window.document.querySelector('.captain-profile-banner').dataset.profileBanner, 'forest');
  assert.equal(ui.window.document.querySelector('[data-profile-banner-choice="ember"]').disabled, false);
  assert.match(ui.window.document.querySelector('[data-profile-banner-status]').textContent, /tente novamente/i);
});

test('a save from a previous character cannot lock or complete the next character\'s selection', async t => {
  const pending = [];
  const ui = ownProfile((id, game) => new Promise(resolve => pending.push(() => {game.preferences.profileBanner = id; resolve(true);})));
  t.after(() => ui.dom.window.close());
  ui.click('[data-profile-tab="custom"]'); ui.click('[data-profile-banner-choice="ember"]');
  ui.snapshot.game = {...ui.game, characterId: 'another-character', preferences: {profileBanner: 'forest'}};
  ui.render();
  assert.equal(ui.window.document.querySelector('[data-profile-banner-choice="ocean"]').disabled, false, 'the new character has its own pending state');
  ui.click('[data-profile-banner-choice="ocean"]');
  pending[0](); await settle();
  assert.equal(ui.window.document.querySelector('.captain-profile-banner').dataset.profileBanner, 'forest');
  assert.equal(ui.window.document.querySelector('[data-profile-banner-choice="ember"]').disabled, true, 'the new request must still be pending');
  pending[1](); await settle();
  assert.equal(ui.window.document.querySelector('.captain-profile-banner').dataset.profileBanner, 'ocean');
  assert.equal(ui.window.document.querySelector('[data-profile-banner-choice="ember"]').disabled, false);
});

function publicProfile(person) {
  const dom = new JSDOM('<div id="app"><div id="dialogBody"></div><section id="chat"><div class="chat-tabs"></div><div id="gameLog"></div><form id="chatForm"><input id="chatInput"></form></section></div>', {runScripts: 'outside-only', url: 'https://kaizoku.invalid/game', pretendToBeVisual: true});
  const {window} = dom, document = window.document;
  window.eval(read('social-ui.js'));
  let ui;
  ui = window.MareSocialUI.create({
    body: document.getElementById('dialogBody'), chat: document.getElementById('chat'),
    available: () => true, canWrite: () => true, selfId: () => 'self', selfName: () => 'Navegante',
    read: async query => query.view === 'profile' ? {character: person} : {friends: [], matches: [], blocked: [], incoming: [], outgoing: []},
    command: async () => ({}), openPanel: id => ui.open(id), profileMode() {},
    item: x => x, faction: () => 'Pirata', className: () => 'Espadachim', identity: (_, name) => name,
    profileEquipment: () => [{key: 'weapon', slot: 'Arma principal', name: 'LV. 10 Espada de teste', icon: '', detail: {name: 'Espada de teste'}}],
    draw() {}, alert() {}, mailReceived() {},
  });
  ui.openContact(person, 'profile');
  return {dom, window, ui, document};
}

const peer = overrides => ({id: 'peer', name: 'Capitã Aurora', level: 24, classId: 'sword', factionId: 'pirate', online: true, actions: {}, equipment: {}, publicProfile: {title: 'Pirata Novato', power: 3401, bounty: '859303', equipmentHidden: false, items: [], bannerId: 'forest', titles: {selected: 'hierarchy-1', options: [{id: 'hierarchy-1', label: 'Pirata Novato', gold: false}, {id: 'earned', label: '<Comandante>', gold: true}]}}, ...overrides});

test('public profile switches between actual equipment and unlocked titles without losing its banner', async t => {
  const ui = publicProfile(peer()); t.after(() => ui.dom.window.close());
  await settle();
  assert.equal(ui.document.querySelector('.social-profile-banner').dataset.profileBanner, 'forest');
  assert.match(ui.document.querySelector('.social-profile-gear').textContent, /Espada de teste/);
  const titleTab = ui.document.querySelector('[data-social-action="profile-tab"][data-social-id="titles"]');
  assert.ok(titleTab, 'Titles is a reachable adjacent section'); titleTab.click();
  assert.equal(ui.document.querySelector('.social-profile-gear'), null);
  assert.equal(ui.document.querySelectorAll('[data-public-title]').length, 2);
  assert.match(ui.document.querySelector('[data-public-title="hierarchy-1"]').textContent, /Em uso/);
  assert.equal(ui.document.querySelector('[data-public-title="earned"] strong').textContent, '<Comandante>');
  assert.equal(ui.document.querySelector('comandante'), null, 'public labels must be escaped');
  ui.document.querySelector('[data-social-action="profile-tab"][data-social-id="gear"]').click();
  assert.match(ui.document.querySelector('.social-profile-gear').textContent, /Espada de teste/);
  assert.equal(ui.document.querySelector('.social-profile-banner').dataset.profileBanner, 'forest');
});

test('public titles stay accessible when equipment is private and an unknown banner falls back safely', async t => {
  const p = peer(); p.publicProfile.equipmentHidden = true; p.publicProfile.bannerId = 'url(javascript:invalid)';
  const ui = publicProfile(p); t.after(() => ui.dom.window.close()); await settle();
  assert.match(ui.document.querySelector('.social-public-profile').textContent, /Equipamentos ocultos/);
  assert.doesNotMatch(ui.document.querySelector('.social-public-profile').textContent, /Espada de teste/);
  assert.equal(ui.document.querySelector('.social-profile-banner').dataset.profileBanner, 'ocean');
  ui.document.querySelector('[data-social-action="profile-tab"][data-social-id="titles"]')?.click();
  assert.equal(ui.document.querySelectorAll('[data-public-title]').length, 2);
});
