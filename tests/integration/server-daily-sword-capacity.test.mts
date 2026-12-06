import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {authDatabase} from './auth-support.mjs';
import {openDailySwords,readDailySwords} from '../../apps/game-server/src/characters/daily-sword-event.js';
import {tickWeeklyBosses} from '../../apps/game-server/src/characters/weekly-boss-worker.js';

async function actor(f:any){
 const login=await f.service.login(randomUUID()+'@example.invalid','fixture');
 const character=await f.service.createCharacter(login.token,{name:'Arena '+randomUUID().slice(0,8),classId:'sword',factionId:'pirate'});
 const lease=await f.service.acquireControl(login.token,character.id);
 let version=(await f.service.onlineState(login.token,character.id)).state.version;
 const command=async(action:string,payload:unknown={})=>{
  const result=await f.service.command(login.token,character.id,{requestId:randomUUID(),expectedVersion:version,action,payload,control:{epoch:lease.epoch,token:lease.token}});
  version=result.state.version;return result;
 };
 for(const action of ['items.initialize','world.initialize','battle.start'])await command(action);
 return {id:character.id,login,command};
}

test('an existing Seven Blades event admits and simulates more than sixteen ordinary players',async()=>authDatabase(async f=>{
 const players=await Promise.all(Array.from({length:17},()=>actor(f)));
 const at=new Date('2026-12-01T23:12:00Z'),client=await f.pool.connect();
 let eventId:string;
 try{
  await client.query('BEGIN');
  const event=await openDailySwords(client,players[0]!.id,at);eventId=event.id;
  // Old rooms contain both the previous cap and the legacy spawn cadence.
  event.simulation.mobs[0].attackSec=event.simulation.mobs[0].profile.attackSec=2/3;
  await client.query("UPDATE mare_game.weekly_boss_events SET config=jsonb_set(config,'{maxPlayers}','16'),simulation=$2,opened_at=clock_timestamp()-interval '1 minute',closes_at=clock_timestamp()+interval '10 minutes' WHERE id=$1",[eventId,JSON.stringify(event.simulation)]);
  await client.query('COMMIT');
 }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
 for(const player of players)await player.command('weeklyBoss.execute',{op:'join',eventId});
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.weekly_boss_members WHERE event_id=$1',[eventId])).rows[0].n,17);
 const projection=await f.service.onlineFrame(players[0]!.login.token,players[0]!.id);
 assert(projection.weeklyBoss?.current);
 assert.equal(projection.weeklyBoss.current.maxPlayers,null,'persisted rooms must advertise unrestricted admission');
 assert.equal(projection.weeklyBoss.current.members,17);
 assert.equal(projection.weeklyBoss.peers.length,17);
 await f.pool.query("UPDATE mare_game.weekly_boss_events SET tick_at=clock_timestamp()-interval '150 milliseconds' WHERE id=$1",[eventId]);
 await tickWeeklyBosses(f.pool);
 const canonical=(await f.pool.query('SELECT simulation FROM mare_game.weekly_boss_events WHERE id=$1',[eventId])).rows[0].simulation.mobs[0];
 assert.equal(canonical.attackSec,1/1.1,'the worker persists the current cadence without waiting for a player command');
 assert.equal(canonical.profile.attackSec,1/1.1);
 const rows=(await f.pool.query('SELECT simulation FROM mare_game.character_battles WHERE character_id=ANY($1::uuid[])',[players.map(p=>p.id)])).rows;
 assert.equal(rows.length,17);
 for(const row of rows){
  assert.equal(row.simulation.weeklyBossInstanceId,eventId);
  assert(row.simulation.metrics.seconds>0,'every admitted player must be simulated');
 }
 const read=await f.pool.connect();
 try{assert.equal((await readDailySwords(read,at)).maxPlayers,null);}finally{read.release();}
}));

test('weekly peers retain completed attacks and confirmed fruit art for the next poll',async()=>authDatabase(async f=>{
 const [a,b]=await Promise.all([actor(f),actor(f)]),client=await f.pool.connect();
 let event:any;
 try{
  await client.query('BEGIN');
  event=await openDailySwords(client,a.id,new Date('2026-12-01T23:12:00Z'));
  await client.query("UPDATE mare_game.weekly_boss_events SET opened_at=clock_timestamp()-interval '1 minute',closes_at=clock_timestamp()+interval '10 minutes' WHERE id=$1",[event.id]);
  await client.query('COMMIT');
 }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
 for(const player of [a,b])await player.command('weeklyBoss.execute',{op:'join',eventId:event.id});
 const now=(await f.pool.query('SELECT clock_timestamp() now')).rows[0].now.getTime();
 const startedAt=now-400,impactAt=now-250,bossId=event.simulation.mobs[0].id;
 const events=[
  {seq:10,type:'attack',id:bossId,startedAt,duration:.2,direction:'back'},
  {seq:11,type:'damage',id:bossId,amount:29,at:impactAt,attackSeq:10,critical:false},
 ];
 // A live effect from a save made before history capture must also project.
 const fruit={id:'akuma_beri_beri',time:now,effects:{invulnerableUntil:now/1000+1,wear:{privateItem:'not-public'}}};
 await f.pool.query('UPDATE mare_game.character_battles SET simulation=simulation||$2::jsonb WHERE character_id=$1',[a.id,{seq:11,events,actionLockUntil:now-200,peerPoseFloor:0,fruit}]);
 const frame=await f.service.onlineFrame(b.login.token,b.id);
 assert(frame.weeklyBoss);
 const peer=frame.weeklyBoss.peers.find((p:any)=>p.id===a.id);
 assert.equal(peer.attackPose,null,'the original instantaneous pose has already ended');
 assert.deepEqual(peer.attackPoses,[{startedAt,duration:.2,direction:'back',weaponless:false}]);
 assert.deepEqual(peer.impacts,[{seq:11,type:'damage',id:bossId,amount:29,critical:false,at:impactAt,attackSeq:10}]);
 assert.equal(peer.fruitVisual?.fruitId,'akuma_beri_beri');
 const separation=peer.fruitVisual.effects.buffs.find((fx:any)=>fx.kind==='beri-separation');
 assert.equal(separation.until,fruit.effects.invulnerableUntil);
 assert.ok(!JSON.stringify(peer.fruitVisual).includes('not-public'));
 assert.deepEqual((await f.pool.query("SELECT simulation->'fruit' fruit FROM mare_game.character_battles WHERE character_id=$1",[a.id])).rows[0].fruit,fruit,'frame projection does not write visual state');
}));
