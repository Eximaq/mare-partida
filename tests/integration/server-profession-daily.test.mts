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
function solve(profession:string,seed:number):object[]{
 const c=require('../../profession-daily-rules.js').createChallenge(profession,seed);
 if(profession==='doctor')return c.rounds.flatMap((r:any)=>[
  ...r.needs.map((item:string,slot:number)=>({type:'place',slot,item})),{type:'seal'},
 ]);
 if(profession==='command')return c.rounds.flatMap((r:any)=>[
  ...r.lanes.map((lane:any)=>({type:'order',unit:lane.id,order:({open:'advance',incoming:'protect',overrun:'retreat'} as Record<string,string>)[lane.threat]})),{type:'execute'},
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
 const queue=[{at:c.start as number,mask:0,cost:0,path:[] as number[]}],seen=new Map<string,number>();
 const directions:Record<string,[number,number]>={north:[0,-1],east:[1,0],south:[0,1],west:[-1,0]};
 while(queue.length){
  queue.sort((a,b)=>a.cost-b.cost);
  const item=queue.shift()!,key=item.at+':'+item.mask;
  if(seen.has(key)&&seen.get(key)!<=item.cost)continue;
  seen.set(key,item.cost);
  if(item.at===c.goal&&item.mask===3)return [...item.path.map(cell=>({type:'sail',cell})),{type:'confirm'}];
  const from=c.cells[item.at];
  for(const [dx,dy] of Object.values(directions)){
   const x=from.x+dx,y=from.y+dy;if(x<0||x>=c.width||y<0||y>=c.height)continue;
   const next=c.cells[y*c.width+x];if(next.kind==='storm')continue;
   const flow=directions[next.direction],cost=item.cost+(flow&&flow[0]===-dx&&flow[1]===-dy?2:1);
   if(cost>c.budget)continue;
   const index=c.checkpoints.indexOf(next.id),mask=index<0?item.mask:item.mask|(1<<index);
   queue.push({at:next.id,mask,cost,path:[...item.path,next.id]});
  }
 }
 assert.fail('A navigable route must exist in the generated chart.');
}

async function actor(service:AuthService,profession?:string){
 const login=await service.login(randomUUID()+'@example.invalid','fixture');
 const character=await service.createCharacter(login.token,{name:'Ofício do Teste',classId:'sword',factionId:'pirate'});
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

test('each chosen profession earns 50 additional professional XP without consuming the weekly quota',()=>authDatabase(async({service,pool})=>{
 for(const profession of ['doctor','command','cook','carpenter','navigator']){
  const a=await actor(service,profession),week=(await a.read()).week!;
  await pool.query('UPDATE mare_game.character_professions SET experience=1000 WHERE character_id=$1',[a.id]);
  await pool.query("INSERT INTO mare_game.profession_xp(character_id,week_start,objective,amount) VALUES($1,$2,'hunt',1000)",[a.id,week.startAt.slice(0,10)]);
  const start=await a.act('profession.daily.start'),attempt=start.professionDaily?.attempt;
  assert(attempt);
  const before=await a.state(),actions=solve(profession,attempt.seed);
  const receipt=await a.act('profession.daily.finish',{attemptId:attempt.id,actions});
  assert.equal(receipt.professionDaily?.completed,true,profession);
  assert.equal(receipt.professionDaily.awardedXp,50,profession);
  const after=await a.read();
  assert.equal(after.experience,1050,profession);
  assert.equal(after.week?.earnedXp,1000,profession);
  assert.equal(after.week?.limit,1000,profession);
  assert.equal(receipt.state.experience,before.experience,'combat experience is unaffected');
  assert.equal(receipt.state.gold,before.gold);
  assert.equal(receipt.state.version,before.version+1);
 }
 assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.profession_daily_claims')).rows[0].n,5);
 assert.deepEqual(await applyMigrations(pool),[]);
}));

test('concurrent retries and fresh repeated proofs cannot grant a second daily reward',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service,'doctor'),start=await a.act('profession.daily.start'),attempt=start.professionDaily!.attempt!;
 const payload={attemptId:attempt.id,actions:solve('doctor',attempt.seed)};
 const input=await a.input('profession.daily.finish',payload);
 const [one,two]=await Promise.all([a.send(input),a.send(input)]);
 assert.deepEqual(one,two);
 assert.equal(one.professionDaily?.awardedXp,50);
 const repeated=await a.act('profession.daily.finish',payload);
 assert.equal(repeated.professionDaily?.completed,true);
 assert.equal(repeated.state.version,one.state.version);
 assert.equal((await a.read()).experience,50);
 assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.profession_daily_claims WHERE character_id=$1',[a.id])).rows[0].n,1);
 const startAgain=await a.act('profession.daily.start');
 assert.equal(startAgain.professionDaily?.completed,true);
 assert.deepEqual(startAgain.professionDaily?.attempt,attempt);
}));

test('server replay rejects incomplete, foreign, mismatched and invented minigame proofs',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service,'doctor'),b=await actor(service,'cook');
 const aa=(await a.act('profession.daily.start')).professionDaily!.attempt!;
 const bb=(await b.act('profession.daily.start')).professionDaily!.attempt!;
 const full=solve('doctor',aa.seed);
 for(const actions of [[{type:'serve'}],[{type:'place',slot:0,item:'unknown'}]]){
  await assert.rejects(a.act('profession.daily.finish',{attemptId:aa.id,actions}),{code:'profession_daily_invalid'});
 }
 await assert.rejects(a.act('profession.daily.finish',{attemptId:aa.id,actions:full.slice(0,-1)}),{code:'profession_daily_incomplete'});
 await assert.rejects(a.act('profession.daily.finish',{attemptId:bb.id,actions:solve('cook',bb.seed)}),{code:'profession_daily_invalid'});
 await assert.rejects(service.command(b.login.token,a.id,await b.input('profession.daily.start')),{code:'character_not_found'});
 await pool.query("UPDATE mare_game.profession_daily_attempts SET profession='cook' WHERE id=$1",[aa.id]);
 await assert.rejects(a.act('profession.daily.finish',{attemptId:aa.id,actions:full}),{code:'profession_daily_invalid'});
 assert.equal((await a.read()).experience,0);
 assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.profession_daily_claims')).rows[0].n,0);
}));

test('expired attempts cannot cross the Brasília reset and a new day receives a fresh challenge',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service,'doctor'),start=await a.act('profession.daily.start'),attempt=start.professionDaily!.attempt!;
 assert.equal(new Date(start.professionDaily!.nextResetAt).toISOString().slice(11),'03:00:00.000Z');
 const {calendar}=require('../../daily-login-system.js');
 assert.equal(calendar(Date.parse('2026-12-08T02:59:59.999Z')).dayKey,'2026-12-07');
 assert.equal(calendar(Date.parse('2026-12-08T03:00:00.000Z')).dayKey,'2026-12-08');
 await pool.query("UPDATE mare_game.profession_daily_attempts SET day_key=day_key-1,started_at=started_at-interval '1 day' WHERE id=$1",[attempt.id]);
 await assert.rejects(a.act('profession.daily.finish',{attemptId:attempt.id,actions:solve('doctor',attempt.seed)}),{code:'profession_daily_expired'});
 const today=(await a.read()).daily;
 assert.equal(today.completed,false);assert.equal(today.attempt,null);
 const replacement=(await a.act('profession.daily.start')).professionDaily!.attempt!;
 assert.notEqual(replacement.id,attempt.id);
 const finish=await a.act('profession.daily.finish',{attemptId:replacement.id,actions:solve('doctor',replacement.seed)});
 assert.equal(finish.professionDaily?.completed,true);assert.equal((await a.read()).experience,50);
 assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.profession_daily_attempts WHERE character_id=$1',[a.id])).rows[0].n,2);
}));

test('professional level ten clips the award and still records the completed daily task',()=>authDatabase(async({service,pool})=>{
 for(const [experience,award] of [[10790,10],[10800,0]]){
  const a=await actor(service,'doctor');
  await pool.query('UPDATE mare_game.character_professions SET experience=$2 WHERE character_id=$1',[a.id,experience]);
  const attempt=(await a.act('profession.daily.start')).professionDaily!.attempt!;
  const payload={attemptId:attempt.id,actions:solve('doctor',attempt.seed)};
  const finish=await a.act('profession.daily.finish',payload);
  assert.equal(finish.professionDaily?.rewardXp,50);
  assert.equal(finish.professionDaily?.awardedXp,award);
  assert.equal(finish.professionDaily?.completed,true);
  assert.equal((await a.read()).experience,10800);
  assert.equal((await a.read()).level,10);
  await a.act('profession.daily.finish',payload);
  assert.equal((await a.read()).experience,10800);
 }
}));

test('command receipt failure rolls back XP and the completion receipt together',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service,'doctor'),attempt=(await a.act('profession.daily.start')).professionDaily!.attempt!;
 const input=await a.input('profession.daily.finish',{attemptId:attempt.id,actions:solve('doctor',attempt.seed)}),before=await a.state();
 await pool.query('ALTER TABLE mare_game.character_commands ADD CONSTRAINT reject_profession_daily_receipt CHECK(false) NOT VALID');
 await assert.rejects(a.send(input),{code:'23514'});
 await pool.query('ALTER TABLE mare_game.character_commands DROP CONSTRAINT reject_profession_daily_receipt');
 const rolledBack=await a.read();
 assert.equal(rolledBack.experience,0);assert.equal(rolledBack.daily.completed,false);
 assert.deepEqual(await a.state(),before);
 assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.profession_daily_claims')).rows[0].n,0);
 const retried=await a.send(input);assert.equal(retried.professionDaily?.completed,true);
 assert.equal((await a.read()).experience,50);
}));

test('a missing migration disables daily work without breaking the existing profession',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service,'doctor');
 await pool.query('ALTER TABLE mare_game.profession_daily_claims RENAME TO fixture_missing_daily_claims');
 const view=await a.read();
 assert.equal(view.profession,'doctor');assert(view.week);
 assert.equal(view.daily.available,false);assert.equal(view.daily.completed,false);
 assert.equal(view.daily.attempt,null);assert.equal(view.daily.awardedXp,0);
 await assert.rejects(a.act('profession.daily.start'),{code:'profession_daily_unavailable'});
}));

test('runtime grants permit completing work but cannot rewrite immutable attempts or claims',()=>authDatabase(async(f)=>{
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
  await a.act('profession.daily.finish',{attemptId:attempt.id,actions:solve('doctor',attempt.seed)});
  for(const table of ['profession_daily_attempts','profession_daily_claims']){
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
 assert.equal(attempt.version,1);
 const two=await a.act('profession.daily.start');
 assert.deepEqual(two.professionDaily?.attempt,attempt);
 assert.deepEqual((await a.read()).daily.attempt,attempt);
 assert.equal(one.state.version,before.version+1);
 assert.equal(two.state.version,one.state.version);
 assert.equal((await a.read()).experience,0);
 assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.profession_daily_attempts WHERE character_id=$1',[a.id])).rows[0].n,1);
}));
