import {partition,type SimulationPartition} from '../simulation-partition.js';
import {recordExpeditionRewards} from './expedition-rewards.js';
import {simulationBudget} from '../simulation-budget.js';
import type {Pool} from 'pg';
import {randomInt,randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {presence,lockPeer,leavePartyActivity,refreshPartyLeader} from './party.js';
import {storeRoom} from './party-store.js';
import {readBattleRows,resetBattleTiming,storeBattle} from './battle.js';
import {readCharacterState} from './state.js';
import {readWorlds,storeWorld} from './world.js';
import {readCombatInputs} from './combat-inputs.js';
import {tiers} from './potion-tiers.js';
import {awardWorldLoot,equipmentWear,persistEquipmentWear} from '../gameplay/inventory.js';
import {completeDungeonVictory} from './dungeons.js';
import {advanceLevel} from './progression.js';
import {foughtEncounter,recordActivity,recordContractKills,recordDailyProgress,boostXp} from './contracts.js';
import {creditCrewActivities,crewHuntEvents,type CrewActivity} from './crew-activity.js';
import {crewCombatXp,crewMonsterBerry} from './crew-config.js';
import {creditProfessionKills} from './crew-professions.js';
import {observeServerAchievements} from './achievements.js';
import {digest} from '../auth/vault.js';
const require=createRequire(import.meta.url),services=require('../../../../profession-services.js'),P=require('../../../../party-rules.cjs'),S=require('../../../../party-battle.cjs'),E=require('../../../../world-battle.cjs'),maps=require('../../../../world-catalog.cjs').load;
const rng=()=>randomInt(0,0x100000000)/0x100000000;
/** One bounded transaction and one canonical monster timeline per instance. */
export async function tickPartyBattles(pool:Pool,assignment?:SimulationPartition,maxBatchMs=Infinity){
 const shard=partition(assignment),budget=simulationBudget(maxBatchMs);
 const candidates=(await pool.query("SELECT id,party_id FROM mare_game.party_instances WHERE mod(hashtextextended(id::text,34001)&2147483647,$2::bigint)=$1::bigint AND ended_at IS NULL AND COALESCE(simulation->>'suspended','false')<>'true' AND tick_at<clock_timestamp()-interval '100 milliseconds' ORDER BY tick_at LIMIT 16",[shard.index,shard.count])).rows;
 let failed=0;
 for(const candidate of candidates){if(budget.exhausted())break;const c=await pool.connect();try{
  await c.query('BEGIN');await c.query("SET LOCAL statement_timeout='5000ms'; SET LOCAL lock_timeout='100ms'");
  if(!(await c.query('SELECT id FROM mare_game.parties WHERE id=$1 FOR UPDATE SKIP LOCKED',[candidate.party_id])).rowCount){await c.query('ROLLBACK');continue;}
  const row=(await c.query('SELECT *,clock_timestamp() now FROM mare_game.party_instances WHERE id=$1 AND ended_at IS NULL FOR UPDATE SKIP LOCKED',[candidate.id])).rows[0];if(!row){await c.query('ROLLBACK');continue;}
  let roster=await presence(c,candidate.party_id);
  for(const m of roster.slice().sort((a,b)=>a.character_id.localeCompare(b.character_id)))await lockPeer(c,m);
  // Revalidate provider/session/epoch after acquiring every peer lock.
  roster=await presence(c,candidate.party_id);
  const room=row.simulation,now=row.now.getTime(),elapsed=(now-row.tick_at.getTime())/1000,actors:any[]=[];let attached=0;
  // The shared room owns its old mobs independently of personal battle rows.
  if(/^skypiea-0[1-4]$/.test(room.area))E.reanchorSkypieaMobs(room.area,room.mobs,maps().navigation(room.mapId));
  if(room.area==='loguetown')E.reanchorLoguetownMobs(room.area,room.mobs,maps().navigation(room.mapId));
  if(room.area==='arlong')E.reanchorArlongMobs(room.area,room.mobs,maps().navigation(room.mapId));
  if(room.area==='baratie')E.reanchorBaratieMobs(room.area,room.mobs,maps().navigation(room.mapId));
  if(room.area==='syrup')E.reanchorSyrupMobs(room.area,room.mobs,maps().navigation(room.mapId));
  if(room.area==='rare')E.reanchorRareMobs(room.area,room.mobs,maps().navigation(room.mapId));
  if(room.area==='beach')E.reanchorDawnMobs(room.area,room.mobs,maps().navigation(room.mapId));
  if(room.area==='swamp')E.reanchorConchasMobs(room.area,room.mobs,maps().navigation(room.mapId));
  if(room.area==='orange')E.reanchorOrangeMobs(room.area,room.mobs,maps().navigation(room.mapId));
  if(room.area==='alabasta')E.reanchorAlabastaMobs(room.area,room.mobs,maps().navigation(room.mapId));
  if(/^alubarna-0[1-5]$/.test(room.area))E.reanchorAlubarnaMobs(room.area,room.mobs,maps().navigation(room.mapId));
  if(/^marineford-0[1-6]$/.test(room.area))E.reanchorMarinefordMobs(room.area,room.mobs,maps().navigation(room.mapId));
   await refreshPartyLeader(c,candidate.party_id,roster,now);
  const settings=(await c.query('SELECT * FROM mare_game.parties WHERE id=$1',[candidate.party_id])).rows[0];
  room.targetPolicy=settings.target_policy??'varied';room.leaderId=settings.leader_id;
  const ids=roster.map(m=>m.character_id),battles=await readBattleRows(c,ids);
  const connected=roster.filter(m=>m.connected&&battles.get(m.character_id)?.simulation.partyInstanceId===room.id).map(m=>m.character_id);
  const inputs=await readCombatInputs(c,connected),worlds=await readWorlds(c,connected,new Date(now-Math.min(elapsed,1)*1000));
  for(const m of roster){
   const personal=battles.get(m.character_id),b=personal?.simulation;if(!b||b.partyInstanceId!==room.id)continue;
   if(!m.connected){if(now-new Date(m.activity_seen).getTime()>P.policy.reconnectMs)await leavePartyActivity(c,m.character_id);else{attached++;const auto=b.auto&&new Date(m.activity_seen)>new Date(m.last_seen);E.cancel(b);b.auto=auto;await storeBattle(c,m.character_id,b,false);}continue;}
   attached++;const input=inputs.get(m.character_id)!,{state}=input,f=input.fighter(b),w=worlds.get(m.character_id);
   if(f.rulesetId!=='original-character-v1'||!w||w.mapId!==room.mapId)throw Error('party_world_mismatch');
   b.hp=Math.min(b.hp,f.maxHp);b.energy=Math.min(b.energy,f.stats.maxEnergy);
    E.upgradeBalance(b);if(b.rulesHash!==E.rulesHash)throw Error('party_rules_changed');
   const epoch=personal!.control_epoch,sameControl=Number(epoch)===Number(m.epoch);
   if(elapsed>2||!sameControl)resetBattleTiming(b,elapsed,sameControl,room.kind==='hunt');
   const inventory=input.inventory,build=input.talents.build;
   actors.push({id:m.character_id,role:m.role??'dps',connected:true,lastSeen:Math.min(now,new Date(m.activity_seen).getTime()),instanceId:room.id,b,state,f,w,inventory,wear:equipmentWear(inventory,m.character_id),hero:{...w.position,direction:w.direction},stats:f.stats,baseStats:f.baseStats,fruitId:f.fruitId,build,classId:f.classId,factionId:f.factionId,level:state.level,preferences:input.preferences,supply:tiers.supply(inventory?.services),potions:inventory?.potions??0,manaPotions:inventory?.manaPotions??0,crewBenefits:input.crewBenefits,territory:input.territory,skillBonus:input.territory.skillDamage,potionHealingBonus:input.crewBenefits.doctor,manualPath:b.auto?[]:w.path.map((p:any)=>({...p})),manualSpeed:w.speed,manualStart:personal!.started_at.getTime(),epoch:Number(m.epoch)});
  }
  if(!attached){
   if(roster.length&&(room.kind==='hunt'||room.kind==='dungeon'&&room.mobs.some((m:any)=>m.alive))){room.suspended=true;await storeRoom(c,room);await c.query('UPDATE mare_game.party_instances SET tick_at=$2 WHERE id=$1',[room.id,row.now]);}
   else await c.query('UPDATE mare_game.party_instances SET ended_at=$2 WHERE id=$1',[room.id,row.now]);
   await c.query('COMMIT');budget.commit();continue;
  }
  // The room owns the wounded monsters and their attack clocks.
  if(room.mobs.some((m:any)=>m.balanceVersion!==E.balanceVersion))
   E.upgradeBalance({mobs:room.mobs,area:room.area,rulesHash:E.previousBalanceHash});
  E.upgradeHuntProfiles(room);
   // Never catch up offline time. Reconnection resumes the same wounded enemies.
  const beforeActions=new Map(actors.map(a=>[a.id,a.b.seq]));
  const results=S.step(room,actors,{nav:maps().navigation(room.mapId),now,dt:elapsed>2?0:Math.min(1,elapsed),rng});
  for(const actor of actors)if(actor.inventory&&actor.wear.changed)await persistEquipmentWear(c,actor.id,actor.inventory,actor.b,actor.state.version,()=>inputs.get(actor.id)?.fighter(actor.b));
  const rewards=new Map<string,bigint>(),victories:any[]=[],loot=new Map<string,any[]>(),berryRewards=new Map<string,{id:string;area:string;reward:any;berry:number}[]>();
  const lootChoice=settings.random_loot?'random':settings.loot_member_id;
  const crewActivities:CrewActivity[]=[];
  const activityTime=new Date(now);
  const participants=actors.map(a=>({...a,hp:a.b.hp,x:a.hero.x,y:a.hero.y}));
  const presenceAt=(point:{x:number;y:number})=>P.eligible(participants,{instanceId:room.id,x:point.x,y:point.y},now);
  const bonusFor=(eligible:any[])=>services.presence(eligible.map(a=>inputs.get(a.id)?.specialist??{}));
  // HUD proximity is relative to the viewer. Settlement always uses the actual monster.
  for(const actor of actors){
   const eligible=room.kind==='hunt'?presenceAt(actor.hero):[];
   const bonus=eligible.some((p:any)=>p.id===actor.id)?bonusFor(eligible):null;
   if(bonus&&(bonus.navigator||bonus.command))actor.b.professionPlus=bonus;
   else delete actor.b.professionPlus;
  }
  for(const result of results)for(const k of result.kills){
   const inserted=await c.query('INSERT INTO mare_game.party_deaths(instance_id,spawn_id,killer_id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING spawn_id',[room.id,k.id,result.id]);
   if(!inserted.rowCount)throw Error('party_duplicate_death');
   room.seq++;
   if(room.kind==='dungeon')victories.push(k);
   else{
    crewActivities.push(...crewHuntEvents(result.id,[k],activityTime));
    const eligible=presenceAt(k.monster),ids=eligible.map((a:any)=>a.id);
    const bonus=bonusFor(eligible);
    // The recipient must be alive, connected and near this exact kill in this
    // instance. An unavailable choice falls back to the actual killer.
    const owner=P.lootOwner(ids,result.id,lootChoice,rng);
    const received=loot.get(owner)??[];received.push(k);loot.set(owner,received);
    // Split the base once, then apply each recipient's own faction and crew bonus.
    const recipients=ids.length?ids:[result.id];
    const gold=P.shares(k.reward.gold,recipients,room.seq%recipients.length);
    for(const id of recipients){
     const actor=actors.find(a=>a.id===id);
     const ordinary=crewMonsterBerry(gold[id],E.catalog.factions[actor.factionId].gold,actor.crewBenefits.navigator);
     const berry=services.reward(ordinary,bonus.navigator,'navigator');
     const entries=berryRewards.get(id)??[];
     entries.push({id:k.id,area:k.area,reward:k.reward,berry});
     berryRewards.set(id,entries);
    }
    if(ids.length){
      const base=E.hunt.referenceXp(k.area,k.monster),shares=P.shares(base,ids,room.seq%ids.length);
      for(const id of ids){const actor=actors.find(a=>a.id===id),factor=E.hunt.mapXpMultiplier(k.area,actor.state.level),grant=crewCombatXp(Math.round(shares[id]*factor),actor.crewBenefits.command);
       await recordActivity(c,id,'party',k.id);
       const boosted=await boostXp(c,id,BigInt(Math.round(grant*(1+(actor.territory.combatXp??0)))));
       const earned:bigint=services.reward(boosted,bonus.command,'command');
       rewards.set(id,(rewards.get(id)??0n)+earned);
       await c.query('INSERT INTO mare_game.party_experience(instance_id,spawn_id,character_id,base_amount,amount,request_id) VALUES($1,$2,$3,$4,$5,$6)',[room.id,k.id,id,shares[id],earned.toString(),actor.requestId??=randomUUID()]);
      }
     }
   }
  }
  for(const a of actors){
   const result=results.find((r:any)=>r.id===a.id),requestId=a.requestId??randomUUID(),kills=room.kind==='hunt'?result.kills:[],received=loot.get(a.id)??[];
   let activityAdvanced=false;
   if(room.kind==='dungeon'&&a.b.dungeon&&a.b.missionEncounterCounted!==a.b.dungeon.record.runId&&foughtEncounter(a.b,beforeActions.get(a.id))){
    activityAdvanced=await recordActivity(c,a.id,'dungeon',a.b.dungeon.record.runId);a.b.missionEncounterCounted=a.b.dungeon.record.runId;
   }
   const victory=room.kind==='dungeon'&&a.b.hp>0&&victories[0];
   if(victory){
    const r=a.b.dungeon.record;
    await completeDungeonVictory(c,a.id,requestId,a.state,a.b,{...victory,runId:r.runId,encounterId:r.encounterId},activityTime);
    crewActivities.push({characterId:a.id,kind:'bosses',eventId:victory.id,occurredAt:activityTime});
    E.cancel(a.b);
   }
   if(activityAdvanced&&!victory&&!result.potionsUsed&&!result.manaPotionsUsed&&!result.talentSteals.length)await c.query('UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=$1',[a.id]);
   if(kills.length||received.length||berryRewards.has(a.id)||rewards.has(a.id)||victory||result.potionsUsed||result.manaPotionsUsed||result.talentSteals.length){
    const berryShares=berryRewards.get(a.id)??[];
    const awarded=await awardWorldLoot(c,a.id,requestId,a.state,received.map((k:any)=>({...k,reward:{...k.reward,xp:0}})),undefined,result.potionsUsed,{profession:inputs.get(a.id)?.specialist?.profession,eligibleKills:victory?1:berryShares.length,tiers:a.supply?.used,manaPotionsUsed:result.manaPotionsUsed,xpGrant:rewards.get(a.id)??0n,partyBerryGrant:berryShares.reduce((total,share)=>total+BigInt(share.berry),0n),build:a.build,steals:result.talentSteals,partyLootOverflow:!!lootChoice,...(room.kind==='dungeon'?{action:'dungeon.battle' as const}:{})});
    recordExpeditionRewards(a.b,awarded,requestId);
    if(kills.length){
     await recordContractKills(c,a.id,kills);
     await creditProfessionKills(c,a.id,kills,activityTime);
    }
    const progress=new Map<string,any>(kills.map((k:any)=>[k.id,{...k,berry:0}]));
    for(const share of berryShares)progress.set(share.id,{...progress.get(share.id),...share});
    await recordDailyProgress(c,a.id,[...progress.values()]);
    if(a.state.version>=Number.MAX_SAFE_INTEGER)throw Error('state_version_exhausted');
     await advanceLevel(c,a.id,requestId,a.state);await c.query('UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=$1',[a.id]);
    const after=await readCharacterState(c,a.id);if(after.level>a.state.level){const next=(await readCombatInputs(c,[a.id])).get(a.id)!.fighter(a.b);a.b.hp=next.maxHp;if(next.rulesetId==='original-character-v1')a.b.energy=next.stats.maxEnergy;}await observeServerAchievements(c,a.id,a.state,after,{kills:kills.length});
    await c.query('INSERT INTO mare_game.character_commands(character_id,request_id,request_hash,result) VALUES($1,$2,$3,$4)',[a.id,requestId,digest('server-party:'+requestId),JSON.stringify({requestId,action:'battle.reward',state:after})]);
    a.b.partyXpReceived=(a.b.partyXpReceived??0)+Number(awarded.xp);
    a.b.partyGoldReceived=(BigInt(a.b.partyGoldReceived??'0')+awarded.gold).toString();
   }
   await storeWorld(c,a.id,{...a.w,position:{x:a.hero.x,y:a.hero.y},direction:a.hero.direction,path:a.b.hp>0&&!a.b.auto?a.manualPath:[],speed:E.combatStats(a.b,a)[a.b.auto?'huntSpeed':'moveSpeed'],serverNow:new Date(now).toISOString(),motionUntil:new Date(Math.max(now,Date.parse(a.w.motionUntil))).toISOString()});
   a.b.mobs=room.mobs;await storeBattle(c,a.id,a.b,false);await c.query('UPDATE mare_game.character_battles SET tick_at=$2,control_epoch=$3 WHERE character_id=$1',[a.id,row.now,a.epoch]);
  }
  await creditCrewActivities(c,crewActivities);
  await storeRoom(c,room);await c.query('UPDATE mare_game.party_instances SET tick_at=$2 WHERE id=$1',[room.id,row.now]);await c.query('COMMIT');budget.commit();
 }catch(error){await c.query('ROLLBACK');if((error as any).code!=='party_member_busy')failed++;}finally{c.release();}}
 if(failed)throw Error('party_tick_failed');return candidates.length;
}
