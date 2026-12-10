import {readEquippedPets} from './pets.js';
import type {Pool,PoolClient} from 'pg';
import {readEventWindow} from './extra-event-window.js';
import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';
import {sendOfficialMail} from './mail.js';
import {commanderCoinIndex} from './hierarchy.js';
import type {CharacterCommand,CharacterState,WorldSnapshot} from '@mare/shared';
import {AuthFault} from '../auth/errors.js';
import {mutateWorld,readWorld} from './world.js';
import {readBattle} from './battle.js';
import {weeklyInputs} from './weekly-boss.js';
import {publicPetVisibility,publicAttackPose,publicRecentAttackPoses,publicFruitVisual,publicOutfit} from './peer-appearance.js';
import {creditCrewElo,crewEloAvailable,type CrewEloCredit} from './crew-elo.js';
import {creditCrewWarParticipation} from './crew-activity.js';
import {creditProfessionKingdomWar} from './crew-professions.js';
import {crewFacilities} from './crew-config.js';

const require=createRequire(import.meta.url);
const W=require('../../../../kingdom-war.js'),simulation=require('../../../../kingdom-war-combat.cjs');
const attendanceMs=10000;
type Command=Extract<CharacterCommand,{action:'war.execute'}>;
type Person={id:string;name:string;level:number;classId:string;crew:string;joined:string;leader:string;crewName:string;tag:string;flag:string;faction:string;online:boolean;available:boolean;onlineUntil:number};
type People=Record<string,Person>;
type WarEloEvent=Omit<CrewEloCredit,'occurredAt'>&{at:number};

export async function kingdomWarAvailable(c:PoolClient){
  return !!(await c.query("SELECT to_regclass('mare_game.kingdom_war_editions') present")).rows[0].present;
}
async function clock(c:PoolClient):Promise<number>{return (await c.query('SELECT clock_timestamp() as now')).rows[0].now.getTime();}
async function people(c:PoolClient,edition:string,crews:string[],ids:string[],now:number):Promise<People>{
  const rows=(await c.query(`SELECT ch.id,ch.name,ch.class_id,ch.faction_id,p.level,m.crew_id,m.joined_at,
    g.name AS crew_name,g.tag,g.flag,g.captain_id,a.seen_at,
    cc.expires_at>$4 AS controls,s.id IS NOT NULL AND s.kind='play' AND s.revoked_at IS NULL
      AND s.expires_at>$4 AND s.idle_expires_at>$4 AND s.provider_valid_until>$4 AND s.account_epoch=acc.auth_epoch AS connected,
    w.map_id='lobby' AND b.simulation IS NOT NULL AND COALESCE((b.simulation->>'hp')::float8,0)>0
      AND NOT (b.simulation ?| array['chroniclesInstanceId','weeklyBossInstanceId','partyInstanceId','prison','dungeon']) AS available
    FROM mare_game.characters ch LEFT JOIN mare_game.crew_members m ON m.character_id=ch.id
    LEFT JOIN mare_game.crews g ON g.id=m.crew_id AND g.dissolved_at IS NULL
    JOIN mare_game.character_progression p ON p.character_id=ch.id
    LEFT JOIN mare_game.character_control cc ON cc.character_id=ch.id
    LEFT JOIN mare_game.app_sessions s ON s.id=cc.session_id LEFT JOIN mare_game.accounts acc ON acc.id=ch.account_id
    LEFT JOIN mare_game.character_world w ON w.character_id=ch.id LEFT JOIN mare_game.character_battles b ON b.character_id=ch.id
    LEFT JOIN mare_game.kingdom_war_attendance a ON a.character_id=ch.id AND a.edition_id=$1 AND cc.epoch=a.control_epoch
    WHERE m.crew_id=ANY($2::uuid[]) OR ch.id=ANY($3::uuid[]) ORDER BY m.joined_at,ch.id`,[edition,crews,ids,new Date(now)])).rows;
  return Object.fromEntries(rows.map(row=>{
    const onlineUntil=row.seen_at?row.seen_at.getTime()+attendanceMs:0;
    const person={id:row.id,name:row.name,level:row.level,classId:row.class_id,crew:row.crew_id,
      joined:row.joined_at?.toISOString(),leader:row.captain_id,crewName:row.crew_name,tag:row.tag,flag:row.flag,faction:row.faction_id,
      online:!!row.controls&&!!row.connected&&now<onlineUntil,available:!!row.available,onlineUntil};
    return [row.id,person];
  }));
}
async function attendance(c:PoolClient,id:string,session:string,edition:string){
  await c.query(`INSERT INTO mare_game.kingdom_war_attendance(edition_id,character_id,control_epoch,seen_at)
    SELECT $1,$2,epoch,clock_timestamp() FROM mare_game.character_control WHERE character_id=$2 AND session_id=$3 AND expires_at>clock_timestamp()
    ON CONFLICT(edition_id,character_id) DO UPDATE SET seen_at=EXCLUDED.seen_at,control_epoch=EXCLUDED.control_epoch`,[edition,id,session]);
}
async function current(c:PoolClient,now:number,lock:boolean,times:any){
  if(lock&&now<times.finish)await c.query('INSERT INTO mare_game.kingdom_war_editions(id,state) VALUES($1,$2) ON CONFLICT DO NOTHING',[times.id,JSON.stringify(W.create(times))]);
  return (await c.query('SELECT state FROM mare_game.kingdom_war_editions WHERE id=$1'+(lock?' FOR UPDATE':''),[times.id])).rows[0]?.state??null;
}
async function rosterOutfits(c:PoolClient,ids:string[]){
  if(!ids.length)return new Map<string,ReturnType<typeof publicOutfit>>();
  const rows=(await c.query(`SELECT p.character_id,p.appearance,p.preferences,p.cosmetics->'equipped' AS cosmetics,i.equipment
    FROM mare_game.character_profile p LEFT JOIN mare_game.game_inventory i USING(character_id)
    WHERE p.character_id=ANY($1::uuid[])`,[ids])).rows;
  const pets=await readEquippedPets(c,ids);
  return new Map<string,ReturnType<typeof publicOutfit>>(rows.map(row=>[
    row.character_id,publicOutfit(row.appearance,row.preferences,row.equipment,row.cosmetics,pets.get(row.character_id)??null),
  ]));
}
function arenaView(match:any,now:number){
  const serverNow=new Date(match.tick??now).toISOString();
  const actors=Object.values(match.actors).map((a:any)=>{
    const stats=simulation.combatStats(a,match.tick??now);
    const world={area:match.arena,direction:a.hero.direction,serverNow} as WorldSnapshot;
    return {id:a.id,name:a.name,classId:a.classId,factionId:a.factionId,side:a.side,...a.outfit,...publicPetVisibility(a.battle),
      hero:a.hero,fruitId:a.fruitId,transformed:!!a.battle.fruit?.transformed,hp:a.hp,maxHP:stats.maxHP,
      pose:publicAttackPose(a.battle,world,a.classId),attackPoses:publicRecentAttackPoses(a.battle,world,a.classId),
      fruitVisual:publicFruitVisual(a.battle,world)};
  });
  return {id:match.id,mapId:match.arena,phase:match.phase,startsAt:match.startsAt,until:match.until,serverNow,actors,preview:match.preview};
}
async function advance(c:PoolClient,war:any,now:number,persons:People){
  const interested=new Set<string>();
  for(const t of Object.values(war.islands) as any[]){
    const b=t.battle;
    // Use this read's presence: advance reconciles reconnects before deciding
    // readiness, so a persisted offline flag must not omit a fighter here.
    if(W.battleStartTime(war,b,now,(id:string)=>persons[id]?.online===true)!==null&&now<=war.times.finish)
      for(const id of [...b.attackers,...b.defenders])if(b.ready[id]&&persons[id]?.online)interested.add(id);
  }
  const inputs:Record<string,unknown>={};
  if(interested.size){
    for(const [id,input]of await weeklyInputs(c,[...interested],true)){
      if(!input.inventory)continue;
      const prior=await readBattle(c,id),f=input.fighter(null,false,true);
      if(f.rulesetId!=='original-character-v1')continue;
      inputs[id]={name:persons[id]!.name,classId:f.classId,factionId:f.factionId,level:input.state.level,stats:f.stats,baseStats:f.baseStats,fruitId:f.fruitId,
        build:input.talents.build,haki:prior?.haki??{unlocked:false},outfit:publicOutfit(input.appearance,input.preferences,input.inventory.equipment,input.cosmetics,input.equippedPetId)};
    }
  }
  W.advance(war,now,persons,{...simulation,create:(a:string[],d:string[],n:number,arena:string)=>simulation.create(a,d,n,arena,inputs),
    onError:(error:unknown,id:string)=>console.warn('[kingdom-war]',id,error instanceof Error?error.message:String(error))});
  for(const t of Object.values(war.islands) as any[]){
    const b=t.battle;if(!b||b.phase!=='loading'||b.preview)continue;
    b.preview=[];
    for(const [id,input]of await weeklyInputs(c,[...b.attackers,...b.defenders],true))if(input.inventory)
      b.preview.push({id,name:persons[id]?.name,classId:persons[id]?.classId,factionId:persons[id]?.faction,side:b.attackers.includes(id)?'attack':'defend',...publicOutfit(input.appearance,input.preferences,input.inventory.equipment,input.cosmetics,input.equippedPetId)});
  }
}
async function persist(c:PoolClient,war:any,finished:boolean){
  const events:WarEloEvent[]=[...(war.elo?.events??[])];
  if(events.length&&await crewEloAvailable(c)){
    // Every caller already holds the edition lock. A stable crew order avoids
    // opposite total-row acquisition order when several islands resolve at once.
    events.sort((a,b)=>a.crewId.localeCompare(b.crewId)||a.at-b.at||a.sourceId.localeCompare(b.sourceId));
    const pending:WarEloEvent[]=[];
    for(const event of events){
      const {at,...receipt}=event;
      const result=await creditCrewElo(c,{...receipt,occurredAt:new Date(at)});
      if(result.reason==='migration_unavailable')pending.push(event);
    }
    war.elo.events=pending;
  }
  await c.query('UPDATE mare_game.kingdom_war_editions SET state=$2,updated_at=clock_timestamp() WHERE id=$1',[war.times.id,JSON.stringify(war)]);
  if(!finished&&war.phase==='finished'){
    for(const entry of war.ranking){
      if(!entry.islands.length)continue;
      const grants=Object.fromEntries(W.islands.filter((i:any)=>entry.islands.includes(i.id)).map((i:any)=>[i.benefit,i.value]));
      await c.query(`INSERT INTO mare_game.kingdom_war_grants(edition_id,character_id,crew_id,joined_at,starts_at,expires_at,revoked_at,benefits)
        SELECT $1,ch.id,$2,member.joined::timestamptz,$4,$5,ex.departed_at,$6
        FROM jsonb_each_text($3::jsonb) member(id,joined) JOIN mare_game.characters ch ON ch.id=member.id::uuid
        LEFT JOIN mare_game.kingdom_war_departures ex ON ex.character_id=ch.id AND ex.crew_id=$2 AND ex.joined_at=member.joined::timestamptz
        ON CONFLICT DO NOTHING`,
        [war.times.id,entry.id,JSON.stringify(war.crews[entry.id].eligible),new Date(war.times.finish),new Date(war.times.expires),JSON.stringify(grants)]);
    }
  }
}
export async function readKingdomWar(c:PoolClient,id:string,session:string){
  if(!await kingdomWarAvailable(c))throw new AuthFault(503,'war_unavailable');
  const now=await clock(c),times=await readEventWindow(c,'kingdom-war',now);
  if(now<times.finish)await attendance(c,id,session,times.id);
  const war=await current(c,now,false,times);
  const mine=(await c.query('SELECT crew_id FROM mare_game.crew_members WHERE character_id=$1',[id])).rows[0]?.crew_id;
  const visibleIds=Object.values(war?.players??{}).filter((p:any)=>!p.withdrawn&&
    (p.state==='garrison'||p.journey&&p.journey.arrivesAt+5000>=now)).map((p:any)=>p.id as string);
  const persons=await people(c,times.id,mine?[mine]:[],[...new Set([id,...visibleIds])],now);
  // Resolve live identity at the read boundary. The persisted edition remains
  // the battle snapshot, and finished editions keep their historical identity.
  const crewIds=Object.keys(war?.crews??{});
  const publicCrews=crewIds.length?(await c.query('SELECT id,name,tag,flag,facilities,ship_appearance FROM mare_game.crews WHERE id=ANY($1::uuid[])',[crewIds])).rows:[];
  if(war&&war.phase!=='finished'&&now<times.finish){
    for(const {id:crewId,name,tag,flag} of publicCrews)Object.assign(war.crews[crewId],{name,tag,flag});
  }
  const view=W.project(war,now,persons[id],persons,{view:(match:any)=>arenaView(match,now)});
  if(view.crews?.length){
    // Reuse the same batch for the shared vessel's public appearance contract.
    const ships=new Map(publicCrews.map(row=>[row.id,{
      facilities:Object.fromEntries(crewFacilities.map(key=>[key,Math.max(1,Math.min(5,Math.floor(Number(row.facilities?.[key]))||1))])),
      shipAppearance:['classic','corsair','naval'].includes(row.ship_appearance)?row.ship_appearance:'classic',
    }]));
    for(const crew of view.crews)Object.assign(crew,ships.get(crew.id));
  }
  const roster=(view.roster??[]).filter((p:any)=>p.present||view.me?.roster?.includes(p.id));
  const portraits=roster.concat((view.islands??[]).flatMap((island:any)=>island.garrison??[]));
  if(portraits.length){
    const outfits=await rosterOutfits(c,[...new Set<string>(portraits.map((p:any)=>p.id))]);
    for(const p of portraits)Object.assign(p,outfits.get(p.id),{factionId:persons[p.id]?.faction});
  }
  return view;
}
export async function executeKingdomWar(c:PoolClient,id:string,session:string,input:Command,state:CharacterState){
  if(!await kingdomWarAvailable(c))throw new AuthFault(503,'war_unavailable');
  const now=await clock(c),times=await readEventWindow(c,'kingdom-war',now);
  if(now>=times.finish)throw new AuthFault(409,'war_order_forbidden');
  const war=await current(c,now,true,times),p=input.payload;
  if(p.op==='presence'&&now<times.start){
    const battle=await readBattle(c,id),world=await readWorld(c,id,new Date(now));
    if(!battle||!world||battle.hp<=0||battle.prison||battle.dungeon||battle.weeklyBossInstanceId||battle.chroniclesInstanceId||battle.partyInstanceId)throw new AuthFault(409,'war_leave_activity');
    if(world.mapId!=='lobby')await mutateWorld(c,id,{...input,action:'world.return',payload:{}} as CharacterCommand,state);
  }
  await attendance(c,id,session,times.id);
  const mine=(await c.query('SELECT crew_id FROM mare_game.crew_members WHERE character_id=$1',[id])).rows[0]?.crew_id;
  const persons=await people(c,times.id,[...new Set([...Object.keys(war.crews),...(mine?[mine]:[])])],[...new Set([id,...Object.keys(war.players)])],now);
  if(!persons[id]?.crew)throw new AuthFault(409,'war_crew_required');
  const finished=war.phase==='finished';
  await advance(c,war,now,persons);
  try{W.execute(war,now,persons[id],p);}catch(error){
    const code=(error as {code?:string}).code;if(code?.startsWith('war_'))throw new AuthFault(409,code);throw error;
  }
  await advance(c,war,now,persons);
  await persist(c,war,finished);
}
export async function assertKingdomWarAllowed(c:PoolClient,id:string,action:string){
  const identity=['profile.change-faction','crew.transfer','crew.dissolve'].includes(action);
  const activity=/^(chronicles\.|coliseu\.|party\.|weeklyBoss\.|prison\.|dungeon\.|hunt\.|combat\.|haki\.)/.test(action)||
    ['world.travel','world.return','battle.first','battle.auto','battle.target','battle.skill','fruit.cast','fruit.transform','fruit.move','profile.change-class'].includes(action);
  if(!(identity||activity)||!await kingdomWarAvailable(c))return;
  const now=await clock(c),times=await readEventWindow(c,'kingdom-war',now);
  if(now>=times.finish)return;
  const war=(await c.query('SELECT state FROM mare_game.kingdom_war_editions WHERE id=$1 FOR SHARE',[times.id])).rows[0]?.state;
  if(!war||war.phase==='finished')return;
  const p=war.players[id];
  if(activity&&p&&!p.withdrawn&&p.state!=='finished')throw new AuthFault(409,'war_activity_locked');
  if(identity&&Object.values(war.crews).some((c:any)=>c.leader===id&&(war.phase==='prepare'||c.valid)))throw new AuthFault(409,'war_identity_locked');
}
// The war is finalized and committed before mail can lock any characters.
export async function settleKingdomWarParticipation(c:PoolClient){
  const edition=(await c.query<{id:string;state:any}>(`SELECT id::text AS id,state FROM mare_game.kingdom_war_editions WHERE state->>'phase'='finished' AND NOT (state ? 'participationSettled') ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED`
  )).rows[0];
  if(!edition)return 0;
  const ids:string[]=W.rewardRecipients(edition.state),sourceId='kingdom-war:'+edition.id,rewardId='commander-coin';
  // Player commands acquire this advisory lock before crew/profession locks.
  // Skip busy commands before taking character rows, keeping that same order.
  const candidates=(await c.query<{id:string}>(`SELECT ch.id FROM mare_game.characters ch WHERE ch.id=ANY($1::uuid[]) AND NOT EXISTS (SELECT 1 FROM mare_game.social_mail m WHERE m.character_id=ch.id AND m.source='event' AND m.source_id=$2 AND m.reward_id=$3) AND pg_try_advisory_xact_lock(hashtextextended(ch.id::text,1296126533)) ORDER BY ch.id LIMIT 12 FOR UPDATE OF ch SKIP LOCKED`,
    [ids,sourceId,rewardId])).rows;
  if(candidates.length){
    const def=commanderCoinIndex(),qty=W.rules.participationCoins;
    for(const {id} of candidates)await sendOfficialMail(c,id,{
      source:'event',sourceId,rewardId,title:'Guerra dos Reinos · Moeda do Comandante',
      message:'Você contribuiu nesta edição da Guerra dos Reinos. Resgate sua recompensa pelo Correio.',
      makeAttachments:()=>[{id:randomUUID(),def,level:1,plus:0,rarity:'rare',locked:false,obtainedAt:Date.parse(edition.id),qty,origin:'Guerra dos Reinos'}],
    });
    if(!edition.state.crewMissionSettled){
      const endedAt=new Date(edition.state.times.finish);
      const participants=candidates.flatMap(({id:characterId})=>{
        const crewId=edition.state.players[characterId]?.crew;
        const joinedAt=edition.state.crews[crewId]?.eligible?.[characterId];
        return crewId&&joinedAt&&Date.parse(joinedAt)<=endedAt.getTime()?[{characterId,crewId}]:[];
      });
      await creditCrewWarParticipation(c,edition.id,endedAt,participants);
      for(const {id} of candidates)await creditProfessionKingdomWar(c,id,edition.id,endedAt);
    }
  }
  const remaining=(await c.query(`SELECT EXISTS (SELECT 1 FROM mare_game.characters ch WHERE ch.id=ANY($1::uuid[]) AND NOT EXISTS (SELECT 1 FROM mare_game.social_mail m WHERE m.character_id=ch.id AND m.source='event' AND m.source_id=$2 AND m.reward_id=$3)) pending`,
    [ids,sourceId,rewardId])).rows[0].pending;
  if(!remaining)await c.query("UPDATE mare_game.kingdom_war_editions SET state = state || jsonb_build_object('participationSettled',true,'crewMissionSettled',true) WHERE id=$1",[edition.id]);
  return candidates.length;
}
export async function tickKingdomWar(pool:Pool){
  const c=await pool.connect();
  try{
    await c.query('BEGIN');await c.query("SET LOCAL statement_timeout='3000ms'; SET LOCAL lock_timeout='100ms'");
    if(!await kingdomWarAvailable(c)){await c.query('ROLLBACK');return 0;}
    if(!(await c.query('SELECT pg_try_advisory_xact_lock(42109387) locked')).rows[0].locked){await c.query('ROLLBACK');return 0;}
    const now=await clock(c),times=await readEventWindow(c,'kingdom-war',now),eloReady=await crewEloAvailable(c);
    const stale=(await c.query(`SELECT state FROM mare_game.kingdom_war_editions WHERE id<>$1
      AND (state->>'phase'<>'finished' OR ($2::boolean AND jsonb_array_length(COALESCE(state#>'{elo,events}','[]'::jsonb))>0))
      ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED`,[times.id,eloReady])).rows[0]?.state;
    const war=stale??await current(c,now,true,times);
    let changed=false;
    if(war?.phase==='finished'){
      changed=eloReady&&(war.elo?.events?.length??0)>0;
      if(changed)await persist(c,war,true);
    }else if(war&&(war.phase!=='prepare'||now>=war.times.start||Object.keys(war.crews).length>0)){
      const before=JSON.stringify(war);
      await advance(c,war,now,await people(c,war.times.id,Object.keys(war.crews),Object.keys(war.players),now));
      changed=JSON.stringify(war)!==before||eloReady&&(war.elo?.events?.length??0)>0;
      if(changed)await persist(c,war,false);
    }
    await c.query('COMMIT');
    // Release the simulation and Elo locks before locking mail recipients.
    await c.query('BEGIN');await c.query("SET LOCAL statement_timeout='3000ms'; SET LOCAL lock_timeout='100ms'");
    await settleKingdomWarParticipation(c);
    await c.query('COMMIT');return changed?1:0;
  }catch(error){
    await c.query('ROLLBACK');
    if(!['55P03','57014'].includes((error as {code?:string}).code??''))throw error;
    return 0;
  }finally{c.release();}
}
