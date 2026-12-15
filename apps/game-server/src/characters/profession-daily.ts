import {randomInt,randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {isDeepStrictEqual} from 'node:util';
import type {PoolClient} from 'pg';
import {professionDailySnapshotSchema,type CharacterCommand,type CharacterState,type ProfessionDailyAction,type ProfessionDailySnapshot} from '@mare/shared';
import {AuthFault} from '../auth/errors.js';
import {professionRules,type ProfessionId} from './crew-profession-rules.js';

const require=createRequire(import.meta.url),calendar=require('../../../../daily-login-system.js').calendar as
 (now:number)=>{dayKey:string;nextResetAt:number};
const rewardXp=50 as const,maxExperience=professionRules.xp[professionRules.xp.length-1]!;
type Command=Extract<CharacterCommand,{action:'profession.daily.start'|'profession.daily.step'|'profession.daily.finish'}>;
type Outcome=NonNullable<ProfessionDailySnapshot['outcome']>;
type Selection={profession:ProfessionId;experience:number};
type RuleState={version:number;phase:Outcome;actions:number;score?:number;validAction?:boolean};
type Proof={valid:boolean;completed:boolean;finished?:boolean;score:number;state:RuleState};
type Rules={
 createChallenge:(profession:ProfessionId,seed:number,version:1|2)=>unknown;
 verifySolution:(profession:ProfessionId,seed:number,actions:ProfessionDailyAction[],version:1|2)=>Proof;
 finalizeState:(challenge:unknown,state:RuleState,reason:'abandoned'|'expired')=>RuleState;
 scoreOf:(state:RuleState)=>number;
};
const rules=require('../../../../profession-daily-rules.js') as Rules;
type Attempt={
 id:string;day_key:string;profession:ProfessionId;seed:string;version:1|2;started_at:Date;
 awarded_xp:number|null;score:number|null;outcome:Exclude<Outcome,'playing'>|null;claimed_actions:ProfessionDailyAction[]|null;
};
const attemptSelect=`SELECT a.id,a.day_key::text,a.profession,a.seed,a.version,a.started_at,c.awarded_xp,c.score,c.outcome,c.actions claimed_actions
 FROM mare_game.profession_daily_attempts a LEFT JOIN mare_game.profession_daily_claims c USING(character_id,day_key)`;

async function clock(client:PoolClient){
 const row=(await client.query(`SELECT to_regclass('mare_game.profession_daily_attempts') attempts,
  to_regclass('mare_game.profession_daily_claims') claims,to_regclass('mare_game.profession_daily_decisions') decisions,
  EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid=to_regclass('mare_game.profession_daily_claims') AND attname='outcome' AND NOT attisdropped) upgraded,
  floor(extract(epoch FROM clock_timestamp())*1000)::bigint now`)).rows[0];
 return {available:Boolean(row.attempts&&row.claims&&row.decisions&&row.upgraded),now:Number(row.now)};
}
async function decisions(client:PoolClient,id:string,attempt:Attempt):Promise<ProfessionDailyAction[]>{
 if(attempt.claimed_actions!==null)return attempt.claimed_actions;
 const rows=(await client.query<{sequence:number;action:ProfessionDailyAction}>(
  'SELECT sequence,action FROM mare_game.profession_daily_decisions WHERE character_id=$1 AND attempt_id=$2 ORDER BY sequence',[id,attempt.id])).rows;
 if(rows.some((row,index)=>row.sequence!==index))throw new AuthFault(503,'profession_daily_unavailable');
 return rows.map(row=>row.action);
}
function replay(attempt:Attempt,actions:ProfessionDailyAction[]){
 const proof=rules.verifySolution(attempt.profession,Number(attempt.seed),actions,attempt.version);
 if(!proof.valid)throw new AuthFault(400,'profession_daily_invalid');
 return proof;
}
function earnedXp(attempt:Attempt,score:number,outcome:Outcome|null){
 return attempt.version===1?(outcome==='complete'?rewardXp:0):Math.floor(rewardXp*score/100);
}
async function viewAt(client:PoolClient,id:string,profession:ProfessionId|null,now:number,enabled:boolean):Promise<ProfessionDailySnapshot>{
 const period=calendar(now);
 const row=enabled&&profession?(await client.query<Attempt>(attemptSelect+
  ' WHERE a.character_id=$1 AND a.day_key=$2 AND (a.profession=$3 OR c.attempt_id IS NOT NULL)',[id,period.dayKey,profession])).rows[0]:undefined;
 const actions=row?await decisions(client,id,row):[];
 const proof=row?replay(row,actions):null;
 const completed=row?.awarded_xp!==null&&row?.awarded_xp!==undefined;
 const outcome=row?(completed?row.outcome:proof!.state.phase):null;
 const score=row?(completed?row.score!:rules.scoreOf(proof!.state)):0;
 const earned=row?earnedXp(row,score,outcome):0,awarded=row?.awarded_xp??0;
 return professionDailySnapshotSchema.parse({
  available:enabled&&profession!==null,dayKey:period.dayKey,serverNow:now,nextResetAt:period.nextResetAt,rewardXp,
  completed,awardedXp:awarded,earnedXp:earned,score,outcome,capped:completed&&awarded<earned,
  attempt:row?{id:row.id,seed:Number(row.seed),startedAt:row.started_at.getTime(),version:row.version,actions,revision:actions.length}:null,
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
async function settle(client:PoolClient,id:string,input:Pick<Command,'requestId'>,selected:Selection,attempt:Attempt,actions:ProfessionDailyAction[],outcome:Exclude<Outcome,'playing'>,score:number,now:number){
 const nominal=earnedXp(attempt,score,outcome),awardedXp=Math.max(0,Math.min(nominal,maxExperience-selected.experience));
 const claimed=await client.query(`INSERT INTO mare_game.profession_daily_claims(character_id,day_key,attempt_id,profession,request_id,awarded_xp,score,actions,claimed_at,outcome)
  VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT(character_id,day_key) DO NOTHING RETURNING character_id`,
  [id,attempt.day_key,attempt.id,attempt.profession,input.requestId,awardedXp,score,JSON.stringify(actions),new Date(now),outcome]);
 if(!claimed.rowCount)return false;
 if(awardedXp>0){
  await client.query('UPDATE mare_game.character_professions SET experience=experience+$2 WHERE character_id=$1',[id,awardedXp]);
  selected.experience+=awardedXp;
 }
 return true;
}
async function expirePrevious(client:PoolClient,id:string,input:Pick<Command,'requestId'>,selected:Selection,dayKey:string,now:number){
 const attempts=(await client.query<Attempt>(attemptSelect+
  ' WHERE a.character_id=$1 AND a.profession=$2 AND a.day_key<$3 AND c.attempt_id IS NULL ORDER BY a.day_key',[id,selected.profession,dayKey])).rows;
 let changed=false;
 for(const attempt of attempts){
  const actions=await decisions(client,id,attempt),proof=replay(attempt,actions);
  const state=rules.finalizeState(rules.createChallenge(attempt.profession,Number(attempt.seed),attempt.version),proof.state,'expired');
  if(state.phase==='playing')throw new AuthFault(503,'profession_daily_unavailable');
  if(await settle(client,id,input,selected,attempt,actions,state.phase,rules.scoreOf(state),now))changed=true;
 }
 return changed;
}

// Weekly turnover can precede the daily reset by three hours. Settle the
// outgoing challenge once under its original rules and preserve its daily slot.
export async function finishOutgoingDaily(client:PoolClient,id:string,selected:Selection,requestId:string,now:number){
 const nextDay=calendar(calendar(now).nextResetAt).dayKey;
 await expirePrevious(client,id,{requestId},selected,nextDay,now);
}

// The authenticated command transaction already owns the character lock. The
// profession lock serializes this ledger with weekly credits and its lifetime cap.
export async function executeProfessionDaily(client:PoolClient,id:string,input:Command,state:CharacterState){
 const current=await clock(client);
 if(!current.available)throw new AuthFault(503,'profession_daily_unavailable');
 const selected=(await client.query<Selection>('SELECT profession,experience FROM mare_game.character_professions WHERE character_id=$1 FOR UPDATE',[id])).rows[0];
 if(!selected)throw new AuthFault(409,'profession_required');
 current.now=Number((await client.query('SELECT floor(extract(epoch FROM clock_timestamp())*1000)::bigint now')).rows[0].now);
 const period=calendar(current.now);
 let changed=await expirePrevious(client,id,input,selected,period.dayKey,current.now);
 const finish=async()=>{
  if(changed)await advanceVersion(client,id,state);
  return viewAt(client,id,selected.profession,current.now,true);
 };
 if(input.action==='profession.daily.start'){
  const existing=(await client.query<Attempt>('SELECT id,profession FROM mare_game.profession_daily_attempts WHERE character_id=$1 AND day_key=$2',[id,period.dayKey])).rows[0];
  if(existing&&existing.profession!==selected.profession)throw new AuthFault(409,'profession_daily_invalid');
  if(!existing){
   const inserted=await client.query(`INSERT INTO mare_game.profession_daily_attempts(character_id,day_key,id,profession,seed,version,request_id,started_at)
    VALUES($1,$2,$3,$4,$5,2,$6,$7) ON CONFLICT(character_id,day_key) DO NOTHING RETURNING id`,
    [id,period.dayKey,randomUUID(),selected.profession,randomInt(0,0x1_0000_0000),input.requestId,new Date(current.now)]);
   if(inserted.rowCount)changed=true;
  }
  return finish();
 }
 const attempt=(await client.query<Attempt>(attemptSelect+' WHERE a.character_id=$1 AND a.id=$2',[id,input.payload.attemptId])).rows[0];
 if(!attempt||attempt.profession!==selected.profession)throw new AuthFault(409,'profession_daily_invalid');
 if(attempt.day_key!==period.dayKey){
  // An explicit finish may settle yesterday's saved work, but cannot reopen it.
  if(input.action==='profession.daily.finish'&&attempt.day_key<period.dayKey)return finish();
  throw new AuthFault(409,'profession_daily_expired');
 }
 let actions=await decisions(client,id,attempt);
 if(input.action==='profession.daily.step'){
  const {sequence,action}=input.payload;
  if(sequence<actions.length){
   if(!isDeepStrictEqual(actions[sequence],action))throw new AuthFault(409,'profession_daily_conflict');
   return finish();
  }
  if(sequence!==actions.length)throw new AuthFault(409,'profession_daily_conflict');
  if(attempt.awarded_xp!==null)throw new AuthFault(409,'profession_daily_finished');
  const proof=replay(attempt,[...actions,action]);
  await client.query(`INSERT INTO mare_game.profession_daily_decisions(character_id,day_key,attempt_id,profession,sequence,action,request_id,created_at)
   VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,[id,attempt.day_key,attempt.id,attempt.profession,sequence,JSON.stringify(action),input.requestId,new Date(current.now)]);
  changed=true;actions=[...actions,action];
  if(proof.finished||proof.completed){
   if(proof.state.phase==='playing')throw new AuthFault(503,'profession_daily_unavailable');
   await settle(client,id,input,selected,attempt,actions,proof.state.phase,proof.score,current.now);
  }
  return finish();
 }
 const submitted=input.payload.actions;
 if(attempt.awarded_xp!==null){
  if(submitted&&!isDeepStrictEqual(actions,submitted))throw new AuthFault(409,'profession_daily_conflict');
  return finish();
 }
 if(attempt.version===2&&submitted&&!isDeepStrictEqual(actions,submitted))throw new AuthFault(409,'profession_daily_conflict');
 if(attempt.version===1&&submitted){
  if(actions.some((action,index)=>!isDeepStrictEqual(action,submitted[index])))throw new AuthFault(409,'profession_daily_conflict');
  actions=submitted;
 }
 const proof=replay(attempt,actions);
 // Existing version-one clients may finish the old full proof, but never erase
 // decisions already accepted by an updated client on that attempt.
 if(attempt.version===1&&submitted&&!proof.completed)throw new AuthFault(409,'profession_daily_incomplete');
 const final=rules.finalizeState(rules.createChallenge(attempt.profession,Number(attempt.seed),attempt.version),proof.state,'abandoned');
 if(final.phase==='playing')throw new AuthFault(503,'profession_daily_unavailable');
 if(await settle(client,id,input,selected,attempt,actions,final.phase,rules.scoreOf(final),current.now))changed=true;
 return finish();
}
