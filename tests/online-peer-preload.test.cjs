'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {fixture,canvas}=require('./helpers/player-v6-fixture.cjs');
const gameSource=fs.readFileSync(require.resolve('../game.js'),'utf8');
function peerPreloadContext(){
 const akuma=require('../akuma-system.js');
 return {
  game:null, session:{}, world:{hero:{direction:'south'}}, itemDefs:[],
  MareAkuma:{itemData:()=>null,activeSkills:()=>[],byId:akuma.byId,isZoan:akuma.isZoan},
  MareZoanTransition:{preload(){}}
 };
}

for(const scene of ['battlefield','lobby'])test('a '+scene+' peer can walk and fire north from the already decoded V6 appearance',async()=>{
 const f=fixture(),core=f.createCore();await core.ready;
 const peer={id:'marine-gunner',classId:'gunner',equipment:{weapon:{def:4}},appearance96:{gender:'masculino',skinColor:'ebony'}};
 const saved=JSON.stringify(peer),surface=canvas.createCanvas(300,240),ctx=surface.getContext('2d');
 core.drawPeer(ctx,peer,{scene,action:'idle',direction:'north',time:0,x:150,y:200});
 assert.equal(await core.prepareVisual(peer,{consumer:'shared-lobby',action:'idle',direction:'north'}),true);
 const count=f.loads.length;
 for(const action of ['idle','walk','attack']){
  assert.equal(core.drawPeer(ctx,peer,{scene:'battlefield',action,direction:'north',time:.4,progress:.4,x:150,y:200}),true);
  assert.equal(core.peerVisual().displayed[0].renderer,'player-v6');
  assert.equal(core.peerVisual().displayed[0].exact,true);
 }
 assert.equal(f.loads.length,count,'the first shot does not request a replacement sprite');
 assert.equal(JSON.stringify(peer),saved);
});

test('remote Zoan forms are requested with the roster before their first rendered attack',()=>{
 const start=gameSource.indexOf('  function warmCombatImpactArt('),end=gameSource.indexOf('\n  function syncFruitVfx(',start);
 assert(start>=0&&end>start);
 const requested=[],scope={...peerPreloadContext(),
  MareCombatVfx:{data:{classHits:{sword:'slash'},classSkills:{}},preload(){}},MareRankA:{has:()=>false,preload(){}},
  MareSpriteCombatV2:{fruits:{akuma_tori_phoenix:'phoenix',akuma_uma_uma:'uma'},preload:key=>requested.push(key)}};
 vm.runInNewContext(gameSource.slice(start,end)+';globalThis.warm=warmCombatImpactArt;',scope);
 scope.warm([{classId:'sword',fruitId:'akuma_tori_phoenix'},{classId:'sword',fruitId:'akuma_tori_phoenix'},
  {classId:'sword',fruitId:'akuma_uma_uma'},{classId:'sword',fruitId:'akuma_mera_mera'}]);
 assert.deepEqual(requested.sort(),['phoenix','uma']);
});

test('the unlimited Seven Blades room presents every connected peer in its own instance',()=>{
 const start=gameSource.indexOf('  function sharedLobbyPlayers('),end=gameSource.indexOf('\n  function drawSharedLobbyPlayer(',start);
 const id='seven-blades-live',stamp='2026-12-06T17:00:00Z';
 const peers=Array.from({length:40},(_,i)=>({id:'player-'+i,connected:true,instanceId:id,classId:'sword',
  world:{mapId:'arena-espadachins',position:{x:500+i,y:500},path:[],speed:0,direction:'front',serverNow:stamp,motionUntil:stamp}}));
 peers.push({...peers[1],id:'other-room',instanceId:'different'});
 peers.push({...peers[2],id:'disconnected',connected:false});
 const weekly={current:{id,mapId:'arena-espadachins',maxPlayers:null},peers};
 const scope={ONLINE_GAME:{available:true,data:{character:{id:'player-0'},online:{battle:{weeklyBossInstanceId:id},weeklyBoss:weekly}}},
  sharedLobbyFrame:null,noSharedPlayers:new Set(),scene:'hunt',world:{time:0},performance:{now:()=>100},
  mapKey:()=> 'arena-espadachins',navigator:()=>({path:(_from,to)=>[to]}),lobby96:{retainPeers(){}},
  MareOnlineGameUI:require('../apps/account-client/game-ui.js'),warmCombatImpactArt(){}};
 vm.runInNewContext(gameSource.slice(start,end)+';globalThis.peers=sharedLobbyPlayers;',scope);
 assert.equal(scope.peers().length,39,'the client cannot silently discard everyone after player sixteen');
 assert(scope.peers().every(p=>p.id!=='other-room'&&p.id!=='disconnected'&&p.id!=='player-0'));
});

test('God Valley death and respawn discard the prior walking route and attack clock',()=>{
 const start=gameSource.indexOf('  function sharedLobbyPlayers('),end=gameSource.indexOf('\n  function drawSharedLobbyPlayer(',start);
 const id='valley-respawn',epoch=Date.parse('2026-12-06T17:00:00Z');let at=0;
 const online={battle:{godValleyInstanceId:id},godValley:null};
 const publish=(hp,x)=>{online.godValley={arena:{id},peers:[{id:'peer',connected:true,instanceId:id,classId:'gunner',hp,attackPoses:[],
  world:{mapId:'good-valley',position:{x,y:500},path:[],speed:100,direction:'right',serverNow:new Date(epoch+at).toISOString(),motionUntil:new Date(epoch+at).toISOString()}}]};};
 const scope={ONLINE_GAME:{available:true,data:{character:{id:'local'},online}},sharedLobbyFrame:null,noSharedPlayers:new Set(),scene:'battlefield',world:{time:0},
  performance:{now:()=>at},mapKey:()=> 'good-valley',navigator:()=>({path:(_from,to)=>[to]}),lobby96:{retainPeers(){}},
  MareOnlineGameUI:require('../apps/account-client/game-ui.js'),warmCombatImpactArt(){}};
 vm.runInNewContext(gameSource.slice(start,end)+';globalThis.peers=sharedLobbyPlayers;',scope);
 publish(100,100);scope.peers();at=500;publish(100,150);scope.peers();at=600;assert(scope.peers()[0].moving);
 const alive=scope.sharedLobbyFrame.players[0];publish(0,160);const dead=scope.peers()[0];
 assert.equal(dead.x,160);assert.equal(dead.moving,false);assert.notEqual(dead.attackTimeline,alive.attackTimeline);
 at=800;publish(100,130);const respawned=scope.peers()[0];assert.equal(respawned.x,130);assert.equal(respawned.moving,false);
});

test('remote advanced fruit sheets preload for every supported public effect family',()=>{
 const start=gameSource.indexOf('  function warmCombatImpactArt('),end=gameSource.indexOf('\n  function syncFruitVfx(',start),requested=[];
 const fruits=['akuma_ope_ope','akuma_bari_bari','akuma_mera_mera','akuma_hie_hie','akuma_tori_phoenix'];
 const scope={...peerPreloadContext(),MareSpriteCombatV2:{fruits:{},preload(){}},
  MareCombatVfx:{data:{classHits:{},classSkills:{}},preload(){}},MareRankA:{has:id=>fruits.includes(id),preload:id=>requested.push(id)}};
 vm.runInNewContext(gameSource.slice(start,end)+';globalThis.warm=warmCombatImpactArt;',scope);
 scope.warm(fruits.map(fruitId=>({classId:'sword',fruitId})));
 assert.deepEqual(requested,fruits);
});

test('remote lower fruit controllers preload their approved artwork before a cast arrives',()=>{
 const start=gameSource.indexOf('  function warmCombatImpactArt('),end=gameSource.indexOf('\n  function syncFruitVfx(',start),requested=[];
 const fruits=['akuma_doru_doru','akuma_supa_supa','akuma_hoya_hoya','akuma_beri_beri'];
 const scope={...peerPreloadContext(),MareSpriteCombatV2:{fruits:{},preload(){}},
  MareCombatVfx:{data:{classHits:{},classSkills:{}},preload(){}},MareRankA:{has:()=>false,preload(){}},MarePeerFruitArt:{preload:id=>requested.push(id)}};
 vm.runInNewContext(gameSource.slice(start,end)+';globalThis.warm=warmCombatImpactArt;',scope);
 scope.warm(fruits.map(fruitId=>({classId:'sword',fruitId})));
 assert.deepEqual(requested,fruits);
});
