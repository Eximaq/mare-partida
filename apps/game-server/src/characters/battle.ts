import {chroniclesRoom,storeChroniclesRoom} from './chronicles-store.js';
import {autonomousHuntSql} from './activity-presence.js';
import {recordExpeditionRewards} from './expedition-rewards.js';
import {weeklyRoom,storeWeeklyRoom} from './weekly-boss-store.js';
import {partition,type SimulationPartition} from '../simulation-partition.js';
import {simulationBudget} from '../simulation-budget.js';
import {partyRoom,storeRoom} from './party-store.js';
import {readCombatInputs} from './combat-inputs.js';
import {completeDungeonVictory} from './dungeons.js';
import {completePrisonFloor,advancePrison} from './prison.js';
import {observeServerAchievements} from './achievements.js';
import {readTalents} from './talents.js';
import {createRequire} from 'node:module';
import {randomInt,randomUUID} from 'node:crypto';
import type {Pool,PoolClient} from 'pg';
import {battleActions,type CharacterCommand,type CharacterState} from '@mare/shared';
import {AuthFault} from '../auth/errors.js';
import {readWorld,storeWorld} from './world.js';
import {readFighter} from './fighter.js';
import {readCharacterState} from './state.js';
import {advanceLevel} from './progression.js';
import {tiers} from './potion-tiers.js';
import {awardWorldLoot,equipmentWear,readOriginalInventory,persistEquipmentWear} from '../gameplay/inventory.js';
import {digest} from '../auth/vault.js';
import {foughtEncounter,recordActivity,recordContractKills,recordDailyProgress} from './contracts.js';
import {creditCrewActivities,crewHuntEvents} from './crew-activity.js';
import {crewCombatXp,crewMonsterBerry} from './crew-config.js';
import {creditProfessionKills} from './crew-professions.js';
const require=createRequire(import.meta.url),engine=require('../../../../world-battle.cjs'),talentRuntime=require('../../../../talent-runtime.cjs'),maps=require('../../../../world-catalog.cjs').load,prison=require('../../../../prison-system.js');
const rng=()=>randomInt(0,0x100000000)/0x100000000;
export const isBattleAction=(action:string)=>(battleActions as readonly string[]).includes(action);
export function isArchipelagoHunt(b:any){
 return !!b&&!!engine.hunt.get(b.area)&&!b.prison&&!b.dungeon&&!b.weeklyBossInstanceId&&!b.godValleyInstanceId&&!b.chroniclesInstanceId&&!b.duelInstanceId&&!b.crewExpeditionInstanceId;
}
function isPrisonHunt(b:any){
 return !!b?.prison&&b.area==='impel-down'&&prison.validFloor(b.prison.floor)&&!b.dungeon&&!b.partyInstanceId&&!b.weeklyBossInstanceId&&!b.godValleyInstanceId&&!b.chroniclesInstanceId&&!b.duelInstanceId&&!b.crewExpeditionInstanceId;
}
function upgradeBattleProjection(b:any){
 engine.upgradeBalance(b);
 // A personal row may already carry the new signature while the canonical
 // party room still has the old layout. Project that shared geometry as well.
 if(b?.rulesHash===engine.rulesHash&&b.partyInstanceId){
  const reanchor=b.area==='loguetown'?engine.reanchorLoguetownMobs:b.area==='arlong'?engine.reanchorArlongMobs:b.area==='baratie'?engine.reanchorBaratieMobs:b.area==='syrup'?engine.reanchorSyrupMobs:b.area==='rare'?engine.reanchorRareMobs:b.area==='beach'?engine.reanchorDawnMobs:b.area==='swamp'?engine.reanchorConchasMobs:b.area==='orange'?engine.reanchorOrangeMobs:b.area==='alabasta'?engine.reanchorAlabastaMobs:/^alubarna-0[1-5]$/.test(b.area)?engine.reanchorAlubarnaMobs:/^marineford-0[1-6]$/.test(b.area)?engine.reanchorMarinefordMobs:null;
  if(reanchor?.(b.area,b.mobs,maps().navigation(maps().mapId(b.area)))){engine.cancel(b);engine.resetHaki(b);}
 }
}
export async function readBattle(client:PoolClient,id:string){
 if(!(await client.query("SELECT to_regclass('mare_game.character_battles') present")).rows[0].present)return null;
 const row=(await client.query('SELECT simulation FROM mare_game.character_battles WHERE character_id=$1',[id])).rows[0];
 const b=row?.simulation??null;
 if(b?.partyInstanceId){const r=await partyRoom(client,b.partyInstanceId);if(r)b.mobs=r.simulation.mobs;}
 if(b?.weeklyBossInstanceId){const r=await weeklyRoom(client,b.weeklyBossInstanceId);if(r)b.mobs=r.simulation.mobs;}
 if(b?.chroniclesInstanceId){const r=await chroniclesRoom(client,b.chroniclesInstanceId);if(r)b.mobs=r.simulation.mobs;}
 upgradeBattleProjection(b);
 return b;
}
/** Batched current-schema personal state with the one canonical room projection.
 * Internal only: membership/ownership/locks must already have been established. */
export async function readBattleRows(client:PoolClient,ids:readonly string[]){
 const rows=(await client.query(`SELECT b.character_id,b.simulation,b.control_epoch,w.started_at,r.simulation->'mobs' shared_mobs
 FROM mare_game.character_battles b LEFT JOIN mare_game.character_world w ON w.character_id=b.character_id
 LEFT JOIN mare_game.party_instances r ON r.id=(b.simulation->>'partyInstanceId')::uuid AND r.ended_at IS NULL
 WHERE b.character_id=ANY($1::uuid[])`,[ids])).rows;
 for(const row of rows){if(row.shared_mobs)row.simulation.mobs=row.shared_mobs;upgradeBattleProjection(row.simulation);}
 return new Map(rows.map(row=>[row.character_id,row]));
}
export async function storeBattle(client:PoolClient,id:string,b:any,canonical=true){
 if(canonical&&b.chroniclesInstanceId){const r=await chroniclesRoom(client,b.chroniclesInstanceId);if(r&&r.status==='active'){
  const damage=(r.simulation.mobs as any[]).reduce((sum,m)=>sum+Math.max(0,m.hp-(b.mobs.find((next:any)=>next.id===m.id)?.hp??m.hp)),0);
  const shared=require('../../../../chronicles-battle.cjs'),before=shared.supportSnapshot(r.simulation.mobs[0],[],id),after=shared.supportSnapshot(b.mobs[0],[],id);
  const supports=shared.supportIncreased(before,after)&&(await client.query("SELECT 1 FROM mare_game.chronicles_members m JOIN mare_game.character_battles b ON b.character_id=m.character_id WHERE m.encounter_id=$1 AND m.character_id<>$2 AND m.returned_at IS NULL AND (b.simulation->>'hp')::numeric>0 LIMIT 1",[r.id,id])).rowCount;
  if(damage>0||supports){r.simulation.contributions??={};const contribution=r.simulation.contributions[id]??={damage:0,healing:0,support:0,combatMs:0,lastSeen:Date.now()};contribution.damage+=damage;if(supports)contribution.support++;}
  r.simulation.mobs=b.mobs;await storeChroniclesRoom(client,r.simulation);
 }}
 if(canonical&&b.weeklyBossInstanceId){const r=await weeklyRoom(client,b.weeklyBossInstanceId);if(r&&r.status==='active'){r.simulation.mobs=b.mobs;await storeWeeklyRoom(client,r.simulation);}}
 if(canonical&&b.partyInstanceId){const r=await partyRoom(client,b.partyInstanceId);if(r){r.simulation.mobs=b.mobs;await storeRoom(client,r.simulation);}}
 await client.query('UPDATE mare_game.character_battles SET simulation=$2::jsonb WHERE character_id=$1',[id,JSON.stringify(b)]);
}
function resetTransientTalents(b:any){
 // Reconnecting cancels temporary effects, but it is not a new enemy life.
 // The runtime serializer retains first-hit memory only for live encounter IDs.
 const seen=b.talents?.seen;b.talents=null;
 if(seen?.length){const runtime=talentRuntime.TC.create();runtime.seen=new Set(seen);talentRuntime.save(b,runtime);}
}
export async function pauseBattle(client:PoolClient,id:string,resumeEpoch:number|null=null){
 // Older migration fixtures acquire leases before the opt-in domain exists.
 if(!(await client.query("SELECT to_regclass('mare_game.character_battles') present")).rows[0].present)return;
 const b=await readBattle(client,id);if(!b)return;const auto=resumeEpoch!==null&&b.auto;engine.cancel(b);b.auto=auto;engine.resetHaki(b);if(!b.partyInstanceId&&!b.weeklyBossInstanceId&&!b.chroniclesInstanceId)for(const m of b.mobs)if(m.engaged||m.returning||m.partyTargetId||m.telegraph)engine.disengage(m);resetTransientTalents(b);await storeBattle(client,id,b,false);
 await client.query('UPDATE mare_game.character_battles SET tick_at=clock_timestamp(),control_epoch=COALESCE($2,control_epoch) WHERE character_id=$1',[id,resumeEpoch]);
}
export function resetBattleTiming(b:any,elapsed:number,sameControl:boolean,isHunt=true){
 // The caller already revalidates the owning session. Rebase any missed time
 // without replaying it or changing an authorized PvE hunt's choice. Impel
 // uses the same worker; a scheduling stall must not leave its floor paused.
 const keepAuto=b.auto===true&&sameControl&&isHunt&&Number.isFinite(elapsed)&&elapsed>=0&&(isArchipelagoHunt(b)||isPrisonHunt(b));
 engine.cancel(b);
 engine.resetHaki(b);
 b.auto=keepAuto;
}
export async function syncBattleWorld(client:PoolClient,id:string,area:string|null,now:number){
 const b=await readBattle(client,id);if(!b)return;
 const wasHunt=isArchipelagoHunt(b);
 if(wasHunt)b.archipelagoAuto=b.auto===true;
 if(b.area!==area)engine.changeArea(b,area,now,rng);else if(!wasHunt)b.auto=false;
 // Keep the choice while visiting the port; only the archipelago may resume it.
 if(isArchipelagoHunt(b))b.auto=b.archipelagoAuto===true;
 // Navigation never rewinds monster clocks or changes the auto toggle.
 await storeBattle(client,id,b);
}
export async function mutateBattle(client:PoolClient,id:string,input:CharacterCommand,state:CharacterState){
 if(state.version>=Number.MAX_SAFE_INTEGER)throw new AuthFault(503,'state_version_exhausted');
 const w=await readWorld(client,id);if(!w)throw new AuthFault(409,'world_not_started');
 const fighter=await readFighter(client,id,state);if(fighter.rulesetId!=='original-character-v1')throw new AuthFault(409,'original_inventory_required');
 let b=await readBattle(client,id);
 if(input.action==='battle.start'){
  if(b)return;
  const phase=(await client.query('SELECT phase FROM mare_game.combat_encounters WHERE character_id=$1 ORDER BY ordinal DESC LIMIT 1',[id])).rows[0]?.phase;
  if(['active','won'].includes(phase))throw new AuthFault(409,'world_combat_pending');
  b=engine.create(w.area,fighter.stats,Date.parse(w.serverNow),rng);
  await client.query('INSERT INTO mare_game.character_battles(character_id,simulation,control_epoch) VALUES($1,$2::jsonb,$3)',[id,JSON.stringify(b),input.control.epoch]);
 }else{
  if(!b)throw new AuthFault(409,'battle_not_started');
  if(b.rulesHash!==engine.rulesHash)throw new AuthFault(503,'battle_rules_changed');
  if(input.action==='battle.auto'){
   if(input.payload.enabled&&(!b.area||b.hp<=0))throw new AuthFault(409,'battle_unavailable');
   if(!input.payload.enabled)b.auto=false;else b.auto=true;
   if(isArchipelagoHunt(b))b.archipelagoAuto=b.auto;
  }else if(input.action==='battle.target'){
   const target=b.mobs.find((m:any)=>m.id===input.payload.targetId&&m.alive&&!m.returning);
   if(input.payload.targetId&&!target)throw new AuthFault(404,'battle_target_missing');
   b.targetId=target?.id??null;if(target){b.auto=true;if(isArchipelagoHunt(b))b.archipelagoAuto=true;}
  }else if(input.action==='battle.skill'){
   const actor={...w.position,direction:w.direction};
   const wear=equipmentWear(await readOriginalInventory(client,id),id);
   if(!engine.skill(b,input.payload.index,{wear,hero:actor,nav:maps().navigation(w.mapId),stats:fighter.stats,baseStats:fighter.baseStats,fruitId:fighter.fruitId,build:(await readTalents(client,id,state))?.build,classId:fighter.classId,factionId:fighter.factionId,now:Date.parse(w.serverNow)}))throw new AuthFault(409,'battle_skill_unavailable');
   await storeWorld(client,id,{...w,direction:actor.direction,path:[],motionUntil:w.serverNow});
  }else if(input.action==='battle.first'){
   const area=b.hunts.areas[b.area],region=engine.hunt.get(b.area);
   if(!area?.bosses||area.firstRewardClaimed||!region?.firstRarity)throw new AuthFault(409,'battle_first_unavailable');
   const awarded=await awardWorldLoot(client,id,input.requestId,state,[],{area:b.area,rarity:region.firstRarity,gold:region.firstGold,level:Math.max(1,Math.ceil(region.bossLevel/5)),classId:fighter.classId});
   recordExpeditionRewards(b,awarded,input.requestId);area.firstRewardClaimed=true;
  }
  await storeBattle(client,id,b);
  await client.query('UPDATE mare_game.character_battles SET control_epoch=$2 WHERE character_id=$1',[id,input.control.epoch]);
 }
 // Every accepted intent shares the ordinary command receipt/version boundary.
 await client.query('UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=$1',[id]);
}

// Bounded worker; no tokens, provider calls or session keep-alive. Lock order is
// session -> account -> character, identical to authenticated commands/logout.
export async function tickWorldBattles(pool:Pool,assignment?:SimulationPartition,maxBatchMs=Infinity){
 const shard=partition(assignment),budget=simulationBudget(maxBatchMs);let failed=0;
 const coliseu=!!(await pool.query("SELECT to_regclass('mare_game.coliseu_matches') present")).rows[0].present;
 const candidates=(await pool.query(`SELECT b.character_id,c.session_id FROM mare_game.character_battles b
  JOIN mare_game.character_control c ON c.character_id=b.character_id JOIN mare_game.app_sessions s ON s.id=c.session_id
  JOIN mare_game.accounts a ON a.id=s.account_id WHERE (c.expires_at>clock_timestamp() OR ${autonomousHuntSql('b','c')}) AND s.kind='play' AND s.revoked_at IS NULL
  AND s.expires_at>clock_timestamp() AND s.idle_expires_at>clock_timestamp() AND s.provider_valid_until>clock_timestamp()
  AND mod(hashtextextended(b.character_id::text,34001)&2147483647,$2::bigint)=$1::bigint AND NOT (b.simulation ? 'partyInstanceId') AND NOT (b.simulation ? 'weeklyBossInstanceId') AND NOT (b.simulation ? 'godValleyInstanceId') AND NOT (b.simulation ? 'chroniclesInstanceId') AND NOT (b.simulation ? 'duelInstanceId') AND s.account_epoch=a.auth_epoch AND b.tick_at<clock_timestamp()-interval '100 milliseconds' ORDER BY b.tick_at LIMIT 32`,[shard.index,shard.count])).rows;
 for(const candidate of candidates){if(budget.exhausted())break;const client=await pool.connect();try{
  await client.query('BEGIN');await client.query("SET LOCAL statement_timeout='3000ms'; SET LOCAL lock_timeout='100ms'; SET LOCAL idle_in_transaction_session_timeout='5s'");
  const session=(await client.query('SELECT id,account_id FROM mare_game.app_sessions WHERE id=$1 FOR UPDATE SKIP LOCKED',[candidate.session_id])).rows[0];
  if(!session){await client.query('ROLLBACK');continue;}
  const account=await client.query('SELECT id FROM mare_game.accounts WHERE id=$1 FOR UPDATE SKIP LOCKED',[session.account_id]);
  if(!account.rowCount||!(await client.query('SELECT pg_try_advisory_xact_lock(hashtextextended($1,1296126533)) locked',[candidate.character_id])).rows[0].locked){await client.query('ROLLBACK');continue;}
  const row=(await client.query(`SELECT b.simulation,b.tick_at,b.control_epoch,c.epoch,clock_timestamp() now,
   ${coliseu?"(SELECT max(active_until) FROM mare_game.coliseu_matches WHERE challenger_id=b.character_id AND active_until>clock_timestamp())":"NULL::timestamptz"} coliseu_until FROM mare_game.character_battles b
   JOIN mare_game.character_control c ON c.character_id=b.character_id JOIN mare_game.app_sessions s ON s.id=c.session_id
   JOIN mare_game.accounts a ON a.id=s.account_id JOIN mare_game.characters ch ON ch.id=b.character_id AND ch.account_id=a.id
   WHERE b.character_id=$1 AND s.id=$2 AND (c.expires_at>clock_timestamp() OR ${autonomousHuntSql('b','c')}) AND s.kind='play' AND s.revoked_at IS NULL
   AND s.expires_at>clock_timestamp() AND s.idle_expires_at>clock_timestamp() AND s.provider_valid_until>clock_timestamp() AND s.account_epoch=a.auth_epoch`,[candidate.character_id,session.id])).rows[0];
  if(!row){await client.query('ROLLBACK');continue;}
  const id=candidate.character_id,b=row.simulation,now:Date=row.now,elapsed=(now.getTime()-row.tick_at.getTime())/1000;
  // Ranked combat has its own frozen simulation. Rebase the PVE clock to its
  // end so background potion logic cannot run or catch up after playback.
  if(row.coliseu_until){
   await client.query('UPDATE mare_game.character_battles SET tick_at=$2 WHERE character_id=$1',[id,row.coliseu_until]);
   await client.query('COMMIT');budget.commit();continue;
  }
  if(b.partyInstanceId||b.weeklyBossInstanceId||b.godValleyInstanceId||b.chroniclesInstanceId||b.duelInstanceId){await client.query('ROLLBACK');continue;}
  engine.upgradeBalance(b);
   if(elapsed<.1){await client.query('ROLLBACK');continue;}
  if(b.rulesHash!==engine.rulesHash)throw new AuthFault(503,'battle_rules_changed');
  const sameControl=row.control_epoch===row.epoch;
   if(elapsed>2||!sameControl){resetBattleTiming(b,elapsed,sameControl);for(const m of b.mobs)if(m.engaged||m.returning||m.partyTargetId||m.telegraph)engine.disengage(m);resetTransientTalents(b);await storeBattle(client,id,b);
   await client.query('UPDATE mare_game.character_battles SET tick_at=$2,control_epoch=$3 WHERE character_id=$1',[id,now,row.epoch]);await client.query('COMMIT');budget.commit();continue;}
  const dt=Math.min(1,elapsed),start=new Date(now.getTime()-dt*1000),w=await readWorld(client,id,start);
  if(!w||w.area!==b.area)throw new AuthFault(503,'battle_world_mismatch');
  const inputs=(await readCombatInputs(client,[id])).get(id)!,{state}=inputs,fighter=inputs.fighter(b);
  if(fighter.rulesetId!=='original-character-v1')throw new AuthFault(503,'original_inventory_required');
  if(await advancePrison(client,id,state,b,w,now)){
   if(state.version>=Number.MAX_SAFE_INTEGER)throw new AuthFault(503,'state_version_exhausted');
   const requestId=randomUUID();await client.query('UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=$1',[id]);await client.query('INSERT INTO mare_game.character_commands(character_id,request_id,request_hash,result) VALUES($1,$2,$3,$4)',[id,requestId,digest('server-prison:'+requestId),JSON.stringify({requestId,action:'battle.reward',state:await readCharacterState(client,id)})]);await client.query('UPDATE mare_game.character_battles SET tick_at=$2 WHERE character_id=$1',[id,now]);await client.query('COMMIT');budget.commit();continue;
  }
  b.hp=Math.min(b.hp,fighter.maxHp);b.energy=Math.min(b.energy,fighter.stats.maxEnergy);
  const path=b.auto?[]:w.path.map(p=>({...p})),hero={...w.position,direction:w.direction};
  const started=(await client.query('SELECT started_at FROM mare_game.character_world WHERE character_id=$1',[id])).rows[0].started_at.getTime();
  const stock=inputs.inventory,wear=equipmentWear(stock,id);
  const beforeAction=b.seq;
  const supply=tiers.supply(stock?.services);
  const result=engine.step(b,{supply,wear,skillBonus:inputs.territory.skillDamage,preferences:inputs.preferences,hero,nav:maps().navigation(w.mapId),stats:fighter.stats,baseStats:fighter.baseStats,fruitId:fighter.fruitId,build:inputs.talents.build,classId:fighter.classId,factionId:fighter.factionId,level:state.level,now:now.getTime(),dt,rng,manualPath:path,manualSpeed:w.speed,manualStart:started,potions:stock?.potions??0,manaPotions:stock?.manaPotions??0,potionHealingBonus:inputs.crewBenefits.doctor});
  let activityAdvanced=false;
  if(foughtEncounter(b,beforeAction)){
   if(b.dungeon&&b.missionEncounterCounted!==b.dungeon.record.runId){
    activityAdvanced=await recordActivity(client,id,'dungeon',b.dungeon.record.runId);b.missionEncounterCounted=b.dungeon.record.runId;
   }else if(b.prison){
    const runId=b.prison.missionRunId??b.mobs[0].id;
    if(b.missionEncounterCounted!==runId){activityAdvanced=await recordActivity(client,id,'impel',runId);b.missionEncounterCounted=runId;}
   }
  }
  if(activityAdvanced&&!result.kills.length&&!result.potionsUsed&&!result.manaPotionsUsed&&!result.talentSteals.length)await client.query('UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=$1',[id]);
  if(stock&&wear.changed)await persistEquipmentWear(client,id,stock,b,state.version,()=>inputs.fighter(b));
  if(result.kills.length||result.potionsUsed||result.manaPotionsUsed||result.talentSteals.length){
   if(state.version>=Number.MAX_SAFE_INTEGER)throw new AuthFault(503,'state_version_exhausted');
   const requestId=randomUUID();
   if(b.dungeon){
    if(result.kills.length>1)throw new AuthFault(503,'dungeon_victory_invalid');
    if(result.kills.length){
     const kill=result.kills[0];
     await completeDungeonVictory(client,id,requestId,state,b,kill,now);
     await creditCrewActivities(client,[{characterId:id,kind:'bosses',eventId:kill.id,occurredAt:now}]);
    }
    const awarded=await awardWorldLoot(client,id,requestId,state,[],undefined,result.potionsUsed,{profession:inputs.specialist?.profession,eligibleKills:result.kills.length,tiers:supply?.used,manaPotionsUsed:result.manaPotionsUsed,build:inputs.talents.build,steals:result.talentSteals,action:'dungeon.battle'});
    recordExpeditionRewards(b,awarded,requestId);
   }else if(b.prison){
    if(result.kills.length>1)throw new AuthFault(503,'prison_victory_invalid');
    await recordDailyProgress(client,id,result.kills.map((k:any)=>({...k,berry:0})));
    const grant=result.kills.length?await completePrisonFloor(client,id,requestId,b,result.kills[0],now,state.level):undefined;
    const awarded=await awardWorldLoot(client,id,requestId,state,[],undefined,result.potionsUsed,{profession:inputs.specialist?.profession,eligibleKills:result.kills.length,tiers:supply?.used,manaPotionsUsed:result.manaPotionsUsed,build:inputs.talents.build,steals:result.talentSteals,grant,action:'prison.reward'});
    recordExpeditionRewards(b,awarded,requestId);
   }else{
    const benefits=inputs.crewBenefits;
    const factionMultiplier=engine.catalog.factions[fighter.factionId].gold;
    const kills=result.kills.map((k:any)=>({...k,reward:{...k.reward,xp:crewCombatXp(k.reward.xp,benefits.command)},
      berry:crewMonsterBerry(k.reward.gold,factionMultiplier,benefits.navigator)}));
    const awarded=await awardWorldLoot(client,id,requestId,state,kills,undefined,result.potionsUsed,{profession:inputs.specialist?.profession,eligibleKills:result.kills.length,tiers:supply?.used,manaPotionsUsed:result.manaPotionsUsed,build:inputs.talents.build,steals:result.talentSteals,monsterBerryBonus:benefits.navigator});
    recordExpeditionRewards(b,awarded,requestId);
    for(const k of kills)await client.query(`INSERT INTO mare_game.world_battle_rewards(character_id,spawn_id,request_id,area,monster,experience_delta,gold_delta,rules_hash) VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,[id,k.id,requestId,k.area,k.monster.type,awarded.xpBySpawn.get(k.id)!.toString(),k.berry,engine.rulesHash]);
    if(kills.length){
     await recordContractKills(client,id,kills);
     await recordDailyProgress(client,id,kills);
     await creditProfessionKills(client,id,kills,now);
     await creditCrewActivities(client,crewHuntEvents(id,kills,now));
    }
   }
   await advanceLevel(client,id,requestId,state);await client.query('UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=$1',[id]);
   const after=await readCharacterState(client,id);
   await observeServerAchievements(client,id,state,after,{kills:b.dungeon?0:result.kills.length});
   if(after.level>state.level){await storeBattle(client,id,b);const next=await readFighter(client,id,after);b.hp=next.maxHp;if(next.rulesetId==='original-character-v1')b.energy=next.stats.maxEnergy;}
   await client.query('INSERT INTO mare_game.character_commands(character_id,request_id,request_hash,result) VALUES($1,$2,$3,$4::jsonb)',[id,requestId,digest('server-battle:'+requestId),JSON.stringify({requestId,action:'battle.reward',state:after})]);
  }
  const remaining=!b.auto&&b.hp>0?path:[];
  await storeWorld(client,id,{...w,position:{x:hero.x,y:hero.y},direction:hero.direction,path:remaining,serverNow:now.toISOString(),speed:engine.combatStats(b,{stats:fighter.stats,baseStats:fighter.baseStats,fruitId:fighter.fruitId,build:inputs.talents.build,classId:fighter.classId})[b.auto?'huntSpeed':'moveSpeed'],motionUntil:remaining.length?new Date(Math.max(now.getTime(),Date.parse(w.motionUntil))).toISOString():now.toISOString()});
  await storeBattle(client,id,b);await client.query('UPDATE mare_game.character_battles SET tick_at=$2 WHERE character_id=$1',[id,now]);
  await client.query('COMMIT');
  budget.commit();
 }catch{await client.query('ROLLBACK');failed++;}finally{client.release();}}
 // Report an unhealthy batch after independent transactions have had their turn.
 if(failed)throw new AuthFault(503,'battle_tick_failed');
 return candidates.length;
}
