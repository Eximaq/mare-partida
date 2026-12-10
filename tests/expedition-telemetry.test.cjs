'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const telemetry=require('../hud-telemetry.js');
const snapshot=(version,gold,xp,wallet='1000',id='captain')=>({character:{id},online:{state:{version,gold:wallet},battle:gold===null?{}:{rewardTotals:{gold:String(gold),xp:String(xp)}}}});

test('confirmed battle gains enter the expedition once, independently of purchases and sales',()=>{
 const session={gold:0,xp:0};
 telemetry.syncRewards(session,snapshot(10,1000,5000));
 telemetry.syncRewards(session,snapshot(11,1042,5100,'642'));
 assert.equal(session.gold,42);assert.equal(session.xp,100);
 telemetry.syncRewards(session,snapshot(11,1042,5100,'642'));
 telemetry.syncRewards(session,snapshot(12,1042,5100,'999999'));
 assert.equal(session.gold,42);assert.equal(session.xp,100);
 telemetry.syncRewards(session,snapshot(13,1092,5250,'1'));
 assert.equal(session.gold,92);assert.equal(session.xp,250);
});

test('late snapshots and a reload cannot replay past expedition gains',()=>{
 const session={gold:0,xp:0};
 telemetry.syncRewards(session,snapshot(10,1000,5000));
 telemetry.syncRewards(session,snapshot(12,1092,5250));
 telemetry.syncRewards(session,snapshot(11,1042,5100));
 telemetry.syncRewards(session,snapshot(12,1092,5250));
 assert.equal(session.gold,92);assert.equal(session.xp,250);
 const reloaded={gold:0,xp:0};
 telemetry.syncRewards(reloaded,snapshot(12,1092,5250));
 assert.equal(reloaded.gold,0);assert.equal(reloaded.xp,0);
 telemetry.syncRewards(reloaded,snapshot(13,1100,5260));
 assert.equal(reloaded.gold,8);assert.equal(reloaded.xp,10);
});

test('first totals after an older server snapshot count the first reward without fabricating wallet gains',()=>{
 const session={gold:0,xp:0};
 telemetry.syncRewards(session,snapshot(10,null,null));
 telemetry.syncRewards(session,snapshot(11,null,null,'10000'));
 assert.equal(session.gold,0);
 telemetry.syncRewards(session,snapshot(12,37,80));
 assert.equal(session.gold,37);assert.equal(session.xp,80);
});

test('a replaced battle or character rebases counters instead of replaying another session',()=>{
 const session={gold:0,xp:0};
 telemetry.syncRewards(session,snapshot(10,1000,5000));
 telemetry.syncRewards(session,snapshot(11,1042,5100));
 telemetry.syncRewards(session,snapshot(12,0,0));
 telemetry.syncRewards(session,snapshot(13,8,12));
 assert.equal(session.gold,50);assert.equal(session.xp,112);
 telemetry.syncRewards(session,snapshot(1,7000,9000,'0','other-captain'));
 telemetry.syncRewards(session,snapshot(2,7005,9007,'0','other-captain'));
 assert.equal(session.gold,5);assert.equal(session.xp,7);
});

test('large authoritative totals retain small deltas and invalid snapshots do not move the cursor',()=>{
 const session={gold:0,xp:0};
 telemetry.syncRewards(session,snapshot(10,'900719925474099200','900719925474099300'));
 telemetry.syncRewards(session,snapshot(11,'900719925474099237','900719925474099380'));
 telemetry.syncRewards(session,snapshot(12,'NaN','12'));
 telemetry.syncRewards(session,snapshot(12,'900719925474099240','900719925474099385'));
 assert.equal(session.gold,40);assert.equal(session.xp,85);
});

test('offline earnings and both rates use the same elapsed hunt session',()=>{
 const stats=telemetry.stats({scene:'hunt',elapsed:60,xp:120,gold:45,levelXP:30,neededXP:100});
 assert.equal(stats.gold,45);assert.equal(stats.goldRate,2700);assert.equal(stats.rate,7200);
 assert.equal(telemetry.stats({scene:'hunt',elapsed:19,gold:45}).goldRate,null);
 assert.equal(telemetry.stats({scene:'lobby',elapsed:60,gold:45}).goldRate,null);
});

test('online rates include time in a hidden tab without advancing the combat clock',()=>{
 const source=fs.readFileSync(path.join(__dirname,'..','game.js'),'utf8');
 const tickStart=source.indexOf('  function tickOnline(dt){'),tickEnd=source.indexOf('  function tickSimulation(dt)',tickStart);
 const uiStart=source.indexOf('    const partyBattle=',source.indexOf('  function updateUI()'));
 const uiEnd=source.indexOf('    const tracker=',uiStart);
 let session={start:50,elapsed:60,gold:0,xp:0},data=snapshot(1,0,0);
 const metrics=(now,online=true)=>vm.runInNewContext(source.slice(uiStart,uiEnd)+'telemetry;',{
  ONLINE_GAME:online?{data}:null,session,scene:'hunt',game:{level:1,xp:0},xpNeeded:()=>100,
  MareHudTelemetry:telemetry,performance:{now:()=>now*1000},
 });
 telemetry.syncRewards(session,data);data=snapshot(2,60,120);telemetry.syncRewards(session,data);
 assert.equal(metrics(110).goldRate,3600);
 vm.runInNewContext(source.slice(tickStart,tickEnd)+'tickOnline(600);',{
  game:{},session,document:{hidden:true},ONLINE_GAME:{available:true,data},
 });
 data=snapshot(3,660,1320);telemetry.syncRewards(session,data);
 const resumed=metrics(710);
 assert.equal(resumed.seconds,660,'ten hidden minutes belong to the online expedition average');
 assert.equal(resumed.goldRate,3600);assert.equal(resumed.rate,7200);
 assert.equal(session.elapsed,60,'presentation must not advance combat simulation time');
 assert.equal(metrics(710,false).seconds,60,'offline simulation keeps its existing elapsed time');
 session={start:710,elapsed:0,gold:0,xp:0};
 assert.equal(metrics(730).seconds,20,'the existing new-session reset also resets the display clock');
});

test('leaving the party map uses the solo expedition totals until the member rejoins that room',()=>{
 const source=fs.readFileSync(path.join(__dirname,'..','game.js'),'utf8');
 const start=source.indexOf('    const partyBattle=',source.indexOf('  function updateUI()')),end=source.indexOf('    const tracker=',start);
 const battle={partyStartedAt:0,partyXpReceived:800,partyGoldReceived:'90'};
 const data={online:{battle,party:{group:{activity:{kind:'hunt',id:'room'}}}}};
 const metrics=()=>vm.runInNewContext(source.slice(start,end)+'telemetry;',{
  ONLINE_GAME:{data},session:{start:0,elapsed:60,gold:30,xp:120},scene:'hunt',game:{level:50,xp:0},xpNeeded:()=>100,
  MareHudTelemetry:telemetry,performance:{now:()=>60000},Date:{now:()=>60000},
 });
 assert.equal(metrics().earned,120);assert.equal(metrics().gold,30);
 battle.partyInstanceId='room';assert.equal(metrics().earned,800);assert.equal(metrics().gold,90);
 battle.partyInstanceId='previous-room';assert.equal(metrics().earned,120);
});
