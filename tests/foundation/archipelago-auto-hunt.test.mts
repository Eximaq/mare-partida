import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resetBattleTiming} from '../../apps/game-server/src/characters/battle.js';
const require=createRequire(import.meta.url),engine=require('../../world-battle.cjs');

test('an authorized archipelago hunt survives long scheduler gaps without replaying attacks',()=>{
 for(const elapsed of [3,121,3600]){
  const b=engine.create('beach',{maxHP:200,maxEnergy:90},1000,()=>.5);
  b.auto=true;b.hp=55;b.energy=20;b.cooldowns=[3,8];
  const m=b.mobs[0];m.hp-=4;const hp=m.hp;
  b.targetId=m.id;b.pending={targetId:m.id,remaining:.01};
  resetBattleTiming(b,elapsed,true);
  assert.equal(b.auto,true);
  assert.equal(b.pending,null);
  assert.equal(b.targetId,null);
  assert.equal(b.hp,55);
  assert.equal(b.energy,20);
  assert.equal(m.hp,hp);
  assert.deepEqual(b.cooldowns,[3,8]);
 }
});
test('an explicit stop and a stale controlling epoch never gain automatic permission',()=>{
 for(const [enabled,sameControl] of [[false,true],[true,false]] as const){
  const b=engine.create('beach',{maxHP:200,maxEnergy:90},1000,()=>.5);
  b.auto=enabled;
  resetBattleTiming(b,3600,sameControl);
  assert.equal(b.auto,false);
 }
});
test('special instances cannot inherit ordinary archipelago scheduling permission',()=>{
 for(const extra of [{prison:{}},{dungeon:{}},{weeklyBossInstanceId:'weekly'},{godValleyInstanceId:'pvp'},{chroniclesInstanceId:'chronicles'}]){
  const b=engine.create('beach',{maxHP:200,maxEnergy:90},1000,()=>.5);
  Object.assign(b,extra,{auto:true});
  resetBattleTiming(b,3,true);
  assert.equal(b.auto,false);
 }
});
