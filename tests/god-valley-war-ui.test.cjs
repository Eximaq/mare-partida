'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const file=path.join(__dirname,'../god-valley-war-ui.js');
const UI=fs.existsSync(file)?require(file):{};
const now=Date.parse('2026-12-03T20:40:00Z');
const ready={available:true,controlled:true,factionId:'pirate',mapId:'lobby',hp:1000};
const data={available:true,serverNow:'2026-12-03T20:40:00Z',coins:45,registered:false,registration:null,canRegister:true,dailyParticipationLocked:false,
 policy:{maxPerFaction:5,maxParticipants:20,maxCoins:10,fragmentCost:30},
 event:{status:'registration',roomIndex:2,roomCount:3,editionId:'god-valley:2026-12-03',counts:{pirate:4,marine:5,revolutionary:2,government:5},averages:{},bonus:{},scores:{},globalAverage:null,...{id:'god-valley:2026-12-03:2',registrationOpensAt:'2026-12-03T20:30:00Z',startsAt:'2026-12-03T21:00:00Z',endsAt:'2026-12-03T21:20:00Z'}},
 shop:[{branch:'observation',price:30,name:'Fragmento de Haki da Observação'},{branch:'armament',price:30,name:'Fragmento de Haki do Armamento'}],arena:null,reward:null};

test('registration requires the current server window, control and a free slot in the player faction',()=>{
 assert.equal(typeof UI.model,'function','God Valley needs a real server-driven panel model');
 assert.equal(UI.model(data,ready,now).canRegister,true);
 assert.equal(UI.model(data,{...ready,factionId:'marine'},now).canRegister,false);
 assert.equal(UI.model(data,{...ready,controlled:false},now).canRegister,false);
 assert.equal(UI.model(data,{...ready,busy:true},now).canRegister,false);
 assert.equal(UI.model(data,{...ready,mapId:'dawn'},now).canRegister,false);
 assert.equal(UI.model(data,{...ready,hp:0},now).canRegister,false);
 assert.equal(UI.model({...data,event:{...data.event,status:'active'}},ready,now).canRegister,false);
 assert.equal(UI.model(data,ready,Date.parse(data.event.startsAt)).canRegister,false);
 assert.equal(UI.model({...data,registered:true},ready,now).canRegister,false);
 assert.equal(UI.model({...data,registered:true},ready,now).canUnregister,true);
});

test('shop renders the actual wallet and only enables an affordable known Haki branch',()=>{
 assert.equal(typeof UI.model,'function');
 const m=UI.model(data,ready,now);
 assert.deepEqual(m.products.map(x=>[x.branch,x.price,x.canBuy]),[['observation',30,true],['armament',30,true]]);
 assert.equal(UI.model({...data,coins:29},ready,now).products.some(x=>x.canBuy),false);
 assert.equal(UI.model(data,{...ready,pending:true},now).products.some(x=>x.canBuy),false);
 const html=UI.render({...data,shop:[...data.shop,{branch:'admin',price:0,name:'<script>unsafe</script>'}]},ready,'shop',now);
 assert.match(html,/45/);
 assert.equal((html.match(/data-god-valley-buy=/g)||[]).length,2);
 assert.doesNotMatch(html,/<script>|data-god-valley-buy="admin"/);
});

test('war panel displays four faction counts, Brasília schedule and a capped reward explanation',()=>{
 assert.equal(typeof UI.render,'function');
 const html=UI.render(data,ready,'war',now);
 for(const name of ['PIRATA','MARINHA','REVOLUCIONÁRIO','GOVERNO MUNDIAL'])assert.ok(html.includes(name));
 assert.match(html,/4\s*\/\s*5/);
 assert.match(html,/16\s*\/\s*20/);
 assert.match(html,/Sala 2/);
 assert.match(html,/3 salas nesta edição/);
 assert.match(html,/18h/);
 assert.match(html,/Brasília/);
 assert.match(html,/10 moedas/);
 assert.match(html,/data-god-valley-op="register"/);
 assert.doesNotMatch(html,/data-good-valley-enter|Good Valley/);
});

test('closed or unavailable war does not imply live rewards, while its shop remains separate',()=>{
 assert.equal(typeof UI.model,'function');
 assert.equal(UI.model(null,ready,now).canRegister,false);
 assert.equal(UI.model(null,ready,now).products.length,0);
 const ended={...data,event:{...data.event,status:'cancelled'},reward:null};
 assert.equal(UI.model(ended,ready,now).canRegister,false);
 assert.match(UI.render(ended,ready,'war',now),/20 participantes/);
 assert.equal(UI.model(ended,ready,now).products.every(x=>x.canBuy),true);
 const active={...data,event:{...data.event,status:'active'},registered:true,registration:{factionId:'pirate',status:'active'},arena:{id:'arena',mapId:'good-valley',endsAt:data.event.endsAt,actors:[]}};
 assert.equal(UI.model(active,ready,now).canLeave,true);
 assert.doesNotMatch(UI.model(active,ready,now).reason,/Esteja online no início/);
 assert.match(UI.render(active,{...ready,busy:true},'war',now),/data-god-valley-op="leave" disabled/);
});

test('room vacancies stay local and a full faction waits until the current room fills',()=>{
 const waiting=UI.model(data,{...ready,factionId:'marine'},now);
 assert.equal(waiting.canRegister,false);
 assert.match(waiting.reason,/5 vagas/);
 assert.match(waiting.reason,/sala completar 20/);
 assert.equal(waiting.total,16,'roomCount must not multiply the shown roster');
 const next={...data,event:{...data.event,roomIndex:4,roomCount:4,counts:{pirate:0,marine:0,revolutionary:0,government:0}}};
 const html=UI.render(next,ready,'war',now);
 assert.equal(UI.model(next,ready,now).canRegister,true);
 assert.match(html,/Sala 4/);
 assert.match(html,/0\s*\/\s*20 participantes/);
 assert.doesNotMatch(html,/80 participantes|20 vagas da sua facção|20 inscrições de cada facção/);
 const hiddenCount=UI.render({...next,event:{...next.event,roomCount:undefined}},ready,'war',now);
 assert.doesNotMatch(hiddenCount,/salas nesta edição/);
});

test('leaving the daily edition never offers a second room, and active HUD names the assigned room',()=>{
 const left={...data,registration:{factionId:'pirate',status:'left'}};
 assert.equal(UI.model(left,ready,now).canRegister,false);
 assert.match(UI.model(left,ready,now).reason,/participação nesta edição/);
 const active={...data,event:{...data.event,status:'active'},registered:true,registration:{factionId:'pirate',status:'active'},arena:{id:data.event.id,editionId:data.event.editionId,mapId:'good-valley',endsAt:data.event.endsAt}};
 assert.match(UI.combat(active,{...ready,mapId:'good-valley'}),/Sala 2/);
 assert.match(UI.render(active,ready,'shop',now),/10 moedas por dia/);
});

test('canonical server permission blocks another character of the same account without hiding its existing reservation',()=>{
 for(const flags of [{canRegister:false},{canRegister:undefined},{canRegister:true,dailyParticipationLocked:true}]){
  const blocked={...data,...flags};
  assert.equal(UI.model(blocked,ready,now).canRegister,false);
  assert.match(UI.render(blocked,ready,'war',now),/data-god-valley-op="register" disabled/);
  assert.equal(UI.model(blocked,ready,now).products.every(p=>p.canBuy),true);
 }
 const otherCharacter={...data,canRegister:false,dailyParticipationLocked:true};
 assert.match(UI.model(otherCharacter,ready,now).reason,/conta já tem uma participação/);
 const own={...otherCharacter,registered:true,registration:{factionId:'pirate',status:'registered'}};
 assert.equal(UI.model(own,ready,now).canUnregister,true);
 assert.match(UI.model(own,ready,now).reason,/vaga está reservada na Sala 2/);
});
