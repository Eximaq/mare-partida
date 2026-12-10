import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {authDatabase} from './auth-support.mjs';
import {readColiseu} from '../../apps/game-server/src/characters/coliseu.js';
import {readPublicProfileInputsBatch} from '../../apps/game-server/src/characters/combat-inputs.js';

async function actor(f:any){
 const login=await f.service.login(randomUUID()+'@example.invalid','fixture');
 const character=await f.service.createCharacter(login.token,{name:'Rival '+randomUUID().slice(0,8),classId:'sword',factionId:'pirate'});
 const lease=await f.service.acquireControl(login.token,character.id);
 const command=async(action:string,payload:any={})=>({requestId:randomUUID(),expectedVersion:(await f.service.characterState(login.token,character.id)).version,action,payload,control:{epoch:lease.epoch,token:lease.token}});
 const send=(input:any)=>f.service.command(login.token,character.id,input);
 for(const action of ['items.initialize','world.initialize','battle.start'])await send(await command(action));
 return {id:character.id,token:login.token,command,send,view:()=>f.service.coliseu(login.token,character.id)};
}
async function players(f:any,count:number){
 await f.pool.query("UPDATE mare_game.coliseu_settings SET season_anchor=clock_timestamp()-interval '1 day'");
 const result=[];for(let i=0;i<count;i++)result.push(await actor(f));return result;
}

test('a populated hall loads thirty-three real rivals in at most three profile queries',async()=>authDatabase(async f=>{
 const [a,...rivals]=await players(f,34),client=await f.pool.connect(),batches:number[]=[];
 const counted={query:(...args:any[])=>{
  if(typeof args[0]==='string'&&args[0].includes('to_jsonb(i) inventory'))batches.push(args[1][0].length);
  return (client.query as any)(...args);
 }} as any;
 try{
  await client.query('BEGIN');
  const view=await readColiseu(counted,a!.id);
  assert.equal(view.opponents.length,5);
  for(const opponent of view.opponents){
   assert(rivals.some(r=>r.id===opponent.id));
   assert.equal((opponent as any).accountId,undefined);
   assert.equal((opponent as any).fighter,undefined);
  }
  assert(batches.length<=3,`opening the hall repeated the full profile query ${batches.length} times: ${batches}`);
  assert(batches.every(size=>size<=32));
  const fresh=await readColiseu(counted,a!.id);
  assert.deepEqual(fresh.opponents,view.opponents,'batching preserves the persisted five offers');
  await assert.rejects(readPublicProfileInputsBatch(counted,rivals.map(r=>r.id)),{message:'combat_batch_too_large'});
 }finally{await client.query('ROLLBACK');client.release();}
}));

test('a persisted hall survives refresh and selecting its fourth offline rival debits exactly one challenge',async()=>authDatabase(async f=>{
 const [a,...others]=await players(f,7),first:any=await a!.view();
 assert.equal(first.opponents?.length,5);
 assert.equal(first.daily.remaining,10);
 assert.ok(first.hall?.id);
 const again:any=await a!.view();
 assert.equal(again.hall.id,first.hall.id);
 assert.deepEqual(again.opponents.map((p:any)=>p.id),first.opponents.map((p:any)=>p.id));
 for(const p of first.opponents){
  assert.ok(others.some(other=>other.id===p.id));assert.ok(p.name&&p.classId&&p.level&&p.power&&p.elo);
  assert.equal(p.accountId,undefined);assert.equal(p.fighter,undefined);assert.equal(p.inventory,undefined);
 }
 const rival=first.opponents[3];
 await f.pool.query('DELETE FROM mare_game.character_control WHERE character_id=$1',[rival.id]);
 const command=await a!.command('coliseu.execute',{op:'challenge',hallId:first.hall.id,opponentId:rival.id});
 const [receipt,retry]=await Promise.all([a!.send(command),a!.send(command)]);
 assert.deepEqual(receipt,retry);
 const after:any=await a!.view();
 assert.equal(after.daily.used,1);assert.equal(after.history.length,1);assert.equal(after.history[0].opponent.id,rival.id);
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.coliseu_daily WHERE character_id=$1',[rival.id])).rows[0].n,0);
 await f.pool.query("UPDATE mare_game.coliseu_matches SET active_until=clock_timestamp()-interval '1 second' WHERE challenger_id=$1",[a!.id]);
 const next:any=await a!.view();assert.notEqual(next.hall.id,first.hall.id);
 await assert.rejects(a!.send(await a!.command('coliseu.execute',{op:'challenge',hallId:first.hall.id,opponentId:rival.id})),{code:'coliseu_hall_changed'});
 assert.equal((await a!.view()).daily.used,1);
}));

test('forged hall IDs and compatible players outside the five offers consume no quota or score',async()=>authDatabase(async f=>{
 const [a,...others]=await players(f,7),view:any=await a!.view();
 assert.equal(view.opponents?.length,5);
 const outside=others.find(p=>!view.opponents.some((o:any)=>o.id===p.id))!;
 for(const payload of [
  {hallId:view.hall.id,opponentId:outside.id},
  {hallId:view.hall.id,opponentId:a!.id},
  {hallId:randomUUID(),opponentId:view.opponents[0].id},
 ])await assert.rejects(a!.send(await a!.command('coliseu.execute',{op:'challenge',...payload})),(error:any)=>['coliseu_opponent_unavailable','coliseu_hall_changed'].includes(error.code));
 const after:any=await a!.view();assert.equal(after.daily.used,0);assert.equal(after.history.length,0);assert.equal(after.self.points,0);
 assert.equal(after.hall.id,view.hall.id);
}));

test('a selected opponent whose elo changes beyond compatibility is rejected before spending the attempt',async()=>authDatabase(async f=>{
 const [a,b]=await players(f,2),view:any=await a!.view();
 assert.equal(view.opponents?.length,1);
 await f.pool.query("INSERT INTO mare_game.coliseu_entries(season_id,character_id,points,public_profile) VALUES($1,$2,3000,'{}')",[view.season.id,b!.id]);
 await assert.rejects(a!.send(await a!.command('coliseu.execute',{op:'challenge',hallId:view.hall.id,opponentId:b!.id})),{code:'coliseu_opponent_unavailable'});
 assert.equal((await a!.view()).daily.used,0);
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.coliseu_matches')).rows[0].n,0);
}));

test('two selected rivals cannot spend an eleventh daily attempt concurrently',async()=>authDatabase(async f=>{
 const [a]=await players(f,3);
 await f.pool.query("INSERT INTO mare_game.coliseu_daily(character_id,day,used) VALUES($1,(clock_timestamp() AT TIME ZONE 'America/Fortaleza')::date,9)",[a!.id]);
 const view:any=await a!.view();assert.equal(view.opponents?.length,2);
 const commands=await Promise.all(view.opponents.map((p:any)=>a!.command('coliseu.execute',{op:'challenge',hallId:view.hall.id,opponentId:p.id})));
 const results=await Promise.allSettled(commands.map((cmd:any)=>a!.send(cmd)));
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
 assert.equal((await a!.view()).daily.remaining,0);
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.coliseu_matches')).rows[0].n,1);
}));

test('refresh keeps a partly eligible hall and replaces it only when every offered rival becomes unavailable',async()=>authDatabase(async f=>{
 const [a,...others]=await players(f,7),view:any=await a!.view();
 const outside=others.find(p=>!view.opponents.some((o:any)=>o.id===p.id))!;
 const moveOut=async(ids:string[])=>f.pool.query(`INSERT INTO mare_game.coliseu_entries(season_id,character_id,points,public_profile)
  SELECT $1,unnest($2::uuid[]),3000,'{}'::jsonb ON CONFLICT(season_id,character_id) DO UPDATE SET points=3000`,[view.season.id,ids]);
 await moveOut([view.opponents[0].id]);
 const partial:any=await a!.view();assert.equal(partial.hall.id,view.hall.id);assert.equal(partial.opponents[0].available,false);
 await moveOut(view.opponents.slice(1).map((p:any)=>p.id));
 const renewed:any=await a!.view();assert.notEqual(renewed.hall.id,view.hall.id);
 assert.deepEqual(renewed.opponents.map((p:any)=>p.id),[outside.id]);assert.equal(renewed.daily.used,0);
 assert.equal((await a!.view()).hall.id,renewed.hall.id);
 await assert.rejects(a!.send(await a!.command('coliseu.execute',{op:'challenge',hallId:view.hall.id,opponentId:outside.id})),{code:'coliseu_hall_changed'});
}));

test('an empty hall is reused for thirty seconds and discovers a newly eligible rival after its server TTL',async()=>authDatabase(async f=>{
 const [a]=await players(f,1),first:any=await a!.view();assert.equal(first.opponents.length,0);
 const initial=(await f.pool.query('SELECT created_at FROM mare_game.coliseu_opponent_halls WHERE character_id=$1',[a!.id])).rows[0].created_at;
 for(let i=0;i<3;i++)assert.equal((await a!.view()).hall.id,first.hall.id,'immediate reads do not reissue an empty offer');
 const b=await actor(f),cached:any=await a!.view();
 assert.equal(cached.hall.id,first.hall.id);assert.equal(cached.opponents.length,0,'the bounded empty cache avoids rescanning on every poll');
 assert.deepEqual((await f.pool.query('SELECT created_at FROM mare_game.coliseu_opponent_halls WHERE character_id=$1',[a!.id])).rows[0].created_at,initial);
 await f.pool.query("UPDATE mare_game.coliseu_opponent_halls SET created_at=clock_timestamp()-interval '31 seconds' WHERE character_id=$1",[a!.id]);
 const renewed:any=await a!.view();assert.notEqual(renewed.hall.id,first.hall.id);
 assert.deepEqual(renewed.opponents.map((p:any)=>p.id),[b.id]);assert.equal(renewed.daily.used,0);
 // A previous day's empty cache is never reused just because created_at is recent.
 await f.pool.query("UPDATE mare_game.coliseu_opponent_halls SET opponent_ids='{}',day=day-1,created_at=clock_timestamp() WHERE character_id=$1",[a!.id]);
 const nextDay:any=await a!.view();assert.notEqual(nextDay.hall.id,renewed.hall.id);assert.equal(nextDay.opponents[0].id,b.id);
}));
