import {test} from 'node:test';
import {copyFile,readFile,mkdir,mkdtemp,readdir,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {authDatabase} from './auth-support.mjs';
import {applyMigrations,isDatabaseReady,inspectMigrationPlan} from '../../apps/game-server/src/db/migrations.js';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';

for(const branch of ['0135','0137'])test(branch+' beta pet saves survive migration rollback, retry and a full server read', async()=>{
 const directory=new URL('../../apps/game-server/migrations/',import.meta.url);
 const names=(await readdir(directory)).filter(name=>name.endsWith('.sql')).sort();
 const folder=await mkdtemp(join(tmpdir(),'mare-legacy-pets-'));
 try{
  for(const name of names)if(name<branch&&name!=='0120_manual_duels.sql')
   await copyFile(new URL(name,directory),join(folder,name));
  const original=await readFile(new URL('../fixtures/0135_pets.sql',import.meta.url),'utf8');
  await writeFile(join(folder,branch+'_pets.sql'),original.replace('migration:0135_pets','migration:'+branch+'_pets'));
  await authDatabase(async f=>{
   const login=await f.service.login(randomUUID()+'@example.invalid','fixture');
   const c=await f.service.createCharacter(login.token,{name:'Teste Beta',classId:'sword',factionId:'pirate'});
   const lease=await f.service.acquireControl(login.token,c.id);
   const read=()=>f.service.onlineState(login.token,c.id);
   await f.service.command(login.token,c.id,{requestId:randomUUID(),expectedVersion:(await read()).state.version,action:'items.initialize',payload:{},control:{epoch:lease.epoch,token:lease.token}});
   const items=['gonbe','karoo','kung_fu_dugong','salome','komachiyo','onimaru'].map((petSpecies,i)=>({id:randomUUID(),def:276+i,petSpecies,materialId:'pet_fragment_'+petSpecies,binding:'character',boundToCharacter:c.id,qty:20+i,locked:false,plus:0,level:1,obtainedAt:1}));
   await f.pool.query("UPDATE mare_game.game_inventory SET inventory=inventory||$2::jsonb WHERE character_id=$1",[c.id,JSON.stringify(items)]);
   await f.pool.query("INSERT INTO mare_game.character_pets(character_id,pet_id,source,evidence) VALUES ($1,'gonbe','admin',$2)",[c.id,{operator:'test-only'}]);
   await f.pool.query("INSERT INTO mare_game.character_pet_state(character_id,equipped_pet_id) VALUES ($1,'gonbe')",[c.id]);
   const snapshot=async()=>{const result:Record<string,unknown>={}; for(const t of ['character_pets','character_pet_state','game_inventory','character_commands','character_progression','game_inventory_events','character_pet_rewards','account_pet_entitlement_sources','characters']) result[t]=(await f.pool.query('SELECT to_jsonb(t) AS data FROM mare_game.'+t+' t ORDER BY to_jsonb(t)::text')).rows;return result};
   const before=await snapshot(), history=(await f.pool.query('SELECT * FROM mare_meta.schema_migrations ORDER BY name')).rows;
   assert.equal(history.length,branch==='0135'?134:136);
   assert.equal(await isDatabaseReady(f.pool),false);
   // Even a correct receipt cannot certify a partially restored schema.
   await f.pool.query('ALTER TABLE mare_game.character_pet_rewards RENAME TO missing_pet_rewards');
   try{
    await assert.rejects(inspectMigrationPlan(f.pool),/Incomplete pet schema/);
    await assert.rejects(applyMigrations(f.pool),/Incomplete pet schema/);
    assert.deepEqual((await f.pool.query('SELECT * FROM mare_meta.schema_migrations ORDER BY name')).rows,history);
   }finally{
    await f.pool.query('ALTER TABLE mare_game.missing_pet_rewards RENAME TO character_pet_rewards');
   }
   const inspection=await inspectMigrationPlan(f.pool);
   assert.deepEqual(inspection.pending.map(m=>m.name),['0120_manual_duels.sql',...names.filter(name=>name>=branch)]);
   assert.deepEqual(inspection.applied,history.map(({name,checksum})=>({name,checksum})));
   assert.deepEqual(await snapshot(),before);
   const broken=join(folder,'broken');
   await mkdir(broken);
   for(const name of names)await copyFile(new URL(name,directory),join(broken,name));
   await writeFile(join(broken,'0140_test_rollback.sql'),"SELECT 1/0;");
   await assert.rejects(applyMigrations(f.pool,broken),{code:'22012'});
   assert.deepEqual((await f.pool.query('SELECT * FROM mare_meta.schema_migrations ORDER BY name')).rows,history);
   assert.deepEqual(await snapshot(),before);
   const applied=await applyMigrations(f.pool);
   assert.deepEqual(applied,['0120_manual_duels.sql',...names.filter(name=>name>=branch)]);
   assert.equal(await isDatabaseReady(f.pool),true);
   assert.deepEqual((await inspectMigrationPlan(f.pool)).pending,[]);
   assert.deepEqual(await snapshot(),before);
   assert.deepEqual(await applyMigrations(f.pool),[]);
   const records=(await f.pool.query('SELECT * FROM mare_meta.schema_migrations ORDER BY name')).rows;
   assert.deepEqual(records.filter(row=>history.some(h=>h.name===row.name)),history);
   const result=await read();
   assert.ok(result.originalInventory);
   for(const original of items)assert.deepEqual(result.originalInventory.inventory.find((i:any)=>i.id===original.id),original);
   assert.deepEqual(await snapshot(),before);

  },folder);
 }finally{await rm(folder,{recursive:true,force:true});}
});

test('a separately numbered beta requires its exact SQL directory and intact pet tables',async()=>{
 const directory=new URL('../../apps/game-server/migrations/',import.meta.url);
 const folder=await mkdtemp(join(tmpdir(),'mare-operator-pets-'));
 try{
  for(const name of await readdir(directory))if(name.endsWith('.sql')&&name<'0135'&&name!=='0120_manual_duels.sql')
   await copyFile(new URL(name,directory),join(folder,name));
  await copyFile(new URL('../fixtures/0135_pets.sql',import.meta.url),join(folder,'0162_pets.sql'));
  await authDatabase(async f=>{
   await assert.rejects(applyMigrations(f.pool),/Migration history mismatch/);
   assert.deepEqual(await applyMigrations(f.pool,folder),[]);
   await f.pool.query('ALTER TABLE mare_game.character_pet_rewards RENAME TO missing_pet_rewards');
   await assert.rejects(applyMigrations(f.pool,folder),/Incomplete pet schema/);
  },folder);
 }finally{await rm(folder,{recursive:true,force:true});}
});
