import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import pg from 'pg';
import {characterCommandSchema,type CharacterCommand} from '@mare/shared';
import {authDatabase} from './auth-support.mjs';
import {weeklyClock} from './weekly-boss-schedule-support.mjs';
import {tickWeeklyBosses} from '../../apps/game-server/src/characters/weekly-boss-worker.js';

const require=createRequire(import.meta.url),D=require('../../weekly-admirals.js');
const approved=(bossId:string)=>({...D.defaultConfig(bossId,{spawn:{x:850,y:950},entry:{x:850,y:1310}}),balanceApproved:true});
async function configure(pool:any,changes:Record<string,any>={}){
 const profiles=Object.fromEntries(['akainu','aokiji','kizaru'].map(id=>[id,{...approved(id),...changes[id]}]));
 await pool.query("UPDATE mare_game.weekly_boss_settings SET config=$1 WHERE boss_id='akainu'",[{admiralsVersion:1,profiles,legacyConfig:null}]);
}
const rows=(pool:any)=>pool.query('SELECT * FROM mare_game.weekly_boss_events ORDER BY opened_at');

// A wrong weekday/UTC offset or continued dependence on an operator leaves
// the expected server-created occurrence absent at one of these boundaries.
for(const fixture of [
 {bossId:'akainu',start:'2026-12-07T00:00:00.000Z',key:'weekly:akainu:2026-12-06'},
 {bossId:'aokiji',start:'2026-12-09T00:00:00.000Z',key:'weekly:aokiji:2026-12-08'},
 {bossId:'kizaru',start:'2026-12-11T00:00:00.000Z',key:'weekly:kizaru:2026-12-10'},
])test(`the worker opens ${fixture.bossId} at 21h Brasilia without an operator`,async()=>authDatabase(async f=>{
 await configure(f.pool);
 const start=Date.parse(fixture.start);
 await tickWeeklyBosses(weeklyClock(f.pool,start-1));
 assert.equal((await rows(f.pool)).rowCount,0,'the official window must not open early');
 await tickWeeklyBosses(weeklyClock(f.pool,start));
 const events=(await rows(f.pool)).rows;
 assert.equal(events.length,1,'a configured official occurrence must be created by the worker');
 const row=events[0];
 assert.equal(row.config.admiralId,fixture.bossId);
 assert.equal(row.simulation.mobs[0].weeklyBossId,fixture.bossId);
 assert.equal(row.occurrence_key,fixture.key);
 assert.equal(row.opened_at.toISOString(),fixture.start);
 assert.equal(row.closes_at.getTime(),start+45*60000);
 assert.equal(row.created_by,null);
 assert.equal(row.mode,'official');
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.weekly_boss_operators')).rows[0].n,0);
}));

test('concurrent workers and a restart keep one occurrence and its original deadline',async()=>authDatabase(async f=>{
 await configure(f.pool);
 const start=Date.parse('2026-12-07T00:00:00Z'),pool=weeklyClock(f.pool,start+15*60000);
 await Promise.all(Array.from({length:4},()=>tickWeeklyBosses(pool)));
 const initial=(await rows(f.pool)).rows;
 assert.equal(initial.length,1,'concurrent scheduler attempts must share one receipt');
 assert.equal(initial[0].opened_at.getTime(),start);
 assert.equal(initial[0].closes_at.getTime(),start+45*60000,'a late worker must not extend the event');
 await tickWeeklyBosses(weeklyClock(f.pool,start+25*60000));
 assert.deepEqual((await rows(f.pool)).rows.map((row:any)=>[row.id,row.opened_at,row.closes_at]),
  initial.map((row:any)=>[row.id,row.opened_at,row.closes_at]));
}));

test('a cancelled occurrence cannot reopen but the following week is a new occurrence',async()=>authDatabase(async f=>{
 await configure(f.pool);
 const start=Date.parse('2026-12-07T00:00:00Z');
 await tickWeeklyBosses(weeklyClock(f.pool,start));
 const first=(await rows(f.pool)).rows[0];assert(first,'the scheduler must create the initial occurrence');
 await f.pool.query("UPDATE mare_game.weekly_boss_events SET status='cancelled',ended_at=$2 WHERE id=$1",[first.id,new Date(start+1000)]);
 await tickWeeklyBosses(weeklyClock(f.pool,start+2000));
 assert.equal((await rows(f.pool)).rowCount,1);
 await tickWeeklyBosses(weeklyClock(f.pool,Date.parse('2026-12-14T00:00:00Z')));
 const events=(await rows(f.pool)).rows;
 assert.equal(events.length,2);
 assert.notEqual(events[1].id,events[0].id);
 assert.equal(events[1].occurrence_key,'weekly:akainu:2026-12-13');
}));

test('a restart after the configured window does not replay a missed boss',async()=>authDatabase(async f=>{
 await configure(f.pool,{aokiji:{durationMinutes:20}});
 await tickWeeklyBosses(weeklyClock(f.pool,Date.parse('2026-12-09T00:20:00Z')));
 assert.equal((await rows(f.pool)).rowCount,0);
 await tickWeeklyBosses(weeklyClock(f.pool,Date.parse('2026-12-09T01:00:00Z')));
 assert.equal((await rows(f.pool)).rowCount,0);
}));

test('the scheduler preserves explicit approval and validates the real Marineford entry',async()=>authDatabase(async f=>{
 const start=Date.parse('2026-12-09T00:00:00Z');
 await configure(f.pool,{aokiji:{balanceApproved:false}});
 await tickWeeklyBosses(weeklyClock(f.pool,start));
 assert.equal((await rows(f.pool)).rowCount,0);
 assert.equal((await f.pool.query("SELECT config->'profiles'->'aokiji'->>'balanceApproved' approved FROM mare_game.weekly_boss_settings")).rows[0].approved,'false');
 await configure(f.pool,{aokiji:{spawn:{x:1,y:1}}});
 await tickWeeklyBosses(weeklyClock(f.pool,start+1000));
 assert.equal((await rows(f.pool)).rowCount,0,'an approved but blocked spawn must not become an official event');
 await configure(f.pool,{aokiji:{durationMinutes:60}});
 await tickWeeklyBosses(weeklyClock(f.pool,start+2000));
 const event=(await rows(f.pool)).rows[0];assert(event,'corrected approved settings take effect in the same valid window');
 assert.equal(event.closes_at.toISOString(),'2026-12-09T01:00:00.000Z');
}));

test('legacy activation can only reconcile the current slot and cannot reopen or extend it',async()=>authDatabase(async f=>{
 await configure(f.pool);
 const login=await f.service.login(randomUUID()+'@example.invalid','fixture');
 const character=await f.service.createCharacter(login.token,{name:'Operator '+randomUUID().slice(0,8),classId:'sword',factionId:'pirate'});
 const control=await f.service.acquireControl(login.token,character.id);
 await f.pool.query('INSERT INTO mare_game.weekly_boss_operators(account_id,slot) VALUES($1,1)',[(await f.service.me(login.token)).account.id]);
 const {executeWeeklyBoss}=await import('../../apps/game-server/src/characters/weekly-boss.js');
 async function activate(when:number){
  const state=(await f.service.onlineState(login.token,character.id)).state;
  const c=await f.pool.connect();
  try{
   await c.query('BEGIN');
   const result=await executeWeeklyBoss(weeklyClock(c,when),character.id,{
    action:'weeklyBoss.execute',payload:{op:'activate',bossId:'akainu',revision:1},
    requestId:randomUUID(),expectedVersion:state.version,control:{epoch:control.epoch,token:control.token},
   },state);
   await c.query('COMMIT');return result;
  }catch(error){await c.query('ROLLBACK');throw error;}finally{c.release();}
 }
 const start=Date.parse('2026-12-07T00:00:00Z');
 await assert.rejects(activate(start-1),{code:'weekly_boss_scheduled_only'});
 const first=await activate(start),repeat=await activate(start+10*60000);
 assert.equal(repeat.eventId,first.eventId);
 const event=(await rows(f.pool)).rows[0];
 assert.equal(event.closes_at.getTime(),start+45*60000);
 assert.equal(event.created_by,null);
 await f.pool.query("UPDATE mare_game.weekly_boss_events SET status='cancelled',ended_at=$2 WHERE id=$1",[event.id,new Date(start+15*60000)]);
 await assert.rejects(activate(start+20*60000),{code:'weekly_boss_occurrence_closed'});
 assert.equal((await rows(f.pool)).rowCount,1);
}));

test('three scheduled victories keep per-occurrence loot while retaining one weekly entitlement',async()=>authDatabase(async f=>{
 await configure(f.pool);
 const login=await f.service.login(randomUUID()+'@example.invalid','fixture');
 const character=await f.service.createCharacter(login.token,{name:'Schedule '+randomUUID().slice(0,8),classId:'sword',factionId:'pirate'});
 const control=await f.service.acquireControl(login.token,character.id);
 const read=()=>f.service.onlineState(login.token,character.id);
 const command=async(action:CharacterCommand['action'],payload:any={})=>f.service.command(login.token,character.id,characterCommandSchema.parse({
  requestId:randomUUID(),expectedVersion:(await read()).state.version,action,payload,
  control:{epoch:control.epoch,token:control.token},
 }));
 for(const action of ['items.initialize','world.initialize','battle.start'] as const)await command(action);
 const eventIds=[];
 for(const fixture of [
  {bossId:'aokiji',at:'2026-12-09T00:00:00Z'},
  {bossId:'kizaru',at:'2026-12-11T00:00:00Z'},
  {bossId:'akainu',at:'2026-12-14T00:00:00Z'},
 ]){
  await tickWeeklyBosses(weeklyClock(f.pool,Date.parse(fixture.at)));
  const event=(await rows(f.pool)).rows.find((row:any)=>row.config.admiralId===fixture.bossId);
  assert(event,'each approved admiral must use the scheduled official room');eventIds.push(event.id);
  // Put this already-created occurrence under the live fixture clock so the
  // ordinary join and combat worker exercise the real persisted reward path.
  await f.pool.query("UPDATE mare_game.weekly_boss_events SET opened_at=clock_timestamp()-interval '1 minute',closes_at=clock_timestamp()+interval '1 hour',tick_at=clock_timestamp()-interval '150 milliseconds' WHERE id=$1",[event.id]);
  await command('weeklyBoss.execute',{op:'join',eventId:event.id});
  const room=event.simulation;
  room.mobs[0].hp=0;room.mobs[0].alive=false;
  room.contributions[character.id]={damage:500,healing:0,combatMs:11000};
  await f.pool.query("UPDATE mare_game.weekly_boss_events SET simulation=$2,tick_at=clock_timestamp()-interval '150 milliseconds' WHERE id=$1",[event.id,room]);
  assert.equal(await tickWeeklyBosses(f.pool),1);
  assert.equal((await f.pool.query('SELECT status FROM mare_game.weekly_boss_events WHERE id=$1',[event.id])).rows[0].status,'won');
  await command('weeklyBoss.execute',{op:'leave'});
 }
 const receipt=()=>f.pool.query('SELECT event_id,character_id,rank_b,haki FROM mare_game.weekly_boss_loot ORDER BY event_id');
 const awarded=(await receipt()).rows;
 assert.equal(awarded.length,3,'each official admiral has its own outcome, including an unsuccessful roll');
 assert.deepEqual(awarded.map(row=>row.event_id).sort(),eventIds.sort());
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.weekly_boss_entitlements WHERE character_id=$1',[character.id])).rows[0].n,1,'weekly rights are not tripled with the three fragment rolls');
 await tickWeeklyBosses(f.pool);
 assert.deepEqual((await receipt()).rows,awarded,'worker replay must not reroll a previous victory');
}));

test('the scheduled worker uses runtime grants and the migration upgrades an existing role without rewriting profiles',async()=>authDatabase(async f=>{
 const role='weekly_schedule_'+randomUUID().replaceAll('-',''),password=randomUUID();
 let runtime:pg.Pool|undefined;
 try{
  await f.pool.query(`CREATE ROLE "${role}" LOGIN PASSWORD '${password}'`);
  const grantSql=await readFile(new URL('../../infra/postgres/grant-auth.sql',import.meta.url),'utf8');
  await f.pool.query(grantSql.replaceAll('mare_runtime',`"${role}"`));
  await configure(f.pool);
  const configBefore=(await f.pool.query('SELECT config FROM mare_game.weekly_boss_settings')).rows;
  const url=new URL(f.pool.options.connectionString!);url.username=role;url.password=password;
  runtime=new pg.Pool({connectionString:url.toString(),max:2});
  await tickWeeklyBosses(weeklyClock(runtime,Date.parse('2026-12-07T00:00:00Z')));
  assert.equal((await rows(f.pool)).rowCount,1,'new runtime roles need permission to insert the occurrence key');
  await f.pool.query(`REVOKE INSERT(occurrence_key) ON mare_game.weekly_boss_events FROM "${role}"`);
  const migration=await readFile(new URL('../../apps/game-server/migrations/0105_weekly_boss_schedule.sql',import.meta.url),'utf8');
  await f.pool.query(migration.replaceAll('mare_runtime',role));
  assert.equal((await f.pool.query("SELECT has_column_privilege($1,'mare_game.weekly_boss_events','occurrence_key','INSERT') allowed",[role])).rows[0].allowed,true,'the migration must upgrade the existing runtime role');
  assert.deepEqual((await f.pool.query('SELECT config FROM mare_game.weekly_boss_settings')).rows,configBefore);
  const first=(await rows(f.pool)).rows[0];
  await f.pool.query("UPDATE mare_game.weekly_boss_events SET status='expired',ended_at=closes_at WHERE id=$1",[first.id]);
  await tickWeeklyBosses(weeklyClock(runtime,Date.parse('2026-12-09T00:00:00Z')));
  assert.equal((await rows(f.pool)).rowCount,2);
  await assert.rejects(runtime.query("UPDATE mare_game.weekly_boss_events SET occurrence_key='changed'"),{code:'42501'},'runtime cannot rewrite deduplication identities');
 }finally{
  await runtime?.end();
  await f.pool.query(`DROP OWNED BY "${role}"`);await f.pool.query(`DROP ROLE "${role}"`);
 }
}));
