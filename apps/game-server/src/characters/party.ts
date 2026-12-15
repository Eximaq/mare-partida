import {chroniclesAvailable,chroniclesMembership} from './chronicles-store.js';
import {assertColiseuAllowed} from './coliseu.js';
import {assertKingdomWarAllowed} from './kingdom-war.js';
import {assertGodValleyAllowed} from './god-valley.js';
import {displayTitles} from './display-titles.js';
import {readCombatInputs} from './combat-inputs.js';
import {readCrewIdentities} from './crew-store.js';
import {readHierarchyTiers} from './hierarchy.js';
import type {PoolClient} from 'pg';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {partyActions,type CharacterCommand,type CharacterState} from '@mare/shared';
import {AuthFault} from '../auth/errors.js';
import {assertSocialContactAllowed,isSocialCharacterOnline} from './social-contacts.js';
import {readPartyActivity,membership,lockParty,partyAvailable,storeRoom} from './party-store.js';
import {readBattleRows,readBattle,storeBattle} from './battle.js';
import {readWorlds,readWorld,mutateWorld,storeWorld} from './world.js';
import {readFighter} from './fighter.js';
import {readCharacterState} from './state.js';
import {mutateDungeon,readDungeons} from './dungeons.js';
import {publicAttackPose,publicBariBarriers,publicFruitVisual,publicPartyAttackPoses,publicPartyImpacts,publicOutfit} from './peer-appearance.js';
import {activitySeenSql,autonomousHuntSql} from './activity-presence.js';
const require=createRequire(import.meta.url),P=require('../../../../party-rules.cjs'),E=require('../../../../world-battle.cjs'),maps=require('../../../../world-catalog.cjs').load,D=require('../../../../boss-dungeon-system.js');
export const isPartyAction=(a:string)=>(partyActions as readonly string[]).includes(a);
export async function presence(c:PoolClient,party:string,withOutfit=false){
 const auto=`(${autonomousHuntSql('b','cc')} AND b.simulation->>'partyInstanceId'=r.id::text)`;
 const sessionValid=`s.kind='play' AND s.revoked_at IS NULL AND s.expires_at>clock_timestamp() AND s.idle_expires_at>clock_timestamp()
 AND s.provider_valid_until>clock_timestamp() AND s.account_epoch=a.auth_epoch`;
 return (await c.query(`SELECT m.*,ch.name,ch.class_id,ch.faction_id,cc.epoch,cc.session_id,ch.account_id,
 ${withOutfit?"pr.appearance,pr.preferences,i.equipment,to_jsonb(pr)->'cosmetics'->'equipped' cosmetics,":''}
 CASE WHEN ${auto} AND ${sessionValid} THEN clock_timestamp() ELSE ${activitySeenSql} END AS activity_seen,
 ((${auto} OR ((${activitySeenSql})>clock_timestamp()-interval '10 seconds' AND cc.expires_at>clock_timestamp()))
 AND ${sessionValid}) AS connected
 FROM mare_game.party_members m JOIN mare_game.characters ch ON ch.id=m.character_id
 LEFT JOIN mare_game.character_battles b ON b.character_id=m.character_id
 LEFT JOIN mare_game.party_instances r ON r.party_id=m.party_id AND r.simulation->>'kind'='hunt' AND r.ended_at IS NULL
 ${withOutfit?'LEFT JOIN mare_game.character_profile pr ON pr.character_id=ch.id LEFT JOIN mare_game.game_inventory i ON i.character_id=ch.id':''}
 LEFT JOIN mare_game.character_control cc ON cc.character_id=ch.id LEFT JOIN mare_game.app_sessions s ON s.id=cc.session_id LEFT JOIN mare_game.accounts a ON a.id=ch.account_id WHERE m.party_id=$1 ORDER BY m.joined_at,m.character_id`,[party])).rows;}
export async function lockPeer(c:PoolClient,m:any){
 if(m.session_id&&!(await c.query('SELECT id FROM mare_game.app_sessions WHERE id=$1 FOR UPDATE SKIP LOCKED',[m.session_id])).rowCount)throw new AuthFault(409,'party_member_busy');
 if(!(await c.query('SELECT id FROM mare_game.accounts WHERE id=$1 FOR UPDATE SKIP LOCKED',[m.account_id])).rowCount||!(await c.query('SELECT pg_try_advisory_xact_lock(hashtextextended($1,1296126533)) locked',[m.character_id])).rows[0].locked)throw new AuthFault(409,'party_member_busy');
}
async function assertDestination(c:PoolClient,m:any,p:any){
 if((await c.query("SELECT to_regclass('mare_game.duel_members') present")).rows[0].present&&
  (await c.query('SELECT 1 FROM mare_game.duel_members WHERE character_id=$1',[m.character_id])).rowCount)throw new AuthFault(409,'party_member_unavailable');
 const s=await readCharacterState(c,m.character_id),b=await readBattle(c,m.character_id),w=await readWorld(c,m.character_id);
 if(!m.connected||!b||!w||b.hp<=0||b.weeklyBossInstanceId||b.godValleyInstanceId||b.chroniclesInstanceId||b.duelInstanceId||b.prison||w.mapId==='impel-down')throw new AuthFault(409,'party_member_unavailable');
 // The captain's command cannot bypass a follower's own exclusive activity.
 try{await assertColiseuAllowed(c,m.character_id,'party.start');await assertKingdomWarAllowed(c,m.character_id,'party.start');await assertGodValleyAllowed(c,m.character_id,'party.start');}
 catch(error){if(error instanceof AuthFault&&['coliseu_combat_locked','war_activity_locked','god_valley_leave_required'].includes(error.code))throw new AuthFault(409,'party_member_unavailable');throw error;}
 if(await chroniclesMembership(c,m.character_id))throw new AuthFault(409,'party_member_unavailable');
 if(b.dungeon)throw new AuthFault(409,'party_member_in_dungeon');
 const spec=p.kind==='hunt'?maps().islands.find((x:any)=>x.id===p.destination):D.byId[p.destination];
 if(!spec||s.level<(spec.minLevel??spec.level))throw new AuthFault(409,'party_destination_locked');
 if(p.kind==='dungeon'){const progress:any=await readDungeons(c,m.character_id),r=progress?.records[p.destination];if(r&&r.phase!=='running')throw new AuthFault(409,'party_dungeon_already_completed');}
 return {s,b,w};
}
export async function leavePartyActivity(c:PoolClient,id:string){
 const b=await readBattle(c,id);if(!b?.partyInstanceId)return;
 delete b.partyInstanceId;delete b.professionPlus;E.cancel(b);E.resetHaki(b);b.mobs=[];await storeBattle(c,id,b);
 await mutateWorld(c,id,{action:'world.return',payload:{}} as CharacterCommand,await readCharacterState(c,id));
}
/** Membership and a particular hunting room have independent lifetimes. */
async function detachPartyMap(c:PoolClient,id:string){
 const b=await readBattle(c,id);if(!b?.partyInstanceId)return false;
 const w=await readWorld(c,id),automatic=b.auto===true;delete b.partyInstanceId;delete b.professionPlus;
 // Shared monster IDs must never become independent, claimable solo copies.
 const soloArea=w?.area&&E.hunt.get(w.area)?w.area:null;
 E.changeArea(b,soloArea,Date.now(),Math.random);
 if(soloArea){b.auto=automatic;b.archipelagoAuto=automatic;}
 await storeBattle(c,id,b,false);
 await c.query('UPDATE mare_game.character_battles SET tick_at=clock_timestamp() WHERE character_id=$1',[id]);
 return true;
}
async function activeRoom(c:PoolClient,partyId:string){return (await c.query('SELECT * FROM mare_game.party_instances WHERE party_id=$1 AND ended_at IS NULL FOR UPDATE',[partyId])).rows[0];}
async function startPartyActivity(c:PoolClient,party:any,input:CharacterCommand,plan:any,roster:any[],selectedIds=roster.map(m=>m.character_id)){
 const old=await activeRoom(c,party.id),before=await readBattleRows(c,roster.map(m=>m.character_id));
 for(const m of roster.slice().sort((a,b)=>a.character_id.localeCompare(b.character_id)))if(m.character_id!==party.leader_id&&(selectedIds.includes(m.character_id)||old&&before.get(m.character_id)?.simulation.partyInstanceId===old.id))await lockPeer(c,m);
 const current=await presence(c,party.id),selected=current.filter(m=>selectedIds.includes(m.character_id));
 const checked=[];for(const m of selected)checked.push({m,...await assertDestination(c,m,plan)});
 if(!checked.length||!selected.some(m=>m.character_id===party.leader_id))throw new AuthFault(409,'party_member_unavailable');
 if(old?.simulation.kind==='dungeon'&&(await c.query("SELECT 1 FROM mare_game.character_battles WHERE simulation->>'partyInstanceId'=$1 LIMIT 1",[old.id])).rowCount)throw new AuthFault(409,'party_member_in_dungeon');
 // The party lock excludes its worker. Every earlier kill and receipt has
 // committed before the old room is retired; unfinished attacks are cancelled.
 if(old){
  for(const m of current){
   const b=await readBattle(c,m.character_id);if(b?.partyInstanceId!==old.id)continue;
   await detachPartyMap(c,m.character_id);
   if(!selectedIds.includes(m.character_id))await c.query('UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=$1',[m.character_id]);
  }
  await c.query('UPDATE mare_game.party_instances SET ended_at=clock_timestamp() WHERE id=$1',[old.id]);
 }
 const instance=randomUUID(),room:any={id:instance,kind:plan.kind,destination:plan.destination,startedAt:Date.now(),mobs:[],hunts:null,respawns:{},seq:0,targetPolicy:party.target_policy??'varied',leaderId:party.leader_id};
 for(const {m,s} of checked){
  const action=plan.kind==='hunt'?'world.travel':'dungeon.enter',payload=plan.kind==='hunt'?{islandId:plan.destination}:{dungeonId:plan.destination};
  await (plan.kind==='hunt'?mutateWorld:mutateDungeon)(c,m.character_id,{...input,action,payload,control:{...input.control,epoch:Number(m.epoch)}} as CharacterCommand,s);
  const b=await readBattle(c,m.character_id);if(!b)throw new AuthFault(409,'battle_not_started');
  if(!room.mobs.length){room.area=b.area;room.mobs=b.mobs;room.hunts=b.hunts;room.mapId=(await readWorld(c,m.character_id))!.mapId;if(plan.kind==='dungeon'){room.mobs[0].hp=Math.round(room.mobs[0].hp*P.policy.bossHp[checked.length-1]);room.mobs[0].maxHP=room.mobs[0].hp;}}
  if(plan.kind==='dungeon'){
   const own=b.dungeon.record;own.spawnId=room.mobs[0].id;
   await c.query("UPDATE mare_game.character_dungeons SET state=jsonb_set(state,ARRAY['records',$2],$3::jsonb) WHERE character_id=$1",[m.character_id,plan.destination,JSON.stringify(own)]);
  }
  b.partyInstanceId=instance;b.partyXpReceived=0;b.partyGoldReceived='0';b.partyStartedAt=room.startedAt;b.mobs=room.mobs;E.cancel(b);b.auto=true;await storeBattle(c,m.character_id,b,false);
  await c.query('UPDATE mare_game.character_battles SET tick_at=clock_timestamp(),control_epoch=$2 WHERE character_id=$1',[m.character_id,Number(m.epoch)]);
 }
 await c.query('INSERT INTO mare_game.party_instances(id,party_id,simulation) VALUES($1,$2,$3)',[instance,party.id,JSON.stringify(room)]);
 await c.query('UPDATE mare_game.parties SET preparation=NULL WHERE id=$1',[party.id]);
}
async function rejoinPartyActivity(c:PoolClient,id:string,party:any,input:CharacterCommand){
 const active=await activeRoom(c,party.id),room=active?.simulation;
 if(!room||!['hunt','dungeon'].includes(room.kind))throw new AuthFault(409,'party_rejoin_unavailable');
 const member=(await presence(c,party.id)).find(m=>m.character_id===id);
 if(!member)throw new AuthFault(409,'party_member_missing');
 let record:any;
 if(room.kind==='dungeon'){
  const progress:any=await readDungeons(c,id,false);record=progress?.records[room.destination];
  if(record?.phase==='pending')throw new AuthFault(409,'party_dungeon_reward_pending');
  if(!room.mobs.some((m:any)=>m.alive))throw new AuthFault(409,'party_dungeon_finished');
  if(!record||record.phase!=='running'||record.ownerId!==id||record.spawnId!==room.mobs[0]?.id)throw new AuthFault(409,'party_rejoin_unavailable');
 }
 const attached=await readBattle(c,id);if(attached?.partyInstanceId===room.id&&(await readWorld(c,id))?.mapId===room.mapId)return;
 const {s,b,w}=await assertDestination(c,member,{kind:room.kind,destination:room.destination});
 if(b.partyInstanceId===room.id&&w.mapId===room.mapId)return;
 if(b.partyInstanceId)await detachPartyMap(c,id);
 if(room.kind==='dungeon'){
  const fighter=await readFighter(c,id,s);if(fighter.rulesetId!=='original-character-v1')throw new AuthFault(409,'original_inventory_required');
  // Reuse the admitted run. Calling dungeon.enter here would create a new run
  // and could accidentally grant eligibility to someone who missed the kill.
  const now=new Date().toISOString(),hero={...maps().maps['quest-dungeons'].spawn};
  E.enterDungeon(b,room.destination,record,fighter.stats,hero);
  await storeBattle(c,id,b,false);
  await storeWorld(c,id,{...w,mapId:'quest-dungeons',area:'quest-dungeons',position:hero,path:[],speed:0,direction:'front',serverNow:now,motionUntil:now});
 }else if(w.mapId!==room.mapId){
  await mutateWorld(c,id,{...input,action:'world.travel',payload:{islandId:room.destination}} as CharacterCommand,s);
 }
 const next=await readBattle(c,id);if(!next)throw new AuthFault(409,'battle_not_started');
 if(next.partyStartedAt!==room.startedAt){next.partyXpReceived=0;next.partyGoldReceived='0';next.partyStartedAt=room.startedAt;}
 const resumeAuto=room.kind==='hunt'?next.auto===true:true;
 next.partyInstanceId=room.id;next.mobs=room.mobs;E.cancel(next);next.auto=resumeAuto;await storeBattle(c,id,next,false);
 await c.query('UPDATE mare_game.character_battles SET tick_at=clock_timestamp(),control_epoch=$2 WHERE character_id=$1',[id,Number(member.epoch)]);
 if(room.suspended){delete room.suspended;await storeRoom(c,room);await c.query('UPDATE mare_game.party_instances SET tick_at=clock_timestamp() WHERE id=$1',[room.id]);}
}
/** Called only from the authenticated world command, under the party lock. */
export async function mutatePartyWorld(c:PoolClient,id:string,input:CharacterCommand,state:CharacterState){
 if(input.action!=='world.travel'&&input.action!=='world.return')return null;
 if(state.version>=Number.MAX_SAFE_INTEGER)throw new AuthFault(503,'state_version_exhausted');
 const partyId=await membership(c,id);if(!partyId)return null;
 const party=(await c.query('SELECT * FROM mare_game.parties WHERE id=$1',[partyId])).rows[0];
 if(!party||party.closed_at)return null;
 const b=await readBattle(c,id),active=await activeRoom(c,partyId);
 if(b?.dungeon&&b.dungeon.record?.phase!=='running')throw new AuthFault(409,'party_dungeon_reward_pending');
 const islandId=input.action==='world.travel'?input.payload.islandId:null;
 const destination=islandId?maps().destination(islandId):null;
 // Validate the requesting member before detaching anything. Transaction rollback
 // also covers every follower if a later authoritative travel check fails.
 if(input.action==='world.travel'&&(!destination||state.level<destination.minLevel))throw new AuthFault(destination?409:400,destination?'world_level_required':'world_destination_unknown');
 if(destination&&active?.simulation.kind==='hunt'&&active.simulation.destination===islandId){
  await rejoinPartyActivity(c,id,party,input);await c.query('UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=$1 AND state_version=$2',[id,state.version]);return readWorld(c,id);
 }
 const dungeonOccupied=active?.simulation.kind==='dungeon'&&(await c.query("SELECT 1 FROM mare_game.character_battles WHERE simulation->>'partyInstanceId'=$1 LIMIT 1",[active.id])).rowCount;
 if(destination&&E.hunt.get(destination.area)&&party.leader_id===id&&!dungeonOccupied){
  const roster=await presence(c,partyId),selected=[id],plan={kind:'hunt',destination:islandId};
  for(const m of roster)if(m.character_id!==id&&m.auto_follow&&m.connected){
   try{await assertDestination(c,m,plan);selected.push(m.character_id);}
   catch(error){if(!(error instanceof AuthFault)||!['party_member_unavailable','party_member_in_dungeon','party_destination_locked'].includes(error.code))throw error;}
  }
  await startPartyActivity(c,party,input,plan,roster,selected);return readWorld(c,id);
 }
 await detachPartyMap(c,id);
 const result=await mutateWorld(c,id,input,state);
 // A return to the port is personal. The party keeps its hunting room so all
 // members can leave temporarily and resume that exact encounter later.
 return result;
}
async function detach(c:PoolClient,id:string,_input:CharacterCommand){
 await leavePartyActivity(c,id);await c.query('DELETE FROM mare_game.party_members WHERE character_id=$1',[id]);
 await c.query('UPDATE mare_game.parties SET loot_member_id=NULL WHERE loot_member_id=$1',[id]);
}
export async function refreshPartyLeader(c:PoolClient,partyId:string,roster:any[],now=Date.now()){
 const group=(await c.query('SELECT leader_id FROM mare_game.parties WHERE id=$1',[partyId])).rows[0];
 const current=roster.find(m=>m.character_id===group?.leader_id);
 if(current&&!current.connected&&now-new Date(current.activity_seen).getTime()>P.policy.reconnectMs){
  const next=roster.find(m=>m.connected);if(next)await c.query('UPDATE mare_game.parties SET leader_id=$2,preparation=NULL WHERE id=$1',[partyId,next.character_id]);
 }
}
export async function mutateParty(c:PoolClient,id:string,input:CharacterCommand,_state:CharacterState){
 if(!await partyAvailable(c))throw new AuthFault(503,'party_unavailable');
 if(_state.version>=Number.MAX_SAFE_INTEGER)throw new AuthFault(503,'state_version_exhausted');
 const p:any=input.payload,partyId=await lockParty(c,id);const party=partyId?(await c.query('SELECT * FROM mare_game.parties WHERE id=$1',[partyId])).rows[0]:null;
 if(input.action==='party.create'){
  if(party)throw new AuthFault(409,'party_already_joined');
  const b=await readBattle(c,id);if(b?.prison||b?.dungeon)throw new AuthFault(409,'party_member_unavailable');
  const key=randomUUID();await c.query('INSERT INTO mare_game.parties(id,leader_id) VALUES($1,$2)',[key,id]);await c.query('INSERT INTO mare_game.party_members(character_id,party_id) VALUES($1,$2)',[id,key]);
 }else if(input.action==='party.respond'){
   if(party&&p.accept)throw new AuthFault(409,'party_already_joined');
  const invite=(await c.query('SELECT * FROM mare_game.party_invites WHERE id=$1 AND target_id=$2',[p.inviteId,id])).rows[0];if(!invite)throw new AuthFault(404,'party_invite_missing');
  await c.query('SELECT id FROM mare_game.parties WHERE id=$1 FOR UPDATE',[invite.party_id]);
  const fresh=(await c.query("SELECT * FROM mare_game.party_invites WHERE id=$1 AND status='pending' AND expires_at>clock_timestamp() FOR UPDATE",[invite.id])).rows[0];if(!fresh)throw new AuthFault(409,'party_invite_expired');
  if(p.accept){
   await assertSocialContactAllowed(c,invite.sender_id,id);
   if(party||await membership(c,id))throw new AuthFault(409,'party_already_joined');
   if(await chroniclesAvailable(c)&&(await c.query("SELECT 1 FROM mare_game.chronicles_encounters WHERE party_id=$1 AND status IN ('preparing','active')",[invite.party_id])).rowCount)throw new AuthFault(409,'chronicles_leave_required');
   const roster=await presence(c,invite.party_id),g=(await c.query('SELECT * FROM mare_game.parties WHERE id=$1',[invite.party_id])).rows[0];
   if(!g||g.closed_at||roster.length>=P.policy.capacity)throw new AuthFault(409,'party_full');
   if((await c.query('SELECT id FROM mare_game.party_instances WHERE party_id=$1 AND ended_at IS NULL',[g.id])).rowCount)throw new AuthFault(409,'party_activity_active');
   const b=await readBattle(c,id);if(b?.prison||b?.dungeon)throw new AuthFault(409,'party_member_unavailable');
   await c.query('INSERT INTO mare_game.party_members(character_id,party_id) VALUES($1,$2)',[id,g.id]);await c.query('UPDATE mare_game.parties SET preparation=NULL WHERE id=$1',[g.id]);
  }
  await c.query('UPDATE mare_game.party_invites SET status=$2 WHERE id=$1',[invite.id,p.accept?'accepted':'declined']);
 }else{
  if(!party)throw new AuthFault(409,'party_not_joined');
  const leader=party.leader_id===id,roster=await presence(c,party.id),active=(await c.query('SELECT id FROM mare_game.party_instances WHERE party_id=$1 AND ended_at IS NULL',[party.id])).rows[0];
  if(!['party.leave','party.ready','party.preferences','party.rejoin'].includes(input.action)&&!leader)throw new AuthFault(403,'party_leader_required');
  if(input.action==='party.configure'){
   const randomLoot=p.lootMemberId==='random';
   if(p.lootMemberId!=null&&!randomLoot&&!roster.some(m=>m.character_id===p.lootMemberId))throw new AuthFault(409,'party_member_missing');
   await c.query(`UPDATE mare_game.parties SET target_policy=COALESCE($2,target_policy),
     loot_member_id=CASE WHEN $3 THEN $4::uuid ELSE loot_member_id END,
     random_loot=CASE WHEN $3 THEN $5 ELSE random_loot END WHERE id=$1`,
     [party.id,p.targetPolicy??null,p.lootMemberId!==undefined,randomLoot?null:p.lootMemberId??null,randomLoot]);
  }else if(input.action==='party.member'){
   if(!roster.some(m=>m.character_id===p.memberId))throw new AuthFault(409,'party_member_missing');
   await c.query('UPDATE mare_game.party_members SET role=$3 WHERE party_id=$1 AND character_id=$2',[party.id,p.memberId,p.role]);
  }else if(input.action==='party.preferences'){
   await c.query('UPDATE mare_game.party_members SET auto_follow=$3 WHERE party_id=$1 AND character_id=$2',[party.id,id,p.autoFollow]);
   const plan=party.preparation;
   if(id!==party.leader_id&&plan?.expires>Date.now()&&plan.members.includes(id)){
    if(p.autoFollow){plan.ready[id]=true;(plan.autoReady??={})[id]=true;}
    else if(plan.autoReady?.[id]){plan.ready[id]=false;delete plan.autoReady[id];}
    await c.query('UPDATE mare_game.parties SET preparation=$2 WHERE id=$1',[party.id,JSON.stringify(plan)]);
   }
  }else if(input.action==='party.rejoin'){
   await rejoinPartyActivity(c,id,party,input);
  }else if(input.action==='party.invite'){
   if(active)throw new AuthFault(409,'party_activity_active');if(roster.length>=4)throw new AuthFault(409,'party_full');
   const target=(await c.query(`SELECT ch.id FROM mare_game.characters ch JOIN mare_game.character_control cc ON cc.character_id=ch.id JOIN mare_game.app_sessions s ON s.id=cc.session_id JOIN mare_game.accounts a ON a.id=ch.account_id WHERE ${p.targetId?'ch.id=$1':'lower(ch.name)=lower($1)'} AND cc.expires_at>clock_timestamp() AND s.revoked_at IS NULL AND s.kind='play' AND s.expires_at>clock_timestamp() AND s.idle_expires_at>clock_timestamp() AND s.provider_valid_until>clock_timestamp() AND s.account_epoch=a.auth_epoch ORDER BY ch.id LIMIT 2`,[p.targetId??p.name])).rows;
   if(target.length!==1)throw new AuthFault(404,'party_player_unavailable');const to=target[0].id;if(to===id)throw new AuthFault(409,'party_self_invite');if(await membership(c,to))throw new AuthFault(409,'party_already_joined');
   await assertSocialContactAllowed(c,id,to);
   if(p.targetId&&!await isSocialCharacterOnline(c,to))throw new AuthFault(404,'party_player_unavailable');
   const b=await readBattle(c,to);if(b?.prison||b?.dungeon)throw new AuthFault(409,'party_member_unavailable');
   await c.query("UPDATE mare_game.party_invites SET status='expired' WHERE party_id=$1 AND target_id=$2 AND expires_at<=clock_timestamp() AND status='pending'",[party.id,to]);
   await c.query("INSERT INTO mare_game.party_invites(id,party_id,sender_id,target_id,expires_at) VALUES($1,$2,$3,$4,clock_timestamp()+interval '60 seconds') ON CONFLICT(party_id,target_id) WHERE status='pending' DO NOTHING",[randomUUID(),party.id,id,to]);
  }else if(input.action==='party.leave'||input.action==='party.kick'){
   const target=input.action==='party.leave'?id:p.memberId,m=roster.find(x=>x.character_id===target);if(!m||input.action==='party.kick'&&target===id)throw new AuthFault(409,'party_member_missing');
   if(target!==id)await lockPeer(c,m);await detach(c,target,input);
   const rest=roster.filter(x=>x.character_id!==target);await c.query('UPDATE mare_game.parties SET preparation=NULL,leader_id=$2,closed_at=$3 WHERE id=$1',[party.id,target===party.leader_id?(rest.find(x=>x.connected)?.character_id??rest[0]?.character_id??id):party.leader_id,rest.length?null:new Date()]);
   if(!rest.length)await c.query('UPDATE mare_game.party_instances SET ended_at=clock_timestamp() WHERE party_id=$1 AND ended_at IS NULL',[party.id]);
  }else if(input.action==='party.promote'){
   if(!roster.some(x=>x.character_id===p.memberId&&x.connected))throw new AuthFault(409,'party_member_unavailable');await c.query('UPDATE mare_game.parties SET leader_id=$2,preparation=NULL WHERE id=$1',[party.id,p.memberId]);
  }else if(input.action==='party.prepare'){
   for(const m of roster)await assertDestination(c,m,p);
   const ready=Object.fromEntries(roster.map(m=>[m.character_id,m.character_id===id||m.auto_follow===true]));
   const autoReady=Object.fromEntries(roster.filter(m=>m.character_id!==id&&m.auto_follow===true).map(m=>[m.character_id,true]));
   await c.query('UPDATE mare_game.parties SET preparation=$2 WHERE id=$1',[party.id,JSON.stringify({...p,nonce:randomUUID(),expires:Date.now()+P.policy.preparationMs,members:roster.map(x=>x.character_id),ready,autoReady})]);
  }else if(input.action==='party.ready'||input.action==='party.start'){
   const plan=party.preparation;if(!plan||plan.nonce!==p.nonce||plan.expires<=Date.now())throw new AuthFault(409,'party_preparation_expired');
   if(input.action==='party.ready'){plan.ready[id]=p.ready;if(plan.autoReady)delete plan.autoReady[id];await c.query('UPDATE mare_game.parties SET preparation=$2 WHERE id=$1',[party.id,JSON.stringify(plan)]);}
   else{
    if(!P.canStart(plan,roster.map(x=>x.character_id),p.nonce))throw new AuthFault(409,'party_not_ready');
    await startPartyActivity(c,party,input,plan,roster);
   }
  }
 }
 await c.query('UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=$1',[id]);
}
export async function touchPartyPresence(c:PoolClient,id:string,sessionId?:string){
 if(!sessionId||!await partyAvailable(c))return;
 await c.query(`UPDATE mare_game.party_members m SET last_seen=clock_timestamp() WHERE m.character_id=$1 AND m.last_seen<clock_timestamp()-interval '2 seconds' AND EXISTS(SELECT 1 FROM mare_game.character_control cc JOIN mare_game.app_sessions s ON s.id=cc.session_id WHERE cc.character_id=$1 AND cc.session_id=$2 AND cc.expires_at>clock_timestamp() AND s.kind='play' AND s.revoked_at IS NULL AND s.expires_at>clock_timestamp() AND s.idle_expires_at>clock_timestamp() AND s.provider_valid_until>clock_timestamp() AND s.account_epoch=(SELECT auth_epoch FROM mare_game.accounts WHERE id=s.account_id))`,[id,sessionId]);
}
/** Map appearance and movement only; private state and derived stats stay in the full projection. */
export async function readPartyMotion(c:PoolClient,id:string,sessionId?:string,options:{readOnly?:boolean}={}){
 if(!await partyAvailable(c))return null;
 const group=await membership(c,id);if(!options.readOnly)await touchPartyPresence(c,id,sessionId);if(!group)return {group:null};
 const roster=await presence(c,group,true);if(!options.readOnly)await refreshPartyLeader(c,group,roster);
 const g=(await c.query('SELECT id,leader_id,preparation,target_policy,loot_member_id,random_loot FROM mare_game.parties WHERE id=$1',[group])).rows[0],members=[];
 const instance=await readPartyActivity(c,group);
 const ids=roster.map(m=>m.character_id),battles=await readBattleRows(c,ids),worlds=await readWorlds(c,ids),titles=await displayTitles(c,ids);
 for(const m of roster){
  const b=battles.get(m.character_id)?.simulation,w=worlds.get(m.character_id)??null;
  if(b?.chroniclesInstanceId&&b.chroniclesInstanceId!==battles.get(id)?.simulation.chroniclesInstanceId)continue;
  const attackPose=publicAttackPose(b,w,m.class_id);
  members.push({id:m.character_id,role:m.role??'dps',autoFollow:m.auto_follow===true,inActivity:!!instance&&b?.partyInstanceId===instance.id,displayTitle:titles.get(m.character_id),name:m.name,classId:m.class_id,factionId:m.faction_id,hp:Math.max(0,b?.hp??0),connected:m.connected===true,ready:g.preparation?.ready[m.character_id]===true,world:w,...publicOutfit(m.appearance,m.preferences,m.equipment,m.cosmetics??{}),attackPose,attackPoses:publicPartyAttackPoses(b,w,m.class_id),impacts:publicPartyImpacts(b,w),fruitVisual:publicFruitVisual(b,w),bariBarriers:publicBariBarriers(b,w),action:attackPose?'attack':'idle',instanceId:b?.chroniclesInstanceId??b?.partyInstanceId??null,fruitId:m.equipment?.akuma_no_mi?.fruitId??b?.fruit?.id??null,zoanTransformed:b?.fruit?.transformed===true,haki:b?.hakiRuntime?{active:b.hakiRuntime.active,eyeFX:b.hakiRuntime.eyeFX,dodgeFX:b.hakiRuntime.dodgeFX,kingFX:b.hakiRuntime.kingFX,kingOrigin:b.hakiRuntime.kingOrigin}:null});
 }
 return {group:{id:g.id,leaderId:g.leader_id,targetPolicy:g.target_policy??'varied',lootMemberId:g.random_loot?'random':g.loot_member_id??null,preparation:g.preparation?.expires>Date.now()?g.preparation:null,members,activity:instance}};
}
export async function readParty(c:PoolClient,id:string,sessionId?:string){
 if(!await partyAvailable(c))return null;
 const group=await membership(c,id);
 await touchPartyPresence(c,id,sessionId);
 const invites=(await c.query(`SELECT i.id,i.party_id,i.target_id,i.sender_id,i.expires_at,i.status,ch.name sender,t.name target,lead.name leader_name,(SELECT count(*)::int FROM mare_game.party_members WHERE party_id=i.party_id) members FROM mare_game.party_invites i JOIN mare_game.characters ch ON ch.id=i.sender_id JOIN mare_game.characters t ON t.id=i.target_id JOIN mare_game.parties party ON party.id=i.party_id JOIN mare_game.characters lead ON lead.id=party.leader_id WHERE (i.target_id=$1 OR i.sender_id=$1) AND i.expires_at>clock_timestamp()-interval '60 seconds' ORDER BY i.created_at DESC LIMIT 16`,[id])).rows.map(x=>({...x,status:x.status==='pending'&&new Date(x.expires_at).getTime()<Date.now()?'expired':x.status}));
 if(!group)return {group:null,invites};
 const roster=await presence(c,group);await refreshPartyLeader(c,group,roster);
 const g=(await c.query('SELECT id,leader_id,preparation,target_policy,loot_member_id,random_loot FROM mare_game.parties WHERE id=$1',[group])).rows[0],members=[];
 const instance=await readPartyActivity(c,group);
 const ids=roster.map(m=>m.character_id),inputs=await readCombatInputs(c,ids,true),battles=await readBattleRows(c,ids),worlds=await readWorlds(c,ids),titles=await displayTitles(c,ids);
 const identities=await readCrewIdentities(c,ids);
 const tiers=await readHierarchyTiers(c,ids);
 for(const m of roster){
  const input=inputs.get(m.character_id)!,{state}=input,b=battles.get(m.character_id)?.simulation,w=worlds.get(m.character_id)??null;
  const f=input.inventory?input.fighter(b):await readFighter(c,m.character_id,state);
  if(b?.chroniclesInstanceId&&b.chroniclesInstanceId!==battles.get(id)?.simulation.chroniclesInstanceId)continue;
  const attackPose=publicAttackPose(b,w,m.class_id);
  members.push({id:m.character_id,role:m.role??'dps',autoFollow:m.auto_follow===true,inActivity:!!instance&&b?.partyInstanceId===instance.id,displayTitle:titles.get(m.character_id),name:m.name,crewIdentity:identities.get(m.character_id)??null,classId:m.class_id,factionId:m.faction_id,hierarchyTier:tiers.get(m.character_id)??null,level:state.level,power:f.rulesetId==='original-character-v1'?f.stats.power:0,hp:Math.max(0,Math.min(b?.hp??f.maxHp,f.maxHp)),maxHp:f.maxHp,connected:m.connected===true,ready:g.preparation?.ready[m.character_id]===true,world:w,...publicOutfit(input.appearance,input.preferences,input.inventory?.equipment??null,input.cosmetics),attackPose,attackPoses:publicPartyAttackPoses(b,w,m.class_id),impacts:publicPartyImpacts(b,w),fruitVisual:publicFruitVisual(b,w),bariBarriers:publicBariBarriers(b,w),action:attackPose?'attack':'idle',instanceId:b?.chroniclesInstanceId??b?.partyInstanceId??null,fruitId:f.rulesetId==='original-character-v1'?f.fruitId:null,zoanTransformed:b?.fruit?.transformed===true,haki:b?.hakiRuntime?{active:b.hakiRuntime.active,eyeFX:b.hakiRuntime.eyeFX,dodgeFX:b.hakiRuntime.dodgeFX,kingFX:b.hakiRuntime.kingFX,kingOrigin:b.hakiRuntime.kingOrigin}:null});
 }
 return {group:{id:g.id,leaderId:g.leader_id,targetPolicy:g.target_policy??'varied',lootMemberId:g.random_loot?'random':g.loot_member_id??null,preparation:g.preparation?.expires>Date.now()?g.preparation:null,members,activity:instance},invites};
}
