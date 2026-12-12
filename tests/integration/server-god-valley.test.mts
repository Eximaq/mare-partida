import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import pg from 'pg';
import {characterCommandResultSchema} from '@mare/shared';
import {digest} from '../../apps/game-server/src/auth/vault.js';
import {authDatabase} from './auth-support.mjs';
import {authHttpDatabase} from './online-http-support.mjs';

async function actor(f:any,factionId='pirate',classId='sword'){
 const login=await f.service.login(randomUUID()+'@example.invalid','fixture');
 const c=await f.service.createCharacter(login.token,{name:'Valley '+randomUUID().slice(0,8),classId,factionId});
 const lease=await f.service.acquireControl(login.token,c.id);
 const read=()=>f.service.onlineState(login.token,c.id);
 const input=async(action:string,payload:any={})=>({requestId:randomUUID(),expectedVersion:(await read()).state.version,action,payload,control:{epoch:lease.epoch,token:lease.token}});
 const send=(v:any)=>f.service.command(login.token,c.id,v);
 for(const action of ['items.initialize','world.initialize','battle.start'])await send(await input(action));
 return {c,login,lease,read,input,send};
}

test('God Valley shop rejects insufficient coins and a successful retry delivers only one tradable Haki fragment',async()=>authDatabase(async f=>{
 const a=await actor(f);
 const view=await a.read();assert.equal(view.godValley.coins,0);
 await assert.rejects(a.send(await a.input('godValley.execute',{op:'buy',branch:'observation'})),{code:'god_valley_insufficient_coins'});
 await f.pool.query('INSERT INTO mare_game.god_valley_wallets(character_id,balance) VALUES($1,60)',[a.c.id]);
 const command=await a.input('godValley.execute',{op:'buy',branch:'observation'});
 await a.send(command);await a.send(command);
 assert.equal((await a.read()).godValley.coins,30);
 const {rows}=await f.pool.query("SELECT attachments FROM mare_game.social_mail WHERE character_id=$1 AND reward_id='god-valley-shop'",[a.c.id]);
 assert.equal(rows.length,1);assert.equal(rows[0].attachments.length,1);
 const item=rows[0].attachments[0];assert.equal(item.qty,1);assert.equal(item.binding,undefined);
}));

test('God Valley command rejects a client supplied reward balance or event time',async()=>authDatabase(async f=>{
 const a=await actor(f),input=await a.input('godValley.execute',{op:'register',coins:10,now:'2026-12-03T20:40:00Z'});
 await assert.rejects(a.send(input));
 assert.equal((await a.read()).godValley.coins,0);
}));

// Override only the PostgreSQL clock boundary in this isolated fixture. All
// locks, slots, transactions, receipts and rows are real PostgreSQL operations.
async function atClock(client:any,when:number,run:(c:any)=>Promise<any>){
 const proxy=new Proxy(client,{get(target,key){
  if(key==='query')return (sql:any,params:any)=>sql==='SELECT clock_timestamp() now'?Promise.resolve({rows:[{now:new Date(when)}]}):target.query(sql,params);
  const value=target[key];return typeof value==='function'?value.bind(target):value;
 }});
 return run(proxy);
}
async function directRegister(f:any,a:any,when:number,op='register'){
 const {lockGodValley,executeGodValley}=await import('../../apps/game-server/src/characters/god-valley.js');
 const state=(await a.read()).state,client=await f.pool.connect();
 let lockedId:string|null=null;
 try{
  await client.query('BEGIN');
  await atClock(client,when,async c=>{
   const command={action:'godValley.execute',payload:{op},requestId:randomUUID(),control:{epoch:a.lease.epoch,token:a.lease.token}};
   lockedId=await lockGodValley(c,a.c.id,command);await executeGodValley(c,a.c.id,command,state);
  });
  await client.query('COMMIT');
  return lockedId;
 }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
}

// Hold a fully assembled snapshot at its real COMMIT boundary beyond the
// worker's ordinary 100 ms lock wait. Pausing midway through the projection
// would add its remaining SQL latency to the intended 250 ms lock window.
// Transitions must queue behind that reader and commit in the same attempt,
// while the other nineteen readers keep polling on the application pool.
async function transitionWithReaders(f:any,players:any[],tick:(pool:pg.Pool)=>Promise<number>){
 const workerPool=new pg.Pool({connectionString:f.pool.options.connectionString,max:2});
 const pause=pauseGodValleyCommit(players[0].c.id),prototype=pg.Client.prototype as any,query=prototype.query;
 let finished=false,attempts=0,waitStarted=0,releasedAt=0,releaseTimer:ReturnType<typeof setTimeout>|undefined;
 let notifyReleased!:()=>void;const released=new Promise<void>(resolve=>{notifyReleased=resolve;});
 prototype.query=function(...args:any[]){
  const result=query.apply(this,args),sql=typeof args[0]==='string'?args[0]:args[0]?.text;
  if(sql==='SELECT id FROM mare_game.app_sessions WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE'){
   attempts++;
   if(attempts===1){
    waitStarted=performance.now();
    releaseTimer=setTimeout(()=>{releasedAt=performance.now();pause.release();notifyReleased();},250);
   }
  }
  return result;
 };
 const reading=players[0].read();let readers:Promise<void>[]=[];
 try{
  await Promise.race([pause.entered,reading.then(()=>{throw new Error('the full snapshot must reach its COMMIT barrier');})]);
  const deadline=Date.now()+5000;
  readers=players.slice(1).map(async p=>{while(!finished&&Date.now()<deadline){await p.read();await new Promise(resolve=>setTimeout(resolve,80));}});
  const transition=await tick(workerPool);
  assert.equal(attempts,1,'one transition acquires the member batch exactly once');
  await released;
  assert.ok(releasedAt-waitStarted>=200,'the full snapshot holds its session beyond the ordinary 100 ms wait');
  await reading;
  assert.ok(pause.committedAt()-waitStarted<750,'the paused snapshot actually commits within the transition lock bound');
  assert.equal(transition,1,'the room transition must finish in one attempt while readers keep polling');
  assert.ok(Date.now()<deadline,'the transition completes within the original polling window');
 }finally{
  finished=true;if(releaseTimer)clearTimeout(releaseTimer);pause.release();prototype.query=query;pause.restore();
  await Promise.all([reading,...readers]);await workerPool.end();
 }
}

function pauseGodValleyCommit(id:string){
 let enter!:()=>void,release!:()=>void,reader:any,once=true,committedAt=0;
 const entered=new Promise<void>(resolve=>{enter=resolve;}),waiting=new Promise<void>(resolve=>{release=resolve;});
 const prototype=pg.Client.prototype as any,query=prototype.query;
 prototype.query=function(...args:any[]){
  const sql=typeof args[0]==='string'?args[0]:args[0]?.text;
  if(once&&sql?.includes('daily_participation')&&args[1]?.[0]===id)reader=this;
  if(once&&reader===this&&sql==='COMMIT'){
   once=false;enter();const client=this;
   return waiting.then(()=>query.apply(client,args)).then((result:any)=>{committedAt=performance.now();return result;});
  }
  return query.apply(this,args);
 };
 return {entered,release:()=>release(),committedAt:()=>committedAt,restore:()=>{release();prototype.query=query;}};
}

function pauseGodValleyProjection(id:string){
 let enter!:()=>void,release!:()=>void;
 const entered=new Promise<void>(resolve=>{enter=resolve;}),waiting=new Promise<void>(resolve=>{release=resolve;});
 const prototype=pg.Client.prototype as any,query=prototype.query;let once=true;
 prototype.query=function(...args:any[]){
  const result=query.apply(this,args),sql=typeof args[0]==='string'?args[0]:args[0]?.text;
  if(once&&sql?.includes('daily_participation')&&args[1]?.[0]===id){
   once=false;return Promise.resolve(result).then(async value=>{enter();await waiting;return value;});
  }
  return result;
 };
 return {entered,release:()=>release(),restore:()=>{release();prototype.query=query;}};
}

// PostgreSQL can make committed row versions available before it finishes
// releasing transaction advisory locks. Retain the reader's same real lock
// at session scope across COMMIT to extend that otherwise very short window;
// no query result, authorization check or room operation is replaced.
async function transitionAfterReaderCommit(f:any,player:any,tick:(pool:pg.Pool)=>Promise<number>){
 const workerPool=new pg.Pool({connectionString:f.pool.options.connectionString,max:2});
 const prototype=pg.Client.prototype as any,query=prototype.query;
 let reader:any,held=false,attempts=0,waitStarted=0,releasedAt=0,timer:ReturnType<typeof setTimeout>|undefined;
 let committed!:()=>void,release!:()=>void;
 const rowsCommitted=new Promise<void>(resolve=>{committed=resolve;}),cleanup=new Promise<void>(resolve=>{release=resolve;});
 prototype.query=function(...args:any[]){
  const sql=typeof args[0]==='string'?args[0]:args[0]?.text;
  if(sql?.includes('daily_participation')&&args[1]?.[0]===player.c.id)reader=this;
  if(sql==='COMMIT'&&this===reader&&!held){
   held=true;const client=this;
   return (async()=>{
    await query.call(client,'SELECT pg_advisory_lock(hashtextextended($1,1296126533))',[player.c.id]);
    try{
     const result=await query.apply(client,args);committed();await cleanup;return result;
    }finally{await query.call(client,'SELECT pg_advisory_unlock(hashtextextended($1,1296126533))',[player.c.id]);}
   })();
  }
  if(sql?.includes('FROM (SELECT unnest($1::text[]) id ORDER BY id) members')){
   attempts++;waitStarted=performance.now();
   timer=setTimeout(()=>{releasedAt=performance.now();release();},250);
  }
  return query.apply(this,args);
 };
 const reading=player.read();
 try{
  await Promise.race([rowsCommitted,reading.then(()=>{throw new Error('the reader must reach its real COMMIT barrier');})]);
  const transition=await tick(workerPool);
  assert.equal(attempts,1,'the transition requests its character batch once');
  assert.equal(transition,1,'committed authorization rows with advisory cleanup pending cannot abandon the transition');
  assert.ok(releasedAt-waitStarted>=200,'the PostgreSQL advisory lock remains held beyond an ordinary tick wait');
 }finally{
  release();if(timer)clearTimeout(timer);prototype.query=query;
  await reading;await workerPool.end();
 }
}

// Exercise the opposite lock order with an actual authorized command: the
// worker holds the room, while the command holds its session and account.
async function transitionYieldsToCommand(f:any,player:any,eventId:string,tick:(pool:pg.Pool)=>Promise<number>){
 const workerPool=new pg.Pool({connectionString:f.pool.options.connectionString,max:2}),input=await player.input('state.sync');
 let roomEntered!:()=>void,resumeWorker!:()=>void,commandEntered!:()=>void;
 const roomHeld=new Promise<void>(resolve=>{roomEntered=resolve;}),workerGate=new Promise<void>(resolve=>{resumeWorker=resolve;});
 const commandReady=new Promise<void>(resolve=>{commandEntered=resolve;});
 const prototype=pg.Client.prototype as any,query=prototype.query;let waitStarted=0,waitEnded=0,commandPid=0,lockError:string|undefined;
 prototype.query=function(...args:any[]){
  const sql=typeof args[0]==='string'?args[0]:args[0]?.text,result=query.apply(this,args);
  if(sql==='SELECT id FROM mare_game.god_valley_events WHERE id=$1 FOR UPDATE'&&args[1]?.[0]===eventId){
   commandPid=this.processID;commandEntered();
  }
  if(sql?.includes('FROM mare_game.god_valley_events')&&sql.includes('FOR UPDATE SKIP LOCKED')){
   return Promise.resolve(result).then(async value=>{if(value.rows[0]?.id===eventId){roomEntered();await workerGate;}return value;});
  }
  if(sql==='SELECT id FROM mare_game.app_sessions WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE'){
   waitStarted=performance.now();
   return Promise.resolve(result).catch(error=>{waitEnded=performance.now();lockError=error.code;throw error;});
  }
  return result;
 };
 const ticking=tick(workerPool);let command:Promise<PromiseSettledResult<any>>|undefined;
 try{
  await roomHeld;command=Promise.resolve(player.send(input)).then(value=>({status:'fulfilled' as const,value}),reason=>({status:'rejected' as const,reason}));await commandReady;
  // Enqueuing client.query does not mean the PostgreSQL backend has entered
  // its lock wait yet. Observe that boundary before closing the real cycle;
  // the command itself is sent exactly once.
  let waiting:any;const waitDeadline=performance.now()+500;
  do{
   waiting=(await f.pool.query('SELECT wait_event_type FROM pg_stat_activity WHERE pid=$1',[commandPid])).rows[0];
   if(waiting?.wait_event_type==='Lock')break;
   await new Promise(resolve=>setTimeout(resolve,10));
  }while(performance.now()<waitDeadline);
  assert.equal(waiting.wait_event_type,'Lock','the command already waits on the room before the worker requests its session');
  // A queued command may already have waited through several worker ticks.
  await new Promise(resolve=>setTimeout(resolve,350));resumeWorker();
  const advanced=await ticking,result=await command;
  assert.equal(result.status,'fulfilled',`the player command must not become the deadlock victim (${result.status==='rejected'?result.reason.code:'none'})`);
  assert.equal(advanced,0,'the room owner rolls back when a command holds a member session');
  assert.ok(['55P03','40P01'].includes(lockError??''),'the real lock cycle has a retryable database result');
  assert.ok(waitEnded-waitStarted<3000,'the worker yields before the command authorization lock bound');
  const room=(await f.pool.query('SELECT state FROM mare_game.god_valley_events WHERE id=$1',[eventId])).rows[0].state;
  assert.equal(room.phase,'registration');assert.equal(Object.keys(room.actors??{}).length,0,'the aborted attempt publishes no actors');
  assert.equal(Number((await f.pool.query('SELECT count(*) n FROM mare_game.god_valley_rewards WHERE event_id=$1',[eventId])).rows[0].n),0);
  await player.send(input);
  assert.equal(Number((await f.pool.query('SELECT count(*) n FROM mare_game.character_commands WHERE character_id=$1 AND request_id=$2',[player.c.id,input.requestId])).rows[0].n),1,'the command remains replay safe after the worker retries');
 }finally{
  resumeWorker();prototype.query=query;
  await Promise.allSettled([ticking,...(command?[command]:[])]);await workerPool.end();
 }
}

// Command A owns the room; command B already owns its real authorized session
// and waits for that room. A catch-up that debits B's potion must not reacquire
// B's session/account in the opposite order. B replays an existing receipt so
// the potion's legitimate version increment cannot mask a locking regression.
async function commandCatchupWithWaitingPeer(f:any,first:any,second:any,eventId:string,input:any,replay:any){
 const prototype=pg.Client.prototype as any,query=prototype.query;
 let enterRoom!:()=>void,releaseRoom!:()=>void,enterPeer!:()=>void,firstPid=0,secondPid=0;
 const roomHeld=new Promise<void>(resolve=>{enterRoom=resolve;}),roomGate=new Promise<void>(resolve=>{releaseRoom=resolve;});
 const peerEntered=new Promise<void>(resolve=>{enterPeer=resolve;});
 prototype.query=function(...args:any[]){
  const sql=typeof args[0]==='string'?args[0]:args[0]?.text,result=query.apply(this,args);
  if(sql==='SELECT id FROM mare_game.god_valley_events WHERE id=$1 FOR UPDATE'&&args[1]?.[0]===eventId){
   if(!firstPid){
    firstPid=this.processID;
    return Promise.resolve(result).then(async value=>{enterRoom();await roomGate;return value;});
   }
   secondPid=this.processID;enterPeer();
  }
  return result;
 };
 const outcome=(operation:Promise<any>)=>operation.then(value=>({status:'fulfilled' as const,value}),reason=>({status:'rejected' as const,reason}));
 const moving=outcome(first.send(input));let waiting:ReturnType<typeof outcome>|undefined;
 try{
  await Promise.race([roomHeld,moving.then(result=>{throw new Error(`the movement must reach its room barrier (${result.status})`);})]);
  waiting=outcome(second.send(replay));
  await Promise.race([peerEntered,waiting.then(result=>{throw new Error(`the peer must request the held room (${result.status})`);})]);
  const deadline=performance.now()+1000;let blocked:any;
  do{
   blocked=(await f.pool.query('SELECT wait_event_type,pg_blocking_pids(pid) blockers FROM pg_stat_activity WHERE pid=$1',[secondPid])).rows[0];
   if(blocked?.wait_event_type==='Lock'&&blocked.blockers.includes(firstPid))break;
   await new Promise(resolve=>setTimeout(resolve,10));
  }while(performance.now()<deadline);
  assert.equal(blocked?.wait_event_type,'Lock','the peer has acquired its authorization locks and is waiting in PostgreSQL');
  assert.ok(blocked.blockers.includes(firstPid),'the room owner, rather than a test timer or mocked query, blocks the peer');
  releaseRoom();
  const [movement,receipt]=await Promise.all([moving,waiting]);
  assert.equal(movement.status,'fulfilled',`the room owner cannot fail while debiting a waiting peer (${movement.status==='rejected'?movement.reason.code:'none'})`);
  assert.equal(receipt.status,'fulfilled',`the waiting peer cannot become a deadlock victim (${receipt.status==='rejected'?receipt.reason.code:'none'})`);
  return {movement:movement.value,receipt:receipt.value};
 }finally{
  releaseRoom();prototype.query=query;
  await Promise.allSettled([moving,...(waiting?[waiting]:[])]);
 }
}

// Seed only structurally valid no-op movement receipts, with the same request
// hash and sequential versions as accepted commands. No rewards, inventory or
// progression balances are written. Actual boundary requests still authenticate
// and execute through AuthService.command and PostgreSQL's real budget query.
async function seedMovementReceipts(f:any,player:any,input:any,template:any,count:number){
 assert.ok(Number.isSafeInteger(count)&&count>=0);assert.ok(['world.move','world.stop'].includes(input.action));
 assert.equal(template.action,input.action);if(!count)return;
 const client=await f.pool.connect();
 try{
  await client.query('BEGIN');
  const base=Number((await client.query('SELECT state_version FROM mare_game.characters WHERE id=$1 FOR UPDATE',[player.c.id])).rows[0].state_version);
  const rows=Array.from({length:count},(_,index)=>{
   const requestId=randomUUID(),version=base+index;
   const result=characterCommandResultSchema.parse({...template,requestId,state:{...template.state,version:version+1}});
   return {request_id:requestId,request_hash:digest(JSON.stringify([input.action,version,input.payload])),result};
  });
  await client.query(`INSERT INTO mare_game.character_commands(character_id,request_id,request_hash,result)
   SELECT $1,v.request_id,v.request_hash,v.result FROM jsonb_to_recordset($2::jsonb) v(request_id uuid,request_hash text,result jsonb)`,[player.c.id,JSON.stringify(rows)]);
  await client.query('UPDATE mare_game.characters SET state_version=$2 WHERE id=$1',[player.c.id,base+count]);
  await client.query('COMMIT');
 }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
}

test('the fifth faction slot is atomic and a replay cannot occupy two slots',async()=>authDatabase(async f=>{
 const {createRequire}=await import('node:module'),R=createRequire(import.meta.url)('../../god-valley-war-rules.cjs');
 const when=R.calendar(Date.now()).startsAt-60000;
 const players=[];for(let i=0;i<6;i++)players.push(await actor(f));
 for(const a of players.slice(0,4))await directRegister(f,a,when);
 const results=await Promise.allSettled(players.slice(4).map(a=>directRegister(f,a,when)));
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
 assert.equal(results.filter(r=>r.status==='rejected'&&r.reason.code==='god_valley_faction_full').length,1);
 await directRegister(f,players[0],when);
 const rows=(await f.pool.query('SELECT character_id,account_id FROM mare_game.god_valley_members')).rows;
 assert.equal(rows.length,5);assert.equal(new Set(rows.map(row=>row.account_id)).size,5);
 await directRegister(f,players[0],when,'unregister');
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.god_valley_members')).rows[0].n,4);
 await directRegister(f,players[0],when);
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.god_valley_members')).rows[0].n,5);
}));

test('crossed cancellations select an existing vacancy in the joining faction before creating another room',async()=>authDatabase(async f=>{
 const {createRequire}=await import('node:module'),R=createRequire(import.meta.url)('../../god-valley-war-rules.cjs');
 const when=R.calendar(Date.now()).startsAt-60000,players:any[]=[];
 for(let roomIndex=0;roomIndex<2;roomIndex++)for(const faction of ['pirate','marine','revolutionary','government']){
  const group=await Promise.all(Array.from({length:5},()=>actor(f,faction)));players.push(...group);
  for(const a of group)await directRegister(f,a,when);
 }
 const rooms=(await f.pool.query('SELECT id FROM mare_game.god_valley_events ORDER BY room_index')).rows;
 await directRegister(f,players[0],when,'unregister');
 await directRegister(f,players[25],when,'unregister');
 const marine=await actor(f,'marine'),revolutionary=await actor(f,'revolutionary');
 const view=(await marine.read()).godValley;
 assert.equal(view.event.id,rooms[1].id,'HUD must show the room with a vacancy for this faction');
 assert.equal(view.event.counts.marine,4);
 await assert.rejects(directRegister(f,revolutionary,when),{code:'god_valley_faction_full'});
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.god_valley_events')).rows[0].n,2);
 assert.equal(await directRegister(f,marine,when),rooms[1].id,'the pre-character lock and allocation must choose the same room');
 assert.equal((await f.pool.query('SELECT event_id FROM mare_game.god_valley_members WHERE character_id=$1',[marine.c.id])).rows[0].event_id,rooms[1].id);
 assert.equal(await directRegister(f,players[0],when),rooms[0].id);
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.god_valley_events')).rows[0].n,2);
 await directRegister(f,revolutionary,when);
 assert.equal((await revolutionary.read()).godValley.event.roomIndex,3,'a new room opens once the earlier rooms are complete');
}));

test('forty accounts form two isolated rooms with five per faction, partitioned workers and one daily reward per account',async()=>authHttpDatabase(async f=>{
 const {createRequire}=await import('node:module'),R=createRequire(import.meta.url)('../../god-valley-war-rules.cjs');
 const {tickGodValley}=await import('../../apps/game-server/src/characters/god-valley.js');
 const when=R.calendar(Date.now()).startsAt-60000,players:any[]=[];
 for(let roomIndex=0;roomIndex<2;roomIndex++)for(const faction of ['pirate','marine','revolutionary','government']){
  const group=await Promise.all(Array.from({length:5},(_,index)=>actor(f,faction,index===1?'gunner':'sword')));players.push(...group);
  for(const a of group)await directRegister(f,a,when);
 }
 const rooms=(await f.pool.query('SELECT * FROM mare_game.god_valley_events ORDER BY room_index')).rows;
 assert.equal(rooms.length,2);assert.equal(new Set(rooms.map(r=>r.edition_id)).size,1);
 assert.deepEqual(rooms.map(r=>r.room_index),[1,2]);
 const membership=(await f.pool.query('SELECT event_id,faction_id,count(*)::int n FROM mare_game.god_valley_members GROUP BY event_id,faction_id')).rows;
 assert.equal(membership.length,8);assert(membership.every(row=>row.n===5));
 await directRegister(f,players[0],when);
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.god_valley_members')).rows[0].n,40);
 for(const room of rooms){room.state.startsAt=Date.now()-1000;room.state.endsAt=Date.now()+60000;
  await f.pool.query("UPDATE mare_game.god_valley_events SET state=$2,tick_at=clock_timestamp()-interval '1 second' WHERE id=$1",[room.id,room.state]);}
 await f.pool.query('UPDATE mare_game.god_valley_members SET last_seen=clock_timestamp()');
 const workers=await Promise.all([tickGodValley(f.pool,{index:0,count:2}),tickGodValley(f.pool,{index:1,count:2})]);
 assert.equal(workers.reduce((sum,n)=>sum+n,0),2);
 const first=(await players[0].read()).godValley,second=(await players[20].read()).godValley;
 assert.equal(first.policy.maxParticipants,20);assert.equal(first.policy.maxPerFaction,5);
 assert.equal(first.arena.editionId,second.arena.editionId);assert.notEqual(first.arena.id,second.arena.id);
 assert.equal(first.event.roomIndex,1);assert.equal(second.event.roomIndex,2);assert.equal(first.event.roomCount,2);
 assert.equal(first.peers.length,20);assert.equal(second.peers.length,20);
 const ids=new Set(first.peers.map((p:any)=>p.id));assert(second.peers.every((p:any)=>!ids.has(p.id)));
 const positions=(peers:any[])=>peers.map(p=>`${p.factionId}:${p.world.position.x}:${p.world.position.y}`).sort();
 assert.deepEqual(positions(first.peers),positions(second.peers),'the same map coordinates are independent instances');
 // Run an actual fruit cast in one persisted room, then observe through the
 // authenticated frame endpoint. Identical coordinates never merge instances.
 const require=createRequire(import.meta.url),engine=require('../../world-battle.cjs'),maps=require('../../world-catalog.cjs').load();
 const visualRoom=(await f.pool.query('SELECT state FROM mare_game.god_valley_events WHERE id=$1',[rooms[0].id])).rows[0].state;
 const caster=visualRoom.actors[players[0].c.id],castAt=Date.now()-300;
 engine.cancel(caster.battle);caster.fruitId='akuma_doku_doku';caster.battle.energy=1000;
 const castContext={...caster,baseStats:caster.stats,nav:maps.navigation('good-valley'),now:castAt,dt:.05,rng:()=>.5,
  shared:{actorId:caster.id,owns:()=>false},pvp:{hit:()=>{}}};
 assert.ok(engine.fruitCast(caster.battle,'3',castContext));
 engine.step(caster.battle,{...castContext,now:castAt+300});
 // Rajada de Estilhaços releases fifteen shots and their results between
 // reads. Its own hit events must not evict the launches or the skill pose.
 const shooter=visualRoom.actors[players[1].c.id],shotAt=Date.now()-1100;
 engine.cancel(shooter.battle);shooter.battle.energy=1000;shooter.battle.autoSkills=false;
 const targets=players.slice(5,20).map(player=>{const enemy=visualRoom.actors[player.c.id];return {
  id:enemy.id,alive:true,hp:enemy.battle.hp,maxHP:enemy.stats.maxHP,x:shooter.hero.x,y:shooter.hero.y,defense:0,magicDefense:0,evasion:0,source:'god-valley'};});
 const primaryTarget=targets[0];assert.ok(primaryTarget,'the registered enemy factions provide a primary target');
 shooter.battle.mobs=targets;shooter.battle.targetId=primaryTarget.id;
 const authorizedHits:string[]=[];
 const shotContext={...shooter,baseStats:shooter.stats,nav:maps.navigation('good-valley'),now:shotAt,dt:.05,rng:()=>.5,
  shared:{actorId:shooter.id,owns:()=>false},pvp:{hit:(target:any)=>authorizedHits.push(target.id)}};
 assert.ok(engine.skill(shooter.battle,1,shotContext));
 for(let step=1;step<=20;step++)engine.step(shooter.battle,{...shotContext,now:shotAt+step*50});
 assert.equal(new Set(authorizedHits).size,15,'the real skill authorizes all fifteen enemy impacts');
 assert.equal(shooter.battle.events.length,24,'the combat log retains its original bound');
 await f.pool.query('UPDATE mare_game.god_valley_events SET state=$2 WHERE id=$1',[rooms[0].id,JSON.stringify(visualRoom)]);
 const visible=(await f.service.onlineFrame(players[0].login.token,players[0].c.id)).godValley;
 const observer=(await f.service.onlineFrame(players[1].login.token,players[1].c.id)).godValley;
 const foreign=(await f.service.onlineFrame(players[20].login.token,players[20].c.id)).godValley;
 assert.ok(visible);assert.ok(observer);assert.ok(foreign);
 const fruit=visible.peers.find((p:any)=>p.id===caster.id).fruitVisual;
 const observedFruit=observer.peers.find((p:any)=>p.id===caster.id).fruitVisual;
 // Each HTTP read has its own publication clock; the committed cast and its
 // expansion geometry must agree across the two independent sessions.
 assert.equal(observedFruit.fruitId,fruit.fruitId);
 assert.deepEqual(observedFruit.advanced.expansion,fruit.advanced.expansion,'both authenticated HTTP clients see the same confirmed cast');
 assert.equal(fruit?.fruitId,'akuma_doku_doku');assert.ok(fruit.advanced.expansion.jobs.some((j:any)=>j.kind==='redPoison'));
 const impacts=visible.peers.find((p:any)=>p.id===shooter.id).impacts;
 const releases=impacts.filter((e:any)=>e.type==='projectile'),results=impacts.filter((e:any)=>e.type==='damage');
 assert.equal(releases.length,15);assert.equal(results.length,15);
 assert.deepEqual(new Set(releases.map((e:any)=>e.id)),new Set(targets.map(t=>t.id)));
 for(const launch of releases){
  assert.ok(results.some((hit:any)=>hit.id===launch.id&&hit.attackSeq===launch.attackSeq));
  assert.equal(launch.source,'class');assert.equal(launch.skillIndex,1);assert.equal(launch.kind,'gunner');
 }
 assert.equal(visible.peers.find((p:any)=>p.id===shooter.id).attackPoses.filter((p:any)=>p.skillIndex===1).length,1);
 assert.deepEqual(observer.peers.find((p:any)=>p.id===shooter.id).impacts,impacts,'both authenticated readers receive the same confirmed barrage');
 assert.ok(foreign.peers.every((p:any)=>p.id!==shooter.id&&!p.impacts?.length),'projectile history never escapes its authenticated room');
 assert.ok(foreign.peers.every((p:any)=>p.id!==caster.id&&!p.fruitVisual),'fruit visuals stay inside their authenticated room');
 for(const key of ['token','wear','physical','elemental','power'])assert.ok(!JSON.stringify(fruit).includes('"'+key+'":'));
 await assert.rejects(players[0].send(await players[0].input('battle.target',{targetId:players[20].c.id})),{code:'battle_target_missing'});
 await players[4].send(await players[4].input('godValley.execute',{op:'leave'}));
 await assert.rejects(directRegister(f,players[4],when),{code:'god_valley_already_registered'});
 const left=(await players[4].read()).godValley;assert.equal(left.registration.status,'left');assert.equal(left.canRegister,false);
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.god_valley_events')).rows[0].n,2);
 for(const [index,row]of (await f.pool.query('SELECT id,state FROM mare_game.god_valley_events ORDER BY room_index')).rows.entries()){
  const room=row.state,id=players[index*20].c.id,a=room.actors[id];
  a.metrics={...a.metrics,kills:5,uniqueVictims:players.slice(index*20+5,index*20+10).map(p=>p.c.id),damageNormalized:3,healingNormalized:3,damageReceived:100};
  room.scores.pirate=5;room.endsAt=Date.now()-10;room.tick=room.endsAt-50;
  await f.pool.query("UPDATE mare_game.god_valley_events SET state=$2,tick_at=clock_timestamp()-interval '1 second' WHERE id=$1",[row.id,room]);
 }
 await f.pool.query('UPDATE mare_game.god_valley_members SET last_seen=clock_timestamp()');
 assert.equal(await tickGodValley(f.pool),2);await tickGodValley(f.pool);
 const paid=(await f.pool.query('SELECT sum(coins)::int total,count(*)::int n,count(DISTINCT account_id)::int accounts FROM mare_game.god_valley_rewards')).rows[0];
 assert.deepEqual(paid,{total:20,n:40,accounts:40});
 await assert.rejects(f.pool.query(`INSERT INTO mare_game.god_valley_rewards(event_id,edition_id,account_id,character_id,coins,detail)
  SELECT $1,edition_id,account_id,character_id,coins,detail FROM mare_game.god_valley_rewards WHERE character_id=$2`,[rooms[1].id,players[0].c.id]),{code:'23505'});
 assert.equal((await f.pool.query('SELECT sum(balance)::int n FROM mare_game.god_valley_wallets')).rows[0].n,20);
 assert.equal((await f.pool.query("SELECT count(*)::int n FROM mare_game.character_world WHERE map_id='lobby'")).rows[0].n,40);
},'god-valley'));

test('twenty players start and settle under continuous polling, debit potions once, and receive at most ten coins',async()=>authDatabase(async f=>{
 const {createRequire}=await import('node:module'),require=createRequire(import.meta.url),R=require('../../god-valley-war-rules.cjs'),geometry=require('../../good-valley-map-data.js');
 const {tickGodValley}=await import('../../apps/game-server/src/characters/god-valley.js');
 const when=R.calendar(Date.now()).startsAt-60000,players:any[]=[];
 for(const faction of ['pirate','marine','revolutionary','government']){
  const group=await Promise.all(Array.from({length:5},()=>actor(f,faction)));players.push(...group);
  for(const a of group)await directRegister(f,a,when);
 }
 const eventId=(await f.pool.query('SELECT event_id FROM mare_game.god_valley_members WHERE character_id=$1',[players[0].c.id])).rows[0].event_id;
 const before=(await f.pool.query('SELECT character_id,experience,gold FROM mare_game.character_progression ORDER BY character_id')).rows;
 const {rows:[record]}=await f.pool.query('SELECT state FROM mare_game.god_valley_events WHERE id=$1',[eventId]);
 const room=record.state;room.startsAt=Date.now()-1000;room.endsAt=Date.now()+60000;
 await f.pool.query("UPDATE mare_game.god_valley_events SET state=$2,tick_at=clock_timestamp()-interval '1 second' WHERE id=$1",[eventId,room]);
 await f.pool.query('UPDATE mare_game.god_valley_members SET last_seen=clock_timestamp()');
 await transitionYieldsToCommand(f,players[0],eventId,tickGodValley);
 await transitionWithReaders(f,players,tickGodValley);
 const {rows:[started]}=await f.pool.query('SELECT state FROM mare_game.god_valley_events WHERE id=$1',[eventId]);
 assert.equal(started.state.phase,'active');assert.equal(Object.keys(started.state.actors).length,20);
 const worlds=(await f.pool.query('SELECT ch.faction_id,w.map_id,w.x,w.y FROM mare_game.character_world w JOIN mare_game.characters ch ON ch.id=w.character_id')).rows;
 for(const w of worlds){const p=geometry.spawnForFaction(w.faction_id);assert.equal(w.map_id,'good-valley');assert(Math.hypot(w.x-p.x,w.y-p.y)<250);}
 const view=await players[0].read();assert.equal(view.godValley.peers.length,20);assert.equal(view.battle.godValleyInstanceId,eventId);
 assert.deepEqual(view.godValley.event.counts,{pirate:5,marine:5,revolutionary:5,government:5});
 await f.pool.query("UPDATE mare_game.god_valley_events SET tick_at=clock_timestamp()-interval '1 second' WHERE id=$1",[eventId]);
 const concurrent=await Promise.all([tickGodValley(f.pool),...players.map(p=>p.read())]);
 assert.equal(concurrent[0],1,'twenty snapshot readers must not starve the arena worker');
 for(const result of concurrent.slice(1) as any[])assert.equal(result.godValley.event.status,'active');
 const id=players[0].c.id;
 const current=(await f.pool.query('SELECT state FROM mare_game.god_valley_events WHERE id=$1',[eventId])).rows[0].state;
 const wounded=current.actors[id];wounded.potions=5;wounded.manaPotions=0;wounded.battle.hp=wounded.stats.maxHP*.4;wounded.battle.potionReadyAt=0;
 wounded.metrics.pvpWounds=wounded.stats.maxHP*.6;
 for(const fighter of Object.values(current.actors) as any[])fighter.protectedUntil=Date.now()+60000;
 current.tick=Date.now()-250;
 await f.pool.query('UPDATE mare_game.game_inventory SET potions=5,mana_potions=0 WHERE character_id=$1',[id]);
 await f.pool.query(`UPDATE mare_game.character_profile SET preferences=preferences||'{"autoHealthPotion":true,"healthPotionPercent":70}'::jsonb WHERE character_id=$1`,[id]);
 await f.pool.query("UPDATE mare_game.god_valley_events SET state=$2,tick_at=clock_timestamp()-interval '1 second' WHERE id=$1",[eventId,current]);
 const pause=pauseGodValleyProjection(id),reading=f.service.onlineFrame(players[0].login.token,id);
 try{
  await pause.entered;
  assert.equal(await tickGodValley(f.pool),1,'a paused presentation snapshot cannot block a real God Valley potion transaction');
  assert.equal((await f.pool.query('SELECT potions FROM mare_game.game_inventory WHERE character_id=$1',[id])).rows[0].potions,4,'the worker commits while presentation is still reading');
  pause.release();
  const frame=await reading;
  assert.ok(frame.godValley);
  assert.equal(frame.godValley.peers.find((p:any)=>p.id===id).hp,wounded.battle.hp,'the suspended frame retains one coherent room snapshot');
 }finally{pause.restore();await reading.catch(()=>{});}
 await tickGodValley(f.pool);
 assert.equal((await f.pool.query('SELECT potions FROM mare_game.game_inventory WHERE character_id=$1',[id])).rows[0].potions,4);
 assert.equal(Number((await f.pool.query('SELECT sum(health) n FROM mare_game.god_valley_consumptions WHERE event_id=$1 AND character_id=$2',[eventId,id])).rows[0].n),1);
 const state=(await f.pool.query('SELECT state FROM mare_game.god_valley_events WHERE id=$1',[eventId])).rows[0].state,a=state.actors[id];
 a.metrics={...a.metrics,kills:5,uniqueVictims:players.slice(5,10).map(p=>p.c.id),damageNormalized:3,healingNormalized:3,damageReceived:100};
 state.scores.pirate=5;state.endsAt=Date.now()-10;state.tick=state.endsAt-50;
 await f.pool.query("UPDATE mare_game.god_valley_events SET state=$2,tick_at=clock_timestamp()-interval '1 second' WHERE id=$1",[eventId,state]);
 await f.pool.query('UPDATE mare_game.god_valley_members SET last_seen=clock_timestamp()');
 await transitionWithReaders(f,players,tickGodValley);
 await tickGodValley(f.pool);
 assert.equal((await f.pool.query('SELECT balance FROM mare_game.god_valley_wallets WHERE character_id=$1',[id])).rows[0].balance,10);
 const receipt=(await f.pool.query('SELECT coins FROM mare_game.god_valley_rewards WHERE event_id=$1 AND character_id=$2',[eventId,id])).rows;
 assert.deepEqual(receipt,[{coins:10}]);
 assert.equal((await f.pool.query("SELECT count(*)::int n FROM mare_game.character_world WHERE map_id='lobby'")).rows[0].n,20);
 assert.deepEqual((await f.pool.query('SELECT character_id,experience,gold FROM mare_game.character_progression ORDER BY character_id')).rows,before);
}));

test('room start and settlement wait for a reader advisory lock after authorization rows commit',async()=>authDatabase(async f=>{
 const {createRequire}=await import('node:module'),R=createRequire(import.meta.url)('../../god-valley-war-rules.cjs');
 const {tickGodValley}=await import('../../apps/game-server/src/characters/god-valley.js');
 const when=R.calendar(Date.now()).startsAt-60000,players:any[]=[];
 for(const faction of ['pirate','marine','revolutionary','government']){
  const group=await Promise.all(Array.from({length:5},()=>actor(f,faction)));players.push(...group);
  for(const a of group)await directRegister(f,a,when);
 }
 const event=(await f.pool.query('SELECT id,state FROM mare_game.god_valley_events')).rows[0];
 event.state.startsAt=Date.now()-1000;event.state.endsAt=Date.now()+60000;
 await f.pool.query("UPDATE mare_game.god_valley_events SET state=$2,tick_at=clock_timestamp()-interval '1 second' WHERE id=$1",[event.id,event.state]);
 await transitionAfterReaderCommit(f,players[0],tickGodValley);
 const started=(await f.pool.query('SELECT state FROM mare_game.god_valley_events WHERE id=$1',[event.id])).rows[0].state;
 assert.equal(started.phase,'active');assert.equal(Object.keys(started.actors).length,20);
 started.endsAt=Date.now()-10;started.tick=started.endsAt-50;
 await f.pool.query("UPDATE mare_game.god_valley_events SET state=$2,tick_at=clock_timestamp()-interval '1 second' WHERE id=$1",[event.id,started]);
 await transitionAfterReaderCommit(f,players[0],tickGodValley);
 assert.equal((await f.pool.query('SELECT state FROM mare_game.god_valley_events WHERE id=$1',[event.id])).rows[0].state.phase,'finished');
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.god_valley_rewards WHERE event_id=$1',[event.id])).rows[0].n,20);
 assert.equal((await f.pool.query("SELECT count(*)::int n FROM mare_game.character_world WHERE map_id='lobby'")).rows[0].n,20);
}));

test('a full reader beyond the transition lock bound causes rollback and the next attempt progresses after release',async()=>authDatabase(async f=>{
 const {createRequire}=await import('node:module'),R=createRequire(import.meta.url)('../../god-valley-war-rules.cjs');
 const {tickGodValley}=await import('../../apps/game-server/src/characters/god-valley.js');
 const when=R.calendar(Date.now()).startsAt-60000,players:any[]=[];
 for(const faction of ['pirate','marine','revolutionary','government']){
  const group=await Promise.all(Array.from({length:5},()=>actor(f,faction)));players.push(...group);
  for(const a of group)await directRegister(f,a,when);
 }
 const event=(await f.pool.query('SELECT id,state FROM mare_game.god_valley_events')).rows[0];
 event.state.startsAt=Date.now()-1000;event.state.endsAt=Date.now()+60000;
 await f.pool.query("UPDATE mare_game.god_valley_events SET state=$2,tick_at=clock_timestamp()-interval '1 second' WHERE id=$1",[event.id,event.state]);
 const workerPool=new pg.Pool({connectionString:f.pool.options.connectionString,max:2});
 const pause=pauseGodValleyCommit(players[0].c.id),prototype=pg.Client.prototype as any,query=prototype.query;
 let attempts=0,waitStarted=0,waitEnded=0,lockError:string|undefined;
 prototype.query=function(...args:any[]){
  const sql=typeof args[0]==='string'?args[0]:args[0]?.text,result=query.apply(this,args);
  if(sql==='SELECT id FROM mare_game.app_sessions WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE'){
   attempts++;waitStarted=performance.now();
   return Promise.resolve(result).catch(error=>{waitEnded=performance.now();lockError=error.code;throw error;});
  }
  return result;
 };
 const reading=players[0].read();
 try{
  await Promise.race([pause.entered,reading.then(()=>{throw new Error('the full snapshot must reach its COMMIT barrier');})]);
  assert.equal(await tickGodValley(workerPool),0,'an over-budget reader causes this attempt to roll back');
  assert.equal(attempts,1,'the worker does not retry the room inside its aborted tick');
  assert.equal(lockError,'55P03','PostgreSQL enforces the real bounded lock wait');
  assert.ok(waitEnded-waitStarted>=650&&waitEnded-waitStarted<2000,'the transition preserves its 750 ms lock bound');
  assert.equal(pause.committedAt(),0,'the reader still holds its authorization rows');
  const unchanged=(await f.pool.query('SELECT state FROM mare_game.god_valley_events WHERE id=$1',[event.id])).rows[0].state;
  assert.deepEqual(unchanged,event.state,'the aborted transition publishes no partial room state');
  assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.god_valley_rewards WHERE event_id=$1',[event.id])).rows[0].n,0);
  pause.release();await reading;
  assert.equal(await tickGodValley(workerPool),1,'one later attempt progresses after the reader commits');
  const started=(await f.pool.query('SELECT state FROM mare_game.god_valley_events WHERE id=$1',[event.id])).rows[0].state;
  assert.equal(started.phase,'active');assert.equal(Object.keys(started.actors).length,20);
 }finally{
  pause.release();prototype.query=query;pause.restore();
  try{await reading;}finally{await workerPool.end();}
 }
}));

test('command catch-up can debit a waiting peer potion without session-room deadlock or duplicate receipts',async()=>authDatabase(async f=>{
 const {createRequire}=await import('node:module'),require=createRequire(import.meta.url),R=require('../../god-valley-war-rules.cjs');
 const {tickGodValley}=await import('../../apps/game-server/src/characters/god-valley.js');
 const when=R.calendar(Date.now()).startsAt-60000,players:any[]=[];
 for(const faction of ['pirate','marine','revolutionary','government']){
  const group=await Promise.all(Array.from({length:5},()=>actor(f,faction)));players.push(...group);
  for(const player of group)await directRegister(f,player,when);
 }
 const first=players[0],second=players[1],eventId=(await f.pool.query('SELECT event_id FROM mare_game.god_valley_members WHERE character_id=$1',[first.c.id])).rows[0].event_id;
 const room=(await f.pool.query('SELECT state FROM mare_game.god_valley_events WHERE id=$1',[eventId])).rows[0].state;
 room.startsAt=Date.now()-1000;room.endsAt=Date.now()+60000;
 await f.pool.query("UPDATE mare_game.god_valley_events SET state=$2,tick_at=clock_timestamp()-interval '1 second' WHERE id=$1",[eventId,room]);
 await f.pool.query('UPDATE mare_game.god_valley_members SET last_seen=clock_timestamp()');
 assert.equal(await tickGodValley(f.pool),1);
 const replay=await second.input('state.sync'),originalReceipt=await second.send(replay);
 const active=(await f.pool.query('SELECT state FROM mare_game.god_valley_events WHERE id=$1',[eventId])).rows[0].state;
 assert.equal(active.phase,'active');assert.equal(Object.keys(active.actors).length,20);
 const wounded=active.actors[second.c.id];wounded.potions=5;wounded.manaPotions=0;wounded.battle.hp=wounded.stats.maxHP*.4;wounded.battle.potionReadyAt=0;
 wounded.metrics.pvpWounds=wounded.stats.maxHP*.6;
 for(const fighter of Object.values(active.actors) as any[])fighter.protectedUntil=Date.now()+60000;
 active.tick=Date.now()-200;
 await f.pool.query('UPDATE mare_game.game_inventory SET potions=5,mana_potions=0 WHERE character_id=$1',[second.c.id]);
 await f.pool.query(`UPDATE mare_game.character_profile SET preferences=preferences||'{"autoHealthPotion":true,"healthPotionPercent":70}'::jsonb WHERE character_id=$1`,[second.c.id]);
 await f.pool.query("UPDATE mare_game.god_valley_events SET state=$2,tick_at=clock_timestamp()-interval '1 second' WHERE id=$1",[eventId,active]);
 const nav=require('../../world-catalog.cjs').load().navigation('good-valley'),hero=active.actors[first.c.id].hero;
 const destination=[{x:hero.x+60,y:hero.y},{x:hero.x-60,y:hero.y},{x:hero.x,y:hero.y+60},{x:hero.x,y:hero.y-60}]
  .find(point=>nav.walkable(point.x,point.y)&&nav.path(hero,point).length);
 assert.ok(destination,'the real faction spawn has a valid manual route');
 const input=await first.input('world.move',destination);
 const concurrent=await commandCatchupWithWaitingPeer(f,first,second,eventId,input,replay);
 assert.deepEqual(concurrent.receipt,originalReceipt);
 assert.deepEqual(await first.send(input),concurrent.movement);assert.deepEqual(await second.send(replay),originalReceipt);
 assert.equal((await f.pool.query('SELECT potions FROM mare_game.game_inventory WHERE character_id=$1',[second.c.id])).rows[0].potions,4);
 assert.equal(Number((await f.pool.query('SELECT sum(health) n FROM mare_game.god_valley_consumptions WHERE event_id=$1 AND character_id=$2',[eventId,second.c.id])).rows[0].n),1);
 for(const [player,command] of [[first,input],[second,replay]]){
  assert.equal(Number((await f.pool.query('SELECT count(*) n FROM mare_game.character_commands WHERE character_id=$1 AND request_id=$2',[player.c.id,command.requestId])).rows[0].n),1);
 }
 const after=(await f.pool.query('SELECT state FROM mare_game.god_valley_events WHERE id=$1',[eventId])).rows[0].state;
 assert.equal(after.actors[second.c.id].consumedPotions.health,1);assert.equal(after.actors[second.c.id].paidPotions.health,1);
}));

test('God Valley frames refresh only the owner combat stats after transform, fruit buff and Haki without a full state read',async()=>authDatabase(async f=>{
 const {createRequire}=await import('node:module'),require=createRequire(import.meta.url),R=require('../../god-valley-war-rules.cjs');
 const E=require('../../world-battle.cjs'),H=require('../../haki-system.js');
 const {tickGodValley}=await import('../../apps/game-server/src/characters/god-valley.js');
 const when=R.calendar(Date.now()).startsAt-60000,players:any[]=[];
 for(const faction of ['pirate','marine','revolutionary','government']){
  const group=await Promise.all(Array.from({length:5},(_,index)=>actor(f,faction,index===0?'gunner':'sword')));players.push(...group);
 }
 const player=players[0],plain=await player.read(),defs=(await f.service.gameCatalog(player.login.token,player.c.id)).items;
 const def=defs.findIndex((item:any)=>item.fruitId==='akuma_tori_albatroz');assert.ok(def>=0);
 const fruit={...plain.originalInventory.inventory[0],id:randomUUID(),def,type:'akuma_no_mi',fruitId:'akuma_tori_albatroz',binding:'character',boundToCharacter:player.c.id};
 await f.pool.query('UPDATE mare_game.game_inventory SET inventory=inventory||$2::jsonb WHERE character_id=$1',[player.c.id,JSON.stringify([fruit])]);
 await player.send(await player.input('items.equip',{itemId:fruit.id}));
 const haki=H.migrate({has_haki_unlocked:true,haki:{mastery:{...H.progression.empty(),completedVersions:{armament:H.progression.VERSION}}}}).haki;
 await f.pool.query("UPDATE mare_game.character_battles SET simulation=jsonb_set(simulation,'{haki}',$2::jsonb) WHERE character_id=$1",[player.c.id,JSON.stringify(haki)]);
 for(const participant of players)await directRegister(f,participant,when);
 const eventId=(await f.pool.query('SELECT event_id FROM mare_game.god_valley_members WHERE character_id=$1',[player.c.id])).rows[0].event_id;
 const stored=async()=>(await f.pool.query('SELECT state FROM mare_game.god_valley_events WHERE id=$1',[eventId])).rows[0].state;
 const room=await stored();room.startsAt=Date.now()-1000;room.endsAt=Date.now()+60000;
 await f.pool.query("UPDATE mare_game.god_valley_events SET state=$2,tick_at=clock_timestamp()-interval '1 second' WHERE id=$1",[eventId,room]);
 await f.pool.query('UPDATE mare_game.god_valley_members SET last_seen=clock_timestamp()');
 assert.equal(await tickGodValley(f.pool),1);
 const active=await stored();
 for(const fighter of Object.values(active.actors) as any[]){fighter.autoEnabled=false;fighter.battle.auto=false;fighter.battle.autoSkills=false;fighter.protectedUntil=Date.now()+60000;}
 await f.pool.query('UPDATE mare_game.god_valley_events SET state=$2 WHERE id=$1',[eventId,active]);
 const frame=async(participant=player)=>{
  const before=await stored(),queries:string[]=[],prototype=pg.Client.prototype as any,query=prototype.query;
  prototype.query=function(...args:any[]){queries.push(typeof args[0]==='string'?args[0]:args[0]?.text??'');return query.apply(this,args);};
  let result:any;
  try{result=await f.service.onlineFrame(participant.login.token,participant.c.id);}finally{prototype.query=query;}
  assert.ok(queries.includes('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY'));
  // Lobby peers legitimately join equipment for appearances after leaving.
  if(result.godValley.arena)assert.equal(queries.some(sql=>sql.includes('mare_game.game_inventory')),false,'combat frames do not read full inventory to refresh combat stats');
  assert.deepEqual(await stored(),before,'reading current stats cannot advance or persist the room');
  return result;
 };
 const send=(view:any,action:string,payload:any)=>player.send({requestId:randomUUID(),expectedVersion:view.version,action,payload,control:{epoch:player.lease.epoch,token:player.lease.token}});
 const before=await frame();assert.ok(before.godValley.self,'the active owner needs authoritative combat stats in the lightweight frame');
 assert.equal(before.godValley.self.id,player.c.id);assert.ok(before.godValley.self.stats.range>65);
 const transformedReceipt=await send(before,'fruit.transform',{enabled:true});
 assert.deepEqual(transformedReceipt.realtime,{mode:'god-valley',roomId:eventId});
 const transformed=await frame();assert.equal(transformed.version,transformedReceipt.state.version);assert.equal(transformed.godValley.self.stats.range,65);
 assert.equal(transformed.battle.fruit.transformed,true);
 const hakiReceipt=await send(transformed,'haki.toggle',{branch:'armament'});
 assert.deepEqual(hakiReceipt.realtime,{mode:'god-valley',roomId:eventId});
 const armed=await frame();assert.equal(armed.haki.runtime.active,'armament');
 assert.ok(armed.godValley.self.stats.defense>transformed.godValley.self.stats.defense);
 assert.ok(armed.godValley.self.stats.penetration>transformed.godValley.self.stats.penetration);
 const castReceipt=await send(armed,'fruit.cast',{key:'1'});assert.deepEqual(castReceipt.realtime,{mode:'god-valley',roomId:eventId});
 const pending=await frame();await send(pending,'world.stop',{}); // A real catch-up applies the accepted Zoan buff.
 const buffed=await frame(),persisted=await stored(),self=persisted.actors[player.c.id];
 assert.ok(buffed.godValley.self.stats.moveSpeed>armed.godValley.self.stats.moveSpeed);
 assert.deepEqual(buffed.godValley.self.stats,E.combatStats(self.battle,{...self,combatMode:'pvp',now:persisted.tick}));
 const peer=await frame(players[1]);assert.equal(peer.godValley.self.id,players[1].c.id);
 assert.ok(peer.godValley.peers.every((participant:any)=>!('stats' in participant)&&!('baseStats' in participant)),'other players never receive the owner private stat block');
 await assert.rejects(f.service.onlineFrame(players[1].login.token,player.c.id));
 await send(buffed,'godValley.execute',{op:'leave'});
 const left=await frame();assert.equal(left.godValley.arena,null);assert.equal(left.godValley.self,null);
}));

test('God Valley admits the 61st and 360th combat commands, rejects the 361st, and leaves the ordinary 60-command budget intact',async()=>authDatabase(async f=>{
 const {createRequire}=await import('node:module'),require=createRequire(import.meta.url),R=require('../../god-valley-war-rules.cjs');
 const {tickGodValley}=await import('../../apps/game-server/src/characters/god-valley.js');
 const when=R.calendar(Date.now()).startsAt-60000,players:any[]=[];
 for(const faction of ['pirate','marine','revolutionary','government']){
  const group=await Promise.all(Array.from({length:5},()=>actor(f,faction)));players.push(...group);
  for(const player of group)await directRegister(f,player,when);
 }
 const player=players[0],eventId=(await f.pool.query('SELECT event_id FROM mare_game.god_valley_members WHERE character_id=$1',[player.c.id])).rows[0].event_id;
 const room=(await f.pool.query('SELECT state FROM mare_game.god_valley_events WHERE id=$1',[eventId])).rows[0].state;
 room.startsAt=Date.now()-1000;room.endsAt=Date.now()+60000;
 await f.pool.query("UPDATE mare_game.god_valley_events SET state=$2,tick_at=clock_timestamp()-interval '1 second' WHERE id=$1",[eventId,room]);
 await f.pool.query('UPDATE mare_game.god_valley_members SET last_seen=clock_timestamp()');
 assert.equal(await tickGodValley(f.pool),1);
 const active=(await f.pool.query('SELECT state FROM mare_game.god_valley_events WHERE id=$1',[eventId])).rows[0].state;
 assert.equal(active.phase,'active');assert.equal(Object.keys(active.actors).length,20);
 for(const fighter of Object.values(active.actors) as any[]){
  fighter.autoEnabled=false;fighter.battle.auto=false;fighter.battle.autoSkills=false;fighter.protectedUntil=Date.now()+60000;
 }
 await f.pool.query('UPDATE mare_game.god_valley_events SET state=$2 WHERE id=$1',[eventId,active]);
 const balances=(await f.pool.query('SELECT experience,gold FROM mare_game.character_progression WHERE character_id=$1',[player.c.id])).rows[0];
 const hero=active.actors[player.c.id].hero,point={x:hero.x,y:hero.y};
 const first=await player.input('world.move',point),firstReceipt=await player.send(first);
 assert.deepEqual(firstReceipt.godValley,{eventId},'a real accepted combat receipt identifies its arena bucket');
 assert.deepEqual(firstReceipt.realtime,{mode:'god-valley',roomId:eventId});
 await seedMovementReceipts(f,player,first,firstReceipt,59);
 const sixtyFirst=await player.input('world.move',point),sixtyFirstReceipt=await player.send(sixtyFirst);
 assert.deepEqual(sixtyFirstReceipt.godValley,{eventId});
 await player.send(await player.input('state.sync'));
 await seedMovementReceipts(f,player,first,firstReceipt,298);
 const maximum=await player.input('world.move',point),maximumReceipt=await player.send(maximum);
 assert.equal(Number((await f.pool.query("SELECT count(*) n FROM mare_game.character_commands WHERE character_id=$1 AND result#>>'{godValley,eventId}'=$2",[player.c.id,eventId])).rows[0].n),360);
 const overMaximum=await player.input('world.move',point);
 await assert.rejects(player.send(overMaximum),{code:'command_rate_limited'});
 assert.deepEqual(await player.send(maximum),maximumReceipt,'a replay remains valid when its combat budget is full');
 const leave=await player.input('godValley.execute',{op:'leave'});await player.send(leave);
 const returned=await player.read();assert.equal(returned.world.mapId,'lobby');assert.equal(returned.godValley.arena,null);
 const outside=await player.input('world.stop'),outsideReceipt=await player.send(outside);
 assert.equal(outsideReceipt.godValley,undefined,'ordinary movement after leaving cannot retain the arena bucket');
 assert.equal(outsideReceipt.realtime,undefined);
 const recent=Number((await f.pool.query("SELECT count(*) n FROM mare_game.character_commands WHERE character_id=$1 AND created_at>clock_timestamp()-interval '60 seconds'",[player.c.id])).rows[0].n);
 const ordinary=recent-360;assert.ok(ordinary>0&&ordinary<60);
 await seedMovementReceipts(f,player,outside,outsideReceipt,59-ordinary);
 const ordinaryMaximum=await player.input('world.stop');await player.send(ordinaryMaximum);
 const ordinaryExceeded=await player.input('world.stop');
 await assert.rejects(player.send(ordinaryExceeded),{code:'command_rate_limited'});
 const rejectedIds=[overMaximum.requestId,ordinaryExceeded.requestId];
 assert.equal(Number((await f.pool.query('SELECT count(*) n FROM mare_game.character_commands WHERE character_id=$1 AND request_id=ANY($2::uuid[])',[player.c.id,rejectedIds])).rows[0].n),0);
 assert.deepEqual((await f.pool.query('SELECT experience,gold FROM mare_game.character_progression WHERE character_id=$1',[player.c.id])).rows[0],balances);
}));
