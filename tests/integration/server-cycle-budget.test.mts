import {test} from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';import {mkdtemp,rm} from 'node:fs/promises';import {join} from 'node:path';import {tmpdir} from 'node:os';
import {authDatabase} from './auth-support.mjs';import {applyMigrations} from '../../apps/game-server/src/db/migrations.js';
import {copyMapMigrations} from './historical-map-migrations.mjs';
test('mask acceleration upgrade preserves all state and only promotes the audited world hash once',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'mare-cycle-migration-'));
 const source=new URL('../../apps/game-server/migrations/',import.meta.url);
 try {
  await copyMapMigrations(source,directory,'0000','0033');
  await authDatabase(async f=>{
   // Seed the historical position directly. Today's world command projects tables introduced after this migration.
   const hashes=['2a2da1585a641e586ade3e544c858a3e630af3f93691fd00a84e7434bb7ce27c','a'.repeat(64)];
   const ids:string[]=[];
   for(const [index,hash] of hashes.entries()){
    const login=await f.service.login(randomUUID()+'@example.invalid','fixture');
    const character=await f.service.createCharacter(login.token,{name:'Upgrade '+index,classId:'sword',factionId:'pirate'});
    ids.push(character.id);
    await f.pool.query(`INSERT INTO mare_game.character_world
     (character_id,rules_hash,map_id,x,y,speed,started_at,motion_until)
     VALUES($1,$2,'lobby',1000,800,160,now(),now())`,[character.id,hash]);
   }
   const read=async()=>({worlds:(await f.pool.query('SELECT character_id,x,y,path,speed,direction,started_at,motion_until FROM mare_game.character_world ORDER BY character_id')).rows,characters:(await f.pool.query('SELECT * FROM mare_game.characters ORDER BY id')).rows,progression:(await f.pool.query('SELECT character_id,level,experience,gold,level_start_experience FROM mare_game.character_progression ORDER BY character_id')).rows});
   const before=await read();
   await copyMapMigrations(source,directory,'0033','0034');
   assert.deepEqual(await applyMigrations(f.pool,directory),['0034_navigation_open_mask.sql']);
   const updated=(await f.pool.query('SELECT character_id,rules_hash FROM mare_game.character_world')).rows;
   assert.equal(updated.find(r=>r.character_id===ids[0]).rules_hash,'65fb208ce5f01adaf0c10618c31efab2d7270e0fae5b44c35dae782ca8235189');assert.equal(updated.find(r=>r.character_id===ids[1]).rules_hash,hashes[1]);assert.deepEqual(await read(),before);
   assert.equal((await f.pool.query(`SELECT count(*)::int n FROM information_schema.columns
     WHERE table_schema='mare_game' AND table_name='character_progression' AND column_name='xp_boost_until'`)).rows[0].n,0);
   assert.deepEqual(await applyMigrations(f.pool,directory),[]);assert.deepEqual(await read(),before);
  },directory);
 } finally {
  await rm(directory,{recursive:true,force:true});
 }
});
import {tickPartyBattles} from '../../apps/game-server/src/characters/party-worker.js';
import {tickWorldBattles} from '../../apps/game-server/src/characters/battle.js';
async function cycleActor(f:any){const s=await f.service.login(randomUUID()+'@example.invalid','fixture'),c=await f.service.createCharacter(s.token,{name:'Budget '+randomUUID().slice(0,8),classId:'sword',factionId:'pirate'}),lease=await f.service.acquireControl(s.token,c.id);for(const action of ['items.initialize','world.initialize','battle.start'])await f.service.command(s.token,c.id,{requestId:randomUUID(),expectedVersion:(await f.service.characterState(s.token,c.id)).version,control:lease,action,payload:{}});return {s,c,lease};}
test('time budget yields only between committed actors and the oldest remaining actor progresses next',async()=>authDatabase(async f=>{
 const a=await cycleActor(f),b=await cycleActor(f),ids=[a.c.id,b.c.id];
 await f.pool.query("CREATE FUNCTION mare_game.slow_tick() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN PERFORM pg_sleep(0.03); RETURN NEW; END $$; CREATE TRIGGER slow_tick BEFORE UPDATE OF simulation ON mare_game.character_battles FOR EACH ROW EXECUTE FUNCTION mare_game.slow_tick()");
 await f.pool.query("UPDATE mare_game.character_battles SET tick_at=clock_timestamp()-interval '300 milliseconds'");
 const read=async()=>(await f.pool.query('SELECT character_id,tick_at FROM mare_game.character_battles ORDER BY character_id')).rows;
 const before=await read();await tickWorldBattles(f.pool,undefined,10);const first=await read();
 assert.equal(first.filter((r:any,i:number)=>r.tick_at.getTime()!==before[i].tick_at.getTime()).length,1,'one over-budget transaction commits; another actor waits for the next cycle');
 await tickWorldBattles(f.pool,undefined,10);const second=await read();
 assert.equal(second.filter((r:any,i:number)=>r.tick_at.getTime()!==before[i].tick_at.getTime()).length,2,'oldest actor must not starve');
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.character_world WHERE character_id=ANY($1::uuid[])',[ids])).rows[0].n,2);
}));

test('Party time budget commits a complete room and every member before yielding',async()=>authDatabase(async f=>{

 for(let n=0;n<2;n++){
  const a=await cycleActor(f),b=await cycleActor(f),all=[a,b];
  const command=async(w:any,action:any,payload:any={})=>f.service.command(w.s.token,w.c.id,{requestId:randomUUID(),expectedVersion:(await f.service.characterState(w.s.token,w.c.id)).version,control:w.lease,action,payload});
  await command(a,'party.create');await command(a,'party.invite',{name:b.c.name});const pending=await f.service.onlineState(b.s.token,b.c.id);await command(b,'party.respond',{inviteId:pending.party!.invites[0]!.id,accept:true});
  await command(a,'party.prepare',{kind:'hunt',destination:'dawn'});const nonce=(await f.service.onlineState(a.s.token,a.c.id)).party!.group!.preparation.nonce;
  for(const w of all)await command(w,'party.ready',{nonce,ready:true});await command(a,'party.start',{nonce});
 }
 await f.pool.query("CREATE FUNCTION mare_game.slow_room() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN PERFORM pg_sleep(0.03); RETURN NEW; END $$; CREATE TRIGGER slow_room BEFORE UPDATE OF simulation ON mare_game.party_instances FOR EACH ROW EXECUTE FUNCTION mare_game.slow_room()");
 await f.pool.query("UPDATE mare_game.party_instances SET tick_at=clock_timestamp()-interval '300 milliseconds'");
 const rooms=async()=>(await f.pool.query('SELECT id,tick_at FROM mare_game.party_instances ORDER BY id')).rows;
 const members=async()=>(await f.pool.query('SELECT character_id,tick_at FROM mare_game.character_battles ORDER BY character_id')).rows;
 const before=await rooms(),personal=await members();await tickPartyBattles(f.pool,undefined,10);
 const after=await rooms(),changed=after.filter((r:any,i:number)=>r.tick_at.getTime()!==before[i].tick_at.getTime());
 assert.equal(changed.length,1);assert.equal((await members()).filter((r:any,i:number)=>r.tick_at.getTime()!==personal[i].tick_at.getTime()).length,2);
 await tickPartyBattles(f.pool,undefined,10);assert.equal((await rooms()).filter((r:any,i:number)=>r.tick_at.getTime()!==before[i].tick_at.getTime()).length,2);
 assert.equal((await members()).filter((r:any,i:number)=>r.tick_at.getTime()!==personal[i].tick_at.getTime()).length,4);
}));
