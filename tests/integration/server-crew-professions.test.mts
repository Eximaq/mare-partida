import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {test} from 'node:test';
import type pg from 'pg';
import type {AuthService} from '../../apps/game-server/src/auth/service.js';
import {readCrew} from '../../apps/game-server/src/characters/crew.js';
import {readCombatInputs} from '../../apps/game-server/src/characters/combat-inputs.js';
import {creditProfessionKills,creditProfessionPrison,readCharacterCrewBenefits,readProfession} from '../../apps/game-server/src/characters/crew-professions.js';
import {professionWeek} from '../../apps/game-server/src/characters/crew-profession-rules.js';
import {authDatabase,seedKairoseki} from './auth-support.mjs';

type Command=Parameters<AuthService['command']>[2];
async function transaction<T>(pool:pg.Pool,run:(client:pg.PoolClient)=>Promise<T>){
  const client=await pool.connect();
  try{await client.query('BEGIN');const result=await run(client);await client.query('COMMIT');return result;}
  catch(error){await client.query('ROLLBACK');throw error;}
  finally{client.release();}
}
async function actor(service:AuthService,name:string){
  const {token}=await service.login(randomUUID()+'@example.invalid','fixture');
  const {id}=await service.createCharacter(token,{name,classId:'sword',factionId:'pirate'});
  const control=await service.acquireControl(token,id);
  const state=()=>service.characterState(token,id);
  const act=async(action:string,payload:object={})=>service.command(token,id,{action,payload,requestId:randomUUID(),expectedVersion:(await state()).version,control:{epoch:control.epoch,token:control.token}} as Command);
  await act('items.initialize');
  return {id,state,act};
}

test('profession remains permanent, credits are personal and receipts survive weekly renewal',()=>authDatabase(async({service,pool})=>{
  const a=await actor(service,'Cozinheiro de Teste');
  const read=()=>transaction(pool,c=>readProfession(c,a.id));
  assert.equal((await read())!.profession,null);
  await a.act('crew.profession',{profession:'cook'});
  await assert.rejects(a.act('crew.profession',{profession:'doctor'}),{code:'profession_already_chosen'});
  const before=await a.state(),original=(await read())!.week!;
  assert.equal(original.objectives.find(o=>o.id==='donation')?.available,false);
  assert.equal((await read())!.futureBoss.enabled,false);
  const collect=original.objectives.find(o=>o.id==='collection')!,week=professionWeek(Date.parse(original.startAt)),oldWeek=new Date(week.start-7*86400000);
  await pool.query('UPDATE mare_game.character_professions SET chosen_at=$2 WHERE character_id=$1',[a.id,oldWeek]);
  await pool.query("UPDATE mare_game.profession_weeks SET week_start=$2, issued_at=$3, spec=jsonb_set(spec,'{targets}',$4) WHERE character_id=$1",[a.id,oldWeek.toISOString().slice(0,10),oldWeek,JSON.stringify({donation:1,hunt:1,collection:2,prison:1})]);
  const fresh=(await read())!.week!;
  assert.equal(fresh.earnedXp,0);
  const kill=(id:string,area=collect.area!,monster=collect.monster!)=>({id,area,monster:{type:monster,level:collect.level!}});
  const occurred=new Date(oldWeek.getTime()+86_400_000),oldFloor=original.objectives.find(o=>o.id==='prison')!.floor!;
  const wrong=kill('wrong-map','swamp'),wrongSpecies=kill('wrong-species',collect.area!,'unmatched'),miss=kill('miss');
  await transaction(pool,c=>creditProfessionKills(c,a.id,[wrong,wrongSpecies,miss],occurred,()=>false));
  await transaction(pool,c=>creditProfessionKills(c,a.id,[miss,kill('first')],occurred,()=>true));
  const older=()=>pool.query("SELECT progress,material_count FROM mare_game.profession_weeks WHERE character_id=$1 AND week_start<$2",[a.id,week.key]).then(x=>x.rows[0]);
  assert.equal((await older()).progress.collection,1,'a failed roll stays failed when replayed');
  assert.equal((await older()).material_count,0,'expired materials never return to the live pile');
  await transaction(pool,async c=>{
    await creditProfessionKills(c,a.id,[kill('last'),kill('extra')],occurred,()=>true);
    await creditProfessionPrison(c,a.id,'bad-floor',oldFloor+1,occurred);
    await creditProfessionPrison(c,a.id,'good-floor',oldFloor,occurred);
    await creditProfessionPrison(c,a.id,'good-floor',oldFloor,occurred);
    await creditProfessionKills(c,a.id,[miss,kill('first'),kill('last')],undefined,()=>true);
  });
  const progress=await read();
  assert.equal(progress!.experience,850);
  assert.equal(progress!.week!.earnedXp,0);
  assert.equal(Object.hasOwn(progress!,'history'),false);
  const ledger=await pool.query<{amount:number}>('SELECT amount FROM mare_game.profession_xp WHERE character_id=$1 ORDER BY amount',[a.id]);
  assert.deepEqual(ledger.rows.map(row=>row.amount),[200,250,400]);
  assert.equal(progress!.week!.objectives.find(o=>o.id==='collection')?.progress,0);
  assert.equal((await a.state()).experience,before.experience);
}));

test('server caps professional XP and applies the strongest offline specialist subject to facility level',()=>authDatabase(async({service,pool})=>{
  const a=await actor(service,'Capitão de Teste'),b=await actor(service,'Especialista de Teste');
  const fighter=()=>transaction(pool,async c=>(await readCombatInputs(c,[a.id])).get(a.id)!.fighter(null));
  const before=await fighter();
  await a.act('crew.profession',{profession:'cook'});
  await b.act('crew.profession',{profession:'cook'});
  await seedKairoseki(pool,a.id,10,true);
  await a.act('crew.create',{name:'Tripulação de Teste',tag:'TEST',flag:'1'+'0'.repeat(1023),policy:'open',minLevel:1});
  const crew=await transaction(pool,c=>readCrew(c,a.id));
  const project=(facility:string)=>transaction(pool,async c=>(await readCrew(c,a.id)).group?.projects.find(p=>p.facility===facility));
  assert.deepEqual(crew.group?.projects.find(p=>p.facility==='hull')?.nextBenefit,{kind:'capacity',current:12,next:16});
  assert.deepEqual(crew.group?.projects.find(p=>p.facility==='warehouse')?.nextBenefit,{kind:'shop',id:'rankC',current:false,next:false,requiredLevel:3});
  assert.deepEqual(crew.group?.projects.find(p=>p.facility==='infirmary')?.nextBenefit,{
    kind:'profession',id:'doctor',current:0,next:0,currentLevelCap:2,nextLevelCap:4,
  });
  await b.act('crew.join',{crewId:crew.group!.id});
  const benefits=()=>transaction(pool,c=>readCharacterCrewBenefits(c,a.id));
  assert.equal((await benefits()).cook,.01);
  await pool.query('UPDATE mare_game.character_professions SET experience=10799,trained_level=9 WHERE character_id=$1',[b.id]);
  assert.equal((await benefits()).cook,.02,'facility 1 uses at most profession level 2');
  assert.deepEqual((await project('galley'))?.nextBenefit,{
    kind:'profession',id:'cook',current:.02,next:.04,currentLevelCap:2,nextLevelCap:4,
  });
  await pool.query("UPDATE mare_game.crews SET facilities=jsonb_set(facilities,'{galley}','5') WHERE id=$1",[crew.group!.id]);
  assert.equal((await benefits()).cook,.09);
  assert.equal((await project('galley'))?.nextBenefit,null);
  const {week}= (await transaction(pool,c=>readProfession(c,b.id)))!;
  const floor=week!.objectives.find(o=>o.id==='prison')!.floor!;
  await transaction(pool,c=>creditProfessionPrison(c,b.id,'cap-floor',floor));
  assert.equal((await transaction(pool,c=>readProfession(c,b.id)))!.experience,10800);
  assert.equal((await benefits()).cook,.09,'new XP does not bypass paid training');
  await pool.query('UPDATE mare_game.character_progression SET gold=128200 WHERE character_id=$1',[b.id]);
  await b.act('crew.profession-promote',{expectedLevel:9});
  assert.equal((await benefits()).cook,.10);
  const boosted=await fighter();
  assert.deepEqual(boosted.allocated,before.allocated);
  // Compare both sides at the same six-decimal precision, not IEEE-754 rounding noise.
  assert.equal(Math.round(boosted.total.vitality*1e6)/1e6,Math.round(before.total.vitality*1.10*1e6)/1e6);
  await b.act('crew.leave');
  assert.equal((await benefits()).cook,.01);
  assert.equal((await transaction(pool,c=>readProfession(c,b.id)))!.level,10);
}));

test('ship work debits the quoted doubled price and uses the Carpenter level before the upgrade',()=>authDatabase(async({service,pool})=>{
  const captain=await actor(service,'Capitão da Obra'),specialist=await actor(service,'Carpinteiro');
  await seedKairoseki(pool,captain.id,10,true);
  await captain.act('crew.create',{name:'Estaleiro do Teste',tag:'OBRA',flag:'1'+'0'.repeat(1023),policy:'open',minLevel:1});
  const crew=()=>transaction(pool,c=>readCrew(c,captain.id));
  const id=(await crew()).group!.id;
  await specialist.act('crew.join',{crewId:id});
  await specialist.act('crew.profession',{profession:'carpenter'});
  await pool.query('UPDATE mare_game.character_professions SET experience=10800,trained_level=10 WHERE character_id=$1',[specialist.id]);
  await pool.query('UPDATE mare_game.crews SET xp=22500,treasury=68399 WHERE id=$1',[id]);

  const before=(await crew()).group!;
  assert.equal(before.benefits.carpenter,.05);
  assert.equal(before.projects.find(p=>p.facility==='workshop')?.cost,68400);
  await assert.rejects(captain.act('crew.upgrade',{facility:'workshop',expectedLevel:1}),{code:'crew_insufficient_treasury'});
  assert.equal((await crew()).group!.treasury,68399);

  await pool.query('UPDATE mare_game.crews SET treasury=68400 WHERE id=$1',[id]);
  await captain.act('crew.upgrade',{facility:'workshop',expectedLevel:1});
  const built=(await crew()).group!;
  assert.equal(built.treasury,0);
  assert.equal(built.benefits.carpenter,.10);
  assert.equal(built.history.find(row=>row.facility==='workshop')?.amount,68400);

  await pool.query("UPDATE mare_game.crews SET facilities=jsonb_set(facilities,'{workshop}','5'),treasury=200000 WHERE id=$1",[id]);
  const atCap=(await crew()).group!;
  assert.equal(atCap.benefits.carpenter,.25);
  assert.equal(atCap.projects.find(p=>p.facility==='infirmary')?.cost,54000);
  assert.equal(atCap.projects.find(p=>p.facility==='hull')?.cost,108000);
  await captain.act('crew.upgrade',{facility:'infirmary',expectedLevel:1});
  await captain.act('crew.upgrade',{facility:'hull',expectedLevel:1});
  const final=(await crew()).group!;
  assert.equal(final.treasury,38000);
  assert.equal(final.history.find(row=>row.facility==='infirmary')?.amount,54000);
  assert.equal(final.history.find(row=>row.facility==='hull')?.amount,108000);
  assert.equal((await crew()).listing.length,0);
  assert.equal((await transaction(pool,c=>readCrew(c,captain.id,'OBRA',true))).listing[0]?.id,id);
}));

test('manual potion recovery uses the Doctor bonus without increasing general healing',()=>authDatabase(async({service,pool})=>{
  const a=await actor(service,'Paciente de Teste');
  const doctor=await actor(service,'Doutora de Teste');
  await doctor.act('crew.profession',{profession:'doctor'});
  await a.act('world.initialize');
  await a.act('battle.start');
  const fighter=()=>transaction(pool,async c=>(await readCombatInputs(c,[a.id])).get(a.id)!.fighter(null));
  const before=await fighter();
  const wounded=()=>pool.query("UPDATE mare_game.character_battles SET simulation=jsonb_set(simulation,'{hp}','1') WHERE character_id=$1",[a.id]);
  const hp=()=>pool.query("SELECT (simulation->>'hp')::float8 hp FROM mare_game.character_battles WHERE character_id=$1",[a.id]).then(r=>r.rows[0].hp as number);
  await wounded();
  await a.act('potions.use');
  const ordinary=(await hp())-1;
  await seedKairoseki(pool,doctor.id,10,true);
  await doctor.act('crew.create',{name:'Tripulação da Cura',tag:'CURA',flag:'1'+'0'.repeat(1023),policy:'open',minLevel:1});
  const crew=await transaction(pool,c=>readCrew(c,doctor.id));
  await a.act('crew.join',{crewId:crew.group!.id});
  await pool.query('UPDATE mare_game.character_professions SET experience=10800,trained_level=10 WHERE character_id=$1',[doctor.id]);
  await pool.query("UPDATE mare_game.crews SET facilities=jsonb_set(facilities,'{infirmary}','5') WHERE id=$1",[crew.group!.id]);
  assert.deepEqual(await fighter(),{...before,sourceVersion:(await a.state()).version});
  await wounded();
  await pool.query("UPDATE mare_game.character_battles SET simulation=jsonb_set(simulation,'{potionReadyAt}','1') WHERE character_id=$1",[a.id]);
  await a.act('potions.use');
  assert(Math.abs((await hp())-1-ordinary*1.15)<1e-6);
}));
