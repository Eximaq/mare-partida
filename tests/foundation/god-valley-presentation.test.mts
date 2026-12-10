import {test} from 'node:test';
import assert from 'node:assert/strict';
import {projectGodValleyBattle} from '../../apps/game-server/src/characters/god-valley-presentation.js';

const id='authenticated-character',arenaId='god-valley-room';
function legacyBattle(){return {godValleyInstanceId:arenaId,hp:500,energy:160,rulesHash:'unchanged',
 cooldowns:[3,7],pending:{targetId:'opponent',remaining:.2},talents:{combatRemaining:5}};}
function arena(){return {arena:{id:arenaId},peers:[
 {id:'other-character',instanceId:arenaId,hp:900,maxHp:1000,energy:190,maxEnergy:200},
 {id,instanceId:arenaId,hp:375,maxHp:750,energy:120,maxEnergy:200},
]};}

test('a legacy Cyborg response uses the same 375/750 HP fraction as its authenticated arena peer',()=>{
 const battle=legacyBattle(),godValley=arena(),before=structuredClone({battle,godValley});
 Object.freeze(battle);Object.freeze(battle.cooldowns);Object.freeze(battle.pending);Object.freeze(godValley.peers[1]);
 const response={battle:projectGodValleyBattle(battle,id,godValley),godValley};
 assert.equal(response.battle?.hp,375,'the personal projection must match the migrated 500/1000 -> 375/750 peer');
 assert.equal(response.godValley.peers[1]!.maxHp,750);
 assert.equal(response.battle?.energy,120,'energy comes from the same arena snapshot');
 assert.notEqual(response.battle,battle);
 assert.deepEqual({battle,godValley},before,'neither source snapshot is rewritten');
 assert.equal(response.battle?.pending,battle.pending,'unrelated timing and combat state are preserved');
 assert.deepEqual(response.battle?.cooldowns,[3,7]);assert.equal(response.battle?.rulesHash,'unchanged');
});

test('an already current presentation is idempotent and never scales the peer resources again',()=>{
 const battle={...legacyBattle(),hp:375,energy:120},godValley=arena(),before=structuredClone(battle);
 const once=projectGodValleyBattle(battle,id,godValley),twice=projectGodValleyBattle(once,id,godValley);
 assert.deepEqual(once,before);assert.deepEqual(twice,before);assert.deepEqual(battle,before);
});

test('a different arena or absent arena cannot replace resources in the personal battle',()=>{
 const battle=legacyBattle();
 for(const view of [null,undefined,{arena:null,peers:arena().peers},
  {arena:{id:''},peers:arena().peers},{arena:{id:'another-room'},peers:arena().peers}]){
  assert.equal(projectGodValleyBattle(battle,id,view),battle);
 }
 assert.equal(projectGodValleyBattle({...battle,godValleyInstanceId:undefined},id,arena())?.hp,500);
});

test('only the authenticated character with the matching peer instance can supply resources',()=>{
 const battle=legacyBattle(),view=arena();
 assert.equal(projectGodValleyBattle(battle,'unrelated-character',view),battle);
 assert.equal(projectGodValleyBattle(battle,id,{...view,peers:[view.peers[0]!]}),battle);
 assert.equal(projectGodValleyBattle(battle,id,{...view,peers:[{...view.peers[1]!,instanceId:'another-room'}]}),battle);
 assert.equal(projectGodValleyBattle(battle,id,{...view,peers:[{...view.peers[1]!,instanceId:undefined}]}),battle);
});

test('non-finite, negative and over-maximum peer resources are never injected into the response',()=>{
 const battle=legacyBattle(),view=arena(),own=view.peers[1]!;
 for(const change of [{hp:NaN},{hp:Infinity},{hp:-1},{hp:751},{energy:NaN},{energy:Infinity},{energy:-1},{energy:201},
  {maxHp:NaN},{maxHp:Infinity},{maxHp:0},{maxEnergy:NaN},{maxEnergy:Infinity},{maxEnergy:-1}]){
  assert.equal(projectGodValleyBattle(battle,id,{...view,peers:[{...own,...change}]}),battle,JSON.stringify(change));
 }
 for(const field of ['hp','energy','maxHp','maxEnergy']){
  const incomplete:any={...own};delete incomplete[field];
  assert.equal(projectGodValleyBattle(battle,id,{...view,peers:[incomplete]}),battle,`missing ${field}`);
 }
});

test('zero HP and energy remain zero and an absent battle is not fabricated',()=>{
 const battle=legacyBattle(),view=arena();view.peers[1]={...view.peers[1]!,hp:0,energy:0,maxEnergy:0};
 const projected=projectGodValleyBattle(battle,id,view);
 assert.equal(projected?.hp,0);assert.equal(projected?.energy,0);
 assert.equal(projectGodValleyBattle(null,id,view),null);
 assert.equal(battle.hp,500);assert.equal(battle.energy,160);
});
