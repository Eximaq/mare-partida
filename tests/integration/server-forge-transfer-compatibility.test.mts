import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import {authDatabase} from './auth-support.mjs';

const engine=createRequire(import.meta.url)('../../world-battle.cjs');
// Measured on the deployed source tree at main 4ee12b77, before this update.
const previous='93adc3f46d2b5e0909b78a3bddf082e22e5be537a98270e024721cff9d9eae4a';
// Migration 0122 is immutable: its audited destination does not follow later
// runtime releases. The current engine upgrades that destination on resume.
const forgeRelease='b18149ae6ce1f96e23d80342e6d80cb995e0405bb03e154d2a644ef059c2279e';
const simulationTables=['character_battles','party_instances','weekly_boss_events'] as const;

test('forge rollout promotes only its audited predecessor and preserves ongoing saves, wallets and receipts',()=>authDatabase(async({service,pool})=>{
 for(const [index,rulesHash] of [previous,engine.rulesHash,'f'.repeat(64)].entries()){
  const login=await service.login(randomUUID()+'@example.invalid','fixture');
  const {id}=await service.createCharacter(login.token,{name:'Forja Compativel '+index,classId:'sword',factionId:'pirate'});
  await pool.query(`INSERT INTO mare_game.character_commands(character_id,request_id,request_hash,result)
   VALUES($1,$2,repeat('a',64),'{"status":"complete","reward":"already-claimed"}')`,[id,randomUUID()]);
  const simulation=engine.create('beach',{maxHP:200,maxEnergy:90},1000,()=>.5);
  Object.assign(simulation,{rulesHash,hp:31,energy:29,auto:true,attackClock:14,cooldowns:[2,4],potionReadyAt:27000,
   targetId:simulation.mobs[0].id,pending:{id:'attack',impactAt:346},projectiles:[{id:'shot',arrivesAt:347}],
   rewardIds:['already-claimed'],seq:9});
  simulation.mobs[0].hp=42;
  simulation.hunts.areas.beach.kills=17;
  const json=JSON.stringify(simulation),party=randomUUID();
  await pool.query('INSERT INTO mare_game.character_battles(character_id,simulation,control_epoch,tick_at) VALUES($1,$2,1,$3)',[id,json,'2026-12-09T10:00:00Z']);
  await pool.query('INSERT INTO mare_game.parties(id,leader_id) VALUES($1,$2)',[party,id]);
  await pool.query('INSERT INTO mare_game.party_instances(id,party_id,simulation,tick_at) VALUES($1,$2,$3,$4)',[randomUUID(),party,json,'2026-12-09T10:00:01Z']);
  await pool.query(`INSERT INTO mare_game.weekly_boss_events(id,mode,status,map_id,cycle_key,config,simulation,created_by,opened_at,closes_at,tick_at,ended_at)
   SELECT $1,'test',$5::text,'quest-dungeons','2026-12-09','{}',$2,account_id,$4::timestamptz,$4::timestamptz+interval '1 hour',$4,
    CASE WHEN $5='active' THEN NULL ELSE $4::timestamptz END FROM mare_game.characters WHERE id=$3`,
  [randomUUID(),json,id,'2026-12-09T10:00:02Z',index===0?'active':'cancelled']);
 }
 const snapshots=async()=>Object.fromEntries(await Promise.all(simulationTables.map(async table=>[table,
  (await pool.query(`SELECT to_jsonb(saved) AS data FROM mare_game.${table} saved ORDER BY ${table==='character_battles'?'character_id':'id'}`)).rows.map(row=>row.data)
 ])));
 const economy=async()=>(await pool.query(`SELECT c.id,c.state_version,to_jsonb(p) AS progression,
  (SELECT jsonb_agg(to_jsonb(command) ORDER BY request_id) FROM mare_game.character_commands command WHERE command.character_id=c.id) AS receipts
  FROM mare_game.characters c JOIN mare_game.character_progression p ON p.character_id=c.id ORDER BY c.id`)).rows;
 const before=await snapshots(),beforeEconomy=await economy();
 const migration=await readFile(new URL('../../apps/game-server/migrations/0122_forge_transfer_compatibility.sql',import.meta.url),'utf8');
 await pool.query(migration);
 const after=await snapshots();
 for(const table of simulationTables){
  const promoted=before[table].find((row:any)=>row.simulation.rulesHash===previous);
  const key=table==='character_battles'?'character_id':'id';
  assert.equal(after[table].find((row:any)=>row[key]===promoted[key]).simulation.rulesHash,forgeRelease,table);
  assert.deepEqual(after[table],before[table].map((row:any)=>row.simulation.rulesHash===previous
   ?{...row,simulation:{...row.simulation,rulesHash:forgeRelease}}:row),table+' preserves every other saved value');
  for(const row of after[table]){
   const saved=row.simulation,resumed=structuredClone(saved),unknown=saved.rulesHash==='f'.repeat(64);
   engine.upgradeBalance(resumed);
   const expected=unknown?saved:{...saved,rulesHash:engine.rulesHash};
   assert.deepEqual(resumed,expected,table+' resumes the migrated signature without resetting combat');
   engine.upgradeBalance(resumed);
   assert.deepEqual(resumed,expected,table+' runtime upgrade is idempotent');
   if(unknown)assert.throws(()=>engine.step(resumed,{dt:0}),/battle_rules_changed/,
    table+' keeps an unknown simulation blocked');
  }
 }
 assert.deepEqual(await economy(),beforeEconomy,'compatibility cannot spend currency or change command receipts/version');
 await pool.query(migration);
 assert.deepEqual(await snapshots(),after,'reapplying the migration cannot restart an encounter');
 assert.deepEqual(await economy(),beforeEconomy);
}));
