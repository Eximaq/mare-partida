'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const party=require('../party-ui.js');
const crew=require('../crew-ui.js');
require('../market-online-ui.js');
require('../social-ui.js');

const settle=()=>new Promise(resolve=>setImmediate(resolve));

// The controllers render into their real HTML container contract. This small
// boundary substitutes the browser and network, never the production renderer.
function container(){
  const listeners={};
  return {innerHTML:'',dataset:{},scrollTop:0,listeners,
    contains:()=>false,querySelector:()=>null,querySelectorAll:()=>[],
    addEventListener(name,listener){listeners[name]=listener;},
    setAttribute(){},before(){},append(){},dispatchEvent(){},
    classList:{contains:()=>false},
    click(dataset){return listeners.click({target:{closest:()=>({dataset,disabled:false})}});},
  };
}
function documentBoundary(){
  const previous=global.document,app=container();
  global.document={activeElement:null,hidden:false,visibilityState:'visible',
    createElement:container,querySelector:()=>null,getElementById:id=>id==='app'?app:null};
  return ()=>{if(previous===undefined)delete global.document;else global.document=previous;};
}
async function marketHarness(models){
  const restore=documentBoundary(),body=container(),scroll=container(),reads=[],commands=[];
  body.querySelector=selector=>selector==='.market-scroll'?scroll:null;
  const controller=global.MareMarketUI.create({body,available:()=>true,canWrite:()=>true,selfId:()=> 'self',
    read:async query=>{reads.push(query);return {entries:[],wallet:{available:'4000',reserved:'0',receivable:'0'},...models[query.view]};},
    command:async value=>{commands.push(value);},confirm:()=>{}});
  controller.open();await settle();
  return {body,reads,commands,click:async(action,id)=>{await body.click({marketAction:action,marketId:id});await settle();},close(){controller.close();restore();}};
}

test('empty market histories provide an actionable return to the appropriate existing tab without submitting a command',async()=>{
  const h=await marketHarness({});
  try{
    for(const [view,destination,label] of [['offers','market','Explorar mercado'],['sales','inventory','Anunciar um item'],['purchases','market','Explorar mercado']]){
      await h.click('tab',view);
      const state=h.body.innerHTML.match(/<div class="market-empty-state">([\s\S]*?)<\/div>/)?.[1]||'';
      assert.match(state,new RegExp('data-market-action="tab" data-market-id="'+destination+'"'));
      assert.ok(state.includes(label));
      await h.click('tab',destination);
      assert.equal(h.reads.at(-1).view,destination);
    }
    assert.deepEqual(h.commands,[],'navigation must never publish, buy or claim');
  }finally{h.close();}
});

test('market item specifications remain available in a disclosure while the active buying action stays visible',async()=>{
  const h=await marketHarness({market:{entries:[{id:'listing-real',version:4,status:'active',mode:'direct',directPrice:'6700',quantity:1,
    seller:{id:'peer',name:'Vendedor real'},expiresAt:'2026-12-07T12:00:00Z',item:{id:'blade',name:'Sabre da Maré',category:'weapons',rarity:'rare',level:18,attributes:{attack:42}}}]}});
  try{
    const html=h.body.innerHTML;
    assert.match(html,/<details[^>]*data-market-details="item:listing-real"[^>]*><summary>Detalhes do item<\/summary>/);
    assert.match(html,/Sabre da Maré/);
    assert.match(html,/6\.700 Berry/);
    assert.match(html,/data-market-action="buy" data-market-id="listing-real"/);
    const detail=html.match(/<details[^>]*data-market-details="item:listing-real"[\s\S]*?<\/details>/)?.[0]||'';
    assert.doesNotMatch(detail,/data-market-action="buy"/,'buying must not be hidden in item specifications');
    assert.match(detail,/Armas/);
  }finally{h.close();}
});

test('the invitation pane explains the existing group prerequisite and links to the team pane',()=>{
  const html=party.render({group:null,invites:[]},{selfId:'self',available:true,selection:{view:'invites'}});
  const pane=html.match(/id="party-pane-invites"[\s\S]*?(?=<section id="party-pane-adventure")/)?.[0]||'';
  assert.match(pane,/Crie ou entre em um grupo para convidar/);
  assert.match(pane,/data-party-view="members"[^>]*>Ir para Equipe/);
  assert.match(pane,/id="partyInviteName"[^>]*aria-describedby="party-invite-guidance"[^>]*disabled/);
  assert.match(pane,/data-party-action="invite"[^>]*disabled/);
});

test('invitation guidance reflects the actual leader, capacity and activity restrictions',()=>{
  const members=Array.from({length:4},(_,i)=>({id:i?'peer-'+i:'self',name:'Tripulante '+i,level:20,hp:100,maxHp:100,connected:true}));
  const group={leaderId:'self',members};
  const render=g=>party.render({group:g,invites:[]},{selfId:'self',available:true,selection:{view:'invites'}});
  assert.match(render(group),/Seu grupo está completo: 4 de 4 membros/);
  assert.match(render({...group,members:members.slice(0,2),leaderId:'peer-1'}),/Somente o líder pode enviar convites/);
  assert.match(render({...group,members:members.slice(0,2),activity:{kind:'hunt',destination:'dawn'}}),/Encerre a aventura para convidar/);
  const permitted=render({...group,members:members.slice(0,2)});
  assert.doesNotMatch(permitted,/data-party-action="invite"[^>]*disabled/);
});

test('crew creation keeps current requirements and offers navigation back to recruitment without a write',async()=>{
  const restore=documentBoundary(),body=container(),frame=container(),commands=[];
  body.querySelector=selector=>selector==='.crew-window'?frame:null;
  const payload={crew:{group:null,serverNow:'2026-12-04T12:00:00Z',blockedUntil:null,listing:[],applications:[],invites:[],donation:{used:0,limit:1000},contribution:0,coins:null},profession:null};
  const controller=crew.create({body,read:async()=>payload,command:async(...args)=>commands.push(args),confirm(){},creation:()=>({allowed:false,cost:37,balance:9,vipActive:false,affordable:false})});
  try{
    controller.open();await controller.refresh();
    const journey=body.innerHTML.match(/<aside class="crew-journey">([\s\S]*?)<\/aside>/)?.[1]||'';
    assert.match(journey,/data-crew-view="create"/);
    await body.click({crewView:'create'});
    assert.match(body.innerHTML,/37 Kairoseki/);
    assert.match(body.innerHTML,/Saldo: 9/);
    assert.match(body.innerHTML,/data-crew-view="directory"[^>]*>Voltar à listagem/);
    await body.click({crewView:'directory'});
    assert.match(body.innerHTML,/data-crew-form="search"/);
    assert.deepEqual(commands,[]);
  }finally{controller.close();restore();}
});

test('mail selection reads one real delivery at a time and claim uses its existing server id',async()=>{
  const restore=documentBoundary(),body=container(),chat=container(),commands=[];
  const parts=new Map(['.chat-tabs','#gameLog','#chatInput','#chatForm'].map(selector=>[selector,container()]));
  chat.querySelector=selector=>parts.get(selector)||null;
  let letters=[
    {id:'first',title:'Entrega da caçada',source:'dungeon',message:'Primeira mensagem real',createdAt:'2026-12-04T12:00:00Z',attachments:[{id:'item-a',name:'Cota antiga',rarity:'rare'}]},
    {id:'second',title:'Venda concluída',source:'market',message:'Segunda mensagem real',createdAt:'2026-12-04T12:00:00Z',attachments:[{id:'item-b',name:'Lote de minério',qty:7,rarity:'common'}]},
  ];
  const controller=global.MareSocialUI.create({body,chat,available:()=>true,canWrite:()=>true,selfId:()=> 'self',
    item:item=>item,draw(){},mailReceived(){},
    read:async query=>query.view==='mail'?{letters,pending:letters.length}: {},
    command:async(action,payload)=>{commands.push({action,payload});letters=letters.filter(l=>l.id!==payload.mailId);return {mail:{claimed:[payload.mailId]}};},
  });
  try{
    controller.open('mail');await settle();
    assert.match(body.innerHTML,/data-social-action="mail-select" data-social-id="second"/);
    assert.match(body.innerHTML,/Primeira mensagem real/);
    assert.doesNotMatch(body.innerHTML,/Segunda mensagem real/);
    await body.click({socialAction:'mail-select',socialId:'second'});await settle();
    assert.match(body.innerHTML,/Segunda mensagem real/);
    assert.doesNotMatch(body.innerHTML,/Primeira mensagem real/);
    assert.deepEqual(commands,[],'reading selection must not claim or mark read automatically');
    assert.match(body.innerHTML,/data-social-action="mail-claim" data-social-id="second"/);
    assert.match(body.innerHTML,/×7/);
    assert.match(body.innerHTML,/<strong>Lote de minério<\/strong>/,'the selected attachment name must be visible without hovering');
    assert.match(body.innerHTML,/<button[^>]*data-social-item="mail:second:item-b"[^>]*>Ver detalhes<\/button>/);
    assert.equal(controller.findItem('mail:second:item-b').qty,7,'details use the actual tooltip registry and quantity');
    await body.click({socialAction:'mail-claim',socialId:'second'});await settle();
    assert.deepEqual(commands,[{action:'mail.claim',payload:{mailId:'second'}}]);
    assert.match(body.innerHTML,/Primeira mensagem real/,'the remaining real delivery becomes readable');
  }finally{controller.close();restore();}
});

test('professional level XP and credited weekly XP have separate truthful progress indicators',()=>{
  const html=crew.contracts({profession:'doctor',level:2,experience:175,levelStartXp:100,nextLevelXp:400,
    choices:[{id:'doctor',name:'Médico'}],week:{earnedXp:300,limit:1000,endAt:'2026-12-06T21:00:00Z',objectives:[]}});
  assert.match(html,/<progress[^>]*aria-label="XP profissional[^>]*value="75" max="300"/);
  assert.match(html,/<progress[^>]*aria-label="XP semanal creditado[^>]*value="300" max="1000"/);
  assert.match(html,/Renova em/);
});
