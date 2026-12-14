import type {PoolClient} from 'pg';
import type {CharacterState} from '@mare/shared';
import {AuthFault} from '../auth/errors.js';
import {getGameCatalog} from '../gameplay/catalog.js';
import {event,inventoryBatch,readOriginalInventory,writeInventory} from '../gameplay/inventory.js';
import {createRequire} from 'node:module';
import {recordBerrySpend} from './berry-economy.js';
const costs=createRequire(import.meta.url)('../../../../berry-costs.js');

// Caller has authenticated ownership/controller and holds account/character locks.
// Item debit, point refund, audit, version and command receipt share its transaction.
export async function consumePointReset(
  client:PoolClient,id:string,state:CharacterState,requestId:string,itemId:string,
  kind:'reset-talents'|'reset-attributes',spent:number,
){
  const before=await readOriginalInventory(client,id);
  if(!before)throw new AuthFault(409,'original_inventory_required');
  const item=before.inventory.find(entry=>entry.id===itemId),defs=getGameCatalog().items;
  if(!item||item.locked||defs[item.def]?.id!==kind||defs[item.def]?.kind!==kind||
      item.boundToCharacter&&item.boundToCharacter!==id)throw new AuthFault(409,'item_protected');
  const remaining=inventoryBatch.consume(before.inventory,item.id);
  if(!remaining)throw new AuthFault(409,'item_quantity_insufficient');
  const action=kind==='reset-talents'?'talents.reset':'attributes.reset',goldCost=costs.reset(kind==='reset-talents'?'talents':'attributes',spent);
  const paid=await client.query('UPDATE mare_game.character_progression SET gold=gold-$2 WHERE character_id=$1 AND gold>=$2 RETURNING character_id',[id,goldCost]);
  if(!paid.rowCount)throw new AuthFault(409,'gold_insufficient');
  await recordBerrySpend(client,id,requestId,action,goldCost);
  const after={...before,inventory:remaining};
  await writeInventory(client,id,after);
  await event(client,id,requestId,state.version,action,
    before,after,BigInt(state.gold),-BigInt(goldCost),{consumed:item.id,quantity:1,goldCost});
}

export function assertPointResetIdle(battle:any){
  if(battle.auto||battle.pending||battle.skillJob||battle.fruit?.job||battle.partyInstanceId||
      battle.weeklyBossInstanceId||battle.godValleyInstanceId||battle.mobs.some((mob:any)=>mob.alive&&mob.engaged))
    throw new AuthFault(409,'equipment_during_combat');
}
