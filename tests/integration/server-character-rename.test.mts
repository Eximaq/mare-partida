import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {AuthService} from '../../apps/game-server/src/auth/service.js';
import {authDatabase,seedKairoseki} from './auth-support.mjs';

async function actor(f:any,name:string,balance=10){
 const login=await f.service.login(randomUUID()+'@example.invalid','fixture');
 const character=await f.service.createCharacter(login.token,{name,classId:'gunner',factionId:'pirate'});
 const lease=await f.service.acquireControl(login.token,character.id);
 const state=()=>f.service.characterState(login.token,character.id);
 const input=async(name:string)=>({action:'profile.rename' as const,payload:{name},requestId:randomUUID(),expectedVersion:(await state()).version,control:{epoch:lease.epoch,token:lease.token}});
 const send=(command:any)=>f.service.command(login.token,character.id,command);
 const read=()=>f.service.onlineState(login.token,character.id);
 await seedKairoseki(f.pool,character.id,balance);
 return {login,character,input,send,read,state};
}

test('rename charges five Kairoseki once and survives replay and reconnect without changing progress',()=>authDatabase(async f=>{
 const owner=await actor(f,'Nome Antigo');
 const before=await owner.read(),request=await owner.input('Novo Pirata');
 const receipt=await owner.send(request);
 assert.deepEqual(await owner.send(request),receipt);
 const after=await owner.read();
 assert.equal(after.profile.identity.name,'Novo Pirata');
 assert.equal(after.kairoseki,'5');
 assert.equal(after.kairosekiShop.prices['change-name'],5);
 assert.equal(after.state.version,before.state.version+1);
 assert.deepEqual({...after.state,version:before.state.version},before.state);
 assert.deepEqual(after.originalInventory,before.originalInventory);
 const fresh=new AuthService({pool:f.pool,provider:f.provider,vault:f.vault,policy:{absoluteMs:3600000,idleMs:300000,recheckMs:60000},origin:'https://localhost:9443'});
 assert.equal((await fresh.onlineState(owner.login.token,owner.character.id)).profile?.identity.name,'Novo Pirata');
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.profile_events WHERE character_id=$1 AND action=$2',[owner.character.id,'profile.rename'])).rows[0].n,1);
 await assert.rejects(owner.send({...request,payload:{name:'Outra Pessoa'}}),{code:'idempotency_conflict'});
}));

test('same name, occupied name, insufficient balance and another account never charge for a rejected rename',()=>authDatabase(async f=>{
 const owner=await actor(f,'Nome Atual'),other=await actor(f,'Já Ocupado'),poor=await actor(f,'Sem Saldo',4);
 for(const name of ['nome atual',' NOME ATUAL '])await assert.rejects(owner.send(await owner.input(name)),{code:'profile_identity_unchanged'});
 await assert.rejects(owner.send(await owner.input('já ocupado')),{code:'character_name_taken'});
 await assert.rejects(poor.send(await poor.input('Saldo Novo')),{code:'kairoseki_insufficient'});
 await assert.rejects(f.service.command(other.login.token,owner.character.id,await owner.input('Invasor')),{code:'character_not_found'});
 assert.equal((await owner.read()).kairoseki,'10');
 assert.equal((await owner.read()).profile.identity.name,'Nome Atual');
 assert.equal((await poor.read()).kairoseki,'4');
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.profile_events')).rows[0].n,0);
}));

test('concurrent renames to the same nickname charge only the winner',()=>authDatabase(async f=>{
 const a=await actor(f,'Primeiro'),b=await actor(f,'Segundo');
 const requests=await Promise.all([a.input('Nome Livre'),b.input('nome livre')]);
 const results=await Promise.allSettled([a.send(requests[0]),b.send(requests[1])]);
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
 const rejected=results.find(r=>r.status==='rejected');
 assert.equal(rejected?.status==='rejected'&&rejected.reason.code,'character_name_taken');
 assert.deepEqual((await Promise.all([a.read(),b.read()])).map(s=>s.kairoseki).sort(),['10','5']);
}));

test('new character creation shares the nickname lock while legacy duplicates remain untouched',()=>authDatabase(async f=>{
 const owner=await actor(f,'Nome Inicial');
 const next=await f.service.login(randomUUID()+'@example.invalid','fixture');
 const results=await Promise.allSettled([
  owner.send(await owner.input('Mesmo Nome')),
  f.service.createCharacter(next.token,{name:'mesmo nome',classId:'sword',factionId:'marine'}),
 ]);
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
 const rejected=results.find(r=>r.status==='rejected');
 assert.equal(rejected?.status==='rejected'&&rejected.reason.code,'character_name_taken');
 const renamed=results[0].status==='fulfilled';
 assert.equal((await owner.read()).kairoseki,renamed?'5':'10');
 const old=await actor(f,'Duplicado');
 await f.pool.query('UPDATE mare_game.characters SET name=$2 WHERE id=$1',[owner.character.id,'Duplicado']);
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.characters WHERE name=$1',['Duplicado'])).rows[0].n,2);
 await old.send(await old.input('Nome Único'));
 assert.equal((await old.read()).profile.identity.name,'Nome Único');
}));

test('a failed audit rolls back nickname and Kairoseki together and permits a safe retry',()=>authDatabase(async f=>{
 const owner=await actor(f,'Antes'),request=await owner.input('Depois');
 await f.pool.query("CREATE FUNCTION mare_game.fail_rename() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'fixture persistence failure'; END $$; CREATE TRIGGER fail_rename BEFORE INSERT ON mare_game.profile_events FOR EACH ROW EXECUTE FUNCTION mare_game.fail_rename()");
 await assert.rejects(owner.send(request));
 assert.equal((await owner.read()).profile.identity.name,'Antes');
 assert.equal((await owner.read()).kairoseki,'10');
 await f.pool.query('DROP TRIGGER fail_rename ON mare_game.profile_events');
 await owner.send(request);
 assert.equal((await owner.read()).profile.identity.name,'Depois');
 assert.equal((await owner.read()).kairoseki,'5');
}));
