import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {copyFile,mkdtemp,readdir,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {authDatabase} from './auth-support.mjs';
import {readWorlds} from '../../apps/game-server/src/characters/world.js';
import {applyMigrations} from '../../apps/game-server/src/db/migrations.js';

const require=createRequire(import.meta.url),rules=require('../../world-catalog.cjs').load();
const previous='98ff72670e18197a4cf309336da876b204b0c166bb59af56e1ba51e12a77f15e';
const promoted='6101ad3f21b66e11a5240d321dbe23502fccf46375c0422d0e80c88477393958';
const migration=new URL('../../apps/game-server/migrations/0101_good_valley_map.sql',import.meta.url);
const source=new URL('../../apps/game-server/migrations/',import.meta.url);

test('Good Valley promotes the known world signature once and preserves all saved routes and return snapshots',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'mare-good-valley-'));
 try{
  const migrations=(await readdir(source)).filter(name=>name.endsWith('.sql')).sort();
  // Leave Chronicles pending so its real successor migration can run after the
  // historical Good Valley and navigation transitions have been asserted.
  for(const name of migrations.filter(name=>name<'0130_chronicles.sql'))
   await copyFile(new URL(name,source),join(directory,name));
  await authDatabase(async({pool})=>{
  const fixtures=[];
  for(const mapId of ['lobby','dawn','conchas','rare','syrup'])for(const hash of [previous,rules.rulesHash,'f'.repeat(64)])
    fixtures.push({id:randomUUID(),mapId,hash,spawn:rules.maps[mapId].spawn});
  const encoded=JSON.stringify(fixtures);
  await pool.query(`INSERT INTO mare_game.accounts(id,provider,subject)
    SELECT (f->>'id')::uuid,'test-good-valley',f->>'id' FROM jsonb_array_elements($1::jsonb) f`,[encoded]);
  await pool.query(`INSERT INTO mare_game.characters(id,account_id,name,class_id,faction_id,state_version)
    SELECT (f->>'id')::uuid,(f->>'id')::uuid,'Valley traveller','sword','pirate',7 FROM jsonb_array_elements($1::jsonb) f`,[encoded]);
  await pool.query(`INSERT INTO mare_game.character_world(character_id,rules_hash,map_id,area,x,y,path,speed,direction,started_at,motion_until)
    SELECT (f->>'id')::uuid,f->>'hash',f->>'mapId',CASE f->>'mapId' WHEN 'lobby' THEN NULL WHEN 'dawn' THEN 'beach' WHEN 'conchas' THEN 'swamp' ELSE f->>'mapId' END,
    (f#>>'{spawn,x}')::float8,(f#>>'{spawn,y}')::float8,'[{"x":1536,"y":1712}]',123,'left',
    '2026-12-01T12:00:00Z','2026-12-01T12:01:00Z' FROM jsonb_array_elements($1::jsonb) f`,[encoded]);
  const event=randomUUID();
  await pool.query(`INSERT INTO mare_game.weekly_boss_events(id,mode,map_id,cycle_key,config,simulation,created_by,opened_at,closes_at)
    VALUES($1,'test','quest-dungeons','2026-12-01','{}','{}',$2,'2026-12-01T12:00:00Z','2026-12-01T12:15:00Z')`,[event,fixtures[0]!.id]);
  await pool.query(`INSERT INTO mare_game.weekly_boss_members(character_id,event_id,control_epoch,return_world,return_battle)
    SELECT character_id,$1,1,jsonb_build_object('rulesetId','original-world-v1','rulesHash',rules_hash,'mapId',map_id,'area',area,
    'position',jsonb_build_object('x',x,'y',y),'path',path,'speed',speed,'direction',direction,
    'serverNow','2026-12-01T12:00:00.000Z','motionUntil','2026-12-01T12:01:00.000Z'),'{}'::jsonb FROM mare_game.character_world`,[event]);
  const worlds=async()=>(await pool.query('SELECT * FROM mare_game.character_world ORDER BY character_id')).rows;
  const returns=async()=>(await pool.query('SELECT * FROM mare_game.weekly_boss_members ORDER BY character_id')).rows;
  const before=await worlds(),beforeReturns=await returns(),sql=await readFile(migration,'utf8');
  const expected=before.map(row=>({...row,rules_hash:row.rules_hash===previous?promoted:row.rules_hash}));
  const expectedReturns=beforeReturns.map(row=>({...row,return_world:{...row.return_world,
    rulesHash:row.return_world.rulesHash===previous?promoted:row.return_world.rulesHash}}));
  await pool.query(sql);
  assert.deepEqual(await worlds(),expected,'map, coordinates, path, speed and clocks survive the additive map');
  assert.deepEqual(await returns(),expectedReturns,'a later event exit must restore the same route with the Good Valley signature');
  await pool.query(sql);
  assert.deepEqual(await worlds(),expected);assert.deepEqual(await returns(),expectedReturns);
  // The historical map migration retains its original target. Navigation and
  // Chronicles then promote the known signatures before today's reader runs.
  await pool.query(await readFile(new URL('../../apps/game-server/migrations/0125_navigation_origin_escape.sql',import.meta.url),'utf8'));
  const remaining=migrations.filter(name=>name>='0130_chronicles.sql');
  for(const name of remaining)await copyFile(new URL(name,source),join(directory,name));
  assert.deepEqual(await applyMigrations(pool,directory),remaining);
  assert.deepEqual(await applyMigrations(pool,directory),[]);
  assert.deepEqual(await worlds(),before.map(row=>({...row,rules_hash:row.rules_hash===previous?rules.rulesHash:row.rules_hash})),
   'successor migrations preserve the route and promote only its known signature');
  const client=await pool.connect();try{
    const restored=await readWorlds(client,fixtures.filter(f=>f.hash===previous).map(f=>f.id));
    assert.equal(restored.size,5,'the server resumes each migrated map');
    await assert.rejects(readWorlds(client,fixtures.filter(f=>f.hash==='f'.repeat(64)).map(f=>f.id)),{code:'world_rules_changed'});
  }finally{client.release();}
  },directory);
 }finally{await rm(directory,{recursive:true,force:true});}
});
