'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Sword=require('../sword-compendium.js');
const UI=require('../weekly-boss-ui.js');
const ready={available:true,controlled:true,level:100,mapId:'lobby',hp:1000};
const now=Date.parse('2026-11-28T23:10:00Z');
const official={
 id:'official',bossId:'akainu',mode:'official',mapId:'marineford',status:'active',
 openedAt:'2026-11-28T23:00:00Z',endsAt:'2026-11-29T00:00:00Z',
 minLevel:1,maxPlayers:16,members:3
};
const daily={
 boss:Sword.day(now).boss,status:'open',minLevel:1,maxPlayers:16,members:5,
 opensAt:'2026-11-28T23:00:00Z',endsAt:'2026-11-29T00:00:00Z'
};
const lootRules={rankBChance:.01,hakiChance:.01,armamentShare:.5};
test('weekly consultation shows three admirals and only permits the live matching event',()=>{
 const data={canManage:true,events:[official,{mode:'test',status:'active',id:'private'}],lootRules};
 const active=UI.model(data,ready,undefined,now);
 assert.deepEqual(active.cards.map(x=>x.name),['Akainu','Aokiji','Kizaru']);
 assert.equal(active.canJoin,true);
 assert.match(active.card.schedule,/20h – 21h/);
 for(const id of ['aokiji','kizaru']){
  const result=UI.model(data,ready,id,now);
  assert.equal(result.card.label,'Agenda indisponível');
  assert.equal(result.canJoin,false);
  assert.match(UI.render(data,ready,id,now),/data-weekly-op="join" data-event="" disabled/);
 }
 assert.equal(UI.model(data,{...ready,level:1},undefined,now).canJoin,true);
 assert.match(UI.model(data,{...ready,mapId:'dawn'},undefined,now).reason,/Porto/);
 assert.equal(UI.model(data,ready,undefined,Date.parse(official.endsAt)).card.label,'Encerrado');
 const markup=UI.render(data,ready,undefined,now);
 assert.match(markup,/Peso para até um raro/);
 assert.match(markup,/Fragmento de Akuma no Mi · Rank B/);
 assert.doesNotMatch(markup,/1,5\s*%/);
 assert.doesNotMatch(markup,/id="weeklyBossConfig"|data-weekly-op="test"|data-event="private"|Simular|vida compartilhada/i);
 assert.match(UI.renderAdmin(data,ready),/id="weeklyBossConfig"/);
 assert.equal(UI.renderAdmin({...data,canManage:false},ready),'');
});
test('admirals keep separate public schedules and operator approval',()=>{
 const event={...official,bossId:'kizaru',boss:{name:'Kizaru'},minLevel:75};
 const recent={...official,bossId:'aokiji',minLevel:90,openedAt:'2026-11-27T23:00:00Z',endsAt:'2026-11-28T00:00:00Z'};
 const data={canManage:true,marinefordReady:true,events:[event],recentOfficial:recent,
  admiralMinLevels:{akainu:10,aokiji:90,kizaru:75},
  profiles:{kizaru:{balanceApproved:true,minLevel:75}},
  defaults:{aokiji:{minLevel:1}}};
 const model=UI.model(data,ready,undefined,now);
 assert.equal(model.card.id,'kizaru');
 assert.equal(model.canJoin,true);
 const closed=UI.model(data,ready,'aokiji',now);
 assert.equal(closed.card.label,'Encerrado');
 assert.equal(closed.card.minLevel,90);
 assert.equal(closed.canJoin,false);
 assert.equal(UI.model({...data,current:event},ready,'kizaru',now).canLeave,true);
 const informed=UI.renderAdmin(data,ready,'kizaru');
 assert.match(informed,/value="kizaru" selected/);
 assert.match(informed,/data-weekly-op="test">Teste privado/);
 assert.doesNotMatch(informed,/data-weekly-op="activate"/);
 const waiting=UI.renderAdmin(data,ready,'aokiji');
 assert.match(waiting,/value="aokiji" selected/);
 assert.match(waiting,/name="minLevel"[^>]*value="1"/);
 assert.match(waiting,/data-weekly-op="test" disabled/);
 assert.doesNotMatch(waiting,/data-weekly-op="activate"/);
});
test('daily roster follows the real Brasília schedule and a defeated boss cannot be joined',()=>{
 const data={daily};
 const active=UI.dailyModel(data,ready,undefined,now,Sword);
 assert.deepEqual(active.cards.map(x=>x.id),Object.values(Sword.rotation));
 assert.equal(active.cards.filter(x=>x.isToday).length,1);
 assert.equal(active.card.name,'Zoro');
 assert.equal(active.card.label,'Disponível agora');
 assert.equal(active.canJoin,true);
 const waiting={daily:{...daily,status:'waiting'}};
 assert.equal(UI.dailyModel(waiting,ready,undefined,stampBefore(),Sword).card.label,'Libera às 20h');
 assert.equal(UI.dailyModel(waiting,ready,undefined,stampBefore(),Sword).canJoin,false);
 function stampBefore(){return Date.parse(daily.opensAt)-1000;}
 const other=UI.dailyModel(data,ready,'daily-shiki',now,Sword);
 assert.equal(other.card.status,'other-day');
 assert.match(other.card.next,/Domingo \(29\/11\) às 20h/);
 assert.equal(other.canJoin,false);
 const won={daily:{...daily,status:'won'}};
 const closed=UI.dailyModel(won,ready,undefined,now,Sword);
 assert.equal(closed.card.label,'Encerrado');
 assert.equal(closed.canJoin,false);
 assert.match(closed.card.next,/Sábado \(05\/12\) às 20h/);
 assert.equal(UI.dailyModel(data,{...ready,level:1},undefined,now,Sword).canJoin,true);
 assert.equal(UI.dailyModel({daily:{...daily,members:16}},ready,undefined,now,Sword).canJoin,false);
 const markup=UI.renderDaily(won,ready,undefined,now,Sword);
 assert.match(markup,/aria-current="date"/);
 assert.match(markup,/Hoje · Sábado/);
 assert.match(markup,/Fragmentos do Compêndio|resgate os fragmentos pelo Correio/);
});

test('unlimited Seven Blades shows participation without disabling entry or advertising a player ceiling',()=>{
 const data={daily:{...daily,maxPlayers:null,members:40}};
 assert.equal(UI.dailyModel(data,ready,undefined,now,Sword).canJoin,true);
 const markup=UI.renderDaily(data,ready,undefined,now,Sword);
 assert.match(markup,/>40 participantes<\//);
 assert.doesNotMatch(markup,/40 \/|Arena lotada|data-sword-event-join disabled/);
 const other=UI.renderDaily(data,ready,'daily-shiki',now,Sword);
 assert.doesNotMatch(other,/>40 participantes<\//,'the count belongs only to the current occurrence');
 const weekly=UI.render({events:[{...official,members:16}]},ready,undefined,now);
 assert.match(weekly,/16 \/ 16 vagas/);
 assert.equal(UI.model({events:[{...official,members:16}]},ready,undefined,now).canJoin,false);
});

test('weekly damage HUD is confined to the live official fight and displays at most ten names',()=>{
 const fighting={...ready,mapId:'marineford',weeklyInstanceId:official.id};
 const result={...official,boss:{hp:10},damageRanking:Array.from({length:12},(_,i)=>({name:i===0?'Nauta <3':'Nauta '+i,damage:2000-i}))};
 const html=UI.renderDamageRanking(result,fighting,now);
 const mapId='arena-espadachins';
 assert.equal(UI.renderDamageRanking({...result,mapId},{...fighting,mapId},now),html);
 assert.equal((html.match(/<li>/g)||[]).length,10);
 assert.match(html,/Nauta &lt;3.*2.000/);
 assert.doesNotMatch(html,/Nauta 10/);
 for(const event of [undefined,{...result,status:'won'},{...result,boss:{hp:0}},{...result,mode:'test'},{...result,mapId:'arena-espadachins'}])
  assert.equal(UI.renderDamageRanking(event,fighting,now),'');
 assert.equal(UI.renderDamageRanking(result,ready,now),'');
 assert.equal(UI.renderDamageRanking(result,fighting,Date.parse(official.endsAt)),'');
});
