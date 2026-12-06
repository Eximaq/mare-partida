import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import pg from 'pg';
import {authDatabase} from './auth-support.mjs';

async function actor(f:any,factionId='pirate'){
 const login=await f.service.login(randomUUID()+'@example.invalid','fixture');
 const c=await f.service.createCharacter(login.token,{name:'Valley '+randomUUID().slice(0,8),classId:'sword',factionId});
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

// Production simulation has its own small pool. Keep readers polling during a
// bounded retry window, rather than treating a single busy tick as starvation.
async function transitionWithReaders(f:any,players:any[],tick:(pool:pg.Pool)=>Promise<number>){
 const workerPool=new pg.Pool({connectionString:f.pool.options.connectionString,max:2});
 let finished=false,transition=0;const deadline=Date.now()+5000;
 const readers=players.map(async p=>{while(!finished&&Date.now()<deadline){await p.read();await new Promise(resolve=>setTimeout(resolve,80));}});
 try{
  while(!transition&&Date.now()<deadline){transition=await tick(workerPool);if(!transition)await new Promise(resolve=>setTimeout(resolve,100));}
  assert.equal(transition,1,'the room transition must finish while readers keep polling');
 }finally{finished=true;await Promise.all(readers);await workerPool.end();}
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

test('forty accounts form two isolated rooms with five per faction, partitioned workers and one daily reward per account',async()=>authDatabase(async f=>{
 const {createRequire}=await import('node:module'),R=createRequire(import.meta.url)('../../god-valley-war-rules.cjs');
 const {tickGodValley}=await import('../../apps/game-server/src/characters/god-valley.js');
 const when=R.calendar(Date.now()).startsAt-60000,players:any[]=[];
 for(let roomIndex=0;roomIndex<2;roomIndex++)for(const faction of ['pirate','marine','revolutionary','government']){
  const group=await Promise.all(Array.from({length:5},()=>actor(f,faction)));players.push(...group);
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
 await f.pool.query('UPDATE mare_game.god_valley_events SET state=$2 WHERE id=$1',[rooms[0].id,JSON.stringify(visualRoom)]);
 const visible=(await f.service.onlineFrame(players[0].login.token,players[0].c.id)).godValley;
 const foreign=(await f.service.onlineFrame(players[20].login.token,players[20].c.id)).godValley;
 assert.ok(visible);assert.ok(foreign);
 const fruit=visible.peers.find((p:any)=>p.id===caster.id).fruitVisual;
 assert.equal(fruit?.fruitId,'akuma_doku_doku');assert.ok(fruit.advanced.expansion.jobs.some((j:any)=>j.kind==='redPoison'));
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
}));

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
