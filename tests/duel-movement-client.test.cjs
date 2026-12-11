'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const {createSession}=require('../apps/account-client/game-session.js');
const UI=require('../apps/account-client/game-ui.js');
const GameDuel=require('../duel-ui.js');
const source=fs.readFileSync(require.resolve('../game.js'),'utf8');
const SELF='11111111-1111-4111-8111-111111111111',OTHER='22222222-2222-4222-8222-222222222222';
const ROOM='33333333-3333-4333-8333-333333333333',NEXT='55555555-5555-4555-8555-555555555555';
const AT='2026-12-10T12:00:00.000Z';
const turn=()=>new Promise(resolve=>setImmediate(resolve));
function block(start,end){const a=source.indexOf(start),b=source.indexOf(end,a);assert(a>=0&&b>a,start);return source.slice(a,b);}
// Execute the production input dispatch, navigation input and lifecycle hooks.
// Only the HTTP boundary waits: the real session creates/version-checks intents.
const declarations=[
 block('  let onlineWorldFrame=','\n  let onlineUI='),
 block('  function previewOnlineWalk(','  function navigateEntity('),
 block('  function enterOnlineCombat(','  function applyOnlineEquipment('),
 block('  function isGodValleyCombat(','  function manualDuelAttack('),
 block('  function syncOnlineGame(','  function tickOnline('),
].join('\n');

async function fixture({duel=true,valley=false,locked=false,prediction=false,area='beach'}={}){
 if(valley)duel=false;
 const character={id:SELF,name:'Navegante',classId:'sword',factionId:'pirate'},saved=new Map(),commands=[],waiting=[],frames=[],errors=[];
 let seq=0,failRead=false,clock=1000;
 const mapId=duel?'dressrosa-colosseum':valley?'good-valley':area;
 const world={mapId,area:mapId,position:{x:400,y:500},path:[],speed:100,direction:'right',serverNow:AT,motionUntil:AT};
 const peer={id:OTHER,name:'Rival',classId:'sword',factionId:'marine',level:50,hp:100,maxHp:100,connected:true,instanceId:ROOM,world:{...world,position:{x:600,y:500}}};
 const online={state:{characterId:SELF,version:7,level:50,gold:'0',experience:'0'},sync:{protocol:2},party:{group:null,invites:[]},lobby:null,world,battle:{hp:100,duelInstanceId:duel?ROOM:null,godValleyInstanceId:valley?ROOM:null},
  godValley:valley?{available:true,serverNow:AT,event:{id:ROOM,status:'active'},registered:true,arena:{id:ROOM,mapId,editionId:'valley-test'},peers:[peer,{...peer,id:NEXT}]}:null,
  duel:duel?{available:true,arena:{id:ROOM,mapId:world.mapId,phase:'active',selfId:SELF,opponentId:OTHER,rules:{allowPotions:true,allowAkuma:true}},peers:[peer]}:null};
 const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json'}});
 const client=createSession({storage:{getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)},
  uuid:()=>`44444444-4444-4444-8444-${String(++seq).padStart(12,'0')}`,now:()=>Date.parse(AT),monotonic:()=>1000,
  fetch:async(url,options={})=>{
   if(url==='/v1/me')return reply({character});
   if(url==='/v1/auth/csrf')return reply({csrfToken:'fixture-only'});
   if(url.endsWith('/control'))return reply({epoch:1,token:'A'.repeat(43)});
   if(url.endsWith('/online-state'))return failRead?reply({error:'unavailable'},503):reply(online);
   if(url.endsWith('/frame'))return new Promise(resolve=>frames.push({resolve,body:structuredClone({protocol:2,characterId:character.id,
    version:online.state.version,serverNow:AT,world:online.world,battle:online.battle,lobby:null,partyMotion:{group:null},duel:online.duel,godValley:online.godValley})}));
   if(url.endsWith('/commands')){
    const command=JSON.parse(options.body);commands.push(command);
    return new Promise(resolve=>waiting.push({command,resolve}));
   }
   throw Error('Unexpected HTTP request: '+url);
  }});
 await client.load();await client.acquire();
 const presentation=UI.createWorldPresentation(prediction?{walk:true,predict:true,route:(_from,to)=>[{...to}]}:{});presentation.update(world,1000);
 const scope={ONLINE_GAME:client,MareOnlineGameUI:UI,GameDuel,game:null,session:{},keys:new Set(),currentPanel:null,autoPlay:false,
  onlineUI:{error(error){errors.push(error.code);}},onlineAttackWorking:false,onlineEncounterId:null,onlineProjectionSnapshot:null,
  world:{hero:{...world.position},time:1,target:null,mobs:[{id:OTHER,x:600,y:500,alive:true,hp:100},{id:NEXT,x:650,y:500,alive:true,hp:100}]},scene:duel||valley?'battlefield':area==='lobby'?'lobby':'hunt',lobbyAction:null,lobbyDestination:null,
  document:{hidden:false},performance:{now:()=>clock},actionLocked:()=>locked,mapKey:()=>client.data?.online.world?.mapId,
  getDerived:()=>({moveSpeed:100,range:60}),navigator:()=>({clear:()=>true,move(target,dx,dy){target.x+=dx;target.y+=dy;}}),
  frame:{snapshot:world,received:1000,presentation},closePanel(){},distance:(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)};
 vm.createContext(scope);vm.runInContext(declarations+'\nonlineWorldFrame=frame;',scope);
 client.subscribe(()=>scope.syncOnlineGame());
 async function finish(index=0){
  const pending=waiting[index];assert.ok(pending,'command '+index+' reached the HTTP boundary');
  online.state.version++;pending.resolve(reply({requestId:pending.command.requestId,state:online.state}));await turn();
 }
 async function reject(index=0,code='state_version_conflict',version=online.state.version+1){
  const pending=waiting[index];assert.ok(pending,'command '+index+' reached the HTTP boundary');
  online.state.version=version;pending.resolve(reply({error:code},code==='command_rate_limited'?429:409));await turn();
 }
 async function finishFrame(index=0,change=()=>{}){const frame=frames[index];assert.ok(frame);change(frame.body);frame.resolve(reply(frame.body));await turn();}
 return {scope,client,commands,online,character,finish,reject,finishFrame,errors,elapse(ms){clock+=ms;},advance(ms){clock+=ms;scope.tickOnlineWorld();},failRead(value){failRead=value;}};
}

test('duel arrow input still submits movement while an attack pose is active',async()=>{
 const f=await fixture({locked:true});f.scope.keys.add('arrowright');f.scope.tickOnlineWorld();await turn();
 assert.equal(f.commands.length,1,'an attack pose must not swallow direction input');
 assert.equal(f.commands[0].action,'world.move');assert.deepEqual(f.commands[0].payload,{x:650,y:500});await f.finish();
});

test('ordinary world combat retains its existing attack movement lock',async()=>{
 const f=await fixture({duel:false,locked:true});f.scope.keys.add('arrowright');f.scope.tickOnlineWorld();await turn();
 assert.equal(f.commands.length,0);
});

test('duel clicks keep only the newest destination until the active command confirms',async()=>{
 const f=await fixture();const attack=f.scope.onlineWorldCommand('duel.execute',{op:'attack',targetId:OTHER});await turn();
 assert.equal(f.scope.walkTo({x:600,y:500}),true);assert.equal(f.scope.walkTo({x:500,y:600}),true);
 assert.equal(f.commands.length,1,'new movement does not race the in-flight command');
 await f.finish();await attack;
 assert.equal(f.commands.length,2,'the latest movement is submitted automatically after confirmation');
 assert.equal(f.commands[1].action,'world.move');assert.deepEqual(f.commands[1].payload,{x:500,y:600});
 assert.deepEqual(f.commands.map(c=>c.expectedVersion),[7,8]);
 assert.notEqual(f.commands[0].requestId,f.commands[1].requestId,'a movement intent has its own idempotency key');
 await f.finish(1);
});

test('duel movement also survives an in-flight command started by another HUD control',async()=>{
 const f=await fixture();const pending=f.client.command('battle.target',{targetId:OTHER});await turn();
 f.scope.walkTo({x:600,y:510});assert.equal(f.commands.length,1);await f.finish();await pending;
 assert.equal(f.commands.length,2);assert.deepEqual(f.commands[1].payload,{x:600,y:510});await f.finish(1);
});

test('releasing a direction during a duel attack replaces an unsent move with stop',async()=>{
 const f=await fixture({locked:true});const pending=f.scope.onlineWorldCommand('duel.execute',{op:'attack',targetId:OTHER});await turn();
 f.scope.keys.add('arrowright');f.scope.tickOnlineWorld();f.scope.keys.clear();f.scope.tickOnlineWorld();
 assert.equal(f.commands.length,1);await f.finish();await pending;
 assert.equal(f.commands.length,2);assert.equal(f.commands[1].action,'world.stop');assert.deepEqual(f.commands[1].payload,{});await f.finish(1);
});

test('duel stop supersedes an in-flight movement without waiting for its long route',async()=>{
 const f=await fixture();f.scope.keys.add('arrowright');f.scope.tickOnlineWorld();await turn();
 f.scope.keys.clear();f.scope.tickOnlineWorld();assert.equal(f.commands.length,1);await f.finish();
 assert.equal(f.commands.length,2);assert.equal(f.commands[1].action,'world.stop');await f.finish(1);
});

test('a ground click after releasing the arrows supersedes the previous keyboard destination',async()=>{
 const f=await fixture();f.scope.keys.add('arrowright');f.scope.tickOnlineWorld();await turn();
 f.scope.keys.clear();f.scope.walkTo({x:420,y:650});f.scope.tickOnlineWorld();await f.finish();
 assert.equal(f.commands.length,2);assert.equal(f.commands[1].action,'world.move');
 assert.deepEqual(f.commands[1].payload,{x:420,y:650});await f.finish(1);
});

for(const change of ['character','room','finished','countdown','hidden'])test('queued duel movement is discarded after '+change,async()=>{
 const f=await fixture();const pending=f.scope.onlineWorldCommand('duel.execute',{op:'attack',targetId:OTHER});await turn();
 assert.equal(f.scope.walkTo({x:600,y:550}),true);
 if(change==='character'){f.character.id=OTHER;f.online.state.characterId=OTHER;await f.client.load();}
 if(change==='room'){f.online.battle.duelInstanceId=NEXT;f.online.duel.arena.id=NEXT;await f.client.read(true);}
 if(change==='finished'){f.online.battle.duelInstanceId=null;f.online.duel.arena=null;f.online.world.mapId='lobby';await f.client.read(true);}
 if(change==='countdown'){f.online.duel.arena.phase='countdown';await f.client.read(true);}
 if(change==='hidden')f.scope.document.hidden=true;
 await f.finish();await pending;assert.equal(f.commands.length,1,'a previous context cannot resume movement later');
});

test('a lost connection discards queued duel movement before the pending receipt recovers',async()=>{
 const f=await fixture();const pending=f.scope.onlineWorldCommand('duel.execute',{op:'attack',targetId:OTHER});await turn();
 assert.equal(f.scope.walkTo({x:600,y:550}),true);f.failRead(true);await assert.rejects(f.client.read(true));
 f.failRead(false);await f.finish();await pending;assert.equal(f.commands.length,1,'restoring availability must not replay stale walking');
});

test('busy ordinary world clicks keep their existing rejection instead of joining the duel queue',async()=>{
 const f=await fixture({duel:false});const pending=f.client.command('battle.target',{targetId:OTHER});await turn();
 assert.equal(f.scope.walkTo({x:600,y:550}),false);await f.finish();await pending;assert.equal(f.commands.length,1);
});

test('an old queued click cannot restart walking after releasing a direction key',async()=>{
 const f=await fixture({duel:false});
 f.scope.keys.add('arrowright');f.advance(0);await turn();
 f.elapse(45);await f.finish();f.elapse(15);f.scope.walkTo({x:250,y:500});
 f.scope.keys.clear();f.advance(70);await turn();f.elapse(45);await f.finish(1);
 f.advance(92);await turn();
 assert.deepEqual(f.commands.map(c=>c.action),['world.move','world.stop']);
});

for(const area of ['lobby','dawn']){
 test(area+': a fresh click between the send deadline and the next frame replaces the waiting destination',async()=>{
  const f=await fixture({duel:false,area});
  const a={x:750,y:500},b={x:180,y:500},c={x:500,y:750};
  f.scope.walkTo(a);await turn();f.elapse(45);await f.finish();
  f.elapse(15);f.scope.walkTo(b);await turn();
  assert.equal(f.commands.length,1,'B must wait during the movement send interval');
  // Input can arrive after 125 ms but before requestAnimationFrame drains B.
  f.elapse(70);f.scope.walkTo(c);await turn();f.elapse(45);await f.finish(1);
  f.advance(92);await turn();
  assert.deepEqual(f.commands.map(cmd=>cmd.payload),[a,c],'a late frame must never send B after C');
 });
 test(area+': rapid clicks during a slow movement receipt send only the last destination',async()=>{
  const f=await fixture({duel:false,area});
  const a={x:750,y:500},c={x:500,y:750};
  f.scope.walkTo(a);await turn();
  for(let i=0;i<8;i++){f.elapse(20);f.scope.walkTo({x:200+i,y:500});}
  f.scope.walkTo(c);await turn();assert.equal(f.commands.length,1);
  f.elapse(60);await f.finish();await turn();
  assert.deepEqual(f.commands.map(cmd=>cmd.payload),[a,c]);
  assert.equal(f.commands[1].expectedVersion,8);
  await f.finish(1);
 });
}

test('a delayed frame cannot restore a previous duel or its queued movement after a newer snapshot',async()=>{
 const f=await fixture(),frame=f.client.readFrame();await turn();
 const pending=f.scope.onlineWorldCommand('duel.execute',{op:'attack',targetId:OTHER});await turn();
 assert.equal(f.scope.walkTo({x:600,y:550}),true);
 f.online.battle.duelInstanceId=NEXT;f.online.duel.arena.id=NEXT;await f.client.read(true);
 await f.finishFrame();await frame;
 assert.equal(f.client.data.online.battle.duelInstanceId,NEXT);assert.equal(f.client.data.online.duel.arena.id,NEXT);
 await f.finish();await pending;assert.equal(f.commands.length,1);
});

test('an invalid frame drops unsent movement instead of replaying it when state recovers',async()=>{
 const f=await fixture();const pending=f.scope.onlineWorldCommand('duel.execute',{op:'attack',targetId:OTHER});await turn();
 assert.equal(f.scope.walkTo({x:600,y:550}),true);
 const rejected=assert.rejects(f.client.readFrame(),{code:'invalid_server_state'});await turn();
 await f.finishFrame(0,body=>{body.characterId=OTHER;});await rejected;assert.equal(f.client.available,false);
 await f.finish();await pending;assert.equal(f.client.available,true);assert.equal(f.commands.length,1);
});

test('God Valley arrow input walks freely during an active attack pose',async()=>{
 const f=await fixture({valley:true,locked:true});f.scope.keys.add('arrowleft');f.scope.tickOnlineWorld();await turn();
 assert.equal(f.commands.length,1,'God Valley must not wait for the local attack animation');
 assert.equal(f.commands[0].action,'world.move');assert.deepEqual(f.commands[0].payload,{x:150,y:500});await f.finish();
});

test('God Valley sends only the latest click after a pending class skill with a fresh revision',async()=>{
 const f=await fixture({valley:true}),skill=f.client.command('battle.skill',{index:0});await turn();
 assert.equal(f.scope.walkTo({x:550,y:510}),true);assert.equal(f.scope.walkTo({x:420,y:610}),true);
 await f.scope.onlineWorldCommand('battle.skill',{index:1});assert.equal(f.commands.length,1,'skills are never queued');
 await f.finish();await skill;assert.equal(f.commands.length,2);assert.equal(f.commands[1].action,'world.move');
 assert.deepEqual(f.commands[1].payload,{x:420,y:610});assert.deepEqual(f.commands.map(c=>c.expectedVersion),[7,8]);
 assert.notEqual(f.commands[0].requestId,f.commands[1].requestId);await f.finish(1);
});

test('God Valley arrow release replaces buffered walking with a stop',async()=>{
 const f=await fixture({valley:true,locked:true}),target=f.client.command('battle.target',{targetId:OTHER});await turn();
 f.scope.keys.add('arrowdown');f.scope.tickOnlineWorld();f.scope.keys.clear();f.scope.tickOnlineWorld();
 assert.equal(f.commands.length,1);await f.finish();await target;assert.equal(f.commands.length,2);
 assert.equal(f.commands[1].action,'world.stop');await f.finish(1);
});

for(const change of ['room','finished','registration','dead','map','hidden','character','duel'])
test('queued God Valley movement cannot leak through '+change,async()=>{
 const f=await fixture({valley:true}),target=f.scope.onlineWorldCommand('battle.target',{targetId:OTHER});await turn();
 assert.equal(f.scope.walkTo({x:700,y:500}),true);
 if(change==='room'){f.online.battle.godValleyInstanceId=NEXT;f.online.godValley.arena.id=NEXT;f.online.godValley.event.id=NEXT;}
 if(change==='finished'){f.online.battle.godValleyInstanceId=null;f.online.godValley.arena=null;f.online.godValley.event.status='finished';}
 if(change==='registration')f.online.godValley.event.status='registration';
 if(change==='dead')f.online.battle.hp=0;
 if(change==='map')f.online.world.mapId='lobby';
 if(change==='hidden')f.scope.document.hidden=true;
 if(change==='character'){f.character.id=OTHER;f.online.state.characterId=OTHER;await f.client.load();}
 if(change==='duel'){
  f.online.battle.godValleyInstanceId=null;f.online.battle.duelInstanceId=ROOM;f.online.world.mapId='dressrosa-colosseum';
  f.online.duel={available:true,arena:{id:ROOM,mapId:'dressrosa-colosseum',phase:'active',selfId:SELF,opponentId:OTHER,rules:{allowPotions:true,allowAkuma:true}}};
 }
 await f.client.read(true);await f.finish();await target;assert.equal(f.commands.length,1,'old PvP context cannot resume walking');
});

test('a delayed God Valley frame cannot restore the old room or its movement',async()=>{
 const f=await fixture({valley:true}),frame=f.client.readFrame();await turn();
 const skill=f.client.command('battle.skill',{index:0});await turn();assert.equal(f.scope.walkTo({x:650,y:600}),true);
 f.online.battle.godValleyInstanceId=NEXT;f.online.godValley.arena.id=NEXT;f.online.godValley.event.id=NEXT;await f.client.read(true);
 await f.finishFrame();await frame;assert.equal(f.client.data.online.godValley.arena.id,NEXT);
 await f.finish();await skill;assert.equal(f.commands.length,1);
});

test('visiting the God Valley map without its active roster keeps ordinary movement behavior',async()=>{
 const f=await fixture({duel:false,locked:true});f.scope.scene='battlefield';f.online.world.mapId='good-valley';await f.client.read(true);
 f.scope.keys.add('arrowright');f.scope.tickOnlineWorld();await turn();assert.equal(f.commands.length,0);
});

for(const valley of [false,true])for(const action of ['world.move','world.stop'])
test(`${valley?'God Valley':'Duelo'} ${action} retries one version conflict using the reloaded version and a new request id`,async()=>{
 const f=await fixture({valley}),payload=action==='world.move'?{x:650,y:550}:{};
 const sent=f.scope.onlineWorldCommand(action,payload);await turn();await f.reject(0,'state_version_conflict',23);await sent;
 assert.equal(f.commands.length,2,'the rejected movement remains the latest valid player intent');
 assert.deepEqual(f.commands.map(c=>c.expectedVersion),[7,23],'the session uses the snapshot read after HTTP 409');
 assert.notEqual(f.commands[0].requestId,f.commands[1].requestId);
 assert.equal(f.commands[1].action,action);assert.deepEqual(f.commands[1].payload,payload);assert.deepEqual(f.errors,[]);
 await f.finish(1);assert.equal(f.commands.length,2);
});

test('a newer PvP destination wins over an older movement that gets a version conflict',async()=>{
 const f=await fixture({valley:true}),sent=f.scope.onlineWorldCommand('world.move',{x:650,y:550});await turn();
 f.scope.walkTo({x:700,y:500});f.scope.walkTo({x:500,y:700});await f.reject(0,'state_version_conflict',15);await sent;
 assert.equal(f.commands.length,2);assert.deepEqual(f.commands[1].payload,{x:500,y:700});assert.equal(f.commands[1].expectedVersion,15);
 assert.deepEqual(f.errors,[],'the superseded conflict does not interrupt the newest movement');await f.finish(1);
});

test('a newer stop wins over the conflicting movement instead of restoring its destination',async()=>{
 const f=await fixture(),sent=f.scope.onlineWorldCommand('world.move',{x:650,y:550});await turn();
 await f.scope.onlineWorldCommand('world.stop');await f.reject(0,'state_version_conflict',12);await sent;
 assert.equal(f.commands.length,2);assert.equal(f.commands[1].action,'world.stop');assert.deepEqual(f.commands[1].payload,{});
 assert.equal(f.commands[1].expectedVersion,12);assert.deepEqual(f.errors,[]);await f.finish(1);
});

test('a second version conflict stops the retry and reports the normal error once',async()=>{
 const f=await fixture({valley:true}),sent=f.scope.onlineWorldCommand('world.move',{x:650,y:550});await turn();
 await f.reject(0,'state_version_conflict',18);await sent;assert.equal(f.commands.length,2);
 await f.reject(1,'state_version_conflict',19);await turn();f.scope.syncOnlineGame();await turn();
 assert.equal(f.commands.length,2,'there is no unbounded conflict loop');assert.deepEqual(f.errors,['state_version_conflict']);
 assert.equal(f.client.pending,null);assert.equal(f.client.busy,false);assert.equal(f.scope.lobbyDestination,null);
});

for(const change of ['room','finished','dead','map','hidden','character'])
test('a rejected God Valley movement cannot retry after '+change,async()=>{
 const f=await fixture({valley:true}),sent=f.scope.onlineWorldCommand('world.move',{x:650,y:550});await turn();
 if(change==='room'){f.online.battle.godValleyInstanceId=NEXT;f.online.godValley.arena.id=NEXT;f.online.godValley.event.id=NEXT;}
 if(change==='finished'){f.online.battle.godValleyInstanceId=null;f.online.godValley.arena=null;f.online.godValley.event.status='finished';}
 if(change==='dead')f.online.battle.hp=0;
 if(change==='map')f.online.world.mapId='lobby';
 if(change==='hidden')f.scope.document.hidden=true;
 if(change==='character'){f.character.id=OTHER;f.online.state.characterId=OTHER;await f.client.load();}
 await f.reject();await sent;assert.equal(f.commands.length,1,'the failed intent belongs only to its original live context');
});

test('a failed snapshot refresh cannot authorize a movement retry',async()=>{
 const f=await fixture(),sent=f.scope.onlineWorldCommand('world.move',{x:650,y:550});await turn();
 f.failRead(true);await f.reject();await sent;
 assert.equal(f.client.available,false);assert.equal(f.commands.length,1);assert.deepEqual(f.errors,['state_version_conflict']);
});

for(const [options,action,payload] of [
 [{},'duel.execute',{op:'attack',targetId:OTHER}],
 [{valley:true},'battle.skill',{index:0}],
 [{valley:true},'battle.target',{targetId:OTHER}],
 [{duel:false},'world.move',{x:650,y:550}],
])test(action+' outside the PvP movement retry keeps ordinary conflict handling '+JSON.stringify(options),async()=>{
 const f=await fixture(options),sent=f.scope.onlineWorldCommand(action,payload);await turn();await f.reject();await sent;
 assert.equal(f.commands.length,1);assert.deepEqual(f.errors,['state_version_conflict']);
});

for(const code of ['world_destination_blocked','battle_controlled','command_rate_limited'])
test('PvP movement does not retry '+code,async()=>{
 const f=await fixture({valley:true}),sent=f.scope.onlineWorldCommand('world.move',{x:650,y:550});await turn();await f.reject(0,code);await sent;
 assert.equal(f.commands.length,1);assert.deepEqual(f.errors,[code]);
});

test('a rival click during movement sends one queued duel attack after the receipt',async()=>{
 const f=await fixture(),moving=f.scope.onlineWorldCommand('world.move',{x:700,y:500});await turn();
 for(let click=0;click<20;click++)await f.scope.onlineWorldCommand('duel.execute',{op:'attack',targetId:OTHER});
 assert.equal(f.scope.world.target?.id,OTHER,'the chosen rival is highlighted before any network reply');
 assert.equal(f.scope.world.mobs[0].hp,100,'selection cannot predict damage');
 assert.equal(f.commands.length,1,'clicks do not create parallel commands or a growing attack backlog');
 await f.finish();await moving;
 assert.equal(f.commands.length,2,'the latest rival click survives the movement confirmation');
 assert.equal(f.commands[1].action,'duel.execute');assert.deepEqual(f.commands[1].payload,{op:'attack',targetId:OTHER});
 assert.deepEqual(f.commands.map(c=>c.expectedVersion),[7,8]);
 await f.finish(1);assert.equal(f.commands.length,2,'one queued intent cannot replay twenty attacks');
});

test('a newer duel attack supersedes a queued ground destination',async()=>{
 const f=await fixture(),skill=f.client.command('battle.skill',{index:0});await turn();
 f.scope.walkTo({x:500,y:700});await f.scope.onlineWorldCommand('duel.execute',{op:'attack',targetId:OTHER});
 await f.finish();await skill;
 assert.equal(f.commands.length,2);assert.equal(f.commands[1].action,'duel.execute');await f.finish(1);
});

for(const action of ['world.move','world.stop'])test('a newer '+action+' replaces an unsent duel attack while preserving its selected target',async()=>{
 const f=await fixture(),skill=f.client.command('battle.skill',{index:0});await turn();
 await f.scope.onlineWorldCommand('duel.execute',{op:'attack',targetId:OTHER});
 await f.scope.onlineWorldCommand(action,action==='world.move'?{x:450,y:700}:{});
 assert.equal(f.scope.world.target?.id,OTHER,'manual movement keeps the selected target highlighted');
 await f.finish();await skill;assert.equal(f.commands.length,2);assert.equal(f.commands[1].action,action);
 assert.equal(f.commands[1].payload.targetId,OTHER,'the latest movement carries an unsent selection without an extra request');
 await f.finish(1);assert.equal(f.commands.length,2);
});

for(const valley of [false,true])for(const action of ['world.move','world.stop'])
test(`${valley?'God Valley':'Duelo'} retains the confirmed target during ${action}`,async()=>{
 const f=await fixture({valley});f.online.battle.targetId=OTHER;await f.client.read(true);
 f.scope.world.target=f.scope.world.mobs.find(m=>m.id===OTHER);
 const sent=f.scope.onlineWorldCommand(action,action==='world.move'?{x:450,y:700}:{});await turn();
 assert.equal(f.scope.world.target?.id,OTHER,'movement is independent from the selected opponent');
 assert.equal(Object.hasOwn(f.commands[0].payload,'targetId'),false,'an already confirmed selection needs no redundant payload');
 await f.finish();await sent;assert.equal(f.scope.world.target?.id,OTHER);
});

test('the latest God Valley selection survives an intervening stale frame before movement sends it',async()=>{
 const f=await fixture({valley:true}),skill=f.client.command('battle.skill',{index:0});await turn();
 await f.scope.onlineWorldCommand('battle.target',{targetId:OTHER});
 await f.scope.onlineWorldCommand('battle.target',{targetId:NEXT});
 const stale=f.client.readFrame();await turn();await f.finishFrame();await stale;
 f.scope.walkTo({x:450,y:700});assert.equal(f.scope.world.target?.id,NEXT);
 await f.finish();await skill;assert.equal(f.commands.length,2);
 assert.equal(f.commands[1].action,'world.move');assert.deepEqual(f.commands[1].payload,{x:450,y:700,targetId:NEXT});
 await f.finish(1);assert.equal(f.commands.length,2,'selection and walking are accepted in one round trip');
});

test('an older target receipt cannot overwrite a newer chosen player',async()=>{
 const f=await fixture({valley:true}),first=f.scope.onlineWorldCommand('battle.target',{targetId:OTHER});await turn();
 await f.scope.onlineWorldCommand('battle.target',{targetId:NEXT});
 f.online.battle.targetId=OTHER;await f.finish();await first;
 assert.equal(f.scope.world.target?.id,NEXT);assert.equal(f.commands[1].payload.targetId,NEXT);
 f.online.battle.targetId=NEXT;await f.finish(1);assert.equal(f.scope.world.target?.id,NEXT);
});

test('a rejected target selection restores the last confirmed opponent',async()=>{
 const f=await fixture({valley:true});f.online.battle.targetId=OTHER;await f.client.read(true);
 const sent=f.scope.onlineWorldCommand('battle.target',{targetId:NEXT});await turn();
 assert.equal(f.scope.world.target?.id,NEXT);await f.reject(0,'battle_target_missing');await sent;
 assert.equal(f.scope.world.target?.id,OTHER);assert.deepEqual(f.errors,['battle_target_missing']);
});

test('a selection carried by movement survives one version retry without resuming an attack',async()=>{
 const f=await fixture({valley:true}),skill=f.client.command('battle.skill',{index:0});await turn();
 await f.scope.onlineWorldCommand('battle.target',{targetId:OTHER});f.scope.walkTo({x:450,y:700});
 await f.finish();await skill;await f.reject(1,'state_version_conflict',21);await turn();
 assert.equal(f.commands.length,3);assert.equal(f.commands[2].action,'world.move');
 assert.deepEqual(f.commands[2].payload,{x:450,y:700,targetId:OTHER});assert.equal(f.commands[2].expectedVersion,21);
 f.online.battle.targetId=OTHER;await f.finish(2);assert.equal(f.scope.world.target?.id,OTHER);
});

for(const change of ['death','target-death','target-disconnect','room'])
test('a selected PvP target is cleared on '+change,async()=>{
 const f=await fixture({valley:true}),sent=f.scope.onlineWorldCommand('battle.target',{targetId:OTHER});await turn();
 if(change==='death')f.online.battle.hp=0;
 if(change==='target-death')f.online.godValley.peers[0].hp=0;
 if(change==='target-disconnect')f.online.godValley.peers[0].connected=false;
 if(change==='room'){f.online.battle.godValleyInstanceId=NEXT;f.online.godValley.arena.id=NEXT;}
 await f.client.read(true);assert.equal(f.scope.world.target,null);
 await f.finish();await sent;assert.equal(f.scope.world.target,null);
});

test('God Valley keeps the latest enemy target while a skill is in flight',async()=>{
 const f=await fixture({valley:true}),skill=f.client.command('battle.skill',{index:0});await turn();
 await f.scope.onlineWorldCommand('battle.target',{targetId:OTHER});
 await f.scope.onlineWorldCommand('battle.target',{targetId:NEXT});
 await f.finish();await skill;assert.equal(f.commands.length,2);
 assert.equal(f.commands[1].action,'battle.target');assert.deepEqual(f.commands[1].payload,{targetId:NEXT});
 await f.finish(1);assert.equal(f.commands.length,2);
});

for(const valley of [false,true])for(const change of ['death','room','hidden','target-death','target-disconnect','control'])
test(`${valley?'God Valley target':'Duelo attack'} queued input cannot survive ${change}`,async()=>{
 const f=await fixture({valley}),skill=f.client.command('battle.skill',{index:0});await turn();
 await f.scope.onlineWorldCommand(valley?'battle.target':'duel.execute',valley?{targetId:OTHER}:{op:'attack',targetId:OTHER});
 const arena=valley?f.online.godValley:f.online.duel;
 if(change==='death')f.online.battle.hp=0;
 if(change==='room'){arena.arena.id=NEXT;f.online.battle[valley?'godValleyInstanceId':'duelInstanceId']=NEXT;}
 if(change==='hidden')f.scope.document.hidden=true;
 if(change==='target-death')arena.peers[0].hp=0;
 if(change==='target-disconnect')arena.peers[0].connected=false;
 if(change==='control'){
  // The session itself revokes the lease on a rejected command.
  const rejected=assert.rejects(skill,{code:'control_conflict'});await f.reject(0,'control_conflict');await rejected;
  assert.equal(f.client.controlled,false);await f.client.acquire();f.scope.syncOnlineGame();await turn();
 }else{await f.client.read(true);await f.finish();await skill;}
 assert.equal(f.commands.length,1,'the queued click belongs only to the current live target and controller');
});

test('a friendly or protected God Valley target never replaces the valid queued enemy',async()=>{
 const f=await fixture({valley:true}),skill=f.client.command('battle.skill',{index:0});await turn();
 await f.scope.onlineWorldCommand('battle.target',{targetId:OTHER});
 f.online.godValley.peers[1].factionId='pirate';await f.client.read(true);
 await f.scope.onlineWorldCommand('battle.target',{targetId:NEXT});
 f.online.godValley.peers[1].factionId='marine';f.online.godValley.peers[1].protectedUntil=Date.parse(AT)+5000;await f.client.read(true);
 await f.scope.onlineWorldCommand('battle.target',{targetId:NEXT});
 await f.finish();await skill;assert.equal(f.commands.length,2);
 assert.deepEqual(f.commands[1].payload,{targetId:OTHER});await f.finish(1);
});

test('actual PvP movement dispatch starts its local pose before HTTP confirms it',async()=>{
 const f=await fixture({prediction:true}),sent=f.scope.onlineWorldCommand('world.move',{x:700,y:500});await turn();
 f.advance(16);assert.equal(f.scope.world.hero.x,401.6,'the first visual frame responds before any receipt');
 assert.equal(f.client.data.online.world.position.x,400,'only the presentation has moved');
 await f.finish();await sent;f.advance(16);assert(f.scope.world.hero.x>401.6,'the receipt does not revert to the old snapshot');
});

test('queued stop freezes predicted PvP movement before the server can reply',async()=>{
 const f=await fixture({prediction:true}),sent=f.scope.onlineWorldCommand('world.move',{x:700,y:500});await turn();
 f.advance(80);assert.equal(f.scope.world.hero.x,408);
 await f.scope.onlineWorldCommand('world.stop');f.advance(80);assert.equal(f.scope.world.hero.x,408);
 await f.finish();await sent;assert.equal(f.commands[1].action,'world.stop');await f.finish(1);
});

test('known crowd control does not start a local movement prediction',async()=>{
 const f=await fixture({prediction:true});f.scope.world.hero.talentControl={type:'stun',remaining:2};
 const sent=f.scope.onlineWorldCommand('world.move',{x:700,y:500});await turn();f.advance(100);
 assert.equal(f.scope.world.hero.x,400);await f.reject(0,'battle_controlled');await sent;
 assert.equal(f.scope.world.hero.x,400);
});

test('clicking a distant rival starts visual approach immediately without predicting a hit',async()=>{
 const f=await fixture({prediction:true}),sent=f.scope.onlineWorldCommand('duel.execute',{op:'attack',targetId:OTHER});await turn();
 f.advance(16);assert.equal(f.scope.world.hero.x,401.6);
 assert.equal(f.scope.world.target.id,OTHER);assert.equal(f.scope.world.target.hp,100);
 assert.deepEqual(f.commands[0].payload,{op:'attack',targetId:OTHER},'only target intent crosses the HTTP boundary');
 assert.equal(f.client.data.online.world.position.x,400);
 await f.finish();await sent;
});
