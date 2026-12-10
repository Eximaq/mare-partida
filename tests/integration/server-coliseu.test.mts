import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {authDatabase} from './auth-support.mjs';
import {tickWorldBattles} from '../../apps/game-server/src/characters/battle.js';
import {once} from 'node:events';
import {createHttpServer} from '../../apps/game-server/src/http.js';
import {createAuthHandler} from '../../apps/game-server/src/auth/routes.js';
import {AuthService} from '../../apps/game-server/src/auth/service.js';
import {readFile} from 'node:fs/promises';
import pg from 'pg';
import {characterCommandSchema} from '@mare/shared';

async function actor(f:any,factionId='pirate'){
 const login=await f.service.login(randomUUID()+'@example.invalid','fixture');
 const character=await f.service.createCharacter(login.token,{name:'Coliseu '+randomUUID().slice(0,8),classId:'sword',factionId});
 const lease=await f.service.acquireControl(login.token,character.id);
 const command=async(action:string,payload:any={})=>{
  if(action==='coliseu.execute'&&payload.op==='challenge'&&!payload.hallId){
   const view=await f.service.coliseu(login.token,character.id);
   payload={...payload,hallId:view.hall.id,opponentId:view.opponents[0]?.id??randomUUID()};
  }
  return {requestId:randomUUID(),expectedVersion:(await f.service.characterState(login.token,character.id)).version,action,payload,control:{epoch:lease.epoch,token:lease.token}};
 };
 const send=(input:any)=>f.service.command(login.token,character.id,input);
 for(const action of ['items.initialize','world.initialize','battle.start'])await send(await command(action));
 return {id:character.id,token:login.token,command,send};
}

test('offline matching debits one daily challenge, has replay authorization, and blocks potions and manual combat',async()=>authDatabase(async f=>{
 assert.equal(typeof (f.service as any).coliseu,'function');
 const a=await actor(f),b=await actor(f,'marine');
 await f.pool.query("UPDATE mare_game.coliseu_settings SET season_anchor=clock_timestamp()-interval '1 day'");
 await f.pool.query('DELETE FROM mare_game.character_control WHERE character_id=$1',[b.id]);
 const before=(await f.pool.query('SELECT state_version FROM mare_game.characters WHERE id=$1',[b.id])).rows[0];
 const command=await a.command('coliseu.execute',{op:'challenge'});
 const [first,retry]=await Promise.all([a.send(command),a.send(command)]);
 assert.deepEqual(first,retry);
 const state=await f.service.coliseu(a.token,a.id);
 assert.equal(state.daily.used,1);assert.equal(state.daily.remaining,9);assert.equal(state.history.length,1);
 assert.equal(state.history[0]!.opponent.id,b.id);assert.equal(state.self.wins+state.self.losses+state.self.draws,1);
 assert.equal(state.ranking.find((p:any)=>p.id===a.id)!.wins,state.self.wins);
 assert.equal(state.self.position,1);
 assert.equal(state.activeMatch?.seasonId,state.season.id);
 assert.equal(state.activeMatch?.pointsBefore,0,'HUD can show the score before the unfinished playback without inferring it from a later season');
 const replay=await f.service.coliseuReplay(a.token,a.id,first.coliseu!.matchId!);
 assert.equal(replay.mapId,'dressrosa-colosseum');assert.equal(replay.actors.length,2);assert.ok(replay.frames.length>1);
 const after=(await f.pool.query('SELECT state_version FROM mare_game.characters WHERE id=$1',[b.id])).rows[0];
 assert.deepEqual(after,before,'defending offline neither changes the other character nor spends their quota');
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.coliseu_daily WHERE character_id=$1',[b.id])).rows[0].n,0);
 await assert.rejects(f.service.coliseuReplay(b.token,b.id,replay.id),{code:'coliseu_match_not_found'});
 await assert.rejects(f.service.coliseu(b.token,a.id),{code:'character_not_found'});
 for(const [action,payload] of [['potions.use',{}],['battle.auto',{enabled:false}],['battle.skill',{index:0}],['world.travel',{islandId:'dawn'}]])
  await assert.rejects(a.send(await a.command(action as string,payload)),{code:'coliseu_combat_locked'});
 await assert.rejects(a.send(await a.command('coliseu.execute',{op:'challenge'})),{code:'coliseu_match_in_progress'});
 // A later equipment change cannot rewrite a historical frozen appearance or stats.
 await f.pool.query("UPDATE mare_game.game_inventory SET equipment='{}' WHERE character_id=$1",[b.id]);
 assert.deepEqual(await f.service.coliseuReplay(a.token,a.id,replay.id),replay);
}));

test('ranking keeps the player global position when another faction is selected',async()=>authDatabase(async f=>{
 const a=await actor(f),b=await actor(f,'marine');
 await f.pool.query("UPDATE mare_game.coliseu_settings SET season_anchor=clock_timestamp()-interval '1 day'");
 const view=await f.service.coliseu(a.token,a.id);assert.equal(view.self.position,null);
 await f.pool.query(`INSERT INTO mare_game.coliseu_entries(season_id,character_id,points,wins,public_profile) VALUES($1,$2,100,10,'{"power":100}'),($1,$3,200,20,'{"power":200}')`,[view.season.id,a.id,b.id]);
 const filtered=await f.service.coliseu(a.token,a.id,'marine');
 assert.equal(filtered.ranking.length,1);assert.equal(filtered.ranking[0]!.id,b.id);
 assert.equal(filtered.self.position,2);assert.equal(filtered.self.wins,10);
}));

test('the world worker cannot drink automatic potions or advance the main character while Coliseu playback is active',async()=>authDatabase(async f=>{
 const a=await actor(f);await actor(f,'marine');
 await f.pool.query("UPDATE mare_game.coliseu_settings SET season_anchor=clock_timestamp()-interval '1 day'");
 await a.send(await a.command('coliseu.execute',{op:'challenge'}));
 await f.pool.query(`UPDATE mare_game.character_profile SET preferences=preferences||'{"autoHealthPotion":true,"healthPotionPercent":90}'::jsonb WHERE character_id=$1`,[a.id]);
 await f.pool.query(`UPDATE mare_game.character_battles SET simulation=jsonb_set(simulation,'{hp}','1'),tick_at=clock_timestamp()-interval '250 milliseconds' WHERE character_id=$1`,[a.id]);
 const stock=(await f.pool.query('SELECT potions FROM mare_game.game_inventory WHERE character_id=$1',[a.id])).rows[0].potions;
 await tickWorldBattles(f.pool);
 assert.equal((await f.pool.query('SELECT potions FROM mare_game.game_inventory WHERE character_id=$1',[a.id])).rows[0].potions,stock);
 assert.equal((await f.pool.query("SELECT (simulation->>'hp')::int hp FROM mare_game.character_battles WHERE character_id=$1",[a.id])).rows[0].hp,1);
}));

test('Coliseu HTTP views validate faction and match IDs, require ownership, and do not accept mutations through GET',async()=>authDatabase(async f=>{
 const a=await actor(f),b=await actor(f,'marine');
 await f.pool.query("UPDATE mare_game.coliseu_settings SET season_anchor=clock_timestamp()-interval '1 day'");
 const result=await a.send(await a.command('coliseu.execute',{op:'challenge'}));
 const api=createHttpServer({isReady:async()=>true,handle:createAuthHandler({service:f.service,vault:f.vault,origin:'https://localhost:9443',cookieSeconds:3600})});
 api.listen(0,'127.0.0.1');await once(api,'listening');
 const base=`http://127.0.0.1:${(api.address() as any).port}/v1/characters/${a.id}/coliseu`;
 const get=(suffix='',token=a.token)=>fetch(base+suffix,{headers:{cookie:`__Host-mare_session=${token}`}});
 try{
  const response=await get('?faction=pirate');assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');
  assert.equal((await response.json()).ranking[0].factionId,'pirate');
  assert.equal((await get('',b.token)).status,404);
  for(const query of ['?faction=wrong','?faction=all&faction=pirate','?result=win','?class=sword'])assert.equal((await get(query)).status,400);
  assert.equal((await get('/matches/'+result.coliseu.matchId)).status,200);
  assert.equal((await get('/matches/'+result.coliseu.matchId,b.token)).status,404);
  assert.equal((await get('/matches/'+result.coliseu.matchId+'?result=win')).status,400);
  assert.equal((await fetch(base,{method:'POST'})).status,405);
 }finally{api.closeAllConnections();await new Promise<void>(resolve=>api.close(()=>resolve()));}
}));

test('an empty pool and forged results consume nothing; the eleventh challenge cannot slip through concurrent requests',async()=>authDatabase(async f=>{
 assert.equal(typeof (f.service as any).coliseu,'function');
 const a=await actor(f);
 await f.pool.query("UPDATE mare_game.coliseu_settings SET season_anchor=clock_timestamp()-interval '1 day'");
 await assert.rejects(a.send(await a.command('coliseu.execute',{op:'challenge'})),{code:'coliseu_no_opponent'});
 assert.equal((await f.service.coliseu(a.token,a.id)).daily.used,0);
 await actor(f,'government');
 await assert.rejects(a.send(await a.command('coliseu.execute',{op:'challenge',result:'win',points:999})));
 await f.pool.query(`INSERT INTO mare_game.coliseu_daily(character_id,day,used) VALUES($1,(clock_timestamp() AT TIME ZONE 'America/Fortaleza')::date,9)`,[a.id]);
 const first=await a.command('coliseu.execute',{op:'challenge'}),second={...first,requestId:randomUUID()};
 const results=await Promise.allSettled([a.send(first),a.send(second)]);
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
 const view=await f.service.coliseu(a.token,a.id);assert.equal(view.daily.used,10);
 await f.pool.query("UPDATE mare_game.coliseu_matches SET active_until=clock_timestamp()-interval '1 second' WHERE challenger_id=$1",[a.id]);
 await assert.rejects(a.send(await a.command('coliseu.execute',{op:'challenge'})),{code:'coliseu_daily_limit'});
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.coliseu_matches WHERE challenger_id=$1',[a.id])).rows[0].n,1);
}));

test('season rewards use final rank, are delivered once, and cannot be claimed early',async()=>authDatabase(async f=>{
 assert.equal(typeof (f.service as any).coliseu,'function');
 const a=await actor(f);
 await f.pool.query("UPDATE mare_game.coliseu_settings SET season_anchor=clock_timestamp()-interval '57 days'");
 await f.service.coliseu(a.token,a.id);
 await f.pool.query(`INSERT INTO mare_game.coliseu_seasons(id,number,starts_at,ends_at) VALUES('coliseu-1',1,clock_timestamp()-interval '57 days',clock_timestamp()-interval '1 day')`);
 await f.pool.query(`INSERT INTO mare_game.coliseu_entries(season_id,character_id,points,wins,public_profile) VALUES('coliseu-1',$1,1750,5,'{}')`,[a.id]);
 const before=await f.service.characterState(a.token,a.id),cmd=await a.command('coliseu.execute',{op:'claim',seasonId:'coliseu-1'});
 await a.send(cmd);await a.send(cmd);
 const after=await f.service.characterState(a.token,a.id);
 assert.equal(BigInt(after.gold)-BigInt(before.gold),350000n);
 const profile=(await f.pool.query('SELECT cosmetics FROM mare_game.character_profile WHERE character_id=$1',[a.id])).rows[0];
 assert.equal(profile.cosmetics.owned.some((id:string)=>id.startsWith('coliseu-')),false,'pending skins are not claimed as usable cosmetics');
 assert.equal((await f.pool.query('SELECT skin_pending FROM mare_game.coliseu_reward_claims WHERE character_id=$1',[a.id])).rows[0].skin_pending,true);
 assert.equal((await f.pool.query("SELECT label FROM mare_game.character_special_titles WHERE character_id=$1 AND title_id='coliseu-diamante'",[a.id])).rows[0].label,'Gladiador de Diamante');
 await assert.rejects(a.send(await a.command('coliseu.execute',{op:'claim',seasonId:'coliseu-1'})),{code:'coliseu_reward_claimed'});
 await assert.rejects(a.send(await a.command('coliseu.execute',{op:'claim',seasonId:'coliseu-2'})),{code:'coliseu_season_active'});
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.coliseu_reward_claims WHERE character_id=$1',[a.id])).rows[0].n,1);
}));

test('a replay persistence failure rolls back quota, points and command receipt so the same intent can retry safely',async()=>authDatabase(async f=>{
 const a=await actor(f);await actor(f,'marine');
 await f.pool.query("UPDATE mare_game.coliseu_settings SET season_anchor=clock_timestamp()-interval '1 day'");
 const before=await f.service.characterState(a.token,a.id),command=await a.command('coliseu.execute',{op:'challenge'});
 await f.pool.query(`CREATE FUNCTION mare_game.reject_coliseu_fixture() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'fixture replay storage failure'; END $$;
  CREATE TRIGGER reject_coliseu_fixture BEFORE INSERT ON mare_game.coliseu_matches FOR EACH ROW EXECUTE FUNCTION mare_game.reject_coliseu_fixture()`);
 await assert.rejects(a.send(command),/fixture replay storage failure/);
 const view=await f.service.coliseu(a.token,a.id);assert.equal(view.daily.used,0);assert.equal(view.history.length,0);assert.equal(view.self.wins+view.self.losses+view.self.draws,0);
 assert.deepEqual(await f.service.characterState(a.token,a.id),before);
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.character_commands WHERE character_id=$1 AND request_id=$2',[a.id,command.requestId])).rows[0].n,0);
 await f.pool.query('DROP TRIGGER reject_coliseu_fixture ON mare_game.coliseu_matches');
 await a.send(command);assert.equal((await f.service.coliseu(a.token,a.id)).daily.used,1);
}));

test('a freshly provisioned limited runtime can match, read replays and claim titles while match and claim ledgers stay immutable',async()=>authDatabase(async f=>{
 const a=await actor(f);await actor(f,'marine');
 await f.pool.query("UPDATE mare_game.coliseu_settings SET season_anchor=clock_timestamp()-interval '57 days'");
 const role='coliseu_test_'+randomUUID().replaceAll('-',''),password=randomBytes(32).toString('hex');
 await f.pool.query(`CREATE ROLE "${role}" LOGIN PASSWORD '${password}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS`);
 const grants=await readFile(new URL('../../infra/postgres/grant-auth.sql',import.meta.url),'utf8');
 const url=new URL(f.pool.options.connectionString!);url.username=role;url.password=password;
 const runtime=new pg.Pool({connectionString:url.toString(),max:2});
 try{
  await f.pool.query(grants.replaceAll('mare_runtime','"'+role+'"'));
  const limited=new AuthService({pool:runtime,provider:f.provider,vault:f.vault,policy:{absoluteMs:3600000,idleMs:300000,recheckMs:60000},origin:'https://localhost:9443'});
  const receipt=await limited.command(a.token,a.id,characterCommandSchema.parse(await a.command('coliseu.execute',{op:'challenge'})));
  assert.equal((await limited.coliseuReplay(a.token,a.id,receipt.coliseu!.matchId!)).challengerId,a.id);
  assert.equal((await limited.coliseu(a.token,a.id)).daily.used,1);
  await f.pool.query(`INSERT INTO mare_game.coliseu_seasons(id,number,starts_at,ends_at) VALUES('coliseu-1',1,clock_timestamp()-interval '57 days',clock_timestamp()-interval '1 day')`);
  await f.pool.query(`INSERT INTO mare_game.coliseu_entries(season_id,character_id,points,wins,public_profile) VALUES('coliseu-1',$1,2100,5,'{}')`,[a.id]);
  await limited.command(a.token,a.id,characterCommandSchema.parse(await a.command('coliseu.execute',{op:'claim',seasonId:'coliseu-1'})));
  assert.equal((await runtime.query("SELECT title_id FROM mare_game.character_special_titles WHERE character_id=$1",[a.id])).rows[0].title_id,'coliseu-mestre');
  for(const sql of ["UPDATE mare_game.coliseu_matches SET replay='{}'","DELETE FROM mare_game.coliseu_matches","UPDATE mare_game.coliseu_reward_claims SET berry=1","DELETE FROM mare_game.coliseu_reward_claims","UPDATE mare_game.coliseu_settings SET season_days=1"])
   await assert.rejects(runtime.query(sql),{code:'42501'});
 }finally{
  await runtime.end();await f.pool.query(`DROP OWNED BY "${role}"`);await f.pool.query(`DROP ROLE "${role}"`);
 }
}));
