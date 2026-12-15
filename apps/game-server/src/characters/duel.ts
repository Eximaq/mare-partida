import type {Pool,PoolClient} from 'pg';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {duelPayloadSchema,type CharacterState,type WorldSnapshot} from '@mare/shared';
import {AuthFault} from '../auth/errors.js';
import {tiers as potionTiers,chargeTiers,subtractTiers} from './potion-tiers.js';
import {deriveOriginalFighter} from '../gameplay/character.js';
import {readBattle,storeBattle} from './battle.js';
import {readWorld,storeWorld} from './world.js';
import {weeklyInputs} from './weekly-boss.js';
import {assertSocialContactAllowed} from './social-contacts.js';
import {assertColiseuAllowed} from './coliseu.js';
import {assertKingdomWarAllowed} from './kingdom-war.js';
import {hakiView} from './haki.js';
import {publicAttackPose,publicRecentAttackPoses,publicFruitVisual,publicOutfit} from './peer-appearance.js';
import {displayTitles} from './display-titles.js';
import {readHierarchyTiers} from './hierarchy.js';
import {chroniclesMembership} from './chronicles-store.js';
import {partition,type SimulationPartition} from '../simulation-partition.js';

const require=createRequire(import.meta.url),E=require('../../../../world-battle.cjs');
const combat=()=>require('../../../../duel-combat.cjs');
const maps=require('../../../../world-catalog.cjs').load,mapId='dressrosa-colosseum';
const supported=new WeakSet<PoolClient>(),graceMs=15000,countdownMs=3000,durationMs=300000;
type Intent={action:string;payload:any;requestId:string};
type Row={id:string;state:any;tick_at:Date};
const combatActions=new Set(['battle.auto','battle.target','battle.skill','fruit.cast','fruit.transform','fruit.move','haki.toggle','haki.cast','world.move','world.stop','potions.use']);

export async function duelAvailable(c:PoolClient){
 if(supported.has(c))return true;
 const present=!!(await c.query("SELECT to_regclass('mare_game.duel_matches') present")).rows[0].present;
 if(present)supported.add(c);return present;
}
async function clock(c:PoolClient):Promise<Date>{return (await c.query('SELECT clock_timestamp() now')).rows[0].now;}
async function mine(c:PoolClient,id:string):Promise<Row|null>{return (await c.query('SELECT r.id,r.state,r.tick_at FROM mare_game.duel_members m JOIN mare_game.duel_matches r ON r.id=m.match_id WHERE m.character_id=$1',[id])).rows[0]??null;}
async function bump(c:PoolClient,ids:string[]){
 if((await c.query('UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=ANY($1::uuid[]) AND state_version<9007199254740991',[ids])).rowCount!==ids.length)throw new AuthFault(503,'state_version_exhausted');
}
async function save(c:PoolClient,room:any,now:Date){
 // Scheduling follows simulated time. A stream of input must never postpone a tick.
 await c.query('UPDATE mare_game.duel_matches SET state=$2,tick_at=$3,updated_at=$4,ended_at=$5 WHERE id=$1',
  [room.id,JSON.stringify(room),new Date(room.tick),now,room.phase==='finished'?new Date(room.finishedAt):null]);
}

/** Authorize the session first, then lock its shared room before the character.
 * Invitations are also locked before the caller's character to serialize replies. */
export async function lockDuel(c:PoolClient,id:string,input?:{action:string;payload?:any}){
 if(!await duelAvailable(c))return null;
 if(input?.action==='duel.execute'&&['respond','cancel'].includes(input.payload?.op))
  await c.query('SELECT id FROM mare_game.duel_invites WHERE id=$1 AND (sender_id=$2 OR target_id=$2) FOR UPDATE',[input.payload.inviteId,id]);
 const room=await mine(c,id);
 if(room)await c.query('SELECT id FROM mare_game.duel_matches WHERE id=$1 FOR UPDATE',[room.id]);
 return room?.id??null;
}
export async function touchDuelPresence(c:PoolClient,id:string,sessionId?:string){
 if(!sessionId||!await duelAvailable(c))return;
 await c.query(`UPDATE mare_game.duel_members m SET last_seen=clock_timestamp()
  WHERE m.character_id=$1 AND m.last_seen<clock_timestamp()-interval '2 seconds'
  AND EXISTS(SELECT 1 FROM mare_game.character_control cc JOIN mare_game.app_sessions s ON s.id=cc.session_id
   JOIN mare_game.accounts a ON a.id=s.account_id WHERE cc.character_id=$1 AND cc.session_id=$2
   AND cc.expires_at>clock_timestamp() AND s.kind='play' AND s.revoked_at IS NULL
   AND s.expires_at>clock_timestamp() AND s.idle_expires_at>clock_timestamp()
   AND s.provider_valid_until>clock_timestamp() AND s.account_epoch=a.auth_epoch)`,[id,sessionId]);
}
export async function assertDuelAllowed(c:PoolClient,id:string,action:string,payload?:any){
 if(!await duelAvailable(c))return null;
 const row=await mine(c,id);if(!row)return null;
 if(action==='battle.auto'&&payload?.enabled)throw new AuthFault(409,'duel_auto_forbidden');
 if(action.startsWith('fruit.')&&!row.state.rules.allowAkuma)throw new AuthFault(409,'duel_akuma_forbidden');
 if(action==='potions.use'&&!row.state.rules.allowPotions)throw new AuthFault(409,'duel_potions_forbidden');
 if(combatActions.has(action)||['state.sync','duel.execute','profile.title','profile.preferences'].includes(action)||/^(friend|contact|message|mail)\./.test(action))return row.id;
 throw new AuthFault(409,'duel_leave_required');
}
async function people(c:PoolClient,ids:string[]){
 return (await c.query(`SELECT ch.id AS character_id,ch.account_id,ch.name,ch.class_id,ch.faction_id,p.level,
  cc.session_id,cc.epoch,profile.preferences,title.title_id,m.last_seen,
  (cc.expires_at>clock_timestamp() AND s.kind='play' AND s.revoked_at IS NULL
   AND s.expires_at>clock_timestamp() AND s.idle_expires_at>clock_timestamp()
   AND s.provider_valid_until>clock_timestamp() AND s.account_epoch=a.auth_epoch) AS authorized
  FROM mare_game.characters ch JOIN mare_game.accounts a ON a.id=ch.account_id
  JOIN mare_game.character_progression p ON p.character_id=ch.id
  LEFT JOIN mare_game.character_control cc ON cc.character_id=ch.id LEFT JOIN mare_game.app_sessions s ON s.id=cc.session_id
  LEFT JOIN mare_game.character_profile profile ON profile.character_id=ch.id
  LEFT JOIN mare_game.character_display_titles title ON title.character_id=ch.id
  LEFT JOIN mare_game.duel_members m ON m.character_id=ch.id WHERE ch.id=ANY($1::uuid[]) ORDER BY ch.id`,[ids])).rows;
}
/** Worker authorization locks are bounded because a command may hold its own
 * session while waiting for this room. Command catch-up already holds its caller
 * authorization and never waits for the peer's session/account in reverse order. */
async function lockPeople(c:PoolClient,rows:any[],lockAuth=true,immediate=false){
 const sessions=[...new Set(rows.map(m=>m.session_id).filter(Boolean))].sort(),accounts=[...new Set(rows.map(m=>m.account_id))].sort();
 const ids=rows.map(m=>m.character_id).sort();
 if(lockAuth){
  await c.query("SET LOCAL lock_timeout='250ms'");
  const wait=immediate?' NOWAIT':'';
  if(sessions.length&&(await c.query('SELECT id FROM mare_game.app_sessions WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE'+wait,[sessions])).rowCount!==sessions.length)throw new AuthFault(409,'duel_player_busy');
  if(accounts.length&&(await c.query('SELECT id FROM mare_game.accounts WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE'+wait,[accounts])).rowCount!==accounts.length)throw new AuthFault(409,'duel_player_busy');
 }
 if(ids.length&&!(await c.query('SELECT bool_and(pg_try_advisory_xact_lock(hashtextextended(id,1296126533))) locked FROM (SELECT unnest($1::text[]) id ORDER BY id) members',[ids])).rows[0].locked)throw new AuthFault(409,'duel_player_busy');
 if((await c.query('SELECT id FROM mare_game.characters WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE SKIP LOCKED',[ids])).rowCount!==ids.length)throw new AuthFault(409,'duel_player_busy');
}
async function eligible(c:PoolClient,id:string,allowedMatch?:string){
 const member=await mine(c,id);if(member&&member.id!==allowedMatch)throw new AuthFault(409,'duel_already_joined');
 // A preparation reserves the player before its battle projection is created.
 if(await chroniclesMembership(c,id))throw new AuthFault(409,'duel_player_unavailable');
 const b=await readBattle(c,id),w=await readWorld(c,id);
 if(!b||!w||b.hp<=0||b.partyInstanceId||b.weeklyBossInstanceId||b.godValleyInstanceId||b.chroniclesInstanceId||b.prison||b.dungeon||w.mapId==='impel-down')throw new AuthFault(409,'duel_player_unavailable');
 await assertColiseuAllowed(c,id,'duel.execute');await assertKingdomWarAllowed(c,id,'coliseu.execute');
 if((await c.query(`SELECT 1 FROM mare_game.god_valley_members m JOIN mare_game.god_valley_events e ON e.id=m.event_id
  WHERE m.character_id=$1 AND m.left_at IS NULL AND e.state->>'phase' IN ('registration','active') LIMIT 1`,[id])).rowCount)throw new AuthFault(409,'duel_player_unavailable');
 if((await c.query("SELECT 1 FROM mare_game.combat_encounters WHERE character_id=$1 AND phase IN ('active','won') LIMIT 1",[id])).rowCount)throw new AuthFault(409,'duel_player_unavailable');
 return {battle:b,world:w};
}

export async function executeDuel(c:PoolClient,id:string,input:Intent,_state:CharacterState){
 if(!await duelAvailable(c))throw new AuthFault(503,'duel_unavailable');
 const parsed=duelPayloadSchema.safeParse(input.payload);if(!parsed.success)throw new AuthFault(400,'invalid_request');
 const p=parsed.data,now=await clock(c),current=await mine(c,id);
 if(p.op==='attack'){if(!current)throw new AuthFault(409,'duel_not_active');return {matchId:current.id};}
 if(p.op==='leave'){
  if(!current)throw new AuthFault(409,'duel_not_active');
  await advance(c,current,now,false);
  if(current.state.phase!=='finished')await finish(c,current.state,now,'surrender',current.state.challengerId===id?current.state.opponentId:current.state.challengerId);
  return {matchId:current.id};
 }
 if(current)throw new AuthFault(409,'duel_already_joined');
 if(p.op==='invite'){
  const target=p.targetId.toLowerCase();if(target===id)throw new AuthFault(409,'duel_self_invite');
  const rows=await people(c,[id,target]);
  if(rows.length!==2||rows.some(m=>!m.authorized)||rows[0].account_id===rows[1].account_id)throw new AuthFault(404,'duel_player_unavailable');
  await lockPeople(c,rows,false);
  await eligible(c,id);await eligible(c,target);await assertSocialContactAllowed(c,id,target);
  if(Number((await c.query("SELECT count(*) n FROM mare_game.duel_invites WHERE sender_id=$1 AND created_at>clock_timestamp()-interval '60 seconds'",[id])).rows[0].n)>=6)throw new AuthFault(429,'duel_invite_rate_limited');
  if(Number((await c.query("SELECT count(*) n FROM mare_game.duel_invites WHERE target_id=$1 AND status='pending' AND expires_at>clock_timestamp()",[target])).rows[0].n)>=8)throw new AuthFault(409,'duel_inbox_full');
  await c.query("UPDATE mare_game.duel_invites SET status='expired' WHERE sender_id=$1 AND target_id=$2 AND status='pending' AND expires_at<=clock_timestamp()",[id,target]);
  if((await c.query("SELECT 1 FROM mare_game.duel_invites WHERE sender_id=$1 AND target_id=$2 AND status='pending'",[id,target])).rowCount)throw new AuthFault(409,'duel_invite_pending');
  const inviteId=randomUUID();
  await c.query('INSERT INTO mare_game.duel_invites(id,sender_id,target_id,request_id,rules,expires_at) VALUES($1,$2,$3,$4,$5,$6)',[inviteId,id,target,input.requestId,JSON.stringify(p.rules),new Date(now.getTime()+60000)]);
  await bump(c,[id]);return {inviteId};
 }
 const invite=(await c.query('SELECT * FROM mare_game.duel_invites WHERE id=$1 FOR UPDATE',[p.inviteId])).rows[0];
 if(!invite||(p.op==='respond'?invite.target_id:invite.sender_id)!==id)throw new AuthFault(404,'duel_invite_missing');
 if(invite.status!=='pending'||invite.expires_at<=now)throw new AuthFault(409,'duel_invite_expired');
 if(p.op==='cancel'||!p.accept){await c.query('UPDATE mare_game.duel_invites SET status=$2 WHERE id=$1',[invite.id,p.op==='cancel'?'cancelled':'declined']);await bump(c,[id]);return {inviteId:invite.id};}
 const ids=[invite.sender_id,invite.target_id],rows=await people(c,ids);
 if(rows.length!==2||rows.some(m=>!m.authorized))throw new AuthFault(409,'duel_player_unavailable');
 await lockPeople(c,rows,false);for(const participant of ids)await eligible(c,participant);
 await assertSocialContactAllowed(c,invite.sender_id,invite.target_id);
 const matchId=randomUUID(),room={id:matchId,challengerId:invite.sender_id,opponentId:invite.target_id,rules:invite.rules,
  phase:'preparing',createdAt:now.getTime(),tick:now.getTime(),startsAt:now.getTime()+countdownMs,endsAt:now.getTime()+countdownMs+durationMs,actors:{}};
 await c.query('INSERT INTO mare_game.duel_matches(id,challenger_id,opponent_id,state,tick_at) VALUES($1,$2,$3,$4,$5)',[matchId,invite.sender_id,invite.target_id,JSON.stringify(room),new Date(0)]);
 for(const participant of ids)await c.query('INSERT INTO mare_game.duel_members(character_id,match_id) VALUES($1,$2)',[participant,matchId]);
 await c.query("UPDATE mare_game.duel_invites SET status='accepted',match_id=$2 WHERE id=$1",[invite.id,matchId]);
 await c.query("UPDATE mare_game.duel_invites SET status='cancelled' WHERE status='pending' AND (sender_id=ANY($1::uuid[]) OR target_id=ANY($1::uuid[]))",[ids]);
 await bump(c,[id]);return {inviteId:invite.id,matchId};
}

function worldFor(actor:any,now:Date,room:any):WorldSnapshot{
 const motion=combat().motion(room,actor.id),position={x:actor.hero.x,y:actor.hero.y,direction:actor.hero.direction??'front'},at=now.getTime();
 // Persisted worlds and peer reads share the same anchor. Sample a copy once;
 // readWorld can then advance only the remaining lease, never the room itself.
 combat().navigation().follow(position,motion.path,motion.speed,Math.max(0,Math.min(at,motion.until)-(room?.tick??at))/1000);
 if(at>=motion.until)motion.path.length=0;
 return {rulesetId:'original-world-v1',rulesHash:maps().rulesHash,mapId,area:null,position:{x:position.x,y:position.y},
  path:motion.path,speed:motion.speed,direction:position.direction,serverNow:now.toISOString(),motionUntil:new Date(motion.until).toISOString()};
}
async function project(c:PoolClient,room:any,now:Date){
 const rows=(Object.values(room.actors) as any[]).map(actor=>{
  const b=structuredClone(actor.battle);b.mobs=[];b.area=mapId;b.duelInstanceId=room.id;b.auto=false;b.autoSkills=false;
  return {id:actor.id,battle:b,world:worldFor(actor,now,room)};
 });
 if(!rows.length)return;
 const data=JSON.stringify(rows);
 // The room lock covers both actors. Publish the complete accepted boundary
 // in two batches instead of three round-trips per participant.
 if((await c.query(`UPDATE mare_game.character_battles b SET simulation=v.battle,tick_at=$2
  FROM jsonb_to_recordset($1::jsonb) AS v(id uuid,battle jsonb,world jsonb) WHERE b.character_id=v.id`,[data,now])).rowCount!==rows.length)
  throw new AuthFault(503,'duel_projection_missing');
 if((await c.query(`UPDATE mare_game.character_world w SET rules_hash=v.world->>'rulesHash',map_id='dressrosa-colosseum',area=NULL,
  x=(v.world#>>'{position,x}')::float8,y=(v.world#>>'{position,y}')::float8,path=COALESCE(v.world->'path','[]'),
  speed=COALESCE((v.world->>'speed')::float8,0),direction=v.world->>'direction',started_at=$2,motion_until=(v.world->>'motionUntil')::timestamptz
  FROM jsonb_to_recordset($1::jsonb) AS v(id uuid,battle jsonb,world jsonb) WHERE w.character_id=v.id`,[data,now])).rowCount!==rows.length)
  throw new AuthFault(503,'duel_projection_missing');
}
async function consume(c:PoolClient,room:any){
 for(const actor of Object.values(room.actors) as any[]){
  const total=actor.consumedPotions??{health:0,energy:0},paid=actor.paidPotions??{health:0,energy:0};
  const health=total.health-paid.health,energy=total.energy-paid.energy;
  if(!Number.isSafeInteger(health)||!Number.isSafeInteger(energy)||health<0||energy<0)throw new AuthFault(503,'potion_stock_conflict');
  if(!health&&!energy)continue;
  actor.potionReceipt=(actor.potionReceipt??0)+1;
  await c.query('INSERT INTO mare_game.duel_consumptions(match_id,character_id,seq,health,energy) VALUES($1,$2,$3,$4,$5)',[room.id,actor.id,actor.potionReceipt,health,energy]);
  const {life,mana}=subtractTiers(health,energy,actor.supply?.used);
  await chargeTiers(c,actor.id,actor.supply?.used);
  if(actor.supply)actor.supply.used={};
  // Touch only consumables: warehouse, items, materials and equipment stay intact.
  if(!(await c.query('UPDATE mare_game.game_inventory SET potions=potions-$2,mana_potions=COALESCE(mana_potions,0)-$3 WHERE character_id=$1 AND potions>=$2 AND COALESCE(mana_potions,0)>=$3',[actor.id,life,mana])).rowCount)throw new AuthFault(503,'potion_stock_conflict');
  actor.paidPotions={...total};await bump(c,[actor.id]);
 }
}
async function finish(c:PoolClient,room:any,now:Date,reason:string,winnerId:string|null=null){
 if(room.phase==='finished')return;
 await consume(c,room);
 for(const actor of Object.values(room.actors??{}) as any[]){
  const saved=room.returns[actor.id],b=structuredClone(saved.battle),w=structuredClone(saved.world);
  E.cancel(b);E.resetHaki(b);b.auto=false;delete b.duelInstanceId;
  for(const key of ['potionReadyAt','manaPotionReadyAt'])b[key]=Math.max(b[key]??0,actor.battle[key]??0);
  await storeBattle(c,actor.id,b,false);await storeWorld(c,actor.id,{...w,path:[],speed:0,serverNow:now.toISOString(),motionUntil:now.toISOString()});
  await c.query('UPDATE mare_game.character_battles SET tick_at=$2 WHERE character_id=$1',[actor.id,now]);
 }
 room.phase='finished';room.finishedAt=now.getTime();room.reason=reason;room.winnerId=winnerId;room.tick=now.getTime();
 await c.query('DELETE FROM mare_game.duel_members WHERE match_id=$1',[room.id]);
 await bump(c,[room.challengerId,room.opponentId]);await save(c,room,now);
}
async function start(c:PoolClient,room:any,now:Date,rows:any[]){
 const ids=[room.challengerId,room.opponentId];
 if(rows.length!==2||rows.some(m=>!m.authorized)||now.getTime()-room.createdAt>graceMs){await finish(c,room,now,'unavailable');return;}
 const returns:Record<string,any>={};
 try{for(const id of ids)returns[id]=await eligible(c,id,room.id);}catch(error){
  if(error instanceof AuthFault&&error.status<500){await finish(c,room,now,'unavailable');return;}throw error;
 }
 const inputs=await weeklyInputs(c,ids,true),titles=await displayTitles(c,ids),tiers=await readHierarchyTiers(c,ids),fighters:Record<string,any>={};
 for(const person of rows){
  const id=person.character_id,input=inputs.get(id),inventory=input?.inventory;
  if(!inventory){await finish(c,room,now,'unavailable');return;}
  const haki=structuredClone(input.hakiState??{unlocked:false}),fresh={haki,mobs:[]};
  const equipment=room.rules.allowAkuma?inventory.equipment:{...inventory.equipment,akuma_no_mi:null};
  const f=deriveOriginalFighter(person.class_id,person.faction_id,input.state,input.attributes.allocated,{...inventory,equipment},input.talents.build,
   undefined,hakiView(fresh),input.fruits,fresh,false,input.crewBenefits.cook,{},tiers.get(id)??1);
  if(f.rulesetId!=='original-character-v1')throw new AuthFault(503,'duel_fighter_unavailable');
  fighters[id]={name:person.name,classId:f.classId,factionId:f.factionId,level:input.state.level,stats:f.stats,baseStats:f.baseStats,fruitId:f.fruitId??null,
   build:input.talents.build,haki,preferences:input.preferences,supply:potionTiers.supply(inventory.services),potions:inventory.potions,manaPotions:inventory.manaPotions??0,potionHealingBonus:input.crewBenefits.doctor,
   outfit:publicOutfit(input.appearance,input.preferences,inventory.equipment,input.cosmetics),displayTitle:titles.get(id),hierarchyTier:tiers.get(id)??null};
 }
 Object.assign(room,combat().create(room.challengerId,room.opponentId,now.getTime(),fighters,room.rules));
 for(const id of ids)for(const key of ['potionReadyAt','manaPotionReadyAt']){
  const battle=room.actors[id].battle;
  battle[key]=Math.max(battle[key]??0,returns[id].battle[key]??0);
 }
 room.returns=returns;room.phase='countdown';room.startsAt=now.getTime()+countdownMs;room.endsAt=room.startsAt+durationMs;
 await project(c,room,now);await bump(c,ids);await save(c,room,now);
}
async function advance(c:PoolClient,row:Row,now:Date,lockAuth=true,publish=true){
 const room=row.state;if(room.phase==='finished')return;
 const ids=[room.challengerId,room.opponentId];let rows=await people(c,ids);
 // An active worker yields to a waiting command immediately. It must not
 // retain the room for 250ms while that command owns its session.
 await lockPeople(c,rows,lockAuth,room.phase==='active');rows=await people(c,ids);
 if(room.phase==='preparing'){await start(c,room,now,rows);return;}
 const deadlines=new Map(rows.map(m=>[m.character_id,m.authorized?new Date(m.last_seen).getTime()+graceMs:now.getTime()]));
 const disconnected=ids.filter(id=>(deadlines.get(id)??0)<=now.getTime());
 if(disconnected.length){await finish(c,room,now,'disconnect',disconnected.length===1?ids.find(id=>id!==disconnected[0])!:null);return;}
 if(now.getTime()-room.tick>5000){await finish(c,room,now,'interrupted');return;}
 for(const person of rows)if(room.actors[person.character_id]&&person.preferences)room.actors[person.character_id].preferences=person.preferences;
 if(now.getTime()>=room.startsAt)room.phase='active';
 combat().step(room,Math.max(room.tick,Math.min(now.getTime(),room.endsAt)),(id:string)=>deadlines.get(id)??now.getTime());
 await consume(c,room);
 const alive=ids.filter(id=>room.actors[id].battle.hp>0);
 if(alive.length<2){await finish(c,room,now,'defeat',alive[0]??null);return;}
 if(now.getTime()>=room.endsAt){await finish(c,room,now,'timeout');return;}
 if(publish){await project(c,room,now);await save(c,room,now);}
}

export async function mutateDuelCombat(c:PoolClient,id:string,input:Intent,_state:CharacterState):Promise<boolean>{
 if(!combatActions.has(input.action)&&!(input.action==='duel.execute'&&input.payload.op==='attack')||!await duelAvailable(c))return false;
 const row=await mine(c,id);if(!row)return false;
 const now=await clock(c);await advance(c,row,now,false,false);
 // A prior projectile may have ended the room during catch-up. Commit that
 // result; never fall through to PvE or roll it back because the new tap is late.
 if(row.state.phase==='finished')return true;
 const room=row.state,actor=room.actors[id];
 if(room.phase!=='active'||!actor)throw new AuthFault(409,'duel_not_active');
 if(input.action==='potions.use'){
  if(!room.rules.allowPotions)throw new AuthFault(409,'duel_potions_forbidden');
  const context=combat().context(room,id,now.getTime()),mana=input.payload.kind==='mana';
  const kind=mana?'mana':'health',tier=potionTiers.select(kind,{...actor.supply,potions:context.potions,manaPotions:context.manaPotions},actor.supply);
  if(!tier)throw new AuthFault(409,'potion_insufficient');
  const stats=context.stats,result=E.applyBattlePotion(actor.battle,mana?'mana':'health',mana?stats.maxEnergy:stats.maxHP,now.getTime(),mana?0:stats.healingReceivedPercent??0,mana?0:actor.potionHealingBonus??0,tier,true);
  if(result.error)throw new AuthFault(409,result.error);
  potionTiers.debit(actor.supply,kind,tier);
  actor.consumedPotions[mana?'energy':'health']++;actor.hp=actor.battle.hp;actor.energy=actor.battle.energy;actor.battle.mobs=[];
 }else{const result=combat().act(room,id,input,now.getTime());if(result.error)throw new AuthFault(409,result.error);}
 await consume(c,room);await project(c,room,now);await bump(c,[id]);await save(c,room,now);return true;
}

function visualEvents(b:any,now:number){
 const types=new Set(['projectile','damage','miss','skillEffect']);
 return (b.events??[]).filter((e:any)=>types.has(e.type)&&Number.isFinite(e.at)&&e.at>=now-2000&&e.at<=now).slice(-64).map((e:any)=>{
  const result:any={type:e.type};
  for(const key of ['seq','at','attackSeq','x','y','skillIndex','amount'])if(Number.isFinite(e[key]))result[key]=e[key];
  for(const key of ['id','kind','source','weaponStyle'])if(typeof e[key]==='string'&&e[key].length<=100)result[key]=e[key];
  if(typeof e.critical==='boolean')result.critical=e.critical;return result;
 });
}
function visualProjectiles(b:any){return (b.projectiles??[]).slice(-64).map((p:any)=>{
 const result:any={};for(const key of ['kind','mode','phase','targetId'])if(typeof p[key]==='string'&&p[key].length<=100)result[key]=p[key];
 for(const key of ['x','y','elapsed','age','angle','speed','impactAt'])if(Number.isFinite(p[key]))result[key]=p[key];
 if(Number.isFinite(p.origin?.x)&&Number.isFinite(p.origin?.y))result.origin={x:p.origin.x,y:p.origin.y};
 const visual=p.contact?.visual??p.visual;
 for(const key of ['attackSeq','skillIndex'])if(Number.isFinite(visual?.[key]))result[key]=visual[key];
 if(['basic','class','talent'].includes(visual?.source))result.source=visual.source;return result;
});}
function publicActor(actor:any,room:any,now:Date){
 const world={...worldFor(actor,now,room),area:mapId},b=actor.battle,context=combat().context(room,actor.id,now.getTime()),stats=context.stats;
 b.mobs=[];const pose=publicAttackPose(b,world,actor.classId);
 return {id:actor.id,name:actor.name,classId:actor.classId,factionId:actor.factionId,level:actor.level,...actor.outfit,
  displayTitle:actor.displayTitle,hierarchyTier:actor.hierarchyTier??null,hp:Math.max(0,b.hp),maxHp:stats.maxHP,energy:Math.max(0,b.energy),maxEnergy:stats.maxEnergy,
  connected:true,world,instanceId:room.id,attackPose:pose,attackPoses:publicRecentAttackPoses(b,world,actor.classId),action:pose?'attack':actor.hero.moving?'move':'idle',
  fruitId:actor.fruitId??null,zoanTransformed:b.fruit?.transformed===true,fruitVisual:publicFruitVisual(b,world),
  haki:b.hakiRuntime?{active:b.hakiRuntime.active,eyeFX:b.hakiRuntime.eyeFX,dodgeFX:b.hakiRuntime.dodgeFX,kingFX:b.hakiRuntime.kingFX,kingOrigin:b.hakiRuntime.kingOrigin}:null,
  combatEvents:visualEvents(b,now.getTime()),projectiles:visualProjectiles(b)};
}
export async function readDuel(c:PoolClient,id:string,sessionId?:string,options:{readOnly?:boolean}={}){
 if(!await duelAvailable(c))return null;
 if(!options.readOnly)await touchDuelPresence(c,id,sessionId);
 const now=await clock(c),current=await mine(c,id),room=current?.state;
 const invites=(await c.query(`SELECT i.id,i.sender_id,i.target_id,i.rules,i.expires_at,s.name sender_name,s.class_id sender_class,s.faction_id sender_faction,
  t.name target_name,t.class_id target_class,t.faction_id target_faction FROM mare_game.duel_invites i
  JOIN mare_game.characters s ON s.id=i.sender_id JOIN mare_game.characters t ON t.id=i.target_id
  WHERE (i.sender_id=$1 OR i.target_id=$1) AND i.status='pending' AND i.expires_at>$2 ORDER BY i.created_at DESC LIMIT 16`,[id,now])).rows.map(r=>({id:r.id,rules:r.rules,expiresAt:r.expires_at.toISOString(),
   challenger:{id:r.sender_id,name:r.sender_name,classId:r.sender_class,factionId:r.sender_faction},target:{id:r.target_id,name:r.target_name,classId:r.target_class,factionId:r.target_faction}}));
 const peers=room&&room.phase!=='preparing'?(Object.values(room.actors) as any[]).map(a=>publicActor(a,room,now)):[];
 const self=room?.actors?.[id],stats=self?combat().context(room,id,now.getTime()).stats:null;if(self)self.battle.mobs=[];
 const prior=room?null:(await c.query("SELECT id,state FROM mare_game.duel_matches WHERE (challenger_id=$1 OR opponent_id=$1) AND ended_at IS NOT NULL ORDER BY ended_at DESC,id DESC LIMIT 1",[id])).rows[0];
 const result=prior?{matchId:prior.id,winnerId:prior.state.winnerId??null,result:prior.state.winnerId?(prior.state.winnerId===id?'win':'loss'):
  ['unavailable','interrupted'].includes(prior.state.reason)?'cancelled':'draw',reason:prior.state.reason,finishedAt:new Date(prior.state.finishedAt).toISOString()}:null;
 return {available:true,serverNow:now.toISOString(),incoming:invites.filter(i=>i.target.id===id),outgoing:invites.filter(i=>i.challenger.id===id),
  arena:room?{id:room.id,mapId,phase:room.phase,startsAt:new Date(room.startsAt).toISOString(),endsAt:new Date(room.endsAt).toISOString(),rules:room.rules,selfId:id,opponentId:room.challengerId===id?room.opponentId:room.challengerId}:null,
  self:stats?{id,stats}:null,peers,result};
}
/** Shared room locks partition independent duels across dedicated PvP workers. */
export async function tickDuels(pool:Pool,assignment?:SimulationPartition,budgetMs=Infinity){
 const shard=partition(assignment),began=Date.now(),visited:string[]=[],c=await pool.connect();let completed=0;
 try{
  if(!await duelAvailable(c))return 0;
  while(visited.length<32&&Date.now()-began<budgetMs){
   try{
    await c.query('BEGIN');await c.query("SET LOCAL statement_timeout='5000ms'; SET LOCAL lock_timeout='250ms'");
    const row=(await c.query(`SELECT id,state,tick_at FROM mare_game.duel_matches WHERE ended_at IS NULL
     AND tick_at<clock_timestamp()-interval '40 milliseconds' AND NOT(id=ANY($3::uuid[]))
     AND mod(hashtextextended(id::text,438100)&2147483647,$2::bigint)=$1::bigint ORDER BY tick_at,id LIMIT 1 FOR UPDATE SKIP LOCKED`,[shard.index,shard.count,visited])).rows[0] as Row|undefined;
    if(!row){await c.query('COMMIT');break;}visited.push(row.id);
    await advance(c,row,await clock(c));await c.query('COMMIT');completed++;
   }catch(error){await c.query('ROLLBACK');if(!['55P03','57014','40P01','duel_player_busy'].includes((error as {code?:string}).code??''))throw error;if(!visited.length)break;}
  }return completed;
 }finally{c.release();}
}
