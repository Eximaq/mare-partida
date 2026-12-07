'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const UI=require('../crew-ui.js');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const group={id:'crew',name:'Bando do Porto',tag:'GPO',flag:'0'.repeat(1024),role:'member',captain:'Nami',level:3,xp:1800,levelStartXp:1500,nextLevelXp:3000,memberCount:1,capacity:12,shipStage:1,power:9500,minLevel:1,policy:'open',treasury:1200,facilities:{hull:1,infirmary:1,galley:1,command:1,workshop:1,navigation:1,warehouse:1},members:[],projects:[],missions:[],history:[],benefits:{}};
async function fixture(command,{canWrite=true}={}){
  const before=global.document;global.document={activeElement:null,visibilityState:'visible'};
  const state={crew:{serverNow:'2026-12-07T15:00:00Z',blockedUntil:null,group,listing:[],applications:[],invites:[],donation:{used:0,limit:1000,resetsAt:'2026-12-08T03:00:00Z'},contribution:0,coins:{balance:0,price:100,claims:[{id:'a',title:'Caçada concluída',coins:25},{id:'b',title:'Chefes derrotados',coins:35}]}},profession:null};
  const listeners={},frame={scrollTop:0,contains:()=>false,querySelector:()=>null,setAttribute(name,value){this[name]=value;}};
  const body={innerHTML:'',contains:()=>false,querySelector:selector=>selector==='.crew-window'?frame:null,querySelectorAll:()=>[],addEventListener(name,listener){listeners[name]=listener;}};
  const controller=UI.create({body,read:async()=>structuredClone(state),command:(action,payload)=>command(action,payload,state),confirm(){},selfId:()=> 'self',canWrite:()=>canWrite,onError:()=> 'Falha na conexão; recompensas continuam disponíveis.'});
  controller.open();await controller.refresh();
  const click=(action,value)=>listeners.click({target:{closest:()=>({dataset:{crewAction:action,value},disabled:false})}});
  const showStore=()=>listeners.click({target:{closest:()=>({dataset:{crewView:'store'},disabled:false,focus(){}})}});
  return {state,body,frame,controller,click,showStore,close(){controller.close();if(before===undefined)delete global.document;else global.document=before;}};
}

test('crew claim all serializes mission rewards and blocks duplicate clicks until confirmed',async()=>{
  let release;const calls=[];
  const f=await fixture(async(action,payload,state)=>{
    calls.push(payload.missionId);assert.equal(action,'crew.claim-coins');
    if(calls.length===1)await new Promise(resolve=>release=resolve);
    const row=state.crew.coins.claims.find(row=>row.id===payload.missionId);assert(row);
    state.crew.coins.balance+=row.coins;state.crew.coins.claims=state.crew.coins.claims.filter(row=>row.id!==payload.missionId);
  });
  try{
    f.click('claim-all-coins');assert.deepEqual(calls,['a']);
    f.click('claim-all-coins');f.click('claim-coins','b');assert.deepEqual(calls,['a']);
    release();for(let i=0;i<5;i++)await tick();
    assert.deepEqual(calls,['a','b']);assert.equal(f.state.crew.coins.balance,60);assert.deepEqual(f.state.crew.coins.claims,[]);
    f.click('claim-all-coins');await tick();assert.equal(calls.length,2);
  }finally{f.close();}
});

test('crew reward failure preserves pending rewards and closing the panel stops the queue',async()=>{
  const calls=[];const f=await fixture(async(action,payload,state)=>{calls.push(payload.missionId);if(payload.missionId==='b')throw new Error('offline');state.crew.coins.balance+=25;state.crew.coins.claims.shift();});
  try{
    f.click('claim-all-coins');for(let i=0;i<5;i++)await tick();
    assert.deepEqual(calls,['a','b']);assert.equal(f.state.crew.coins.balance,25);assert.deepEqual(f.state.crew.coins.claims.map(row=>row.id),['b']);assert.match(f.body.innerHTML,/Falha na conexão/);
  }finally{f.close();}
  let release;const closedCalls=[];const closed=await fixture(async(action,payload)=>{closedCalls.push(payload.missionId);await new Promise(resolve=>release=resolve);});
  try{closed.click('claim-all-coins');closed.controller.close();release();for(let i=0;i<5;i++)await tick();assert.deepEqual(closedCalls,['a']);}finally{closed.close();}
});

test('spectator cannot submit collective reward claims',async()=>{
  let calls=0;const f=await fixture(async()=>{calls++;},{canWrite:false});
  try{f.click('claim-all-coins');await tick();assert.equal(calls,0);}finally{f.close();}
});

test('individual crew claim re-enables the remaining reward without waiting for polling',async()=>{
  const f=await fixture(async(action,payload,state)=>{state.crew.coins.balance+=25;state.crew.coins.claims=state.crew.coins.claims.filter(row=>row.id!==payload.missionId);});
  try{
    f.showStore();f.click('claim-coins','a');for(let i=0;i<5;i++)await tick();
    assert.equal(f.state.crew.coins.balance,25);
    const button=f.body.innerHTML.match(/<button[^>]*data-crew-action="claim-coins"[^>]*data-value="b"[^>]*>/)?.[0];
    assert(button,'the remaining reward stays available');assert.doesNotMatch(button,/disabled/);
  }finally{f.close();}
});
