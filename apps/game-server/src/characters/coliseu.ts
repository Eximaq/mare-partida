import {issueBerry} from './berry-economy.js';
import type {PoolClient} from 'pg';
import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';
import {coliseuPayloadSchema,type CharacterCommand,type CharacterState} from '@mare/shared';
import {AuthFault} from '../auth/errors.js';
import {readBattle} from './battle.js';
import {readWorld} from './world.js';
import {readPublicProfileInputs,readPublicProfileInputsBatch} from './combat-inputs.js';
import {publicOutfit} from './peer-appearance.js';
import {projectColiseuActor} from './coliseu-presentation.js';
export {projectColiseuActor} from './coliseu-presentation.js';

const require=createRequire(import.meta.url);
const R=require('../../../../coliseu-rules.js'),C=require('../../../../coliseu-combat.cjs');
const H=require('../../../../hierarchy-system.js');
const appearance=require('../../../../character-appearance.js');
const emptyHallTtlMs=30000;
type Command=Extract<CharacterCommand,{action:'coliseu.execute'}>;
type Faction='all'|'pirate'|'marine'|'revolutionary'|'government';
const supported=new WeakSet<PoolClient>();
export async function coliseuAvailable(c:PoolClient){
 if(supported.has(c))return true;
 const present=!!(await c.query("SELECT to_regclass('mare_game.coliseu_matches') present")).rows[0].present;
 if(present)supported.add(c);return present;
}
async function context(c:PoolClient){
 if(!await coliseuAvailable(c))throw new AuthFault(503,'coliseu_unavailable');
 const row=(await c.query('SELECT season_anchor,season_days,clock_timestamp() now FROM mare_game.coliseu_settings WHERE id=true')).rows[0];
 if(!row)throw new AuthFault(503,'coliseu_unavailable');
 const now:Date=row.now,season=R.season(now.getTime(),row.season_anchor.getTime(),row.season_days),day=R.day(now.getTime());
 await c.query('INSERT INTO mare_game.coliseu_seasons(id,number,starts_at,ends_at) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',[season.id,season.number,season.startsAt,season.endsAt]);
 const stored=(await c.query('SELECT starts_at,ends_at FROM mare_game.coliseu_seasons WHERE id=$1',[season.id])).rows[0];
 if(stored.starts_at.toISOString()!==season.startsAt||stored.ends_at.toISOString()!==season.endsAt)throw new AuthFault(503,'coliseu_calendar_changed');
 return {now,season,day};
}
async function identity(c:PoolClient,id:string){
 return (await c.query(`SELECT ch.id,ch.account_id,ch.name,ch.class_id,ch.faction_id,p.level,coalesce(h.tier,1) hierarchy_tier
  FROM mare_game.characters ch JOIN mare_game.character_progression p ON p.character_id=ch.id
  LEFT JOIN mare_game.character_hierarchy h ON h.character_id=ch.id WHERE ch.id=$1`,[id])).rows[0];
}
async function entry(c:PoolClient,id:string,seasonId:string){
 return (await c.query('SELECT points::float8 points,wins,losses,draws,public_profile FROM mare_game.coliseu_entries WHERE character_id=$1 AND season_id=$2',[id,seasonId])).rows[0]
  ??{points:0,wins:0,losses:0,draws:0,public_profile:{}};
}
function profile(who:any,input:any,points:number,fighter?:any){
 const f=fighter??(input?.inventory?input.fighter({haki:input.hakiState??{unlocked:false},mobs:[]},false,true):null);
 return {id:who.id,name:who.name,classId:f?.classId??who.class_id,factionId:f?.factionId??who.faction_id,
  level:input?.state.level??who.level,hierarchy:H.title(who.faction_id,who.hierarchy_tier),hierarchyTier:who.hierarchy_tier,
  power:f?.stats?Math.max(0,Math.min(1000000000,Math.floor(f.stats.power))):0,points,elo:R.elo(points),
  ...(input?publicOutfit(input.appearance,input.preferences,input.inventory?.equipment,input.cosmetics):{})};
}
export function projectColiseuRanking(row:any){
 const stored=row.public_profile??{};
 return {id:row.character_id,position:row.position,name:row.name,classId:row.class_id,factionId:row.faction_id,level:row.level,
  hierarchy:H.title(row.faction_id,row.hierarchy_tier),power:stored.power??0,points:row.rating,elo:R.elo(row.rating),wins:row.wins,losses:row.losses,draws:row.draws,
  ...publicOutfit(stored.appearance96?appearance.normalize(stored.appearance96):undefined,{hideHeadgear:stored.hideHeadgear===true},stored.equipment,stored.cosmetics)};
}
async function active(c:PoolClient,id:string,now:Date){
 const row=(await c.query(`SELECT id,season_id,points_before::float8 points_before,created_at,active_until,duration_ms FROM mare_game.coliseu_matches
  WHERE challenger_id=$1 AND active_until>$2 ORDER BY active_until DESC LIMIT 1`,[id,now])).rows[0];
 return row?{id:row.id,seasonId:row.season_id,pointsBefore:row.points_before,startedAt:row.created_at.toISOString(),endsAt:row.active_until.toISOString(),durationMs:row.duration_ms}:null;
}
export async function assertColiseuAllowed(c:PoolClient,id:string,action:string){
 if(action==='state.sync'||action==='coliseu.execute'||action==='profile.title'||action==='profile.preferences'||/^(friend|contact|message|mail)\./.test(action))return;
 if(!await coliseuAvailable(c))return;
 if((await c.query('SELECT 1 FROM mare_game.coliseu_matches WHERE challenger_id=$1 AND active_until>clock_timestamp() LIMIT 1',[id])).rowCount)
  throw new AuthFault(409,'coliseu_combat_locked');
}
async function bump(c:PoolClient,id:string){
 if(!(await c.query('UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=$1 AND state_version<9007199254740991',[id])).rowCount)
  throw new AuthFault(503,'state_version_exhausted');
}
function frozenFighter(who:any,input:any,points:number){
 if(!input?.inventory)return null;
 const haki=structuredClone(input.hakiState??{unlocked:false});
 // Fresh life/energy and cooldowns; no PVE temporary talent states or territory
 // bonus leak into ranked combat. The saved Haki configuration remains valid.
 const f=input.fighter({haki,mobs:[]},false,true);
 if(f.rulesetId!=='original-character-v1')return null;
 return {who,input,public:profile(who,input,points,f),combat:{id:who.id,name:who.name,classId:f.classId,factionId:f.factionId,
  level:input.state.level,stats:f.stats,baseStats:f.baseStats,fruitId:f.fruitId,build:input.talents.build,haki,preferences:input.preferences}};
}
/** Load bounded pages only as needed. A sparse first page must not hide a
 * compatible real player later in the elo range; no unbounded account scan. */
export async function chooseColiseuOpponent(self:any,loadPage:(offset:number,limit:number)=>Promise<{candidates:any[];hasMore:boolean}>,options:any={}){
 const candidates:any[]=[];
 for(let offset=0;offset<256;offset+=64){
  const page=await loadPage(offset,64);candidates.push(...page.candidates);
  const best=R.chooseOpponent(self,candidates,{...options,random:()=>0});
  if(best&&Math.abs(best.points-self.points)<=R.policy.preferredEloGap&&Math.max(best.power/self.power,self.power/best.power)<=R.policy.preferredPowerRatio)
   return R.chooseOpponent(self,candidates,options);
  if(!page.hasMore)break;
 }
 return R.chooseOpponent(self,candidates,options);
}
export async function chooseColiseuHall(self:any,loadPage:(offset:number,limit:number)=>Promise<{candidates:any[];hasMore:boolean}>,options:any={}){
 const candidates:any[]=[],recent=new Set(options.recentIds??[]);
 for(let offset=0;offset<256;offset+=64){
  const page=await loadPage(offset,64);candidates.push(...page.candidates);
  const hall=R.opponentHall(self,candidates,options);
  if(hall.length===5&&hall.every((p:any)=>!recent.has(p.id)&&Math.abs(p.points-self.points)<=R.policy.preferredEloGap&&Math.max(p.power/self.power,self.power/p.power)<=R.policy.preferredPowerRatio))return hall;
  if(!page.hasMore)break;
 }
 return R.opponentHall(self,candidates,options);
}
async function loadCandidates(c:PoolClient,rows:any[]){
 const candidates:any[]=[];
 for(let n=0;n<rows.length;n+=32){
  const group=rows.slice(n,n+32),loaded=await readPublicProfileInputsBatch(c,group.map(r=>r.id));
  for(const row of group){const fighter=frozenFighter(row,loaded.get(row.id),row.points);if(fighter)candidates.push({...fighter.public,accountId:row.account_id,fighter});}
 }
 return candidates;
}
async function issueHall(c:PoolClient,id:string,mine:any,seasonId:string){
 const rows=(await c.query(`SELECT ch.id,ch.account_id,ch.name,ch.class_id,ch.faction_id,p.level,coalesce(h.tier,1) hierarchy_tier,
  coalesce(e.points,0)::float8 points FROM mare_game.characters ch
  JOIN mare_game.character_progression p ON p.character_id=ch.id
  JOIN mare_game.game_inventory i ON i.character_id=ch.id
  JOIN mare_game.character_profile pr ON pr.character_id=ch.id AND pr.preferences IS NOT NULL
  LEFT JOIN mare_game.character_hierarchy h ON h.character_id=ch.id
  LEFT JOIN mare_game.coliseu_entries e ON e.character_id=ch.id AND e.season_id=$3
  WHERE ch.id<>$1 AND ch.account_id<>$2 AND abs(coalesce(e.points,0)-$4::bigint)<=$6
  ORDER BY abs(coalesce(e.points,0)-$4::bigint),abs(p.level-$5),ch.id LIMIT 256`,[id,mine.who.account_id,seasonId,mine.public.points,mine.public.level,R.policy.maxEloGap])).rows;
 const recent=(await c.query('SELECT defender_id FROM mare_game.coliseu_matches WHERE challenger_id=$1 ORDER BY created_at DESC,id DESC LIMIT 3',[id])).rows.map(r=>r.defender_id);
 return chooseColiseuHall({...mine.public,accountId:mine.who.account_id},async(offset,limit)=>({
  candidates:await loadCandidates(c,rows.slice(offset,offset+limit)),hasMore:offset+limit<rows.length,
 }),{recentIds:recent});
}
async function storedHall(c:PoolClient,id:string){
 return (await c.query('SELECT id,season_id,day::text AS "day",attempt,opponent_ids,created_at FROM mare_game.coliseu_opponent_halls WHERE character_id=$1',[id])).rows[0];
}
function currentHall(hall:any,seasonId:string,day:string,used:number){
 return !!hall&&hall.season_id===seasonId&&hall.day===day&&hall.attempt===used;
}
async function hallCandidates(c:PoolClient,ids:string[],seasonId:string){
 if(!ids.length)return [];
 const rows=(await c.query(`SELECT ch.id,ch.account_id,ch.name,ch.class_id,ch.faction_id,p.level,coalesce(h.tier,1) hierarchy_tier,
  coalesce(e.points,0)::float8 points FROM mare_game.characters ch JOIN mare_game.character_progression p ON p.character_id=ch.id
  LEFT JOIN mare_game.character_hierarchy h ON h.character_id=ch.id
  LEFT JOIN mare_game.coliseu_entries e ON e.character_id=ch.id AND e.season_id=$2
  WHERE ch.id=ANY($1::uuid[])`,[ids,seasonId])).rows;
 const loaded=new Map((await loadCandidates(c,rows)).map(p=>[p.id,p]));
 return ids.flatMap(id=>loaded.has(id)?[loaded.get(id)]:[]);
}
function compatible(mine:any,other:any){
 return R.opponentHall({...mine.public,accountId:mine.who.account_id},[other]).length===1;
}
async function readHall(c:PoolClient,id:string,mine:any,seasonId:string,day:string,used:number,now:Date){
 let hall=await storedHall(c,id),candidates:any[]=[];
 const current=currentHall(hall,seasonId,day,used);
 // Empty populations must not scan up to 256 builds and rewrite a hall on
 // every HUD poll. Day, season and attempt changes bypass this short cache.
 if(current&&!hall.opponent_ids.length&&now.getTime()-hall.created_at.getTime()<emptyHallTtlMs)
  return {hall:{id:hall.id},opponents:[]};
 if(current)candidates=await hallCandidates(c,hall.opponent_ids,seasonId);
 if(!current||!candidates.some(p=>compatible(mine,p))){
  candidates=await issueHall(c,id,mine,seasonId);
  // Reads already hold the character command lock. Preserve every offered ID
  // while any rival is eligible; renew only an exhausted/unusable selection.
  hall={id:randomUUID(),season_id:seasonId,day,attempt:used,opponent_ids:candidates.map(p=>p.id)};
  await c.query(`INSERT INTO mare_game.coliseu_opponent_halls(character_id,id,season_id,day,attempt,opponent_ids,created_at)
   VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(character_id) DO UPDATE SET id=EXCLUDED.id,season_id=EXCLUDED.season_id,
   day=EXCLUDED.day,attempt=EXCLUDED.attempt,opponent_ids=EXCLUDED.opponent_ids,created_at=EXCLUDED.created_at`,[id,hall.id,seasonId,day,used,hall.opponent_ids,now]);
 }
 return {hall:{id:hall.id},opponents:candidates.map(p=>({...p.fighter.public,available:compatible(mine,p)}))};
}
async function challenge(c:PoolClient,id:string,input:Command,_state:CharacterState){
 if(input.payload.op!=='challenge')throw new AuthFault(400,'invalid_request');
 const {now,season,day}=await context(c);
 if(!season.open)throw new AuthFault(409,'coliseu_season_not_started');
 if(await active(c,id,now))throw new AuthFault(409,'coliseu_match_in_progress');
 const daily=(await c.query('SELECT used FROM mare_game.coliseu_daily WHERE character_id=$1 AND day=$2',[id,day.key])).rows[0]?.used??0;
 if(daily>=R.policy.dailyChallenges)throw new AuthFault(409,'coliseu_daily_limit');
 const battle=await readBattle(c,id),world=await readWorld(c,id,now);
 if(!battle||!world||world.mapId!=='lobby'||battle.area!==null||battle.hp<=0||battle.partyInstanceId||battle.weeklyBossInstanceId||battle.chroniclesInstanceId||battle.godValleyInstanceId||battle.prison||battle.dungeon)
  throw new AuthFault(409,'coliseu_return_to_port');
 const hall=await storedHall(c,id);
 if(!currentHall(hall,season.id,day.key,daily)||hall.id!==input.payload.hallId)throw new AuthFault(409,'coliseu_hall_changed');
 if(!hall.opponent_ids.length)throw new AuthFault(409,'coliseu_no_opponent');
 if(!hall.opponent_ids.includes(input.payload.opponentId))throw new AuthFault(409,'coliseu_opponent_unavailable');
 const own=await entry(c,id,season.id),who=await identity(c,id),mine=frozenFighter(who,await readPublicProfileInputs(c,id),own.points);
 if(!mine)throw new AuthFault(409,'coliseu_fighter_unavailable');
 const selected=(await hallCandidates(c,[input.payload.opponentId],season.id))[0];
 if(!selected||!compatible(mine,selected))throw new AuthFault(409,'coliseu_opponent_unavailable');
 const other=selected.fighter,matchId=randomUUID();
 const replay=C.simulate(id,other.who.id,{[id]:mine.combat,[other.who.id]:other.combat},{startedAt:now.getTime(),project:projectColiseuActor});
 const score=R.applyScore(own.points,replay.result,other.public.points),endsAt=new Date(now.getTime()+replay.durationMs);
 Object.assign(replay,{id:matchId,startedAt:now.toISOString(),actors:[mine.public,other.public],pointDelta:score.delta,
  pointsBefore:score.before,pointsAfter:score.after,opponentPoints:other.public.points,automatic:true,potionsAllowed:false});
 // Same character command transaction owns identity, quota, score and immutable
 // replay. A simulation/DB failure rolls all of them back together.
 await c.query('INSERT INTO mare_game.coliseu_daily(character_id,day) VALUES($1,$2) ON CONFLICT DO NOTHING',[id,day.key]);
 if(!(await c.query('UPDATE mare_game.coliseu_daily SET used=used+1 WHERE character_id=$1 AND day=$2 AND used<10 RETURNING used',[id,day.key])).rowCount)
  throw new AuthFault(409,'coliseu_daily_limit');
 await c.query(`INSERT INTO mare_game.coliseu_entries(season_id,character_id,points,wins,losses,draws,public_profile,updated_at)
  VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(season_id,character_id) DO UPDATE SET points=EXCLUDED.points,
  wins=coliseu_entries.wins+EXCLUDED.wins,losses=coliseu_entries.losses+EXCLUDED.losses,draws=coliseu_entries.draws+EXCLUDED.draws,
  public_profile=EXCLUDED.public_profile,updated_at=EXCLUDED.updated_at`,[season.id,id,score.after,replay.result==='win'?1:0,replay.result==='loss'?1:0,replay.result==='draw'?1:0,JSON.stringify(mine.public),now]);
 await c.query(`INSERT INTO mare_game.coliseu_matches(id,season_id,challenger_id,defender_id,request_id,day,created_at,active_until,duration_ms,result,points_before,points_after,point_delta,opponent,replay)
  VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,[matchId,season.id,id,other.who.id,input.requestId,day.key,now,endsAt,replay.durationMs,replay.result,score.before,score.after,score.delta,JSON.stringify(other.public),JSON.stringify(replay)]);
 await bump(c,id);return {matchId};
}
async function claim(c:PoolClient,id:string,input:Command,state:CharacterState){
 if(input.payload.op!=='claim')throw new AuthFault(400,'invalid_request');
 const {now}=await context(c),seasonId=input.payload.seasonId;
 const season=(await c.query('SELECT id,ends_at FROM mare_game.coliseu_seasons WHERE id=$1',[seasonId])).rows[0];
 if(!season)throw new AuthFault(404,'coliseu_reward_unavailable');
 if(now<season.ends_at)throw new AuthFault(409,'coliseu_season_active');
 const row=(await c.query('SELECT points::float8 points,wins,losses,draws FROM mare_game.coliseu_entries WHERE character_id=$1 AND season_id=$2 FOR UPDATE',[id,seasonId])).rows[0];
 if(!row||row.wins+row.losses+row.draws===0)throw new AuthFault(409,'coliseu_reward_unavailable');
 if((await c.query('SELECT 1 FROM mare_game.coliseu_reward_claims WHERE character_id=$1 AND season_id=$2',[id,seasonId])).rowCount)
  throw new AuthFault(409,'coliseu_reward_claimed');
 const reward=R.reward(row.points),berry=(await issueBerry(c,id,input.requestId,'coliseu.claim',reward.berry)).amount,after=BigInt(state.gold)+berry;
 if(after>BigInt(Number.MAX_SAFE_INTEGER))throw new AuthFault(409,'original_currency_limit');
 await c.query(`INSERT INTO mare_game.coliseu_reward_claims(season_id,character_id,request_id,final_points,elo_id,berry,gold_before,gold_after,title_id,skin_pending)
  VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,[seasonId,id,input.requestId,row.points,reward.eloId,berry.toString(),state.gold,after.toString(),reward.titleId,reward.skinStatus==='pending']);
 await c.query('UPDATE mare_game.character_progression SET gold=$2 WHERE character_id=$1',[id,after.toString()]);
 if(reward.titleId)await c.query('INSERT INTO mare_game.character_special_titles(character_id,title_id,label) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[id,reward.titleId,reward.titleName]);
 await bump(c,id);return {seasonId};
}
export async function executeColiseu(c:PoolClient,id:string,input:Command,state:CharacterState){
 if(!coliseuPayloadSchema.safeParse(input.payload).success)throw new AuthFault(400,'invalid_request');
 if(state.version>=Number.MAX_SAFE_INTEGER)throw new AuthFault(503,'state_version_exhausted');
 return input.payload.op==='challenge'?challenge(c,id,input,state):claim(c,id,input,state);
}
export async function readColiseu(c:PoolClient,id:string,faction:Faction='all'){
 if(!['all','pirate','marine','revolutionary','government'].includes(faction))throw new AuthFault(400,'invalid_request');
 const {now,season,day}=await context(c),who=await identity(c,id),own=await entry(c,id,season.id);
 const loaded=await readPublicProfileInputs(c,id),mine=frozenFighter(who,loaded,own.points),self={...(mine?.public??profile(who,loaded,own.points)),wins:own.wins,losses:own.losses,draws:own.draws};
 const position=(await c.query(`SELECT position FROM (SELECT character_id,row_number() OVER(ORDER BY points DESC,wins DESC,updated_at,character_id)::int position
  FROM mare_game.coliseu_entries WHERE season_id=$1 AND wins+losses+draws>0) ranks WHERE character_id=$2`,[season.id,id])).rows[0]?.position??null;
 const rows=(await c.query(`SELECT e.*,e.points::float8 rating,ch.name,ch.class_id,ch.faction_id,p.level,coalesce(h.tier,1) hierarchy_tier,
  row_number() OVER(ORDER BY e.points DESC,e.wins DESC,e.updated_at,ch.id)::int position
  FROM mare_game.coliseu_entries e JOIN mare_game.characters ch ON ch.id=e.character_id
  JOIN mare_game.character_progression p ON p.character_id=ch.id
  LEFT JOIN mare_game.character_hierarchy h ON h.character_id=ch.id
  WHERE e.season_id=$1 AND ($2='all' OR ch.faction_id=$2) AND e.wins+e.losses+e.draws>0
  ORDER BY e.points DESC,e.wins DESC,e.updated_at,ch.id LIMIT 30`,[season.id,faction])).rows;
 const ranking=rows.map(projectColiseuRanking);
 const history=(await c.query(`SELECT id,created_at,opponent,result,point_delta,points_after::float8 points_after,duration_ms
  FROM mare_game.coliseu_matches WHERE challenger_id=$1 ORDER BY created_at DESC,id DESC LIMIT 30`,[id])).rows.map(row=>({id:row.id,createdAt:row.created_at.toISOString(),
  opponent:row.opponent,result:row.result,pointDelta:row.point_delta,pointsAfter:row.points_after,durationMs:row.duration_ms}));
 const used=(await c.query('SELECT used FROM mare_game.coliseu_daily WHERE character_id=$1 AND day=$2',[id,day.key])).rows[0]?.used??0;
 const rewardRows=(await c.query(`SELECT e.season_id,e.points::float8 points,s.number,c.claimed_at,c.skin_pending FROM mare_game.coliseu_entries e
  JOIN mare_game.coliseu_seasons s ON s.id=e.season_id LEFT JOIN mare_game.coliseu_reward_claims c ON c.character_id=e.character_id AND c.season_id=e.season_id
  WHERE e.character_id=$1 AND s.ends_at<=$2 AND e.wins+e.losses+e.draws>0 ORDER BY s.number DESC LIMIT 100`,[id,now])).rows;
 const rewardHistory=rewardRows.map(row=>({seasonId:row.season_id,seasonName:'Temporada '+row.number,elo:R.elo(row.points),...R.reward(row.points),
  claimed:!!row.claimed_at,claimedAt:row.claimed_at?.toISOString()??null,skinPending:row.skin_pending??false}));
 const activeMatch=await active(c,id,now),battle=await readBattle(c,id),world=await readWorld(c,id,now);
 const atPort=!!battle&&world?.mapId==='lobby'&&battle.area===null&&battle.hp>0&&!battle.partyInstanceId&&!battle.weeklyBossInstanceId&&!battle.chroniclesInstanceId&&!battle.godValleyInstanceId&&!battle.prison&&!battle.dungeon;
 const offers=mine&&season.open?await readHall(c,id,mine,season.id,day.key,used,now):{hall:null,opponents:[]};
 const blockedReason=!season.open?'coliseu_season_not_started':activeMatch?'coliseu_match_in_progress':used>=10?'coliseu_daily_limit':!atPort?'coliseu_return_to_port':!mine?'coliseu_fighter_unavailable':!offers.opponents.some(p=>p.available)?'coliseu_no_opponent':null;
 return {serverNow:now.toISOString(),season,self:{...self,position,lastMatchId:history[0]?.id??null},daily:{limit:10,used,remaining:10-used,resetsAt:day.resetsAt},
  ...offers,ranking,history,rewards:R.rewards,pendingRewards:rewardHistory.filter(row=>!row.claimed),rewardHistory,activeMatch,canChallenge:blockedReason===null,challengeBlockedReason:blockedReason,policy:R.policy};
}
export async function readColiseuReplay(c:PoolClient,id:string,matchId:string){
 if(!await coliseuAvailable(c))throw new AuthFault(503,'coliseu_unavailable');
 const row=(await c.query('SELECT replay FROM mare_game.coliseu_matches WHERE id=$1 AND challenger_id=$2',[matchId,id])).rows[0];
 if(!row)throw new AuthFault(404,'coliseu_match_not_found');
 return row.replay;
}
