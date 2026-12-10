import {displayTitles} from './display-titles.js';
import {weeklyBossLootRules} from './weekly-boss-loot.js';
import {readDailySwords,openDailySwords} from './daily-sword-event.js';
import {openScheduledWeeklyBoss} from './weekly-boss-scheduler.js';
import {publicWeeklyBossSchedule,type WeeklyBossId} from './weekly-boss-schedule.js';
import type {PoolClient} from 'pg';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import type {CharacterCommand,CharacterState,WorldSnapshot} from '@mare/shared';
import {AuthFault} from '../auth/errors.js';
import {readBattle,readBattleRows,storeBattle} from './battle.js';
import {readWorld,readWorlds,storeWorld} from './world.js';
import {readCombatInputs,readCombatProjectionInputs} from './combat-inputs.js';
import {readHierarchyTiers} from './hierarchy.js';
import {publicPetVisibility,publicAttackPose,publicBariBarriers,publicFruitVisual,publicRecentAttackPoses,publicRecentImpacts,publicOutfit} from './peer-appearance.js';
import {lockPeer} from './party.js';
import {weeklyBossAvailable,weeklyOperator,weeklyRoom,weeklyRoster,weeklyAudit,authorizeWeeklyBoss} from './weekly-boss-store.js';
const require=createRequire(import.meta.url),A=require('../../../../akainu-combat.js'),D=require('../../../../weekly-admirals.js'),R=require('../../../../weekly-boss-rules.cjs'),E=require('../../../../world-battle.cjs'),maps=require('../../../../world-catalog.cjs').load;
type WeeklyCommand=Extract<CharacterCommand,{action:'weeklyBoss.execute'}>;
async function now(c:PoolClient):Promise<Date>{return (await c.query('SELECT clock_timestamp() now')).rows[0].now;}
export async function weeklyInputs(c:PoolClient,ids:string[],includeCosmetics=false,readOnly=false){
 const read=readOnly?readCombatProjectionInputs:readCombatInputs;
 const batchSize=readOnly?32:4;
 const result=new Map<string,any>();for(let i=0;i<ids.length;i+=batchSize)for(const [id,input]of await read(c,ids.slice(i,i+batchSize),includeCosmetics))result.set(id,input);return result;
}
function navigation(id:string){return maps().maps[id]?maps().navigation(id):null;}
function rehearsalConfig(profile:unknown){
 const nav=navigation('quest-dungeons');if(!nav)throw new AuthFault(409,'weekly_boss_test_map_unavailable');
 const entry={...nav.map.spawn},spawn=nav.nearest({x:entry.x,y:entry.y-180});
 if(!spawn||!nav.projectileClear(entry,spawn))throw new AuthFault(409,'weekly_boss_spawn_blocked');
 return {mapId:'quest-dungeons',spawn,entry,maxPlayers:2,minLevel:1,durationMinutes:15,balanceApproved:false,profile};
}
async function bump(c:PoolClient,id:string){await c.query('UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=$1 AND state_version<9007199254740991',[id]);}
/** Caller owns the event row and peer character/session locks. Test state is restored,
 * never converted into normal progress; official players return safely to the port. */
export async function leaveWeeklyBoss(c:PoolClient,id:string){
 const member=(await c.query('SELECT * FROM mare_game.weekly_boss_members WHERE character_id=$1',[id])).rows[0];if(!member)return;
 const row=await weeklyRoom(c,member.event_id),at=await now(c);let b=await readBattle(c,id),w:WorldSnapshot;
 if(row?.mode==='test'){
  b=member.return_battle;w=member.return_world;
 }else{
  const rules=maps(),nav=rules.navigation('lobby');
  w={rulesetId:'original-world-v1',rulesHash:rules.rulesHash,mapId:'lobby',area:null,position:{...nav.map.spawn},path:[],speed:0,direction:'front',serverNow:at.toISOString(),motionUntil:at.toISOString()};
  if(b){b.area=null;b.mobs=[];}
 }
 await c.query('DELETE FROM mare_game.weekly_boss_members WHERE character_id=$1',[id]);
 if(b){delete b.weeklyBossInstanceId;delete b.weeklyBossTest;delete b.weeklyFrozenUntil;delete b.weeklyLastImpact;E.cancel(b);E.resetHaki(b);b.talents=null;await storeBattle(c,id,b,false);}
 await storeWorld(c,id,{...w!,path:[],speed:0,serverNow:at.toISOString(),motionUntil:at.toISOString()});
 await c.query('UPDATE mare_game.character_battles SET tick_at=$2 WHERE character_id=$1',[id,at]);await bump(c,id);
}
async function join(c:PoolClient,id:string,row:any,epoch:number,state:CharacterState){
 const operator=await weeklyOperator(c,id),at=await now(c);
 if(row.status!=='active'||row.opened_at>at||row.closes_at<=at||(row.mode==='test'&&!operator))throw new AuthFault(404,'weekly_boss_event_unavailable');
 const existing=(await c.query('SELECT event_id FROM mare_game.weekly_boss_members WHERE character_id=$1',[id])).rows[0];
 if(existing){if(existing.event_id===row.id)return;throw new AuthFault(409,'weekly_boss_already_joined');}
 const w=await readWorld(c,id,at),b=await readBattle(c,id),config=row.config;
 if(!w||!b||b.hp<=0||b.partyInstanceId||b.prison||b.dungeon||w.mapId!=='lobby')throw new AuthFault(409,'weekly_boss_return_to_port');
 if(row.mode==='test'&&(await c.query('SELECT 1 FROM mare_game.party_members WHERE character_id=$1',[id])).rowCount)throw new AuthFault(409,'weekly_boss_test_leave_party');
 if(row.mode==='test'&&state.level<config.minLevel)throw new AuthFault(409,'weekly_boss_level_required');
 const members=(await c.query('SELECT count(*)::int n FROM mare_game.weekly_boss_members WHERE event_id=$1',[row.id])).rows[0].n;
 if(row.map_id!=='arena-espadachins'&&members>=config.maxPlayers)throw new AuthFault(409,'weekly_boss_full');
 if(row.boss_id==='akainu'&&Object.keys(row.simulation.contributions).length>=256&&!row.simulation.contributions[id])throw new AuthFault(409,'weekly_boss_full');
 const entry=config.entries?.[members%config.entries.length]??config.entry;
 const nav=navigation(row.map_id);if(!nav||!nav.walkable(entry.x,entry.y))throw new AuthFault(409,'weekly_boss_map_unavailable');
 await c.query('INSERT INTO mare_game.weekly_boss_members(character_id,event_id,control_epoch,return_world,return_battle) VALUES($1,$2,$3,$4,$5)',[id,row.id,epoch,JSON.stringify(w),JSON.stringify(b)]);
 E.cancel(b);E.resetHaki(b);b.talents=null;b.area=row.map_id;b.weeklyBossInstanceId=row.id;b.weeklyBossTest=row.mode==='test';b.mobs=row.simulation.mobs;
 await storeBattle(c,id,b,false);
 await storeWorld(c,id,{...w,mapId:row.map_id,area:row.map_id,position:{...entry},path:[],speed:0,direction:'back',serverNow:at.toISOString(),motionUntil:at.toISOString()});
 await c.query('UPDATE mare_game.character_battles SET tick_at=$2,control_epoch=$3 WHERE character_id=$1',[id,at,epoch]);
}
/** One authenticated command family; no raw damage, HP, clocks or rewards supplied by clients. */
export async function executeWeeklyBoss(c:PoolClient,id:string,input:WeeklyCommand,state:CharacterState){
 if(!await weeklyBossAvailable(c))throw new AuthFault(503,'weekly_boss_unavailable');
 if(state.version>=Number.MAX_SAFE_INTEGER)throw new AuthFault(503,'state_version_exhausted');
 const p=input.payload;await authorizeWeeklyBoss(c,id,p.op);const account=await weeklyOperator(c,id);let receipt:{eventId?:string;revision?:number}={};
 if(p.op==='configure'||p.op==='activate'||p.op==='test'){
  const settings=(await c.query("SELECT * FROM mare_game.weekly_boss_settings WHERE boss_id='akainu' FOR UPDATE")).rows[0];
  const bossId=p.bossId??'akainu',slots=D.profiles(settings.config);
  if(!D.valid(bossId))throw new AuthFault(400,'weekly_boss_config_invalid');
  if(p.op!=='test'&&p.revision!==settings.revision)throw new AuthFault(409,'weekly_boss_revision_conflict');
  if(p.op==='configure'){
   if((await c.query("SELECT 1 FROM mare_game.weekly_boss_events WHERE boss_id='akainu' AND mode='official' AND status='active'")).rowCount)throw new AuthFault(409,'weekly_boss_already_active');
   const config={...p.config,profile:A.validateProfile(D.balanceProfile(bossId,p.config.profile))};
   await c.query("UPDATE mare_game.weekly_boss_settings SET revision=revision+1,config=$1 WHERE boss_id='akainu'",[JSON.stringify(D.withProfile(settings.config,bossId,config))]);
   receipt={revision:settings.revision+1};await weeklyAudit(c,'configure',account,null,{revision:receipt.revision,bossId});
  }else if(p.op==='activate'){
   const row=await openScheduledWeeklyBoss(c,bossId as WeeklyBossId,settings.config,await now(c));
   if(row.status!=='active')throw new AuthFault(409,'weekly_boss_occurrence_closed');
   receipt={eventId:row.id};
  }else{
   const selected=slots[bossId];
   if(!selected?.balanceApproved)throw new AuthFault(409,'weekly_boss_config_required');
   const profile=A.validateProfile(D.balanceProfile(bossId,selected.profile));
   const config={...rehearsalConfig(profile),profile,admiralId:bossId},mode='test';
   let row=(await c.query("SELECT *,clock_timestamp() now FROM mare_game.weekly_boss_events WHERE boss_id='akainu' AND mode=$1 AND status='active' FOR UPDATE",[mode])).rows[0];
   if(row&&row.config.admiralId!==bossId)throw new AuthFault(409,'weekly_boss_already_active');
   if(!row){
    const at=await now(c),key=randomUUID(),end=new Date(Math.min(at.getTime()+config.durationMinutes*60000,R.cycleEnd(at.getTime())));
    const boss=D.initialize(A.create({id:randomUUID(),x:config.spawn.x,y:config.spawn.y,profile:config.profile,now:at.getTime()}),bossId);boss.balanceVersion=E.balanceVersion;
    const room={id:key,mapId:config.mapId,config,mode,rulesVersion:1,mobs:[boss],contributions:{}};
    row=(await c.query("INSERT INTO mare_game.weekly_boss_events(id,mode,map_id,cycle_key,config,simulation,created_by,opened_at,closes_at,tick_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$8) RETURNING *",[key,mode,config.mapId,R.cycleKey(at.getTime()),JSON.stringify(config),JSON.stringify(room),account,at,end])).rows[0];
    await weeklyAudit(c,p.op,account,key,{mode,bossId});
   }
   await join(c,id,row,input.control.epoch,state);receipt={eventId:row.id};
  }
 }else if(p.op==='join-swords'){
  const row=await openDailySwords(c,id);
  await join(c,id,row,input.control.epoch,state);receipt={eventId:row.id};
 }else if(p.op==='join'){
  const row=(await c.query('SELECT * FROM mare_game.weekly_boss_events WHERE id=$1 FOR UPDATE',[p.eventId])).rows[0];if(!row)throw new AuthFault(404,'weekly_boss_event_unavailable');
  await join(c,id,row,input.control.epoch,state);receipt={eventId:row.id};
 }else if(p.op==='leave'){
  await leaveWeeklyBoss(c,id);
 }else if(p.op==='cancel'){
  const row=(await c.query('SELECT * FROM mare_game.weekly_boss_events WHERE id=$1 FOR UPDATE',[p.eventId])).rows[0];
  if(!row||row.status!=='active')throw new AuthFault(409,'weekly_boss_event_unavailable');
  if(p.version!==row.version)throw new AuthFault(409,'weekly_boss_revision_conflict');
  const roster=await weeklyRoster(c,row.id);for(const m of roster)if(m.character_id!==id)await lockPeer(c,m);
  await c.query("UPDATE mare_game.weekly_boss_events SET status='cancelled',ended_at=clock_timestamp(),version=version+1 WHERE id=$1",[row.id]);
  for(const m of roster)await leaveWeeklyBoss(c,m.character_id);
  await weeklyAudit(c,'cancel',account,row.id);receipt={eventId:row.id};
 }
 if(p.op!=='leave')await bump(c,id);return receipt;
}
/** Read only public event information; heartbeat cannot prolong a revoked/stale lease. */
export async function touchWeeklyBossPresence(c:PoolClient,id:string,sessionId:string,at?:Date){
 if(!await weeklyBossAvailable(c))return;
 await c.query(`UPDATE mare_game.weekly_boss_members m SET last_seen=COALESCE($3::timestamptz,clock_timestamp()) FROM mare_game.character_control cc JOIN mare_game.app_sessions s ON s.id=cc.session_id JOIN mare_game.accounts a ON a.id=s.account_id WHERE m.character_id=$1 AND m.last_seen<clock_timestamp()-interval '2 seconds' AND cc.character_id=m.character_id AND cc.expires_at>clock_timestamp() AND s.kind='play' AND s.revoked_at IS NULL AND s.expires_at>clock_timestamp() AND s.idle_expires_at>clock_timestamp() AND s.provider_valid_until>clock_timestamp() AND s.account_epoch=a.auth_epoch AND s.id=$2`,[id,sessionId,at??null]);
}
export async function readWeeklyBoss(c:PoolClient,id:string,sessionId:string,options:{readOnly?:boolean}={}){
 if(!await weeklyBossAvailable(c))return null;
 const context=(await c.query(`SELECT clock_timestamp() now,
 EXISTS(SELECT 1 FROM mare_game.weekly_boss_operators o JOIN mare_game.characters ch ON ch.account_id=o.account_id WHERE ch.id=$1) can_manage,
 EXISTS(SELECT 1 FROM mare_game.weekly_boss_members WHERE character_id=$1) member,
 EXISTS(SELECT 1 FROM mare_game.weekly_boss_events WHERE boss_id='akainu' AND mode='official' AND status='active' AND opened_at<=clock_timestamp() AND closes_at>clock_timestamp()) public_active,
 (SELECT cycle_key::text FROM mare_game.weekly_boss_entitlements WHERE character_id=$1 ORDER BY cycle_key DESC LIMIT 1) cycle,
 (SELECT config FROM mare_game.weekly_boss_settings WHERE boss_id='akainu') settings_config,
 (SELECT jsonb_build_object('cycle',cycle_key,'status',status,'openedAt',opened_at,'endsAt',closes_at,'minLevel',1,'bossId',config->>'admiralId')
  FROM mare_game.weekly_boss_events WHERE boss_id='akainu' AND mode='official' ORDER BY opened_at DESC LIMIT 1) last_official`,[id])).rows[0];
 // Closed events must not add N+1 queries or a changing clock to unrelated state.
 const daily=await readDailySwords(c,context.now);
 const last=context.last_official;
 const recentOfficial=last?.cycle===R.cycleKey(context.now)?{...last,bossId:D.valid(last.bossId)?last.bossId:'akainu'}:null;
 const publicProfiles=D.profiles(context.settings_config);
 const admiralMinLevels=Object.fromEntries(D.ids.map((bossId:string)=>[bossId,publicProfiles[bossId]?1:null]));
 const legacyConfig=context.settings_config?.admiralsVersion===1?context.settings_config.legacyConfig:context.settings_config;
 const schedule=publicWeeklyBossSchedule(context.now.getTime(),publicProfiles);
 const publicInfo={daily,lootRules:weeklyBossLootRules,recentOfficial,akainuMinLevel:admiralMinLevels.akainu??(legacyConfig?1:null),admiralMinLevels,schedule};
 if(!context.can_manage&&!context.member&&!context.public_active)return {canManage:false,...publicInfo,events:[],current:null,peers:[],serverNow:null,rewardPendingCycle:context.cycle??null};
 const canManage=!!context.can_manage,at:Date=context.now;
 if(!options.readOnly)await touchWeeklyBossPresence(c,id,sessionId,at);
 const current=(await c.query('SELECT e.*,(SELECT count(*)::int FROM mare_game.weekly_boss_members roster WHERE roster.event_id=e.id) members FROM mare_game.weekly_boss_members m JOIN mare_game.weekly_boss_events e ON e.id=m.event_id WHERE m.character_id=$1',[id])).rows[0];
 const rows=(await c.query("SELECT id,boss_id,mode,map_id,status,version,opened_at,closes_at,config,simulation->'mobs'->0 boss,(SELECT count(*)::int FROM mare_game.weekly_boss_members WHERE event_id=e.id) members FROM mare_game.weekly_boss_events e WHERE boss_id='akainu' AND status='active' AND opened_at<=$1 AND closes_at>$1 AND (mode='official' OR $2) ORDER BY opened_at LIMIT 2",[at,canManage])).rows;
 const view=(r:any)=>{
  const boss=r.boss??r.simulation?.mobs?.[0];
  // The event row keeps its weekly family ID. The public card uses the selected admiral.
  const bossId=r.boss_id==='akainu'&&D.valid(r.config.admiralId)?r.config.admiralId:r.boss_id;
  return {id:r.id,bossId,mode:r.mode,status:r.status,version:r.version,mapId:r.map_id,openedAt:r.opened_at.toISOString(),endsAt:r.closes_at.toISOString(),maxPlayers:r.map_id==='arena-espadachins'?null:r.config.maxPlayers,minLevel:r.mode==='test'?r.config.minLevel:1,members:r.members??0,boss:{name:boss?.name??D.roster[bossId]?.name??'Akainu',hp:Math.max(0,boss?.hp??0),maxHp:boss?.maxHP??0},rewardsConfigured:r.mode==='official'};
 };
 const settings=canManage?(await c.query("SELECT revision,config FROM mare_game.weekly_boss_settings WHERE boss_id='akainu'")).rows[0]:undefined;
 const profiles=settings?D.profiles(settings.config):null;
 const arena=settings?require('../../../../world-map-exports.js').get('marineford'):null;
 const defaults=arena?.weeklyBossSpawn&&arena.spawn?Object.fromEntries(D.ids.map((bossId:string)=>[bossId,D.defaultConfig(bossId,{spawn:arena.weeklyBossSpawn,entry:arena.spawn})])):{};
 const rights={cycle:context.cycle};
 const peers:any[]=[];
 let damageRanking:{name:string;damage:number}[]=[];
 if(current){
  const roster=(await weeklyRoster(c,current.id)).filter(m=>m.connected),ids=roster.map(m=>m.character_id),inputs=await weeklyInputs(c,ids,true,options.readOnly),worlds=await readWorlds(c,ids,at),battles=await readBattleRows(c,ids),titles=await displayTitles(c,ids);
  const ranked:{id:string;damage:number}[]=current.mode==='official'&&current.map_id==='marineford'&&
   current.status==='active'&&current.closes_at>at&&current.simulation?.mobs?.[0]?.hp>0
   ?R.damageRanking(current.simulation.contributions):[];
  const publicIds=[...new Set([...ids,...ranked.map(entry=>entry.id)])];
  const names=new Map((await c.query('SELECT id,name,class_id,faction_id FROM mare_game.characters WHERE id=ANY($1::uuid[])',[publicIds])).rows.map(r=>[r.id,r]));
  damageRanking=ranked.flatMap(({id,damage})=>{
   const name=names.get(id)?.name;
   return name?[{name,damage}]:[];
  });
  const tiers=await readHierarchyTiers(c,ids);
  for(const m of roster){const input=inputs.get(m.character_id),b=battles.get(m.character_id)?.simulation,w=worlds.get(m.character_id);if(!input||!b||!w||b.weeklyBossInstanceId!==current.id)continue;const f=input.fighter(b),n=names.get(m.character_id);
   const attackPose=publicAttackPose(b,w,n.class_id);
   peers.push({id:m.character_id,displayTitle:titles.get(m.character_id),name:n.name,classId:n.class_id,factionId:n.faction_id,hierarchyTier:tiers.get(m.character_id)??null,level:input.state.level,hp:Math.max(0,b.hp),maxHp:f.maxHp,connected:true,world:w,instanceId:current.id,...publicOutfit(input.appearance,input.preferences,input.inventory?.equipment??null,input.cosmetics,input.equippedPetId),...publicPetVisibility(b),attackPose,attackPoses:publicRecentAttackPoses(b,w,n.class_id),impacts:publicRecentImpacts(b,w),fruitVisual:publicFruitVisual(b,w),bariBarriers:publicBariBarriers(b,w),action:attackPose?'attack':'idle',fruitId:f.rulesetId==='original-character-v1'?f.fruitId:null,zoanTransformed:b.fruit?.transformed===true,haki:b.hakiRuntime?{active:b.hakiRuntime.active,eyeFX:b.hakiRuntime.eyeFX,dodgeFX:b.hakiRuntime.dodgeFX,kingFX:b.hakiRuntime.kingFX,kingOrigin:b.hakiRuntime.kingOrigin}:null});
  }
 }
 return {canManage,...publicInfo,events:rows.map(view),current:current?{...view(current),damageRanking}:null,peers,serverNow:at.toISOString(),rewardPendingCycle:rights?.cycle??null,...(settings?{revision:settings.revision,config:profiles?.akainu??null,profiles,defaults,balance:D.balance,marinefordReady:!!maps().maps.marineford}: {})};
}
