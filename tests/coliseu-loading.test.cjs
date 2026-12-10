'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {createCanvas}=require('@napi-rs/canvas');
const UI=require('../coliseu-ui.js');
const Arena=require('../coliseu-arena.js');
const {createSession}=require('../apps/account-client/game-session.js');
const ID='11111111-1111-4111-8111-111111111111';
const RIVAL='22222222-2222-4222-8222-222222222222';
const HALL='33333333-3333-4333-8333-333333333333';
const MATCH='44444444-4444-4444-8444-444444444444';
const turn=()=>new Promise(resolve=>setImmediate(resolve));
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
function hall(){return {serverNow:'2026-12-10T12:00:00Z',self:{id:ID},hall:{id:HALL},opponents:[{id:RIVAL}],
  daily:{limit:10,used:0,remaining:10},canChallenge:true,activeMatch:null};}

test('a confirmed challenge opens its replay while the Coliseu panel refresh is still pending',async()=>{
  const refresh=deferred();let reads=0,match;
  const session={available:true,controlled:true,busy:false,pending:null,data:{character:{id:ID}},
    api:async()=>++reads===1?hall():refresh.promise,
    command:async()=>({coliseu:{matchId:MATCH}})};
  const controller=UI.createController({session:()=>session});await controller.read();
  const pending=controller.challenge(RIVAL).then(id=>match=id);
  try{
    await turn();
    assert.equal(match,MATCH,'ranking/history refresh must not delay the recorded fight');
    assert.equal(await controller.challenge(RIVAL),null,'the confirmed fight keeps another challenge blocked during refresh');
  }finally{refresh.resolve({...hall(),canChallenge:false,activeMatch:{id:MATCH,endsAt:'2026-12-10T12:01:00Z'}});await pending;}
});

test('the session delivers a confirmed Coliseu receipt before snapshot refresh and keeps writes serialized',async()=>{
  const refresh=deferred(),storage=new Map();let stateReads=0,settled=false;
  const state=version=>({state:{characterId:ID,version,level:1,gold:'0',experience:'0'}});
  const session=createSession({uuid:randomUUID,storage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
    fetch:async path=>{
      if(path==='/v1/me')return Response.json({character:{id:ID,name:'Teste',classId:'sword',factionId:'pirate'}});
      if(path==='/v1/auth/csrf')return Response.json({csrfToken:'test-only'});
      if(path.endsWith('/control'))return Response.json({epoch:1,token:'x'.repeat(43)});
      if(path.endsWith('/commands'))return Response.json({coliseu:{matchId:MATCH}});
      if(path.endsWith('/online-state'))return Response.json(++stateReads===1?state(0):await refresh.promise);
      throw Error(path);
    }});
  await session.load();await session.acquire();
  const pending=session.command('coliseu.execute',{op:'challenge',hallId:HALL,opponentId:RIVAL}).then(receipt=>{settled=true;return receipt;});
  try{
    await turn();
    assert.equal(settled,true,'the successful write already identifies the replay');
    assert.equal(session.busy,true,'state reconciliation still excludes another mutation');
    assert.equal(storage.size,0,'a confirmed receipt must never be replayed as an unacknowledged intent');
    await assert.rejects(session.command('battle.auto',{enabled:true}),{code:'pending_command'});
  }finally{refresh.resolve(state(1));await pending;await turn();}
  assert.equal(session.busy,false);assert.equal(session.data.online.state.version,1);
});

function replay(){
  const actor=(id,x,direction,moving,pose)=>({id,hp:100,maxHP:100,hero:{x,y:1180,direction,moving},...(pose?{pose}:{} )});
  return {id:MATCH,mapId:'dressrosa-colosseum',durationMs:1000,challengerId:ID,winnerId:null,result:'draw',
    actors:[{id:ID,name:'Teste',classId:'sword',appearance96:{gender:'masculino'},equipment:{}},{id:RIVAL,name:'Rival',classId:'brawler',appearance96:{gender:'feminino'},equipment:{}}],
    frames:[{atMs:0,actors:[actor(ID,1400,'right',false),actor(RIVAL,1600,'left',false)],events:[]},
      {atMs:250,actors:[actor(ID,1420,'right',true),actor(RIVAL,1580,'left',true)],events:[]},
      {atMs:500,actors:[actor(ID,1450,'right',false,{startedAt:500,duration:.4,direction:'right'}),actor(RIVAL,1550,'left',false,{startedAt:500,duration:.4,direction:'left'})],events:[]},
      {atMs:1000,actors:[actor(ID,1450,'front',false),actor(RIVAL,1550,'back',false)],events:[]}]};
}

test('Coliseu prepares independent character poses concurrently with a bounded queue before playback',async()=>{
  const old=globalThis.MarePaperDoll96Lobby,pending=[],prepared=[];let active=0,maximum=0;
  globalThis.MarePaperDoll96Lobby={create:()=>({ready:Promise.resolve(),retainPeers(){},dispose(){},
    prepareVisual(player,clip){active++;maximum=Math.max(maximum,active);return new Promise(resolve=>pending.push(()=>{active--;prepared.push([player.id,clip.action,clip.direction]);resolve(true);}));},
    drawPeer(ctx,_player,{x,y}){ctx.fillStyle='#e5a532';ctx.fillRect(x-16,y-60,32,60);return true;}})};
  const stage={prepare:async()=>{},ground(){},props:()=>[],foreground(){},dispose(){},snapshot:()=>({state:'ready'})};
  const viewer=Arena.create({canvas:createCanvas(780,420),loadMap:async()=>({layout:{width:3072,height:2304},createRenderer:()=>stage})});
  const loading=viewer.load(replay());
  try{
    await turn();
    assert.ok(active>1,'an unrelated pose must not wait for a previous network/decode request');
    assert.equal(viewer.snapshot().ready,false,'no playback while required clips are incomplete');
    for(let round=0;round<20&&!viewer.snapshot().ready;round++){pending.splice(0).forEach(done=>done());await turn();}
    assert.equal(await loading,true);assert.ok(prepared.length>=6);assert.ok(maximum<=4,'preparation must not create an unbounded asset burst');
    assert.equal(viewer.snapshot().paintedActors,2);
  }finally{viewer.dispose();pending.splice(0).forEach(done=>done());await loading;globalThis.MarePaperDoll96Lobby=old;}
});

test('disposing the Coliseu during preparation cancels owned poses and never starts queued clips',async()=>{
  const old=globalThis.MarePaperDoll96Lobby,pending=[];
  let started=0,cleared=0,painted=0,stageDisposed=0;
  globalThis.MarePaperDoll96Lobby={create:()=>({ready:Promise.resolve(),retainPeers(){},
    prepareVisual(){started++;return new Promise(resolve=>pending.push(resolve));},
    clearWorldVisual(){cleared++;pending.splice(0).forEach(resolve=>resolve(false));},
    drawPeer(){painted++;return true;}})};
  const stage={prepare:async()=>{},ground(){},props:()=>[],foreground(){},
    dispose(){stageDisposed++;},snapshot:()=>({state:'ready'})};
  const viewer=Arena.create({canvas:createCanvas(780,420),loadMap:async()=>({layout:{width:3072,height:2304},createRenderer:()=>stage})});
  const loading=viewer.load(replay());
  try{
    await turn();
    assert.equal(started,4,'the first bounded batch is still pending');
    viewer.dispose();
    assert.equal(await loading,false);
    await turn();
    assert.equal(cleared,1);
    assert.equal(started,4,'disposed preparation must leave every queued clip untouched');
    assert.equal(painted,0,'late work cannot start or paint a discarded replay');
    assert.equal(stageDisposed,1);
    assert.equal(viewer.snapshot().ready,false);
    assert.equal(viewer.snapshot().loading,false);
  }finally{viewer.dispose();pending.splice(0).forEach(resolve=>resolve(false));await loading;globalThis.MarePaperDoll96Lobby=old;}
});
