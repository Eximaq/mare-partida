'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const ui=require('../crew-expedition-ui.js');
const materials=[{profession:'doctor',name:'Suprimentos Médicos Navais',amount:38,dailyAmount:10,dailyLimit:12,contributors:1}];
const ready={available:true,status:'ready',canEnter:true,remainingMs:90000,bestDamage:12500,todayDamage:0,resetsAt:'2026-12-11T03:00:00.000Z',rules:{durationMs:90000,maxCoins:8},run:null};
test('ready entry explains the immortal timed target and offers the individual challenge',()=>{
 const html=ui.render({expedition:ready,materials,profession:'doctor',canWrite:true});
 assert.match(html,/Rei dos Mares/);assert.match(html,/90 s/);assert.match(html,/não morre/);
 assert.match(html,/<button[^>]*data-crew-action="expedition-enter"[^>]*>Desafiar<\/button>/);
 assert.doesNotMatch(html,/<button[^>]*data-crew-action="expedition-enter"[^>]*disabled/);assert.match(html,/12\.500/);
});
test('a used entry cannot start again and reports only the confirmed reward',()=>{
 const html=ui.render({expedition:{...ready,status:'finished',canEnter:false,todayDamage:50000,run:{status:'finished',damage:50000,coins:6,materials:10,profession:'doctor'}},materials,profession:'doctor',canWrite:true});
 assert.match(html,/Desafio concluído/);assert.match(html,/50\.000/);assert.match(html,/6 moedas/);assert.doesNotMatch(html,/data-crew-action="expedition-enter"/);
});
test('crew XP appears only when the server confirms a professional contribution',()=>{
 const base={...ready,status:'finished',canEnter:false,todayDamage:50000,run:{damage:50000,coins:6,materials:10,profession:'doctor',crewXp:40}};
 assert.match(ui.render({expedition:base,materials,profession:'doctor'}),/\+40 XP da Tripulação/);
 assert.doesNotMatch(ui.render({expedition:{...base,run:{...base.run,crewXp:0}},materials,profession:'doctor'}),/\+40 XP da Tripulação/);
});
test('an active encounter resumes without advertising a new daily entry',()=>{
 const html=ui.render({expedition:{...ready,status:'active',canEnter:false,remainingMs:45000,run:{id:'run',status:'active',damage:7200}},materials,profession:'doctor',canWrite:true});
 assert.match(html,/data-crew-action="expedition-resume"/);assert.match(html,/45 s/);assert.doesNotMatch(html,/data-crew-action="expedition-enter"/);
});
test('a completed previous day does not hide the new daily entry',()=>{
 const html=ui.render({expedition:{...ready,status:'finished',canEnter:true,run:{status:'completed',damage:50000,coins:6,materials:10}},materials,profession:'doctor',canWrite:true});
 assert.match(html,/<button[^>]*data-crew-action="expedition-enter"[^>]*>Desafiar<\/button>/);
 assert.doesNotMatch(html,/Nova entrada às/);
});
test('missing service state and read-only sessions cannot grant entry',()=>{
 const unavailable=ui.render({expedition:null,materials,canWrite:true});assert.match(unavailable,/indisponível/);assert.doesNotMatch(unavailable,/data-crew-action="expedition-enter"/);
 assert.match(ui.render({expedition:ready,materials,canWrite:false}),/<button[^>]*data-crew-action="expedition-enter"[^>]*disabled/);
});
test('recipes report shortfall and disallow an upgrade even with enough Berry',()=>{
 const costs=[{profession:'doctor',name:'Suprimentos Médicos Navais',required:40,available:38}];
 assert.equal(ui.materialsReady(costs),false);assert.match(ui.requirements(costs),/Faltam 2/);assert.equal(ui.materialsReady([{...costs[0],available:40}]),true);assert.equal(ui.materialsReady([{...costs[0],available:NaN}]),false);
});
test('the permanent stock and daily production remain distinct and escape names',()=>{
 const html=ui.materials([{...materials[0],name:'<img onerror=alert(1)>',amount:750,dailyAmount:12}]);assert.match(html,/750/);assert.match(html,/12\/12 hoje/);assert.match(html,/&lt;img/);assert.doesNotMatch(html,/<img onerror/);
});
test('supply purchase obeys the server price, weekly quota, balance and controller',()=>{
 const row={itemId:'laugh-tale-star',name:'Estrela de Laugh Tale',price:50,weeklyLimit:1,weeklyBought:0,remaining:1,bound:true};
 const html=ui.supplies([row],{balance:50,canWrite:true});assert.match(html,/>50</);assert.match(html,/1 \/ 1 disponível/);assert.doesNotMatch(html,/<button[^>]*disabled/);
 assert.match(ui.supplies([{...row,remaining:0}],{balance:100}),/<button[^>]*disabled/);assert.match(ui.supplies([row],{balance:49}),/<button[^>]*disabled/);assert.match(ui.supplies([row],{balance:100,canWrite:false}),/<button[^>]*disabled/);
});
