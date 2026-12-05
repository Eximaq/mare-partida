import type {Pool,PoolClient} from 'pg';
import assert from 'node:assert/strict';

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
 * Open it through the real scheduled worker first, then adjust only fixture time. */
export async function openScheduledFixture(pool:Pool,bossId='akainu'){
 const starts:Record<string,string>={akainu:'2026-12-07T00:00:00Z',aokiji:'2026-12-09T00:00:00Z',kizaru:'2026-12-11T00:00:00Z'};
 const start=starts[bossId];assert(start,'the fixture must select a scheduled admiral');
 const {tickWeeklyBosses}=await import('../../apps/game-server/src/characters/weekly-boss-worker.js');
 await tickWeeklyBosses(weeklyClock(pool,Date.parse(start)));
 const event=(await pool.query("SELECT * FROM mare_game.weekly_boss_events WHERE mode='official' AND config->>'admiralId'=$1 AND opened_at=$2",[bossId,new Date(start)])).rows[0];
 assert(event,'the configured occurrence must be opened by the worker');
 await pool.query("UPDATE mare_game.weekly_boss_events SET opened_at=clock_timestamp()-interval '1 minute',closes_at=clock_timestamp()+interval '1 hour',tick_at=clock_timestamp()-interval '150 milliseconds' WHERE id=$1",[event.id]);
 return event.id as string;
}
