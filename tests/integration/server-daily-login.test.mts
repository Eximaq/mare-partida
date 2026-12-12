import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import pg from 'pg';
import {characterCommandSchema} from '@mare/shared';
import {AuthService} from '../../apps/game-server/src/auth/service.js';
import {applyMigrations} from '../../apps/game-server/src/db/migrations.js';
import {authDatabase} from './auth-support.mjs';

async function actor(service:any){
  const login=await service.login(randomUUID()+'@example.invalid','fixture');
  const c=await service.createCharacter(login.token,{name:'Login semanal '+randomUUID().slice(0,8),classId:'sword',factionId:'pirate'});
  let lease=await service.acquireControl(login.token,c.id);
  const read=()=>service.onlineState(login.token,c.id);
  const input=async(action='dailyLogin.claim',payload={})=>characterCommandSchema.parse({action,payload,requestId:randomUUID(),expectedVersion:(await read()).state.version,control:{epoch:lease.epoch,token:lease.token}});
  const send=(command:any)=>service.command(login.token,c.id,command);
  await send(await input('items.initialize'));
  return {id:c.id,login,read,input,send,get lease(){return lease;},setLease(value:any){lease=value;}};
}
async function ready(pool:pg.Pool,id:string){
  await pool.query(`INSERT INTO mare_game.daily_login_days(character_id,day_key,played_ms)
    VALUES($1,(clock_timestamp() AT TIME ZONE 'America/Sao_Paulo')::date,10800000)
    ON CONFLICT(character_id,day_key) DO UPDATE SET played_ms=10800000`,[id]);
}

test('login reads grant nothing and the server requires three confirmed hours today',()=>authDatabase(async({service,pool})=>{
  const a=await actor(service),before=await a.read();
  assert.equal(before.dailyLogin?.requiredSeconds,10800);assert.equal(before.dailyLogin.canClaim,false);
  assert.equal(before.dailyLogin.playedSeconds,0);assert.deepEqual(before.dailyLogin.claimedDays,[]);
  await assert.rejects(a.send(await a.input()),{code:'daily_login_time_required'});
  assert.deepEqual((await a.read()).originalInventory,before.originalInventory);
  assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.daily_login_claims')).rows[0].n,0);
  const forged=await a.input();
  for(const field of ['playedSeconds','day','itemId','reward','ownerId'])assert.equal(characterCommandSchema.safeParse({...forged,payload:{[field]:10800}}).success,false);
}));

test('lease heartbeats accumulate once, ignore stale gaps and keep progress after reconnect',()=>authDatabase(async({service,pool})=>{
  const a=await actor(service);
  await pool.query("UPDATE mare_game.daily_login_presence SET seen_at=clock_timestamp()-interval '30 seconds' WHERE character_id=$1",[a.id]);
  const renewed=await service.renewControl(a.login.token,a.id,a.lease);
  assert(renewed.dailyLogin);
  assert(renewed.dailyLogin.playedSeconds>=30&&renewed.dailyLogin.playedSeconds<=31);
  const repeated=await service.renewControl(a.login.token,a.id,a.lease);
  assert(repeated.dailyLogin);
  assert.equal(repeated.dailyLogin.playedSeconds,renewed.dailyLogin.playedSeconds);
  await pool.query("UPDATE mare_game.daily_login_presence SET seen_at=clock_timestamp()-interval '1 hour' WHERE character_id=$1",[a.id]);
  assert.equal((await service.renewControl(a.login.token,a.id,a.lease)).dailyLogin?.playedSeconds,renewed.dailyLogin.playedSeconds);
  const old=a.lease;
  a.setLease(await service.acquireControl(a.login.token,a.id,a.lease.epoch));
  await assert.rejects(service.renewControl(a.login.token,a.id,old),{code:'control_conflict'});
  assert.equal((await a.read()).dailyLogin.playedSeconds,renewed.dailyLogin.playedSeconds);
}));

test('duplicate requests grant one reward; fresh same-day claims and foreign controllers fail',()=>authDatabase(async({service,pool})=>{
  const a=await actor(service);await ready(pool,a.id);
  const before=await a.read(),input=await a.input();
  const [one,two]=await Promise.all([a.send(input),a.send(input)]);assert.deepEqual(one,two);
  const after=await a.read();assert.deepEqual(after.dailyLogin.claimedDays,[before.dailyLogin.day]);
  assert.equal(after.dailyLogin.canClaim,false);assert.equal(after.originalInventory.inventory.length,before.originalInventory.inventory.length+1);
  assert.equal(after.state.version,before.state.version+1);assert.equal(after.state.gold,before.state.gold);
  const item=after.originalInventory.inventory.find((item:any)=>!before.originalInventory.inventory.some((old:any)=>old.id===item.id));
  const expected=[255,256,257,258,259,259,260][before.dailyLogin.day-1];assert.equal(item.def,expected);
  if(before.dailyLogin.day<=2){assert.equal(item.boundToCharacter,a.id);assert.equal(item.binding,'character');}
  await assert.rejects(a.send(await a.input()),{code:'daily_login_already_claimed'});
  assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.daily_login_claims WHERE character_id=$1',[a.id])).rows[0].n,1);
  assert.deepEqual(await applyMigrations(pool),[],'restarting migration bootstrap must not run the grants twice');
  const reloaded=await a.read();assert.deepEqual(reloaded.originalInventory,after.originalInventory);assert.deepEqual(reloaded.dailyLogin.claimedDays,after.dailyLogin.claimedDays);
  const other=await actor(service);await assert.rejects(service.command(other.login.token,a.id,await other.input()),{code:'character_not_found'});
}));

test('inventory exhaustion and failed command receipts leave the reward available',()=>authDatabase(async({service,pool})=>{
  const a=await actor(service);await ready(pool,a.id);
  const before=await a.read(),stock=before.originalInventory.inventory;
  const full=Array.from({length:250},(_,i)=>({...stock[0],id:'full-'+i}));
  await pool.query('UPDATE mare_game.game_inventory SET inventory=$2 WHERE character_id=$1',[a.id,JSON.stringify(full)]);
  await assert.rejects(a.send(await a.input()),{code:'inventory_full'});assert.equal((await a.read()).dailyLogin.canClaim,true);
  await pool.query('UPDATE mare_game.game_inventory SET inventory=$2 WHERE character_id=$1',[a.id,JSON.stringify(stock)]);
  await pool.query('ALTER TABLE mare_game.character_commands ADD CONSTRAINT reject_login_receipt CHECK(false) NOT VALID');
  await assert.rejects(a.send(await a.input()),{code:'23514'});
  await pool.query('ALTER TABLE mare_game.character_commands DROP CONSTRAINT reject_login_receipt');
  const after=await a.read();assert.deepEqual(after.originalInventory,before.originalInventory);assert.deepEqual(after.state,before.state);assert.equal(after.dailyLogin.canClaim,true);
  assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.daily_login_claims')).rows[0].n,0);
  await a.send(await a.input());assert.equal((await a.read()).dailyLogin.canClaim,false);
}));

test('runtime grants support attendance and claiming without permitting claim rewrites',()=>authDatabase(async(f)=>{
  const role='dailylogin_'+randomUUID().replaceAll('-',''),password=randomUUID().replaceAll('-','');let runtime:pg.Pool|undefined;
  await f.pool.query(`CREATE ROLE "${role}" LOGIN PASSWORD '${password}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS`);
  try{
    await f.pool.query((await readFile(new URL('../../infra/postgres/grant-auth.sql',import.meta.url),'utf8')).replaceAll('mare_runtime',`"${role}"`));
    const url=new URL(f.pool.options.connectionString!);url.username=role;url.password=password;
    runtime=new pg.Pool({connectionString:url.toString(),max:2});
    const service=new AuthService({pool:runtime,provider:f.provider,vault:f.vault,policy:{absoluteMs:3600000,idleMs:300000,recheckMs:60000},origin:'https://localhost:9443'});
    const a=await actor(service);await ready(f.pool,a.id);
    await service.renewControl(a.login.token,a.id,a.lease);await a.send(await a.input());
    await assert.rejects(runtime.query('DELETE FROM mare_game.daily_login_claims WHERE character_id=$1',[a.id]),{code:'42501'});
    await assert.rejects(runtime.query('UPDATE mare_game.daily_login_claims SET day_key=day_key+1 WHERE character_id=$1',[a.id]),{code:'42501'});
    assert.equal((await a.read()).dailyLogin.canClaim,false);
  }finally{await runtime?.end();await f.pool.query(`DROP OWNED BY "${role}"`);await f.pool.query(`DROP ROLE "${role}"`);}
}));
