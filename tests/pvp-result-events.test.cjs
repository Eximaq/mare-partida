'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const file=path.join(__dirname,'../pvp-result-events.js');
const Events=fs.existsSync(file)?require(file):{};
const SELF='11111111-1111-4111-8111-111111111111';
const OTHER='22222222-2222-4222-8222-222222222222';
const room='god-valley:2026-12-07:2';
const god=(status='active',extra={})=>({available:true,factionId:'pirate',registered:status==='active',
 event:{id:room,editionId:'god-valley:2026-12-07',status,roomIndex:2,scores:{pirate:12,marine:8,revolutionary:2,government:1}},
 registration:{factionId:'pirate',status:status==='active'?'active':'registered'},
 arena:status==='active'?{id:room,mapId:'good-valley'}:null,...extra});
const kingdom=(extra={})=>({now:1000,phase:'open',times:{id:'2026-12-05'},me:{id:SELF,crew:'own',player:{present:true,state:'fighting'}},
 territories:[{id:'dawn',name:'Vila Dawn'}],notes:[],
 arena:{id:'2026-12-05-42',phase:'fighting',actors:[{id:SELF,side:'attack',hp:100},{id:OTHER,side:'defend',hp:100}]},...extra});
function tracker(name){assert.equal(typeof Events[name],'function','server result tracking must be available');return Events[name]();}

test('God Valley waits for confirmed end and does not confuse a respawn with defeat',()=>{
 const t=tracker('createGodValleyTracker');assert.equal(t.update(god(),SELF),null);
 assert.equal(t.update(god('active',{peers:[{id:SELF,hp:0,respawnAt:2000}]}),SELF),null);
 const result=t.update(god('finished'),SELF);
 assert.equal(result.outcome,'win');assert.equal(result.mode,'God Valley');assert.ok(result.key.includes(room));assert.ok(result.key.includes(SELF));
 assert.equal(t.update(god('finished'),SELF),null,'repeated snapshots must not replay a result');
});
test('God Valley uses registered faction and honors the server rule for shared first place',()=>{
 const t=tracker('createGodValleyTracker');t.update(god('active',{factionId:'marine'}),SELF);
 const ended=god('finished',{factionId:'marine'});ended.event.scores.marine=12;
 assert.equal(t.update(ended,SELF).outcome,'win');
 const loser=tracker('createGodValleyTracker');loser.update(god(),SELF);ended.event.scores.marine=15;
 assert.equal(loser.update(ended,SELF).outcome,'loss');
});
test('God Valley zero-score end is neutral and invalid scores wait instead of inventing defeat',()=>{
 const t=tracker('createGodValleyTracker');t.update(god(),SELF);
 const ended=god('finished');ended.event.scores={};assert.equal(t.update(ended,SELF),null);
 ended.event.scores={pirate:0,marine:0,revolutionary:0,government:0};assert.equal(t.update(ended,SELF).outcome,'draw');
});
test('God Valley ignores initial historical outcomes, cancelled rooms, and players who left',()=>{
 assert.equal(tracker('createGodValleyTracker').update(god('finished'),SELF),null);
 const t=tracker('createGodValleyTracker');t.update(god(),SELF);assert.equal(t.update(god('cancelled'),SELF),null);
 assert.equal(t.update(god('finished'),SELF),null);
 const left=tracker('createGodValleyTracker');left.update(god(),SELF);
 assert.equal(left.update(god('active',{registration:{factionId:'pirate',status:'left'},arena:null}),SELF),null);
 assert.equal(left.update(god('finished'),SELF),null);
});
test('God Valley survives temporary missing data but cannot attach another room or character outcome',()=>{
 const t=tracker('createGodValleyTracker');t.update(god(),SELF);assert.equal(t.update(null,SELF),null);
 assert.equal(t.update(god('finished'),SELF).outcome,'win');
 const changed=tracker('createGodValleyTracker');changed.update(god(),SELF);assert.equal(changed.update(god('finished'),OTHER),null);
 const roomChanged=tracker('createGodValleyTracker');roomChanged.update(god(),SELF);
 const next=god('finished');next.event.id='god-valley:2026-12-07:3';assert.equal(roomChanged.update(next,SELF),null);
});
test('Kingdom War waits for the server battle receipt, retaining the player side after elimination',()=>{
 const t=tracker('createKingdomWarTracker');assert.equal(t.update(kingdom(),SELF),null);
 assert.equal(t.update(kingdom({arena:null}),SELF),null,'disappearing arena is not a defeat');
 const ended=kingdom({arena:null,notes:[{battle:'2026-12-05-42',island:'dawn',reason:'defend',now:2000}]});
 const result=t.update(ended,SELF);assert.equal(result.outcome,'loss');assert.equal(result.mode,'Guerra dos Reinos');assert.ok(result.key.includes(SELF));
 assert.equal(t.update(ended,SELF),null);
});
test('Kingdom War derives victory from the actor side, including players supporting an allied crew',()=>{
 const t=tracker('createKingdomWarTracker'),state=kingdom();state.arena.actors[0].side='defend';
 t.update(state,SELF);
 const result=t.update(kingdom({arena:null,notes:[{battle:'2026-12-05-42',island:'dawn',reason:'defend',crew:'enemy-crew',now:2000}]}),SELF);
 assert.equal(result.outcome,'win');assert.match(result.detail,/Vila Dawn/);
});
test('Kingdom War does not celebrate technical cancellations, missing attackers, or an unrelated battle',()=>{
 for(const reason of ['technical','no-attackers']){
  const t=tracker('createKingdomWarTracker');t.update(kingdom(),SELF);
  assert.equal(t.update(kingdom({arena:null,notes:[{battle:'2026-12-05-42',island:'dawn',reason,now:2000}]}),SELF),null);
  assert.equal(t.update(kingdom({arena:null,notes:[{battle:'2026-12-05-42',island:'dawn',reason:'attack',now:3000}]}),SELF),null);
 }
 const t=tracker('createKingdomWarTracker');t.update(kingdom(),SELF);
 assert.equal(t.update(kingdom({arena:null,notes:[{battle:'unrelated',island:'dawn',reason:'attack',now:2000}]}),SELF),null);
});
test('Kingdom War does not replay history on first load or assign a result to a spectator',()=>{
 const ended=kingdom({arena:null,notes:[{battle:'2026-12-05-42',island:'dawn',reason:'attack',now:2000}]});
 assert.equal(tracker('createKingdomWarTracker').update(ended,SELF),null);
 const t=tracker('createKingdomWarTracker');const spectator=kingdom();spectator.arena.actors=spectator.arena.actors.filter(a=>a.id!==SELF);
 t.update(spectator,SELF);assert.equal(t.update(ended,SELF),null);
});
test('Kingdom War loading preview does not count a player excluded before the combat roster',()=>{
 for(const ready of [false,true]){
  const t=tracker('createKingdomWarTracker');
  const loading=kingdom({arena:{id:'2026-12-05-42',phase:'loading',ready,actors:[],preview:[{id:SELF,side:'attack'}]}});
  assert.equal(t.update(loading,SELF),null);
  const excluded=kingdom({arena:null,me:{id:SELF,player:{present:true,state:'returning'}}});
  assert.equal(t.update(excluded,SELF),null);
  const ended={...excluded,notes:[{battle:'2026-12-05-42',island:'dawn',reason:'attack',now:2000}]};
  assert.equal(t.update(ended,SELF),null,'a preview or ready acknowledgement does not prove admission to combat');
 }
});
test('Kingdom War withdrawal invalidates an already observed combat result',()=>{
 const t=tracker('createKingdomWarTracker');t.update(kingdom(),SELF);
 const withdrawn=kingdom({arena:null,me:{id:SELF,player:{present:true,state:'withdrawn',withdrawn:true}},
  notes:[{battle:'2026-12-05-42',island:'dawn',reason:'attack',now:2000}]});
 assert.equal(t.update(withdrawn,SELF),null,'a former crew member must not receive its later combat celebration');
 assert.equal(t.update(kingdom({arena:null,notes:withdrawn.notes}),SELF),null,'withdrawal removes the pending observation');
});
test('Kingdom War countdown confirms participation even when combat and death occur between polls',()=>{
 const t=tracker('createKingdomWarTracker'),state=kingdom();state.arena.phase='countdown';state.arena.actors[0].side='defend';
 assert.equal(t.update(state,SELF),null);
 assert.equal(t.update(kingdom({arena:null}),SELF),null);
 const result=t.update(kingdom({arena:null,notes:[{battle:'2026-12-05-42',island:'dawn',reason:'defend',now:2000}]}),SELF);
 assert.equal(result.outcome,'win');
});
test('Kingdom War records an already defeated actor still present in the authoritative combat roster',()=>{
 const t=tracker('createKingdomWarTracker'),state=kingdom();state.arena.actors[0].hp=0;
 assert.equal(t.update(state,SELF),null);
 const result=t.update(kingdom({arena:null,notes:[{battle:'2026-12-05-42',island:'dawn',reason:'defend',now:2000}]}),SELF);
 assert.equal(result.outcome,'loss');
});
test('Kingdom War resets observation on a character or edition change',()=>{
 const t=tracker('createKingdomWarTracker');t.update(kingdom(),SELF);
 const ended=kingdom({arena:null,notes:[{battle:'2026-12-05-42',island:'dawn',reason:'attack',now:2000}]});
 assert.equal(t.update(ended,OTHER),null);
 const edition=tracker('createKingdomWarTracker');edition.update(kingdom(),SELF);
 assert.equal(edition.update({...ended,times:{id:'2026-12-12'}},SELF),null);
});
