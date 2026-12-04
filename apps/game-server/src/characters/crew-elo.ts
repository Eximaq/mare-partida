import type {PoolClient} from 'pg';
import {crewElo,crewEloWeek,type CrewElo} from './crew-elo-rules.js';

export const crewEloAwards={participation:100,victory:50,conquest:75,final_control:25,mission:150} as const;
export const crewEloLimits={missionPerWeek:500,victoriesPerEdition:10,victoriesPerOpponent:2,islandsPerEdition:9} as const;
export type CrewEloKind=keyof typeof crewEloAwards;
export type CrewEloCredit={
  crewId:string;kind:CrewEloKind;sourceId:string;editionId?:string;opponentId?:string;occurredAt?:Date;
};
export type CrewEloCreditResult={
  credited:number;reason:'credited'|'duplicate'|'limit'|'missing_crew'|'migration_unavailable';elo:CrewElo|null;
};

export async function crewEloAvailable(client:PoolClient){
  return (await client.query(`SELECT to_regclass('mare_game.crew_elo_totals') IS NOT NULL
    AND to_regclass('mare_game.crew_elo_ledger') IS NOT NULL present`)).rows[0]?.present===true;
}

export async function readCrewEloPoints(client:PoolClient,ids:readonly string[]){
  if(!ids.length||!await crewEloAvailable(client))return new Map<string,string>();
  const {rows}=await client.query<{crew_id:string;points:string}>(
    'SELECT crew_id,points FROM mare_game.crew_elo_totals WHERE crew_id=ANY($1::uuid[])',[ids]);
  return new Map(rows.map(row=>[row.crew_id,row.points]));
}

// Only trusted server receipts may call this function, inside the caller's transaction.
// Batches spanning crews must be sorted by crewId. Never acquire crew/war locks here.
export async function creditCrewElo(client:PoolClient,input:CrewEloCredit):Promise<CrewEloCreditResult>{
  const {crewId,kind}=input;
  if(!Object.hasOwn(crewEloAwards,kind)||!input.sourceId||input.sourceId.length>200||
      (kind!=='mission'&&(!input.editionId||input.editionId.length>200))||
      (kind==='mission'&&input.editionId!==undefined)||
      (kind==='victory'&&(!input.opponentId||input.opponentId===crewId))||
      (kind!=='victory'&&input.opponentId!==undefined))throw new RangeError('invalid_crew_elo_receipt');
  if(!await crewEloAvailable(client))return {credited:0,reason:'migration_unavailable',elo:null};
  const {now}=(await client.query<{now:Date}>('SELECT clock_timestamp() now')).rows[0]!;
  const occurredAt=input.occurredAt??now;
  if(!Number.isFinite(occurredAt.getTime())||occurredAt>now)throw new RangeError('invalid_crew_elo_time');
  const total=(await client.query<{points:string}>(`
    SELECT e.points FROM mare_game.crew_elo_totals e JOIN mare_game.crews g ON g.id=e.crew_id
    WHERE e.crew_id=$1 AND g.dissolved_at IS NULL FOR UPDATE OF e`,[crewId])).rows[0];
  if(!total)return {credited:0,reason:'missing_crew',elo:null};
  const scope=kind==='mission'?'':input.editionId!;
  const source=kind==='participation'?scope:input.sourceId;
  const recorded=await client.query(`SELECT points FROM mare_game.crew_elo_ledger
    WHERE crew_id=$1 AND kind=$2 AND scope_id=$3 AND source_id=$4`,[crewId,kind,scope,source]);
  if(recorded.rowCount)return {credited:0,reason:'duplicate',elo:crewElo(Number(total.points))};
  const week=crewEloWeek(occurredAt);
  let points:number=crewEloAwards[kind];
  if(kind==='mission'){
    const used=Number((await client.query(`SELECT COALESCE(sum(points),0)::text points
      FROM mare_game.crew_elo_ledger WHERE crew_id=$1 AND kind='mission' AND week_start=$2`,[crewId,week])).rows[0].points);
    points=Math.max(0,Math.min(points,crewEloLimits.missionPerWeek-used));
  }else{
    const used=(await client.query<{total:number;opponent:number}>(`SELECT count(*)::int total,
      count(*) FILTER (WHERE opponent_id=$4::uuid)::int opponent FROM mare_game.crew_elo_ledger
      WHERE crew_id=$1 AND kind=$2 AND edition_id=$3 AND points>0`,[crewId,kind,scope,input.opponentId??null])).rows[0]!;
    const limit=kind==='participation'?1:kind==='victory'?crewEloLimits.victoriesPerEdition:crewEloLimits.islandsPerEdition;
    if(used.total>=limit||(kind==='victory'&&used.opponent>=crewEloLimits.victoriesPerOpponent))points=0;
  }
  await client.query(`INSERT INTO mare_game.crew_elo_ledger
    (crew_id,kind,scope_id,source_id,edition_id,opponent_id,week_start,points,occurred_at)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [crewId,kind,scope,source,input.editionId??null,input.opponentId??null,week,points,occurredAt]);
  // A zero-credit receipt is still permanent: changing its date cannot reopen a capped mission.
  if(!points)return {credited:0,reason:'limit',elo:crewElo(Number(total.points))};
  const updated=(await client.query<{points:string}>(`UPDATE mare_game.crew_elo_totals
    SET points=points+$2,updated_at=clock_timestamp() WHERE crew_id=$1 RETURNING points`,[crewId,points])).rows[0]!;
  return {credited:points,reason:'credited',elo:crewElo(Number(updated.points))};
}
