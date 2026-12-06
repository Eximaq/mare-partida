import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import pg from 'pg';
import {authDatabase} from './auth-support.mjs';
import {openDailySwords} from '../../apps/game-server/src/characters/daily-sword-event.js';
import {tickWeeklyBosses} from '../../apps/game-server/src/characters/weekly-boss-worker.js';

async function actor(f:any){
 const login=await f.service.login(randomUUID()+'@example.invalid','fixture');
 const character=await f.service.createCharacter(login.token,{name:'Frame '+randomUUID().slice(0,8),classId:'sword',factionId:'pirate'});
 const lease=await f.service.acquireControl(login.token,character.id);
 let version=(await f.service.onlineState(login.token,character.id)).state.version;
 const command=async(action:string,payload:unknown={})=>{
  const result=await f.service.command(login.token,character.id,{requestId:randomUUID(),expectedVersion:version,action,payload,control:{epoch:lease.epoch,token:lease.token}});
  version=result.state.version;return result;
 };
 for(const action of ['items.initialize','world.initialize','battle.start'])await command(action);
 return {id:character.id,login,command};
}

async function arena(f:any,count=2){
 const players=await Promise.all(Array.from({length:count},()=>actor(f))),c=await f.pool.connect();
 let event:any;
 try{
  await c.query('BEGIN');event=await openDailySwords(c,players[0]!.id,new Date('2026-12-01T23:12:00Z'));
  await c.query("UPDATE mare_game.weekly_boss_events SET opened_at=clock_timestamp()-interval '1 minute',closes_at=clock_timestamp()+interval '10 minutes' WHERE id=$1",[event.id]);
  await c.query('COMMIT');
 }catch(error){await c.query('ROLLBACK');throw error;}finally{c.release();}
 for(const player of players)await player.command('weeklyBoss.execute',{op:'join',eventId:event.id});
 return {players,event};
}

// Pause a real completed SELECT, not a mocked domain result. This exposes locks
// held across the expensive projection while leaving every PostgreSQL query real.
function pauseProjection(characterId:string){
 let enter!:()=>void,unblock!:()=>void;
 const entered=new Promise<void>(resolve=>{enter=resolve;}),released=new Promise<void>(resolve=>{unblock=resolve;});
 const prototype=pg.Client.prototype as any,query=prototype.query;
 let once=true;
 prototype.query=function(...args:any[]){
  const result=query.apply(this,args),sql=typeof args[0]==='string'?args[0]:args[0]?.text;
  if(once&&sql?.includes('can_manage')&&sql.includes('weekly_boss_settings')&&args[1]?.[0]===characterId){
   once=false;return Promise.resolve(result).then(async value=>{enter();await released;return value;});
  }
  return result;
 };
 return {entered,release:unblock,restore:()=>{unblock();prototype.query=query;}};
}

test('the shared worker advances while a real online frame projection is still reading',async()=>authDatabase(async f=>{
 const {players,event}=await arena(f),a=players[0]!;
 await f.pool.query("UPDATE mare_game.weekly_boss_events SET tick_at=clock_timestamp()-interval '150 milliseconds' WHERE id=$1",[event.id]);
 const before=(await f.pool.query('SELECT tick_at FROM mare_game.weekly_boss_events WHERE id=$1',[event.id])).rows[0].tick_at.getTime();
 const beforeBattle=(await f.pool.query('SELECT simulation FROM mare_game.character_battles WHERE character_id=$1',[a.id])).rows[0].simulation;
 const pause=pauseProjection(a.id),pending=f.service.onlineFrame(a.login.token,a.id);
 try{
  await pause.entered;
  await tickWeeklyBosses(f.pool);
  const after=(await f.pool.query('SELECT tick_at FROM mare_game.weekly_boss_events WHERE id=$1',[event.id])).rows[0].tick_at.getTime();
  assert(after>before,'a pending presentation read must not prevent a real combat tick');
  const persisted=(await f.pool.query('SELECT simulation FROM mare_game.character_battles WHERE character_id=ANY($1::uuid[])',[players.map(p=>p.id)])).rows;
  assert(persisted.every(row=>row.simulation.metrics.seconds>0));
  pause.release();
  const frame=await pending;
  assert.deepEqual(frame.battle.metrics,beforeBattle.metrics,'one frame must retain its original repeatable-read snapshot');
 }finally{pause.restore();await pending.catch(()=>{});}
}));

test('revocation during a presentation snapshot finishes and rejects that frame',async()=>authDatabase(async f=>{
 const {players}=await arena(f),a=players[0]!,pause=pauseProjection(a.id);
 const pending=f.service.onlineFrame(a.login.token,a.id).then(value=>({value,error:null as any}),error=>({value:null,error}));
 try{
  await pause.entered;
  await f.service.logout(a.login.token,'all');
  pause.release();
  const outcome=await pending;
  assert.equal(outcome.value,null);
  assert.equal(outcome.error?.status,401,'a revoked session cannot receive a snapshot authorized before logout');
 }finally{pause.restore();await pending;}
}));

test('frames preserve ownership, revocation and presence checks',async()=>authDatabase(async f=>{
 const {players,event}=await arena(f),[a,b]=players;
 await assert.rejects(f.service.onlineFrame(a!.login.token,b!.id),{code:'character_not_found'});
 await f.pool.query("UPDATE mare_game.weekly_boss_members SET last_seen=clock_timestamp()-interval '30 seconds' WHERE character_id=$1",[a!.id]);
 await f.pool.query("UPDATE mare_game.character_control SET expires_at=clock_timestamp()-interval '1 second' WHERE character_id=$1",[a!.id]);
 const before=(await f.pool.query('SELECT last_seen FROM mare_game.weekly_boss_members WHERE character_id=$1 AND event_id=$2',[a!.id,event.id])).rows[0].last_seen;
 await f.service.onlineFrame(a!.login.token,a!.id);
 assert.deepEqual((await f.pool.query('SELECT last_seen FROM mare_game.weekly_boss_members WHERE character_id=$1',[a!.id])).rows[0].last_seen,before);
 await f.service.logout(a!.login.token,'local');
 await assert.rejects(f.service.onlineFrame(a!.login.token,a!.id),{status:401});
}));

test('seventeen-player simultaneous poll benchmark records latency and worker progress',async t=>authDatabase(async f=>{
 const {players,event}=await arena(f,17),timings:number[]=[];let workerAdvanced=0;
 for(let round=0;round<5;round++){
  await f.pool.query("UPDATE mare_game.weekly_boss_events SET tick_at=clock_timestamp()-interval '150 milliseconds' WHERE id=$1",[event.id]);
  const before=(await f.pool.query('SELECT tick_at FROM mare_game.weekly_boss_events WHERE id=$1',[event.id])).rows[0].tick_at.getTime();
  await Promise.all([...players.map(async p=>{const at=performance.now();await f.service.onlineFrame(p.login.token,p.id);timings.push(performance.now()-at);}),tickWeeklyBosses(f.pool)]);
  const after=(await f.pool.query('SELECT tick_at FROM mare_game.weekly_boss_events WHERE id=$1',[event.id])).rows[0].tick_at.getTime();
  if(after>before)workerAdvanced++;
 }
 timings.sort((a,b)=>a-b);
 t.diagnostic(JSON.stringify({players:17,frames:timings.length,medianMs:timings[42],p95Ms:timings[80],maxMs:timings.at(-1),workerAdvancedDuringBursts:workerAdvanced,bursts:5}));
 assert.equal(timings.length,85);
}));
