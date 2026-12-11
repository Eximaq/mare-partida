'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
test('pending actions aggregate and select the first actionable character section',()=>{
 const file=path.join(__dirname,'../notification-system.js');assert.ok(fs.existsSync(file),'notification manager is not implemented');
 const N=require(file),m=N.create();
 m.update({attributes:5,talents:2,canBePromoted:true,unclaimedAchievements:['level-0','kills-0']});
 assert.deepEqual(m.state,{akuma:0,haki:0,inventory:0,swords:0,status:5,talents:2,hierarchy:1,achievements:2,profession:0,character:10,forge:0,contracts:0,prison:0,dungeons:0,hunt:0,weeklyBoss:0,swordEvent:0,godValley:0,kingdomWar:0,modes:0});assert.equal(m.focus(),'status');
 m.update({talents:2,canBePromoted:true,unclaimedAchievements:['level-0']});assert.equal(m.focus(),'talents');
 m.update({canBePromoted:true,unclaimedAchievements:['level-0']});assert.equal(m.focus(),'hierarchy');
 m.update({unclaimedAchievements:['level-0']});assert.equal(m.focus(),'achievements');
 m.update({});assert.equal(m.focus(),null);assert.equal(m.state.character,0);
});
test('observers only fire when counts change and never mutate player data',()=>{
 const m=require('../notification-system.js').create(),events=[],input={attributes:5};
 const off=m.subscribe(s=>events.push(s.character));m.update(input);m.update({attributes:5});
 assert.deepEqual(events,[0,5]);assert.deepEqual(input,{attributes:5});assert.ok(Object.isFrozen(m.state));
 off();m.update({attributes:0});assert.deepEqual(events,[0,5]);
});
test('badge labels hide zero and negative counts and cap the visual label at 99+',()=>{
 const N=require('../notification-system.js');
 for(const [n,want]of [[0,''],[-4,''],[1,'1'],[99,'99'],[100,'99+'],[500,'99+'],[NaN,''],[Infinity,'']])assert.equal(N.label(n),want);
 const m=N.create();m.update({attributes:-3,talents:NaN,canBePromoted:false});assert.equal(m.state.character,0);
});

test('public event availability contributes to its own tab and to Modes without consuming prison rewards',()=>{
 const m=require('../notification-system.js').create();
 const input={prison:2,dungeons:1,weeklyBoss:1,swordEvent:1,godValley:0,kingdomWar:1};
 m.update(input);
 assert.equal(m.state.weeklyBoss,1);
 assert.equal(m.state.swordEvent,1);
 assert.equal(m.state.kingdomWar,1);
 assert.equal(m.state.modes,6);
 assert.deepEqual(input,{prison:2,dungeons:1,weeklyBoss:1,swordEvent:1,godValley:0,kingdomWar:1});
 m.update({prison:2,dungeons:1,weeklyBoss:0,swordEvent:0,godValley:0,kingdomWar:0});
 assert.equal(m.state.modes,3);
 assert.equal(m.state.prison,2);
});

test('event counts ignore invalid values and cap their shared total safely',()=>{
 const state=require('../notification-system.js').derive({weeklyBoss:-1,swordEvent:NaN,godValley:Infinity,kingdomWar:Number.MAX_SAFE_INTEGER,prison:8});
 assert.equal(state.weeklyBoss,0);
 assert.equal(state.swordEvent,0);
 assert.equal(state.godValley,0);
 assert.equal(state.modes,Number.MAX_SAFE_INTEGER);
});

test('an unfinished profession daily task marks its own section and Character until server completion',()=>{
 const m=require('../notification-system.js').create();
 const daily={available:true,dayKey:'2026-12-08',serverNow:1796742000000,nextResetAt:1796785200000,rewardXp:50,completed:false,awardedXp:0,attempt:null};
 m.update({attributes:2,professionDaily:daily});
 assert.equal(m.state.profession,1);assert.equal(m.state.character,3);
 m.update({professionDaily:daily});assert.equal(m.focus(),'profession');
 m.update({professionDaily:{...daily,completed:true,awardedXp:50}});
 assert.equal(m.state.profession,0);assert.equal(m.state.character,0);
 m.update({professionDaily:{...daily,available:false}});assert.equal(m.state.profession,0);
 m.update({});assert.equal(m.state.profession,0);
 assert.equal(daily.completed,false,'Notification calculation does not award the task.');
});
