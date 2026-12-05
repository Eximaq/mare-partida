import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {copyFile,mkdtemp,readdir,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';
import {setTimeout as delay} from 'node:timers/promises';
import type pg from 'pg';
import type {AuthService} from '../../apps/game-server/src/auth/service.js';
import {creditCrewActivities,readCrew,readCrewIdentity,readCrewRankings} from '../../apps/game-server/src/characters/crew.js';
import {crewMissionRules,crewWeek} from '../../apps/game-server/src/characters/crew-config.js';
import {applyMigrations} from '../../apps/game-server/src/db/migrations.js';
import {authDatabase} from './auth-support.mjs';

async function transaction<T>(pool:pg.Pool,run:(client:pg.PoolClient)=>Promise<T>){
  const client=await pool.connect();
  try{await client.query('BEGIN');const result=await run(client);await client.query('COMMIT');return result;}
  catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
}

async function crewFixture(service:AuthService,pool:pg.Pool,name='Tripulação Azul',tag='AZUL'){
  const login=await service.login(randomUUID()+'@example.invalid','fixture');
  const character=await service.createCharacter(login.token,{name:'Capitão '+tag,classId:'sword',factionId:'pirate'});
  const crewId=randomUUID();
  await pool.query(`INSERT INTO mare_game.crews(id,name,name_key,tag,flag,captain_id,policy,min_level)
    VALUES($1,$2,lower($2),$3,$4,$5,'open',1)`,[crewId,name,tag,'1'.repeat(1024),character.id]);
  await pool.query(`INSERT INTO mare_game.crew_members(character_id,crew_id,role,joined_at)
    VALUES($1,$2,'captain',clock_timestamp()-interval '1 day')`,[character.id,crewId]);
  return {id:crewId,characterId:character.id,login};
}

test('only a newly completed collective mission adds 150 prestige once and preserves its existing XP',()=>authDatabase(async({pool,service})=>{
  const crew=await crewFixture(service,pool);
  const partial={characterId:crew.characterId,kind:'kills' as const,eventId:'partial-hunt',quantity:1};
  await transaction(pool,client=>creditCrewActivities(client,[partial]));
  const partialView=await transaction(pool,client=>readCrew(client,crew.characterId));
  assert.equal(partialView.group?.elo.points,0);
  const complete={characterId:crew.characterId,kind:'kills' as const,eventId:'complete-hunt',quantity:12*crewMissionRules.kills.perMember};
  await transaction(pool,client=>creditCrewActivities(client,[complete,complete]));
  await transaction(pool,client=>creditCrewActivities(client,[complete,{...complete,eventId:'after-completion'}]));
  const after=await transaction(pool,client=>readCrew(client,crew.characterId));
  assert.equal(after.group?.elo.points,150);
  assert.equal(after.group?.xp,crewMissionRules.kills.xp);
  assert.equal((await transaction(pool,client=>readCrewIdentity(client,crew.characterId)))?.elo.points,150);
  assert.equal((await transaction(pool,client=>readCrewRankings(client)))[0]?.elo.points,150);
  assert.equal(after.group?.missions.find(m=>m.type==='kills')?.eloAwarded,150);
}));

test('concurrent duplicate receipts and rollback cannot inflate persisted prestige',()=>authDatabase(async({pool,service})=>{
  const {creditCrewElo}=await import('../../apps/game-server/src/characters/crew-elo.js');
  const crew=await crewFixture(service,pool);
  const input={crewId:crew.id,kind:'mission' as const,sourceId:randomUUID()};
  const results=await Promise.all(Array.from({length:5},()=>transaction(pool,client=>creditCrewElo(client,input))));
  assert.deepEqual(results.map(result=>result.credited).sort((a,b)=>a-b),[0,0,0,0,150]);
  await assert.rejects(transaction(pool,async client=>{
    await creditCrewElo(client,{...input,sourceId:'rollback-mission'});
    throw new Error('rollback fixture');
  }),/rollback fixture/);
  const view=await transaction(pool,client=>readCrew(client,crew.characterId));
  assert.equal(view.group?.elo.points,150);
  const rows=(await pool.query('SELECT points FROM mare_game.crew_elo_ledger WHERE crew_id=$1',[crew.id])).rows;
  assert.deepEqual(rows.map(row=>row.points),[150]);
}));

test('war receipts enforce per-edition, island and opponent limits while the next edition can progress',()=>authDatabase(async({pool,service})=>{
  const {creditCrewElo}=await import('../../apps/game-server/src/characters/crew-elo.js');
  const crew=await crewFixture(service,pool),opponent=await crewFixture(service,pool,'Outra Frota','OUT');
  const credit=(kind:'participation'|'victory'|'conquest'|'final_control',sourceId:string,extra:object={})=>
    transaction(pool,client=>creditCrewElo(client,{crewId:crew.id,kind,sourceId,editionId:'edition-one',...extra}));
  assert.equal((await credit('participation','present-one')).credited,100);
  assert.equal((await credit('participation','present-again')).credited,0);
  assert.equal((await credit('conquest','dawn')).credited,75);
  assert.equal((await credit('conquest','dawn')).credited,0);
  assert.equal((await credit('final_control','dawn')).credited,25);
  assert.equal((await credit('final_control','dawn')).credited,0);
  assert.equal((await credit('victory','battle-one',{opponentId:opponent.id})).credited,50);
  assert.equal((await credit('victory','battle-two',{opponentId:opponent.id})).credited,50);
  assert.equal((await credit('victory','battle-three',{opponentId:opponent.id})).credited,0);
  for(let i=0;i<8;i++)assert.equal((await credit('victory','enemy-'+i,{opponentId:randomUUID()})).credited,50);
  assert.equal((await credit('victory','eleventh',{opponentId:randomUUID()})).credited,0);
  assert.equal((await credit('conquest','dawn',{editionId:'edition-two'})).credited,75);
  assert.equal((await credit('victory','new-edition',{editionId:'edition-two',opponentId:opponent.id})).credited,50);
  const view=await transaction(pool,client=>readCrew(client,crew.characterId));
  assert.equal(view.group?.elo.points,825);
}));

test('mission quota resets on the prestige week without resetting points or reopening rejected sources',()=>authDatabase(async({pool,service})=>{
  const {creditCrewElo}=await import('../../apps/game-server/src/characters/crew-elo.js');
  const crew=await crewFixture(service,pool);
  const before=new Date('2025-12-06T16:59:59Z'),after=new Date('2025-12-06T17:00:00Z');
  const credit=(sourceId:string,occurredAt:Date)=>transaction(pool,client=>creditCrewElo(client,{crewId:crew.id,kind:'mission',sourceId,occurredAt}));
  for(let i=0;i<3;i++)assert.equal((await credit('old-'+i,before)).credited,150);
  const concurrent=await Promise.all(Array.from({length:5},(_,i)=>credit('overflow-'+i,before)));
  assert.deepEqual(concurrent.map(row=>row.credited).sort((a,b)=>a-b),[0,0,0,0,50]);
  assert.equal((await credit('capped',before)).credited,0);
  assert.equal((await credit('capped',after)).credited,0);
  assert.equal((await credit('new-week',after)).credited,150);
  const view=await transaction(pool,client=>readCrew(client,crew.characterId));
  assert.equal(view.group?.elo.points,650);
}));

test('donations only award prestige when the existing collective mission crosses its target',()=>authDatabase(async({pool,service})=>{
  const crew=await crewFixture(service,pool);
  const control=await service.acquireControl(crew.login.token,crew.characterId);
  await pool.query('UPDATE mare_game.character_progression SET gold=10 WHERE character_id=$1',[crew.characterId]);
  const donate=async()=>service.command(crew.login.token,crew.characterId,{
    action:'crew.donate',payload:{amount:1},requestId:randomUUID(),
    expectedVersion:(await service.characterState(crew.login.token,crew.characterId)).version,
    control:{epoch:control.epoch,token:control.token},
  });
  await donate();
  assert.equal((await transaction(pool,client=>readCrew(client,crew.characterId))).group?.elo.points,0);
  await pool.query("UPDATE mare_game.crew_missions SET progress=target-1 WHERE crew_id=$1 AND kind='donations'",[crew.id]);
  await donate();await donate();
  const group=(await transaction(pool,client=>readCrew(client,crew.characterId))).group!;
  assert.equal(group.elo.points,150);
  assert.equal(group.xp,crewMissionRules.donations.xp);
  assert.equal(group.treasury,3);
}));

test('migration preserves old crews and completed missions and can be applied again safely',async()=>{
  const source=new URL('../../apps/game-server/migrations/',import.meta.url);
  const directory=await mkdtemp(join(tmpdir(),'mare-crew-elo-migrations-'));
  try{
    const migrations=(await readdir(source)).filter(name=>name.endsWith('.sql')).sort();
    for(const name of migrations.filter(name=>name<'0097'))await copyFile(new URL(name,source),join(directory,name));
    await authDatabase(async({pool,service})=>{
      const crew=await crewFixture(service,pool);
      const event={characterId:crew.characterId,kind:'kills' as const,eventId:'legacy-complete',quantity:12*crewMissionRules.kills.perMember};
      // Seed the persisted pre-0097 state, rather than running today's mission
      // catalogue (which has newer kinds) against a deliberately old schema.
      const missionId=randomUUID(),earned=crewMissionRules.kills.xp;
      await transaction(pool,async client=>{
        const now=(await client.query<{now:Date}>('SELECT clock_timestamp() now')).rows[0]!.now;
        await client.query(`INSERT INTO mare_game.crew_missions(id,crew_id,cycle,kind,capacity,target,progress,reward_xp,completed_at)
          VALUES($1,$2,$3,'kills',12,$4,$4,$5,$6)`,[missionId,crew.id,crewWeek(now).cycle,event.quantity,earned,now]);
        await client.query(`INSERT INTO mare_game.crew_activity_events(crew_id,character_id,kind,event_id,mission_id)
          VALUES($1,$2,'kills',$3,$4)`,[crew.id,crew.characterId,event.eventId,missionId]);
        await client.query('UPDATE mare_game.crews SET xp=$2 WHERE id=$1',[crew.id,earned]);
      });
      const before=(await pool.query('SELECT * FROM mare_game.crews WHERE id=$1',[crew.id])).rows[0];
      const completed=(await pool.query('SELECT * FROM mare_game.crew_missions WHERE id=$1',[missionId])).rows[0];
      assert.equal((await transaction(pool,client=>readCrew(client,crew.characterId))).group?.elo.points,0);
      assert.deepEqual(await applyMigrations(pool),migrations.filter(name=>name>='0097'));
      assert.deepEqual(await applyMigrations(pool),[]);
      const after=(await pool.query('SELECT * FROM mare_game.crews WHERE id=$1',[crew.id])).rows[0];
      assert.deepEqual(Object.fromEntries(Object.keys(before).map(key=>[key,after[key]])),before);
      assert.equal(after.ship_appearance,'classic');
      assert.deepEqual((await pool.query('SELECT * FROM mare_game.crew_missions WHERE id=$1',[missionId])).rows[0],completed);
      await transaction(pool,client=>creditCrewActivities(client,[event,{...event,eventId:'legacy-after-migration'}]));
      const replayed=(await transaction(pool,client=>readCrew(client,crew.characterId))).group!;
      assert.equal(replayed.elo.points,0);assert.equal(replayed.xp,earned);
      const {creditCrewElo}=await import('../../apps/game-server/src/characters/crew-elo.js');
      await transaction(pool,client=>creditCrewElo(client,{crewId:crew.id,kind:'participation',sourceId:'new-war',editionId:'new-war'}));
      await pool.query(await readFile(new URL('0097_crew_elo.sql',source),'utf8'));
      assert.equal((await transaction(pool,client=>readCrew(client,crew.characterId))).group?.elo.points,100);
    },directory);
  }finally{await rm(directory,{recursive:true,force:true});}
});

test('late runtime provisioning can create a crew and credit prestige without rewriting its audit',()=>authDatabase(async({pool,service})=>{
  const {creditCrewElo}=await import('../../apps/game-server/src/characters/crew-elo.js');
  const owner=await crewFixture(service,pool);
  const role='elo_test_'+randomUUID().replaceAll('-','');
  try{
    await pool.query(`CREATE ROLE ${role}`);
    await pool.query((await readFile(new URL('../../infra/postgres/grant-auth.sql',import.meta.url),'utf8')).replaceAll('mare_runtime',role));
    const id=randomUUID();
    await transaction(pool,async client=>{
      await client.query(`SET LOCAL ROLE ${role}`);
      await client.query(`INSERT INTO mare_game.crews(id,name,name_key,tag,flag,captain_id,policy,min_level)
        VALUES($1,'Runtime Crew','runtime crew','RUN',$2,$3,'open',1)`,[id,'1'.repeat(1024),owner.characterId]);
      assert.equal((await creditCrewElo(client,{crewId:id,kind:'mission',sourceId:'runtime-mission'})).credited,150);
    });
    for(const sql of ['UPDATE mare_game.crew_elo_ledger SET points=0','DELETE FROM mare_game.crew_elo_ledger',
      'DELETE FROM mare_game.crew_elo_totals','UPDATE mare_game.crew_elo_totals SET crew_id=gen_random_uuid()']){
      await assert.rejects(transaction(pool,async client=>{await client.query(`SET LOCAL ROLE ${role}`);await client.query(sql);}),{code:'42501'});
    }
    // The migration's grants must also work when the runtime role existed first.
    await pool.query(`REVOKE ALL ON mare_game.crew_elo_totals,mare_game.crew_elo_ledger FROM ${role}`);
    await pool.query((await readFile(new URL('../../apps/game-server/migrations/0097_crew_elo.sql',import.meta.url),'utf8')).replaceAll('mare_runtime',role));
    await transaction(pool,async client=>{
      await client.query(`SET LOCAL ROLE ${role}`);
      assert.equal((await creditCrewElo(client,{crewId:id,kind:'mission',sourceId:'runtime-after-migration'})).credited,150);
    });
  }finally{await pool.query(`DROP OWNED BY ${role}; DROP ROLE ${role}`);}
}));

test('crew ranking sorts by prestige and retains authoritative Elo on directory and identity',()=>authDatabase(async({pool,service})=>{
  const {creditCrewElo}=await import('../../apps/game-server/src/characters/crew-elo.js');
  const strong=await crewFixture(service,pool,'Frota Poderosa','POD'),active=await crewFixture(service,pool,'Frota Ativa','ATV');
  await pool.query('UPDATE mare_game.crews SET xp=50000 WHERE id=$1',[strong.id]);
  await pool.query('UPDATE mare_game.character_hierarchy SET power=9000 WHERE character_id=$1',[strong.characterId]);
  await transaction(pool,client=>creditCrewElo(client,{crewId:active.id,kind:'participation',sourceId:'war',editionId:'war'}));
  const ranking=await transaction(pool,client=>readCrewRankings(client));
  assert.deepEqual(ranking.map(row=>row.id),[active.id,strong.id]);
  assert.equal(ranking[0]?.elo.points,100);
  const observer=await service.login(randomUUID()+'@example.invalid','fixture');
  const outsider=await service.createCharacter(observer.token,{name:'Observador',classId:'sword',factionId:'marine'});
  const listing=(await transaction(pool,client=>readCrew(client,outsider.id))).listing;
  assert.equal(listing.find(row=>row.id===active.id)?.elo.points,100);
  assert.equal((await transaction(pool,client=>readCrewIdentity(client,active.characterId)))?.elo.points,100);
}));

test('prestige credit does not acquire the crew membership lock held by another transaction',()=>authDatabase(async({pool,service})=>{
  const {creditCrewElo}=await import('../../apps/game-server/src/characters/crew-elo.js');
  const crew=await crewFixture(service,pool);
  const blocker=await pool.connect();
  try{
    await blocker.query('BEGIN');
    await blocker.query('SELECT id FROM mare_game.crews WHERE id=$1 FOR UPDATE',[crew.id]);
    const award=await transaction(pool,async client=>{
      await client.query("SET LOCAL statement_timeout='2s'");
      return creditCrewElo(client,{crewId:crew.id,kind:'participation',sourceId:'lock-order',editionId:'lock-order'});
    });
    assert.equal(award.credited,100);
  }finally{await blocker.query('ROLLBACK');blocker.release();}
}));

test('a reversed multi-crew mission batch and an ordered war batch both commit without deadlock',()=>authDatabase(async({pool,service})=>{
  const {creditCrewElo}=await import('../../apps/game-server/src/characters/crew-elo.js');
  const first=await crewFixture(service,pool,'Frota da Aurora','AUR');
  const second=await crewFixture(service,pool,'Frota do Poente','PON');
  const [a,b]=[first,second].sort((left,right)=>left.id.localeCompare(right.id));
  assert(a&&b);
  const war=await pool.connect(),missions=await pool.connect();
  let pending:Promise<unknown>|undefined;
  try{
    for(const client of [war,missions]){
      await client.query('BEGIN');
      await client.query("SET LOCAL statement_timeout='5s'");
      await client.query("SET LOCAL deadlock_timeout='100ms'");
    }
    const credit=(id:string)=>creditCrewElo(war,{crewId:id,kind:'participation',sourceId:'concurrent-war',editionId:'concurrent-war'});
    await credit(a.id); // War holds elo A until its whole ordered batch commits.
    const {pid}=(await missions.query<{pid:number}>('SELECT pg_backend_pid() pid')).rows[0]!;
    pending=creditCrewActivities(missions,[b,a].map(crew=>({characterId:crew.characterId,
      kind:'kills' as const,eventId:'party-completion',quantity:12*crewMissionRules.kills.perMember})))
      .then(async()=>{await missions.query('COMMIT');return null;},async(error:unknown)=>{await missions.query('ROLLBACK');return error;});
    // Observe an actual database wait: before the fix the mission batch holds elo B
    // while waiting for A; after the fix it waits for A before acquiring elo B.
    let waiting=false;
    const deadline=Date.now()+3000;
    while(Date.now()<deadline){
      const activity=(await pool.query<{wait_event_type:string|null}>('SELECT wait_event_type FROM pg_stat_activity WHERE pid=$1',[pid])).rows[0];
      if(activity?.wait_event_type==='Lock'){waiting=true;break;}
      await delay(10);
    }
    assert(waiting,'mission batch must reach the held prestige lock');
    let warError:unknown=null;
    try{await credit(b.id);await war.query('COMMIT');}
    catch(error){warError=error;await war.query('ROLLBACK');}
    const missionError=await pending;
    assert.equal(warError,null,'ordered war batch must commit');
    assert.equal(missionError,null,'mission completion batch must commit');
    for(const crew of [a,b])assert.equal((await transaction(pool,client=>readCrew(client,crew.characterId))).group?.elo.points,250);
  }finally{
    await war.query('ROLLBACK');
    await pending;
    await missions.query('ROLLBACK');
    war.release();missions.release();
  }
}));
