'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../player-hub.js'),'utf8');
const key='mare-partida-player-ui-v1';
const feed=[
 {id:'notice',type:'notice',title:'Aviso atual do porto',summary:'Conteúdo publicado no feed.',date:'04/12/2026'},
 {id:'event',type:'event',title:'Evento de hoje',summary:'Horário confirmado pelo jogo.',date:'04/12/2026'},
];
const snapshot={online:true,game:{name:'Capitã Teste'},journalOffers:{betaAvailable:true,vipPrices:{'vip-7d':12,'vip-30d':24}}};
function fixture(saved=null){
 const handlers={},writes=[],actions=[],requests=[];
 let storage=saved;
 const document={baseURI:'https://example.test/game/',documentElement:{dataset:{}},
  addEventListener:(type,fn)=>(handlers[type]??=[]).push(fn),querySelector:()=>null,getElementById:()=>null};
 const context={document,URL,URLSearchParams,console,
  localStorage:{getItem:k=>k===key?storage:null,setItem:(k,value)=>{writes.push([k,value]);storage=value;}},
  fetch:url=>{requests.push(url);return Promise.resolve({ok:true,json:async()=>feed});}};
 vm.runInNewContext(source,context,{filename:'player-hub.js'});
 const api=context.MarePlayerHub;
 api.configure({redraw:()=>{},setReducedFX:()=>{},openJournalAction:action=>actions.push(action)});
 const send=(type,selector,node)=>handlers[type].forEach(fn=>fn({target:{closest:s=>s===selector?node:null,matches:s=>s===selector,checked:node?.checked}}));
 return {api,actions,writes,requests,render:(data=snapshot)=>api.render('journal',data),
  click:(selector,dataset)=>send('click',selector,{dataset,disabled:false}),saved:()=>storage};
}
test('welcome and updates are independent destinations, with live offers instead of captured sample prices',()=>{
 const f=fixture(),html=f.render();
 assert.match(html,/data-journal-view="welcome"[^>]*aria-pressed="true"/);
 assert.match(html,/data-journal-view="updates"[^>]*aria-pressed="false"/);
 assert.match(html,/Bem-vindo a bordo!/);
 assert.match(html,/morgan-approved\.png/);
 assert.match(html,/7 dias[^<]*12 Kairoseki/);
 assert.match(html,/30 dias[^<]*24 Kairoseki/);
 assert.doesNotMatch(html,/99,90|TopIdle|IdleScore|Coby|captain-news-item/);
 assert.equal(f.requests.length,0,'welcome does not start a payment or fetch the news archive');
});
test('switching sections preserves the news feed and its selected category',async()=>{
 const f=fixture();f.render();
 f.click('[data-journal-view]',{journalView:'updates'});f.render();
 await new Promise(resolve=>setImmediate(resolve));
 let html=f.render();assert.match(html,/Aviso atual do porto/);assert.match(html,/Evento de hoje/);
 f.click('[data-journal-tab]',{journalTab:'event'});
 html=f.render();assert.match(html,/Evento de hoje/);assert.doesNotMatch(html,/Aviso atual do porto/);
 f.click('[data-journal-view]',{journalView:'welcome'});assert.match(f.render(),/Bem-vindo a bordo!/);
 f.click('[data-journal-view]',{journalView:'updates'});
 html=f.render();assert.match(html,/data-journal-tab="event"[^>]*aria-pressed="true"/);assert.match(html,/Evento de hoje/);
 assert.doesNotMatch(html,/Aviso atual do porto/);
});
test('welcome actions only delegate available destinations and never execute a purchase',()=>{
 const f=fixture();f.render();
 for(const action of ['beta','vip','coby','purchase','vote'])f.click('[data-journal-action]',{journalAction:action});
 assert.deepEqual(f.actions,['beta','vip']);assert.equal(f.requests.length,0);
 f.render({online:false,game:{},journalOffers:{}});
 for(const action of ['beta','vip','coby'])f.click('[data-journal-action]',{journalAction:action});
 assert.deepEqual(f.actions,['beta','vip'],'unavailable destinations remain unavailable');
});
test('manual journal navigation leaves existing preferences and gameplay data untouched',()=>{
 const saved=JSON.stringify({quality:'low',density:'compact',motion:'reduced',largerText:true}),f=fixture(saved);
 const before=JSON.stringify(snapshot),preferences=JSON.stringify(f.api.getPreferences());
 assert.doesNotMatch(f.render(),/Não mostrar novamente|data-journal-hide-welcome/,'the manual journal does not advertise an unused entry setting');
 f.click('[data-journal-view]',{journalView:'updates'});f.render();
 f.click('[data-journal-view]',{journalView:'welcome'});f.render();
 assert.deepEqual(f.writes,[]);assert.equal(f.saved(),saved);
 assert.equal(JSON.stringify(f.api.getPreferences()),preferences);assert.equal(JSON.stringify(snapshot),before);
});
