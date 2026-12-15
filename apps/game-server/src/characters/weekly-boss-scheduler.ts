import type {Pool,PoolClient} from 'pg';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {AuthFault} from '../auth/errors.js';
import {weeklyAudit} from './weekly-boss-store.js';
import {weeklyBossSchedule,weeklyBossTimezone,type WeeklyBossId} from './weekly-boss-schedule.js';

const require=createRequire(import.meta.url),D=require('../../../../weekly-admirals.js'),
 A=require('../../../../akainu-combat.js'),R=require('../../../../weekly-boss-rules.cjs'),
 E=require('../../../../world-battle.cjs'),maps=require('../../../../world-catalog.cjs').load;
const navigation=(id:string)=>maps().maps[id]?maps().navigation(id):null;

/** The caller holds the settings row in a transaction. Both the worker and
 * legacy activation command use this same occurrence key and fixed deadline. */
export async function openScheduledWeeklyBoss(c:PoolClient,bossId:WeeklyBossId,settings:unknown,at:Date){
 const selected=D.profiles(settings)[bossId];
 if(selected?.balanceApproved!==true)throw new AuthFault(409,'weekly_boss_config_required');
 let config:any;
 try{
  config={...selected,durationMinutes:20,profile:A.validateProfile(D.balanceProfile(bossId,selected.profile)),admiralId:bossId};
  R.canActivate(config,{map:navigation,bossId});
 }catch(error){throw new AuthFault(409,(error as Error).message);}
 const occurrence=weeklyBossSchedule(at.getTime()).find(entry=>entry.bossId===bossId)!;
 const closesAt=Math.min(occurrence.startsAt+config.durationMinutes*60000,R.cycleEnd(occurrence.startsAt));
 if(at.getTime()>=closesAt)throw new AuthFault(409,'weekly_boss_scheduled_only');
 const existing=(await c.query('SELECT * FROM mare_game.weekly_boss_events WHERE occurrence_key=$1',[occurrence.occurrenceKey])).rows[0];
 if(existing)return existing;
 if((await c.query("SELECT 1 FROM mare_game.weekly_boss_events WHERE boss_id='akainu' AND mode='official' AND status='active'")).rowCount)throw new AuthFault(409,'weekly_boss_already_active');
 const id=randomUUID(),boss=D.initialize(A.create({id:randomUUID(),x:config.spawn.x,y:config.spawn.y,profile:config.profile,now:at.getTime()}),bossId);
 boss.balanceVersion=E.balanceVersion;
 const room={id,mapId:config.mapId,config,mode:'official',rulesVersion:1,mobs:[boss],contributions:{}};
 const inserted=(await c.query(`INSERT INTO mare_game.weekly_boss_events
  (id,mode,map_id,cycle_key,config,simulation,created_by,opened_at,closes_at,tick_at,occurrence_key)
  VALUES($1,'official',$2,$3,$4,$5,NULL,$6,$7,$8,$9)
  ON CONFLICT (occurrence_key) WHERE occurrence_key IS NOT NULL DO NOTHING RETURNING *`,[
  id,config.mapId,R.cycleKey(occurrence.startsAt),config,room,
  new Date(occurrence.startsAt),new Date(closesAt),at,occurrence.occurrenceKey,
 ])).rows[0];
 if(!inserted)return (await c.query('SELECT * FROM mare_game.weekly_boss_events WHERE occurrence_key=$1',[occurrence.occurrenceKey])).rows[0];
 await weeklyAudit(c,'scheduled',null,id,{bossId,occurrenceKey:occurrence.occurrenceKey,
  scheduledAt:new Date(occurrence.startsAt).toISOString(),timezone:weeklyBossTimezone});
 return inserted;
}

/** Called by one simulation partition, without a player or administrative session. */
export async function reconcileWeeklyBossSchedule(pool:Pool){
 const at:Date=(await pool.query('SELECT clock_timestamp() now')).rows[0].now;
 const candidates=weeklyBossSchedule(at.getTime()).filter(entry=>at.getTime()-entry.startsAt<R.policy.maxDurationMinutes*60000);
 if(!candidates.length)return;
 const c=await pool.connect();
 try{
  await c.query('BEGIN');
  await c.query("SET LOCAL statement_timeout='5000ms'; SET LOCAL lock_timeout='100ms'");
  const settings=(await c.query("SELECT config FROM mare_game.weekly_boss_settings WHERE boss_id='akainu' FOR UPDATE SKIP LOCKED")).rows[0];
  if(!settings){await c.query('ROLLBACK');return;}
  for(const candidate of candidates){
   try{await openScheduledWeeklyBoss(c,candidate.bossId,settings.config,at);}
   catch(error){
    if(!(error instanceof AuthFault))throw error;
    if(error.code==='weekly_boss_scheduled_only')continue;
    // A missing/unapproved profile remains disabled. Record the reason once
    // for this occurrence, while allowing a legitimate correction to recover.
    await c.query(`INSERT INTO mare_game.weekly_boss_audit(action,detail)
     SELECT 'schedule_blocked',$1::jsonb WHERE NOT EXISTS (
      SELECT 1 FROM mare_game.weekly_boss_audit WHERE action='schedule_blocked'
      AND detail->>'occurrenceKey'=$2 AND detail->>'reason'=$3)`,[
     JSON.stringify({bossId:candidate.bossId,occurrenceKey:candidate.occurrenceKey,reason:error.code}),
     candidate.occurrenceKey,error.code,
    ]);
   }
  }
  await c.query('COMMIT');
 }catch(error){await c.query('ROLLBACK');throw error;}finally{c.release();}
}
