import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {authDatabase} from './auth-support.mjs';
import {tickKingdomWar} from '../../apps/game-server/src/characters/kingdom-war.js';

const W=createRequire(import.meta.url)('../../kingdom-war.js');

test('war transition and elo receipts commit together and survive competing ticks and replay',async()=>authDatabase(async({pool,service})=>{
  const login=await service.login(randomUUID()+'@example.invalid','fixture');
  const player=await service.createCharacter(login.token,{name:'Guardião',classId:'sword',factionId:'pirate'});
  const crewId=randomUUID(),times=W.calendar(Date.now()-7*86400000);
  const joined=new Date(times.prepare-60000).toISOString();
  await pool.query(`INSERT INTO mare_game.crews(id,name,name_key,tag,flag,captain_id,policy,min_level)
    VALUES($1,'Frota de Prestígio','frota de prestígio','FRT',$2,$3,'open',1)`,[crewId,'ede1'.repeat(256),player.id]);
  await pool.query(`INSERT INTO mare_game.crew_members(character_id,crew_id,role,joined_at)
    VALUES($1,$2,'captain',$3)`,[player.id,crewId,joined]);

  const person={id:player.id,crew:crewId,leader:player.id,crewName:'Frota de Prestígio',tag:'FRT',faction:'pirate',
    level:30,online:true,available:true,joined};
  const people={[player.id]:person},war=W.create(times),combat={checkArena(){},create(){return {};},step(){}};
  const run=(op:string,p:Record<string,unknown>,at:number)=>W.execute(war,at,person,{op,...p});
  run('register',{},times.prepare);run('presence',{},times.prepare);W.advance(war,times.start,people,combat);
  run('attack',{territory:'dawn',members:[player.id]},times.start);W.advance(war,times.start,people,combat);
  W.advance(war,times.start+15000,people,combat);
  run('garrison',{territory:'dawn',members:[player.id]},times.start+15000);
  W.advance(war,times.start+30000,people,combat);run('confirm',{territory:'dawn'},times.start+30000);
  W.participate(war,player.id,'damage');
  W.advance(war,times.cutoff,people,combat);
  const initial=JSON.stringify(war);
  await pool.query('INSERT INTO mare_game.kingdom_war_editions(id,state) VALUES($1,$2)',[times.id,initial]);

  await pool.query(`CREATE FUNCTION mare_game.elo_fixture_failure() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN RAISE EXCEPTION 'elo_fixture_write_failure'; END $$;
    CREATE TRIGGER elo_fixture_failure BEFORE INSERT ON mare_game.crew_elo_ledger
    FOR EACH ROW EXECUTE FUNCTION mare_game.elo_fixture_failure();`);
  const mailCount=async()=>Number((await pool.query("SELECT count(*) FROM mare_game.social_mail WHERE character_id=$1 AND source='event' AND source_id=$2 AND reward_id='commander-coin'",[player.id,'kingdom-war:'+times.id])).rows[0].count);
  await assert.rejects(tickKingdomWar(pool),/elo_fixture_write_failure/);
  assert.equal(await mailCount(),0,'an uncommitted war must not send rewards');
  const rolledBack=(await pool.query('SELECT state FROM mare_game.kingdom_war_editions WHERE id=$1',[times.id])).rows[0].state;
  assert.equal(rolledBack.phase,'closing');
  assert.equal(rolledBack.elo.events.length,1);
  assert.equal((await pool.query('SELECT points FROM mare_game.crew_elo_totals WHERE crew_id=$1',[crewId])).rows[0].points,'0');

  await pool.query('DROP TRIGGER elo_fixture_failure ON mare_game.crew_elo_ledger; DROP FUNCTION mare_game.elo_fixture_failure()');
  const changes=await Promise.all([tickKingdomWar(pool),tickKingdomWar(pool)]);
  assert.equal(changes.reduce<number>((sum,value)=>sum+value,0),1);
  const finished=(await pool.query('SELECT state FROM mare_game.kingdom_war_editions WHERE id=$1',[times.id])).rows[0].state;
  assert.equal(finished.phase,'finished');
  assert.deepEqual(finished.elo.events,[]);
  assert.equal(finished.participationSettled,true);
  assert.equal(await mailCount(),1);
  const credits=(await pool.query('SELECT kind,points FROM mare_game.crew_elo_ledger WHERE crew_id=$1 ORDER BY kind',[crewId])).rows;
  assert.deepEqual(credits,[{kind:'conquest',points:75},{kind:'final_control',points:25}]);

  await pool.query('UPDATE mare_game.kingdom_war_editions SET state=$2 WHERE id=$1',[times.id,initial]);
  await tickKingdomWar(pool);
  assert.equal((await pool.query('SELECT points FROM mare_game.crew_elo_totals WHERE crew_id=$1',[crewId])).rows[0].points,'100');
  assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.crew_elo_ledger WHERE crew_id=$1',[crewId])).rows[0].n,2);
  assert.equal(await mailCount(),1,'replaying the war cannot duplicate its mail');
}));

test('a finished edition preserves pending points until the elo migration becomes available',async()=>authDatabase(async({pool,service})=>{
  const login=await service.login(randomUUID()+'@example.invalid','fixture');
  const player=await service.createCharacter(login.token,{name:'Vigia',classId:'sword',factionId:'pirate'});
  const crewId=randomUUID(),times=W.calendar(Date.now()-14*86400000);
  await pool.query(`INSERT INTO mare_game.crews(id,name,name_key,tag,flag,captain_id,policy,min_level)
    VALUES($1,'Frota da Retomada','frota da retomada','FRT',$2,$3,'open',1)`,[crewId,'ede1'.repeat(256),player.id]);
  const war=W.create(times);
  war.phase='finished';war.ranking=[];
  war.elo={version:1,events:[{crewId,kind:'participation',sourceId:times.id,editionId:times.id,at:times.cutoff}],
    seen:{},guardAt:null,guardMs:{},guards:[]};
  await pool.query('INSERT INTO mare_game.kingdom_war_editions(id,state) VALUES($1,$2)',[times.id,JSON.stringify(war)]);
  await pool.query('ALTER TABLE mare_game.crew_elo_ledger RENAME TO crew_elo_ledger_deferred');
  await tickKingdomWar(pool);
  assert.equal((await pool.query('SELECT state FROM mare_game.kingdom_war_editions WHERE id=$1',[times.id])).rows[0].state.elo.events.length,1);
  assert.equal((await pool.query('SELECT points FROM mare_game.crew_elo_totals WHERE crew_id=$1',[crewId])).rows[0].points,'0');
  await pool.query('ALTER TABLE mare_game.crew_elo_ledger_deferred RENAME TO crew_elo_ledger');
  await tickKingdomWar(pool);
  assert.equal((await pool.query('SELECT points FROM mare_game.crew_elo_totals WHERE crew_id=$1',[crewId])).rows[0].points,'100');
  assert.deepEqual((await pool.query('SELECT state FROM mare_game.kingdom_war_editions WHERE id=$1',[times.id])).rows[0].state.elo.events,[]);
}));
