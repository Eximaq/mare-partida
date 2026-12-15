import type {Pool} from 'pg';
import {randomInt,randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {partition,type SimulationPartition} from '../simulation-partition.js';
import {simulationBudget} from '../simulation-budget.js';
import {lockPeer} from './party.js';
import {readBattleRows,storeBattle} from './battle.js';
import {readWorlds,storeWorld} from './world.js';
import {readCombatInputs} from './combat-inputs.js';
import {readCharacterState} from './state.js';
import {tiers} from './potion-tiers.js';
import {awardWorldLoot,equipmentWear,persistEquipmentWear} from '../gameplay/inventory.js';
import {digest} from '../auth/vault.js';
import {chroniclesRoster,storeChroniclesRoom} from './chronicles-store.js';
import {leaveChronicles} from './chronicles.js';
import {completeChroniclesEncounter} from './chronicles-rewards.js';
const require=createRequire(import.meta.url),S=require('../../../../chronicles-battle.cjs'),R=require('../../../../chronicles-rules.cjs'),E=require('../../../../world-battle.cjs'),maps=require('../../../../world-catalog.cjs').load,W=require('../../../../chronicles-world.js');
const rng=()=>randomInt(0,0x100000000)/0x100000000;

/** One canonical private encounter, shared combat clock and atomic settlement. */
export async function tickChroniclesBattles(pool:Pool,assignment?:SimulationPartition,maxBatchMs=Infinity){
 const shard=partition(assignment),budget=simulationBudget(maxBatchMs);
 if(!(await pool.query("SELECT to_regclass('mare_game.chronicles_encounters') present")).rows[0].present)return 0;
 const candidates=(await pool.query(`SELECT id,party_id FROM mare_game.chronicles_encounters
 WHERE mod(hashtextextended(id::text,34001)&2147483647,$2::bigint)=$1::bigint AND
 ((status='active' AND tick_at<clock_timestamp()-interval '100 milliseconds') OR
 (status='preparing' AND expires_at<=clock_timestamp())) ORDER BY tick_at LIMIT 16`,[shard.index,shard.count])).rows;
 let failed=0,lastFailure:unknown;
 for(const candidate of candidates){
  if(budget.exhausted())break;
  const c=await pool.connect();
  try{
   await c.query('BEGIN');await c.query("SET LOCAL statement_timeout='5000ms'; SET LOCAL lock_timeout='100ms'");
   const party=candidate.party_id?(await c.query('SELECT id,leader_id,target_policy FROM mare_game.parties WHERE id=$1 FOR UPDATE SKIP LOCKED',[candidate.party_id])).rows[0]:null;
   if(candidate.party_id&&!party){await c.query('ROLLBACK');continue;}
   const row=(await c.query("SELECT *,clock_timestamp() now FROM mare_game.chronicles_encounters WHERE id=$1 AND status IN ('preparing','active') FOR UPDATE SKIP LOCKED",[candidate.id])).rows[0];
   if(!row){await c.query('ROLLBACK');continue;}
   let roster=(await chroniclesRoster(c,row.id)).filter(m=>!m.returned_at);
   for(const member of roster)await lockPeer(c,member);
   roster=(await chroniclesRoster(c,row.id)).filter(m=>!m.returned_at);
   if(row.status==='preparing'){
    await c.query("UPDATE mare_game.chronicles_encounters SET status='abandoned',ended_at=$2 WHERE id=$1",[row.id,row.now]);
    await c.query('UPDATE mare_game.chronicles_members SET returned_at=$2 WHERE encounter_id=$1 AND returned_at IS NULL',[row.id,row.now]);
    await c.query('COMMIT');budget.commit();continue;
   }
   const room=row.simulation,now=row.now.getTime(),elapsed=Math.max(0,(now-row.tick_at.getTime())/1000);
   const roles=new Map<string,string>(party?(await c.query('SELECT character_id,role FROM mare_game.party_members WHERE party_id=$1',[party.id])).rows.map(m=>[m.character_id,m.role] as const):[]);
   if(party){room.targetPolicy=party.target_policy??'varied';room.leaderId=party.leader_id;}
   const battles=await readBattleRows(c,roster.map(m=>m.character_id));
   const connected=roster.filter(m=>m.connected&&battles.get(m.character_id)?.simulation.chroniclesInstanceId===row.id).map(m=>m.character_id);
   const inputs=await readCombatInputs(c,connected),worlds=await readWorlds(c,connected,new Date(now-Math.min(1,elapsed)*1000)),actors:any[]=[],attached:any[]=[];
   for(const member of roster){
    const personal=battles.get(member.character_id),b=personal?.simulation;
    if(!b||b.chroniclesInstanceId!==row.id||!member.consumed_at)throw Error('chronicles_membership_mismatch');
    E.upgradeBalance(b);
    if(!member.connected){
     if(now-new Date(member.activity_seen).getTime()>R.policy.reconnectMs)await leaveChronicles(c,member.character_id,row.now);
     else{attached.push(b);const auto=b.auto;E.cancel(b);E.resetHaki(b);b.auto=auto;await storeBattle(c,member.character_id,b,false);}
     continue;
    }
    attached.push(b);
    const input=inputs.get(member.character_id)!,w=worlds.get(member.character_id),f=input.fighter(b),state=input.state;
    if(!w||w.mapId!==W.MAP_ID||f.rulesetId!=='original-character-v1'||b.rulesHash!==E.rulesHash)throw Error('chronicles_world_mismatch');
    b.mobs=room.mobs;b.hp=Math.min(b.hp,f.maxHp);b.energy=Math.min(b.energy,f.stats.maxEnergy);
    if(elapsed>2||Number(member.control_epoch)!==Number(member.epoch)){const auto=b.auto;E.cancel(b);E.resetHaki(b);b.auto=auto;S.pause(room,now);}
    actors.push({id:member.character_id,role:roles.get(member.character_id)??'dps',connected:true,lastSeen:Math.min(now,new Date(member.activity_seen).getTime()),instanceId:row.id,
     b,state,f,w,inventory:input.inventory,wear:equipmentWear(input.inventory,member.character_id),hero:{...w.position,direction:w.direction},
     stats:f.stats,baseStats:f.baseStats,fruitId:f.fruitId,build:input.talents.build,classId:f.classId,factionId:f.factionId,level:state.level,
     preferences:input.preferences,supply:tiers.supply(input.inventory?.services),potions:input.inventory?.potions??0,manaPotions:input.inventory?.manaPotions??0,
     crewBenefits:input.crewBenefits,territory:input.territory,skillBonus:input.territory.skillDamage,potionHealingBonus:input.crewBenefits.doctor,
     manualPath:b.auto?[]:w.path.map(p=>({...p})),manualSpeed:w.speed,manualStart:personal!.started_at.getTime(),epoch:Number(member.epoch)});
   }
   if(!attached.length){await completeChroniclesEncounter(c,row,room,'abandoned',row.now);await c.query('COMMIT');budget.commit();continue;}
   if(!actors.length||elapsed>2)S.pause(room,now);
   const results=S.step(room,actors,{nav:maps().navigation(W.MAP_ID),now,dt:elapsed>2?0:Math.min(1,elapsed),rng});
   for(const actor of actors){
    const result=results.find((r:any)=>r.id===actor.id);
    if(!result)throw Error('chronicles_actor_result_missing');
    if(actor.inventory&&actor.wear.changed)await persistEquipmentWear(c,actor.id,actor.inventory,actor.b,actor.state.version,()=>inputs.get(actor.id)?.fighter(actor.b));
    if(result.potionsUsed||result.manaPotionsUsed){
     const requestId=randomUUID();
     await awardWorldLoot(c,actor.id,requestId,actor.state,[],undefined,result.potionsUsed,{tiers:actor.supply?.used,manaPotionsUsed:result.manaPotionsUsed});
     await c.query('UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=$1',[actor.id]);
     const after=await readCharacterState(c,actor.id);
     await c.query('INSERT INTO mare_game.character_commands(character_id,request_id,request_hash,result) VALUES($1,$2,$3,$4::jsonb)',
      [actor.id,requestId,digest('server-chronicles-potion:'+requestId),JSON.stringify({requestId,action:'battle.reward',state:after})]);
    }
    await storeWorld(c,actor.id,{...actor.w,position:{x:actor.hero.x,y:actor.hero.y},direction:actor.hero.direction,
     path:actor.b.hp>0&&!actor.b.auto?actor.manualPath:[],speed:E.combatStats(actor.b,actor)[actor.b.auto?'huntSpeed':'moveSpeed'],
     serverNow:row.now.toISOString(),motionUntil:new Date(Math.max(now,Date.parse(actor.w.motionUntil))).toISOString()});
    await storeBattle(c,actor.id,actor.b,false);
    await c.query('UPDATE mare_game.character_battles SET tick_at=$2,control_epoch=$3 WHERE character_id=$1',[actor.id,row.now,actor.epoch]);
    await c.query('UPDATE mare_game.chronicles_members SET control_epoch=$3 WHERE encounter_id=$1 AND character_id=$2',[row.id,actor.id,actor.epoch]);
   }
   const won=!room.mobs[0].alive||room.mobs[0].hp<=0,lost=!won&&attached.every(b=>b.hp<=0);
   if(won||lost){
    await completeChroniclesEncounter(c,row,room,won?'won':'lost',row.now);
    for(const actor of actors){E.cancel(actor.b);await storeBattle(c,actor.id,actor.b,false);}
   }else await storeChroniclesRoom(c,room);
   await c.query('UPDATE mare_game.chronicles_encounters SET tick_at=$2 WHERE id=$1',[row.id,row.now]);
   await c.query('COMMIT');budget.commit();
  }catch(error){await c.query('ROLLBACK');if((error as any).code!=='party_member_busy'){failed++;lastFailure=error;}}
  finally{c.release();}
 }
 if(failed)throw new Error('chronicles_tick_failed',{cause:lastFailure});return candidates.length;
}
