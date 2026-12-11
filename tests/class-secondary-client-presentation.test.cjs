'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../game.js'),'utf8');
const C=require('../character-system.js'),classes=require('../character-catalog.js').create({characters:C}).classes;
const UI=require('../apps/account-client/game-ui.js');
function declaration(name){const start=source.indexOf('  function '+name+'(');assert(start>=0,name);const next=source.indexOf('\n  function ',start+2);return source.slice(start,next);}

test('owner free area VFX follows confirmed resolution once and preserves individual damage numbers',()=>{
 const emitted=[],numbers=[],scope={game:{classId:'sword'},classes,session:{},world:{hero:{x:900,y:900},time:1},
  MareCombatVfx:require('../combat-vfx.js'),emitCombatVfx:(kind,actor)=>emitted.push({kind,actor}),showOnlineDamage:e=>numbers.push(e.seq)};
 vm.runInNewContext(['classSkillEffect','isFreeClassAreaEffect','presentOnlineImpact'].map(declaration).join('\n'),scope);
 const effect={seq:2,type:'skillEffect',attackSeq:1,source:'class',skillIndex:1,x:50,y:60};
 scope.presentOnlineImpact(effect);scope.presentOnlineImpact(effect);
 for(let i=0;i<3;i++)scope.presentOnlineImpact({seq:3+i,type:'damage',attackSeq:1,source:'class',skillIndex:1,amount:10},{id:'enemy'+i,x:70+i,y:80});
 assert.equal(emitted.length,1);assert.equal(emitted[0].kind,'arcoHorizonte');assert.equal(emitted[0].actor.x,50);assert.equal(emitted[0].actor.y,60);
 assert.deepEqual(numbers,[3,4,5]);
});

test('owner impact queue dispatches free area effects without requiring a selected monster',()=>{
 const events=[],scope={world:{time:1,mobs:[]},session:{onlineImpacts:UI.createImpactTimeline()},lastTime:1000,performance:{now:()=>1000},
  presentOnlineFruitPose(){},stepBasicAttack(){},stepCombatVfx(){},sharedLobbyPlayers:()=>[],isOnlinePvpCombat:()=>false,
  updateTargetHealth(){},presentOnlineImpact:e=>events.push(e),classes,game:{classId:'sword'}};
 vm.runInNewContext(['isFreeClassAreaEffect','tickOnlineBattle'].map(declaration).join('\n'),scope);
 const event={seq:2,type:'skillEffect',at:1200,attackSeq:1,source:'class',skillIndex:1,x:50,y:60};
 scope.session.onlineImpacts.remember(1,1000,1);assert(scope.session.onlineImpacts.schedule(event,1));
 scope.tickOnlineBattle(.01);assert.equal(events.length,0);scope.world.time=1.2;scope.tickOnlineBattle(.2);assert.equal(events.length,1);
});

test('the live snapshot consumer shows the free cast pose before its confirmed area effect',()=>{
 const emitted=[],swings=[],cast={seq:1,type:'skill',index:1,x:50,y:60,startedAt:1000,duration:.5,direction:'right'};
 const b={area:'beach',mobs:[],events:[cast],seq:1,cooldowns:[0,3],guard:0,blessing:0,respawn:0,auto:false};
 const online={battle:b,world:{serverNow:new Date(1100).toISOString()}},scope={ONLINE_GAME:{data:{character:{id:'self'},online}},
  game:{classId:'sword'},classes,session:{},world:{time:1,mobs:[],hero:{x:50,y:60},fx:[]},onlineBattleSnapshot:null,onlineBattleSeq:0,
  MareOnlineGameUI:UI,MareCombatVfx:require('../combat-vfx.js'),MareTalentCombat:{create:()=>({})},MareUltimates:{start:()=>({})},MareHaki:{start:()=>({})},
  structuredClone,syncOnlineFruit(){},isOnlinePvpCombat:()=>false,currentPanel:null,emitCombatVfx:(kind,actor)=>emitted.push({kind,actor}),
  presentOnlineSwing:(...args)=>{swings.push(args);return true;},lastTime:1000,performance:{now:()=>1000},
  presentOnlineFruitPose(){},stepBasicAttack(){},stepCombatVfx(){},sharedLobbyPlayers:()=>[],updateTargetHealth(){}};
 vm.runInNewContext(['classSkillEffect','isFreeClassAreaEffect','syncOnlineBattle','presentReceivedSwing','presentOnlineImpact','tickOnlineBattle'].map(declaration).join('\n'),scope);
 scope.syncOnlineBattle();assert.equal(swings.length,1);assert.equal(emitted.length,0,'acceptance starts the pose only');
 const effect={seq:2,type:'skillEffect',at:1300,attackSeq:1,id:'hero',source:'class',skillIndex:1,x:50,y:60};
 online.battle={...b,events:[cast,effect],seq:2};online.world.serverNow=new Date(1400).toISOString();scope.world.time=1.05;
 scope.syncOnlineBattle();assert.equal(emitted.length,0,'resolution follows the recovered swing clock');
 scope.world.time=1.2;scope.tickOnlineBattle(.15);assert.equal(emitted.length,1);assert.equal(emitted[0].kind,'arcoHorizonte');
 scope.syncOnlineBattle();assert.equal(emitted.length,1,'snapshot replay cannot restart the area');
});

test('shared God Valley consumer forwards confirmed free area art to its existing peer clock',()=>{
 let at=100;const id='valley-area',stamp=new Date(1400).toISOString(),effect={seq:2,type:'skillEffect',at:1300,attackSeq:1,id:'remote',source:'class',skillIndex:1,x:40,y:70};
 const online={battle:{godValleyInstanceId:id},godValley:{arena:{id},peers:[{id:'remote',connected:true,instanceId:id,hp:100,classId:'sword',attackPoses:[],impacts:[effect],
  world:{mapId:'good-valley',position:{x:50,y:30},path:[],speed:0,direction:'right',serverNow:stamp,motionUntil:stamp}}]}};
 const scope={ONLINE_GAME:{available:true,data:{character:{id:'self'},online}},sharedLobbyFrame:null,noSharedPlayers:new Set(),scene:'battlefield',world:{time:0},performance:{now:()=>at},
  mapKey:()=> 'good-valley',navigator:()=>({path:(_from,to)=>[to]}),lobby96:{retainPeers(){}},MareOnlineGameUI:UI,MareDuelPeerCombat:require('../duel-peer-combat.js'),warmCombatImpactArt(){}};
 vm.runInNewContext(declaration('sharedLobbyPlayers'),scope);const peer=scope.sharedLobbyPlayers()[0];
 assert(peer.duelShots,'shared peers need the same confirmed free area presentation');
 assert.equal(peer.duelShots.sampleEffects(peer,1300,()=>null).length,1);
});
