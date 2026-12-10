import type {PoolClient} from 'pg';
import type {CharacterCommand,CharacterState,WorldSnapshot} from '@mare/shared';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {AuthFault} from '../auth/errors.js';
import {digest} from '../auth/vault.js';
import {getGameCatalog} from '../gameplay/catalog.js';
import {event,inventoryBatch,readOriginalInventory,reservedInventoryItems,writeInventory} from '../gameplay/inventory.js';
import {xpNeeded} from '../gameplay/character.js';
import {readBattle,readBattleRows,storeBattle} from './battle.js';
import {readWorld,readWorlds,storeWorld} from './world.js';
import {readCharacterState} from './state.js';
import {readCombatInputs,readCombatProjectionInputs} from './combat-inputs.js';
import {membership} from './party-store.js';
import {lockPeer,presence} from './party.js';
import {assertKingdomWarAllowed} from './kingdom-war.js';
import {assertGodValleyAllowed} from './god-valley.js';
import {assertColiseuAllowed} from './coliseu.js';
import {crewExpeditionAvailable} from './crew-expedition.js';
import {publicAttackPose,publicBariBarriers,publicFruitVisual,publicRecentAttackPoses,publicRecentImpacts,publicOutfit} from './peer-appearance.js';
import {displayTitles} from './display-titles.js';
import {readHierarchyTiers} from './hierarchy.js';
import {rewardBoosts} from './kairoseki.js';
import {territoryBenefits} from './kingdom-war-benefits.js';
import {chroniclesAvailable,chroniclesMembership,chroniclesRoom,chroniclesRoster,lockChronicles,touchChroniclesPresence} from './chronicles-store.js';
import {completeChroniclesEncounter} from './chronicles-rewards.js';
const require=createRequire(import.meta.url),R=require('../../../../chronicles-rules.cjs'),P=require('../../../../party-rules.cjs'),E=require('../../../../world-battle.cjs'),W=require('../../../../chronicles-world.js'),maps=require('../../../../world-catalog.cjs').load;
type Command=Extract<CharacterCommand,{action:'chronicles.execute'}>;
const combatActions=new Set(['chronicles.execute','state.sync','world.move','world.stop','battle.auto','battle.target','battle.skill',
 'profile.title','potions.use','fruit.cast','fruit.transform','fruit.move','haki.configure','haki.toggle','haki.cast','profile.preferences']);
const bump=async(c:PoolClient,id:string)=>{
 const result=await c.query('UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=$1 AND state_version<9007199254740991 RETURNING id',[id]);
 if(!result.rowCount)throw new AuthFault(503,'state_version_exhausted');
};
function definition(guardianId:string){
 const def=getGameCatalog().items.findIndex(item=>item.kind==='poneglyph'&&item.guardianId===guardianId);
 if(def<0)throw new AuthFault(503,'chronicles_catalog_unavailable');return def;
}
async function stone(c:PoolClient,id:string,guardianId:string){
 const inventory=await readOriginalInventory(c,id),reserved=await reservedInventoryItems(c,id),def=definition(guardianId);
 const item=inventory?.inventory.find(i=>i.def===def&&!i.locked&&!i.binding&&!i.boundToCharacter&&!reserved.has(i.id)&&inventoryBatch.quantity(i)>0);
 return {inventory,item};
}
/** The ordinary command pipeline owns the row lock before dispatching any intent. */
export function assertChroniclesAllowed(room:any,action:string){
 if(!room||/^(friend|contact|message|mail)\./.test(action))return;
 // Expedition entry checks membership itself; legacy overlaps must retain advance/leave.
 if(action==='crew.expedition')return;
 if(room.status==='preparing'){
  if(action.startsWith('party.')||['weeklyBoss.execute','godValley.execute','war.execute','coliseu.execute'].includes(action))throw new AuthFault(409,'chronicles_leave_required');
  return;
 }
 if(!combatActions.has(action))throw new AuthFault(409,'chronicles_leave_required');
 if(room.status!=='active'&&!['chronicles.execute','state.sync','profile.preferences'].includes(action))throw new AuthFault(409,'chronicles_encounter_finished');
}
async function participant(c:PoolClient,m:any,guardian:any,encounterId?:string,allowMissingStone=false){
 const id=m.character_id,state=await readCharacterState(c,id),b=await readBattle(c,id),w=await readWorld(c,id);
 const existing=await chroniclesMembership(c,id);
 if(!m.connected||!b||!w||b.hp<=0||b.partyInstanceId||b.weeklyBossInstanceId||b.godValleyInstanceId||b.prison||b.dungeon||w.mapId==='impel-down'||existing&&existing.encounter_id!==encounterId)
  throw new AuthFault(409,'chronicles_member_unavailable');
 // prepare/start call this while holding every peer lock, before consuming any key.
 if(await crewExpeditionAvailable(c)&&(await c.query("SELECT 1 FROM mare_game.crew_expedition_runs WHERE character_id=$1 AND status='active'",[id])).rowCount)
  throw new AuthFault(409,'chronicles_member_unavailable');
 await assertKingdomWarAllowed(c,id,'chronicles.execute');await assertGodValleyAllowed(c,id,'chronicles.execute');await assertColiseuAllowed(c,id,'chronicles.execute');
 const owned=await stone(c,id,guardian.id);
 if(!owned.inventory)throw new AuthFault(409,'original_inventory_required');
 if(!owned.item&&!allowMissingStone)throw new AuthFault(409,'chronicles_poneglyph_required');
 return {m,state,b,w,inventory:owned.inventory,item:owned.item};
}
async function preparationRoster(c:PoolClient,id:string,epoch:number){
 const partyId=await membership(c,id);
 if(partyId){
  const party=(await c.query('SELECT * FROM mare_game.parties WHERE id=$1 FOR UPDATE',[partyId])).rows[0];
  if(!party||party.closed_at||party.leader_id!==id)throw new AuthFault(409,'chronicles_leader_required');
  if((await c.query('SELECT 1 FROM mare_game.party_instances WHERE party_id=$1 AND ended_at IS NULL',[partyId])).rowCount)throw new AuthFault(409,'chronicles_member_unavailable');
  return {partyId,members:await presence(c,partyId)};
 }
 const actor=(await c.query('SELECT ch.account_id,cc.session_id FROM mare_game.characters ch JOIN mare_game.character_control cc ON cc.character_id=ch.id WHERE ch.id=$1',[id])).rows[0];
 return {partyId:null,members:[{...actor,character_id:id,epoch,connected:true}]};
}
async function cancelPreparation(c:PoolClient,row:any){
 await c.query("UPDATE mare_game.chronicles_encounters SET status='abandoned',ended_at=clock_timestamp() WHERE id=$1 AND status='preparing'",[row.id]);
 await c.query('UPDATE mare_game.chronicles_members SET returned_at=clock_timestamp() WHERE encounter_id=$1 AND returned_at IS NULL',[row.id]);
}

/** Leaving never changes the consumption ledger. Terminal receipts remain queryable in history. */
export async function leaveChronicles(c:PoolClient,id:string,at=new Date()){
 const member=await chroniclesMembership(c,id);if(!member)return;
 const row=await chroniclesRoom(c,member.encounter_id);if(!row)return;
 if(row.status==='preparing'){await cancelPreparation(c,row);await bump(c,id);return;}
 const b=await readBattle(c,id),rules=maps(),nav=rules.navigation('lobby');
 const world:WorldSnapshot={rulesetId:'original-world-v1',rulesHash:rules.rulesHash,mapId:'lobby',area:null,
  position:{...nav.map.spawn},path:[],speed:0,direction:'front',serverNow:at.toISOString(),motionUntil:at.toISOString()};
 if(b){
  delete b.chroniclesInstanceId;delete b.chroniclesFrozenUntil;delete b.chroniclesLastImpacts;
  E.cancel(b);E.resetHaki(b);b.area=null;b.mobs=[];b.talents=null;await storeBattle(c,id,b,false);
  await c.query('UPDATE mare_game.character_battles SET tick_at=$2 WHERE character_id=$1',[id,at]);
 }
 await storeWorld(c,id,world);
 await c.query(`UPDATE mare_game.chronicles_members SET returned_at=$3,
 departed_at=CASE WHEN $4='active' THEN $3 ELSE departed_at END,
 result=CASE WHEN $4='active' THEN COALESCE(result,'{"eligible":false,"xp":"0","berry":"0","drops":[],"reason":"left"}'::jsonb) ELSE result END
 WHERE encounter_id=$1 AND character_id=$2`,[row.id,id,at,row.status]);
 await bump(c,id);
 if(row.status==='active'&&!(await c.query('SELECT 1 FROM mare_game.chronicles_members WHERE encounter_id=$1 AND returned_at IS NULL',[row.id])).rowCount)
  await completeChroniclesEncounter(c,row,row.simulation,'abandoned',at);
}

export async function executeChronicles(c:PoolClient,id:string,input:Command,state:CharacterState){
 if(!await chroniclesAvailable(c))throw new AuthFault(503,'chronicles_unavailable');
 if(state.version>=Number.MAX_SAFE_INTEGER)throw new AuthFault(503,'state_version_exhausted');
 const p=input.payload;let row=await lockChronicles(c,id);const at=(await c.query('SELECT clock_timestamp() now')).rows[0].now as Date;
 if(p.op==='leave'||p.op==='return'){
  if(row&&p.op==='return'&&row.status==='active')throw new AuthFault(409,'chronicles_encounter_active');
  await leaveChronicles(c,id,at);return readChronicles(c,id);
 }
 if(p.op==='prepare'){
  if(row){
   if(row.guardian_id===p.guardianId&&(row.status==='active'||row.status==='preparing'&&row.expires_at>at))return readChronicles(c,id);
   if(row.status!=='preparing')throw new AuthFault(409,'chronicles_leave_required');
   await cancelPreparation(c,row);row=null;
  }
  const guardian=R.byId[p.guardianId];if(!guardian)throw new AuthFault(400,'chronicles_guardian_unknown');
  const roster=await preparationRoster(c,id,input.control.epoch);
  if(roster.members.length<1||roster.members.length>R.policy.maxPlayers)throw new AuthFault(409,'chronicles_party_size');
  if(roster.members.length===1&&state.level<guardian.level+R.policy.soloLevelAdvantage)throw new AuthFault(409,'chronicles_party_required');
  for(const member of roster.members.slice().sort((a:any,b:any)=>a.character_id.localeCompare(b.character_id)))await lockPeer(c,member);
  for(const member of roster.members)await participant(c,member,guardian,undefined,true);
  if(roster.partyId)await c.query('UPDATE mare_game.parties SET preparation=NULL WHERE id=$1',[roster.partyId]);
  const encounterId=randomUUID(),nonce=randomUUID();
  await c.query(`INSERT INTO mare_game.chronicles_encounters(id,guardian_id,party_id,leader_id,nonce,expires_at)
   VALUES($1,$2,$3,$4,$5,$6)`,[encounterId,p.guardianId,roster.partyId,id,nonce,new Date(at.getTime()+P.policy.preparationMs)]);
  for(const member of roster.members)await c.query('INSERT INTO mare_game.chronicles_members(encounter_id,character_id,control_epoch) VALUES($1,$2,$3)',[encounterId,member.character_id,member.epoch]);
  await bump(c,id);return readChronicles(c,id);
 }
 if(!row)throw new AuthFault(404,'chronicles_preparation_missing');
 if(row.nonce!==p.nonce)throw new AuthFault(409,'chronicles_preparation_changed');
 if(row.status==='active'&&p.op==='start')return readChronicles(c,id);
 if(row.status!=='preparing'||row.expires_at<=at)throw new AuthFault(409,'chronicles_preparation_expired');
 const guardian=R.byId[row.guardian_id];
 if(p.op==='ready'){
  if(p.ready){const roster=await chroniclesRoster(c,row.id),member=roster.find(m=>m.character_id===id);await participant(c,member,guardian,row.id);}
  await c.query('UPDATE mare_game.chronicles_members SET ready=$3,last_seen=$4 WHERE encounter_id=$1 AND character_id=$2 AND returned_at IS NULL',[row.id,id,p.ready,at]);
  await bump(c,id);return readChronicles(c,id);
 }
 if(row.leader_id!==id)throw new AuthFault(409,'chronicles_leader_required');
 const current=await preparationRoster(c,id,input.control.epoch),members=await chroniclesRoster(c,row.id);
 if(current.partyId!==row.party_id||current.members.map((m:any)=>m.character_id).sort().join()!==members.map(m=>m.character_id).sort().join())throw new AuthFault(409,'chronicles_preparation_changed');
 if(!members.every(m=>m.ready))throw new AuthFault(409,'chronicles_members_not_ready');
 if(members.length===1&&state.level<guardian.level+R.policy.soloLevelAdvantage)throw new AuthFault(409,'chronicles_party_required');
 for(const member of members)await lockPeer(c,member);
 // Refresh leases after taking all peer locks, then validate every stack before any mutation.
 const locked=await chroniclesRoster(c,row.id),admitted=[];
 for(const member of locked)admitted.push(await participant(c,member,guardian,row.id));
 const room=R.createRoom(row.guardian_id,row.id,admitted.length,at.getTime()),nav=maps().navigation(W.MAP_ID);
 if(!room?.mobs?.length||!nav.walkable(W.guardianSpawn.x,W.guardianSpawn.y))throw new AuthFault(503,'chronicles_map_unavailable');
 for(let index=0;index<admitted.length;index++){
  const a=admitted[index]!,spawn=W.partySpawns[index];
  if(!spawn||!nav.walkable(spawn.x,spawn.y))throw new AuthFault(503,'chronicles_map_unavailable');
  const before=a.inventory,after=structuredClone(before),remaining=inventoryBatch.consume(after.inventory,a.item!.id,1);
  if(!remaining)throw new AuthFault(409,'chronicles_poneglyph_required');after.inventory=remaining;
  const requestId=a.m.character_id===id?input.requestId:randomUUID();
  await writeInventory(c,a.m.character_id,after);
  await event(c,a.m.character_id,requestId,a.state.version,'chronicles.consume',before,after,BigInt(a.state.gold),0n,{encounterId:row.id,guardianId:row.guardian_id,itemId:a.item!.id,quantity:1});
  await c.query('UPDATE mare_game.chronicles_members SET consumed_at=$3,consumed_item_id=$4,return_world=$5::jsonb,control_epoch=$6,last_seen=$3 WHERE encounter_id=$1 AND character_id=$2 AND consumed_at IS NULL',
   [row.id,a.m.character_id,at,a.item!.id,JSON.stringify(a.w),a.m.epoch]);
  E.cancel(a.b);E.resetHaki(a.b);a.b.talents=null;a.b.area=W.MAP_ID;a.b.chroniclesInstanceId=row.id;a.b.mobs=room.mobs;a.b.auto=true;
  await storeBattle(c,a.m.character_id,a.b,false);
  await storeWorld(c,a.m.character_id,{...a.w,mapId:W.MAP_ID,area:W.MAP_ID,position:{...spawn},path:[],speed:0,direction:'back',serverNow:at.toISOString(),motionUntil:at.toISOString()});
  await c.query('UPDATE mare_game.character_battles SET tick_at=$2,control_epoch=$3 WHERE character_id=$1',[a.m.character_id,at,a.m.epoch]);
  await bump(c,a.m.character_id);
  if(a.m.character_id!==id){const afterState=await readCharacterState(c,a.m.character_id);await c.query('INSERT INTO mare_game.character_commands(character_id,request_id,request_hash,result) VALUES($1,$2,$3,$4::jsonb)',
   [a.m.character_id,requestId,digest('server-chronicles-start:'+row.id),JSON.stringify({requestId,action:'battle.reward',state:afterState})]);}
 }
 await c.query("UPDATE mare_game.chronicles_encounters SET status='active',started_at=$2,tick_at=$2,simulation=$3::jsonb WHERE id=$1 AND status='preparing'",[row.id,at,JSON.stringify(room)]);
 return readChronicles(c,id);
}

export async function readChronicles(c:PoolClient,id:string,sessionId?:string,options:{readOnly?:boolean}={}){
 const at=(await c.query('SELECT clock_timestamp() now')).rows[0].now as Date;
 const catalog=R.guardians.map((guardian:any)=>({id:guardian.id,name:guardian.name,title:guardian.title,regionId:guardian.regionId,level:guardian.level,materialDef:guardian.materialDef,fragmentDef:guardian.fragmentDef,...R.rewards(guardian.id,xpNeeded),poneglyphDef:definition(guardian.id),poneglyphChance:R.policy.poneglyphDropChance,materialChance:R.policy.materialDropChance,fragmentChance:R.policy.weaponFragmentDropChance}));
 if(!await chroniclesAvailable(c))return {catalog,encounter:null,peers:[],serverNow:at.toISOString()};
 if(sessionId&&!options.readOnly)await touchChroniclesPresence(c,id,sessionId);
 const owner=await chroniclesMembership(c,id),row=owner?await chroniclesRoom(c,owner.encounter_id):null;
 const boosts=await rewardBoosts(c,id),territory=(await territoryBenefits(c,[id])).get(id);
 const effectivePoneglyphChance=Math.min(1,.001*(boosts.drop?2:1)*(1+(territory?.drop??0)));
 for(const card of catalog)card.effectivePoneglyphChance=effectivePoneglyphChance;
 if(!row)return {catalog,encounter:null,peers:[],serverNow:at.toISOString()};
 const roster=await chroniclesRoster(c,row.id),members=[];
 for(const member of roster){const hasPoneglyph=row.status==='preparing'?!!(await stone(c,member.character_id,row.guardian_id)).item:!!member.consumed_at;members.push({id:member.character_id,name:member.name,level:member.level,ready:member.ready,
  connected:member.connected,hasPoneglyph,consumed:!!member.consumed_at,left:!!member.departed_at});}
 const peers:any[]=[],active=roster.filter(m=>m.connected&&!m.returned_at),ids=active.map(m=>m.character_id);
 if(row.status!=='preparing'&&ids.length){
  const inputs=await (options.readOnly?readCombatProjectionInputs:readCombatInputs)(c,ids,true),worlds=await readWorlds(c,ids,at),battles=await readBattleRows(c,ids),titles=await displayTitles(c,ids),tiers=await readHierarchyTiers(c,ids);
  for(const member of active){
   const input=inputs.get(member.character_id),b=battles.get(member.character_id)?.simulation,w=worlds.get(member.character_id);
   if(!input||!b||!w||b.chroniclesInstanceId!==row.id)continue;
   const f=input.fighter(b),attackPose=publicAttackPose(b,w,member.class_id);
   peers.push({id:member.character_id,displayTitle:titles.get(member.character_id),name:member.name,classId:member.class_id,factionId:member.faction_id,
    hierarchyTier:tiers.get(member.character_id)??null,level:member.level,hp:Math.max(0,b.hp),maxHp:f.maxHp,connected:true,world:w,instanceId:row.id,
    ...publicOutfit(input.appearance,input.preferences,input.inventory?.equipment??null,input.cosmetics),attackPose,attackPoses:publicRecentAttackPoses(b,w,member.class_id),
    impacts:publicRecentImpacts(b,w),fruitVisual:publicFruitVisual(b,w),bariBarriers:publicBariBarriers(b,w),action:attackPose?'attack':'idle',
    fruitId:f.rulesetId==='original-character-v1'?f.fruitId:null,zoanTransformed:b.fruit?.transformed===true,
    haki:b.hakiRuntime?{active:b.hakiRuntime.active,eyeFX:b.hakiRuntime.eyeFX,dodgeFX:b.hakiRuntime.dodgeFX,kingFX:b.hakiRuntime.kingFX,kingOrigin:b.hakiRuntime.kingOrigin}:null});
  }
 }
 return {catalog,encounter:{id:row.id,guardianId:row.guardian_id,status:row.status,nonce:row.nonce,leaderId:row.leader_id,
  expiresAt:row.expires_at.toISOString(),startedAt:row.started_at?.toISOString()??null,endedAt:row.ended_at?.toISOString()??null,members,
  rewards:owner.result??null,durationMs:row.started_at?Math.max(0,(row.ended_at??at).getTime()-row.started_at.getTime()):0,
  timeMs:row.started_at?Math.max(0,(row.ended_at??at).getTime()-row.started_at.getTime()):0},peers,serverNow:at.toISOString()};
}
