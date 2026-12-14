import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import pg from 'pg';
import {characterCommandSchema} from '@mare/shared';
import {AuthService} from '../../apps/game-server/src/auth/service.js';
import {authDatabase} from './auth-support.mjs';
import {applyMigrations} from '../../apps/game-server/src/db/migrations.js';

const require=createRequire(import.meta.url);
function solve(profession:string,seed:number,version:1|2=2):object[]{
 const c=require('../../profession-daily-rules.js').createChallenge(profession,seed,version);
 if(profession==='doctor')return c.rounds.flatMap((r:any)=>[
  ...r.needs.map((item:string,slot:number)=>({type:'place',slot,item})),{type:'seal'},
 ]);
 if(profession==='command')return c.rounds.flatMap((r:any)=>[
  ...r.lanes.map((lane:any)=>({type:'order',unit:lane.id,order:version===1?
   ({open:'advance',incoming:'protect',overrun:'retreat'} as Record<string,string>)[lane.threat]:
   lane.enemies+lane.reinforcements>lane.allies+lane.cover?'retreat':lane.cargo&&lane.enemies+lane.reinforcements>0?'protect':'advance'})),{type:'execute'},
 ]);
 if(profession==='cook')return c.rounds.flatMap((r:any)=>[
  ...r.ingredients.map((item:string)=>({type:'ingredient',item})),{type:'cook',heat:Math.floor((r.heat.min+r.heat.max)/2)},{type:'serve'},
 ]);
 if(profession==='carpenter')return c.slots.map((slot:any)=>{
  for(const piece of c.pieces)for(let rotation=0;rotation<4;rotation++){
   let cells=piece.cells.map(([x,y]:[number,number])=>[x,y]) as [number,number][];
   for(let i=0;i<rotation;i++)cells=cells.map(([x,y])=>[-y,x]);
   const minX=Math.min(...cells.map(([x])=>x)),minY=Math.min(...cells.map(([,y])=>y));
   cells=cells.map(([x,y]):[number,number]=>[x-minX,y-minY]).sort(([ax,ay],[bx,by])=>ay-by||ax-bx);
   if(JSON.stringify(cells)===JSON.stringify(slot.cells))return {type:'fit',slot:slot.id,piece:piece.id,rotation};
  }
  assert.fail('Every visible hull opening needs a matching piece.');
 });
 const queue=[{at:c.start as number,next:0,cost:0,path:[] as number[]}],seen=new Map<string,number>();
 const directions:Record<string,[number,number]>={north:[0,-1],east:[1,0],south:[0,1],west:[-1,0]};
 while(queue.length){
  queue.sort((a,b)=>a.cost-b.cost);
  const item=queue.shift()!,key=item.at+':'+item.next;
  if(seen.has(key)&&seen.get(key)!<=item.cost)continue;
  seen.set(key,item.cost);
  if(item.at===c.goal&&item.next===c.checkpoints.length)return [...item.path.map(cell=>({type:'sail',cell})),{type:'confirm'}];
  const from=c.cells[item.at];
  for(const [dx,dy] of Object.values(directions)){
   const x=from.x+dx,y=from.y+dy;if(x<0||x>=c.width||y<0||y>=c.height)continue;
   const next=c.cells[y*c.width+x];if(next.kind==='storm')continue;
   const flow=directions[next.direction],cost=item.cost+(flow&&flow[0]===-dx&&flow[1]===-dy?2:1);
   if(cost>c.budget)continue;
   queue.push({at:next.id,next:item.next+(next.id===c.checkpoints[item.next]?1:0),cost,path:[...item.path,next.id]});
  }
 }
 assert.fail('A navigable route must exist in the generated chart.');
}

let actorSequence=0;
async function actor(service:AuthService,profession?:string){
 const login=await service.login(randomUUID()+'@example.invalid','fixture');
 const character=await service.createCharacter(login.token,{name:'Ofício do Teste '+(++actorSequence),classId:'sword',factionId:'pirate'});
 const lease=await service.acquireControl(login.token,character.id);
 const state=()=>service.characterState(login.token,character.id);
 const input=async(action:string,payload:object={})=>characterCommandSchema.parse({
  action,payload,requestId:randomUUID(),expectedVersion:(await state()).version,
  control:{epoch:lease.epoch,token:lease.token},
 });
 const send=(command:ReturnType<typeof characterCommandSchema.parse>)=>service.command(login.token,character.id,command);
 const act=async(action:string,payload:object={})=>send(await input(action,payload));
 const read=()=>service.crewState(login.token,character.id,'').then(result=>result.profession!);
 await act('items.initialize');
 if(profession)await act('crew.profession',{profession});
 return {id:character.id,login,state,input,send,act,read};
}

async function perform(a:Awaited<ReturnType<typeof actor>>,attemptId:string,actions:object[],sequence=0){
 assert(actions.length>0);
 let receipt=await a.act('profession.daily.step',{attemptId,sequence,action:actions[0]});
 for(let index=1;index<actions.length;index++)receipt=await a.act('profession.daily.step',{attemptId,sequence:sequence+index,action:actions[index]});
 return receipt;
}

test('daily work requires the chosen profession and reads never create a reward',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service),before=await a.state();
 assert.equal((await a.read()).daily?.available,false);
 await assert.rejects(a.act('profession.daily.start'),{code:'profession_required'});
 await assert.rejects(a.act('profession.daily.finish',{attemptId:randomUUID(),actions:[{type:'seal'}]}),{code:'profession_required'});
 await a.act('crew.profession',{profession:'doctor'});
 const chosen=await a.read();
 assert.equal(chosen.daily.available,true);
 assert.equal(chosen.daily.completed,false);
 assert.equal(chosen.daily.awardedXp,0);
 assert.equal(chosen.daily.rewardXp,50);
 assert.equal(chosen.daily.attempt,null);
 assert.equal(chosen.experience,0);
 assert.equal((await a.state()).experience,before.experience);
 assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.profession_daily_attempts')).rows[0].n,0);
 assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.profession_daily_claims')).rows[0].n,0);
}));

test('each chosen profession auto-credits 50 XP for perfect persisted work without consuming the weekly quota',()=>authDatabase(async({service,pool})=>{
 for(const profession of ['doctor','command','cook','carpenter','navigator']){
  const a=await actor(service,profession),week=(await a.read()).week!;
  await pool.query('UPDATE mare_game.character_professions SET experience=1000 WHERE character_id=$1',[a.id]);
  await pool.query("INSERT INTO mare_game.profession_xp(character_id,week_start,objective,amount) VALUES($1,$2,'hunt',1000)",[a.id,week.startAt.slice(0,10)]);
  const start=await a.act('profession.daily.start'),attempt=start.professionDaily?.attempt;
  assert(attempt);
  const before=await a.state(),actions=solve(profession,attempt.seed);
  const receipt=await perform(a,attempt.id,actions);
  assert.equal(receipt.professionDaily?.completed,true,profession);
  assert.equal(receipt.professionDaily.awardedXp,50,profession);
  assert.equal(receipt.professionDaily.score,100,profession);
  assert.equal(receipt.professionDaily.earnedXp,50,profession);
  assert.equal(receipt.professionDaily.outcome,'complete',profession);
  assert.equal(receipt.professionDaily.capped,false,profession);
  assert.deepEqual(receipt.professionDaily.attempt?.actions,actions,profession);
  const after=await a.read();
  assert.equal(after.experience,1050,profession);
  assert.equal(after.week?.earnedXp,1000,profession);
  assert.equal(after.week?.limit,1000,profession);
  assert.equal(receipt.state.experience,before.experience,'combat experience is unaffected');
  assert.equal(receipt.state.gold,before.gold);
  assert.equal(receipt.state.version,before.version+actions.length);
 }
 assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.profession_daily_claims')).rows[0].n,5);
 assert.deepEqual(await applyMigrations(pool),[]);
}));

test('concurrent retries and the same terminal decision cannot grant a second daily reward',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service,'doctor'),start=await a.act('profession.daily.start'),attempt=start.professionDaily!.attempt!;
 const actions=solve('doctor',attempt.seed);
 await perform(a,attempt.id,actions.slice(0,-1));
 const payload={attemptId:attempt.id,sequence:actions.length-1,action:actions.at(-1)!};
 const input=await a.input('profession.daily.step',payload);
 const [one,two]=await Promise.all([a.send(input),a.send(input)]);
 assert.deepEqual(one,two);
 assert.equal(one.professionDaily?.awardedXp,50);
 const repeated=await a.act('profession.daily.step',payload);
 assert.equal(repeated.professionDaily?.completed,true);
 assert.equal(repeated.state.version,one.state.version);
 const finishAgain=await a.act('profession.daily.finish',{attemptId:attempt.id});
 assert.equal(finishAgain.state.version,one.state.version);
 await assert.rejects(a.act('profession.daily.step',{attemptId:attempt.id,sequence:actions.length,action:{type:'seal'}}),{code:'profession_daily_finished'});
 assert.equal((await a.read()).experience,50);
 assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.profession_daily_claims WHERE character_id=$1',[a.id])).rows[0].n,1);
 const startAgain=await a.act('profession.daily.start');
 assert.equal(startAgain.professionDaily?.completed,true);
 assert.deepEqual(startAgain.professionDaily?.attempt,one.professionDaily?.attempt);
}));

test('server rejects foreign attempts, mismatched professions, invalid actions and invented full client proofs',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service,'doctor'),b=await actor(service,'cook');
 const aa=(await a.act('profession.daily.start')).professionDaily!.attempt!;
 const bb=(await b.act('profession.daily.start')).professionDaily!.attempt!;
 const full=solve('doctor',aa.seed);
 for(const action of [{type:'serve'},{type:'place',slot:0,item:'unknown'}]){
  await assert.rejects(a.act('profession.daily.step',{attemptId:aa.id,sequence:0,action}),{code:'profession_daily_invalid'});
 }
 await assert.rejects(a.act('profession.daily.finish',{attemptId:aa.id,actions:full}),{code:'profession_daily_conflict'});
 await assert.rejects(a.act('profession.daily.finish',{attemptId:bb.id,actions:solve('cook',bb.seed)}),{code:'profession_daily_invalid'});
 await assert.rejects(service.command(b.login.token,a.id,await b.input('profession.daily.start')),{code:'character_not_found'});
 await pool.query("UPDATE mare_game.profession_daily_attempts SET profession='cook' WHERE id=$1",[aa.id]);
 await assert.rejects(a.act('profession.daily.finish',{attemptId:aa.id,actions:full}),{code:'profession_daily_invalid'});
 assert.equal((await a.read()).experience,0);
 assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.profession_daily_claims')).rows[0].n,0);
}));

test('Brasília expiry preserves partial work and settles its original day exactly once on the next command',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service,'doctor'),start=await a.act('profession.daily.start'),attempt=start.professionDaily!.attempt!;
 assert.equal(new Date(start.professionDaily!.nextResetAt).toISOString().slice(11),'03:00:00.000Z');
 const {calendar}=require('../../daily-login-system.js');
 assert.equal(calendar(Date.parse('2026-12-08T02:59:59.999Z')).dayKey,'2026-12-07');
 assert.equal(calendar(Date.parse('2026-12-08T03:00:00.000Z')).dayKey,'2026-12-08');
 await perform(a,attempt.id,solve('doctor',attempt.seed).slice(0,4));
 assert.equal((await a.read()).daily.score,33);
 await pool.query("UPDATE mare_game.profession_daily_attempts SET day_key=day_key-1,started_at=started_at-interval '1 day' WHERE id=$1",[attempt.id]);
 await assert.rejects(a.act('profession.daily.step',{attemptId:attempt.id,sequence:4,action:{type:'seal'}}),{code:'profession_daily_expired'});
 const today=(await a.read()).daily;
 assert.equal(today.completed,false);assert.equal(today.attempt,null);
 assert.equal((await a.read()).experience,0,'GET does not settle expired attempts');
 assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.profession_daily_claims')).rows[0].n,0);
 const replacement=(await a.act('profession.daily.start')).professionDaily!.attempt!;
 assert.notEqual(replacement.id,attempt.id);
 assert.equal((await a.read()).experience,16);
 const old=(await pool.query('SELECT day_key::text,score,awarded_xp,outcome,jsonb_array_length(actions) revision FROM mare_game.profession_daily_claims WHERE attempt_id=$1',[attempt.id])).rows[0];
 assert.deepEqual(old,{day_key:calendar(Date.parse(start.professionDaily!.dayKey+'T12:00:00Z')-86400000).dayKey,score:33,awarded_xp:16,outcome:'expired',revision:4});
 const finish=await perform(a,replacement.id,solve('doctor',replacement.seed));
 assert.equal(finish.professionDaily?.completed,true);assert.equal((await a.read()).experience,66);
 await a.act('profession.daily.finish',{attemptId:attempt.id});
 await a.act('profession.daily.start');
 assert.equal((await a.read()).experience,66);
 assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.profession_daily_attempts WHERE character_id=$1',[a.id])).rows[0].n,2);
}));

test('professional level ten clips partial XP and keeps a zero-XP terminal receipt',()=>authDatabase(async({service,pool})=>{
 for(const [experience,award] of [[10790,10],[10800,0]]){
  const a=await actor(service,'doctor');
  await pool.query('UPDATE mare_game.character_professions SET experience=$2 WHERE character_id=$1',[a.id,experience]);
  const attempt=(await a.act('profession.daily.start')).professionDaily!.attempt!;
  await perform(a,attempt.id,solve('doctor',attempt.seed).slice(0,4));
  const payload={attemptId:attempt.id};
  const finish=await a.act('profession.daily.finish',payload);
  assert.equal(finish.professionDaily?.rewardXp,50);
  assert.equal(finish.professionDaily?.awardedXp,award);
  assert.equal(finish.professionDaily?.earnedXp,16);
  assert.equal(finish.professionDaily?.score,33);
  assert.equal(finish.professionDaily?.capped,true);
  assert.equal(finish.professionDaily?.outcome,'abandoned');
  assert.equal(finish.professionDaily?.completed,true);
  assert.equal((await a.read()).experience,10800);
  assert.equal((await a.read()).level,10);
  await a.act('profession.daily.finish',payload);
  assert.equal((await a.read()).experience,10800);
 }
}));

test('command receipt failure rolls back the final decision, XP and completion receipt together',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service,'doctor'),attempt=(await a.act('profession.daily.start')).professionDaily!.attempt!;
 const actions=solve('doctor',attempt.seed);
 await perform(a,attempt.id,actions.slice(0,-1));
 const input=await a.input('profession.daily.step',{attemptId:attempt.id,sequence:actions.length-1,action:actions.at(-1)!}),before=await a.state();
 await pool.query('ALTER TABLE mare_game.character_commands ADD CONSTRAINT reject_profession_daily_receipt CHECK(false) NOT VALID');
 await assert.rejects(a.send(input),{code:'23514'});
 await pool.query('ALTER TABLE mare_game.character_commands DROP CONSTRAINT reject_profession_daily_receipt');
 const rolledBack=await a.read();
 assert.equal(rolledBack.experience,0);assert.equal(rolledBack.daily.completed,false);
 assert.equal(rolledBack.daily.attempt?.revision,actions.length-1);
 assert.deepEqual(await a.state(),before);
 assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.profession_daily_claims')).rows[0].n,0);
 const retried=await a.send(input);assert.equal(retried.professionDaily?.completed,true);
 assert.equal((await a.read()).experience,50);
}));

test('a missing migration disables daily work without breaking the existing profession',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service,'doctor');
 await pool.query('ALTER TABLE mare_game.profession_daily_decisions RENAME TO fixture_missing_daily_decisions');
 const view=await a.read();
 assert.equal(view.profession,'doctor');assert(view.week);
 assert.equal(view.daily.available,false);assert.equal(view.daily.completed,false);
 assert.equal(view.daily.attempt,null);assert.equal(view.daily.awardedXp,0);
 await assert.rejects(a.act('profession.daily.start'),{code:'profession_daily_unavailable'});
 await pool.query('ALTER TABLE mare_game.fixture_missing_daily_decisions RENAME TO profession_daily_decisions');
 await pool.query('ALTER TABLE mare_game.profession_daily_claims RENAME COLUMN outcome TO fixture_missing_outcome');
 assert.equal((await a.read()).daily.available,false,'a partially applied migration must not break profession reads');
 await assert.rejects(a.act('profession.daily.start'),{code:'profession_daily_unavailable'});
}));

test('runtime grants permit work and settlement but cannot rewrite attempts, decisions or claims',()=>authDatabase(async(f)=>{
 const role='professiondaily_'+randomUUID().replaceAll('-',''),password=randomUUID().replaceAll('-','');let runtime:pg.Pool|undefined;
 await f.pool.query(`CREATE ROLE "${role}" LOGIN PASSWORD '${password}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS`);
 try{
  await f.pool.query((await readFile(new URL('../../infra/postgres/grant-auth.sql',import.meta.url),'utf8')).replaceAll('mare_runtime',`"${role}"`));
  const url=new URL(f.pool.options.connectionString!);url.username=role;url.password=password;
  runtime=new pg.Pool({connectionString:url.toString(),max:2});
  const service=new AuthService({pool:runtime,provider:f.provider,vault:f.vault,policy:{absoluteMs:3600000,idleMs:300000,recheckMs:60000},origin:'https://localhost:9443'});
  const a=await actor(service,'doctor');
  assert.equal((await service.onlineState(a.login.token,a.id)).state.version,(await a.state()).version);
  const attempt=(await a.act('profession.daily.start')).professionDaily!.attempt!;
  await perform(a,attempt.id,solve('doctor',attempt.seed));
  for(const table of ['profession_daily_attempts','profession_daily_decisions','profession_daily_claims']){
   await assert.rejects(runtime.query(`DELETE FROM mare_game.${table} WHERE character_id=$1`,[a.id]),{code:'42501'});
   await assert.rejects(runtime.query(`UPDATE mare_game.${table} SET day_key=day_key+1 WHERE character_id=$1`,[a.id]),{code:'42501'});
  }
  assert.equal((await a.read()).experience,50);assert.equal((await a.read()).daily.completed,true);
 }finally{await runtime?.end();await f.pool.query(`DROP OWNED BY "${role}"`);await f.pool.query(`DROP ROLE "${role}"`);}
}));

test('daily start issues one persistent server attempt and repeats the same seed after reconnect',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service,'navigator'),before=await a.state();
 const one=await a.act('profession.daily.start');
 assert(one.professionDaily?.attempt);
 const attempt=one.professionDaily.attempt;
 assert(Number.isInteger(attempt.seed)&&attempt.seed>=0&&attempt.seed<=0xffffffff);
 assert.equal(attempt.version,2);
 assert.deepEqual(attempt.actions,[]);assert.equal(attempt.revision,0);
 const two=await a.act('profession.daily.start');
 assert.deepEqual(two.professionDaily?.attempt,attempt);
 assert.deepEqual((await a.read()).daily.attempt,attempt);
 assert.equal(one.state.version,before.version+1);
 assert.equal(two.state.version,one.state.version);
 assert.equal((await a.read()).experience,0);
 assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.profession_daily_attempts WHERE character_id=$1',[a.id])).rows[0].n,1);
}));

test('persisted decisions survive reconnect and reject rewritten, missing or out-of-order steps',()=>authDatabase(async({service})=>{
 const a=await actor(service,'doctor');
 const first=(await a.act('profession.daily.start')).professionDaily!;
 const attempt=first.attempt!;
 assert.deepEqual(attempt.actions,[],'starting the sole attempt must expose its persisted action log');
 assert.equal(attempt.revision,0);
 const action={type:'place',slot:0,item:'bandage'};
 let receipt:any;
 await assert.doesNotReject(async()=>{receipt=await a.act('profession.daily.step',{attemptId:attempt.id,sequence:0,action});},'a valid decision must be persisted by the server');
 assert.deepEqual(receipt.professionDaily?.attempt?.actions,[action]);
 assert.equal(receipt.professionDaily?.attempt?.revision,1);
 assert.deepEqual((await a.read()).daily.attempt?.actions,[action]);
 const retry=await a.act('profession.daily.step',{attemptId:attempt.id,sequence:0,action:{item:'bandage',slot:0,type:'place'}});
 assert.equal(retry.state.version,receipt.state.version,'JSON property order must not turn an identical retry into a conflict');
 const restarted=await a.act('profession.daily.start');
 assert.deepEqual(restarted.professionDaily?.attempt?.actions,[action]);
 for(const payload of [
  {attemptId:attempt.id,sequence:0,action:{type:'place',slot:0,item:'manual'}},
  {attemptId:attempt.id,sequence:2,action:{type:'seal'}},
 ])await assert.rejects(a.act('profession.daily.step',payload),{code:'profession_daily_conflict'});
 await assert.rejects(a.act('profession.daily.finish',{attemptId:attempt.id,actions:solve('doctor',attempt.seed)}),{code:'profession_daily_conflict'});
 assert.deepEqual((await a.read()).daily.attempt?.actions,[action]);
 assert.equal((await a.read()).experience,0);
}));

test('abandoning an untouched attempt consumes the only attempt even with zero XP',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service,'doctor'),attempt=(await a.act('profession.daily.start')).professionDaily!.attempt!;
 const finished=await a.act('profession.daily.finish',{attemptId:attempt.id});
 assert.equal(finished.professionDaily?.completed,true);
 assert.equal(finished.professionDaily.outcome,'abandoned');
 assert.equal(finished.professionDaily.score,0);
 assert.equal(finished.professionDaily.awardedXp,0);
 assert.equal(finished.professionDaily.earnedXp,0);
 assert.equal(finished.professionDaily.capped,false);
 const restart=await a.act('profession.daily.start');
 assert.deepEqual(restart.professionDaily?.attempt,attempt);
 assert.equal(restart.professionDaily?.completed,true);
 assert.equal(restart.state.version,finished.state.version);
 await assert.rejects(a.act('profession.daily.step',{attemptId:attempt.id,sequence:0,action:{type:'seal'}}),{code:'profession_daily_finished'});
 assert.equal((await a.read()).experience,0);
 assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.profession_daily_claims WHERE character_id=$1',[a.id])).rows[0].n,1);
}));

test('failed work automatically pays only the completed fraction and cannot restart',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service,'doctor'),attempt=(await a.act('profession.daily.start')).professionDaily!.attempt!;
 const partial=await perform(a,attempt.id,solve('doctor',attempt.seed).slice(0,4));
 assert.equal(partial.professionDaily?.score,33);
 assert.equal(partial.professionDaily?.earnedXp,16);
 assert.equal(partial.professionDaily?.awardedXp,0);
 assert.equal(partial.professionDaily?.completed,false);
 assert.equal((await a.read()).experience,0,'partial XP is not credited before settlement');
 const failed=await perform(a,attempt.id,[{type:'seal'},{type:'seal'}],4);
 assert.equal(failed.professionDaily?.completed,true);
 assert.equal(failed.professionDaily.outcome,'failed');
 assert.equal(failed.professionDaily.score,33);
 assert.equal(failed.professionDaily.awardedXp,16);
 assert.equal((await a.read()).experience,16);
 const startAgain=await a.act('profession.daily.start');
 assert.equal(startAgain.professionDaily?.outcome,'failed');
 assert.equal(startAgain.professionDaily?.attempt?.revision,6);
 await assert.rejects(a.act('profession.daily.step',{attemptId:attempt.id,sequence:6,action:{type:'seal'}}),{code:'profession_daily_finished'});
 await a.act('profession.daily.finish',{attemptId:attempt.id});
 assert.equal((await a.read()).experience,16);
 const stored=(await pool.query('SELECT score,awarded_xp,outcome FROM mare_game.profession_daily_claims WHERE attempt_id=$1',[attempt.id])).rows[0];
 assert.deepEqual(stored,{score:33,awarded_xp:16,outcome:'failed'});
}));

test('prepared cooking work earns its partial XP when explicitly abandoned',()=>authDatabase(async({service})=>{
 const a=await actor(service,'cook'),attempt=(await a.act('profession.daily.start')).professionDaily!.attempt!;
 await perform(a,attempt.id,solve('cook',attempt.seed).slice(0,4));
 const finished=await a.act('profession.daily.finish',{attemptId:attempt.id});
 assert.equal(finished.professionDaily?.outcome,'abandoned');
 assert.equal(finished.professionDaily?.score,30);
 assert.equal(finished.professionDaily?.awardedXp,15);
 assert.equal((await a.read()).experience,15);
 await a.act('profession.daily.finish',{attemptId:attempt.id});
 assert.equal((await a.read()).experience,15);
}));

test('an existing v1 attempt keeps its original replay and reward while preserving any saved prefix',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service,'doctor'),attempt=(await a.act('profession.daily.start')).professionDaily!.attempt!;
 await pool.query('UPDATE mare_game.profession_daily_attempts SET version=1,seed=0 WHERE id=$1',[attempt.id]);
 const full=solve('doctor',0,1),wrong={type:'place',slot:0,item:'herbs'};
 await a.act('profession.daily.step',{attemptId:attempt.id,sequence:0,action:wrong});
 assert.equal((await a.read()).daily.attempt?.version,1);
 await assert.rejects(a.act('profession.daily.finish',{attemptId:attempt.id,actions:full}),{code:'profession_daily_conflict'});
 await assert.rejects(a.act('profession.daily.finish',{attemptId:attempt.id,actions:[wrong,...full.slice(0,-1)]}),{code:'profession_daily_incomplete'});
 const finished=await a.act('profession.daily.finish',{attemptId:attempt.id,actions:[wrong,...full]});
 assert.equal(finished.professionDaily?.outcome,'complete');
 assert.equal(finished.professionDaily?.score,95);
 assert.equal(finished.professionDaily?.earnedXp,50);
 assert.equal(finished.professionDaily?.awardedXp,50);
 assert.deepEqual(finished.professionDaily?.attempt?.actions,[wrong,...full]);
 assert.equal((await a.read()).experience,50);
 await a.act('profession.daily.finish',{attemptId:attempt.id,actions:[wrong,...full]});
 assert.equal((await a.read()).experience,50);
 await assert.rejects(a.act('profession.daily.finish',{attemptId:attempt.id,actions:[wrong,...full,{type:'seal'}]}),{code:'profession_daily_conflict'});
 const upgrade=await readFile(new URL('../../apps/game-server/migrations/0132_profession_daily_single_attempt.sql',import.meta.url),'utf8');
 await pool.query(upgrade);
 await pool.query(upgrade);
 assert.deepEqual((await a.read()).daily.attempt,finished.professionDaily?.attempt,'idempotent migration preserves old proofs');
 assert.equal((await a.read()).experience,50);
}));

test('an empty legacy attempt expires without converting the old starting score into XP',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service,'doctor'),attempt=(await a.act('profession.daily.start')).professionDaily!.attempt!;
 await pool.query("UPDATE mare_game.profession_daily_attempts SET version=1,day_key=day_key-1,started_at=started_at-interval '1 day' WHERE id=$1",[attempt.id]);
 await a.act('profession.daily.finish',{attemptId:attempt.id});
 assert.equal((await a.read()).experience,0);
 const claim=(await pool.query('SELECT outcome,score,awarded_xp,actions FROM mare_game.profession_daily_claims WHERE attempt_id=$1',[attempt.id])).rows[0];
 assert.deepEqual(claim,{outcome:'expired',score:0,awarded_xp:0,actions:[]});
 const next=(await a.act('profession.daily.start')).professionDaily!.attempt!;
 assert.equal(next.version,2);assert.notEqual(next.id,attempt.id);
 assert.equal((await a.read()).experience,0);
}));

test('one command settles several expired days while enforcing the shared lifetime XP cap',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service,'doctor'),first=(await a.act('profession.daily.start')).professionDaily!.attempt!;
 await perform(a,first.id,solve('doctor',first.seed).slice(0,4));
 await pool.query("UPDATE mare_game.profession_daily_attempts SET day_key=day_key-2,started_at=started_at-interval '2 days' WHERE id=$1",[first.id]);
 // Restore two historical, unclaimed logs to exercise recovery in one command.
 // Each fixture row still references a real authenticated command receipt.
 const secondId=randomUUID(),begin=await a.input('state.sync');await a.send(begin);
 await pool.query(`INSERT INTO mare_game.profession_daily_attempts(character_id,day_key,id,profession,seed,version,request_id,started_at)
  SELECT character_id,day_key+1,$2,profession,seed,version,$3,started_at+interval '1 day'
  FROM mare_game.profession_daily_attempts WHERE id=$1`,[first.id,secondId,begin.requestId]);
 for(let sequence=0;sequence<4;sequence++){
  const receipt=await a.input('state.sync');await a.send(receipt);
  await pool.query(`INSERT INTO mare_game.profession_daily_decisions(character_id,day_key,attempt_id,profession,sequence,action,request_id,created_at)
   SELECT character_id,day_key+1,$2,profession,sequence,action,$3,created_at+interval '1 day'
   FROM mare_game.profession_daily_decisions WHERE attempt_id=$1 AND sequence=$4`,[first.id,secondId,receipt.requestId,sequence]);
 }
 await pool.query('UPDATE mare_game.character_professions SET experience=10774 WHERE character_id=$1',[a.id]);
 const before=await a.state(),input=await a.input('profession.daily.start'),started=await a.send(input);
 assert.equal(started.state.version,before.version+1);
 assert.equal(started.professionDaily?.attempt?.version,2);
 assert.equal(started.professionDaily?.completed,false);
 assert.equal((await a.read()).experience,10800);
 const claims=(await pool.query('SELECT attempt_id,score,awarded_xp,outcome,request_id FROM mare_game.profession_daily_claims WHERE character_id=$1 ORDER BY day_key',[a.id])).rows;
 assert.deepEqual(claims,[
  {attempt_id:first.id,score:33,awarded_xp:16,outcome:'expired',request_id:input.requestId},
  {attempt_id:secondId,score:33,awarded_xp:10,outcome:'expired',request_id:input.requestId},
 ]);
 await a.act('profession.daily.start');
 assert.equal((await a.read()).experience,10800);
 assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.profession_daily_claims WHERE character_id=$1',[a.id])).rows[0].n,2);
}));
