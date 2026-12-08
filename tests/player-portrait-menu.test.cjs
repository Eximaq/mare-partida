'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('../social-ui.js');
global.MareHierarchy=require('../hierarchy-system.js');
const Social=global.MareSocialUI,Hierarchy=require('../hierarchy-ui.js'),Party=require('../party-ui.js'),Coliseu=require('../coliseu-ui.js'),Rules=require('../coliseu-rules.js');
const SELF='11111111-1111-4111-8111-111111111111',PEER='22222222-2222-4222-8222-222222222222';
const self={id:SELF,name:'Capitão',level:20,hp:100,maxHp:100,connected:true,factionId:'pirate',classId:'gunner'},peer={...self,id:PEER,name:'Joãozinho'};
test.before(()=>{global.MareGameSession={data:{character:{id:SELF}}};});
test.after(()=>{delete global.MareGameSession;});

test('player portraits carry the correct safe social target and exclude the current character',()=>{
 const html=Social.portrait({...peer,name:'João "<Amigo>&"'});
 assert.match(html,/data-player-menu-id="22222222-2222-4222-8222-222222222222"/);
 assert.match(html,/data-player-menu-name="João &quot;&lt;Amigo&gt;&amp;&quot;"/);
 assert.match(html,/role="button"/);assert.match(html,/tabindex="0"/);
 assert.doesNotMatch(Social.portrait(self),/data-player-menu-id/);
 assert.equal(Social.playerMenuAttributes({name:'Sem identidade'}),'');
});

test('hierarchy portraits without synchronized art remain available through the same player menu',()=>{
 const html=Hierarchy.render({game:{...self,factionId:'pirate',hierarchyTier:1,hierarchyPlayerId:SELF},view:{status:'ready',scope:'all',board:[{player_id:PEER,name:'Joãozinho',faction:'pirate',tier:1,class_id:'gunner',level:20,power:200},{player_id:SELF,name:'Capitão',faction:'pirate',tier:1,class_id:'gunner',level:20,power:200}]}});
 assert.match(html,/hierarchy-portrait-empty[^>]*data-player-menu-id="22222222-2222-4222-8222-222222222222"/);
 assert.match(html,/hierarchy-row-name[^>]*data-player-menu-id="22222222-2222-4222-8222-222222222222"/);
 assert.doesNotMatch(html,/data-player-menu-id="11111111-1111-4111-8111-111111111111"/);
});

test('party and Coliseum opponent portraits share the target while own portraits remain inert',()=>{
 const group={leaderId:SELF,members:[self,peer]};
 const party=Party.compact(group,false);
 assert.match(party,/data-party-portrait="22222222-2222-4222-8222-222222222222"[^>]*data-player-menu-id="22222222-2222-4222-8222-222222222222"/);
 assert.doesNotMatch(party,/data-player-menu-id="11111111-1111-4111-8111-111111111111"/);
 const coliseu=Coliseu.render('ranking',{self,ranking:[self,peer],history:[],pendingRewards:[]},{session:{available:true,controlled:true,data:{character:{id:SELF}}}});
 assert.match(coliseu,/coliseu-profile-face[^>]*data-player-menu-id="22222222-2222-4222-8222-222222222222"/);
 assert.doesNotMatch(coliseu,/data-player-menu-id="11111111-1111-4111-8111-111111111111"/);
});

test('season one has the requested beta label without changing its existing calendar',()=>{
 const first=Rules.season(Date.parse('2026-12-08T12:00:00Z'));
 assert.equal(first.name,'Temporada 1 - NOVA ERA - BETA TESTERS.');
 assert.equal(first.startsAt,'2026-12-06T03:00:00.000Z');assert.equal(first.endsAt,'2027-01-31T03:00:00.000Z');
 assert.equal(Rules.season(Date.parse('2027-02-01T12:00:00Z')).name,'Temporada 2');
});
