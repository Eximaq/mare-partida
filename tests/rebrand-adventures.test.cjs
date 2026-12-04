'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('../ui-system.js');
const Contracts=require('../contracts-board.js');
const Voyage=require('../voyage-ui.js'),Prison=require('../prison-system.js');
const God=require('../god-valley-war-ui.js');
const Events=require('../weekly-boss-ui.js');
const now=Date.parse('2026-12-03T20:40:00Z');
const ready={available:true,controlled:true,factionId:'pirate',mapId:'lobby',hp:100};
const war={available:true,coins:45,canRegister:true,policy:{maxParticipants:20,maxPerFaction:5},event:{status:'registration',roomIndex:2,roomCount:3,registrationOpensAt:'2026-12-03T20:30:00Z',startsAt:'2026-12-03T21:00:00Z',counts:{pirate:4,marine:5,revolutionary:2,government:5}},shop:[{branch:'observation',price:30,name:'Observação'},{branch:'armament',price:30,name:'Armamento'}]};
test('room occupancy announces this room only, with no capacity inferred from room count',()=>{
 const html=God.render(war,ready,'war',now);
 assert.match(html,/role="progressbar"[^>]*aria-label="Participantes nesta sala"[^>]*aria-valuemax="20"[^>]*aria-valuenow="16"/);
 assert.match(html,/data-god-valley-op="register">/);
 const registered={...war,registered:true,canRegister:false,dailyParticipationLocked:true};
 const reserved=God.render(registered,ready,'war',now);
 assert.match(reserved,/data-god-valley-op="unregister">/);
 assert.doesNotMatch(reserved,/data-god-valley-op="register"/);
 assert.equal(God.model(registered,ready,now).products.every(p=>p.canBuy),true);
});
test('prison completion is based on cleared floors, while the next reward stays unclaimed',()=>{
 const html=Voyage.prison({system:Prison,game:{level:10,impelDown:{cleared:4,claimed:[1,2,3,4]}},floor:5,enemy:{floor:5,type:'helmeppo',name:'Helmeppo'}});
 assert.match(html,/role="progressbar"[^>]*aria-label="Andares concluídos"[^>]*aria-valuemax="100"[^>]*aria-valuenow="4"/);
 assert.match(html,/aria-label="Próximo marco">[\s\S]*Andar 5/);
 assert.doesNotMatch(html,/data-prison-claim="5"/);
});
test('contract section heading reflects the current period and its real objective count',()=>{
 const html=Contracts.render({period:'journey',quests:[{id:'crab',title:'Dawn',desc:'Objetivo',target:6},{id:'boss',title:'Chefe',desc:'Vencer',target:1}],progress:q=>q.id==='boss'?1:2});
 assert.match(html,/id="contractsListHeading">Contratos da jornada/);
 assert.match(html,/data-contract-list-count>2 contratos/);
 assert.match(html,/data-claim="boss"/);
 assert.doesNotMatch(html,/data-claim="crab"/);
});
test('event occupancy calls members participants rather than available seats',()=>{
 const event={id:'e',bossId:'akainu',mode:'official',mapId:'marineford',status:'active',openedAt:'2026-12-03T20:30:00Z',endsAt:'2026-12-03T21:30:00Z',minLevel:1,members:16,maxPlayers:16};
 const html=Events.render({events:[event]},ready,'akainu',now);
 assert.match(html,/Participantes 16 \/ 16/);
 assert.match(html,/Arena lotada/);
 assert.match(html,/data-weekly-op="join" data-event="e" disabled/);
});
