import {createRequire} from 'node:module';
import type {OriginalItemInstance} from '@mare/shared';
import {getGameCatalog} from '../gameplay/catalog.js';

const {items}=getGameCatalog();
const batch=createRequire(import.meta.url)('../../../../inventory-batch.js');
const prison=createRequire(import.meta.url)('../../../../prison-system.js');
const forge=createRequire(import.meta.url)('../../../../forge-system.js');

export function itemTradeRestriction(item:OriginalItemInstance):'locked'|'bound'|null{
  if(item.locked)return 'locked';
  item=forge.releasePearlBindings(item,items);
  const definition=items[item.def];
  if(!definition||definition.kind==='xp-boost'||definition.tradable===false||item.binding||item.boundToCharacter||item.socketBindings?.some(Boolean)||prison.isPrisonReward(item,items))return 'bound';
  return null;
}
export function itemTradeStackable(def:(typeof items)[number]|undefined):boolean{
  // Legacy quantity-based fragments trade as complete lots; inventory split/merge keeps that protocol intact.
  return !['akuma-fragment','weapon-fragment'].includes(String(def?.kind))&&(batch.isStackable(def)||['haki-fragment','sword-fragment'].includes(String(def?.kind)));
}
export function itemTradeQuantity(item:OriginalItemInstance){
  return itemTradeStackable(items[item.def])?item.qty??1:1;
}
