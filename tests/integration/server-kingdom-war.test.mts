import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {authDatabase} from './auth-support.mjs';
import {territoryBenefits} from '../../apps/game-server/src/characters/kingdom-war-benefits.js';

test('territory production credits completed hours once and stays revoked after rejoining',async()=>authDatabase(async({pool,service})=>{
  const login=await service.login(randomUUID()+'@example.invalid','fixture');
  const player=await service.createCharacter(login.token,{name:'Navegante',classId:'sword',factionId:'pirate'});
  const crew=randomUUID(),other=await service.login(randomUUID()+'@example.invalid','fixture');
  const stranger=await service.createCharacter(other.token,{name:'Visitante',classId:'sword',factionId:'marine'});
  await pool.query(`INSERT INTO mare_game.crews(id,name,name_key,tag,flag,captain_id,policy,min_level)
    VALUES($1,'Frota Teste','frota teste','FRT',$2,$3,'open',1)`,[crew,'ede1'.repeat(256),player.id]);
  await pool.query(`INSERT INTO mare_game.crew_members(character_id,crew_id,role,joined_at)
    VALUES($1,$2,'captain',clock_timestamp()-interval '1 day')`,[player.id,crew]);
  const W=createRequire(import.meta.url)('../../kingdom-war.js');
  const times=W.calendar(Date.now());
  await pool.query("INSERT INTO mare_game.kingdom_war_editions(id,state) VALUES($1,'{}')",[times.id]);
  await pool.query(`INSERT INTO mare_game.kingdom_war_grants(edition_id,character_id,crew_id,joined_at,starts_at,expires_at,benefits)
    SELECT $2,character_id,crew_id,joined_at,clock_timestamp()-interval '2 hours 20 minutes',
    clock_timestamp()+interval '2 days','{"berry":1000,"xp":500,"attack":0.05}'
    FROM mare_game.crew_members WHERE character_id=$1`,[player.id,times.id]);
  const edition=W.create(times);
  edition.phase='finished';edition.ranking=[];
  edition.crews[crew]={id:crew,leader:player.id,name:'Frota Teste',faction:'pirate',valid:true,roster:[player.id],eligible:{}};
  edition.players[player.id]={id:player.id,crew,present:true,state:'finished',at:null};
  await pool.query('UPDATE mare_game.kingdom_war_editions SET state=$1 WHERE id=$2',[JSON.stringify(edition),times.id]);
  const view=await service.kingdomWar(login.token,player.id);
  assert.equal(view.territories.length,9);
  assert.equal(view.roster.find((p:any)=>p.id===player.id)?.factionId,'pirate');
  await assert.rejects(service.kingdomWar(other.token,player.id),{code:'character_not_found'});
  const initial=await service.characterState(login.token,player.id);
  await Promise.all([service.onlineState(login.token,player.id),service.onlineState(login.token,player.id)]);
  const credited=await service.characterState(login.token,player.id);
  assert.equal(BigInt(credited.gold)-BigInt(initial.gold),2000n);
  assert.equal(BigInt(credited.experience)-BigInt(initial.experience),1000n);
  const c=await pool.connect();
  try{
    const active=await territoryBenefits(c,[player.id,stranger.id]);
    assert.equal(active.get(player.id)?.attack,.05);assert.equal(active.has(stranger.id),false);
    await c.query('DELETE FROM mare_game.crew_members WHERE character_id=$1',[player.id]);
    await c.query("INSERT INTO mare_game.crew_members(character_id,crew_id,role) VALUES($1,$2,'captain')",[player.id,crew]);
    assert.equal((await territoryBenefits(c,[player.id])).has(player.id),false);
    await c.query("UPDATE mare_game.kingdom_war_grants SET starts_at=starts_at-interval '5 hours',revoked_at=revoked_at-interval '5 hours' WHERE character_id=$1",[player.id]);
  }finally{c.release();}
  const after=await service.onlineState(login.token,player.id);
  assert.equal(after.state.gold,credited.gold);
  assert.equal(after.state.experience,credited.experience);
}));
