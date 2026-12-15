import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {copyFile,mkdtemp,readdir,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';
import {applyMigrations} from '../../apps/game-server/src/db/migrations.js';
import {readWorld} from '../../apps/game-server/src/characters/world.js';
import {authDatabase} from './auth-support.mjs';

const require=createRequire(import.meta.url),rules=require('../../world-catalog.cjs').load();
const previous='6101ad3f21b66e11a5240d321dbe23502fccf46375c0422d0e80c88477393958';
const promoted='297a22af6b9ac7cb1295798d9f8a590a4c228f5016bf4cc35a1408010984022a';
const unknown='f'.repeat(64),migration='0125_navigation_origin_escape.sql';
const source=new URL('../../apps/game-server/migrations/',import.meta.url);
const started=new Date('2026-12-01T12:00:00.000Z');

test('navigation origin escape promotes only the known hash and preserves routes, leases and weekly returns on replay',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'mare-navigation-origin-'));
 try{
  const migrations=(await readdir(source)).filter(name=>name.endsWith('.sql')).sort();
  for(const name of migrations.filter(name=>name<migration))
   await copyFile(new URL(name,source),join(directory,name));
  await authDatabase(async({pool,service})=>{
   const fixtures:Array<{id:string;hash:string;mapId:'dawn'|'lobby'|'conchas';position:{x:number;y:number};path:Array<{x:number;y:number}>}>=[];
   for(const [name,mapId,hash] of [
    ['Navigation one','dawn',previous],['Navigation two','lobby',previous],
    ['Navigation three','conchas',promoted],['Navigation four','dawn',unknown],
   ] as const){
    const session=await service.login(randomUUID()+'@example.invalid','fixture');
    const hero=await service.createCharacter(session.token,{name,classId:'sword',factionId:'pirate'});
    await service.acquireControl(session.token,hero.id);
    const position={...rules.maps[mapId].spawn};
    const path=[{x:position.x+12.5,y:position.y+4.25},{x:position.x+24,y:position.y+8.5}];
    await pool.query(`INSERT INTO mare_game.character_world(character_id,rules_hash,map_id,area,x,y,path,speed,direction,started_at,motion_until)
     VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,123.45,'left',$8,$8::timestamptz+interval '60 seconds')`,
     [hero.id,hash,mapId,mapId==='lobby'?null:mapId==='conchas'?'swamp':'beach',position.x,position.y,JSON.stringify(path),started]);
    await pool.query(`UPDATE mare_game.character_control SET expires_at=$2::timestamptz+interval '45 seconds',
     background_until=$2::timestamptz+interval '30 seconds' WHERE character_id=$1`,[hero.id,started]);
    await pool.query(`UPDATE mare_game.app_sessions SET expires_at=$2::timestamptz+interval '3 minutes',
     idle_expires_at=$2::timestamptz+interval '2 minutes' WHERE id=(SELECT session_id FROM mare_game.character_control WHERE character_id=$1)`,[hero.id,started]);
    fixtures.push({id:hero.id,hash,mapId,position,path});
   }
   const owner=(await pool.query('SELECT account_id FROM mare_game.characters WHERE id=$1',[fixtures[0]!.id])).rows[0].account_id;
   const event=randomUUID(),returnBattle={rulesHash:'battle-snapshot-must-survive',hp:43,energy:71,pending:{targetId:'saved-target',remaining:.3}};
   await pool.query(`INSERT INTO mare_game.weekly_boss_events(id,mode,map_id,cycle_key,config,simulation,created_by,opened_at,closes_at)
    VALUES($1,'test','quest-dungeons','2026-12-01','{}','{}',$2,$3,$3::timestamptz+interval '15 minutes')`,[event,owner,started]);
   await pool.query(`INSERT INTO mare_game.weekly_boss_members(character_id,event_id,control_epoch,return_world,return_battle)
    SELECT w.character_id,$1,c.epoch,jsonb_build_object('rulesetId','original-world-v1','rulesHash',w.rules_hash,'mapId',w.map_id,'area',w.area,
    'position',jsonb_build_object('x',w.x,'y',w.y),'path',w.path,'speed',w.speed,'direction',w.direction,
    'serverNow','2026-12-01T12:00:00.000Z','motionUntil','2026-12-01T12:01:00.000Z'),$2::jsonb
    FROM mare_game.character_world w JOIN mare_game.character_control c USING(character_id)`,[event,JSON.stringify(returnBattle)]);
   const worlds=async()=>(await pool.query('SELECT * FROM mare_game.character_world ORDER BY character_id')).rows;
   const returns=async()=>(await pool.query('SELECT * FROM mare_game.weekly_boss_members ORDER BY character_id')).rows;
   const leases=async()=>({
    controls:(await pool.query('SELECT * FROM mare_game.character_control ORDER BY character_id')).rows,
    sessions:(await pool.query('SELECT * FROM mare_game.app_sessions ORDER BY id')).rows,
    characters:(await pool.query('SELECT * FROM mare_game.characters ORDER BY id')).rows,
   });
   const before=await worlds(),beforeReturns=await returns(),beforeLeases=await leases();
   const expected=before.map(row=>({...row,rules_hash:row.rules_hash===previous?promoted:row.rules_hash}));
   const expectedReturns=beforeReturns.map(row=>({...row,return_world:{...row.return_world,
    rulesHash:row.return_world.rulesHash===previous?promoted:row.return_world.rulesHash}}));
   await copyFile(new URL(migration,source),join(directory,migration));
   assert.deepEqual(await applyMigrations(pool,directory),[migration],'only the additive migration is pending');
   assert.equal((await worlds()).find(row=>row.character_id===fixtures[0]!.id).rules_hash,promoted,
    'the historical migration retains its audited navigation signature');
   assert.deepEqual(await worlds(),expected,'all coordinates, paths, speed, direction and motion clocks remain unchanged');
   assert.deepEqual(await returns(),expectedReturns,'only the saved world hash changes, never the boss return battle or route');
   assert.deepEqual(await leases(),beforeLeases,'control epochs, tokens, background grants, session validity and character versions survive');
   await pool.query(await readFile(new URL(migration,source),'utf8'));
   assert.deepEqual(await worlds(),expected,'the SQL itself is idempotent');
   assert.deepEqual(await returns(),expectedReturns);
   assert.deepEqual(await leases(),beforeLeases);
   assert.deepEqual(await applyMigrations(pool,directory),[],'migration history also makes a second deployment a no-op');
   // Keep the historical target checks above separate from compatibility with
   // today's reader, which also requires the later Chronicles world migration.
   const remaining=migrations.filter(name=>name>migration);
   for(const name of remaining)await copyFile(new URL(name,source),join(directory,name));
   assert.deepEqual(await applyMigrations(pool,directory),remaining);
   assert.deepEqual(await applyMigrations(pool,directory),[]);
   const currentWorlds=expected.map(row=>({...row,rules_hash:row.rules_hash===promoted?rules.rulesHash:row.rules_hash}));
   const currentReturns=expectedReturns.map(row=>({...row,return_world:{...row.return_world,
    rulesHash:row.return_world.rulesHash===promoted?rules.rulesHash:row.return_world.rulesHash}}));
   assert.deepEqual(await worlds(),currentWorlds,'successor migrations promote only known world signatures');
   assert.deepEqual(await returns(),currentReturns,'the saved weekly return receives the same known signature promotion');assert.deepEqual(await leases(),beforeLeases);
   const client=await pool.connect();try{
    for(const fixture of fixtures.filter(f=>f.hash!==unknown)){
     const world=await readWorld(client,fixture.id,started);
     assert.ok(world,'the normal authoritative reader accepts the migrated or already-current world');
     assert.equal(world.rulesHash,rules.rulesHash);assert.equal(world.mapId,fixture.mapId);
     assert.deepEqual(world.position,fixture.position);assert.deepEqual(world.path,fixture.path);
     assert.equal(world.speed,123.45);assert.equal(world.direction,'left');
     assert.equal(world.motionUntil,'2026-12-01T12:00:45.000Z','the preserved lease still limits movement');
    }
    await assert.rejects(readWorld(client,fixtures.find(f=>f.hash===unknown)!.id,started),{code:'world_rules_changed'});
   }finally{client.release();}
   assert.deepEqual(await worlds(),currentWorlds,'normal reads do not rewrite the preserved route');
   assert.deepEqual(await returns(),currentReturns);assert.deepEqual(await leases(),beforeLeases);
  },directory);
 }finally{await rm(directory,{recursive:true,force:true});}
});
