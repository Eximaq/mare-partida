import type {PoolClient} from 'pg';
import type {CharacterState} from '@mare/shared';
import {AuthFault} from '../auth/errors.js';
import {getGameCatalog} from '../gameplay/catalog.js';
import {event,inventoryBatch,readOriginalInventory,writeInventory} from '../gameplay/inventory.js';

// Caller has authenticated ownership/controller and holds account/character locks.
// Item debit, point refund, audit, version and command receipt share its transaction.
export async function consumePointReset(
  client:PoolClient,id:string,state:CharacterState,requestId:string,itemId:string,
  kind:'reset-talents'|'reset-attributes',
){
  const before=await readOriginalInventory(client,id);
  if(!before)throw new AuthFault(409,'original_inventory_required');
  const item=before.inventory.find(entry=>entry.id===itemId),defs=getGameCatalog().items;
  if(!item||item.locked||defs[item.def]?.id!==kind||defs[item.def]?.kind!==kind||
      item.boundToCharacter&&item.boundToCharacter!==id)throw new AuthFault(409,'item_protected');
  const remaining=inventoryBatch.consume(before.inventory,item.id);
  if(!remaining)throw new AuthFault(409,'item_quantity_insufficient');
  const after={...before,inventory:remaining};
  await writeInventory(client,id,after);
  await event(client,id,requestId,state.version,kind==='reset-talents'?'talents.reset':'attributes.reset',
    before,after,BigInt(state.gold),0n,{consumed:item.id,quantity:1});
}

export function assertPointResetIdle(battle:any){
  if(battle.auto||battle.pending||battle.skillJob||battle.fruit?.job||battle.partyInstanceId||
      battle.weeklyBossInstanceId||battle.godValleyInstanceId||battle.mobs.some((mob:any)=>mob.alive&&mob.engaged))
    throw new AuthFault(409,'equipment_during_combat');
}
