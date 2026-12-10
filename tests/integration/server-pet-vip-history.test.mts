import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {characterCommandSchema} from '@mare/shared';
import {authDatabase,seedKairoseki} from './auth-support.mjs';
import {readEquippedPets} from '../../apps/game-server/src/characters/pets.js';
import {applyMigrations} from '../../apps/game-server/src/db/migrations.js';
import {buyKairosekiProduct} from '../../apps/game-server/src/characters/kairoseki-shop.js';

test('migration recognizes only exact historical VIP receipt hashes, excludes other products and wrong versions, and never revives revocations',()=>authDatabase(async({service,pool})=>{
 const legacyBuyer=async(product:string,patch:'version'|'hash'|null=null)=>{
  const login=await service.login(randomUUID()+'@example.invalid','fixture'),c=await service.createCharacter(login.token,{name:'Compra anterior',classId:'sword',factionId:'pirate'}),control=await service.acquireControl(login.token,c.id);
  const act=async(action:string,payload:object={})=>service.command(login.token,c.id,characterCommandSchema.parse({action,payload,requestId:randomUUID(),expectedVersion:(await service.characterState(login.token,c.id)).version,control:{epoch:control.epoch,token:control.token}}));
  await act('items.initialize');await seedKairoseki(pool,c.id,20);const purchase=await act('kairoseki.buy',{product});
  const accountId=(await pool.query('SELECT account_id FROM mare_game.characters WHERE id=$1',[c.id])).rows[0].account_id;
  // Preserve the real committed debit and its original hash. Remove only the
  // new pet projection/source to reproduce the exact pre-pet receipt format.
  await pool.query('DELETE FROM mare_game.account_pet_entitlement_sources WHERE account_id=$1',[accountId]);
  await pool.query("UPDATE mare_game.character_commands SET result=result-'pets' WHERE character_id=$1 AND request_id=$2",[c.id,purchase.requestId]);
  if(patch==='version')await pool.query("UPDATE mare_game.character_commands SET result=jsonb_set(result,'{state,version}',to_jsonb((result->'state'->>'version')::bigint+1)) WHERE character_id=$1 AND request_id=$2",[c.id,purchase.requestId]);
  if(patch==='hash')await pool.query('UPDATE mare_game.character_commands SET request_hash=$3 WHERE character_id=$1 AND request_id=$2',[c.id,purchase.requestId,'f'.repeat(64)]);
  await pool.query("UPDATE mare_game.account_kairoseki SET vip_until=clock_timestamp()-interval '1 day' WHERE account_id=$1",[accountId]);
  return {id:c.id,accountId,login,requestId:purchase.requestId,product};
 };
 const seven=await legacyBuyer('vip-7d'),thirty=await legacyBuyer('vip-30d'),boost=await legacyBuyer('xp-1h'),wrongVersion=await legacyBuyer('vip-7d','version'),unknown=await legacyBuyer('vip-30d','hash');
 const unlocked=async(a:any)=>(await service.petsState(a.login.token,a.id)).pets?.entries.find((p:any)=>p.id==='chouchou')?.unlocked;
 for(const a of [seven,thirty,boost,wrongVersion,unknown])assert.equal(await unlocked(a),false);
 const migration=await readFile(new URL('../../apps/game-server/migrations/0135_pets.sql',import.meta.url),'utf8');
 await pool.query(migration);
 for(const a of [seven,thirty]){
  assert.equal(await unlocked(a),true,'only a verified VIP product hash provides historical purchase evidence');
  const source=(await pool.query('SELECT * FROM mare_game.account_pet_entitlement_sources WHERE account_id=$1',[a.accountId])).rows[0];
  assert.equal(source.product_id,a.product);assert.equal(source.source_key,'kairoseki:'+a.id+':'+a.requestId);
  assert.equal(source.origin,'vip_purchase');assert.equal(source.created_by,'migration:0135_pets');assert.match(source.evidence,/SHA-256/);
 }
 for(const a of [boost,wrongVersion,unknown])assert.equal(await unlocked(a),false);
 const client=await pool.connect();
 try{
  const {revokeVerifiedVipPurchase}=await import('../../apps/game-server/src/characters/pets.js');
  await client.query('BEGIN');await revokeVerifiedVipPurchase(client,{accountId:seven.accountId,sourceKey:'kairoseki:'+seven.id+':'+seven.requestId,reason:'Proven cancellation of the historical VIP purchase',operator:'test-admin'});await client.query('COMMIT');
 }finally{client.release();}
 await pool.query(migration);assert.equal(await unlocked(seven),false);assert.equal(await unlocked(thirty),true);
 assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.account_pet_entitlement_sources')).rows[0].n,2);
}));

test('verified historical VIP sources are auditable, idempotent and independently revocable on the account',()=>authDatabase(async({service,pool})=>{
 const module=await import('../../apps/game-server/src/characters/pets.js') as any;
 assert.equal(typeof module.recognizeVerifiedVipPurchase,'function','Administrative verified purchase recognition exists');
 const login=await service.login(randomUUID()+'@example.invalid','fixture'),character=await service.createCharacter(login.token,{name:'Historico',classId:'sword',factionId:'pirate'});
 const accountId=(await pool.query('SELECT account_id FROM mare_game.characters WHERE id=$1',[character.id])).rows[0].account_id;
 const client=await pool.connect();
 try{
  const record={accountId,sourceKey:'receipt:legacy-17',product:'vip-7d',evidence:'Verified order receipt legacy-17 for a VIP product',operator:'test-admin'};
  await client.query('BEGIN');assert.equal(await module.recognizeVerifiedVipPurchase(client,record),true);await client.query('COMMIT');
  const foreignLogin=await service.login(randomUUID()+'@example.invalid','fixture');
  const foreignCharacter=await service.createCharacter(foreignLogin.token,{name:'OutraConta',classId:'healer',factionId:'marine'});
  const foreignAccount=(await pool.query('SELECT account_id FROM mare_game.characters WHERE id=$1',[foreignCharacter.id])).rows[0].account_id;
  assert.notEqual(foreignAccount,accountId);
  await client.query('BEGIN');await assert.rejects(module.recognizeVerifiedVipPurchase(client,{...record,accountId:foreignAccount}),{code:'pet_vip_evidence_conflict'});await client.query('ROLLBACK');
  await client.query('BEGIN');assert.equal(await module.recognizeVerifiedVipPurchase(client,record),false);await client.query('COMMIT');
  assert.equal((await service.petsState(login.token,character.id)).pets?.entries.find((p:any)=>p.id==='chouchou')?.unlocked,true);
  await client.query('BEGIN');assert.equal(await module.recognizeVerifiedVipPurchase(client,{...record,sourceKey:'receipt:legacy-19',product:'vip-30d'}),true);await client.query('COMMIT');
  await client.query('BEGIN');await module.revokeVerifiedVipPurchase(client,{accountId,sourceKey:record.sourceKey,reason:'Confirmed cancellation of legacy-17',operator:'test-admin'});await client.query('COMMIT');
  assert.equal((await service.petsState(login.token,character.id)).pets?.entries.find((p:any)=>p.id==='chouchou')?.unlocked,true);
  await client.query('BEGIN');await module.revokeVerifiedVipPurchase(client,{accountId,sourceKey:'receipt:legacy-19',reason:'Confirmed cancellation of legacy-19',operator:'test-admin'});await client.query('COMMIT');
  assert.equal((await service.petsState(login.token,character.id)).pets?.entries.find((p:any)=>p.id==='chouchou')?.unlocked,false);
  await client.query('BEGIN');assert.equal(await module.recognizeVerifiedVipPurchase(client,record),false);await client.query('COMMIT');
  assert.equal((await service.petsState(login.token,character.id)).pets?.entries.find((p:any)=>p.id==='chouchou')?.unlocked,false);
  const audit=(await client.query('SELECT source_key,product_id,origin,evidence,created_by FROM mare_game.account_pet_entitlement_sources WHERE account_id=$1 ORDER BY source_key',[accountId])).rows;
  assert.equal(audit.length,2);assert.equal(audit[0].created_by,'test-admin');assert.equal(audit[0].origin,'verified_history');assert.match(audit[0].evidence,/legacy-17/);
  assert.equal((await client.query('SELECT count(*)::int n FROM mare_game.account_pet_entitlement_revocations WHERE account_id=$1',[accountId])).rows[0].n,2);
 }finally{await client.query('ROLLBACK');client.release();}
}));

test('runtime cannot perform administrative recognition or rewrite source history; migrations replay without changing state',()=>authDatabase(async({service,pool})=>{
 const module=await import('../../apps/game-server/src/characters/pets.js') as any;
 const login=await service.login(randomUUID()+'@example.invalid','fixture'),character=await service.createCharacter(login.token,{name:'Auditoria',classId:'healer',factionId:'marine'});
 const accountId=(await pool.query('SELECT account_id FROM mare_game.characters WHERE id=$1',[character.id])).rows[0].account_id;
 const role='pet_runtime_'+randomUUID().replaceAll('-','');await pool.query(`CREATE ROLE "${role}" NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS`);
 const client=await pool.connect();
 try{
  await pool.query((await readFile(new URL('../../infra/postgres/grant-auth.sql',import.meta.url),'utf8')).replaceAll('mare_runtime',`"${role}"`));
  await client.query('BEGIN');await client.query(`SET LOCAL ROLE "${role}"`);
  await assert.rejects(module.recognizeVerifiedVipPurchase(client,{accountId,sourceKey:'not-authorized',product:'vip-7d',evidence:'No verified administrative authority',operator:'runtime'}),{code:'pet_admin_required'});
  for(const sql of ['DELETE FROM mare_game.character_pets','UPDATE mare_game.account_pet_entitlement_sources SET evidence=\'rewritten\'','DELETE FROM mare_game.account_pet_entitlement_sources','INSERT INTO mare_game.account_pet_entitlement_revocations(account_id,source_key,reason,created_by) VALUES(gen_random_uuid(),\'forged\',\'forged\',\'runtime\')',
   `INSERT INTO mare_game.account_pet_entitlement_sources(account_id,source_key,product_id,origin,evidence,created_by) VALUES('${accountId}','forged-history','vip-7d','verified_history','forged proof','runtime')`]){
   await client.query('SAVEPOINT denied');await assert.rejects(client.query(sql),{code:'42501'});await client.query('ROLLBACK TO SAVEPOINT denied');
  }
  await client.query('ROLLBACK');
  await seedKairoseki(pool,character.id,10);const requestId=randomUUID();
  await client.query('BEGIN');await client.query(`SET LOCAL ROLE "${role}"`);
  await buyKairosekiProduct(client,character.id,'vip-7d',requestId);
  await client.query('INSERT INTO mare_game.character_commands(character_id,request_id,request_hash,result) VALUES($1,$2,$3,$4)',[character.id,requestId,'0'.repeat(64),JSON.stringify({action:'kairoseki.buy'})]);
  await client.query('COMMIT');
  assert.equal((await service.onlineState(login.token,character.id)).kairoseki,'0');
  assert.equal((await service.petsState(login.token,character.id)).pets?.entries.find((p:any)=>p.id==='chouchou')?.unlocked,true,'runtime can confirm a real VIP product without administrative insert rights');
  const before=await service.petsState(login.token,character.id);assert.deepEqual(await applyMigrations(pool),[]);
  assert.deepEqual(await service.petsState(login.token,character.id),before);
 }finally{
  await client.query('ROLLBACK');client.release();await pool.query(`DROP OWNED BY "${role}"; DROP ROLE "${role}"`);
 }
}));

test('account entitlement is reusable by separate characters without a character-specific grant',()=>authDatabase(async({service,pool})=>{
 const module=await import('../../apps/game-server/src/characters/pets.js') as any;
 assert.equal(typeof module.recognizeVerifiedVipPurchase,'function','Administrative verified purchase recognition exists');
 const login=await service.login(randomUUID()+'@example.invalid','fixture'),a=await service.createCharacter(login.token,{name:'Primeiro',classId:'sword',factionId:'pirate'});
 const accountId=(await pool.query('SELECT account_id FROM mare_game.characters WHERE id=$1',[a.id])).rows[0].account_id;
 // Current product allows one character/account. Relax ONLY that fixture constraint
 // to verify the entitlement design stays account-scoped if slots are introduced.
 await pool.query('ALTER TABLE mare_game.characters DROP CONSTRAINT characters_account_id_key');
 const second=randomUUID();await pool.query("INSERT INTO mare_game.characters(id,account_id,name,class_id,faction_id) VALUES($1,$2,'Segundo','healer','marine')",[second,accountId]);
 const client=await pool.connect();
 try{
  await client.query('BEGIN');await module.recognizeVerifiedVipPurchase(client,{accountId,sourceKey:'receipt:account-proof',product:'vip-7d',evidence:'Verified account purchase of vip-7d',operator:'test-admin'});
  await client.query("INSERT INTO mare_game.character_pet_state(character_id,equipped_pet_id) VALUES($1,'chouchou'),($2,'chouchou')",[a.id,second]);await client.query('COMMIT');
  const equipped=await readEquippedPets(client,[a.id,second]);assert.equal(equipped.get(a.id),'chouchou');assert.equal(equipped.get(second),'chouchou');
  assert.equal((await client.query('SELECT count(*)::int n FROM mare_game.character_pets WHERE character_id=ANY($1::uuid[])',[[a.id,second]])).rows[0].n,0);
 }finally{client.release();}
}));
