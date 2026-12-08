import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';
import type {PoolClient} from 'pg';
import {dailyLoginSnapshotSchema,type CharacterState,type DailyLoginSnapshot,type OriginalItemInstance} from '@mare/shared';
import {AuthFault} from '../auth/errors.js';
import {getGameCatalog} from '../gameplay/catalog.js';
import {compactInventoryStacks,event,readOriginalInventory,writeInventory} from '../gameplay/inventory.js';

const rules=createRequire(import.meta.url)('../../../../daily-login-system.js');
async function clock(client:PoolClient){
  const row=(await client.query("SELECT to_regclass('mare_game.daily_login_days') present,floor(extract(epoch FROM clock_timestamp())*1000)::bigint now")).rows[0];
  return row.present?Number(row.now):null;
}
async function viewAt(client:PoolClient,id:string,now:number):Promise<DailyLoginSnapshot>{
  const cycle=rules.calendar(now);
  const rows=(await client.query(`SELECT day_key::text AS "dayKey",coalesce(d.played_ms,0) AS "playedMs",c.request_id IS NOT NULL AS claimed
    FROM mare_game.daily_login_days d FULL JOIN mare_game.daily_login_claims c USING(character_id,day_key)
    WHERE coalesce(d.character_id,c.character_id)=$1 AND day_key>=$2::date AND day_key<$2::date+7`,[id,cycle.weekStart])).rows;
  return dailyLoginSnapshotSchema.parse(rules.snapshot(now,rows));
}
export async function readDailyLogin(client:PoolClient,id:string){
  const now=await clock(client);return now===null?null:viewAt(client,id,now);
}

// Both entry points run under the authenticated character/controller mutation lock.
// Acquisition starts a fresh interval; expiry and takeovers cannot credit the gap.
export async function startDailyLoginPresence(client:PoolClient,id:string,epoch:number){
  const now=await clock(client);if(now===null)return;
  await client.query(`INSERT INTO mare_game.daily_login_presence(character_id,control_epoch,seen_at) VALUES($1,$2,$3)
    ON CONFLICT(character_id) DO UPDATE SET control_epoch=EXCLUDED.control_epoch,seen_at=EXCLUDED.seen_at`,[id,epoch,new Date(now)]);
}
export async function heartbeatDailyLogin(client:PoolClient,id:string,epoch:number){
  const now=await clock(client);if(now===null)return null;
  const previous=(await client.query('SELECT control_epoch,seen_at FROM mare_game.daily_login_presence WHERE character_id=$1 FOR UPDATE',[id])).rows[0];
  const credits=rules.creditInterval(previous?{epoch:Number(previous.control_epoch),at:previous.seen_at.getTime()}:null,{epoch,at:now});
  for(const credit of credits)await client.query(`INSERT INTO mare_game.daily_login_days(character_id,day_key,played_ms) VALUES($1,$2,$3)
    ON CONFLICT(character_id,day_key) DO UPDATE SET played_ms=LEAST(10800000,mare_game.daily_login_days.played_ms+EXCLUDED.played_ms)`,[id,credit.dayKey,credit.ms]);
  await client.query(`INSERT INTO mare_game.daily_login_presence(character_id,control_epoch,seen_at) VALUES($1,$2,$3)
    ON CONFLICT(character_id) DO UPDATE SET control_epoch=EXCLUDED.control_epoch,seen_at=GREATEST(mare_game.daily_login_presence.seen_at,EXCLUDED.seen_at)`,[id,epoch,new Date(now)]);
  return viewAt(client,id,now);
}

export async function claimDailyLogin(client:PoolClient,id:string,requestId:string,state:CharacterState,epoch:number){
  const view=await heartbeatDailyLogin(client,id,epoch);
  if(!view)throw new AuthFault(503,'daily_login_unavailable');
  if(view.claimedDays.includes(view.day))throw new AuthFault(409,'daily_login_already_claimed');
  if(!view.canClaim)throw new AuthFault(409,'daily_login_time_required');
  if(state.version>=Number.MAX_SAFE_INTEGER)throw new AuthFault(503,'state_version_exhausted');
  const before=await readOriginalInventory(client,id);
  if(!before)throw new AuthFault(409,'original_inventory_required');
  const catalog=getGameCatalog();
  let item:OriginalItemInstance;
  try{item=rules.rewardItem(view.day,id,catalog.items,view.serverNow,randomUUID);}
  catch{throw new AuthFault(503,'loot_catalog_unavailable');}
  const inventory=await compactInventoryStacks(client,id,[...before.inventory,item]);
  if(inventory.length>catalog.capacity)throw new AuthFault(409,'inventory_full');
  const after={...before,inventory};
  await writeInventory(client,id,after);
  await client.query(`INSERT INTO mare_game.daily_login_claims(character_id,day_key,week_key,day_number,request_id,item_id,reward)
    VALUES($1,$2,$3,$4,$5,$6,$7)`,[id,view.dayKey,view.weekStart,view.day,requestId,item.id,JSON.stringify(item)]);
  const changed=await client.query('UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=$1 AND state_version=$2 RETURNING id',[id,state.version]);
  if(!changed.rowCount)throw new AuthFault(409,'state_version_conflict');
  await event(client,id,requestId,state.version,'dailyLogin.claim',before,after,BigInt(state.gold),0n,{day:view.day,dayKey:view.dayKey,itemId:item.id,def:item.def,quantity:1});
  return viewAt(client,id,view.serverNow);
}
