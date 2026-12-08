import {randomInt,randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import type {PoolClient} from 'pg';
import {professionDailySnapshotSchema,type CharacterCommand,type CharacterState,type ProfessionDailySnapshot} from '@mare/shared';
import {AuthFault} from '../auth/errors.js';
import {professionRules,type ProfessionId} from './crew-profession-rules.js';

const require=createRequire(import.meta.url),calendar=require('../../../../daily-login-system.js').calendar as
 (now:number)=>{dayKey:string;nextResetAt:number};
const rewardXp=50 as const,maxExperience=professionRules.xp[professionRules.xp.length-1]!;
type Command=Extract<CharacterCommand,{action:'profession.daily.start'|'profession.daily.finish'}>;
type Selection={profession:ProfessionId;experience:number};
type Attempt={id:string;day_key:string;profession:ProfessionId;seed:string;version:1;started_at:Date;awarded_xp:number|null};

async function clock(client:PoolClient){
 const row=(await client.query(`SELECT to_regclass('mare_game.profession_daily_attempts') attempts,
  to_regclass('mare_game.profession_daily_claims') claims,floor(extract(epoch FROM clock_timestamp())*1000)::bigint now`)).rows[0];
 return {available:Boolean(row.attempts&&row.claims),now:Number(row.now)};
}
async function viewAt(client:PoolClient,id:string,profession:ProfessionId|null,now:number,enabled:boolean):Promise<ProfessionDailySnapshot>{
 const period=calendar(now);
 const row=enabled&&profession?(await client.query<Attempt>(`SELECT a.id,a.day_key::text,a.profession,a.seed,a.version,a.started_at,c.awarded_xp
  FROM mare_game.profession_daily_attempts a LEFT JOIN mare_game.profession_daily_claims c USING(character_id,day_key)
  WHERE a.character_id=$1 AND a.day_key=$2 AND a.profession=$3`,[id,period.dayKey,profession])).rows[0]:undefined;
 return professionDailySnapshotSchema.parse({
  available:enabled&&profession!==null,dayKey:period.dayKey,serverNow:now,nextResetAt:period.nextResetAt,rewardXp,
  completed:row?.awarded_xp!==null&&row?.awarded_xp!==undefined,awardedXp:row?.awarded_xp??0,
  attempt:row?{id:row.id,seed:Number(row.seed),startedAt:row.started_at.getTime(),version:row.version}:null,
 });
}
export async function readProfessionDaily(client:PoolClient,id:string,profession:ProfessionId|null){
 const current=await clock(client);
 return viewAt(client,id,profession,current.now,current.available);
}
async function advanceVersion(client:PoolClient,id:string,state:CharacterState){
 if(state.version>=Number.MAX_SAFE_INTEGER)throw new AuthFault(503,'state_version_exhausted');
 const changed=await client.query('UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=$1 AND state_version=$2 RETURNING id',[id,state.version]);
 if(!changed.rowCount)throw new AuthFault(409,'state_version_conflict');
}

// The authenticated command transaction owns the character lock. Lock the
// profession too so daily work and weekly credits share the lifetime XP cap.
export async function executeProfessionDaily(client:PoolClient,id:string,input:Command,state:CharacterState){
 const current=await clock(client);
 if(!current.available)throw new AuthFault(503,'profession_daily_unavailable');
 const selected=(await client.query<Selection>('SELECT profession,experience FROM mare_game.character_professions WHERE character_id=$1 FOR UPDATE',[id])).rows[0];
 if(!selected)throw new AuthFault(409,'profession_required');
 // A weekly credit may have held the profession lock across midnight. Capture
 // the day after that wait; requests cannot carry a date or a client clock.
 current.now=Number((await client.query('SELECT floor(extract(epoch FROM clock_timestamp())*1000)::bigint now')).rows[0].now);
 const period=calendar(current.now);
 if(input.action==='profession.daily.start'){
  const existing=(await client.query<Attempt>('SELECT id,profession FROM mare_game.profession_daily_attempts WHERE character_id=$1 AND day_key=$2',[id,period.dayKey])).rows[0];
  if(existing&&existing.profession!==selected.profession)throw new AuthFault(409,'profession_daily_invalid');
  if(!existing){
   const inserted=await client.query(`INSERT INTO mare_game.profession_daily_attempts(character_id,day_key,id,profession,seed,version,request_id,started_at)
    VALUES($1,$2,$3,$4,$5,1,$6,$7) ON CONFLICT(character_id,day_key) DO NOTHING RETURNING id`,
    [id,period.dayKey,randomUUID(),selected.profession,randomInt(0,0x1_0000_0000),input.requestId,new Date(current.now)]);
   if(inserted.rowCount)await advanceVersion(client,id,state);
  }
  return viewAt(client,id,selected.profession,current.now,true);
 }

 const attempt=(await client.query<Attempt>(`SELECT id,day_key::text,profession,seed,version,started_at FROM mare_game.profession_daily_attempts
  WHERE character_id=$1 AND id=$2`,[id,input.payload.attemptId])).rows[0];
 if(!attempt||attempt.profession!==selected.profession)throw new AuthFault(409,'profession_daily_invalid');
 if(attempt.day_key!==period.dayKey)throw new AuthFault(409,'profession_daily_expired');
 if(attempt.version!==1)throw new AuthFault(503,'profession_daily_unavailable');
 const rules=require('../../../../profession-daily-rules.js');
 const proof=rules.verifySolution(selected.profession,Number(attempt.seed),input.payload.actions);
 if(!proof.valid)throw new AuthFault(400,'profession_daily_invalid');
 if(!proof.completed)throw new AuthFault(409,'profession_daily_incomplete');
 // Repeated valid proofs acknowledge the recorded completion. Only the first
 // insert can award XP, including the zero-XP completion at profession level ten.
 const awardedXp=Math.max(0,Math.min(rewardXp,maxExperience-selected.experience));
 const claimed=await client.query(`INSERT INTO mare_game.profession_daily_claims(character_id,day_key,attempt_id,profession,request_id,awarded_xp,score,actions,claimed_at)
  VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT(character_id,day_key) DO NOTHING RETURNING character_id`,
  [id,period.dayKey,attempt.id,selected.profession,input.requestId,awardedXp,proof.score,JSON.stringify(input.payload.actions),new Date(current.now)]);
 if(claimed.rowCount){
  if(awardedXp>0)await client.query('UPDATE mare_game.character_professions SET experience=experience+$2 WHERE character_id=$1',[id,awardedXp]);
  await advanceVersion(client,id,state);
 }
 return viewAt(client,id,selected.profession,current.now,true);
}
