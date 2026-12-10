import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import type pg from 'pg';
import type {AuthService} from '../../apps/game-server/src/auth/service.js';
import {readCrew,readCrewIdentity,readCrewRankings} from '../../apps/game-server/src/characters/crew.js';
import {authDatabase,seedKairoseki} from './auth-support.mjs';

type Command=Parameters<AuthService['command']>[2];
const firstFlag='1'+'0'.repeat(1023),secondFlag='2'+'0'.repeat(1023);
async function transaction<T>(pool:pg.Pool,run:(client:pg.PoolClient)=>Promise<T>){
  const client=await pool.connect();
  try{await client.query('BEGIN');const result=await run(client);await client.query('COMMIT');return result;}
  catch(error){await client.query('ROLLBACK');throw error;}
  finally{client.release();}
}
async function actor(service:AuthService,pool:pg.Pool,name:string){
  const {token}=await service.login(randomUUID()+'@example.invalid','fixture');
  const {id}=await service.createCharacter(token,{name,classId:'sword',factionId:'pirate'});
  const lease=await service.acquireControl(token,id);
  const state=()=>service.characterState(token,id);
  const input=async(action:string,payload:object={}):Promise<Command>=>({action,payload,requestId:randomUUID(),expectedVersion:(await state()).version,control:{epoch:lease.epoch,token:lease.token}} as Command);
  const send=(command:Command)=>service.command(token,id,command);
  const act=async(action:string,payload:object={})=>send(await input(action,payload));
  const crew=()=>transaction(pool,c=>readCrew(c,id));
  const balance=async()=>Number((await pool.query('SELECT w.balance FROM mare_game.account_kairoseki w JOIN mare_game.characters c ON c.account_id=w.account_id WHERE c.id=$1',[id])).rows[0]?.balance??0);
  return {id,state,input,send,act,crew,balance};
}
async function fixture(service:AuthService,pool:pg.Pool){
  const captain=await actor(service,pool,'Capitão do Emblema'),member=await actor(service,pool,'Marujo do Emblema');
  await seedKairoseki(pool,captain.id,40,true);
  await captain.act('crew.create',{name:'Vela Azul',tag:'VA',flag:firstFlag,policy:'open',minLevel:1});
  const crewId=(await captain.crew()).group!.id;
  await member.act('crew.join',{crewId});
  await pool.query('UPDATE mare_game.account_kairoseki SET vip_until=NULL WHERE account_id=(SELECT account_id FROM mare_game.characters WHERE id=$1)',[captain.id]);
  return {captain,member,crewId};
}


test('captain identity edits cost five each, replay once and refresh names without resetting progression',()=>authDatabase(async({service,pool})=>{
  const {captain,member,crewId}=await fixture(service,pool);
  await pool.query('UPDATE mare_game.crews SET xp=3000,treasury=12345 WHERE id=$1',[crewId]);
  const before=(await captain.crew()).group!;
  const unchanged=(group:typeof before)=>({id:group.id,tag:group.tag,treasury:group.treasury,xp:group.xp,facilities:group.facilities,elo:group.elo,members:group.members.map(person=>({id:person.id,role:person.role,contribution:person.contribution})),missions:group.missions.map(mission=>({id:mission.id,progress:mission.progress}))});
  assert.deepEqual((await captain.crew()).identityCosts,{rename:5,flag:5});
  const rename=await captain.input('crew.rename',{name:'  Maré   Nova  '});
  const receipts=await Promise.all([captain.send(rename),captain.send(rename)]);
  assert.deepEqual(receipts[0],receipts[1]);
  assert.equal(await captain.balance(),25);
  assert.equal((await captain.crew()).group!.name,'Maré Nova');
  const flag=await captain.input('crew.flag',{flag:secondFlag});
  const result=await captain.send(flag);
  assert.deepEqual(await captain.send(flag),result);
  assert.equal(await captain.balance(),20);
  const after=(await member.crew()).group!;
  assert.equal(after.name,'Maré Nova');assert.equal(after.flag,secondFlag);
  assert.deepEqual(unchanged(after),unchanged(before));
  const identity=await transaction(pool,c=>readCrewIdentity(c,member.id));
  assert.equal(identity!.name,'Maré Nova');assert.equal(identity!.flag,secondFlag);
  const ranks=await transaction(pool,c=>readCrewRankings(c));
  assert.equal(ranks.find(group=>group.id===crewId)!.name,'Maré Nova');
  const listing=await transaction(pool,c=>readCrew(c,member.id,'maré nova',true));
  assert.equal(listing.listing[0]!.id,crewId);
  await assert.rejects(pool.query("UPDATE mare_game.crews SET tag='OUTRA' WHERE id=$1",[crewId]),{code:'23514'});
  const migration=await readFile(new URL('../../apps/game-server/migrations/0123_crew_identity_changes.sql',import.meta.url),'utf8');
  await pool.query(migration);await pool.query(migration);
  const reloaded=(await captain.crew()).group!;
  assert.equal(reloaded.name,'Maré Nova');assert.equal(reloaded.flag,secondFlag);
  assert.deepEqual(unchanged(reloaded),unchanged(before));
}));

test('noncaptains, no-op edits, malformed identities and insufficient balances never spend Kairoseki',()=>authDatabase(async({service,pool})=>{
  const {captain,member,crewId}=await fixture(service,pool);
  await seedKairoseki(pool,member.id,50);
  const snapshot=async()=>({captain:await captain.balance(),member:await member.balance(),captainState:await captain.state(),memberState:await member.state(),identity:await transaction(pool,c=>readCrewIdentity(c,captain.id))});
  for(const role of ['member','officer'] as const){
    if(role==='officer')await captain.act('crew.role',{memberId:member.id,role});
    const before=await snapshot();
    await assert.rejects(member.act('crew.rename',{name:'Vela Intrusa'}),{code:'crew_captain_required'});
    await assert.rejects(member.act('crew.flag',{flag:secondFlag}),{code:'crew_captain_required'});
    assert.deepEqual(await snapshot(),before);
  }
  const before=await snapshot();
  await assert.rejects(captain.act('crew.rename',{name:' Vela   Azul '}),{code:'crew_identity_unchanged'});
  await assert.rejects(captain.act('crew.rename',{name:'vela azul'}),{code:'crew_identity_unchanged'});
  await assert.rejects(captain.act('crew.flag',{flag:firstFlag}),{code:'crew_identity_unchanged'});
  for(const name of ['A','<script>','A'.repeat(33)])await assert.rejects(captain.act('crew.rename',{name}),{code:'crew_invalid_identity'});
  for(const flag of ['0'.repeat(1024),'f'.repeat(1023),'z'.repeat(1024)])await assert.rejects(captain.act('crew.flag',{flag}),{code:'crew_invalid_identity'});
  assert.deepEqual(await snapshot(),before);
  await pool.query('UPDATE mare_game.account_kairoseki SET balance=4 WHERE account_id=(SELECT account_id FROM mare_game.characters WHERE id=$1)',[captain.id]);
  const poor=await snapshot();
  await assert.rejects(captain.act('crew.rename',{name:'Vela Nova'}),{code:'kairoseki_insufficient'});
  await assert.rejects(captain.act('crew.flag',{flag:secondFlag}),{code:'kairoseki_insufficient'});
  assert.deepEqual(await snapshot(),poor);
  await captain.act('crew.transfer',{memberId:member.id});
  await assert.rejects(captain.act('crew.rename',{name:'Antigo Capitão'}),{code:'crew_captain_required'});
  assert.equal((await member.crew()).group!.id,crewId);
}));

test('competing names charge only the winner and a later command failure rolls back identity plus debit',()=>authDatabase(async({service,pool})=>{
  const {captain,crewId}=await fixture(service,pool),other=await actor(service,pool,'Capitão Vermelho');
  await seedKairoseki(pool,other.id,20,true);
  await other.act('crew.create',{name:'Vela Rubra',tag:'VR',flag:firstFlag,policy:'open',minLevel:1});
  const inputs=await Promise.all([captain.input('crew.rename',{name:'Frota Única'}),other.input('crew.rename',{name:'Frota Única'})]);
  const results=await Promise.allSettled([captain.send(inputs[0]!),other.send(inputs[1]!)]);
  assert.equal(results.filter(row=>row.status==='fulfilled').length,1);
  const loser=results.find(row=>row.status==='rejected');
  assert.equal(loser?.status==='rejected'?loser.reason.code:null,'crew_identity_taken');
  assert.equal(await captain.balance()+await other.balance(),35);
  assert.equal((await pool.query("SELECT count(*)::int count FROM mare_game.crews WHERE name_key='frota única'")).rows[0]!.count,1);
  const before={name:(await captain.crew()).group!.name,flag:(await captain.crew()).group!.flag,balance:await captain.balance()};
  await pool.query('UPDATE mare_game.characters SET state_version=9007199254740991 WHERE id=$1',[captain.id]);
  await assert.rejects(captain.act('crew.rename',{name:'Nome Sem Recibo'}),{code:'state_version_exhausted'});
  await assert.rejects(captain.act('crew.flag',{flag:secondFlag}),{code:'state_version_exhausted'});
  const after=(await captain.crew()).group!;
  assert.equal(after.id,crewId);assert.equal(after.name,before.name);assert.equal(after.flag,before.flag);
  assert.equal(await captain.balance(),before.balance);
}));

test('a database still enforcing the legacy identity trigger rejects edits without charging',()=>authDatabase(async({service,pool})=>{
  const {captain}=await fixture(service,pool);
  const before={state:await captain.state(),balance:await captain.balance(),identity:await transaction(pool,c=>readCrewIdentity(c,captain.id))};
  await pool.query(`CREATE OR REPLACE FUNCTION mare_game.keep_crew_identity() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF (OLD.name,OLD.name_key,OLD.tag,OLD.flag) IS DISTINCT FROM (NEW.name,NEW.name_key,NEW.tag,NEW.flag) THEN
        RAISE EXCEPTION 'crew_identity_immutable' USING ERRCODE='23514';
      END IF;
      RETURN NEW;
    END $$`);
  await assert.rejects(captain.act('crew.rename',{name:'Vela do Horizonte'}),{code:'crew_identity_unavailable'});
  await assert.rejects(captain.act('crew.flag',{flag:secondFlag}),{code:'crew_identity_unavailable'});
  assert.deepEqual({state:await captain.state(),balance:await captain.balance(),identity:await transaction(pool,c=>readCrewIdentity(c,captain.id))},before);
}));
