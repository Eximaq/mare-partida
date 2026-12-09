'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const UI=require('../apps/account-client/game-ui.js');
const source=fs.readFileSync(require.resolve('../game.js'),'utf8');
const start=source.indexOf('  function sharedLobbyPlayers('),end=source.indexOf('\n  function drawSharedLobbyPlayer(',start);
function fixture(){
 const epoch=Date.parse('2026-12-09T21:00:00Z'),id='valley-frame-1';
 let at=100,samples=0;
 const online={battle:{godValleyInstanceId:id},godValley:{arena:{id},peers:Array.from({length:20},(_,i)=>({
  id:'p'+i,connected:true,instanceId:id,classId:i%2?'gunner':'sword',hp:500,maxHp:500,energy:300,maxEnergy:300,
  attackPoses:[],fruitId:'akuma_doru_doru',fruitVisual:{fruitId:'akuma_doru_doru',effects:{shots:[{
   kind:'doru',started:epoch/1000,until:epoch/1000+2,x:i*20,y:100,
   samples:[{at:epoch/1000,x:i*20,y:100},{at:epoch/1000+1,x:i*20+40,y:100}]
  }]}},
  world:{mapId:'good-valley',position:{x:600+i*20,y:700},path:[],speed:100,direction:'right',
   serverNow:new Date(epoch+at).toISOString(),motionUntil:new Date(epoch+at).toISOString()}
 }))}};
 const ui={...UI,createPeerFruitPresentation(...args){
  const presentation=UI.createPeerFruitPresentation(...args);
  return {...presentation,sample(time){samples++;return presentation.sample(time);}};
 }};
 const scope={ONLINE_GAME:{available:true,data:{character:{id:'p0'},online}},sharedLobbyFrame:null,noSharedPlayers:new Set(),
  scene:'battlefield',world:{time:0},lastTime:100,performance:{now:()=>at},mapKey:()=> 'good-valley',
  navigator:()=>({path:(_from,to)=>[to]}),lobby96:{retainPeers(){}},MareOnlineGameUI:ui,warmCombatImpactArt(){}};
 vm.runInNewContext(source.slice(start,end)+';globalThis.peers=sharedLobbyPlayers;',scope);
 return {scope,online,read:()=>scope.peers(),samples:()=>samples,
  frame(time){at=time;scope.lastTime=time;scope.world.time=time/1000;},elapse(time){at+=time;}};
}
test('twenty-player room shares one visual sample between simulation, ambience and draw in each frame',()=>{
 const f=fixture(),first=f.read(),fruit=first[0].sampledFruit;
 assert.equal(first.length,19);
 f.elapse(2);f.read();f.elapse(3);f.read();
 assert.equal(f.samples(),19,'three readers must not run the same nineteen fruit timelines three times');
 assert.equal(first[0].sampledFruit,fruit,'target and artwork consume the same position and phase in one frame');
 f.frame(116);f.read();
 assert.equal(f.samples(),38,'the following frame must still advance every peer');
 assert.notEqual(first[0].sampledFruit,fruit);
});
test('a fresh authoritative snapshot invalidates the frame cache immediately on death and room change',()=>{
 const f=fixture();f.read();
 const peers=structuredClone(f.online.godValley.peers);peers[1].hp=0;
 f.online.godValley={...f.online.godValley,peers};
 const dead=f.read().find(p=>p.id==='p1');
 assert.equal(dead.hp,0);assert.equal(dead.sampledFruit,null,'a cached alive effect must not survive death');
 f.online.battle={godValleyInstanceId:'valley-frame-2'};
 f.online.godValley={arena:{id:'valley-frame-2'},peers};
 assert.equal(f.read().length,0,'a different room cannot keep old participants');
});
test('unchanged frame keys never keep disconnected or stale room ghosts alive',()=>{
 const f=fixture();f.read();
 f.elapse(5001);
 assert.equal(f.read().length,0);
 f.scope.ONLINE_GAME.available=false;
 assert.equal(f.read().length,0);
 assert.equal(f.scope.sharedLobbyFrame,null);
});
