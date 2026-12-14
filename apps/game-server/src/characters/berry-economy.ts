import type {PoolClient} from 'pg';
import {createRequire} from 'node:module';
import {AuthFault} from '../auth/errors.js';

const rules=createRequire(import.meta.url)('../../../../berry-economy.js');
const supported=new WeakSet<PoolClient>();

// Historical migration fixtures still exercise their original reward schema.
// Production readiness requires all migrations before accepting game commands.
export async function hasBerryEconomy(client:PoolClient):Promise<boolean>{
 if(supported.has(client))return true;
 const present=(await client.query("SELECT to_regprocedure('mare_game.capture_berry_economy_snapshot()') IS NOT NULL AS present")).rows[0].present;
 if(present)supported.add(client);return present;
}

type Snapshot={bucket:Date;captured_at:Date;stock:string;smoothed_stock:string;reference_players:number;reference_per_player:string;factor:string;policy_version:string};
async function snapshot(client:PoolClient):Promise<Snapshot>{
 const row=(await client.query<Snapshot>('SELECT * FROM mare_game.capture_berry_economy_snapshot()')).rows[0];
 if(!row)throw new AuthFault(503,'berry_policy_unavailable');return row;
}
export async function readBerryEconomy(client:PoolClient){
 if(!await hasBerryEconomy(client))return undefined;
 const s=await snapshot(client);
 return {stock:s.stock,smoothedStock:s.smoothed_stock,referencePlayers:s.reference_players,
  referencePerPlayer:Number(s.reference_per_player),factor:Number(s.factor),killCap:rules.KILL_CAP,
  updatedAt:s.captured_at.toISOString(),policyVersion:s.policy_version};
}

function integral(value:bigint|number):number{
 const n=typeof value==='bigint'?Number(value):value;
 if(!Number.isSafeInteger(n)||n<0)throw new AuthFault(503,'berry_amount_invalid');return n;
}

// Preserve gross flows in the immutable command result. A reward may also pay
// for an explicitly enabled automatic attribute build in the same transaction.
export async function readBerryReceipt(client:PoolClient,id:string,requestId:string){
 if(!await hasBerryEconomy(client))return undefined;
 const row=(await client.query<{minted:string;burned:string;count:number}>(`SELECT
  coalesce(sum(amount) FILTER (WHERE kind='mint'),0)::text AS minted,
  coalesce(sum(amount) FILTER (WHERE kind='burn'),0)::text AS burned,count(*)::int AS count
  FROM mare_game.berry_economy_events WHERE character_id=$1 AND request_id=$2`,[id,requestId])).rows[0]!;
 return row.count?{minted:row.minted,burned:row.burned}:undefined;
}

// Caller owns the character lock and credits amount in this same transaction.
// Every source shares one durable fractional balance; a small reward may issue 0.
export async function issueBerry(client:PoolClient,id:string,requestId:string,source:string,raw:bigint|number,
 options:{kill?:boolean;level?:number;eventKey?:string;capKey?:string}={}){
 const requested=integral(raw),eventKey=options.eventKey??'',capKey=options.capKey??null;
 if(!await hasBerryEconomy(client))return {amount:BigInt(requested),eligible:requested,enabled:false};
 if(options.kill&&!capKey)throw new AuthFault(503,'berry_kill_receipt_missing');
 if(options.kill)await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,137))',[capKey]);
 await client.query('INSERT INTO mare_game.berry_economy_balances(character_id) VALUES($1) ON CONFLICT DO NOTHING',[id]);
 const balance=(await client.query('SELECT remainder::text FROM mare_game.berry_economy_balances WHERE character_id=$1 FOR UPDATE',[id])).rows[0];
 const previous=(await client.query('SELECT raw::text,kind,cap_key FROM mare_game.berry_economy_events WHERE character_id=$1 AND request_id=$2 AND source=$3 AND event_key=$4',[id,requestId,source,eventKey])).rows[0];
 if(previous){
  if(previous.kind!=='mint'||previous.raw!==String(requested)||previous.cap_key!==capKey)throw new AuthFault(409,'berry_receipt_conflict');
  return {amount:0n,eligible:0,enabled:true};
 }
 let used=0;
 if(options.kill){
  const history=(await client.query(`SELECT coalesce(sum(eligible),0)::text used,
   bool_or(source='world.kill') AS claimed FROM mare_game.berry_economy_events
   WHERE cap_key=$1 AND kind='mint'`,[capKey])).rows[0];
  // A different request or loot owner cannot claim a low roll a second time.
  if(history.claimed&&source==='world.kill')return {amount:0n,eligible:0,enabled:true};
  used=Number(history.used);
 }
 const s=await snapshot(client),remainder=Number(balance.remainder);
 const result=rules.issue(requested,Number(s.factor),remainder,{kill:options.kill,level:options.level,used});
 const {eligible}=result;
 await client.query('UPDATE mare_game.berry_economy_balances SET remainder=$2 WHERE character_id=$1',[id,String(result.remainder)]);
 await client.query(`INSERT INTO mare_game.berry_economy_events(character_id,request_id,source,event_key,kind,raw,eligible,amount,factor,remainder_before,remainder_after,cap_key,snapshot_bucket,policy_version)
  VALUES($1,$2,$3,$4,'mint',$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
  [id,requestId,source,eventKey,String(requested),String(eligible),String(result.amount),String(result.factor),balance.remainder,String(result.remainder),capKey,s.bucket,s.policy_version]);
 return {amount:BigInt(result.amount),eligible,enabled:true};
}

// This records destruction only. The caller debits the wallet or treasury and
// inserts its domain/command receipts in the same transaction; refunds skip it.
export async function recordBerrySpend(client:PoolClient,id:string,requestId:string,source:string,amount:bigint|number):Promise<void>{
 const spent=integral(amount);if(!spent||!await hasBerryEconomy(client))return;
 await client.query(`INSERT INTO mare_game.berry_economy_events(character_id,request_id,source,kind,raw,eligible,amount,factor,remainder_before,remainder_after,policy_version)
  SELECT $1,$2,$3,'burn',$4::bigint,$4::bigint,$4::bigint,1,coalesce(b.remainder,0),coalesce(b.remainder,0),p.policy_version
  FROM mare_game.berry_economy_policy p LEFT JOIN mare_game.berry_economy_balances b ON b.character_id=$1 WHERE p.singleton
  ON CONFLICT(character_id,request_id,source,event_key) DO NOTHING`,[id,requestId,source,String(spent)]);
 const row=(await client.query('SELECT kind,amount::text FROM mare_game.berry_economy_events WHERE character_id=$1 AND request_id=$2 AND source=$3 AND event_key=\'\'',[id,requestId,source])).rows[0];
 if(!row||row.kind!=='burn'||row.amount!==String(spent))throw new AuthFault(409,'berry_receipt_conflict');
}
