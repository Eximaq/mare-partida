import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import type pg from 'pg';
import type {AuthService} from '../../apps/game-server/src/auth/service.js';
import {readCrew} from '../../apps/game-server/src/characters/crew.js';
import {readProfession} from '../../apps/game-server/src/characters/crew-professions.js';
import {settleKingdomWarParticipation} from '../../apps/game-server/src/characters/kingdom-war.js';
import {authDatabase,seedKairoseki} from './auth-support.mjs';

const W=createRequire(import.meta.url)('../../kingdom-war.js');
type Command=Parameters<AuthService['command']>[2];
async function transaction<T>(pool:pg.Pool,run:(client:pg.PoolClient)=>Promise<T>){
  const client=await pool.connect();
  try{await client.query('BEGIN');const result=await run(client);await client.query('COMMIT');return result;}
  catch(error){await client.query('ROLLBACK');throw error;}
  finally{client.release();}
}
async function actor(service:AuthService,pool:pg.Pool,name:string){
  const {token}=await service.login(randomUUID()+'@example.invalid','fixture');
  const {id}=await service.createCharacter(token,{name,classId:'healer',factionId:'pirate'});
  const lease=await service.acquireControl(token,id);
  const act=async(action:string,payload:object={})=>service.command(token,id,{action,payload,requestId:randomUUID(),expectedVersion:(await service.characterState(token,id)).version,control:{epoch:lease.epoch,token:lease.token}} as Command);
  await act('items.initialize');
  await act('crew.profession',{profession:'doctor'});
  return {id,act,crew:()=>transaction(pool,c=>readCrew(c,id)),profession:()=>transaction(pool,c=>readProfession(c,id))};
}

test('effective war participation credits the original crew once and the optional profession contract without exceeding weekly XP',()=>authDatabase(async({pool,service})=>{
  const captain=await actor(service,pool,'Comandante'),support=await actor(service,pool,'Apoio'),idle=await actor(service,pool,'Ausente'),other=await actor(service,pool,'Outro Capitão');
  for(const [player,name,tag] of [[captain,'Convés da Guerra','CG'],[other,'Outro Convés','OC']] as const){
    await seedKairoseki(pool,player.id,10,true);
    await player.act('crew.create',{name,tag,flag:'1'+'0'.repeat(1023),policy:'open',minLevel:1});
  }
  const original=(await captain.crew()).group!,destination=(await other.crew()).group!;
  await support.act('crew.join',{crewId:original.id});await idle.act('crew.join',{crewId:original.id});
  const contract=(await support.profession())!.week!;
  const warObjective=contract.objectives.find(objective=>objective.id==='war');
  assert(warObjective,'Guerra dos Reinos must be offered as an optional weekly professional contract');
  assert.deepEqual([warObjective.target,warObjective.xp,warObjective.optional],[1,200,true]);
  assert.equal(contract.limit,1000);
  // An existing live contract gains only the alternative objective; its rolled targets and counters survive.
  await pool.query("UPDATE mare_game.profession_weeks SET spec=(spec #- '{targets,war}') #- '{xp,war}',progress=progress||'{\"hunt\":2}' WHERE character_id=$1",[support.id]);
  const old=(await pool.query('SELECT spec,progress FROM mare_game.profession_weeks WHERE character_id=$1',[support.id])).rows[0];
  await support.profession();
  const adapted=(await pool.query('SELECT spec,progress FROM mare_game.profession_weeks WHERE character_id=$1',[support.id])).rows[0];
  const {war:target,...keptTargets}=adapted.spec.targets,{war:xp,...keptXp}=adapted.spec.xp;
  assert.deepEqual([target,xp],[1,200]);assert.deepEqual(keptTargets,old.spec.targets);assert.deepEqual(keptXp,old.spec.xp);assert.deepEqual(adapted.progress,old.progress);
  await pool.query('UPDATE mare_game.character_professions SET experience=850 WHERE character_id=$1',[support.id]);
  await pool.query("INSERT INTO mare_game.profession_xp(character_id,week_start,objective,amount) SELECT $1,week_start,x.objective,x.amount FROM mare_game.profession_weeks CROSS JOIN (VALUES('collection',400),('hunt',250),('prison',200)) x(objective,amount) WHERE character_id=$1",[support.id]);
  const crewMembers=(await pool.query('SELECT character_id,joined_at FROM mare_game.crew_members WHERE crew_id=$1',[original.id])).rows;
  const war=W.create(W.calendar(Date.now()));
  war.times.finish=Date.now();war.phase='finished';
  war.crews[original.id]={id:original.id,valid:true,eligible:Object.fromEntries(crewMembers.map(row=>[row.character_id,row.joined_at.toISOString()]))};
  for(const player of [captain,support,idle])war.players[player.id]={id:player.id,crew:original.id,present:true};
  W.participate(war,captain.id,'damage');W.participate(war,support.id,'support');
  await pool.query('INSERT INTO mare_game.kingdom_war_editions(id,state) VALUES($1,$2)',[war.times.id,JSON.stringify(war)]);
  // A subsequent transfer must not move the crew's earned mission to the new crew.
  await support.act('crew.leave');
  await pool.query("UPDATE mare_game.crew_entry_blocks SET until_at=clock_timestamp()-interval '1 second' WHERE character_id=$1",[support.id]);
  await support.act('crew.join',{crewId:destination.id});
  const settle=()=>transaction(pool,c=>settleKingdomWarParticipation(c));
  assert.equal(await settle(),2);assert.equal(await settle(),0);
  const after=(await captain.crew()).group!,mission=after.missions.find(m=>m.type==='kingdom-war')!;
  assert.deepEqual([mission.target,mission.progress,mission.xp,mission.coins],[1,1,200,10]);
  assert.equal(after.xp,original.xp+200);
  assert.equal((await other.crew()).group!.missions.find(m=>m.type==='kingdom-war')?.progress,0);
  assert.equal((await captain.profession())!.experience,200);
  assert.equal((await support.profession())!.experience,1000);
  assert.equal((await support.profession())!.week!.earnedXp,1000);
  assert.equal((await idle.profession())!.experience,0);
  assert.equal((await pool.query("SELECT count(*)::int n FROM mare_game.crew_activity_events WHERE kind='kingdom-war' AND crew_id=$1",[original.id])).rows[0].n,2,'both effective participants can claim the mission coins, without duplicating progress');
  for(const player of [captain,support]){
    const claim=(await player.crew()).coins.claims.find(row=>row.kind==='kingdom-war');
    assert(claim);
    await player.act('crew.claim-coins',{missionId:claim.id});await player.act('crew.claim-coins',{missionId:claim.id});
    assert.equal((await player.crew()).coins.balance,10);
    assert.equal((await player.crew()).coins.price,100);
  }
  assert.equal((await idle.crew()).coins.claims.some(row=>row.kind==='kingdom-war'),false);
}));

test('a historical war marked during migration keeps its mail reward but cannot award new crew or professional XP',()=>authDatabase(async({pool,service})=>{
  const captain=await actor(service,pool,'Capitão Histórico');
  await seedKairoseki(pool,captain.id,10,true);
  await captain.act('crew.create',{name:'Frota Histórica',tag:'FH',flag:'1'+'0'.repeat(1023),policy:'open',minLevel:1});
  const crew=(await captain.crew()).group!,war=W.create(W.calendar(Date.now()));
  war.phase='finished';war.times.finish=Date.now();
  war.players[captain.id]={id:captain.id,crew:crew.id};W.participate(war,captain.id,'defense');
  await pool.query('INSERT INTO mare_game.kingdom_war_editions(id,state) VALUES($1,$2)',[war.times.id,JSON.stringify(war)]);
  // Reapply the migration over a completed pre-feature edition, then repeat it.
  const migration=await readFile(new URL('../../apps/game-server/migrations/0104_crew_kingdom_war_missions.sql',import.meta.url),'utf8');
  const before=(await pool.query('SELECT spec,progress FROM mare_game.profession_weeks WHERE character_id=$1',[captain.id])).rows[0];
  await pool.query(migration);await pool.query(migration);
  assert.equal((await pool.query('SELECT state FROM mare_game.kingdom_war_editions WHERE id=$1',[war.times.id])).rows[0].state.crewMissionSettled,true);
  assert.deepEqual((await pool.query('SELECT spec,progress FROM mare_game.profession_weeks WHERE character_id=$1',[captain.id])).rows[0],before);
  await transaction(pool,c=>settleKingdomWarParticipation(c));
  assert.equal((await captain.crew()).group!.xp,crew.xp);
  assert.equal((await captain.profession())!.experience,0);
  assert.equal((await pool.query("SELECT count(*)::int n FROM mare_game.social_mail WHERE character_id=$1 AND reward_id='commander-coin'",[captain.id])).rows[0].n,1);
}));

test('war settlement skips busy character commands and keeps mission receipts across batches of twelve',()=>authDatabase(async({pool,service})=>{
  const players=[];
  for(let i=0;i<14;i++)players.push(await actor(service,pool,'Participante '+i));
  const crewIds:string[]=[];
  for(const [index,name,tag] of [[0,'Primeira Armada','PA'],[7,'Segunda Armada','SA']] as const){
    const captain=players[index]!;
    await seedKairoseki(pool,captain.id,10,true);
    await captain.act('crew.create',{name,tag,flag:'1'+'0'.repeat(1023),policy:'open',minLevel:1});
    const crewId=(await captain.crew()).group!.id;crewIds.push(crewId);
    for(const player of players.slice(index+1,index+7))await player.act('crew.join',{crewId});
  }
  const war=W.create(W.calendar(Date.now()));war.phase='finished';war.times.finish=Date.now();
  const members=(await pool.query('SELECT character_id,crew_id,joined_at FROM mare_game.crew_members WHERE crew_id=ANY($1::uuid[])',[crewIds])).rows;
  for(const crewId of crewIds)war.crews[crewId]={id:crewId,valid:true,eligible:Object.fromEntries(members.filter(row=>row.crew_id===crewId).map(row=>[row.character_id,row.joined_at.toISOString()]))};
  for(const row of members){war.players[row.character_id]={id:row.character_id,crew:row.crew_id};W.participate(war,row.character_id,'damage');}
  await pool.query('INSERT INTO mare_game.kingdom_war_editions(id,state) VALUES($1,$2)',[war.times.id,JSON.stringify(war)]);
  const sorted=players.map(player=>player.id).sort(),busyId=sorted[0]!,busy=await pool.connect();
  const settle=()=>transaction(pool,async c=>{await c.query("SET LOCAL lock_timeout='250ms'");return settleKingdomWarParticipation(c);});
  try{
    await busy.query('BEGIN');
    await busy.query('SELECT pg_advisory_xact_lock(hashtextextended(($1::uuid)::text,1296126533))',[busyId]);
    assert.equal(await settle(),12);
    assert.equal((await pool.query("SELECT count(*)::int n FROM mare_game.social_mail WHERE character_id=$1 AND reward_id='commander-coin'",[busyId])).rows[0].n,0,'a running player command must not be row-locked by settlement');
    assert.equal((await pool.query("SELECT count(*)::int n FROM mare_game.crew_activity_events WHERE kind='kingdom-war'")).rows[0].n,12,'mission work observes the same twelve-recipient batch');
    assert.equal(await settle(),1);
    assert.equal(await settle(),0);
  }finally{await busy.query('ROLLBACK');busy.release();}
  assert.equal(await settle(),1);assert.equal(await settle(),0);
  assert.equal((await pool.query("SELECT count(*)::int n FROM mare_game.crew_activity_events WHERE kind='kingdom-war'")).rows[0].n,14);
  for(const player of players){
    assert.equal((await player.profession())!.experience,200);
    assert.equal((await player.crew()).coins.claims.filter(claim=>claim.kind==='kingdom-war').length,1);
  }
  assert.deepEqual((await pool.query('SELECT xp::int FROM mare_game.crews WHERE id=ANY($1::uuid[]) ORDER BY id',[crewIds])).rows.map(row=>row.xp),[200,200]);
}));
