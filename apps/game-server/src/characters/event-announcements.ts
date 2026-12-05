import type {PoolClient} from 'pg';
import {createRequire} from 'node:module';

const require=createRequire(import.meta.url);
const swords=require('../../../../sword-compendium.js');
const valley=require('../../../../god-valley-war-rules.cjs');
const kingdoms=require('../../../../kingdom-war.js');
export const announcementLifetimeMs=10_000;
type Destination='weekly-boss'|'sword-event'|'god-valley'|'kingdom-war';
type Announcement={id:string;eventType:Destination;bossId?:string;title:string;phase:string;
 openedAt:number;expiresAt:number;destination:Destination;label:string;actionLabel:string;available:boolean};
export type EventAnnouncements={serverNow:number;items:Announcement[];
 badges:{weeklyBoss:number;swordEvent:number;godValley:number;kingdomWar:number}};

const publicCache=new WeakMap<object,{until:number;sampledAt:number;clock:number|null;pending:Promise<EventAnnouncements>}>();
/** One public read per pool/process per half second, shared by concurrent viewers.
 * A separate pool (including every test database) always has its own projection. */
export async function readCachedEventAnnouncements(client:PoolClient,scope:object,knownTime?:Date){
 const monotonic=performance.now(),cached=publicCache.get(scope);
 if(cached&&monotonic<cached.until&&(!knownTime||cached.clock===null||Math.abs(knownTime.getTime()-cached.clock)<500)){
  const result=await cached.pending;
  // A newly connected viewer must receive the current clock, not the cache's
  // earlier clock, or a ten-second notice could briefly return after expiry.
  const serverNow=Math.max(result.serverNow,knownTime?.getTime()??
   result.serverNow+Math.max(0,Math.floor(performance.now()-cached.sampledAt)));
  return {...result,serverNow,items:result.items.filter(item=>item.expiresAt>serverNow)};
 }
 const entry={until:monotonic+500,sampledAt:monotonic,clock:knownTime?.getTime()??null,pending:null as unknown as Promise<EventAnnouncements>};
 entry.pending=readEventAnnouncements(client,knownTime).then(result=>{entry.clock=result.serverNow;return result;}).catch(error=>{
  if(publicCache.get(scope)===entry)publicCache.delete(scope);
  throw error;
 });
 publicCache.set(scope,entry);
 return entry.pending;
}

/** Public presentation only: reading this snapshot never registers, moves or rewards a player. */
export async function readEventAnnouncements(client:PoolClient,knownTime?:Date):Promise<EventAnnouncements>{
 const clock=(await client.query(`WITH clock AS (SELECT COALESCE($1::timestamptz,clock_timestamp()) AS now),
  local AS (SELECT now,now AT TIME ZONE $2 AS wall FROM clock),
  day AS (SELECT now,wall::date-CASE WHEN wall::time<make_time($3,0,0) THEN 1 ELSE 0 END AS day FROM local)
  SELECT now,(day+make_time($3,0,0)) AT TIME ZONE $2 AS sword_opens,
   (day+make_time($4,0,0)) AT TIME ZONE $2 AS sword_closes,
   to_regclass('mare_game.weekly_boss_events') IS NOT NULL AS weekly,
   to_regclass('mare_game.god_valley_events') IS NOT NULL AS valley,
   to_regclass('mare_game.kingdom_war_editions') IS NOT NULL AS kingdoms FROM day`,
  [knownTime??null,swords.timeZone,swords.openingHour,swords.closingHour])).rows[0];
 const now:Date=clock.now,ms=now.getTime();
 const result:EventAnnouncements={serverNow:ms,items:[],badges:{weeklyBoss:0,swordEvent:0,godValley:0,kingdomWar:0}};
 function add(item:Omit<Announcement,'expiresAt'|'eventType'>,badge:keyof EventAnnouncements['badges']){
  if(item.openedAt>ms)return;
  if(item.available)result.badges[badge]++;
  const expiresAt=item.openedAt+announcementLifetimeMs;
  if(ms<expiresAt)result.items.push({...item,eventType:item.destination,expiresAt});
 }
 if(clock.weekly){
  // The real occurrence is the identity. Private operator rehearsals never leave their panel.
  const events=(await client.query(`SELECT id,status,config->>'admiralId' AS admiral,opened_at,closes_at
   FROM mare_game.weekly_boss_events WHERE mode='official' AND map_id='marineford' AND opened_at<=$1
   AND (opened_at>$2 OR (status='active' AND closes_at>$1))
   ORDER BY opened_at,id`,[now,new Date(ms-announcementLifetimeMs)])).rows;
  for(const event of events){
   const bossId=['akainu','aokiji','kizaru'].includes(event.admiral)?event.admiral:'akainu';
   const names:Record<string,string>={akainu:'Akainu',aokiji:'Aokiji',kizaru:'Kizaru'};
   const available=event.status==='active'&&event.closes_at.getTime()>ms;
   const phase=available?'active':event.status==='won'?'won':event.status==='cancelled'?'cancelled':'finished';
   add({id:'weekly-boss:'+event.id,bossId,title:'Boss semanal — '+names[bossId],destination:'weekly-boss',
    openedAt:event.opened_at.getTime(),phase,available,actionLabel:'Ver boss',
    label:available?'Evento aberto em Marineford':phase==='won'?'Boss derrotado':phase==='cancelled'?'Evento cancelado':'Evento encerrado'},'weeklyBoss');
  }
  const opens:Date=clock.sword_opens,closes:Date=clock.sword_closes;
  if(ms<Math.max(closes.getTime(),opens.getTime()+announcementLifetimeMs)){
   const day=swords.day(opens);
   const event=(await client.query("SELECT status FROM mare_game.weekly_boss_events WHERE mode='official' AND map_id='arena-espadachins' AND cycle_key=$1",[day.key])).rows[0];
   const available=ms<closes.getTime()&&(!event||event.status==='active');
   const phase=available?'open':event?.status==='won'?'won':event?.status==='cancelled'?'cancelled':'finished';
   add({id:'sword-event:'+day.key,bossId:day.boss,title:'Desafio das Sete Lâminas',destination:'sword-event',
    openedAt:opens.getTime(),phase,available,actionLabel:'Ver desafio',
    label:available?swords.bossNames[day.boss]+' aguarda na arena':phase==='won'?'Desafio concluído':phase==='cancelled'?'Evento cancelado':'Evento encerrado'},'swordEvent');
  }
 }
 if(clock.valley){
  const times=valley.calendar(ms);
  if(ms>=times.registrationOpensAt&&ms<Math.max(times.endsAt,times.registrationOpensAt+announcementLifetimeMs)){
   // Aggregate every room, independently of the viewer's faction or membership.
   const rooms=(await client.query(`SELECT count(*) FILTER(WHERE state->>'phase'='active')::int AS active,
    count(*) FILTER(WHERE state->>'phase'='registration')::int AS pending,
    count(*) FILTER(WHERE state->>'phase'='finished')::int AS finished
    FROM mare_game.god_valley_events WHERE edition_id=$1`,[times.id])).rows[0];
   const phase=ms<times.startsAt?'registration':ms<times.endsAt&&rooms.active?'active':
    ms<times.endsAt&&rooms.pending?'starting':rooms.finished||rooms.active?'finished':'cancelled';
   const available=phase==='registration'||phase==='active';
   const labels:Record<string,string>={registration:'Inscrições abertas',active:'Batalha entre facções em andamento',
    starting:'Aguardando início das salas',finished:'Evento encerrado',cancelled:'Edição cancelada'};
   add({id:times.id,title:'God Valley',destination:'god-valley',openedAt:times.registrationOpensAt,
    phase,available,label:labels[phase]!,actionLabel:'Ver evento'},'godValley');
  }
 }
 if(clock.kingdoms){
  const times=kingdoms.calendar(ms);
  if(ms>=times.prepare&&ms<Math.max(times.finish,times.prepare+announcementLifetimeMs)){
   const stored=(await client.query("SELECT state->>'phase' AS phase FROM mare_game.kingdom_war_editions WHERE id=$1",[times.id])).rows[0];
   const phase=stored?.phase==='finished'||ms>=times.finish?'finished':ms<times.start?'prepare':
    !['open','closing'].includes(stored?.phase)?'starting':ms<times.cutoff?'open':'closing';
   const labels:Record<string,string>={prepare:'Preparação aberta no Bastião dos Reinos',starting:'Aguardando início da disputa',open:'Disputa territorial em andamento',closing:'Resolução dos últimos combates',finished:'Evento encerrado'};
   add({id:'kingdom-war:'+times.id,title:'Guerra dos Reinos',destination:'kingdom-war',openedAt:times.prepare,
    phase,available:['prepare','open','closing'].includes(phase),label:labels[phase]!,actionLabel:'Ver guerra'},'kingdomWar');
  }
 }
 result.items.sort((a,b)=>b.openedAt-a.openedAt||a.id.localeCompare(b.id));
 return result;
}
