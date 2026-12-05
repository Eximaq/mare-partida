import type {Pool,PoolClient} from 'pg';
import assert from 'node:assert/strict';
import type {WeeklyBossId} from '../../apps/game-server/src/characters/weekly-boss-schedule.js';

// Only the PostgreSQL time boundary is replaced. Transactions, constraints,
// locks, settings, events, audit records and worker code remain real.
export function weeklyClock<T extends Pool|PoolClient>(target:T,when:number):T{
 return new Proxy(target,{get(object,key){
  if(key==='query')return (sql:any,values:any)=>sql==='SELECT clock_timestamp() now'
   ?Promise.resolve({rows:[{now:new Date(when)}]}):object.query(sql,values);
  if(key==='connect'&&'connect' in object)return async()=>weeklyClock(await (object as Pool).connect(),when);
  const value=Reflect.get(object,key);return typeof value==='function'?value.bind(object):value;
 }});
}

/** Existing combat tests need an active room under their live session clock.
 * Use the real calendar domain and rebase all fixture combat clocks in the same
 * transaction, before a live worker can see the room. Calendar boundaries have separate tests. */
export async function openScheduledFixture(pool:Pool,bossId='akainu'){
 const starts:Record<string,string>={akainu:'2026-12-07T00:00:00Z',aokiji:'2026-12-09T00:00:00Z',kizaru:'2026-12-11T00:00:00Z'};
 const start=starts[bossId];assert(start,'the fixture must select a scheduled admiral');
 const {openScheduledWeeklyBoss}=await import('../../apps/game-server/src/characters/weekly-boss-scheduler.js');
 const c=await pool.connect();
 try{
  await c.query('BEGIN');
  const settings=(await c.query("SELECT config FROM mare_game.weekly_boss_settings WHERE boss_id='akainu' FOR UPDATE")).rows[0];
  const event=await openScheduledWeeklyBoss(c,bossId as WeeklyBossId,settings.config,new Date(start));
  assert(event,'the configured occurrence must be opened by the calendar domain');
  assert.equal(event.status,'active');
  assert.equal(event.opened_at.getTime(),Date.parse(start));
  const at:Date=(await c.query('SELECT clock_timestamp() now')).rows[0].now;
  const shift=at.getTime()-event.tick_at.getTime(),room=event.simulation;
  for(const clock of ['nextPunchAt','nextAoeAt','nextSpecialAt']){
   assert(Number.isFinite(room.mobs[0][clock]),'a new scheduled boss must have a finite '+clock);
   room.mobs[0][clock]+=shift;
  }
  await c.query("UPDATE mare_game.weekly_boss_events SET opened_at=$2::timestamptz-interval '1 minute',closes_at=$2::timestamptz+interval '1 hour',tick_at=$2::timestamptz-interval '150 milliseconds',simulation=$3 WHERE id=$1",[event.id,at,room]);
  await c.query('COMMIT');return event.id as string;
 }catch(error){await c.query('ROLLBACK');throw error;}finally{c.release();}
}
