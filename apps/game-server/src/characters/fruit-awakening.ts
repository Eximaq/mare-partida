import {createRequire} from 'node:module';
import type {PoolClient} from 'pg';
import type {CharacterState,OriginalInventory} from '@mare/shared';
import {AuthFault} from '../auth/errors.js';
import {getGameCatalog} from '../gameplay/catalog.js';
import {event,readOriginalInventory,reservedInventoryItems,writeInventory} from '../gameplay/inventory.js';
const AW=createRequire(import.meta.url)('../../../../awakening-system.js');
export type FruitAwakening={version:1;tiers:Record<string,number>;available:boolean};

export async function fruitAwakeningAvailable(client:PoolClient){
 return (await client.query("SELECT to_regclass('mare_game.fruit_awakenings') IS NOT NULL available")).rows[0].available===true;
}

/** Reject corrupt persisted progress instead of silently resetting an owned tier. */
export function fruitAwakeningView(raw:unknown={},available=false):FruitAwakening{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new AuthFault(503,'fruit_awakening_state_unavailable');
 const entries=Object.entries(raw);
 if(entries.length>20||entries.some(([id,tier])=>!AW.supported(id)||!Number.isInteger(tier)||Number(tier)<2||Number(tier)>5))throw new AuthFault(503,'fruit_awakening_state_unavailable');
 return {version:1,tiers:Object.fromEntries(entries),available};
}

export async function readFruitAwakening(client:PoolClient,id:string):Promise<FruitAwakening>{
 if(!await fruitAwakeningAvailable(client))return fruitAwakeningView();
 const rows=(await client.query('SELECT fruit_id,tier FROM mare_game.fruit_awakenings WHERE character_id=$1 ORDER BY fruit_id',[id])).rows;
 return fruitAwakeningView(Object.fromEntries(rows.map(r=>[r.fruit_id,r.tier])),true);
}

/** The authenticated command transaction already holds the account/character locks.
 * Inventory, wallet, tier, audit event and immutable receipt commit together. */
export async function awakenFruit(client:PoolClient,id:string,requestId:string,state:CharacterState,fruitId:string,expectedTier:number){
 const awakening=await readFruitAwakening(client,id);
 if(!awakening.available)throw new AuthFault(503,'fruit_awakening_unavailable');
 if(state.version>=Number.MAX_SAFE_INTEGER)throw new AuthFault(503,'state_version_exhausted');
 const before=await readOriginalInventory(client,id);
 if(!before)throw new AuthFault(409,'original_inventory_required');
 const plan=AW.plan({...before,characterId:id,gold:state.gold,fruitAwakening:awakening},fruitId,getGameCatalog().items,{expectedTier,reservedIds:await reservedInventoryItems(client,id)});
 if(!plan.ok)throw new AuthFault(plan.error==='original_inventory_unavailable'?503:409,plan.error);
 const after:OriginalInventory={...before,inventory:plan.inventory};
 // Preserve unrelated stack identities, including reserved instances.
 await writeInventory(client,id,after,{compact:false});
 const wallet=await client.query('UPDATE mare_game.character_progression SET gold=gold-$2::bigint WHERE character_id=$1 AND gold=$3::bigint RETURNING gold::text',[id,String(plan.cost.berry),state.gold]);
 if(wallet.rowCount!==1||wallet.rows[0].gold!==plan.goldAfter)throw new AuthFault(409,'state_version_conflict');
 const progress=await client.query(`INSERT INTO mare_game.fruit_awakenings(character_id,fruit_id,tier,last_request_id,last_version_before)
  VALUES($1,$2,$3,$4,$5) ON CONFLICT(character_id,fruit_id) DO UPDATE SET tier=EXCLUDED.tier,
  last_request_id=EXCLUDED.last_request_id,last_version_before=EXCLUDED.last_version_before,updated_at=clock_timestamp()
  WHERE mare_game.fruit_awakenings.tier=$6`,[id,fruitId,plan.toTier,requestId,state.version,plan.fromTier]);
 if(progress.rowCount!==1)throw new AuthFault(409,'fruit_awakening_changed');
 await event(client,id,requestId,state.version,'fruit.awaken',before,after,BigInt(state.gold),-BigInt(plan.cost.berry),{
  fruitId,fromTier:plan.fromTier,toTier:plan.toTier,cost:plan.cost,baseId:plan.baseId,consumed:plan.consumed,
 });
 await client.query('UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=$1',[id]);
}
