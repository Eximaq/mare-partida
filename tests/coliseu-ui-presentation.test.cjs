'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const UI=require('../coliseu-ui.js');
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};};
const session=()=>({available:true,data:{character:{id:'owner'}}});

test('the health presentation clamps invalid snapshots and never divides by zero',()=>{
  assert.equal(typeof UI.healthView,'function');
  for(const [fighter,want] of [
    [{hp:75,maxHP:100},{hp:75,maxHP:100,percent:75,available:true,defeated:false}],
    [{hp:0,maxHP:100},{hp:0,maxHP:100,percent:0,available:true,defeated:true}],
    [{hp:120,maxHP:100},{hp:100,maxHP:100,percent:100,available:true,defeated:false}],
    [{hp:-8,maxHP:100},{hp:0,maxHP:100,percent:0,available:true,defeated:true}],
    [{hp:0,maxHP:0},{hp:0,maxHP:0,percent:0,available:false,defeated:false}],
    [{hp:NaN,maxHP:Infinity},{hp:0,maxHP:0,percent:0,available:false,defeated:false}],
  ])assert.deepEqual(UI.healthView(fighter),want);
});

test('challenge immediately shows the search state and a dismissed response cannot open an arena',async()=>{
  assert.equal(typeof UI.createPresentation,'function','the search must own a cancellable presentation lifecycle');
  const reply=deferred(),owner=session(),states=[];let reads=0;
  const view=UI.createPresentation({session:()=>owner,controller:{challenge:()=>reply.promise,replay:()=>{reads++;}},onState:s=>states.push(s.phase)});
  const pending=view.challenge();assert.equal(view.state.phase,'searching');assert.equal(view.active,true);
  view.close();assert.equal(view.state.phase,'idle');assert.equal(view.active,false);
  reply.resolve('match');await pending;
  assert.equal(reads,0,'closing the search does not open the late match');assert.deepEqual(states,['searching','idle']);
});

test('double clicks submit one challenge while the full replay is pending',async()=>{
  assert.equal(typeof UI.createPresentation,'function');
  const reply=deferred(),owner=session();let commands=0;
  const view=UI.createPresentation({session:()=>owner,controller:{challenge:()=>{commands++;return reply.promise;},replay:async()=>null}});
  const pending=view.challenge();assert.equal(await view.challenge(),null);assert.equal(commands,1);
  view.close();reply.resolve('match');await pending;
});

test('leaving a loading arena disposes its renderer and never plays it after loading completes',async()=>{
  assert.equal(typeof UI.createPresentation,'function');
  const loading=deferred(),owner=session();let plays=0,disposed=0;
  const view=UI.createPresentation({session:()=>owner,controller:{replay:async()=>({id:'match'})},createViewer:()=>({load:()=>loading.promise,play:()=>plays++,dispose:()=>disposed++})});
  const pending=view.watch('match');await Promise.resolve();assert.equal(view.state.phase,'loading');
  view.close();loading.resolve(true);await pending;
  assert.equal(plays,0);assert.ok(disposed>=1);assert.equal(view.active,false);
});

test('a character switch while loading releases the presentation without exposing the previous account replay',async()=>{
  assert.equal(typeof UI.createPresentation,'function');
  const reply=deferred();let owner=session(),created=0;
  const view=UI.createPresentation({session:()=>owner,controller:{replay:()=>reply.promise},createViewer:()=>{created++;}});
  const pending=view.watch('match');owner={...session(),data:{character:{id:'new-owner'}}};
  reply.resolve({id:'match'});await pending;
  assert.equal(created,0);assert.equal(view.active,false);assert.equal(view.state.phase,'idle');
});

test('replay failure is recoverable and cannot resume the previous battle',async()=>{
  assert.equal(typeof UI.createPresentation,'function');
  const owner=session(),battle={id:'first'};let request=0,plays=0,disposed=0;
  const view=UI.createPresentation({session:()=>owner,controller:{replay:async()=>{if(request++)throw Error('network');return battle;}},createViewer:()=>({load:async()=>true,play:()=>plays++,dispose:()=>disposed++})});
  await view.watch('first');assert.equal(view.state.phase,'watching');assert.equal(plays,1);
  await view.watch('second');assert.equal(view.state.phase,'error');assert.match(view.state.error,/Histórico/);
  assert.equal(view.viewer,null);assert.equal(view.battle,null);assert.equal(view.blocking,false);assert.equal(disposed,1);
});

test('watching uses the recorded match and publishes its result only while the owning view remains active',async()=>{
  assert.equal(typeof UI.createPresentation,'function');
  const owner=session(),battle={id:'recorded',pointDelta:10,result:'win'},seen=[];let callbacks;
  const view=UI.createPresentation({session:()=>owner,controller:{replay:async()=>battle},onResult:result=>seen.push(result),createViewer:options=>{callbacks=options;return {load:async data=>{assert.equal(data,battle);return true;},play(){},dispose(){}};}});
  await view.watch('recorded');callbacks.onState({ready:true,elapsedMs:12000,durationMs:12000});callbacks.onEnded();
  assert.deepEqual(seen,[battle]);assert.equal(view.state.complete,true);
  view.close();callbacks.onEnded();assert.equal(seen.length,1);
});

test('restarting a completed visual replay hides its result until the end is reached again',async()=>{
  const owner=session();let callbacks;
  const view=UI.createPresentation({session:()=>owner,controller:{replay:async()=>({id:'match'})},createViewer:options=>{callbacks=options;return {load:async()=>true,play(){},dispose(){}};}});
  await view.watch('match');callbacks.onState({ready:true,elapsedMs:10000,durationMs:10000});callbacks.onEnded();
  assert.equal(view.state.complete,true);
  callbacks.onState({ready:true,elapsedMs:0,durationMs:10000});
  assert.equal(view.state.complete,false,'the completed banner must not remain over a replay started from zero');
});


test('an early completion callback cannot reveal a result before the displayed replay finishes',async()=>{
  const owner=session(),results=[];let callbacks;
  const view=UI.createPresentation({session:()=>owner,controller:{replay:async()=>({id:'match',result:'win'})},onResult:(battle,options)=>results.push({battle,options}),createViewer:options=>{callbacks=options;return {load:async()=>true,play(){},dispose(){}};}});
  await view.watch('match');callbacks.onState({ready:true,durationMs:10000});callbacks.onEnded();
  assert.equal(results.length,0,'a missing playback clock cannot publish a result');
  callbacks.onState({ready:true,elapsedMs:500,durationMs:10000});callbacks.onEnded();
  assert.equal(results.length,0);assert.equal(view.state.complete,false);
  callbacks.onState({ready:true,elapsedMs:10000,durationMs:10000});callbacks.onEnded();callbacks.onEnded();
  assert.equal(results.length,1);assert.equal(results[0].options.replay,false);
  callbacks.onState({ready:true,elapsedMs:0,durationMs:10000});
  callbacks.onState({ready:true,elapsedMs:10000,durationMs:10000});callbacks.onEnded();
  assert.equal(results.length,2);assert.equal(results[1].options.replay,true);
  view.close();callbacks.onEnded();assert.equal(results.length,2);
});
