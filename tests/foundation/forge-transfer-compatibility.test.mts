import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';

const engine=createRequire(import.meta.url)('../../world-battle.cjs');
// Calculated from the unmodified 4ee12b7711f12e09454deffe715809b2074e50f2 checkout.
const previous='93adc3f46d2b5e0909b78a3bddf082e22e5be537a98270e024721cff9d9eae4a';
const saved=(rulesHash:string)=>{
 const state=engine.create('beach',{maxHP:200,maxEnergy:90},1000,()=>.5);
 Object.assign(state,{rulesHash,auto:true,autoSkills:false,hp:31,energy:29,clock:345,
  attackClock:14,targetId:state.mobs[0].id,cooldowns:[2,4],
  pending:{id:'attack',impactAt:346},projectiles:[{id:'shot',arrivesAt:347}],
  rewardIds:['receipt'],seq:9});
 state.mobs[0].hp=42;
 state.hunts.areas.beach.kills=17;
 return state;
};

test('forge and XP policy rollout resumes the audited predecessor without changing ongoing combat',()=>{
 const state=saved(previous),before=structuredClone(state);
 engine.upgradeBalance(state);
 assert.deepEqual(state,{...before,rulesHash:engine.rulesHash});
 engine.upgradeBalance(state);
 assert.deepEqual(state,{...before,rulesHash:engine.rulesHash},'reload is idempotent');
});

test('forge compatibility preserves the current simulation and leaves unknown signatures blocked',()=>{
 for(const hash of [engine.rulesHash,'f'.repeat(64)]){
  const state=saved(hash),before=structuredClone(state);
  engine.upgradeBalance(state);
  assert.deepEqual(state,before);
 }
});
