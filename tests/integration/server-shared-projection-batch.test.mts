import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {authDatabase} from './auth-support.mjs';
import {weeklyInputs} from '../../apps/game-server/src/characters/weekly-boss.js';
import {readCombatInputs,readCombatProjectionInputs} from '../../apps/game-server/src/characters/combat-inputs.js';
import {readLobby} from '../../apps/game-server/src/characters/lobby.js';
import {readWorld} from '../../apps/game-server/src/characters/world.js';

test('lobby positions are read together and a peer traveling after the roster cannot expose its hunt',async()=>authDatabase(async f=>{
 const players=[];
 for(let n=0;n<4;n++){
  const login=await f.service.login(randomUUID()+'@example.invalid','fixture');
  const character=await f.service.createCharacter(login.token,{name:'Lobby batch '+n,classId:'sword',factionId:'pirate'});
  const lease=await f.service.acquireControl(login.token,character.id);
  const send=async(action:string,payload={})=>f.service.command(login.token,character.id,{
   requestId:randomUUID(),expectedVersion:(await f.service.onlineState(login.token,character.id)).state.version,
   action,payload,control:{epoch:lease.epoch,token:lease.token}
  } as any);
  await send('items.initialize');await send('world.initialize');players.push({id:character.id,send});
 }
 const viewer=players[0]!,peers=players.slice(1),leaving=peers[0]!,client=await f.pool.connect();
 const sampledAt=new Date();let positionReads=0,travelAfterRoster=false;
 const observed=new Proxy(client,{get(target,key){
  if(key==='query')return async(sql:any,values:any)=>{
   const result=await target.query<Record<string,any>>(sql,values);
   if(typeof sql==='string'&&sql.startsWith('SELECT w.*,clock_timestamp() sampled_at')){
    positionReads++;for(const row of result.rows)row.sampled_at=sampledAt;
   }
   if(travelAfterRoster&&typeof sql==='string'&&sql.startsWith('SELECT c.id,c.name,c.class_id,c.faction_id')){
    travelAfterRoster=false;await leaving.send('world.travel',{islandId:'dawn'});
   }
   return result;
  };
  const value=Reflect.get(target,key);return typeof value==='function'?value.bind(target):value;
 }});
 try{
  const world=await readWorld(client,viewer.id,sampledAt),expected=new Map();
  for(const peer of peers)expected.set(peer.id,await readWorld(client,peer.id,sampledAt));
  const lobby=await readLobby(observed,viewer.id,world);
  assert.deepEqual(lobby.players.map(p=>p.id),peers.map(p=>p.id).sort());
  for(const peer of lobby.players)assert.deepEqual(peer.world,expected.get(peer.id),'batching preserves the authoritative position, path, clock and lease boundary');
  assert.equal(positionReads,1,'one roster must not issue one position query for every visible peer');
  positionReads=0;travelAfterRoster=true;
  const traveled=await readLobby(observed,viewer.id,world);
  assert.equal(positionReads,1);
  assert.deepEqual(traveled.players.map(p=>p.id),peers.filter(p=>p.id!==leaving.id).map(p=>p.id).sort());
  assert(traveled.players.every(p=>p.world.mapId==='lobby'));
 }finally{client.release();}
}));

test('one shared snapshot reads seventeen authorized fighters together without writing their profiles',async()=>authDatabase(async f=>{
 const ids:string[]=[];
 for(let i=0;i<17;i++){
  const login=await f.service.login(randomUUID()+'@example.invalid','fixture');
  const character=await f.service.createCharacter(login.token,{name:'Projection '+i,classId:'sword',factionId:'pirate'});
  await f.service.onlineState(login.token,character.id);
  ids.push(character.id);
 }
 const before=(await f.pool.query('SELECT character_id,appearance,preferences FROM mare_game.character_profile ORDER BY character_id')).rows;
 const client=await f.pool.connect();let fighterReads=0;
 const readOnly=new Proxy(client,{get(target,key){
  if(key==='query')return (sql:any,values:any)=>{
   if(typeof sql==='string'&&sql.includes('SELECT ch.id,ch.class_id,ch.faction_id'))fighterReads++;
   return target.query(sql,values);
  };
  const value=Reflect.get(target,key);return typeof value==='function'?value.bind(target):value;
 }});
 try{
  await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  const inputs=await weeklyInputs(readOnly,ids,true,true);
  assert.equal(inputs.size,17);
  assert.deepEqual([...inputs.keys()].sort(),[...ids].sort());
  assert([...inputs.values()].every(input=>input.state.level===1));
  assert.equal(fighterReads,1,'the authorized roster must not multiply identical catalog/profile SQL per four peers');
  await client.query('COMMIT');
 }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
 assert.deepEqual((await f.pool.query('SELECT character_id,appearance,preferences FROM mare_game.character_profile ORDER BY character_id')).rows,before);
}));

test('presentation batching preserves the smaller authoritative input guard and rejects oversized direct reads',async()=>authDatabase(async f=>{
 const ids=Array.from({length:33},()=>randomUUID()),client=await f.pool.connect();
 try{
  await assert.rejects(readCombatInputs(client,ids.slice(0,5)),/combat_batch_too_large/);
  await assert.rejects(readCombatProjectionInputs(client,ids),/combat_batch_too_large/);
 }finally{client.release();}
}));

test('a short shared projection avoids JIT compilation even when stale estimates cross its threshold',async t=>authDatabase(async f=>{
 if(!(await f.pool.query('SELECT pg_jit_available() available')).rows[0].available){t.skip('PostgreSQL was built without JIT');return;}
 const ids:string[]=[];
 for(let i=0;i<5;i++){
  const login=await f.service.login(randomUUID()+'@example.invalid','fixture');
  const character=await f.service.createCharacter(login.token,{name:'Planner '+i,classId:'sword',factionId:'pirate'});
  await f.service.onlineState(login.token,character.id);ids.push(character.id);
 }
 const client=await f.pool.connect(),initial=(await client.query('SHOW jit')).rows[0].jit;
 let plan:any;
 const observed=new Proxy(client,{get(target,key){
  if(key==='query')return async(sql:any,values:any)=>{
   if(typeof sql==='string'&&sql.includes('SELECT ch.id,ch.class_id,ch.faction_id'))
    plan=(await target.query('EXPLAIN (ANALYZE,FORMAT JSON) '+sql,values)).rows[0]['QUERY PLAN'][0];
   return target.query(sql,values);
  };
  const value=Reflect.get(target,key);return typeof value==='function'?value.bind(target):value;
 }});
 try{
  await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  // Emulate an inflated estimate deterministically. EXPLAIN of fresh fixture
  // tables showed this compilation boundary without needing a timing threshold.
  await client.query('SET LOCAL jit=on; SET LOCAL jit_above_cost=0');
  assert.equal((await readCombatProjectionInputs(observed,ids,true)).size,5);
  assert(plan,'the real PostgreSQL fighter query must be explained');
  assert.equal(plan.JIT,undefined,'presentation must not compile native code for every short poll');
  await client.query('COMMIT');
  assert.equal((await client.query('SHOW jit')).rows[0].jit,initial,'the pool connection keeps its original setting after the snapshot');
 }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
}));
