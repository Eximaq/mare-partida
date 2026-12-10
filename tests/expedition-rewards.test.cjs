'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const telemetry=require('../hud-telemetry.js');

test('committed reward amounts feed exact cumulative totals and do not count the same receipt twice',async()=>{
 const {recordExpeditionRewards}=await import('../apps/game-server/src/characters/expedition-rewards.ts');
 const battle={area:'beach',metrics:{seconds:70,damage:800}};
 recordExpeditionRewards(battle,{gold:42n,xp:100n},'reward-a');
 recordExpeditionRewards(battle,{gold:42n,xp:100n},'reward-a');
 assert.equal(battle.rewardTotals.gold,'42');assert.equal(battle.rewardTotals.xp,'100');
 assert.deepEqual(battle.metrics,{seconds:70,damage:800});
 const persisted=JSON.parse(JSON.stringify(battle));
 persisted.area='swamp';persisted.partyInstanceId='party-room';persisted.mobs=[];
 recordExpeditionRewards(persisted,{gold:8n,xp:25n},'reward-b');
 assert.equal(persisted.rewardTotals.gold,'50');assert.equal(persisted.rewardTotals.xp,'125');
});

test('server accumulation and client polling preserve large totals, small deltas and rollback',async()=>{
 const {recordExpeditionRewards}=await import('../apps/game-server/src/characters/expedition-rewards.ts');
 const battle={rewardTotals:{gold:'900719925474099200',xp:'900719925474099300',lastRequestId:'old'}};
 const session={gold:0,xp:0};
 const data=(version,b)=>({character:{id:'captain'},online:{state:{version},battle:b}});
 telemetry.syncRewards(session,data(10,battle));
 const aborted=structuredClone(battle);recordExpeditionRewards(aborted,{gold:500n,xp:900n},'aborted');
 telemetry.syncRewards(session,data(10,battle));
 assert.equal(session.gold,0);assert.equal(session.xp,0);
 recordExpeditionRewards(battle,{gold:37n,xp:80n},'committed');
 telemetry.syncRewards(session,data(11,battle));telemetry.syncRewards(session,data(11,battle));
 assert.equal(session.gold,37);assert.equal(session.xp,80);
});

test('invalid reward totals cannot decrease earned values',async()=>{
 const {recordExpeditionRewards}=await import('../apps/game-server/src/characters/expedition-rewards.ts');
 const battle={};recordExpeditionRewards(battle,{gold:10n,xp:20n},'first');
 assert.throws(()=>recordExpeditionRewards(battle,{gold:-1n,xp:0n},'invalid'),RangeError);
 assert.equal(battle.rewardTotals.gold,'10');assert.equal(battle.rewardTotals.xp,'20');
});
