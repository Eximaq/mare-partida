'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createSession}=require('../apps/account-client/game-session.js');
const {createGameRefresh}=require('../apps/account-client/game-ui.js');
const SELF='11111111-1111-4111-8111-111111111111',OTHER='22222222-2222-4222-8222-222222222222';
const ROOM='33333333-3333-4333-8333-333333333333',AT='2026-12-10T12:00:00.000Z';
const turn=()=>new Promise(resolve=>setImmediate(resolve));

async function fixture(mode='duel'){
 const character={id:SELF,name:'Navegante',classId:'sword',factionId:'pirate'},saved=new Map(),calls=[],commands=[],frames=[],reads=[];
 let sequence=0,holdFull=false;
 const mapId=mode==='duel'?'dressrosa-colosseum':mode==='valley'?'good-valley':'dawn';
 const online={state:{characterId:SELF,version:7,level:50,gold:'100',experience:'0'},sync:{protocol:2},party:{group:null,invites:[]},lobby:null,
  world:{mapId,area:mapId,position:{x:400,y:500},path:[],speed:100,direction:'right',serverNow:AT,motionUntil:AT},
  battle:{hp:100,area:mapId,...(mode==='duel'?{duelInstanceId:ROOM}:mode==='valley'?{godValleyInstanceId:ROOM}:{})},
  duel:mode==='duel'?{available:true,arena:{id:ROOM,mapId,phase:'active',selfId:SELF,opponentId:OTHER}}:null,
  godValley:mode==='valley'?{available:true,event:{id:ROOM,status:'active'},arena:{id:ROOM,mapId}}:null,
  originalInventory:{forgeSeq:0,equipment:{},inventory:[{id:'unchanged-item',def:1,qty:1}]}};
 const response=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json'}});
 const frame=()=>structuredClone({protocol:2,characterId:SELF,version:online.state.version,serverNow:AT,world:online.world,battle:online.battle,
  lobby:null,partyMotion:{group:null},duel:online.duel,godValley:online.godValley});
 const client=createSession({storage:{getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)},
  uuid:()=>`44444444-4444-4444-8444-${String(++sequence).padStart(12,'0')}`,now:()=>Date.parse(AT),monotonic:()=>1000,
  fetch:async(url,options={})=>{
   calls.push(url);
   if(url==='/v1/me')return response({character});
   if(url==='/v1/auth/csrf')return response({csrfToken:'fixture-csrf'});
   if(url.endsWith('/control'))return response({epoch:1,token:'A'.repeat(43)});
   if(url.endsWith('/control/renew'))return response({epoch:1,token:'A'.repeat(43)});
   if(url.endsWith('/online-state'))return holdFull?new Promise(resolve=>reads.push({resolve,body:structuredClone(online)})):response(online);
   if(url.endsWith('/frame'))return new Promise(resolve=>frames.push({resolve,body:frame()}));
   if(url.endsWith('/commands'))return new Promise(resolve=>commands.push({resolve,input:JSON.parse(options.body)}));
   throw Error('Unexpected HTTP boundary: '+url);
  }});
 await client.load();await client.acquire();holdFull=true;
 async function ack(index=0,overrides={}){
  const entry=commands[index];assert.ok(entry,'command reached the real HTTP boundary');online.state.version++;
  const receipt={requestId:entry.input.requestId,action:entry.input.action,state:structuredClone(online.state),
   ...(mode==='duel'?{duel:{matchId:ROOM}}:mode==='valley'?{godValley:{eventId:ROOM}}:{}),
   ...((mode==='duel'?online.duel?.arena?.phase==='active':mode==='valley'&&online.godValley?.arena?.id===ROOM)
      &&online.state.version===entry.input.expectedVersion+1?{realtime:{mode:mode==='duel'?'duel':'god-valley',roomId:ROOM}}:{}),...overrides};
  entry.resolve(response(receipt));await turn();return receipt;
 }
 async function finishReads(){for(const read of reads.splice(0))read.resolve(response(online));await turn();}
 async function finishFrames(){for(const f of frames.splice(0))f.resolve(response(f.body));await turn();}
 return {client,online,calls,commands,frames,reads,saved,ack,finishReads,finishFrames,response,holdFull(value){holdFull=value;}};
}

for(const mode of ['duel','valley'])test(mode+' releases accepted input without waiting for a complete character read',async()=>{
 const f=await fixture(mode),inventory=f.client.data.online.originalInventory;
 const first=f.client.command('world.move',{x:600,y:500});await turn();await f.ack();
 assert.equal(f.client.busy,false,'the accepted command must release its network slot at the receipt');
 assert.equal(f.client.pending,null);assert.equal(f.client.data.online.state.version,8);
 assert.equal(f.reads.length,0,'combat input must not request the complete inventory/profile snapshot');
 assert.strictEqual(f.client.data.online.originalInventory,inventory);await first;
 const next=f.client.command('world.stop',{});await turn();
 assert.equal(f.commands[1].input.expectedVersion,8,'the next command uses the accepted server version');
 assert.notEqual(f.commands[0].input.requestId,f.commands[1].input.requestId);
 await f.ack(1);await next;assert.equal(f.saved.has('mare-game-pending-v1'),false);await f.finishFrames();
});

test('a frame started before an accepted input cannot restore its old version or position',async()=>{
 const f=await fixture(),old=f.client.readFrame();await turn();
 const sent=f.client.command('world.move',{x:600,y:500});await turn();await f.ack();
 assert.equal(f.client.busy,false);await sent;
 await f.finishFrames();await old;
 assert.equal(f.client.data.online.state.version,8);assert.equal(f.reads.length,0,'stale frames cannot trigger a full read');
});

test('an old complete read cannot undo a command receipt or erase the new room context',async()=>{
 const f=await fixture(),old=f.client.read(true);await turn();
 const read=f.reads.shift();read.body.world.mapId='lobby';read.body.duel=null;read.body.battle.duelInstanceId=null;
 const sent=f.client.command('duel.execute',{op:'attack',targetId:OTHER});await turn();await f.ack();
 assert.equal(f.client.busy,false);await sent;read.resolve(f.response(read.body));await old;
 assert.equal(f.client.data.online.state.version,8);assert.equal(f.client.data.online.world.mapId,'dressrosa-colosseum');
 assert.equal(f.client.data.online.duel.arena.id,ROOM);await f.finishFrames();
});

for(const mode of ['pve','duel'])test(mode+' keeps full reconciliation for non-arena or economic commands',async()=>{
 const f=await fixture(mode),action=mode==='duel'?'potions.use':'world.move',payload=mode==='duel'?{kind:'health'}:{x:600,y:500};
 const sent=f.client.command(action,payload);await turn();await f.ack();
 assert.equal(f.client.busy,true);assert.equal(f.reads.length,1);await f.finishReads();await sent;
 assert.equal(f.client.busy,false);assert.equal(f.client.data.online.state.version,8);
});

test('a receipt for another arena is reconciled before another combat input',async()=>{
 const f=await fixture(),sent=f.client.command('world.move',{x:600,y:500});await turn();
 await f.ack(0,{duel:{matchId:OTHER}});assert.equal(f.client.busy,true);assert.equal(f.reads.length,1);
 await f.finishReads();await sent;assert.equal(f.client.busy,false);
});

test('visiting the God Valley map without an active room keeps ordinary reconciliation',async()=>{
 const f=await fixture('valley');delete f.online.battle.godValleyInstanceId;f.online.godValley.arena=null;
 f.holdFull(false);await f.client.read(true);f.holdFull(true);
 const sent=f.client.command('world.move',{x:600,y:500});await turn();await f.ack(0,{godValley:{}});
 assert.equal(f.client.busy,true);assert.equal(f.reads.length,1);await f.finishReads();await sent;
});

test('a frame observing the in-flight command version does not start a competing full read',async()=>{
 const f=await fixture(),sent=f.client.command('world.move',{x:600,y:500});await turn();
 const reading=f.client.readFrame();await turn();f.frames[0].body.version=8;
 await f.finishFrames();await turn();
 assert.equal(f.reads.length,0,'the pending receipt will reconcile its own version');await reading;
 await f.ack();await sent;assert.equal(f.client.data.online.state.version,8);await f.finishFrames();
});

test('a rejected move retains authoritative reconciliation before returning the error',async()=>{
 const f=await fixture(),sent=f.client.command('world.move',{x:600,y:500});const rejected=assert.rejects(sent,{code:'state_version_conflict'});
 await turn();f.online.state.version=9;f.commands[0].resolve(f.response({error:'state_version_conflict'},409));await turn();
 assert.equal(f.client.busy,true);assert.equal(f.client.pending.action,'world.move');await f.finishReads();await rejected;
 assert.equal(f.client.data.online.state.version,9);assert.equal(f.client.pending,null);
});

test('a terminal duel receipt reconciles the return map before releasing queued arena input',async()=>{
 const f=await fixture(),sent=f.client.command('world.move',{x:600,y:500});await turn();
 f.online.duel.arena=null;delete f.online.battle.duelInstanceId;f.online.world.mapId='lobby';
 await f.ack();assert.equal(f.client.busy,true,'an old duel receipt marker alone does not prove the arena is still active');
 await assert.rejects(f.client.command('world.move',{x:650,y:500}),{code:'pending_command'});
 await f.finishReads();await sent;
 assert.equal(f.client.data.online.world.mapId,'lobby');assert.equal(f.client.data.online.duel.arena,null);
 assert.equal(f.commands.length,1,'no arena input is submitted after the terminal receipt');
});

test('automatic potion consumption during catch-up reconciles inventory before using the new version',async()=>{
 const f=await fixture();f.client.data.online.originalInventory.potions=10;
 const sent=f.client.command('world.move',{x:600,y:500});await turn();
 f.online.originalInventory.potions=9;f.online.state.version++;
 await f.ack();assert.equal(f.client.busy,true);assert.equal(f.reads.length,1);
 await f.finishReads();await sent;
 assert.equal(f.client.data.online.state.version,9);assert.equal(f.client.data.online.originalInventory.potions,9);
});

test('polling during command reconciliation cannot discard the complete inventory and version update',async()=>{
 const f=await fixture();f.client.data.online.originalInventory.potions=10;
 const sent=f.client.command('world.move',{x:600,y:500});await turn();
 f.online.originalInventory.potions=9;f.online.state.version++;
 await f.ack();assert.equal(f.client.busy,true);assert.equal(f.reads.length,1);
 const polling=f.client.readFrame();await turn();await f.finishFrames();
 await f.finishReads();await sent;await polling;
 assert.equal(f.client.data.online.state.version,9,'polling cannot invalidate command reconciliation');
 assert.equal(f.client.data.online.originalInventory.potions,9);
 const next=f.client.command('world.stop',{});await turn();
 assert.equal(f.commands[1].input.expectedVersion,9);await f.ack(1);await next;await f.finishFrames();
});

test('historical receipts without the explicit realtime capability keep full reconciliation',async()=>{
 const f=await fixture(),sent=f.client.command('world.move',{x:600,y:500});await turn();await f.ack(0,{realtime:undefined});
 assert.equal(f.client.busy,true);assert.equal(f.reads.length,1);await f.finishReads();await sent;
});

test('matching frames arriving after successive receipts keep the confirmed world advancing',async()=>{
 const f=await fixture();
 for(let i=0;i<5;i++){
  const reading=f.client.readFrame();await turn();
  const sent=f.client.command('world.move',{x:600+i*10,y:500});await turn();await f.ack(i);await sent;
  for(const frame of f.frames){frame.body.version=f.client.data.online.state.version;frame.body.world.position.x=500+i*10;}
  await f.finishFrames();await reading;
  assert.equal(f.client.data.online.world.position.x,500+i*10,'a newer receipt must not discard a matching server frame');
 }
 assert.equal(f.reads.length,0);assert.equal(f.client.data.online.state.version,12);
});

test('active PvP refreshes within its 500ms movement lease and keeps reading during a command',async()=>{
 const f=await fixture();f.holdFull(false);let at=0;
 const errors=[],refresh=createGameRefresh(f.client,{hidden:()=>false,now:()=>at,onError:e=>errors.push(e)}),samples=[];
 for(at=0;at<=400;at+=50){const pending=refresh.poll();await turn();if(f.frames.length){samples.push(at);await f.finishFrames();}await pending;}
 assert.deepEqual(samples,[0,100,200,300,400]);
 const sent=f.client.command('world.move',{x:600,y:500});await turn();at=500;
 const reading=refresh.poll();await turn();assert.equal(f.frames.length,1,'render snapshots keep flowing while input is in flight');
 await f.finishFrames();await reading;await f.ack();await sent;await f.finishFrames();
 assert.equal(errors.length,0);refresh.dispose();
});

test('slow PvP reads are coalesced instead of producing a backlog of polling requests',async()=>{
 const f=await fixture();f.holdFull(false);let at=0;
 const refresh=createGameRefresh(f.client,{hidden:()=>false,now:()=>at,onError:()=>{}});
 const pending=refresh.poll();await turn();
 for(at=50;at<1000;at+=50)refresh.poll();
 assert.equal(f.frames.length,1);await f.finishFrames();await pending;refresh.dispose();
});

test('a rejected claim reconciles a background level update once without losing the intent',async()=>{
 const f=await fixture('hunt');f.holdFull(false);
 const claim=f.client.command('dailyLogin.claim',{}).catch(e=>e.code);await turn();
 f.online.state.version++;
 f.commands[0].resolve(f.response({error:'state_version_conflict'},409));await turn();await turn();
 assert.equal(f.commands.length,2);
 assert.equal(f.commands[1].input.expectedVersion,8);
 assert.equal(f.commands[1].input.requestId,f.commands[0].input.requestId);
 await f.ack(1);assert.equal((await claim).action,'dailyLogin.claim');
});

for(const [action,payload,change] of [
 ['forge.execute',{operation:{type:'upgrade',expectedSeq:0,itemId:'unchanged-item'}},o=>o.originalInventory.forgeSeq++],
 ['attributes.allocate',{allocation:{strength:1,dexterity:0,vitality:0,intelligence:0,spirit:0}},o=>o.attributes.allocated.strength++],
 ['dailyLogin.claim',{},o=>o.dailyLogin.dayKey='tomorrow']
]){
 test(action+' never retries against changed inputs',async()=>{
  const f=await fixture('hunt');f.holdFull(false);
  f.online.attributes={allocated:{strength:0}};f.online.dailyLogin={dayKey:'today',claimedDays:[]};
  await f.client.read(true);
  const rejected=assert.rejects(f.client.command(action,payload),{code:'state_version_conflict'});await turn();
  f.online.state.version++;change(f.online);
  f.commands[0].resolve(f.response({error:'state_version_conflict'},409));await rejected;
  assert.equal(f.commands.length,1);
 });
}
