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
  for(const file of ['hierarchy-system.js','display-title-ui.js','player-hub.js'])window.eval(read(file));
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

function publicProfile(person, equipment=()=>[{key: 'weapon', slot: 'Arma principal', name: 'LV. 10 Espada de teste', icon: '', detail: {name: 'Espada de teste'}}]) {
  const dom = new JSDOM('<div id="app"><div id="dialogBody"></div><section id="chat"><div class="chat-tabs"></div><div id="gameLog"></div><form id="chatForm"><input id="chatInput"></form></section></div>', {runScripts: 'outside-only', url: 'https://kaizoku.invalid/game', pretendToBeVisual: true});
  const {window} = dom, document = window.document;
  for(const file of ['hierarchy-system.js','display-title-ui.js','social-ui.js'])window.eval(read(file));
  let ui;
  ui = window.MareSocialUI.create({
    body: document.getElementById('dialogBody'), chat: document.getElementById('chat'),
    available: () => true, canWrite: () => true, selfId: () => 'self', selfName: () => 'Navegante',
    read: async query => query.view === 'profile' ? {character: person} : {friends: [], matches: [], blocked: [], incoming: [], outgoing: []},
    command: async () => ({}), openPanel: id => ui.open(id), profileMode() {},
    item: x => x, faction: () => 'Pirata', className: () => 'Espadachim', identity: (_, name) => name,
    profileEquipment: equipment,
    draw() {}, alert() {}, mailReceived() {},
  });
  ui.openContact(person, 'profile');
  return {dom, window, ui, document,open(next){person=next;ui.openContact(person,'profile');}};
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

test('equipment pages retain every desktop item and move through four mobile items with limits and focus', async t => {
  const equipment=Array.from({length:8},(_,i)=>({key:'gear-'+i,slot:'Equipamento',name:'Peça de teste '+(i+1),detail:{name:'Peça de teste '+(i+1)}}));
  const ui=publicProfile(peer(),()=>equipment);t.after(()=>ui.dom.window.close());await settle();
  const visible=()=>[...ui.document.querySelectorAll('.social-profile-gear li.is-mobile-page-visible strong')].map(node=>node.textContent);
  const all=()=>ui.document.querySelectorAll('.social-profile-gear li');
  assert.equal(all().length,8,'all items remain available to desktop CSS');
  assert.deepEqual(visible(),equipment.slice(0,4).map(item=>item.name));
  assert.equal(ui.document.querySelector('.social-gear-pagination').getAttribute('aria-label'),'Páginas de equipamentos');
  assert.equal(ui.document.querySelector('.social-gear-pagination [role="status"]').textContent,'1 / 2');
  assert.equal(ui.document.querySelector('[data-social-action="profile-gear-page"][data-social-id="-1"]').disabled,true);
  ui.document.querySelector('[data-social-action="profile-gear-page"][data-social-id="1"]').click();
  assert.equal(all().length,8);assert.deepEqual(visible(),equipment.slice(4).map(item=>item.name));
  assert.equal(ui.document.querySelector('.social-gear-pagination [role="status"]').textContent,'2 / 2');
  assert.equal(ui.document.querySelector('[data-social-action="profile-gear-page"][data-social-id="2"]').disabled,true);
  assert.equal(ui.document.activeElement,ui.document.querySelector('.social-profile-tabs [data-social-id="gear"]'));
  for(const invalid of ['-1','2','1.5','invalid']){
    const previous=ui.document.querySelector('.social-gear-pagination button');previous.dataset.socialId=invalid;previous.click();
    assert.equal(ui.document.querySelector('.social-gear-pagination [role="status"]').textContent,'2 / 2','an invalid page must not alter the visible equipment');
  }
  ui.document.querySelector('[data-social-action="profile-tab"][data-social-id="titles"]').click();
  ui.document.querySelector('[data-social-action="profile-tab"][data-social-id="gear"]').click();
  assert.deepEqual(visible(),equipment.slice(4).map(item=>item.name),'visiting Titles keeps the current equipment page');
  ui.document.querySelector('[data-social-action="profile-gear-page"][data-social-id="0"]').click();
  assert.deepEqual(visible(),equipment.slice(0,4).map(item=>item.name));
  ui.document.querySelector('[data-social-action="profile-gear-page"][data-social-id="1"]').click();
  ui.open(peer({id:'another-peer'}));await settle();
  assert.deepEqual(visible(),equipment.slice(0,4).map(item=>item.name),'a different character opens on its first equipment page');
});

test('an equipment refresh clamps the mobile page and removes pagination when only four or fewer remain', async t => {
  const equipment=Array.from({length:8},(_,i)=>({key:'gear-'+i,slot:'Equipamento',name:'Peça de teste '+(i+1)}));
  const p=peer(),ui=publicProfile(p,()=>equipment);t.after(()=>ui.dom.window.close());await settle();
  const next=ui.document.querySelector('[data-social-action="profile-gear-page"][data-social-id="1"]');
  assert.ok(next,'eight pieces provide a second mobile page');next.click();
  equipment.splice(3);ui.open(p);await settle();
  assert.equal(ui.document.querySelector('.social-gear-pagination'),null);
  assert.equal(ui.document.querySelectorAll('.social-profile-gear li').length,3);
  assert.equal(ui.document.querySelectorAll('.social-profile-gear li.is-mobile-page-visible').length,3,'all remaining items must stay reachable after a page becomes empty');
  p.publicProfile.equipmentHidden=true;ui.open(p);await settle();
  assert.equal(ui.document.querySelector('.social-gear-pagination'),null);
  assert.equal(ui.document.querySelector('.social-profile-gear'),null);
});

test('public titles use the insignia of the viewed faction and unlocked tier', async t => {
  for(const [factionId,label] of [['government','Agente Oficial'],['marine','Marinheiro'],['pirate','Pirata Promissor'],['revolutionary','Guerrilheiro']]){
    const p=peer({factionId});
    p.publicProfile.title=label;
    p.publicProfile.titles={selected:'hierarchy-2',options:[{id:'hierarchy-1',label:'Primeira patente',gold:false},{id:'hierarchy-2',label,gold:false}]};
    const ui=publicProfile(p);t.after(()=>ui.dom.window.close());await settle();
    const active=ui.document.querySelector('.social-profile-active-title [data-rank-art]');
    assert.ok(active,'the selected title must display its existing rank insignia');
    assert.equal(active.dataset.rankArt,factionId+':2');
    assert.ok(active.style.getPropertyValue('--rank-sheet').includes('assets/ui/honors-hd/'+factionId+'-insignias.webp'));
    ui.document.querySelector('[data-social-id="titles"]').click();
    assert.equal(ui.document.querySelector('[data-public-title="hierarchy-1"] [data-rank-art]').dataset.rankArt,factionId+':1');
    assert.equal(ui.document.querySelector('[data-public-title="hierarchy-2"] [data-rank-art]').dataset.rankArt,factionId+':2');
    assert.equal(ui.document.querySelectorAll('[data-public-title]').length,2,'art must not expose any additional or locked title');
  }
});

test('special titles reuse the supporter crown and the corresponding Coliseu elo badges', async t => {
  const p=peer();
  p.publicProfile.title='Membro da Era de Ouro';
  p.publicProfile.titles={selected:'beta-golden-age',options:[
    {id:'beta-golden-age',label:'Membro da Era de Ouro',gold:true},
    {id:'coliseu-diamante',label:'Gladiador de Diamante',gold:false},
    {id:'coliseu-mestre',label:'Mestre do Coliseu',gold:false},
    {id:'coliseu-lenda',label:'Lenda do Coliseu',gold:false},
  ]};
  const ui=publicProfile(p);t.after(()=>ui.dom.window.close());await settle();
  const crown=ui.document.querySelector('.social-profile-active-title [data-title-icon="beta-golden-age"] .captain-gold-icon');
  assert.ok(crown,'the supporter title must use its existing crown');
  assert.equal(crown.style.getPropertyValue('--ci-x'),'2');assert.equal(crown.style.getPropertyValue('--ci-y'),'1');
  assert.ok(ui.document.querySelector('.social-profile-active-title .golden-display-title'));
  ui.document.querySelector('[data-social-id="titles"]').click();
  for(const elo of ['diamante','mestre','lenda']){
    const badge=ui.document.querySelector('[data-public-title="coliseu-'+elo+'"] .profile-title-icon img');
    assert.ok(badge,'the earned '+elo+' title must have its existing badge');
    assert.equal(badge.getAttribute('src'),'assets/ui/crew/elos/'+elo+'.webp');
    assert.equal(badge.getAttribute('alt'),'','the visible title provides the accessible name');
  }
});

test('the own profile keeps the selected title icon during live metric updates and changes it with the title', t => {
  const ui=ownProfile(async()=>true);t.after(()=>ui.dom.window.close());
  ui.game.factionId='government';ui.game.hierarchyTier=2;
  ui.game.displayTitles={selected:'hierarchy-2',options:[{id:'hierarchy-2',label:'Agente Oficial',gold:false},{id:'beta-golden-age',label:'Membro da Era de Ouro',gold:true}]};
  ui.snapshot.title='Agente Oficial';ui.render();
  const active=ui.window.document.querySelector('.captain-profile-title .profile-title-icon');
  assert.ok(active,'the own selected title must show its icon');
  assert.equal(active.querySelector('[data-rank-art]').dataset.rankArt,'government:2');
  ui.window.MarePlayerHub.refresh(ui.game,{power:3500},9000);
  assert.equal(ui.window.document.querySelector('.captain-profile-title .profile-title-icon'),active,'updating text metrics must not remove the insignia');
  ui.game.displayTitles.selected='beta-golden-age';ui.snapshot.title='Membro da Era de Ouro';
  ui.window.MarePlayerHub.refresh(ui.game,{power:3500},9000);
  assert.equal(ui.window.document.querySelector('.captain-profile-title .profile-title-icon').dataset.titleIcon,'beta-golden-age');
  assert.equal(ui.window.document.querySelector('.captain-profile-title [data-rank-art]'),null);
  assert.equal(ui.window.document.querySelector('.captain-profile-title [data-profile-value="title"]').textContent,'Membro da Era de Ouro');
});

test('unmapped special titles remain readable without borrowing a rank or constructing an image URL', async t => {
  const p=peer({factionId:'unknown'});
  p.publicProfile.title='<Título especial>';
  p.publicProfile.titles={selected:'special-unmapped',options:[{id:'special-unmapped',label:'<Título especial>',gold:false},{id:'hierarchy-99',label:'Outra homenagem',gold:false}]};
  const ui=publicProfile(p);t.after(()=>ui.dom.window.close());await settle();
  ui.document.querySelector('[data-social-id="titles"]').click();
  for(const row of ui.document.querySelectorAll('[data-public-title]')){
    assert.ok(row.querySelector('.profile-title-icon--generic'),'unknown title art must use the existing neutral title symbol');
    assert.equal(row.querySelector('[data-rank-art],img'),null,'unrecognized metadata must never become a rank or an image path');
  }
  assert.equal(ui.document.querySelector('[data-public-title="special-unmapped"] strong').textContent,'<Título especial>');
  assert.equal(ui.document.querySelector('título'),null);
});
