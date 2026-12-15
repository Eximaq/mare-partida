import {foughtEncounter,recordActivity,recordDailyProgress} from './contracts.js';
import {weights} from './encounter-weight.js';
import {grantWeeklyBossLoot} from './weekly-boss-loot.js';
import {rewardDailySwords} from './daily-sword-event.js';
import type {Pool} from 'pg';
import {randomInt,randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {partition,type SimulationPartition} from '../simulation-partition.js';
import {simulationBudget} from '../simulation-budget.js';
import {lockPeer} from './party.js';
import {readBattleRows,storeBattle} from './battle.js';
import {readWorlds,storeWorld} from './world.js';
import {readCharacterState} from './state.js';
import {bossMaterial} from './boss-material.js';
import {tiers} from './potion-tiers.js';
import {awardWorldLoot,equipmentWear,persistEquipmentWear} from '../gameplay/inventory.js';
import {digest} from '../auth/vault.js';
import {weeklyRoster,storeWeeklyRoom,weeklyAudit} from './weekly-boss-store.js';
import {leaveWeeklyBoss,weeklyInputs} from './weekly-boss.js';
import {reconcileWeeklyBossSchedule} from './weekly-boss-scheduler.js';
const require=createRequire(import.meta.url),S=require('../../../../weekly-boss-battle.cjs'),R=require('../../../../weekly-boss-rules.cjs'),A=require('../../../../akainu-combat.js'),E=require('../../../../world-battle.cjs'),maps=require('../../../../world-catalog.cjs').load;
const rng=()=>randomInt(0,0x100000000)/0x100000000;
/** The shared lane settles the encounter, eligibility and individual loot in one transaction. */
export async function tickWeeklyBosses(pool:Pool,assignment?:SimulationPartition,maxBatchMs=Infinity){
 const shard=partition(assignment),budget=simulationBudget(maxBatchMs);
 if(!(await pool.query("SELECT to_regclass('mare_game.weekly_boss_events') present")).rows[0].present)return 0;
 if(shard.index===0)await reconcileWeeklyBossSchedule(pool);
 const rows=(await pool.query(`SELECT id FROM mare_game.weekly_boss_events e WHERE mod(hashtextextended(id::text,34001)&2147483647,$2::bigint)=$1::bigint AND
 ((status='active' AND tick_at<clock_timestamp()-interval '100 milliseconds') OR (status<>'active' AND ended_at<clock_timestamp()-interval '1200 milliseconds' AND EXISTS(SELECT 1 FROM mare_game.weekly_boss_members WHERE event_id=e.id))) ORDER BY tick_at LIMIT 4`,[shard.index,shard.count])).rows;
 let failed=0;
 for(const candidate of rows){if(budget.exhausted())break;const c=await pool.connect();try{
  await c.query('BEGIN');await c.query("SET LOCAL statement_timeout='5000ms'; SET LOCAL lock_timeout='100ms'");
  const row=(await c.query('SELECT *,clock_timestamp() now FROM mare_game.weekly_boss_events WHERE id=$1 FOR UPDATE SKIP LOCKED',[candidate.id])).rows[0];
  if(!row){await c.query('ROLLBACK');continue;}
  let roster=await weeklyRoster(c,row.id);for(const m of roster)await lockPeer(c,m);roster=await weeklyRoster(c,row.id);
  const now=row.now.getTime(),room=row.simulation,boss=room.mobs[0],elapsed=Math.max(0,(now-row.tick_at.getTime())/1000);
  if(row.status!=='active'){
   for(const m of roster)await leaveWeeklyBoss(c,m.character_id);await c.query('COMMIT');budget.commit();continue;
  }
  if(row.closes_at<=row.now){
   // Settle the persisted contributions, including players who left before
   // the deadline. The locked event and reward receipts commit together.
   const scores:Record<string,{damage:number;healing:number;combatMs:number}>=room.contributions??{};
   const points=weights(scores);
   const participants=Object.keys(scores).sort().filter(id=>scores[id]!.damage>0||scores[id]!.healing>0);
   const won=row.mode==='official'&&participants.length>0;
   if(won){
    for(const id of participants){
     const record=scores[id]!;
     await bossMaterial(c,id,row.id);
     if(row.map_id==='arena-espadachins'){
      await rewardDailySwords(c,row.id,id,record,points(id));
      continue;
     }
     await c.query('INSERT INTO mare_game.weekly_boss_victories(event_id,character_id,damage,healing,combat_ms) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING',[row.id,id,record.damage,record.healing,record.combatMs]);
     await recordDailyProgress(c,id,[{id:boss.id,monster:boss}]);
     await c.query('INSERT INTO mare_game.weekly_boss_entitlements(character_id,cycle_key,event_id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[id,row.cycle_key,row.id]);
    }
    if(row.map_id==='marineford')await grantWeeklyBossLoot(c,row.id,participants,rng,points);
   }
   const status=won?'won':'expired';
   await c.query('UPDATE mare_game.weekly_boss_events SET status=$3,ended_at=$2,version=version+1 WHERE id=$1',[row.id,row.now,status]);
   if(row.map_id==='marineford')await weeklyAudit(c,status,null,row.id,{mode:row.mode});
   if(!won||row.map_id==='arena-espadachins')for(const m of roster)await leaveWeeklyBoss(c,m.character_id);
   await c.query('COMMIT');budget.commit();continue;
  }
  const ids=roster.map(m=>m.character_id),battles=await readBattleRows(c,ids),connected=roster.filter(m=>m.connected&&battles.get(m.character_id)?.simulation.weeklyBossInstanceId===room.id).map(m=>m.character_id);
  const inputs=await weeklyInputs(c,connected),worlds=await readWorlds(c,connected,new Date(now-Math.min(1,elapsed)*1000)),actors:any[]=[];
  for(const m of roster){
   const b=battles.get(m.character_id)?.simulation;if(b)E.upgradeBalance(b);if(!b||b.weeklyBossInstanceId!==room.id)throw Error('weekly_membership_mismatch');
   if(!m.connected||(row.mode==='test'&&!(await c.query('SELECT 1 FROM mare_game.weekly_boss_operators WHERE account_id=$1',[m.account_id])).rowCount)){
    if(now-new Date(m.activity_seen).getTime()>R.policy.reconnectMs||m.connected)await leaveWeeklyBoss(c,m.character_id);else{const auto=b.auto&&new Date(m.activity_seen)>new Date(m.last_seen);E.cancel(b);b.auto=auto;await storeBattle(c,m.character_id,b,false);}continue;
   }
   const input=inputs.get(m.character_id),w=worlds.get(m.character_id),f=input.fighter(b),state=input.state;
   if(!w||w.mapId!==row.map_id||f.rulesetId!=='original-character-v1'||b.rulesHash!==E.rulesHash)throw Error('weekly_world_mismatch');
   b.mobs=room.mobs;b.hp=Math.min(b.hp,f.maxHp);b.energy=Math.min(b.energy,f.stats.maxEnergy);
   if(elapsed>2||Number(m.control_epoch)!==Number(m.epoch)){E.cancel(b);E.resetHaki(b);A.pause(boss,now);}
   actors.push({id:m.character_id,connected:true,lastSeen:Math.min(now,new Date(m.activity_seen).getTime()),instanceId:row.id,b,state,f,w,inventory:input.inventory,wear:row.mode==='official'?equipmentWear(input.inventory,m.character_id):undefined,hero:{...w.position,direction:w.direction},stats:f.stats,baseStats:f.baseStats,fruitId:f.fruitId,build:input.talents.build,classId:f.classId,factionId:f.factionId,level:state.level,preferences:input.preferences,supply:row.mode==='test'?undefined:tiers.supply(input.inventory?.services),potions:row.mode==='test'?0:input.inventory?.potions??0,manaPotions:row.mode==='test'?0:input.inventory?.manaPotions??0,potionHealingBonus:input.crewBenefits.doctor,manualPath:b.auto?[]:w.path.map((p:any)=>({...p})),manualSpeed:w.speed,manualStart:battles.get(m.character_id)!.started_at.getTime(),epoch:Number(m.epoch)});
  }
  if(!actors.length||elapsed>2)A.pause(boss,now);
  const beforeActions=new Map(actors.map(a=>[a.id,a.b.seq]));
  const results=S.step(room,actors,{nav:maps().navigation(row.map_id),now,dt:elapsed>2?0:Math.min(1,elapsed),rng});
  for(const a of actors){
   const result=results.find((r:any)=>r.id===a.id);
   const participation=room.contributions[a.id];
   if(row.mode==='official'&&(foughtEncounter(a.b,beforeActions.get(a.id))||participation?.damage>0||participation?.healing>0)){
    const goal=boss.dailySwordBossId?'swords':'admiral';
    if(!participation?.missionCounted){
     const advanced=await recordActivity(c,a.id,goal,row.id);
     if(advanced&&!result.potionsUsed&&!result.manaPotionsUsed)await c.query('UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=$1',[a.id]);
     if(participation)participation.missionCounted=true;
    }
   }
   if(a.inventory&&a.wear?.changed)await persistEquipmentWear(c,a.id,a.inventory,a.b,a.state.version,()=>inputs.get(a.id)?.fighter(a.b));
   // Reconcile only consumables actually used during an official tick.
   if(row.mode==='official'&&(result.potionsUsed||result.manaPotionsUsed)){
    const requestId=randomUUID();await awardWorldLoot(c,a.id,requestId,a.state,[],undefined,result.potionsUsed,{tiers:a.supply?.used,manaPotionsUsed:result.manaPotionsUsed});
    await c.query('UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=$1',[a.id]);
    const after=await readCharacterState(c,a.id);await c.query('INSERT INTO mare_game.character_commands(character_id,request_id,request_hash,result) VALUES($1,$2,$3,$4)',[a.id,requestId,digest('server-weekly:'+requestId),JSON.stringify({requestId,action:'battle.reward',state:after})]);
   }
   await storeWorld(c,a.id,{...a.w,position:{x:a.hero.x,y:a.hero.y},direction:a.hero.direction,path:a.b.hp>0&&!a.b.auto&&!(a.b.weeklyFrozenUntil>now)?a.manualPath:[],speed:E.combatStats(a.b,a)[a.b.auto?'huntSpeed':'moveSpeed'],serverNow:row.now.toISOString(),motionUntil:new Date(Math.max(now,Date.parse(a.w.motionUntil))).toISOString()});
   await storeBattle(c,a.id,a.b,false);await c.query('UPDATE mare_game.character_battles SET tick_at=$2,control_epoch=$3 WHERE character_id=$1',[a.id,row.now,a.epoch]);await c.query('UPDATE mare_game.weekly_boss_members SET control_epoch=$2 WHERE character_id=$1',[a.id,a.epoch]);
  }
  if(!boss.alive&&row.mode==='test'){
   boss.defeatedAt=now;
   await c.query("UPDATE mare_game.weekly_boss_events SET status='won',ended_at=$2,version=version+1 WHERE id=$1",[row.id,row.now]);
   await weeklyAudit(c,'won',null,row.id,{mode:row.mode});
  }
  await storeWeeklyRoom(c,room);await c.query('UPDATE mare_game.weekly_boss_events SET tick_at=$2 WHERE id=$1',[row.id,row.now]);await c.query('COMMIT');budget.commit();
 }catch(error){await c.query('ROLLBACK');if((error as any).code!=='party_member_busy')failed++;}finally{c.release();}}
 if(failed)throw Error('weekly_boss_tick_failed');return rows.length;
}
