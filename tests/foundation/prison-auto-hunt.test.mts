import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resetBattleTiming} from '../../apps/game-server/src/characters/battle.js';
const require=createRequire(import.meta.url),engine=require('../../world-battle.cjs'),prison=require('../../prison-system.js');

function fixture(){
 const stats={maxHP:200,maxEnergy:90},b=engine.create(null,stats,1000,()=>.5);
 const spec=prison.rollEncounter(11,engine.prisonCatalog,()=>.5);
 engine.enterPrison(b,spec,stats,{});
 return b;
}

test('an authorized Impel hunt survives a scheduler gap without replaying attacks or resetting its floor',()=>{
 for(const elapsed of [3,121,3600]){
  const b=fixture(),m=b.mobs[0];
  b.hp=55;b.energy=20;b.cooldowns=[3,8];
  b.fruit={id:'akuma_supa_supa',cooldowns:{'akuma_supa_supa:1':60000},effects:{},advanced:null};
  m.hp-=4;const hp=m.hp,position={x:m.x,y:m.y},spec=structuredClone(b.prison);
  b.targetId=m.id;b.pending={targetId:m.id,remaining:.01};
  resetBattleTiming(b,elapsed,true);
  assert.equal(b.auto,true,'a slow worker must not switch off the player’s active Impel hunt');
  assert.equal(b.pending,null);
  assert.equal(b.targetId,null);
  assert.equal(b.hp,55);
  assert.equal(b.energy,20);
  assert.equal(m.hp,hp);
  assert.deepEqual({x:m.x,y:m.y},position);
  assert.deepEqual(b.prison,spec);
  assert.deepEqual(b.cooldowns,[3,8]);
  assert.equal(b.fruit.cooldowns['akuma_supa_supa:1'],60000);
 }
});

test('Impel scheduling never overrides an explicit pause or an obsolete controller',()=>{
 for(const [enabled,sameControl] of [[false,true],[true,false]] as const){
  const b=fixture();b.auto=enabled;
  resetBattleTiming(b,3,sameControl);
  assert.equal(b.auto,false);
 }
});

test('a malformed prison marker or another instance cannot inherit Impel scheduling permission',()=>{
 for(const update of [{area:'beach'},{prison:{floor:101}},{prison:{floor:0}},{dungeon:{id:'boss'}},{godValleyInstanceId:'pvp'}]){
  const b=fixture();Object.assign(b,update);
  resetBattleTiming(b,3,true);
  assert.equal(b.auto,false);
 }
});
