'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const UI=require('../weekly-boss-ui.js');
const now=Date.parse('2026-12-05T12:00:00Z');
const state={available:true,controlled:true,mapId:'lobby',hp:100,level:1};
const schedule={timezone:'America/Sao_Paulo',entries:[
 {bossId:'akainu',weekday:0,hour:21,configured:true,durationMinutes:60,nextStartsAt:'2026-12-07T00:00:00.000Z'},
 {bossId:'aokiji',weekday:2,hour:21,configured:true,durationMinutes:60,nextStartsAt:'2026-12-09T00:00:00.000Z'},
 {bossId:'kizaru',weekday:4,hour:21,configured:false,durationMinutes:null,nextStartsAt:'2026-12-11T00:00:00.000Z'}
]};
const lootRules={rankBChance:.01,hakiChance:.01,armamentShare:.5};

test('the public roster displays the server calendar without enabling entry ahead of opening',()=>{
 const model=UI.model({events:[],schedule},state,undefined,now);
 assert.deepEqual(model.cards.map(c=>c.schedule),['Domingo · 21h','Terça-feira · 21h','Quinta-feira · 21h']);
 assert.equal(model.canJoin,false);
 assert.equal(model.cards[2].label,'Em preparação');
 const html=UI.render({events:[],schedule},state,'aokiji',now);
 assert.match(html,/08\/12/);
 assert.doesNotMatch(html,/Abertura manual|Sem data definida/);
});

test('each admiral shows the canonical reward rules even before a scheduled occurrence exists',()=>{
 for(const id of ['akainu','aokiji','kizaru']){
  const html=UI.render({events:[],schedule,lootRules},state,id,now);
  assert.match(html,/Fragmento de Akuma no Mi · Rank B/);
  assert.match(html,/Fragmento de Haki do Armamento/);
  assert.match(html,/Fragmento de Haki da Observação/);
 }
});

test('operators can rehearse and configure but cannot trigger a manual official opening',()=>{
 const html=UI.renderAdmin({events:[],schedule,canManage:true,marinefordReady:true,profiles:{akainu:{balanceApproved:true}}},state,'akainu');
 assert.match(html,/data-weekly-op="test"/);
 assert.match(html,/id="weeklyBossConfig"/);
 assert.doesNotMatch(html,/data-weekly-op="activate"/);
 assert.match(html,/Abertura automática/);
 assert.match(html,/Domingo · 21h/);
});
