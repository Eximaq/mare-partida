import {enterPilotWorld,requirePilotReach} from './world.js';
import {awardCombatDrop} from "./inventory.js";
import { randomInt } from "node:crypto";
import type { PoolClient } from "pg";
import {issueBerry} from './berry-economy.js';
import { combatSnapshotSchema, type CharacterState, type Fighter } from "@mare/shared";
import {readFighter} from "./fighter.js";
import { advanceLevel } from "./progression.js";
import { AuthFault } from "../auth/errors.js";
import { resolveCombatRound } from "./combat-rules.js";
import {equipmentWear,readOriginalInventory,writeInventory} from '../gameplay/inventory.js';
import {resolveOriginalRound} from '../gameplay/character.js';
import {boostXp} from './contracts.js';

export async function readCombat(client: PoolClient,id:string) {
  const row=(await client.query<{
    world_map_id:string|null;enemy_x:number|null;enemy_y:number|null;fighter:Fighter|null;player_max_hp:number|null;eligible:boolean;phase:string|null;player_hp:number|null;enemy_hp:number|null;turn:number|null;
    ready:boolean;next_attack_at:Date|null;last_request_id:string|null;player_damage:number|null;enemy_damage:number|null;
    encounter_id:string|null;ordinal:number|null;recent:number;rest_ready:boolean;next_encounter_at:Date|null;
  }>(`WITH budget AS (
      SELECT count(*)::int AS recent,min(started_at) AS oldest_recent
      FROM mare_game.combat_encounters WHERE character_id=$1 AND started_at>clock_timestamp()-interval '24 hours'
    ), latest AS (SELECT * FROM mare_game.combat_encounters WHERE character_id=$1 ORDER BY ordinal DESC LIMIT 1)
    SELECT EXISTS(SELECT 1 FROM mare_game.character_hunt_rewards WHERE character_id=$1) AS eligible,
    b.world_map_id,b.enemy_x,b.enemy_y,b.fighter,b.player_max_hp,b.phase,b.player_hp,b.enemy_hp,b.turn,b.last_request_id,b.next_attack_at,b.encounter_id,b.ordinal,q.recent,
    coalesce(b.closed_at+interval '60 seconds'<=clock_timestamp(),false) AS rest_ready,
    greatest(b.closed_at+interval '60 seconds',CASE WHEN q.recent>=10 THEN q.oldest_recent+interval '24 hours' END) AS next_encounter_at,
    coalesce(b.phase='active' AND b.next_attack_at<=clock_timestamp(),false) AS ready,
    r.player_damage,r.enemy_damage FROM budget q LEFT JOIN latest b ON true
    LEFT JOIN mare_game.combat_rounds r ON r.character_id=$1 AND r.encounter_id=b.encounter_id AND r.turn=b.turn`,[id])).rows[0]!;
  return combatSnapshotSchema.parse({...row.world_map_id?{worldMapId:row.world_map_id,enemyPosition:{x:row.enemy_x,y:row.enemy_y}}:{},catalogId:"dock-raider-v1",enemyName:"Saqueador do cais",
    status:row.phase ?? (row.eligible?"available":"locked"),playerHp:row.player_hp??30,playerMaxHp:row.player_max_hp??30,fighter:row.fighter,
    enemyHp:row.enemy_hp??36,enemyMaxHp:36,turn:row.turn??0,attackReady:row.ready,
    nextAttackAt:row.next_attack_at?.toISOString()??null,lastRequestId:row.last_request_id,
    lastAttack:row.player_damage===null?null:{playerDamage:row.player_damage,enemyDamage:row.enemy_damage},experience:"30",gold:"12",
    encounterId:row.encounter_id,encounterNumber:row.ordinal??0,
    canBegin:row.eligible&&(row.ordinal??0)<2147483647&&row.recent<10&&(row.phase===null||(["lost","claimed"].includes(row.phase)&&row.rest_ready)),
    nextEncounterAt:row.next_encounter_at?.toISOString()??null,startsRemaining:Math.max(0,10-row.recent),historyFull:(row.ordinal??0)>=2147483647});
}

// Called only inside the command transaction after ownership/controller checks and locks.
export async function mutateCombat(client:PoolClient,id:string,requestId:string,
  action:"combat.begin"|"combat.attack"|"combat.claim",state:CharacterState) {
  const combat=await readCombat(client,id);
  if(action==="combat.begin") {
    if(combat.status==="locked") throw new AuthFault(409,"hunt_required");
    if(combat.status==="active") throw new AuthFault(409,"combat_already_started");
    if(combat.status==="won") throw new AuthFault(409,"combat_reward_pending");
    if(combat.historyFull) throw new AuthFault(503,"combat_history_full");
    if(combat.startsRemaining===0) throw new AuthFault(429,"combat_daily_limit");
    if(!combat.canBegin) throw new AuthFault(409,"combat_rest");
  } else {
    if(combat.status==="locked"||combat.status==="available") throw new AuthFault(409,"combat_not_started");
    if(action==="combat.attack") {
      if(combat.status!=="active") throw new AuthFault(409,"combat_finished");
      await requirePilotReach(client,id,combat);
      if(!combat.attackReady) throw new AuthFault(409,"combat_cooldown");
    } else {
      if(combat.status==="claimed") throw new AuthFault(409,"combat_already_claimed");
      if(combat.status!=="won") throw new AuthFault(409,"combat_not_won");
      if(BigInt(state.experience)>9223372036854775777n||BigInt(state.gold)>9223372036854775795n)
        throw new AuthFault(503,"progression_limit");
    }
  }
  if(state.version>=Number.MAX_SAFE_INTEGER) throw new AuthFault(503,"state_version_exhausted");
  const updated=await client.query("UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=$1 AND state_version=$2 RETURNING id",[id,state.version]);
  if(!updated.rowCount) throw new AuthFault(409,"state_version_conflict");
  if(action==="combat.begin") {
    const fighter=await readFighter(client,id,state);
    const location=await enterPilotWorld(client,id);
    await client.query(`INSERT INTO mare_game.combat_encounters(character_id,begin_request_id,last_request_id,ordinal,fighter,player_hp,next_attack_at,world_map_id,enemy_x,enemy_y)
      VALUES($1,$2,$2,$3,$4::jsonb,$5,clock_timestamp()+$6::int*interval '1 millisecond',$7,$8,$9)`,
      [id,requestId,(combat.encounterNumber??0)+1,JSON.stringify(fighter),fighter.maxHp,fighter.cooldownMs,location?.mapId??null,location?.x??null,location?.y??null]);
  } else if(action==="combat.attack") {
    // RNG is generated after replay/authorization/version/cooldown checks; never supplied by clients.
    const original=combat.fighter?.rulesetId==='original-character-v1';
    const fighter=original?await readFighter(client,id,state):null;
    const round=fighter?.rulesetId==='original-character-v1'
      ?resolveOriginalRound(combat.playerHp,combat.enemyHp,fighter,()=>randomInt(0,0x100000000)/0x100000000)
      :resolveCombatRound(combat.playerHp,combat.enemyHp,randomInt(combat.fighter?.attackMin??10,(combat.fighter?.attackMax??14)+1),randomInt(7,12),combat.fighter);
    if(original&&round.playerDamage>0){
      const inventory=await readOriginalInventory(client,id),wear=equipmentWear(inventory,id);
      wear.confirm(wear.begin());
      if(inventory&&wear.changed)await writeInventory(client,id,inventory);
    }
    await client.query(`INSERT INTO mare_game.combat_rounds
      (character_id,request_id,turn,version_before,player_before,enemy_before,player_damage,enemy_damage,encounter_id)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,[id,requestId,combat.turn+1,state.version,combat.playerHp,combat.enemyHp,round.playerDamage,round.enemyDamage,combat.encounterId]);
    await client.query(`UPDATE mare_game.combat_encounters SET player_hp=$2,enemy_hp=$3,phase=$4,turn=turn+1,
      next_attack_at=clock_timestamp()+$7::int*interval '1 millisecond',last_request_id=$5,closed_at=CASE WHEN $4='lost' THEN clock_timestamp() END
      WHERE character_id=$1 AND encounter_id=$6`,[id,round.playerHp,round.enemyHp,round.status,requestId,combat.encounterId,combat.fighter?.cooldownMs??2000]);
  } else {
    const berry=await issueBerry(client,id,requestId,'combat.claim',12,{kill:true,capKey:combat.encounterId!});
    await client.query(`INSERT INTO mare_game.combat_rewards(character_id,request_id,version_before,experience_before,gold_before,encounter_id${berry.enabled?',berry_awarded':''})
      VALUES($1,$2,$3,$4,$5,$6${berry.enabled?',$7':''})`,[id,requestId,state.version,state.experience,state.gold,combat.encounterId,...(berry.enabled?[berry.amount.toString()]:[])]);
    const credited=await client.query(`UPDATE mare_game.character_progression SET experience=experience+$4,gold=gold+$5
      WHERE character_id=$1 AND experience=$2 AND gold=$3 RETURNING character_id`,[id,state.experience,state.gold,(await boostXp(client,id,30n)).toString(),berry.amount.toString()]);
    if(!credited.rowCount) throw new AuthFault(409,"state_version_conflict");
    await advanceLevel(client,id,requestId,state);
    await awardCombatDrop(client,id,requestId,state.version,combat.encounterId!);
    await client.query("UPDATE mare_game.combat_encounters SET phase='claimed',last_request_id=$2,closed_at=clock_timestamp() WHERE character_id=$1 AND encounter_id=$3",[id,requestId,combat.encounterId]);
  }
  return readCombat(client,id);
}
