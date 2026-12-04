'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const UI=require('../apps/account-client/game-ui.js');
function snapshot(){const id='god-valley:2026-12-03:1',peers=Array.from({length:20},(_,i)=>({id:'player-'+i,name:'Player '+i,factionId:i<5?'pirate':i<10?'marine':i<15?'revolutionary':'government',classId:'sword',connected:true,instanceId:id,hp:100,maxHp:120,equipment:{weapon:{def:0}},appearance:{hairStyle:'sample'},world:{mapId:'good-valley',position:{x:600+i,y:700}}}));return {battle:{godValleyInstanceId:id},godValley:{policy:{maxParticipants:20},arena:{id},peers}};}
test('God Valley presents the other 19 room members and targets only its 15 enemies',()=>{
 assert.equal(typeof UI.godValleyPresentation,'function');
 const online=snapshot(),view=UI.godValleyPresentation(online,'player-0','pirate');
 assert.equal(view.peers.length,19);assert.equal(view.targets.length,15);
 assert.deepEqual(view.peers[0].equipment,{weapon:{def:0}});
 assert(view.targets.every(p=>p.source==='god-valley'&&p.factionId!=='pirate'&&p.maxHP===120));
 assert.equal(view.targets[0].x,605);
});
test('God Valley never displays disconnected players, other matches or enemy corpses as attack targets',()=>{
 assert.equal(typeof UI.godValleyPresentation,'function');
 const online=snapshot();online.godValley.serverNow='2026-12-03T21:00:00Z';online.godValley.peers[9].protectedUntil=Date.parse(online.godValley.serverNow)+5000;online.godValley.peers[5].hp=0;online.godValley.peers[6].connected=false;online.godValley.peers[7].instanceId='god-valley:2026-12-03:2';online.godValley.peers[8].world.mapId='lobby';
 const view=UI.godValleyPresentation(online,'player-0','pirate');
 assert.equal(view.peers.length,16);assert.equal(view.targets.length,10);
 online.battle.godValleyInstanceId='old';assert.equal(UI.godValleyPresentation(online,'player-0','pirate'),null);
});
test('parallel rooms on the same map never share visible players or targets',()=>{
 const online=snapshot(),other=snapshot().godValley.peers.map(p=>({...p,id:'other-'+p.id,instanceId:'god-valley:2026-12-03:2'}));
 online.godValley.peers=[...other,...online.godValley.peers];
 const view=UI.godValleyPresentation(online,'player-0','pirate');
 assert.equal(view.peers.length,19);assert.equal(view.targets.length,15);
 assert(view.peers.every(p=>!p.id.startsWith('other-')));
});
