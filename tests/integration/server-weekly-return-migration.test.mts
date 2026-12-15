import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {authDatabase} from './auth-support.mjs';
import {readWorld,storeWorld} from '../../apps/game-server/src/characters/world.js';
import {readFile,readdir,mkdtemp,copyFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {applyMigrations} from '../../apps/game-server/src/db/migrations.js';
const previous='297a22af6b9ac7cb1295798d9f8a590a4c228f5016bf4cc35a1408010984022a';
const promoted='0eba66c7c8fcdd663d8cdcfcc1155f76a6fc7430375192ffd1b3a0722a4d98c1';
const migrationName='0137_weekly_boss_return_world.sql',source=new URL('../../apps/game-server/migrations/',import.meta.url);
const migration=new URL(migrationName,source);
const queryRows=async(c:any,table:string)=>(await c.query(`SELECT to_jsonb(t) data FROM mare_game.${table} t ORDER BY to_jsonb(t)::text`)).rows.map((r:any)=>r.data);
const W=createRequire(import.meta.url)('../../world-catalog.cjs').load();
test('weekly return migration promotes only the audited signature and preserves complete snapshots on replay and rollback',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'mare-weekly-return-'));
 const files=(await readdir(source)).filter(name=>/^\d{4}_.+\.sql$/.test(name)).sort();
 try{
  for(const name of files.filter(name=>name<migrationName))await copyFile(new URL(name,source),join(directory,name));
  await authDatabase(async f=>{
 const actors=[];const started=new Date('2026-12-01T12:00:00.000Z');
 for(const hash of [previous,promoted,'f'.repeat(64)]){
  const login=await f.service.login(randomUUID()+'@example.invalid','fixture');
  const hero=await f.service.createCharacter(login.token,{name:'Return '+randomUUID().slice(0,8),classId:'sword',factionId:'pirate'});
  const control=await f.service.acquireControl(login.token,hero.id),account=(await f.service.me(login.token)).account.id;
  const event=randomUUID(),world={rulesetId:'original-world-v1',rulesHash:hash,mapId:'lobby',area:null,position:{...W.maps.lobby.spawn},path:[{x:W.maps.lobby.spawn.x+24,y:W.maps.lobby.spawn.y}],speed:120,direction:'right',serverNow:started.toISOString(),motionUntil:'2026-12-01T12:01:00.000Z'};
  await f.pool.query(`INSERT INTO mare_game.weekly_boss_events(id,mode,status,map_id,cycle_key,config,simulation,created_by,opened_at,closes_at,ended_at) VALUES($1,'test','cancelled','quest-dungeons','2026-12-01','{}','{}',$2,$3,$3::timestamptz+interval '15 minutes',$3::timestamptz+interval '5 minutes')`,[event,account,started]);
  await f.pool.query(`INSERT INTO mare_game.weekly_boss_members(character_id,event_id,control_epoch,return_world,return_battle) VALUES($1,$2,$3,$4,$5)`,[hero.id,event,control.epoch,world,{rulesHash:'historical-battle',hp:43,energy:71,cooldowns:[7,3],pending:{targetId:'saved-target',remaining:.3}}]);
  const client=await f.pool.connect();try{await storeWorld(client,hero.id,{...world,rulesHash:promoted} as any);}finally{client.release();}
  actors.push({...hero,hash});
 }
 const before=await queryRows(f.pool,'weekly_boss_members'),worldsBefore=await queryRows(f.pool,'character_world');
 const client=await f.pool.connect();try{
  await client.query('BEGIN');
  const unaffected=['weekly_boss_events','character_world','character_battles','characters','character_control','app_sessions','character_progression','game_inventory','character_commands'];
  const preserved:Record<string,any>={};for(const table of unaffected)preserved[table]=await queryRows(client,table);
  const sql=await readFile(migration,'utf8');await client.query(sql);
  const expected=before.map((row:any)=>({...row,return_world:row.return_world.rulesHash===previous?{...row.return_world,rulesHash:promoted}:row.return_world}));
  const order=(a:any,b:any)=>a.character_id.localeCompare(b.character_id);
  assert.deepEqual((await queryRows(client,'weekly_boss_members')).sort(order),expected.sort(order),'only the known hash changes; current and unknown snapshots keep every nested value');
  for(const table of unaffected)assert.deepEqual(await queryRows(client,table),preserved[table],table+' remains unchanged');
  await client.query(sql);
  assert.deepEqual((await queryRows(client,'weekly_boss_members')).sort(order),expected,'replaying the migration cannot rewrite routes, clocks, battle state or receipts');
  await client.query('ROLLBACK');
 }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
 assert.deepEqual(await queryRows(f.pool,'weekly_boss_members'),before,'rollback leaves every original saved return intact');
 assert.deepEqual(await queryRows(f.pool,'character_world'),worldsBefore);
 // Keep the immutable 0137 target distinct from any later catalog releases.
 assert.deepEqual(await applyMigrations(f.pool),files.filter(name=>name>=migrationName));
 assert.deepEqual(await applyMigrations(f.pool),[],'the real migration ledger makes redeployment a no-op');
 const restoredClient=await f.pool.connect();try{
  await restoredClient.query('BEGIN');
  for(const actor of actors){
   const world=(await restoredClient.query('SELECT return_world FROM mare_game.weekly_boss_members WHERE character_id=$1',[actor.id])).rows[0].return_world;
   await storeWorld(restoredClient,actor.id,world);
   if(actor.hash==='f'.repeat(64))await assert.rejects(readWorld(restoredClient,actor.id,started),{code:'world_rules_changed'});
   else {const restored=await readWorld(restoredClient,actor.id,started);assert.equal(restored!.rulesHash,W.rulesHash);assert.deepEqual(restored!.position,world.position);assert.deepEqual(restored!.path,world.path);assert.equal(restored!.speed,world.speed);assert.equal(restored!.direction,world.direction);assert.equal(restored!.motionUntil,world.motionUntil);}
  }
  await restoredClient.query('ROLLBACK');
 }catch(error){await restoredClient.query('ROLLBACK');throw error;}finally{restoredClient.release();}
  },directory);
 }finally{await rm(directory,{recursive:true,force:true});}
});
