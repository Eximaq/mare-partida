import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';
import type {PoolClient} from 'pg';
import {crewExpeditionPayloadSchema,type CrewExpeditionPayload} from '@mare/shared';
import {AuthFault} from '../auth/errors.js';
import {digest} from '../auth/vault.js';
import {readCharacterState} from './state.js';
import {readBattle,pauseBattle,storeBattle} from './battle.js';
import {readWorld,stopWorld} from './world.js';
import {readPublicProfileInputs} from './combat-inputs.js';
import {publicOutfit} from './peer-appearance.js';
import {crewMember,lockCrew} from './crew-store.js';
import {crewExpeditionCoins,crewExpeditionPolicy,crewMaterialProfessions,type CrewMaterialProfession} from './crew-config.js';
import {chroniclesMembership} from './chronicles-store.js';

const require=createRequire(import.meta.url);
const calendar=require('../../../../daily-login-system.js').calendar;
const combat=()=>require('../../../../crew-expedition-combat.cjs');
type Intent=Extract<CrewExpeditionPayload,{op:'advance'}>['command'];
type Run={id:string;character_id:string;crew_id:string;day_key:string;profession:CrewMaterialProfession;
  started_at:Date;ends_at:Date;advanced_at:Date;status:'active'|'completed'|'defeated'|'abandoned';
  state:any;return_context:{mapId?:string;area?:string|null;auto?:boolean};damage:string;coins:number;crew_xp:0|40;material_amount:number;
  completed_at:Date|null;settled_at:Date|null};
export type CrewExpeditionAdvanceOptions={encounterId?:string;command?:Intent;now?:Date;leave?:boolean;project?:boolean};

export async function crewExpeditionAvailable(c:PoolClient){
  return Boolean((await c.query("SELECT to_regclass('mare_game.crew_expedition_runs') present")).rows[0]?.present);
}
async function clock(c:PoolClient){return (await c.query<{now:Date}>('SELECT clock_timestamp() now')).rows[0]!.now;}
async function bump(c:PoolClient,id:string){
  if(!(await c.query('UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=$1 AND state_version<9007199254740991',[id])).rowCount)
    throw new AuthFault(503,'state_version_exhausted');
}

/** Pure projection: never returns frozen combat inputs or trusts browser scores. */
export async function readCrewExpedition(c:PoolClient,id:string,now?:Date,encounterId?:string){
  now??=await clock(c);
  const day=calendar(now.getTime()),available=await crewExpeditionAvailable(c);
  const run=available?(await c.query<Run>(`SELECT *,day_key::text day_key FROM mare_game.crew_expedition_runs
    WHERE character_id=$1 AND ${encounterId?'id=$2':"(status='active' OR day_key=$2::date)"}
    ORDER BY (status='active') DESC,started_at DESC LIMIT 1`,[id,encounterId??day.dayKey])).rows[0]??null:null;
  // Eligibility belongs to today's calendar, even while returning yesterday's
  // encounter result after midnight or an idempotent replay.
  const totals=available?(await c.query<{best:string;today_damage:string;eligible:boolean}>(`SELECT
    COALESCE((SELECT max(damage) FROM mare_game.crew_expedition_runs WHERE character_id=$1 AND status IN ('completed','defeated')),0)::text best,
    COALESCE((SELECT damage FROM mare_game.crew_expedition_runs WHERE character_id=$1 AND day_key=$2::date),0)::text today_damage,
    EXISTS(SELECT 1 FROM mare_game.crew_members m JOIN mare_game.crews g ON g.id=m.crew_id AND g.dissolved_at IS NULL
      JOIN mare_game.character_professions p ON p.character_id=m.character_id WHERE m.character_id=$1)
      AND NOT EXISTS(SELECT 1 FROM mare_game.crew_expedition_runs WHERE character_id=$1 AND (status='active' OR day_key=$2::date)) eligible`,
    [id,day.dayKey])).rows[0]!:{best:'0',today_damage:'0',eligible:false};
  return {available,status:run?(run.status==='active'?'active':'finished') as 'active'|'finished':'ready' as const,
    canEnter:available&&totals.eligible,serverNow:now.getTime(),dayKey:day.dayKey,resetsAt:new Date(day.nextResetAt).toISOString(),
    remainingMs:run?.status==='active'?Math.max(0,run.ends_at.getTime()-now.getTime()):0,
    bestDamage:Number(totals.best),todayDamage:Number(totals.today_damage),
    rules:{durationMs:crewExpeditionPolicy.durationMs,maxCoins:crewExpeditionPolicy.maxCoins},
    run:run?{id:run.id,crewId:run.crew_id,startedAt:run.started_at.toISOString(),endsAt:run.ends_at.toISOString(),
      status:run.status,damage:Number(run.damage),coins:run.coins,materials:run.material_amount,crewXp:run.crew_xp,profession:run.profession,
      snapshot:{...combat().snapshot(run.state,now.getTime()),estimatedCoins:crewExpeditionCoins(Number(run.damage))} as Record<string,unknown>}:null};
}

async function begin(c:PoolClient,id:string){
  if(!await crewExpeditionAvailable(c))throw new AuthFault(503,'crew_expedition_unavailable');
  const now=await clock(c),day=calendar(now.getTime());
  if((await c.query("SELECT 1 FROM mare_game.crew_expedition_runs WHERE character_id=$1 AND status='active'",[id])).rowCount)
    throw new AuthFault(409,'crew_expedition_in_progress');
  if((await c.query('SELECT 1 FROM mare_game.crew_expedition_runs WHERE character_id=$1 AND day_key=$2::date',[id,day.dayKey])).rowCount)
    throw new AuthFault(409,'crew_expedition_daily_limit');
  if(await chroniclesMembership(c,id))throw new AuthFault(409,'chronicles_leave_required');
  const member=await crewMember(c,id);
  if(!member)throw new AuthFault(409,'crew_not_joined');
  const crew=await lockCrew(c,member.crew_id);
  if((await crewMember(c,id))?.crew_id!==crew.id)throw new AuthFault(409,'crew_not_joined');
  const profession=(await c.query<{profession:CrewMaterialProfession}>(
    'SELECT profession FROM mare_game.character_professions WHERE character_id=$1',[id])).rows[0]?.profession;
  if(!profession||!crewMaterialProfessions.includes(profession))throw new AuthFault(409,'crew_expedition_profession_required');
  const battle=await readBattle(c,id),world=await readWorld(c,id,now);
  if(!battle||!world||battle.hp<=0||battle.partyInstanceId||battle.weeklyBossInstanceId||battle.godValleyInstanceId||battle.prison||battle.dungeon||
      (world.mapId!=='lobby'&&!require('../../../../world-battle.cjs').hunt.get(battle.area)))
    throw new AuthFault(409,'crew_expedition_combat_locked');
  if((await c.query("SELECT 1 FROM mare_game.combat_encounters WHERE character_id=$1 AND phase IN ('active','won')",[id])).rowCount)
    throw new AuthFault(409,'crew_expedition_combat_locked');
  if((await c.query("SELECT to_regclass('mare_game.coliseu_matches') present")).rows[0]?.present&&
    (await c.query('SELECT 1 FROM mare_game.coliseu_matches WHERE challenger_id=$1 AND active_until>$2 LIMIT 1',[id,now])).rowCount)
    throw new AuthFault(409,'crew_expedition_combat_locked');
  const inputs=await readPublicProfileInputs(c,id),who=(await c.query<{name:string}>('SELECT name FROM mare_game.characters WHERE id=$1',[id])).rows[0];
  if(!inputs?.inventory||!who)throw new AuthFault(409,'crew_expedition_fighter_unavailable');
  const haki=structuredClone(inputs.hakiState),f=inputs.fighter({haki,mobs:[]},false,true);
  if(f.rulesetId!=='original-character-v1')throw new AuthFault(409,'crew_expedition_fighter_unavailable');
  const fighter={id,name:who.name,stats:f.stats,baseStats:f.baseStats,classId:f.classId,factionId:f.factionId,
    level:inputs.state.level,build:inputs.talents.build,fruitId:f.fruitId,haki,preferences:inputs.preferences,
    identity:{id,name:who.name,...publicOutfit(inputs.appearance,inputs.preferences,inputs.inventory.equipment,inputs.cosmetics)},
    potions:inputs.inventory.potions,manaPotions:inputs.inventory.manaPotions??0,potionHealingBonus:inputs.crewBenefits.doctor};
  const state=combat().create(fighter,now.getTime());
  await c.query(`INSERT INTO mare_game.crew_expedition_runs
    (id,character_id,crew_id,day_key,profession,started_at,ends_at,advanced_at,state,return_context)
    VALUES($1,$2,$3,$4::date,$5,$6,$7,$6,$8::jsonb,$9::jsonb)`,
    [randomUUID(),id,crew.id,day.dayKey,profession,now,new Date(now.getTime()+crewExpeditionPolicy.durationMs),JSON.stringify(state),
      JSON.stringify({mapId:world.mapId,area:world.area,auto:battle.auto===true})]);
  await stopWorld(c,id);
  await pauseBattle(c,id);
  await bump(c,id);
  return readCrewExpedition(c,id,now);
}

async function restoreWorld(c:PoolClient,run:Run,now:Date){
  const b=await readBattle(c,run.character_id),w=await readWorld(c,run.character_id,now),saved=run.return_context;
  if(!b)return;
  // Keep the original world's HP/MP. Only the isolated arena receives fresh life.
  if(w&&w.mapId===saved.mapId&&w.area===saved.area&&b.hp>0&&!b.partyInstanceId&&!b.weeklyBossInstanceId&&!b.godValleyInstanceId&&!b.prison&&!b.dungeon){
    b.auto=saved.auto===true;
    await storeBattle(c,run.character_id,b,false);
  }
  await c.query('UPDATE mare_game.character_battles SET tick_at=$2 WHERE character_id=$1',[run.character_id,now]);
}

/** Exactly once, on the entry crew and profession even if the member was removed. */
async function settle(c:PoolClient,run:Run,now:Date){
  if(run.settled_at)return;
  const valid=(run.status==='completed'||run.status==='defeated')&&Number(run.damage)>0;
  const coins=valid?crewExpeditionCoins(Number(run.damage)):0;
  let material=0,crewXp=0;
  if(valid){
    // Serialize the shared profession cap with upgrades and other crew challengers.
    await c.query('SELECT id FROM mare_game.crews WHERE id=$1 FOR UPDATE',[run.crew_id]);
    const used=Number((await c.query<{amount:string}>(`SELECT COALESCE(sum(material_amount),0)::text amount
      FROM mare_game.crew_expedition_runs WHERE crew_id=$1 AND day_key=$2::date AND profession=$3 AND settled_at IS NOT NULL`,
      [run.crew_id,run.day_key,run.profession])).rows[0]!.amount);
    material=Math.min(used===0?crewExpeditionPolicy.materialBase:1,Math.max(0,crewExpeditionPolicy.materialDailyLimit-used));
    if(used===0){
      const credit=await c.query(`INSERT INTO mare_game.crew_expedition_xp_ledger(crew_id,character_id,source_id,day_key,profession,amount)
        VALUES($1,$2,$3,$4::date,$5,$6) ON CONFLICT DO NOTHING RETURNING amount`,
        [run.crew_id,run.character_id,run.id,run.day_key,run.profession,crewExpeditionPolicy.crewXp]);
      if(credit.rowCount){crewXp=crewExpeditionPolicy.crewXp;await c.query('UPDATE mare_game.crews SET xp=xp+$2 WHERE id=$1',[run.crew_id,crewXp]);}
    }
    if(material){
      await c.query(`INSERT INTO mare_game.crew_ship_materials(crew_id,profession,amount) VALUES($1,$2,$3)
        ON CONFLICT(crew_id,profession) DO UPDATE SET amount=crew_ship_materials.amount+EXCLUDED.amount`,[run.crew_id,run.profession,material]);
      await c.query(`INSERT INTO mare_game.crew_ship_material_ledger(crew_id,character_id,source_id,profession,kind,amount)
        VALUES($1,$2,$3,$4,'expedition',$5)`,[run.crew_id,run.character_id,run.id,run.profession,material]);
    }
    if(coins)await c.query(`INSERT INTO mare_game.crew_contribution_coins(character_id,reference_id,amount,cycle,mission_kind)
      VALUES($1,$2,$3,$4,'expedition')`,[run.character_id,run.id,coins,Math.floor(Date.parse(run.day_key+'T00:00:00Z')/86400000)]);
  }
  await c.query(`UPDATE mare_game.crew_expedition_runs SET coins=$2,material_amount=$3,settled_at=$4,crew_xp=$5 WHERE id=$1`,[run.id,coins,material,now,crewXp]);
  await restoreWorld(c,run,now);
}

/** Caller holds the existing character lock; advance and inventory debit are atomic. */
export async function advanceCrewExpedition(c:PoolClient,id:string,options:CrewExpeditionAdvanceOptions={}){
  if(!await crewExpeditionAvailable(c))return null;
  const run=(await c.query<Run>(`SELECT *,day_key::text day_key FROM mare_game.crew_expedition_runs
    WHERE character_id=$1 AND ${options.encounterId?'id=$2':"status='active'"} FOR UPDATE`,
    options.encounterId?[id,options.encounterId]:[id])).rows[0];
  if(!run){if(options.encounterId)throw new AuthFault(404,'crew_expedition_missing');return null;}
  const now=options.now??await clock(c);
  let economicChange=false;
  if(run.status==='active'){
    const state=run.state,used=state.usedPotions??0,manaUsed=state.usedManaPotions??0;
    const tick=Math.max(run.advanced_at.getTime(),now.getTime());
    // Never apply a newly arrived intent to the elapsed time since the last poll.
    combat().step(state,{dt:(tick-run.advanced_at.getTime())/1000,now:tick});
    if(options.leave&&state.status==='active')state.status='abandoned';
    else if(options.command&&state.status==='active')combat().step(state,{dt:0,now:tick,command:options.command});
    const potions=(state.usedPotions??0)-used,mana=(state.usedManaPotions??0)-manaUsed;
    if(!Number.isSafeInteger(potions)||potions<0||!Number.isSafeInteger(mana)||mana<0)throw new AuthFault(503,'potion_stock_conflict');
    if(potions||mana){
      const debited=await c.query(`UPDATE mare_game.game_inventory SET potions=potions-$2,mana_potions=mana_potions-$3
        WHERE character_id=$1 AND potions>=$2 AND mana_potions>=$3`,[id,potions,mana]);
      if(!debited.rowCount)throw new AuthFault(503,'potion_stock_conflict');
      economicChange=true;
    }
    if(!['active','completed','defeated','abandoned'].includes(state.status)||!Number.isSafeInteger(state.damage)||state.damage<0)
      throw new AuthFault(503,'crew_expedition_state_invalid');
    run.status=state.status;run.damage=String(state.damage);run.advanced_at=new Date(state.tick);
    run.completed_at=run.status==='active'?null:new Date(state.tick);
    await c.query(`UPDATE mare_game.crew_expedition_runs SET advanced_at=$2,status=$3,state=$4::jsonb,damage=$5,completed_at=$6 WHERE id=$1`,
      [run.id,run.advanced_at,run.status,JSON.stringify(state),run.damage,run.completed_at]);
  }
  if(run.status!=='active'&&!run.settled_at){await settle(c,run,now);economicChange=true;}
  if(economicChange){
    await bump(c,id);
    // Background potion consumption and timeout settlement use the same
    // immutable receipt boundary as other authoritative battle workers.
    const requestId=randomUUID();
    await c.query('INSERT INTO mare_game.character_commands(character_id,request_id,request_hash,result) VALUES($1,$2,$3,$4::jsonb)',
      [id,requestId,digest('server-crew-expedition:'+requestId),JSON.stringify({requestId,action:'battle.reward',state:await readCharacterState(c,id)})]);
  }
  return options.project===false?null:readCrewExpedition(c,id,now,run.id);
}

export async function executeCrewExpedition(c:PoolClient,id:string,payload:CrewExpeditionPayload){
  if(!crewExpeditionPayloadSchema.safeParse(payload).success)throw new AuthFault(400,'invalid_request');
  if(payload.op==='begin')return begin(c,id);
  const result=await advanceCrewExpedition(c,id,{encounterId:payload.encounterId,...(payload.op==='leave'?{leave:true}:{command:payload.command})});
  if(!result)throw new AuthFault(503,'crew_expedition_unavailable');
  return result;
}

export async function assertCrewExpeditionAllowed(c:PoolClient,id:string,action:string){
  if(action==='crew.expedition'||action==='state.sync'||action==='profile.title'||action==='profile.preferences'||/^(friend|contact|message|mail)\./.test(action))return;
  if(!await crewExpeditionAvailable(c))return;
  const active=(await c.query<{ends_at:Date}>("SELECT ends_at FROM mare_game.crew_expedition_runs WHERE character_id=$1 AND status='active'",[id])).rows[0];
  if(!active)return;
  const now=await clock(c);
  if(active.ends_at<=now){await advanceCrewExpedition(c,id,{now,project:false});return true;}
  throw new AuthFault(409,'crew_expedition_combat_locked');
}
