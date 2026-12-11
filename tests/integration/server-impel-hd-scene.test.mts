import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {copyFile,mkdtemp,readdir,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {authDatabase} from './auth-support.mjs';
import {applyMigrations} from '../../apps/game-server/src/db/migrations.js';
import {readWorld} from '../../apps/game-server/src/characters/world.js';
import {readBattle} from '../../apps/game-server/src/characters/battle.js';

const require=createRequire(import.meta.url),W=require('../../world-catalog.cjs').load(),B=require('../../world-battle.cjs'),P=require('../../prison-system.js');
const predecessors=[
 ['pre-HUD','a24fd0cc9dd735b8be11a4103dc358877599de95a45c8c0036b841c254e5f6c8','a31777150699ae84ce1df0543b2fae5494c705e55b48fa7cb7af4bf21b280c2e'],
 ['HUD402','649378e42f14cb79e393981ccfa5f675128ebbdacf059d5c01e5b8782726d629','eb6ffa130c71fa8bd20dc6e7251b65f27ffeb00466074b291315c1362bd33daa'],
] as const;
const migration='0082_impel_down_hd_map.sql',source=new URL('../../apps/game-server/migrations/',import.meta.url);
const preservedTables=['character_battles','character_prison','prison_floors','prison_milestones','character_progression','game_inventory','game_inventory_events','character_commands','world_battle_rewards'];

async function beforeImpel(run:(f:any)=>Promise<void>){
 const directory=await mkdtemp(join(tmpdir(),'mare-impel-hd-'));
 try{
  for(const name of await readdir(source))if(/^\d{4}_.+\.sql$/.test(name)&&name<'0082')await copyFile(new URL(name,source),join(directory,name));
  await authDatabase(run,directory);
 }finally{await rm(directory,{recursive:true,force:true});}
}
async function actor(f:any){
 const login=await f.service.login(randomUUID()+'@example.invalid','fixture');
 const c=await f.service.createCharacter(login.token,{name:'Impel '+randomUUID().slice(0,8),classId:'sword',factionId:'pirate'});
 const lease=await f.service.acquireControl(login.token,c.id),read=()=>f.service.onlineState(login.token,c.id);
 const doit=async(action:string,payload:any={})=>f.service.command(login.token,c.id,{requestId:randomUUID(),expectedVersion:(await read()).state.version,action,payload,control:{epoch:lease.epoch,token:lease.token}});
 for(const action of ['items.initialize','world.initialize','battle.start'])await doit(action);
 return {c,login,lease,read,doit};
}
async function rows(pool:any,table:string){return (await pool.query(`SELECT to_jsonb(t) data FROM mare_game.${table} t ORDER BY to_jsonb(t)::text`)).rows.map((r:any)=>r.data);}
async function preserved(pool:any){
 const result:any={};for(const table of preservedTables)result[table]=await rows(pool,table);
 result.versions=(await pool.query('SELECT id,state_version::text FROM mare_game.characters ORDER BY id')).rows;return result;
}

for(const [release,priorWorld,priorBattle] of predecessors){
test(`Impel HD promotion from ${release} keeps saved positions, active encounters and earned rewards while unknown world signatures stay blocked`,async()=>beforeImpel(async f=>{
 const prisoner=await actor(f),traveler=await actor(f),unknown=await actor(f);
 const progress=P.migrate({}).impelDown;progress.cleared=14;progress.claimed=Array.from({length:14},(_,i)=>i+1);
 await f.pool.query('INSERT INTO mare_game.character_prison(character_id,state) VALUES($1,$2) ON CONFLICT(character_id) DO UPDATE SET state=EXCLUDED.state',[prisoner.c.id,progress]);
 await prisoner.doit('prison.enter',{floor:15});await traveler.doit('world.travel',{islandId:'dawn'});await unknown.doit('prison.enter',{floor:1});
 const original=(await prisoner.read()).battle,enemy=original.mobs[0];
 Object.assign(original,{rulesHash:priorBattle,hp:31,energy:19,auto:false,cooldowns:[7,3],pending:{targetId:enemy.id,remaining:.4},projectiles:[{id:'saved-shot',x:1000,y:640}]});
 Object.assign(enemy,{x:1344,y:640,anchorX:1744,anchorY:736,hp:enemy.maxHP-5,attackClock:2.25,engaged:true});
 await f.pool.query('UPDATE mare_game.character_battles SET simulation=$2 WHERE character_id=$1',[prisoner.c.id,original]);
 const receipt=(await f.pool.query('SELECT request_id FROM mare_game.character_commands WHERE character_id=$1 ORDER BY request_id LIMIT 1',[prisoner.c.id])).rows[0].request_id;
 await f.pool.query('INSERT INTO mare_game.prison_floors(character_id,floor,spawn_id,request_id,monster,rules_hash) VALUES($1,14,$2,$3,$4,$5)',[prisoner.c.id,randomUUID(),receipt,enemy.type,original.rulesHash]);
 await f.pool.query("INSERT INTO mare_game.prison_milestones(character_id,floor,request_id,item_id) VALUES($1,14,$2,'impel-milestone-14')",[prisoner.c.id,receipt]);
 for(const [a,hash] of [[prisoner,priorWorld],[traveler,priorWorld],[unknown,'f'.repeat(64)]] as const){
  await f.pool.query(`UPDATE mare_game.character_world SET rules_hash=$2,x=1000,y=640,path='[{"x":1200,"y":640}]',speed=120,direction='right',
   started_at='2026-11-01T12:00:00Z',motion_until='2026-11-01T12:00:30Z' WHERE character_id=$1`,[a.c.id,hash]);
 }
 const before=await rows(f.pool,'character_world'),saved=await preserved(f.pool);
 // Migration 0118 adds empty storage without changing any prior inventory field.
 for(const row of saved.game_inventory)row.warehouse=[];
 // 0136 derives each claim's day from the corresponding historical floor clear.
 const days=(await f.pool.query(`SELECT character_id,floor,to_char(completed_at AT TIME ZONE 'America/Sao_Paulo','YYYY-MM-DD') AS day FROM mare_game.prison_floors`)).rows;
 for(const row of [...saved.prison_floors,...saved.prison_milestones]){
  row.cycle_day=days.find((d:any)=>d.character_id===row.character_id&&d.floor===row.floor).day;
 }
 await applyMigrations(f.pool);
 const after=await rows(f.pool,'character_world');
 for(const old of before){
  const current=after.find((r:any)=>r.character_id===old.character_id),expected=old.rules_hash===priorWorld?{...old,rules_hash:W.rulesHash}:old;
  // The current chain also promotes Dawn in 0094: keep its valid position and stop the old route.
  if(old.rules_hash===priorWorld&&old.map_id==='dawn')Object.assign(expected,{path:[],speed:0,motion_until:old.started_at});
  assert.deepEqual({x:current.x,y:current.y},{x:old.x,y:old.y},'the Impel prisoner and Dawn traveler retain their saved positions');
  assert.deepEqual(current,expected,'only the recognized world signature and obsolete Dawn movement may change');
 }
 assert.notEqual(W.rulesHash,priorWorld,'the shipped geometry needs its own known world signature');
 assert.deepEqual(await preserved(f.pool),saved,'promotion cannot reset combat, clear the encounter, rewrite receipts or grant rewards');
 const current=await prisoner.read();assert.equal(current.world.mapId,'impel-down');assert.equal(current.world.rulesHash,W.rulesHash);
 assert.deepEqual(current.battle,{...original,rulesHash:B.rulesHash});assert.equal(current.prison.cleared,14);assert.equal(current.prison.encounter.spawnId,enemy.id);
 assert.equal((await traveler.read()).world.mapId,'dawn');await assert.rejects(unknown.read(),{code:'world_rules_changed'});
 assert.deepEqual(await applyMigrations(f.pool),[]);
 await f.pool.query(await readFile(new URL(migration,source),'utf8'));
 assert.deepEqual(await rows(f.pool,'character_world'),after);assert.deepEqual(await preserved(f.pool),saved);
}));

test(`Impel HD promotes ${release} weekly return snapshots without changing their saved movement or battle`,async()=>beforeImpel(async f=>{
 const people=[await actor(f),await actor(f)] as const,owner=(await f.service.me(people[0].login.token)).account.id,event=randomUUID();
 await f.pool.query(`INSERT INTO mare_game.weekly_boss_events(id,mode,status,map_id,cycle_key,config,simulation,created_by,opened_at,closes_at,ended_at)
  VALUES($1,'test','cancelled','quest-dungeons',CURRENT_DATE,'{}','{}',$2,'2026-11-01T12:00:00Z','2026-11-01T12:30:00Z','2026-11-01T12:10:00Z')`,[event,owner]);
 for(const [i,a] of people.entries()){
  const original=await a.read(),world={...original.world,rulesHash:i===0?priorWorld:'f'.repeat(64),position:{x:1400,y:800},path:[{x:1440,y:800}],speed:120,direction:'right',serverNow:'2026-11-01T12:00:00.000Z',motionUntil:'2026-11-01T12:00:30.000Z'};
  await f.pool.query('INSERT INTO mare_game.weekly_boss_members(character_id,event_id,control_epoch,return_world,return_battle) VALUES($1,$2,$3,$4,$5)',[a.c.id,event,a.lease.epoch,world,{...original.battle,rulesHash:priorBattle,hp:31,energy:19,cooldowns:[7,3]}]);
 }
 const before=await rows(f.pool,'weekly_boss_members'),saved=await preserved(f.pool),events=await rows(f.pool,'weekly_boss_events');
 for(const row of saved.game_inventory)row.warehouse=[];
 // 0136 derives each claim's day from the corresponding historical floor clear.
 const days=(await f.pool.query(`SELECT character_id,floor,to_char(completed_at AT TIME ZONE 'America/Sao_Paulo','YYYY-MM-DD') AS day FROM mare_game.prison_floors`)).rows;
 for(const row of [...saved.prison_floors,...saved.prison_milestones]){
  row.cycle_day=days.find((d:any)=>d.character_id===row.character_id&&d.floor===row.floor).day;
 }
 await applyMigrations(f.pool);
 const after=await rows(f.pool,'weekly_boss_members');
 for(const old of before)assert.deepEqual(after.find((r:any)=>r.character_id===old.character_id),old.return_world.rulesHash===priorWorld?{...old,return_world:{...old.return_world,rulesHash:W.rulesHash}}:old);
 assert.deepEqual(await rows(f.pool,'weekly_boss_events'),events.map((row:any)=>({...row,occurrence_key:null})),
  'legacy rehearsals keep every saved field and receive no scheduled occurrence identity');assert.deepEqual(await preserved(f.pool),saved);
 // Restore the promoted snapshot through the same persisted world consumer used after leaving a rehearsal.
 const known=after.find((r:any)=>r.character_id===people[0].c.id),w=known.return_world;
 await f.pool.query('UPDATE mare_game.character_world SET rules_hash=$2,x=$3,y=$4,path=$5,speed=$6,direction=$7,started_at=$8,motion_until=$9 WHERE character_id=$1',
  [known.character_id,w.rulesHash,w.position.x,w.position.y,JSON.stringify(w.path),w.speed,w.direction,w.serverNow,w.motionUntil]);
 await f.pool.query('UPDATE mare_game.character_battles SET simulation=$2 WHERE character_id=$1',[known.character_id,known.return_battle]);
 const client=await f.pool.connect();try{
  assert.equal((await readWorld(client,known.character_id,new Date(w.serverNow)))!.rulesHash,W.rulesHash);
  assert.deepEqual(await readBattle(client,known.character_id),{...known.return_battle,rulesHash:B.rulesHash});
 }finally{client.release();}
 await f.pool.query(await readFile(new URL(migration,source),'utf8'));assert.deepEqual(await rows(f.pool,'weekly_boss_members'),after);
}));
}
