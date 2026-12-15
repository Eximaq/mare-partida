import type {Pool,PoolClient} from 'pg';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import type {CharacterState,OriginalItemInstance,WorldSnapshot} from '@mare/shared';
import {AuthFault} from '../auth/errors.js';
import {getGameCatalog} from '../gameplay/catalog.js';
import {sendOfficialMail} from './mail.js';
import {readBattle,readBattleRows,storeBattle} from './battle.js';
import {readWorld,storeWorld} from './world.js';
import {weeklyInputs} from './weekly-boss.js';
import {publicAttackPose,publicPartyAttackPoses,publicRecentImpacts,publicFruitVisual,publicOutfit} from './peer-appearance.js';
import {displayTitles} from './display-titles.js';
import {readHierarchyTiers} from './hierarchy.js';
import {readEventWindow} from './extra-event-window.js';
import {activitySeenSql} from './activity-presence.js';
import {partition,type SimulationPartition} from '../simulation-partition.js';

const require=createRequire(import.meta.url);
const R=require('../../../../god-valley-war-rules.cjs');
const C=require('../../../../god-valley-war-combat.cjs');
const E=require('../../../../world-battle.cjs');
const projectileVisuals=require('../../../../projectile-visuals.cjs');
const H=require('../../../../haki-system.js');
const maps=require('../../../../world-catalog.cjs').load;
const factions=['pirate','marine','revolutionary','government'];
const mapId='good-valley';
const supported=new WeakSet<PoolClient>();
type Intent={action:string;payload:any;requestId:string;control?:{epoch:number;token:string}};
type EventRow={id:string;edition_id:string;room_index:number;state:any;tick_at:Date};

export async function godValleyAvailable(c:PoolClient){
 if(supported.has(c))return true;
 const present=!!(await c.query("SELECT to_regclass('mare_game.god_valley_events') present")).rows[0].present;
 if(present)supported.add(c);
 return present;
}
async function clock(c:PoolClient):Promise<Date>{return (await c.query('SELECT clock_timestamp() now')).rows[0].now;}
async function bump(c:PoolClient,id:string){
 const result=await c.query('UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=$1 AND state_version<9007199254740991',[id]);
 if(!result.rowCount)throw new AuthFault(503,'state_version_exhausted');
}
async function edition(c:PoolClient,eventId:string,lock=false):Promise<EventRow|null>{
 return (await c.query('SELECT id,edition_id,room_index,state,tick_at FROM mare_game.god_valley_events WHERE id=$1'+(lock?' FOR UPDATE':''),[eventId])).rows[0]??null;
}
async function myEdition(c:PoolClient,id:string):Promise<EventRow|null>{
 return (await c.query(`SELECT e.id,e.edition_id,e.room_index,e.state,e.tick_at FROM mare_game.god_valley_members m
  JOIN mare_game.god_valley_events e ON e.id=m.event_id WHERE m.character_id=$1 AND m.left_at IS NULL
  AND e.state->>'phase' IN ('registration','active') ORDER BY e.id DESC LIMIT 1`,[id])).rows[0]??null;
}
async function lockEdition(c:PoolClient,editionId:string){
 await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,438099))',[editionId]);
}
function newRoom(times:any,index:number){
 const id=times.id+':room:'+index;
 return {...R.create({...times,id,editionId:times.id,roomIndex:index}),registeredCount:0};
}
/** Called under the daily allocation lock, never from the combat worker. */
async function registrationRoom(c:PoolClient,times:any,factionId:string):Promise<EventRow>{
 const open=(await c.query(`SELECT e.id,e.edition_id,e.room_index,e.state,e.tick_at FROM mare_game.god_valley_events e
  WHERE e.edition_id=$1 AND e.state->>'phase'='registration' AND COALESCE((e.state->>'registeredCount')::int,0)<$2
  ORDER BY ((SELECT count(*) FROM mare_game.god_valley_members m WHERE m.event_id=e.id AND m.faction_id=$3 AND m.left_at IS NULL)<$4) DESC,
   e.room_index LIMIT 1`,[times.id,R.policy.capacityTotal,factionId,R.policy.capacityPerFaction])).rows[0];
 // If all incomplete rooms have this faction full, return the first one so
 // registration reports a full faction instead of opening a premature room.
 if(open)return open;
 const index=(await c.query('SELECT COALESCE(max(room_index),0)+1 AS next FROM mare_game.god_valley_events WHERE edition_id=$1',[times.id])).rows[0].next;
 const room=newRoom(times,index);
 return (await c.query('INSERT INTO mare_game.god_valley_events(id,edition_id,room_index,state) VALUES($1,$2,$3,$4) RETURNING *',[room.id,times.id,index,JSON.stringify(room)])).rows[0];
}
async function save(c:PoolClient,room:any,now:Date){
 // Input cannot postpone a due combat tick without advancing the shared room.
 await c.query('UPDATE mare_game.god_valley_events SET state=$2,tick_at=$3,updated_at=$4 WHERE id=$1',[room.id,JSON.stringify(room),new Date(room.tick??now.getTime()),now]);
}

/** Session/account authorization precedes this lock; acquire it before the
 * command's character lock. Every member then shares one combat boundary. */
export async function lockGodValley(c:PoolClient,id:string,input?:{action:string;payload?:any}){
 if(!await godValleyAvailable(c))return null;
 const current=await myEdition(c,id);let eventId=current?.id;
 if(input?.action==='godValley.execute'&&input.payload?.op==='register'){
  const now=await clock(c),times=(await readEventWindow(c,'god-valley',now.getTime()));
  if(now.getTime()>=times.registrationOpensAt&&now.getTime()<times.startsAt){
   await lockEdition(c,times.id);
   if(!eventId){
    const factionId=(await c.query('SELECT faction_id FROM mare_game.characters WHERE id=$1',[id])).rows[0]?.faction_id;
    if(!factions.includes(factionId))throw new AuthFault(409,'god_valley_faction_required');
    eventId=(await registrationRoom(c,times,factionId)).id;
   }
  }
 }else if(current?.state.phase==='registration'&&input?.action==='godValley.execute'&&['unregister','leave'].includes(input.payload?.op)){
  await lockEdition(c,current.edition_id);
 }
 if(eventId)await c.query('SELECT id FROM mare_game.god_valley_events WHERE id=$1 FOR UPDATE',[eventId]);
 return eventId??null;
}

export async function touchGodValleyPresence(c:PoolClient,id:string,sessionId?:string){
 if(!sessionId||!await godValleyAvailable(c))return;
 await c.query(`UPDATE mare_game.god_valley_members m SET last_seen=clock_timestamp()
  WHERE m.character_id=$1 AND m.left_at IS NULL AND m.last_seen<clock_timestamp()-interval '2 seconds'
  AND EXISTS(SELECT 1 FROM mare_game.god_valley_events e WHERE e.id=m.event_id AND e.state->>'phase' IN ('registration','active'))
  AND EXISTS(SELECT 1 FROM mare_game.character_control cc JOIN mare_game.app_sessions s ON s.id=cc.session_id
   JOIN mare_game.accounts a ON a.id=s.account_id WHERE cc.character_id=$1 AND cc.session_id=$2
   AND cc.expires_at>clock_timestamp() AND s.kind='play' AND s.revoked_at IS NULL
   AND s.expires_at>clock_timestamp() AND s.idle_expires_at>clock_timestamp()
   AND s.provider_valid_until>clock_timestamp() AND s.account_epoch=a.auth_epoch)`,[id,sessionId]);
}
async function roster(c:PoolClient,eventId:string){
 return (await c.query(`SELECT m.*,ch.name,ch.class_id,ch.faction_id AS current_faction_id,p.level,profile.preferences,title.title_id,
  cc.epoch,cc.session_id,${activitySeenSql} AS activity_seen,
  ((${activitySeenSql})>clock_timestamp()-interval '10 seconds' AND cc.expires_at>clock_timestamp()
   AND s.kind='play' AND s.revoked_at IS NULL AND s.expires_at>clock_timestamp()
   AND s.idle_expires_at>clock_timestamp() AND s.provider_valid_until>clock_timestamp()
   AND s.account_epoch=a.auth_epoch) AS connected,
  (w.map_id='lobby' AND b.simulation IS NOT NULL AND COALESCE((b.simulation->>'hp')::float8,0)>0
   AND NOT (b.simulation ?| array['chroniclesInstanceId','weeklyBossInstanceId','partyInstanceId','prison','dungeon','godValleyInstanceId'])) AS available
  FROM mare_game.god_valley_members m JOIN mare_game.characters ch ON ch.id=m.character_id
  JOIN mare_game.accounts a ON a.id=ch.account_id JOIN mare_game.character_progression p ON p.character_id=ch.id
  LEFT JOIN mare_game.character_profile profile ON profile.character_id=ch.id
  LEFT JOIN mare_game.character_display_titles title ON title.character_id=ch.id
  LEFT JOIN mare_game.character_control cc ON cc.character_id=ch.id LEFT JOIN mare_game.app_sessions s ON s.id=cc.session_id
  LEFT JOIN mare_game.character_world w ON w.character_id=ch.id LEFT JOIN mare_game.character_battles b ON b.character_id=ch.id
  WHERE m.event_id=$1 ORDER BY m.registered_at,m.character_id`,[eventId])).rows;
}

/** Batch the session -> account -> character order. Bounded row-lock waiting
 * lets snapshot readers finish instead of requiring all participant accounts
 * to be idle simultaneously. Commands waiting for the room trigger retry. */
async function lockMembers(c:PoolClient,members:any[],options:{transition?:boolean;lockAuth?:boolean}={}){
 const sessions=[...new Set(members.map(m=>m.session_id).filter(Boolean))].sort();
 const accounts=[...new Set(members.map(m=>m.account_id))].sort();
 const ids=members.map(m=>m.character_id).sort();
 // Full-state readers legitimately hold authorization locks for more than a
 // combat tick. Only start/settle may wait longer for their member batch;
 // keep this below PostgreSQL's ordinary 1 s deadlock probe so the worker
 // yields to a command waiting on this room instead of extending the cycle.
 if(options.transition)await c.query("SET LOCAL lock_timeout='750ms'");
 // Command catch-up already owns its caller's authorization and the room.
 // A peer may own its session while awaiting that room: never wait backwards
 // for peer authorization here. Roster validity and character locks still apply.
 if(options.lockAuth!==false){
  const wait=options.transition?'':' NOWAIT';
  if(sessions.length&&(await c.query('SELECT id FROM mare_game.app_sessions WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE'+wait,[sessions])).rowCount!==sessions.length)throw new AuthFault(409,'party_member_busy');
  if(accounts.length&&(await c.query('SELECT id FROM mare_game.accounts WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE'+wait,[accounts])).rowCount!==accounts.length)throw new AuthFault(409,'party_member_busy');
 }
 if(ids.length){
  // A committing reader can release its authorization rows before PostgreSQL
  // finishes releasing its transaction advisory locks. Transitions must queue
  // for that final cleanup under the same bound instead of abandoning the room.
  if(options.transition)await c.query('SELECT pg_advisory_xact_lock(hashtextextended(id,1296126533)) FROM (SELECT unnest($1::text[]) id ORDER BY id) members',[ids]);
  else if(!(await c.query('SELECT bool_and(pg_try_advisory_xact_lock(hashtextextended(id,1296126533))) locked FROM (SELECT unnest($1::text[]) id ORDER BY id) members',[ids])).rows[0].locked)throw new AuthFault(409,'party_member_busy');
 }
 // A failed acquisition aborts the transaction and tickGodValley rolls it
 // back. On success restore the ordinary bound before simulation or writes.
 if(options.transition)await c.query("SET LOCAL lock_timeout='100ms'");
}

export async function assertGodValleyAllowed(c:PoolClient,id:string,action:string){
 if(!await godValleyAvailable(c))return null;
 const row=await myEdition(c,id);if(!row)return null;
 if(['profile.change-faction','profile.change-class'].includes(action))throw new AuthFault(409,'god_valley_registration_locked');
 if(row.state.phase!=='active')return null;
 const allowed=new Set(['state.sync','godValley.execute','world.move','world.stop','battle.auto','battle.target','battle.skill',
  'fruit.cast','fruit.transform','fruit.move','haki.toggle','haki.cast','profile.title','profile.preferences']);
 if(allowed.has(action)||/^(friend|contact|message|mail)\./.test(action))return row.id;
 throw new AuthFault(409,'god_valley_leave_required');
}

async function register(c:PoolClient,id:string,state:CharacterState,now:Date){
 const times=(await readEventWindow(c,'god-valley',now.getTime()));
 if(now.getTime()<times.registrationOpensAt||now.getTime()>=times.startsAt)throw new AuthFault(409,'god_valley_registration_closed');
 await lockEdition(c,times.id);
 const existing=await myEdition(c,id);
 if(existing&&existing.edition_id!==times.id)throw new AuthFault(409,'god_valley_already_registered');
 const who=(await c.query('SELECT account_id,faction_id,name,class_id FROM mare_game.characters WHERE id=$1',[id])).rows[0];
 if(!who||!factions.includes(who.faction_id))throw new AuthFault(409,'god_valley_faction_required');
 const duplicate=(await c.query('SELECT character_id,left_at FROM mare_game.god_valley_members WHERE edition_id=$1 AND account_id=$2',[times.id,who.account_id])).rows[0];
 if(duplicate){if(duplicate.character_id===id&&!duplicate.left_at&&existing?.state.phase==='registration')return;throw new AuthFault(409,'god_valley_already_registered');}
 const selected=await registrationRoom(c,times,who.faction_id),event=await edition(c,selected.id,true),room=event!.state;
 if(room.phase!=='registration')throw new AuthFault(409,'god_valley_registration_closed');
 const b=await readBattle(c,id),w=await readWorld(c,id,now);
 if(!b||!w||w.mapId!=='lobby'||b.hp<=0||b.weeklyBossInstanceId||b.chroniclesInstanceId||b.partyInstanceId||b.prison||b.dungeon||b.godValleyInstanceId)throw new AuthFault(409,'god_valley_lobby_required');
 const count=(await c.query('SELECT count(*)::int n FROM mare_game.god_valley_members WHERE event_id=$1 AND faction_id=$2 AND left_at IS NULL',[room.id,who.faction_id])).rows[0].n;
 if(count>=R.policy.capacityPerFaction)throw new AuthFault(409,'god_valley_faction_full');
 await c.query('INSERT INTO mare_game.god_valley_members(event_id,edition_id,character_id,account_id,faction_id) VALUES($1,$2,$3,$4,$5)',[room.id,times.id,id,who.account_id,who.faction_id]);
 room.participants??={};room.participants[id]={id,accountId:who.account_id,factionId:who.faction_id,name:who.name,classId:who.class_id,level:state.level,registeredAt:now.getTime()};
 room.registeredCount=Object.keys(room.participants).length;
 await save(c,room,now);await bump(c,id);
}
async function unregister(c:PoolClient,id:string,now:Date){
 const found=await myEdition(c,id);if(!found)throw new AuthFault(409,'god_valley_not_registered');
 await lockEdition(c,found.edition_id);
 const event=await edition(c,found.id,true),room=event!.state;
 if(room.phase!=='registration'||now.getTime()>=room.startsAt)throw new AuthFault(409,'god_valley_registration_closed');
 delete room.participants[id];
 room.registeredCount=Object.keys(room.participants).length;
 await c.query('DELETE FROM mare_game.god_valley_members WHERE event_id=$1 AND character_id=$2',[room.id,id]);
 await save(c,room,now);await bump(c,id);
}
async function buy(c:PoolClient,id:string,input:Intent,now:Date){
 const branch=input.payload.branch;
 if(!['observation','armament'].includes(branch))throw new AuthFault(400,'invalid_request');
 const previous=(await c.query('SELECT branch FROM mare_game.god_valley_purchases WHERE character_id=$1 AND request_id=$2',[id,input.requestId])).rows[0];
 if(previous){if(previous.branch!==branch)throw new AuthFault(409,'idempotency_conflict');return;}
 const catalog=getGameCatalog().items,def=catalog.findIndex(item=>item.kind==='haki-fragment'&&item.branch===branch);
 if(def<0)throw new AuthFault(503,'god_valley_shop_unavailable');
 await c.query('INSERT INTO mare_game.god_valley_wallets(character_id) VALUES($1) ON CONFLICT DO NOTHING',[id]);
 const paid=await c.query('UPDATE mare_game.god_valley_wallets SET balance=balance-30,updated_at=$2 WHERE character_id=$1 AND balance>=30 RETURNING balance',[id,now]);
 if(!paid.rowCount)throw new AuthFault(409,'god_valley_insufficient_coins');
 const mailId=await sendOfficialMail(c,id,{source:'event',sourceId:'god-valley-shop:'+input.requestId,rewardId:'god-valley-shop',
  title:'Loja da Facção',message:'Compra de um Fragmento de Haki por 30 Moedas da Facção.',
  makeAttachments:()=>[{id:randomUUID(),def,rarity:catalog[def]!.rarity as OriginalItemInstance['rarity'],level:1,plus:0,qty:1,locked:false,obtainedAt:now.getTime(),origin:'God Valley · Loja da Facção'}]});
 await c.query('INSERT INTO mare_game.god_valley_purchases(character_id,request_id,branch,cost,mail_id) VALUES($1,$2,$3,30,$4)',[id,input.requestId,branch,mailId]);
 await bump(c,id);
}

function worldFor(actor:any,now:Date,_stats:any,room:any):WorldSnapshot{
 const rule=maps(),motion=C.motion(room,actor.id),position={x:actor.hero.x,y:actor.hero.y,direction:actor.hero.direction??'front'},at=now.getTime();
 rule.navigation(mapId).follow(position,motion.path,motion.speed,Math.max(0,Math.min(at,motion.until)-(room.tick??at))/1000);
 if(at>=motion.until)motion.path.length=0;
 return {rulesetId:'original-world-v1',rulesHash:rule.rulesHash,mapId,area:null,
  position:{x:position.x,y:position.y},path:motion.path,speed:motion.speed,
  direction:position.direction,serverNow:now.toISOString(),motionUntil:new Date(motion.until).toISOString()};
}
function projectedBattle(actor:any,room:any){
 const b=structuredClone(actor.battle);b.mobs=[];b.godValleyInstanceId=room.id;b.area=mapId;
 return b;
}
async function projectActors(c:PoolClient,room:any,now:Date,onlyId?:string){
 const actors=Object.values(room.actors??{}).filter((a:any)=>!a.withdrawn&&(!onlyId||a.id===onlyId)) as any[];
 if(!actors.length)return;
 const rows=actors.map(a=>{
  const stats=C.combatStats(a,room.tick??now.getTime());
  return {id:a.id,battle:projectedBattle(a,room),world:worldFor(a,now,stats,room)};
 });
 // Projections are written in two batches; the room row is the canonical
 // combat lock and every participant command acquires it before character locks.
 await c.query(`UPDATE mare_game.character_battles b SET simulation=v.battle,tick_at=$2
  FROM jsonb_to_recordset($1::jsonb) AS v(id uuid,battle jsonb,world jsonb) WHERE b.character_id=v.id`,[JSON.stringify(rows),now]);
 await c.query(`UPDATE mare_game.character_world w SET rules_hash=v.world->>'rulesHash',map_id='good-valley',area=NULL,
  x=(v.world#>>'{position,x}')::float8,y=(v.world#>>'{position,y}')::float8,path=COALESCE(v.world->'path','[]'),
  speed=COALESCE((v.world->>'speed')::float8,0),direction=v.world->>'direction',started_at=$2,motion_until=(v.world->>'motionUntil')::timestamptz
  FROM jsonb_to_recordset($1::jsonb) AS v(id uuid,battle jsonb,world jsonb) WHERE w.character_id=v.id`,[JSON.stringify(rows),now]);
}
async function returnLobby(c:PoolClient,id:string,actor:any,now:Date){
 const rule=maps(),nav=rule.navigation('lobby');
 let b=await readBattle(c,id);
 if(b){
  E.cancel(b);E.resetHaki(b);delete b.godValleyInstanceId;b.area=null;b.mobs=[];b.respawn=0;b.talents=null;
  // A war uses its own combat resources; leaving cannot refill the real inventory.
  if(actor?.returnBattle){const haki=actor.battle?.haki??b.haki;b=structuredClone(actor.returnBattle);if(haki)b.haki=structuredClone(haki);E.cancel(b);E.resetHaki(b);b.area=null;b.mobs=[];delete b.godValleyInstanceId;}
  await storeBattle(c,id,b,false);
 }
 await storeWorld(c,id,{rulesetId:'original-world-v1',rulesHash:rule.rulesHash,mapId:'lobby',area:null,position:{...nav.map.spawn},path:[],speed:0,direction:'front',serverNow:now.toISOString(),motionUntil:now.toISOString()});
 await bump(c,id);
}
async function leave(c:PoolClient,id:string,now:Date){
 const found=await myEdition(c,id);if(!found)throw new AuthFault(409,'god_valley_not_registered');
 const event=await edition(c,found.id,true),room=event!.state;
 if(room.phase==='registration')return unregister(c,id,now);
 const actor=room.actors?.[id];if(!actor)throw new AuthFault(409,'god_valley_not_registered');
 actor.withdrawn=true;actor.leftAt=now.getTime();actor.connected=false;actor.battle.hp=0;actor.hp=0;
 if(room.participants?.[id])room.participants[id].withdrawn=true;
 await c.query('UPDATE mare_game.god_valley_members SET left_at=$3 WHERE event_id=$1 AND character_id=$2',[room.id,id,now]);
 await returnLobby(c,id,actor,now);await save(c,room,now);
}
export async function executeGodValley(c:PoolClient,id:string,input:Intent,state:CharacterState){
 if(!await godValleyAvailable(c))throw new AuthFault(503,'god_valley_unavailable');
 const now=await clock(c);
 if(input.payload.op==='register')await register(c,id,state,now);
 else if(input.payload.op==='unregister')await unregister(c,id,now);
 else if(input.payload.op==='buy')await buy(c,id,input,now);
 else if(input.payload.op==='leave')await leave(c,id,now);
 else throw new AuthFault(400,'invalid_request');
 const coins=(await c.query('SELECT balance FROM mare_game.god_valley_wallets WHERE character_id=$1',[id])).rows[0]?.balance??0;
 return {coins:Number(coins),eventId:(await myEdition(c,id))?.id??(await readEventWindow(c,'god-valley',now.getTime())).id};
}

/** Run the existing combat intents against the canonical player actor. Client
 * payloads never supply damage, eligibility, coins, stats or elapsed time. */
export async function mutateGodValleyCombat(c:PoolClient,id:string,input:Intent,_state:CharacterState):Promise<boolean>{
 const recognized=['battle.auto','battle.target','battle.skill','fruit.cast','fruit.transform','fruit.move','haki.toggle','haki.cast','world.move','world.stop'];
 if(!recognized.includes(input.action)||!await godValleyAvailable(c))return false;
 const found=await myEdition(c,id);if(found?.state.phase!=='active')return false;
 const row=await edition(c,found.id,true),room=row!.state,actor=room.actors?.[id],now=await clock(c);
 if(!actor||actor.withdrawn||now.getTime()>=room.endsAt)throw new AuthFault(409,'god_valley_not_active');
 // Every accepted intent starts after the same authoritative combat boundary.
 if(now.getTime()>room.tick)await advanceRoom(c,row!,now,true);
 if(room.phase!=='active'||actor.withdrawn||actor.leftAt!=null||actor.connected===false||actor.battle.hp<=0||actor.diedAt!=null||actor.battle.respawn>0)
  throw new AuthFault(409,'god_valley_not_active');
 const b=actor.battle,nav=maps().navigation(mapId),stats=C.combatStats(actor,now.getTime());
 const allies=(Object.values(room.actors) as any[]).filter(a=>a.id!==id&&a.factionId===actor.factionId&&!a.withdrawn&&a.battle.hp>0)
  .map(a=>{
   const stats=C.combatStats(a,now.getTime());
   return {id:a.id,b:{hp:a.battle.hp},hero:{...a.hero},stats};
  });
 const context={...actor,combatMode:'pvp',hero:actor.hero,nav,now:now.getTime(),stats:actor.stats,baseStats:actor.baseStats,allies};
 b.mobs=C.targets(room,actor,now.getTime());
 const beforeTargets=structuredClone(b.mobs);
 const cleanse=input.action==='fruit.cast'&&actor.fruitId==='akuma_horu_horu'&&input.payload.key==='2';
 if((C.controlled(actor,now.getTime())||C.attackBlocked(actor,now.getTime()))&&!cleanse&&!['battle.target','battle.auto','world.stop'].includes(input.action))throw new AuthFault(409,'battle_controlled');
 if(input.action==='battle.auto'){
  if(b.hp<=0)throw new AuthFault(409,'battle_unavailable');b.auto=input.payload.enabled;actor.autoEnabled=b.auto;if(b.auto){actor.manualPath=[];delete actor.manualStart;}
 }else if(input.action==='battle.target'){
  const target=b.mobs.find((m:any)=>m.id===input.payload.targetId&&m.alive&&room.actors[m.id]?.connected!==false);
  if(input.payload.targetId&&!target)throw new AuthFault(404,'battle_target_missing');
  b.targetId=target?.id??null;actor.targetLocked=true;b.auto=!!target;actor.autoEnabled=b.auto;b.autoRoute=null;
  if(target&&b.unreachableUntil)delete b.unreachableUntil[target.id];
  // Clicking an enemy replaces the previous destination. Publish its accepted
  // pursuit route now so the next frame need not wait for a worker decision.
  actor.manualPath=[];delete actor.manualStart;delete actor.walkedAt;
  if(target&&(Math.hypot(actor.hero.x-target.x,actor.hero.y-target.y)>stats.range-8||!nav.projectileClear(actor.hero,target)))
   b.autoRoute={target:target.id,goal:{x:target.x,y:target.y},path:nav.path(actor.hero,target)};
 }else if(input.action==='battle.skill'){
  if(!E.skill(b,input.payload.index,context))throw new AuthFault(409,'battle_skill_unavailable');
 }else if(input.action==='fruit.transform'){
  if(!E.fruitTransform(b,input.payload.enabled,context))throw new AuthFault(409,'fruit_transform_unavailable');
 }else if(input.action==='fruit.cast'){
  if(!E.fruitCast(b,input.payload.key,{...context,point:input.payload.point}))throw new AuthFault(409,'fruit_cast_unavailable');
 }else if(input.action==='fruit.move'){
  const g=b.fruit?.effects?.genie,p=input.payload;
  if(!g||g.hp<=0||g.until<=now.getTime()/1000||b.hp<=0||actor.fruitId!=='akuma_hoya_hoya'||!nav.walkable(p.x,p.y))throw new AuthFault(409,'fruit_move_unavailable');
  const path=nav.path(g,p);if(!path.length&&Math.hypot(g.x-p.x,g.y-p.y)>1)throw new AuthFault(409,'fruit_move_unavailable');g.path=path;b.targetId=null;
 }else if(input.action==='haki.toggle'){
  if(!E.hakiToggle(b,input.payload.branch).ok)throw new AuthFault(409,'haki_toggle_unavailable');
 }else if(input.action==='haki.cast'){
  if(!E.hakiCast(b,context).ok)throw new AuthFault(409,'haki_cast_unavailable');
  b.hakiRuntime.kingOrigin={x:actor.hero.x,y:actor.hero.y,radius:H.progression.effects(E.hakiGame(b),'conqueror').radius};
 }else if(input.action==='world.move'){
  if(b.hp<=0)throw new AuthFault(409,'battle_unavailable');
  const p=input.payload;if(C.immobilized(actor,now.getTime())||!nav.walkable(p.x,p.y))throw new AuthFault(409,'world_destination_blocked');
  const path=nav.path(actor.hero,p);if(!path.length&&Math.hypot(actor.hero.x-p.x,actor.hero.y-p.y)>1)throw new AuthFault(409,'world_destination_blocked');
  b.auto=false;b.autoRoute=null;actor.autoEnabled=false;actor.manualPath=path;actor.manualSpeed=stats.moveSpeed;actor.manualStart=now.getTime();
 }else if(input.action==='world.stop'){actor.manualPath=[];delete actor.manualStart;delete actor.walkedAt;b.auto=false;b.autoRoute=null;actor.autoEnabled=false;}
 if(['world.move','world.stop'].includes(input.action)){
  // A vanished/invalid target must not reject a valid escape movement. Only a
  // live hostile participant may replace the current selection; no damage or
  // autonomous pursuit is attached to this optional field.
  if(Object.hasOwn(input.payload,'targetId')&&(input.payload.targetId===null||b.mobs.some((m:any)=>m.id===input.payload.targetId&&m.alive&&room.actors[m.id]?.connected!==false))){
   b.targetId=input.payload.targetId;actor.targetLocked=true;
  }
  if(b.targetId)actor.targetLocked=true;
 }
 C.persistTargetEffects(room,b.mobs,beforeTargets,now.getTime(),actor.id);C.breakProtectionForAction(actor);
 b.mobs=[];await projectActors(c,room,now);await save(c,room,now);await bump(c,id);return true;
}

function publicActor(actor:any,room:any,now:Date){
 const stats=C.combatStats(actor,room.tick??now.getTime()),w=worldFor(actor,now,stats,room),poseWorld={...w,area:mapId},projectiles=projectileVisuals.view(actor.battle,now.getTime());
 const pose=publicAttackPose(actor.battle,poseWorld,actor.classId,projectiles);
 return {id:actor.id,name:actor.name,classId:actor.classId,factionId:actor.factionId,level:actor.level,
  ...actor.outfit,displayTitle:actor.displayTitle,hierarchyTier:actor.hierarchyTier??null,
  hp:Math.max(0,actor.battle.hp),maxHp:stats.maxHP,
  energy:Math.max(0,actor.battle.energy),maxEnergy:stats.maxEnergy,connected:actor.connected!==false,
  world:w,instanceId:room.id,attackPose:pose,attackPoses:publicPartyAttackPoses(actor.battle,poseWorld,actor.classId,projectiles),impacts:publicRecentImpacts(actor.battle,poseWorld,projectiles),action:pose?'attack':'idle',
  fruitId:actor.fruitId??null,zoanTransformed:actor.battle.fruit?.transformed===true,fruitVisual:publicFruitVisual(actor.battle,poseWorld),
  haki:actor.battle.hakiRuntime?{active:actor.battle.hakiRuntime.active,eyeFX:actor.battle.hakiRuntime.eyeFX,dodgeFX:actor.battle.hakiRuntime.dodgeFX,kingFX:actor.battle.hakiRuntime.kingFX,kingOrigin:actor.battle.hakiRuntime.kingOrigin}:null,
  respawnAt:actor.diedAt==null?null:actor.diedAt+R.policy.respawnSeconds*1000,protectedUntil:actor.protectedUntil??null};
}
export async function readGodValley(c:PoolClient,id:string,sessionId?:string,options:{readOnly?:boolean}={}){
 if(!await godValleyAvailable(c))return null;
 if(!options.readOnly)await touchGodValleyPresence(c,id,sessionId);
 const now=await clock(c),times=await readEventWindow(c,'god-valley',now.getTime());
 const context=(await c.query(`WITH today AS(SELECT $4::text edition_id)
  SELECT clock_timestamp() AS now,ch.faction_id,COALESCE(wallet.balance,0) AS coins,
  e.id AS event_id,e.edition_id,e.room_index,e.state,m.faction_id AS registered_faction,m.left_at,
  (SELECT COALESCE(max(room_index),0) FROM mare_game.god_valley_events WHERE edition_id=COALESCE(e.edition_id,today.edition_id)) room_count,
  EXISTS(SELECT 1 FROM mare_game.god_valley_members daily WHERE daily.account_id=ch.account_id AND daily.edition_id=today.edition_id) daily_participation,
  (SELECT detail FROM mare_game.god_valley_rewards reward WHERE reward.character_id=ch.id ORDER BY created_at DESC LIMIT 1) AS prior
  FROM mare_game.characters ch CROSS JOIN today LEFT JOIN mare_game.god_valley_wallets wallet ON wallet.character_id=ch.id
  LEFT JOIN LATERAL (SELECT event.id,event.edition_id,event.room_index,event.state,
    EXISTS(SELECT 1 FROM mare_game.god_valley_members own WHERE own.event_id=event.id AND own.character_id=ch.id) mine
   FROM mare_game.god_valley_events event
   WHERE event.edition_id=today.edition_id
    OR (event.state->>'phase' IN ('registration','active') AND EXISTS(SELECT 1 FROM mare_game.god_valley_members member
       WHERE member.event_id=event.id AND member.character_id=ch.id AND member.left_at IS NULL))
   ORDER BY mine DESC,
    (event.state->>'phase'='registration' AND COALESCE((event.state->>'registeredCount')::int,0)<$2) DESC,
    (event.state->>'phase'='registration' AND (SELECT count(*) FROM mare_game.god_valley_members seat
      WHERE seat.event_id=event.id AND seat.faction_id=ch.faction_id AND seat.left_at IS NULL)<$3) DESC,
    event.edition_id DESC,event.room_index LIMIT 1) e ON TRUE
  LEFT JOIN mare_game.god_valley_members m ON m.event_id=e.id AND m.character_id=ch.id
  WHERE ch.id=$1`,[id,R.policy.capacityTotal,R.policy.capacityPerFaction,times.id])).rows[0];
 if(!context)return null;
 const member=context.registered_faction?{faction_id:context.registered_faction,left_at:context.left_at}:null;
 let room=context.state;
 if(!member&&room?.phase==='registration'&&room.registeredCount>=R.policy.capacityTotal){
  room=newRoom(times,context.room_count+1);
 }
 const coins=context.coins,who={faction_id:context.faction_id};
 const currentTimes=room??times,counts=Object.fromEntries(factions.map(f=>[f,Object.values(room?.participants??{}).filter((p:any)=>p.factionId===f&&!p.withdrawn).length]));
 const actor=room?.actors?.[id],inArena=room?.phase==='active'&&actor&&!actor.withdrawn;
 const peers=inArena?(Object.values(room.actors) as any[]).filter(a=>!a.withdrawn).map(a=>publicActor(a,room,now)):[];
 // Frames already own this read-only room snapshot. Publish only the owner's
 // current PvP stats so transforms, buffs and Haki need no full inventory read.
 const self=inArena&&member&&!member.left_at?{id,stats:C.combatStats(actor,room.tick??now.getTime())}:null;
 const prior=context.prior??null;
 const status=room?.phase??(now.getTime()<times.registrationOpensAt?'scheduled':now.getTime()<times.startsAt?'registration':now.getTime()<times.endsAt?'cancelled':'finished');
 const roomIndex=room?.roomIndex??1,editionId=room?.editionId??times.id;
 const dailyParticipationLocked=!!context.daily_participation;
 return {available:true,serverNow:now.toISOString(),coins:Number(coins),factionId:who?.faction_id??null,
  policy:{maxPerFaction:R.policy.capacityPerFaction,maxParticipants:R.policy.capacityTotal,maxCoins:10,fragmentCost:30},
  event:{id:room?.id??newRoom(times,1).id,editionId,roomIndex,roomCount:Math.max(context.room_count,roomIndex),status,registrationOpensAt:new Date(currentTimes.registrationOpensAt).toISOString(),
   startsAt:new Date(currentTimes.startsAt).toISOString(),endsAt:new Date(currentTimes.endsAt).toISOString(),
   counts,averages:room?.averages??{},globalAverage:room?.globalAverage??null,bonus:room?.bonuses??{},scores:room?.scores??{},reason:room?.cancelReason??null},
  registered:!!member&&!member.left_at&&['registration','active'].includes(status),
  dailyParticipationLocked,canRegister:!dailyParticipationLocked&&!inArena&&status==='registration'&&now.getTime()<times.startsAt&&(counts[who.faction_id]??R.policy.capacityPerFaction)<R.policy.capacityPerFaction,
  registration:member?{factionId:member.faction_id,status:member.left_at?'left':status==='active'?'active':'registered'}:null,
  reward:room?.rewards?.[id]??prior,arena:inArena?{id:room.id,editionId:room.editionId,mapId,endsAt:new Date(room.endsAt).toISOString()}:null,self,peers,
  shop:[{branch:'observation',price:30,name:'Fragmento de Haki da Observação'},{branch:'armament',price:30,name:'Fragmento de Haki do Armamento'}]};
}

async function start(c:PoolClient,room:any,now:Date,rows:any[]){
 let ready=rows.filter(m=>!m.left_at);
 if(ready.length!==R.policy.capacityTotal||factions.some(f=>ready.filter(m=>m.faction_id===f).length!==R.policy.capacityPerFaction)||ready.some(m=>!m.connected||!m.available||m.current_faction_id!==m.faction_id)){
  room.phase='cancelled';room.cancelReason='god_valley_roster_incomplete';return;
 }
 await lockMembers(c,ready,{transition:true});
 ready=(await roster(c,room.id)).filter(m=>!m.left_at);
 if(ready.length!==R.policy.capacityTotal||ready.some(m=>!m.connected||!m.available||m.current_faction_id!==m.faction_id)){
  room.phase='cancelled';room.cancelReason='god_valley_roster_incomplete';return;
 }
 const ids=ready.map(m=>m.character_id),inputs=await weeklyInputs(c,ids,true),battles=await readBattleRows(c,ids),titles=await displayTitles(c,ids),tiers=await readHierarchyTiers(c,ids);
 const fighters:Record<string,any>={};
 room.participants={};
 for(const m of ready){
  const input=inputs.get(m.character_id),prior=battles.get(m.character_id)?.simulation,f=input?.fighter(prior,false,false,false);
  if(!input?.inventory||!prior||f?.rulesetId!=='original-character-v1'){room.phase='cancelled';room.cancelReason='god_valley_fighter_unavailable';return;}
  room.participants[m.character_id]={id:m.character_id,accountId:m.account_id,name:m.name,classId:m.class_id,factionId:m.faction_id,level:input.state.level,registeredAt:m.registered_at.getTime()};
  fighters[m.character_id]={name:m.name,classId:f.classId,factionId:f.factionId,level:input.state.level,stats:f.stats,baseStats:f.baseStats,fruitId:f.fruitId,build:input.talents.build,
   haki:prior.haki,preferences:input.preferences,supply:potionTiers.supply(input.inventory.services),potions:input.inventory.potions,manaPotions:input.inventory.manaPotions??0,potionHealingBonus:input.crewBenefits.doctor,outfit:publicOutfit(input.appearance,input.preferences,input.inventory.equipment,input.cosmetics),
   outfitSource:publicOutfit(input.appearance,null,input.inventory.equipment,input.cosmetics),selectedTitleId:m.title_id,
   displayTitle:titles.get(m.character_id),hierarchyTier:tiers.get(m.character_id)??null,returnBattle:structuredClone(prior)};
 }
 R.start(room,now.getTime());
 room.actors=C.create(ready,now.getTime(),fighters,{nav:maps().navigation(mapId)});
 room.tick=now.getTime();
 for(const actor of Object.values(room.actors) as any[]){actor.battle.godValleyInstanceId=room.id;actor.autoEnabled=true;}
 await projectActors(c,room,now);
 await c.query('UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=ANY($1::uuid[]) AND state_version<9007199254740991',[ids]);
}
import {tiers as potionTiers,chargeTiers,subtractTiers} from './potion-tiers.js';
async function consumePotions(c:PoolClient,room:any,members:any[],now:Date,lockAuth=true){
 const changes=(Object.values(room.actors??{}) as any[]).flatMap(a=>{
  const total=a.consumedPotions??{health:0,energy:0},paid=a.paidPotions??{health:0,energy:0};
  const health=total.health-paid.health,energy=total.energy-paid.energy;
  if(!Number.isSafeInteger(health)||!Number.isSafeInteger(energy)||health<0||energy<0)throw new AuthFault(503,'potion_stock_conflict');
  return health||energy?[{id:a.id,health,energy}]:[];
 });
 if(!changes.length)return;
 const ids=new Set(changes.map(a=>a.id));await lockMembers(c,members.filter(m=>ids.has(m.character_id)),{lockAuth});
 const receipts=(await c.query(`INSERT INTO mare_game.god_valley_consumptions(event_id,character_id,step,health,energy)
  SELECT $1,v.id,$2,v.health,v.energy FROM jsonb_to_recordset($3::jsonb) v(id uuid,health integer,energy integer)
  ON CONFLICT DO NOTHING RETURNING character_id AS id,health,energy`,[room.id,Math.floor(room.tick),JSON.stringify(changes)])).rows;
 if(receipts.length){
  for(const row of receipts){
   const supply=room.actors[row.id].supply;
   if(!supply)continue;
   const {life,mana}=subtractTiers(row.health,row.energy,supply.used);
   await chargeTiers(c,row.id,supply.used);
   supply.used={};row.health=life;row.energy=mana;
  }
  const changed=await c.query(`UPDATE mare_game.game_inventory i SET potions=i.potions-v.health,mana_potions=COALESCE(i.mana_potions,0)-v.energy
   FROM jsonb_to_recordset($1::jsonb) v(id uuid,health integer,energy integer)
   WHERE i.character_id=v.id AND i.potions>=v.health AND COALESCE(i.mana_potions,0)>=v.energy RETURNING i.character_id`,[JSON.stringify(receipts)]);
  if(changed.rowCount!==receipts.length)throw new AuthFault(503,'potion_stock_conflict');
  await c.query('UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=ANY($1::uuid[]) AND state_version<9007199254740991',[receipts.map(r=>r.id)]);
 }
 for(const a of Object.values(room.actors) as any[])if(ids.has(a.id))a.paidPotions={...a.consumedPotions};
 void now;
}
async function settle(c:PoolClient,room:any,now:Date){
 R.settle(room,now.getTime());
 for(const [id,detail]of Object.entries(room.rewards??{}) as [string,any][]){
  const coins=Math.max(0,Math.min(10,Math.floor(detail.coins??0)));
  const receipt=await c.query('INSERT INTO mare_game.god_valley_rewards(event_id,edition_id,account_id,character_id,coins,detail) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING RETURNING coins',[room.id,room.editionId,room.participants[id].accountId,id,coins,JSON.stringify(detail)]);
  if(receipt.rowCount&&coins)await c.query(`INSERT INTO mare_game.god_valley_wallets(character_id,balance) VALUES($1,$2)
   ON CONFLICT(character_id) DO UPDATE SET balance=god_valley_wallets.balance+EXCLUDED.balance,updated_at=clock_timestamp()`,[id,coins]);
 }
 for(const actor of Object.values(room.actors??{}) as any[])if(!actor.withdrawn)await returnLobby(c,actor.id,actor,now);
}

async function advanceRoom(c:PoolClient,row:EventRow,now:Date,command=false){
  const room=row.state;
  if(room.phase==='registration'){
   if(now.getTime()<room.startsAt)return;
   if(now.getTime()>=room.endsAt){room.phase='cancelled';room.cancelReason='god_valley_server_unavailable';}
   else await start(c,room,now,await roster(c,row.id));
  }else{
   const members=await roster(c,row.id),connected=new Map(members.map(m=>[m.character_id,!!m.connected&&!m.left_at]));
   const byId=new Map(members.map(m=>[m.character_id,m]));
   const titleChanges:string[]=[];
   for(const actor of Object.values(room.actors??{}) as any[]){
    const member=byId.get(actor.id);actor.connected=connected.get(actor.id)===true;actor.preferences=member?.preferences??actor.preferences;
    if(actor.outfitSource){
     const source=actor.outfitSource,hidden=!!actor.preferences?.hideItems;
     actor.outfit={...source,hideHeadgear:!!actor.preferences?.hideHeadgear,equipment:hidden?{}:source.equipment,
      ...(source.cosmetics!=null?{cosmetics:hidden?{}:source.cosmetics}:{})};
    }
    if(member&&actor.selectedTitleId!==member.title_id){titleChanges.push(actor.id);actor.selectedTitleId=member.title_id;}
   }
   if(titleChanges.length){const titles=await displayTitles(c,titleChanges);for(const id of titleChanges)room.actors[id].displayTitle=titles.get(id);}
   // Never replay minutes of combat after a suspended worker or process restart.
   const end=Math.min(now.getTime(),room.endsAt);
   if(end-room.tick>1000){room.tick=end-200;for(const a of Object.values(room.actors) as any[]){const auto=a.battle.auto;E.cancel(a.battle);a.battle.auto=auto;}}
   C.step(room,end,(id:string)=>connected.get(id)===true,{nav:maps().navigation(mapId)});
   await consumePotions(c,room,members,now,!command);
   if(now.getTime()>=room.endsAt){await lockMembers(c,members.filter(m=>!m.left_at),{transition:true});await settle(c,room,now);}
   else if(!command)await projectActors(c,room,now);
  }
  if(!command||room.phase!=='active')await save(c,room,now);
}

/** Each room owns its simulation; independent rooms are hash-partitioned over
 * existing workers. A batch visits each room once and respects its time budget. */
export async function tickGodValley(pool:Pool,assignment?:SimulationPartition,budgetMs=Infinity){
 const shard=partition(assignment),began=Date.now(),visited:string[]=[];
 const c=await pool.connect();let completed=0;
 try{
  if(!await godValleyAvailable(c))return 0;
  while(visited.length<32&&Date.now()-began<budgetMs){
   try{
    await c.query('BEGIN');await c.query("SET LOCAL statement_timeout='5000ms'; SET LOCAL lock_timeout='100ms'");
    const row=(await c.query(`SELECT id,edition_id,room_index,state,tick_at FROM mare_game.god_valley_events
     WHERE state->>'phase' IN ('registration','active') AND tick_at<clock_timestamp()-interval '40 milliseconds'
     AND (state->>'phase'='active' OR (state->>'startsAt')::float8<=extract(epoch FROM clock_timestamp())*1000)
     AND mod(hashtextextended(id,438099)&2147483647,$2::bigint)=$1::bigint AND NOT(id=ANY($3::text[]))
     ORDER BY tick_at,id LIMIT 1 FOR UPDATE SKIP LOCKED`,[shard.index,shard.count,visited])).rows[0] as EventRow|undefined;
    if(!row){await c.query('COMMIT');break;}
    visited.push(row.id);
    await advanceRoom(c,row,await clock(c));await c.query('COMMIT');completed++;
   }catch(error){
    await c.query('ROLLBACK');
    if(!['55P03','57014','40P01','party_member_busy'].includes((error as {code?:string}).code??''))throw error;
    if(!visited.length)break;
   }
  }
  return completed;
 }finally{c.release();}
}
