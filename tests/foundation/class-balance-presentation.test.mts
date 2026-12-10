import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const UI=require('../../apps/account-client/game-ui.js');
const F=require('../../tools/class-balance/fixtures.cjs');
const E=require('../../world-battle.cjs');

test('online attributes show the authoritative PvE cadence and recovery without rewriting the fighter',()=>{
 const f=F.fighter('cyborg'),battle=E.create(null,f.stats,1000,()=>.5);
 const data={online:{combatPreview:f,battle,state:{version:1}}};
 const before=structuredClone(data),shown=UI.derived({},data);
 const actual=E.combatStats(structuredClone(battle),{...f,combatMode:'pve',now:1000});
 for(const key of ['maxHP','speed','healthRegen','vitalityHealthRegen'])assert.equal(shown[key],actual[key],key);
 assert.deepEqual(data,before);
});

test('God Valley full-health bars use the contextual HP pool and return to PvE on exit',()=>{
 const f=F.fighter('cyborg'),battle=E.create(null,f.stats,1000,()=>.5);
 const actual=E.combatStats(battle,{...f,combatMode:'pvp',now:1000});
 battle.godValleyInstanceId='battle-fixture';battle.hp=actual.maxHP;
 const data={online:{combatPreview:f,battle,state:{version:1}}},canonical=structuredClone(f);
 assert.equal(UI.derived({},data).maxHP,battle.hp,'full HP must render as 100% inside the arena');
 delete battle.godValleyInstanceId;
 assert.equal(UI.derived({},data).maxHP,f.stats.maxHP);
 assert.deepEqual(f,canonical);
});
