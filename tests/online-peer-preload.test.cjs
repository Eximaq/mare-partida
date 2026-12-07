'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const lobbySource=fs.readFileSync(require.resolve('../paper-doll-96-lobby.js'),'utf8');
const gameSource=fs.readFileSync(require.resolve('../game.js'),'utf8');
const settle=()=>new Promise(resolve=>setImmediate(resolve));

async function fixture(){
 const requested=[];
 const native={ready:Promise.resolve(),selectVisual:()=>({}),snapshot:()=>({}),height:()=>96,
  async prepareConfiguration([pose]){requested.push({...pose.options});return {coverage:[pose.options],release(){},draw:()=>true};}};
 const root={MareHeadgear:{hidden:()=>false},MareReworkNativeHD:{create:()=>native}};
 const run=new Function('globalThis','URL','fetch','performance','AbortController','console',lobbySource+';return globalThis.MarePaperDoll96Lobby;');
 const lobby=run(root,class URL{},async()=>({ok:false}),performance,AbortController,{error(){}}).create({baseURL:'https://fixture.invalid/'});
 await lobby.ready;
 const peer={id:'marine-gunner',classId:'gunner',equipment:{weapon:{def:4}}};
 const draw=scene=>lobby.drawPeer({},peer,{scene,action:'idle',direction:'north',time:0});
 return {lobby,requested,draw};
}

test('a God Valley peer prepares its north attack before the first shot',async()=>{
 const f=await fixture();f.draw('battlefield');await settle();
 assert(f.requested.some(p=>p.action==='attack'&&p.direction==='north'),
  'the active battlefield must warm the class attack while the peer is idle');
 const count=f.requested.length;
 for(let i=0;i<5;i++)f.draw('battlefield');
 await settle();assert.equal(f.requested.length,count,'render frames reuse the prepared clips');
});

test('entering combat warms attacks even when the same direction was ready in the port',async()=>{
 const f=await fixture();f.draw('lobby');await settle();
 assert.equal(f.requested.some(p=>p.action==='attack'),false);
 f.draw('battlefield');await settle();
 assert(f.requested.some(p=>p.action==='attack'&&p.direction==='north'),
  'the port warmup must not suppress the combat warmup');
});

test('remote Zoan forms are requested with the roster before their first rendered attack',()=>{
 const start=gameSource.indexOf('  function warmCombatImpactArt('),end=gameSource.indexOf('\n  function syncFruitVfx(',start);
 assert(start>=0&&end>start);
 const requested=[],scope={game:null,itemDefs:[],MareAkuma:{itemData:()=>null,activeSkills:()=>[]},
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
 const scope={game:null,itemDefs:[],MareAkuma:{itemData:()=>null,activeSkills:()=>[]},MareSpriteCombatV2:{fruits:{},preload(){}},
  MareCombatVfx:{data:{classHits:{},classSkills:{}},preload(){}},MareRankA:{has:id=>fruits.includes(id),preload:id=>requested.push(id)}};
 vm.runInNewContext(gameSource.slice(start,end)+';globalThis.warm=warmCombatImpactArt;',scope);
 scope.warm(fruits.map(fruitId=>({classId:'sword',fruitId})));
 assert.deepEqual(requested,fruits);
});

test('remote lower fruit controllers preload their approved artwork before a cast arrives',()=>{
 const start=gameSource.indexOf('  function warmCombatImpactArt('),end=gameSource.indexOf('\n  function syncFruitVfx(',start),requested=[];
 const fruits=['akuma_doru_doru','akuma_supa_supa','akuma_hoya_hoya','akuma_beri_beri'];
 const scope={game:null,itemDefs:[],MareAkuma:{itemData:()=>null,activeSkills:()=>[]},MareSpriteCombatV2:{fruits:{},preload(){}},
  MareCombatVfx:{data:{classHits:{},classSkills:{}},preload(){}},MareRankA:{has:()=>false,preload(){}},MarePeerFruitArt:{preload:id=>requested.push(id)}};
 vm.runInNewContext(gameSource.slice(start,end)+';globalThis.warm=warmCombatImpactArt;',scope);
 scope.warm(fruits.map(fruitId=>({classId:'sword',fruitId})));
 assert.deepEqual(requested,fruits);
});
