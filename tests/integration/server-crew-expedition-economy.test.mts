import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import type pg from 'pg';
import type {AuthService} from '../../apps/game-server/src/auth/service.js';
import {advanceCrewExpedition,readCrewExpedition} from '../../apps/game-server/src/characters/crew-expedition.js';
import {readCrew} from '../../apps/game-server/src/characters/crew.js';
import {tickWorldBattles} from '../../apps/game-server/src/characters/battle.js';
import {authDatabase,seedKairoseki} from './auth-support.mjs';

const require=createRequire(import.meta.url),calendar=require('../../daily-login-system.js').calendar;
type Input=Parameters<AuthService['command']>[2];
async function tx<T>(pool:pg.Pool,id:string,fn:(c:pg.PoolClient)=>Promise<T>){
  const c=await pool.connect();
  try{await c.query('BEGIN');await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,1296126533))',[id]);
    const result=await fn(c);await c.query('COMMIT');return result;
  }catch(error){await c.query('ROLLBACK');throw error;}finally{c.release();}
}
async function actor(service:AuthService,pool:pg.Pool,name:string,profession='doctor'){
  const session=await service.login(randomUUID()+'@example.invalid','fixture');
  const {id}=await service.createCharacter(session.token,{name,classId:'sword',factionId:'pirate'});
  const lease=await service.acquireControl(session.token,id);
  const input=async(action:string,payload:object={}):Promise<Input>=>({action,payload,requestId:randomUUID(),
    expectedVersion:(await service.characterState(session.token,id)).version,control:{token:lease.token,epoch:lease.epoch}} as Input);
  const send=(command:Input)=>service.command(session.token,id,command);
  const act=async(action:string,payload:object={})=>send(await input(action,payload));
  await act('items.initialize');await act('world.initialize');await act('battle.start');
  if(profession)await act('crew.profession',{profession});
  return {id,token:session.token,input,send,act,crew:()=>tx(pool,id,c=>readCrew(c,id))};
}
async function leader(service:AuthService,pool:pg.Pool,name='Cap Exp'){
  const a=await actor(service,pool,name);await seedKairoseki(pool,a.id,10,true);
  await a.act('crew.create',{name:'Tripulação '+name,tag:name.replace(/\W/g,'').slice(0,6),flag:'1'+'0'.repeat(1023),policy:'open',minLevel:1});
  return {...a,crewId:(await a.crew()).group!.id};
}
async function finish(pool:pg.Pool,id:string){
  return tx(pool,id,async c=>{
    const row=(await c.query('SELECT ends_at FROM mare_game.crew_expedition_runs WHERE character_id=$1 ORDER BY started_at DESC LIMIT 1',[id])).rows[0];
    return advanceCrewExpedition(c,id,{now:new Date(row.ends_at.getTime()+1000)});
  });
}

test('crew expedition is authenticated, individual, resumable and isolates the world simulation',()=>authDatabase(async({service,pool})=>{
  const a=await leader(service,pool),stranger=await actor(service,pool,'Outro Exp');
  const before=(await service.characterState(a.token,a.id)).version;
  const begin=await a.input('crew.expedition',{op:'begin'}),receipt=await a.send(begin);
  assert.ok(receipt.crewExpedition?.run,'the real dispatcher must return the expedition');
  const run=receipt.crewExpedition.run;
  assert.equal(receipt.state.version,before+1);
  assert.equal(run.status,'active');assert.equal(Date.parse(run.endsAt)-Date.parse(run.startedAt),90000);
  assert.deepEqual(await a.send(begin),receipt,'a lost response replays the original receipt');
  assert.equal((run.snapshot.player as any).id,a.id);
  assert.equal('fighter' in run.snapshot,false);assert.equal('state' in run.snapshot,false);
  assert.equal((await service.crewState(a.token,a.id,'') as any).crew.expedition.run.id,run.id);
  assert.equal((await service.onlineState(a.token,a.id) as any).crewExpedition.run.id,run.id);
  await assert.rejects(stranger.act('crew.expedition',{op:'advance',encounterId:run.id}),{code:'crew_expedition_missing'});
  await assert.rejects(a.act('crew.expedition',{op:'begin'}),{code:'crew_expedition_in_progress'});
  await assert.rejects(a.act('world.return'),{code:'crew_expedition_combat_locked'});
  const worldBefore=(await pool.query('SELECT simulation FROM mare_game.character_battles WHERE character_id=$1',[a.id])).rows[0].simulation;
  await pool.query("UPDATE mare_game.character_battles SET tick_at=clock_timestamp()-interval '1 second' WHERE character_id=$1",[a.id]);
  await tickWorldBattles(pool);
  assert.deepEqual((await pool.query('SELECT simulation FROM mare_game.character_battles WHERE character_id=$1',[a.id])).rows[0].simulation,worldBefore,'world HP, spells and loot cannot advance during the isolated encounter');
  const result=await finish(pool,a.id);assert.ok(result?.run);assert.ok(result.run.damage>0);assert.equal(result.run.coins,2);
  assert.equal(result.run.materials,10);assert.equal(result.run.crewXp,40);
  const again=await a.act('crew.expedition',{op:'advance',encounterId:run.id});
  assert.equal(again.crewExpedition?.run?.coins,2);
  assert.equal((await a.crew()).coins.balance,2);
  assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.crew_ship_material_ledger WHERE character_id=$1',[a.id])).rows[0].n,1);
  await assert.rejects(a.act('crew.expedition',{op:'begin'}),{code:'crew_expedition_daily_limit'});
  const nextDay=calendar(Date.parse(run.startedAt)).nextResetAt+1;
  const tomorrow=await tx(pool,a.id,c=>readCrewExpedition(c,a.id,new Date(nextDay),run.id));
  assert.equal(tomorrow.canEnter,true,'yesterday result cannot consume the next UTC-3 day');
  assert.equal(tomorrow.todayDamage,0);
}));

test('profession supply caps and collective XP settle atomically once under concurrent challengers',()=>authDatabase(async({service,pool})=>{
  const a=await leader(service,pool,'Cap Cotas'),members=[a];
  for(let i=0;i<3;i++){
    const b=await actor(service,pool,'Membro '+i);await b.act('crew.join',{crewId:a.crewId});members.push({...b,crewId:a.crewId});
  }
  await Promise.all(members.map(a=>a.act('crew.expedition',{op:'begin'})));
  const results=await Promise.all(members.map(a=>finish(pool,a.id)));
  assert.deepEqual(results.map(r=>r!.run!.materials).sort((a,b)=>b-a),[10,1,1,0]);
  assert.equal(results.reduce((total,r)=>total+r!.run!.crewXp,0),40);
  const stored=(await pool.query('SELECT amount FROM mare_game.crew_ship_materials WHERE crew_id=$1 AND profession=$2',[a.crewId,'doctor'])).rows[0];
  assert.equal(Number(stored.amount),12);
  assert.equal((await a.crew()).group!.xp,40);
  await Promise.all(members.map(a=>finish(pool,a.id)));
  assert.equal((await a.crew()).group!.xp,40);
  assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.crew_contribution_coins')).rows[0].n,4);
}));

test('abandon consumes the daily entry, while an economic failure rolls back settlement completely',()=>authDatabase(async({service,pool})=>{
  const a=await leader(service,pool,'Cap Saída');
  const begun=await a.act('crew.expedition',{op:'begin'}),run=begun.crewExpedition!.run!;
  const quit=await a.act('crew.expedition',{op:'leave',encounterId:run.id});
  assert.equal(quit.crewExpedition!.run!.status,'abandoned');assert.equal(quit.crewExpedition!.run!.coins,0);
  assert.equal((await a.crew()).coins.balance,0);
  await assert.rejects(a.act('crew.expedition',{op:'begin'}),{code:'crew_expedition_daily_limit'});
  const b=await actor(service,pool,'Falha Exp');await b.act('crew.join',{crewId:a.crewId});
  await b.act('crew.expedition',{op:'begin'});
  await pool.query("ALTER TABLE mare_game.crew_ship_material_ledger ADD CONSTRAINT fixture_reject_reward CHECK(kind<>'expedition')");
  await assert.rejects(finish(pool,b.id),{code:'23514'});
  const rollback=(await pool.query('SELECT status,settled_at,damage FROM mare_game.crew_expedition_runs WHERE character_id=$1',[b.id])).rows[0];
  assert.equal(rollback.status,'active');assert.equal(rollback.settled_at,null);assert.equal(Number(rollback.damage),0);
  assert.equal((await a.crew()).group!.xp,0);assert.equal((await b.crew()).coins.balance,0);
  await pool.query('ALTER TABLE mare_game.crew_ship_material_ledger DROP CONSTRAINT fixture_reject_reward');
  assert.equal((await finish(pool,b.id))!.run!.materials,10);
}));

test('ship upgrades debit all professions atomically and supply purchases are bound and weekly-limited',()=>authDatabase(async({service,pool})=>{
  const a=await leader(service,pool,'Cap Obras');
  await pool.query('UPDATE mare_game.crews SET xp=7500,treasury=200000 WHERE id=$1',[a.crewId]);
  await assert.rejects(a.act('crew.upgrade',{facility:'hull',expectedLevel:1}),{code:'crew_insufficient_materials'});
  assert.equal((await a.crew()).group!.treasury,200000);assert.equal((await a.crew()).group!.facilities.hull,1);
  await pool.query("INSERT INTO mare_game.crew_ship_materials(crew_id,profession,amount) SELECT $1,unnest(ARRAY['doctor','command','cook','carpenter','navigator']),20",[a.crewId]);
  const upgrade=await a.input('crew.upgrade',{facility:'hull',expectedLevel:1}),built=await a.send(upgrade);
  assert.deepEqual(await a.send(upgrade),built);assert.equal((await a.crew()).group!.treasury,128000);
  assert.equal((await pool.query('SELECT sum(amount)::int n FROM mare_game.crew_ship_materials WHERE crew_id=$1',[a.crewId])).rows[0].n,0);
  await pool.query("INSERT INTO mare_game.crew_contribution_coins(character_id,reference_id,amount,cycle,mission_kind) VALUES($1,$2,150,0,'kills')",[a.id,randomUUID()]);
  const purchase=await a.input('crew.buy-supply',{itemId:'laugh-tale-star'}),bought=await a.send(purchase);
  assert.deepEqual(await a.send(purchase),bought);assert.equal((await a.crew()).coins.balance,100);
  await assert.rejects(a.act('crew.buy-supply',{itemId:'laugh-tale-star'}),{code:'crew_supply_weekly_limit'});
  assert.equal((await a.crew()).coins.balance,100);
  const inventory=(await pool.query('SELECT inventory FROM mare_game.game_inventory WHERE character_id=$1',[a.id])).rows[0].inventory;
  const star=inventory.find((item:any)=>item.origin==='Loja da Tripulação');assert.ok(star);
  assert.equal(star.binding,'character');assert.equal(star.boundToCharacter,a.id);
  await a.act('crew.buy-supply',{itemId:'kairoseki-anchor'});assert.equal((await a.crew()).coins.balance,50);
  await pool.query('UPDATE mare_game.character_progression SET gold=3000 WHERE character_id=$1',[a.id]);
  const gift=await a.input('crew.donate',{amount:2000}),donated=await a.send(gift);
  assert.deepEqual(await a.send(gift),donated);assert.equal((await service.characterState(a.token,a.id)).gold,'1000');
  await assert.rejects(a.act('crew.donate',{amount:1}),{code:'crew_donation_limit'});
}));

test('arena polling has its own bounded budget and a potion replay debits stock only once',()=>authDatabase(async({service,pool})=>{
  const a=await leader(service,pool,'Cap Poções');
  const begun=await a.act('crew.expedition',{op:'begin'}),run=begun.crewExpedition!.run!;
  // A normal 750 ms poll reaches 80 requests/minute without any player inputs.
  for(let i=0;i<65;i++)await a.act('crew.expedition',{op:'advance',encounterId:run.id});
  const row=(await pool.query('SELECT state FROM mare_game.crew_expedition_runs WHERE id=$1',[run.id])).rows[0];
  row.state.battle.hp=1;row.state.battle.potionReadyAt=0;row.state.fighter.potions=2;row.state.usedPotions=0;
  row.state.fighter.preferences={...row.state.fighter.preferences,autoHealthPotion:false,autoManaPotion:false};
  await pool.query('UPDATE mare_game.crew_expedition_runs SET state=$2 WHERE id=$1',[run.id,row.state]);
  await pool.query('UPDATE mare_game.game_inventory SET potions=2 WHERE character_id=$1',[a.id]);
  const drink=await a.input('crew.expedition',{op:'advance',encounterId:run.id,command:{type:'potion',kind:'health'}});
  const receipt=await a.send(drink);
  assert.equal((receipt.crewExpedition!.run!.snapshot.player as any).potions,1);
  assert.deepEqual(await a.send(drink),receipt);
  assert.equal((await pool.query('SELECT potions FROM mare_game.game_inventory WHERE character_id=$1',[a.id])).rows[0].potions,1);
  assert.equal(receipt.state.version,drink.expectedVersion+1);
  for(let i=0;i<113;i++)await a.act('crew.expedition',{op:'advance',encounterId:run.id});
  await assert.rejects(a.act('crew.expedition',{op:'advance',encounterId:run.id}),{code:'command_rate_limited'});
}));

test('migration replay preserves progress and late runtime provisioning can settle without delete privileges',()=>authDatabase(async({service,pool})=>{
  const a=await leader(service,pool,'Cap Grants');
  const begun=await a.act('crew.expedition',{op:'begin'}),run=begun.crewExpedition!.run!;
  const role='crew_exp_test_'+randomUUID().replaceAll('-','');
  await pool.query(`CREATE ROLE ${role} NOLOGIN`);
  try{
    await pool.query((await readFile(new URL('../../infra/postgres/grant-auth.sql',import.meta.url),'utf8')).replaceAll('mare_runtime',`"${role}"`));
    const result=await tx(pool,a.id,async c=>{
      await c.query(`SET LOCAL ROLE ${role}`);
      return advanceCrewExpedition(c,a.id,{now:new Date(Date.parse(run.endsAt)+1)});
    });
    assert.equal(result!.run!.materials,10);
    const before=(await pool.query('SELECT * FROM mare_game.crew_ship_materials WHERE crew_id=$1',[a.crewId])).rows;
    const migration=await readFile(new URL('../../apps/game-server/migrations/0132_crew_expedition.sql',import.meta.url),'utf8');
    await pool.query(migration);await pool.query(migration);
    assert.deepEqual((await pool.query('SELECT * FROM mare_game.crew_ship_materials WHERE crew_id=$1',[a.crewId])).rows,before);
    const grants=(await pool.query("SELECT has_table_privilege($1,'mare_game.crew_expedition_runs','DELETE') can_delete,has_column_privilege($1,'mare_game.crew_expedition_runs','character_id','UPDATE') can_reassign",[role])).rows[0];
    assert.equal(grants.can_delete,false);assert.equal(grants.can_reassign,false);
  }finally{
    await pool.query(`DROP OWNED BY ${role}`);await pool.query(`DROP ROLE ${role}`);
  }
}));

for(const kind of ['hunt','dungeon'] as const)test('party '+kind+' cannot move a ready peer into shared combat while its expedition is active',()=>authDatabase(async({service,pool})=>{
  const a=await leader(service,pool,'Cap Party'),b=await actor(service,pool,'Mar Exp');
  await b.act('crew.join',{crewId:a.crewId});
  await pool.query('UPDATE mare_game.character_progression SET level=20 WHERE character_id=ANY($1::uuid[])',[[a.id,b.id]]);
  await a.act('party.create');await a.act('party.invite',{name:'Mar Exp'});
  const invite=(await pool.query("SELECT id FROM mare_game.party_invites WHERE target_id=$1 AND status='pending'",[b.id])).rows[0];
  await b.act('party.respond',{inviteId:invite.id,accept:true});
  await service.onlineState(a.token,a.id);await service.onlineState(b.token,b.id);
  await a.act('party.prepare',{kind,destination:kind==='hunt'?'dawn':'alvida'});
  const nonce=(await pool.query('SELECT preparation FROM mare_game.parties WHERE leader_id=$1',[a.id])).rows[0].preparation.nonce;
  await a.act('party.ready',{nonce,ready:true});await b.act('party.ready',{nonce,ready:true});
  const begun=await b.act('crew.expedition',{op:'begin'}),run=begun.crewExpedition!.run!;
  await assert.rejects(a.act('party.start',{nonce}),{code:'party_member_unavailable'});
  await assert.rejects(a.act('party.prepare',{kind,destination:kind==='hunt'?'dawn':'alvida'}),{code:'party_member_unavailable'});
  const battle=(await pool.query('SELECT simulation FROM mare_game.character_battles WHERE character_id=$1',[b.id])).rows[0].simulation;
  assert.equal(battle.partyInstanceId,undefined);
  assert.equal((await pool.query('SELECT map_id FROM mare_game.character_world WHERE character_id=$1',[b.id])).rows[0].map_id,'lobby');
  assert.equal((await pool.query('SELECT status FROM mare_game.crew_expedition_runs WHERE id=$1',[run.id])).rows[0].status,'active');
  assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.party_instances WHERE ended_at IS NULL')).rows[0].n,0);
  await b.act('crew.expedition',{op:'leave',encounterId:run.id});
  await a.act('party.start',{nonce});
  assert.ok((await pool.query('SELECT simulation FROM mare_game.character_battles WHERE character_id=$1',[b.id])).rows[0].simulation.partyInstanceId,'party access returns after the individual attempt ends');
}));

test('kingdom war participation blocks expedition entry without spending the attempt and permits legacy advance/leave',()=>authDatabase(async({service,pool})=>{
  const a=await leader(service,pool,'Cap Guerra'),W=require('../../kingdom-war.js');
  const now=(await pool.query('SELECT clock_timestamp() now')).rows[0].now.getTime(),day=calendar(now).dayKey;
  const times={...W.calendar(now),id:day,prepare:now-600000,start:now-10000,cutoff:now+1800000,finish:now+3600000};
  const war=W.create(times);war.phase='active';war.players[a.id]={id:a.id,state:'battle',withdrawn:false,present:true};
  await pool.query('INSERT INTO mare_game.extra_event_windows(kind,edition_day,request_id,opens_at,ends_at,timing) VALUES($1,$2,$3,$4,$5,$6)',
    ['kingdom-war',day,randomUUID(),new Date(times.prepare),new Date(times.finish),times]);
  await pool.query('INSERT INTO mare_game.kingdom_war_editions(id,state) VALUES($1,$2)',[times.id,war]);
  const before=(await service.characterState(a.token,a.id)).version;
  await assert.rejects(a.act('world.return'),{code:'war_activity_locked'});
  await assert.rejects(a.act('crew.expedition',{op:'begin'}),{code:'war_activity_locked'});
  assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.crew_expedition_runs WHERE character_id=$1',[a.id])).rows[0].n,0);
  assert.equal((await service.characterState(a.token,a.id)).version,before);
  war.players[a.id].withdrawn=true;
  await pool.query('UPDATE mare_game.kingdom_war_editions SET state=$2 WHERE id=$1',[times.id,war]);
  const begun=await a.act('crew.expedition',{op:'begin'}),run=begun.crewExpedition!.run!;
  await assert.rejects(a.act('war.execute',{op:'presence'}),{code:'crew_expedition_combat_locked'});
  // A pre-existing overlapping record must not strand an already running attempt.
  war.players[a.id].withdrawn=false;
  await pool.query('UPDATE mare_game.kingdom_war_editions SET state=$2 WHERE id=$1',[times.id,war]);
  assert.equal((await a.act('crew.expedition',{op:'advance',encounterId:run.id})).crewExpedition!.run!.status,'active');
  assert.equal((await a.act('crew.expedition',{op:'leave',encounterId:run.id})).crewExpedition!.run!.status,'abandoned');
}));

test('God Valley registration blocks expedition entry until cancellation and permits legacy advance/leave',()=>authDatabase(async({service,pool})=>{
  const a=await leader(service,pool,'Cap Valley'),V=require('../../god-valley-war-rules.cjs');
  const now=(await pool.query('SELECT clock_timestamp() now')).rows[0].now.getTime(),day=calendar(now).dayKey;
  const times={...V.calendar(now),id:'god-valley:extra:'+day,registrationOpensAt:now-60000,startsAt:now+300000,endsAt:now+1500000,phase:'registration'};
  await pool.query('INSERT INTO mare_game.extra_event_windows(kind,edition_day,request_id,opens_at,ends_at,timing) VALUES($1,$2,$3,$4,$5,$6)',
    ['god-valley',day,randomUUID(),new Date(times.registrationOpensAt),new Date(times.endsAt),times]);
  await a.act('godValley.execute',{op:'register'});
  const member=(await pool.query('SELECT * FROM mare_game.god_valley_members WHERE character_id=$1',[a.id])).rows[0];
  const before=(await service.characterState(a.token,a.id)).version;
  await assert.rejects(a.act('crew.expedition',{op:'begin'}),{code:'god_valley_leave_required'});
  assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.crew_expedition_runs WHERE character_id=$1',[a.id])).rows[0].n,0);
  assert.equal((await service.characterState(a.token,a.id)).version,before);
  await a.act('godValley.execute',{op:'unregister'});
  const begun=await a.act('crew.expedition',{op:'begin'}),run=begun.crewExpedition!.run!;
  await assert.rejects(a.act('godValley.execute',{op:'register'}),{code:'crew_expedition_combat_locked'});
  // Cover recovery from an old overlapping membership without needing a new arena.
  await pool.query('INSERT INTO mare_game.god_valley_members(event_id,edition_id,character_id,account_id,faction_id) VALUES($1,$2,$3,$4,$5)',
    [member.event_id,member.edition_id,a.id,member.account_id,member.faction_id]);
  await pool.query("UPDATE mare_game.god_valley_events SET state=jsonb_set(state,'{phase}','\"active\"') WHERE id=$1",[member.event_id]);
  assert.equal((await a.act('crew.expedition',{op:'advance',encounterId:run.id})).crewExpedition!.run!.status,'active');
  assert.equal((await a.act('crew.expedition',{op:'leave',encounterId:run.id})).crewExpedition!.run!.status,'abandoned');
}));

async function chroniclesParty(service:AuthService,pool:pg.Pool){
  const a=await leader(service,pool,'Cap Cron'),b=await actor(service,pool,'Mar Cron');
  await b.act('crew.join',{crewId:a.crewId});
  await pool.query('UPDATE mare_game.character_progression SET level=40 WHERE character_id=ANY($1::uuid[])',[[a.id,b.id]]);
  for(const who of [a,b])await pool.query('UPDATE mare_game.game_inventory SET inventory=inventory||$2::jsonb WHERE character_id=$1',
    [who.id,JSON.stringify([{id:randomUUID(),def:262,level:1,plus:0,locked:false,obtainedAt:1,rarity:'legendary',qty:2}])]);
  await a.act('party.create');await a.act('party.invite',{name:'Mar Cron'});
  const invite=(await pool.query("SELECT id FROM mare_game.party_invites WHERE target_id=$1 AND status='pending'",[b.id])).rows[0];
  await b.act('party.respond',{inviteId:invite.id,accept:true});
  await service.onlineState(a.token,a.id);await service.onlineState(b.token,b.id);
  return {a,b};
}
async function readyChronicles(pool:pg.Pool,a:Awaited<ReturnType<typeof actor>>,b:Awaited<ReturnType<typeof actor>>){
  await a.act('chronicles.execute',{op:'prepare',guardianId:'benn-beckman'});
  const room=(await pool.query("SELECT id,nonce FROM mare_game.chronicles_encounters WHERE leader_id=$1 AND status='preparing'",[a.id])).rows[0];
  for(const who of [a,b])await who.act('chronicles.execute',{op:'ready',nonce:room.nonce,ready:true});
  return room;
}
async function keysRemaining(pool:pg.Pool,ids:string[]){
  return (await pool.query(`SELECT i.character_id,COALESCE(sum(CASE WHEN (item->>'def')::int=262 THEN COALESCE((item->>'qty')::int,1) ELSE 0 END),0)::int quantity
    FROM mare_game.game_inventory i CROSS JOIN LATERAL jsonb_array_elements(i.inventory) item
    WHERE i.character_id=ANY($1::uuid[]) GROUP BY i.character_id ORDER BY i.character_id`,[ids])).rows.map(row=>row.quantity);
}
async function legacyExpeditionDuringPreparation(pool:pg.Pool,b:Awaited<ReturnType<typeof actor>>,room:{id:string}){
  // Recreate a pre-fix overlap without disabling receipt guards. This unconsumed
  // preparation row is removed and restored only by the isolated admin fixture.
  const member=(await pool.query('DELETE FROM mare_game.chronicles_members WHERE encounter_id=$1 AND character_id=$2 AND consumed_at IS NULL RETURNING *',[room.id,b.id])).rows[0];
  assert.ok(member);
  const begun=await b.act('crew.expedition',{op:'begin'});
  await pool.query('INSERT INTO mare_game.chronicles_members(encounter_id,character_id,ready,control_epoch,last_seen) VALUES($1,$2,$3,$4,clock_timestamp())',
    [room.id,b.id,member.ready,member.control_epoch]);
  return begun.crewExpedition!.run!;
}

for(const status of ['preparing','active'] as const)test('Chronicles '+status+' reserves the member before expedition entry without spending a daily attempt',()=>authDatabase(async({service,pool})=>{
  const {a,b}=await chroniclesParty(service,pool),room=await readyChronicles(pool,a,b);
  if(status==='active')await a.act('chronicles.execute',{op:'start',nonce:room.nonce});
  const before=(await service.characterState(b.token,b.id)).version,keys=await keysRemaining(pool,[a.id,b.id]);
  await assert.rejects(b.act('crew.expedition',{op:'begin'}),{code:'chronicles_leave_required'});
  assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.crew_expedition_runs WHERE character_id=$1',[b.id])).rows[0].n,0);
  assert.equal((await service.characterState(b.token,b.id)).version,before);
  assert.deepEqual(await keysRemaining(pool,[a.id,b.id]),keys);
  await b.act('chronicles.execute',{op:'leave'});
  assert.equal((await b.act('crew.expedition',{op:'begin'})).crewExpedition!.run!.status,'active');
}));

test('Chronicles preparation cannot reserve a peer already fighting the Sea King',()=>authDatabase(async({service,pool})=>{
  const {a,b}=await chroniclesParty(service,pool),begun=await b.act('crew.expedition',{op:'begin'}),run=begun.crewExpedition!.run!;
  await assert.rejects(a.act('chronicles.execute',{op:'prepare',guardianId:'benn-beckman'}),{code:'chronicles_member_unavailable'});
  assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.chronicles_encounters')).rows[0].n,0);
  assert.deepEqual(await keysRemaining(pool,[a.id,b.id]),[2,2]);
  assert.equal((await pool.query('SELECT status FROM mare_game.crew_expedition_runs WHERE id=$1',[run.id])).rows[0].status,'active');
  assert.equal((await pool.query('SELECT map_id FROM mare_game.character_world WHERE character_id=$1',[b.id])).rows[0].map_id,'lobby');
  await b.act('crew.expedition',{op:'leave',encounterId:run.id});
  await a.act('chronicles.execute',{op:'prepare',guardianId:'benn-beckman'});
}));

test('Chronicles start rechecks a ready peer expedition under its locks before consuming keys or moving anyone',()=>authDatabase(async({service,pool})=>{
  const {a,b}=await chroniclesParty(service,pool),room=await readyChronicles(pool,a,b);
  const run=await legacyExpeditionDuringPreparation(pool,b,room);
  const versions=(await pool.query('SELECT id,state_version FROM mare_game.characters WHERE id=ANY($1::uuid[]) ORDER BY id',[[a.id,b.id]])).rows;
  await assert.rejects(a.act('chronicles.execute',{op:'start',nonce:room.nonce}),{code:'chronicles_member_unavailable'});
  assert.deepEqual((await pool.query('SELECT id,state_version FROM mare_game.characters WHERE id=ANY($1::uuid[]) ORDER BY id',[[a.id,b.id]])).rows,versions);
  assert.deepEqual(await keysRemaining(pool,[a.id,b.id]),[2,2]);
  assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.chronicles_members WHERE consumed_at IS NOT NULL')).rows[0].n,0);
  assert.equal((await pool.query('SELECT status FROM mare_game.chronicles_encounters WHERE id=$1',[room.id])).rows[0].status,'preparing');
  assert.equal((await pool.query('SELECT map_id FROM mare_game.character_world WHERE character_id=$1',[b.id])).rows[0].map_id,'lobby');
  assert.equal((await pool.query('SELECT simulation FROM mare_game.character_battles WHERE character_id=$1',[b.id])).rows[0].simulation.chroniclesInstanceId,undefined);
  assert.equal((await b.act('crew.expedition',{op:'advance',encounterId:run.id})).crewExpedition!.run!.status,'active');
  await b.act('crew.expedition',{op:'leave',encounterId:run.id});
  await a.act('chronicles.execute',{op:'start',nonce:room.nonce});
  assert.deepEqual(await keysRemaining(pool,[a.id,b.id]),[1,1]);
}));

test('Legacy active Chronicles membership does not strand expedition advance or leave',()=>authDatabase(async({service,pool})=>{
  const {a,b}=await chroniclesParty(service,pool),room=await readyChronicles(pool,a,b);
  const run=await legacyExpeditionDuringPreparation(pool,b,room);
  // Materialize the historical double-active state using an actual Chronicles
  // start, then restore the isolated attempt without changing any receipt.
  await pool.query("UPDATE mare_game.crew_expedition_runs SET status='abandoned',completed_at=clock_timestamp() WHERE id=$1",[run.id]);
  await a.act('chronicles.execute',{op:'start',nonce:room.nonce});
  await pool.query("UPDATE mare_game.crew_expedition_runs SET status='active',completed_at=NULL WHERE id=$1",[run.id]);
  assert.equal((await b.act('crew.expedition',{op:'advance',encounterId:run.id})).crewExpedition!.run!.status,'active');
  const left=await b.act('crew.expedition',{op:'leave',encounterId:run.id});
  assert.equal(left.crewExpedition!.run!.status,'abandoned');
  assert.equal(left.crewExpedition!.run!.coins,0);
  assert.equal((await pool.query('SELECT map_id FROM mare_game.character_world WHERE character_id=$1',[b.id])).rows[0].map_id,'santuario-poneglyphs');
  assert.equal((await pool.query('SELECT simulation FROM mare_game.character_battles WHERE character_id=$1',[b.id])).rows[0].simulation.chroniclesInstanceId,room.id);
  assert.deepEqual(await keysRemaining(pool,[a.id,b.id]),[1,1]);
}));
