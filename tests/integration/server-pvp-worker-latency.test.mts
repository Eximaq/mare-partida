import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {authDatabase} from './auth-support.mjs';
import {createSimulationPool} from '../../apps/game-server/src/simulation-pool.js';
import {lockGodValley,executeGodValley,tickGodValley} from '../../apps/game-server/src/characters/god-valley.js';
import {tickDuels} from '../../apps/game-server/src/characters/duel.js';

const require=createRequire(import.meta.url),rules=require('../../god-valley-war-rules.cjs');
async function actor(f:any,factionId='pirate',classId='sword'){
 const login=await f.service.login(randomUUID()+'@example.invalid','fixture');
 const character=await f.service.createCharacter(login.token,{name:'Latency '+randomUUID().slice(0,8),factionId,classId});
 const control=await f.service.acquireControl(login.token,character.id);
 const command=async(action:string,payload:any={})=>f.service.command(login.token,character.id,{requestId:randomUUID(),
  expectedVersion:(await f.service.characterState(login.token,character.id)).version,action,payload,control});
 for(const action of ['items.initialize','world.initialize','battle.start'])await command(action);
 return {login,id:character.id,control,command};
}
async function register(f:any,player:any,when:number){
 const client=await f.pool.connect(),state=await f.service.characterState(player.login.token,player.id);
 // Only registration time changes; ownership, inventory, room allocation,
 // membership and all subsequent worker ticks use the real database.
 const atTime=new Proxy(client,{get(target,key){
  if(key==='query')return (sql:any,args:any)=>sql==='SELECT clock_timestamp() now'?Promise.resolve({rows:[{now:new Date(when)}]}):target.query(sql,args);
  const value=target[key];return typeof value==='function'?value.bind(target):value;
 }});
 try{
  await client.query('BEGIN');const intent={action:'godValley.execute',payload:{op:'register'},requestId:randomUUID(),control:player.control};
  const id=await lockGodValley(atTime,player.id,intent);await executeGodValley(atTime,player.id,intent,state);await client.query('COMMIT');return id;
 }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
}
function intervals(values:number[]){
 const gaps=values.slice(1).map((value,index)=>value-values[index]!).sort((a,b)=>a-b);
 return {ticks:values.length,medianMs:gaps[Math.floor(gaps.length/2)]??null,p95Ms:gaps[Math.floor(gaps.length*.95)]??null};
}

test('real PvP workers keep a duel and twenty-player God Valley progressing while PvE is blocked',async t=>authDatabase(async f=>{
 const players:any[]=[],when=rules.calendar(Date.now()).startsAt-60000;let valleyId:string|null=null;
 for(const faction of ['pirate','marine','revolutionary','government']){
  const group=await Promise.all(Array.from({length:5},(_,index)=>actor(f,faction,index%2?'gunner':'sword')));players.push(...group);
  for(const player of group)valleyId=await register(f,player,when);
 }
 const valley=(await f.pool.query('SELECT state FROM mare_game.god_valley_events WHERE id=$1',[valleyId])).rows[0].state;
 valley.startsAt=Date.now()-1000;valley.endsAt=Date.now()+60000;
 await f.pool.query("UPDATE mare_game.god_valley_events SET state=$2,tick_at=clock_timestamp()-interval '1 second' WHERE id=$1",[valleyId,valley]);
 await f.pool.query('UPDATE mare_game.god_valley_members SET last_seen=clock_timestamp()');assert.equal(await tickGodValley(f.pool),1);
 const active=(await f.pool.query('SELECT state FROM mare_game.god_valley_events WHERE id=$1',[valleyId])).rows[0].state;
 const fighters=Object.values(active.actors) as any[];assert.equal(fighters.length,20);
 for(let i=0;i<fighters.length;i++){
  const a=fighters[i]!;Object.assign(a.hero,{x:1000+(i%5)*180,y:1200+Math.floor(i/5)*25});
  a.stats.maxHP=a.baseStats.maxHP=a.battle.hp=100000;a.protectedUntil=0;a.autoEnabled=true;a.battle.auto=true;
 }
 await f.pool.query('UPDATE mare_game.god_valley_events SET state=$2 WHERE id=$1',[valleyId,active]);
 const a=await actor(f),b=await actor(f),invite=await a.command('duel.execute',{op:'invite',targetId:b.id,rules:{allowPotions:false,allowAkuma:false}});
 const accepted=await b.command('duel.execute',{op:'respond',inviteId:invite.duel.inviteId,accept:true}),duelId=accepted.duel.matchId;
 assert.equal(await tickDuels(f.pool),1);
 const duel=(await f.pool.query('SELECT state FROM mare_game.duel_matches WHERE id=$1',[duelId])).rows[0].state;
 duel.startsAt=Date.now()-1000;duel.tick=Date.now()-100;duel.endsAt=Date.now()+60000;
 await f.pool.query("UPDATE mare_game.duel_matches SET state=$2,tick_at=clock_timestamp()-interval '1 second' WHERE id=$1",[duelId,duel]);
 assert.equal(await tickDuels(f.pool),1);
 const hero=duel.actors[a.id].hero;await a.command('world.move',{x:hero.x,y:hero.y+300});
 const before=(await f.pool.query('SELECT character_id,experience::text,gold::text FROM mare_game.character_progression ORDER BY character_id')).rows;
 const workers=createSimulationPool({databaseUrl:f.pool.options.connectionString!,counts:{solo:1,party:1,pvp:1},
  workerUrl:new URL('../../apps/game-server/dist/simulation-worker.js',import.meta.url)}),blocker=await f.pool.connect();
 const samples:{duel:number[];valley:number[]}={duel:[],valley:[]};
 try{
  await blocker.query('BEGIN');await blocker.query("SET LOCAL lock_timeout='1s'");
  await blocker.query('LOCK TABLE mare_game.party_instances IN ACCESS EXCLUSIVE MODE');
  // Navigation warm-up on cold runners may exceed the real five-second duel
  // interruption rule. Keep both fixtures out of SKIP LOCKED until all workers
  // are ready. The independent PvE blocker remains held throughout sampling.
  const setup=await f.pool.connect();
  try{
   await setup.query('BEGIN');
   await setup.query('SELECT id FROM mare_game.duel_matches WHERE id=$1 FOR UPDATE',[duelId]);
   await setup.query('SELECT id FROM mare_game.god_valley_events WHERE id=$1 FOR UPDATE',[valleyId]);
   await workers.start();
   for(const [table,id] of [['duel_matches',duelId],['god_valley_events',valleyId]]){
    await setup.query(`UPDATE mare_game.${table}
     SET state=jsonb_set(state,'{tick}',to_jsonb(floor(extract(epoch FROM clock_timestamp())*1000)::bigint)),
      tick_at=clock_timestamp() WHERE id=$1`,[id]);
   }
   await setup.query('UPDATE mare_game.duel_members SET last_seen=clock_timestamp()');
   await setup.query('UPDATE mare_game.god_valley_members SET last_seen=clock_timestamp()');
   await setup.query('COMMIT');
  }catch(error){await setup.query('ROLLBACK');throw error;}finally{setup.release();}
  const until=performance.now()+2200;
  while(performance.now()<until){
   const row=(await f.pool.query(`SELECT
    (SELECT tick_at FROM mare_game.duel_matches WHERE id=$1) duel,
    (SELECT tick_at FROM mare_game.god_valley_events WHERE id=$2) valley`,[duelId,valleyId])).rows[0];
   for(const key of ['duel','valley'] as const){const at=row[key].getTime();if(samples[key].at(-1)!==at)samples[key].push(at);}
   await new Promise(resolve=>setTimeout(resolve,20));
  }
  const metrics={duel:intervals(samples.duel),godValley20:intervals(samples.valley)};t.diagnostic(JSON.stringify(metrics));
  assert.ok(samples.duel.length>=12,'the duel must publish repeatedly while the PvE lane is blocked: '+JSON.stringify(metrics));
  assert.ok(samples.valley.length>=8,'all twenty God Valley actors must keep simulating independently: '+JSON.stringify(metrics));
  assert.equal(workers.healthy(),true);
 }finally{await blocker.query('ROLLBACK');blocker.release();await workers.stop();}
 const finalDuel=(await f.pool.query('SELECT state FROM mare_game.duel_matches WHERE id=$1',[duelId])).rows[0].state;
 assert.equal(finalDuel.phase,'active');assert.ok(finalDuel.actors[a.id].hero.y>hero.y);
 const finalValley=(await f.pool.query('SELECT state FROM mare_game.god_valley_events WHERE id=$1',[valleyId])).rows[0].state;
 assert.equal(finalValley.phase,'active');assert.equal(Object.keys(finalValley.actors).length,20);
 assert.ok(Object.values(finalValley.actors).some((actor:any)=>actor.battle.events.some((event:any)=>event.type==='attack'||event.type==='skill')));
 assert.deepEqual((await f.pool.query('SELECT character_id,experience::text,gold::text FROM mare_game.character_progression ORDER BY character_id')).rows,before);
}));
