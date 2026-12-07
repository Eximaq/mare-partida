import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import pg from 'pg';
import {authDatabase} from './auth-support.mjs';
import {AuthFault} from '../../apps/game-server/src/auth/errors.js';

async function actor(f:Parameters<Parameters<typeof authDatabase>[0]>[0]){
 const email=randomUUID()+'@example.invalid',login=await f.service.login(email,'fixture');
 const character=await f.service.createCharacter(login.token,{name:'Authorized frame',classId:'sword',factionId:'pirate'});
 const lease=await f.service.acquireControl(login.token,character.id);
 let version=0;
 for(const action of ['items.initialize','world.initialize','battle.start'] as const){
  const result=await f.service.command(login.token,character.id,{requestId:randomUUID(),expectedVersion:version,action,payload:{},control:lease});
  version=result.state.version;
 }
 return {id:character.id,login,email,lease};
}

// Every database query still runs. Hold only the JavaScript continuation so the
// test can cross an authorization deadline while a real frame is being read.
function pauseAfterQuery(matches:(sql:string,args:any[])=>boolean){
 const deferred=()=>{let resolve!:()=>void;const promise=new Promise<void>(done=>{resolve=done;});return {promise,resolve};};
 const entered=deferred(),release=deferred();
 const prototype=pg.Client.prototype as any,query=prototype.query;
 let once=true;
 prototype.query=function(...args:any[]){
  const result=query.apply(this,args),sql=typeof args[0]==='string'?args[0]:args[0]?.text;
  if(once&&matches(sql??'',args)){
   once=false;return Promise.resolve(result).then(async value=>{entered.resolve();await release.promise;return value;});
  }
  return result;
 };
 return {entered:entered.promise,release:()=>release.resolve(),restore:()=>{release.resolve();prototype.query=query;}};
}
const projection=(id:string)=>pauseAfterQuery((sql,args)=>sql.includes('can_manage')&&sql.includes('weekly_boss_settings')&&args[1]?.[0]===id);
const resultOf=<T,>(promise:Promise<T>)=>promise.then(value=>({value,error:null as any}),error=>({value:null,error}));

test('an absolute session expiry during projection rejects the frame',async()=>authDatabase(async f=>{
 const a=await actor(f);
 const expires=(await f.pool.query("UPDATE mare_game.app_sessions SET expires_at=clock_timestamp()+interval '250 milliseconds' WHERE account_id=(SELECT account_id FROM mare_game.characters WHERE id=$1) RETURNING expires_at",[a.id])).rows[0].expires_at;
 const pause=projection(a.id),pending=resultOf(f.service.onlineFrame(a.login.token,a.id));
 try{
  await pause.entered;
  await f.pool.query("SELECT pg_sleep(GREATEST(0,extract(epoch FROM $1::timestamptz-clock_timestamp()))+0.02)",[expires]);
  pause.release();
  const result=await pending;
  assert.equal(result.value,null);
  assert.equal(result.error?.status,401);
 }finally{pause.restore();await pending;}
}));

for(const revoked of [false,true])test(`a provider recheck becoming due during projection ${revoked?'refreshes and rejects a revoked login':'refreshes without logging out a valid login'}`,async()=>authDatabase(async f=>{
 const a=await actor(f);
 const expires=(await f.pool.query("UPDATE mare_game.app_sessions SET provider_valid_until=clock_timestamp()+interval '250 milliseconds' WHERE account_id=(SELECT account_id FROM mare_game.characters WHERE id=$1) RETURNING provider_valid_until",[a.id])).rows[0].provider_valid_until;
 if(revoked)f.provider.refresh=async()=>{f.provider.refreshes++;throw new AuthFault(401,'unauthorized');};
 const pause=projection(a.id),pending=resultOf(f.service.onlineFrame(a.login.token,a.id));
 try{
  await pause.entered;
  await f.pool.query("SELECT pg_sleep(GREATEST(0,extract(epoch FROM $1::timestamptz-clock_timestamp()))+0.02)",[expires]);
  pause.release();
  const result=await pending;
  assert.equal(f.provider.refreshes,1,'recheck expiry requires the provider to determine whether the login remains valid');
  if(revoked){assert.equal(result.value,null);assert.equal(result.error?.status,401);}
  else {assert.equal(result.error,null);assert.equal(result.value?.characterId,a.id);}
 }finally{pause.restore();await pending;}
}));

test('a frame rechecks account revocation between authorization and its read-only snapshot',async()=>authDatabase(async f=>{
 const a=await actor(f),pause=pauseAfterQuery(sql=>sql==='BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
 const pending=resultOf(f.service.onlineFrame(a.login.token,a.id));
 try{
  await pause.entered;
  await f.pool.query('UPDATE mare_game.accounts SET auth_epoch=auth_epoch+1 WHERE id=(SELECT account_id FROM mare_game.characters WHERE id=$1)',[a.id]);
  pause.release();
  const result=await pending;
  assert.equal(result.value,null);assert.equal(result.error?.status,401);
 }finally{pause.restore();await pending;}
}));

test('a frame preserves a successful provider refresh when its world projection fails',async()=>authDatabase(async f=>{
 const a=await actor(f),world=(await f.pool.query('SELECT rules_hash FROM mare_game.character_world WHERE character_id=$1',[a.id])).rows[0];
 await f.pool.query("UPDATE mare_game.app_sessions SET provider_valid_until=clock_timestamp()-interval '1 second' WHERE account_id=(SELECT account_id FROM mare_game.characters WHERE id=$1)",[a.id]);
 await f.pool.query('UPDATE mare_game.character_world SET rules_hash=$2 WHERE character_id=$1',[a.id,'b'.repeat(64)]);
 await assert.rejects(f.service.onlineFrame(a.login.token,a.id),{code:'world_rules_changed'});
 assert.equal(f.provider.refreshes,1);
 await f.pool.query('UPDATE mare_game.character_world SET rules_hash=$2 WHERE character_id=$1',[a.id,world.rules_hash]);
 assert.equal((await f.service.onlineFrame(a.login.token,a.id)).characterId,a.id);
 assert.equal(f.provider.refreshes,1,'a domain projection error must not discard the accepted provider rotation');
 const flow=await f.service.startFlow('recovery','frame-recovery@example.invalid',undefined,'fixture');
 const recovery=await f.service.callback(flow.token,'fixture','fixture-code');
 await assert.rejects(f.service.onlineFrame(recovery.token,a.id),{status:401});
}));

test('control takeover preserves owner reads but never lets the previous controller renew presence',async()=>authDatabase(async f=>{
 const a=await actor(f),other=await f.service.login(a.email,'fixture'),partyId=randomUUID();
 await f.pool.query('INSERT INTO mare_game.parties(id,leader_id) VALUES($1,$2)',[partyId,a.id]);
 await f.pool.query('INSERT INTO mare_game.party_members(character_id,party_id) VALUES($1,$2)',[a.id,partyId]);
 const pause=pauseAfterQuery(sql=>sql==='BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
 const pending=resultOf(f.service.onlineFrame(a.login.token,a.id));
 try{
  await pause.entered;
  const next=await f.service.acquireControl(other.token,a.id,a.lease.epoch);
  assert.ok(next.epoch>a.lease.epoch);
  const stale=(await f.pool.query("UPDATE mare_game.party_members SET last_seen=clock_timestamp()-interval '30 seconds' WHERE character_id=$1 RETURNING last_seen",[a.id])).rows[0].last_seen;
  pause.release();
  const view=await pending;assert.equal(view.error,null);assert.equal(view.value?.characterId,a.id);
  await f.service.onlineFrame(a.login.token,a.id);
  assert.deepEqual((await f.pool.query('SELECT last_seen FROM mare_game.party_members WHERE character_id=$1',[a.id])).rows[0].last_seen,stale,'the old session only reads; it cannot keep the new controller online');
  await f.service.onlineFrame(other.token,a.id);
  assert.ok((await f.pool.query('SELECT last_seen FROM mare_game.party_members WHERE character_id=$1',[a.id])).rows[0].last_seen>stale,'the actual controller still renews presence');
 }finally{pause.restore();await pending;}
}));
