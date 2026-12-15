import {createRequire} from 'node:module';
import type {PoolClient} from 'pg';
import type {OriginalInventory} from '@mare/shared';
import {AuthFault} from '../auth/errors.js';

export const tiers=createRequire(import.meta.url)('../../../../profession-services.js');
type Used=Partial<Record<'life2'|'life3'|'energy2'|'energy3',number>>;
export function subtractTiers(health:number,energy:number,used?:Used){
 const life=health-(used?.life2??0)-(used?.life3??0);
 const mana=energy-(used?.energy2??0)-(used?.energy3??0);
 if(life<0||mana<0)throw new AuthFault(503,'potion_stock_conflict');
 return {life,mana};
}
// Called inside the owning receipt transaction. Never replace unrelated service state.
export async function chargeTiers(c:PoolClient,id:string,used?:Used,inventory?:OriginalInventory){
 if(!used||!Object.keys(used).length)return;
 const patch:Used={};
 const stock=inventory?.services??(await c.query('SELECT services FROM mare_game.game_inventory WHERE character_id=$1 FOR UPDATE',[id])).rows[0]?.services;
 for(const key of ['life2','life3','energy2','energy3'] as const){
  const count=used[key]??0;
  if(!count)continue;
  if(!Number.isSafeInteger(count)||count<0||!(stock?.[key]>=count))throw new AuthFault(503,'potion_stock_conflict');
  patch[key]=stock[key]-count;
 }
 await c.query('UPDATE mare_game.game_inventory SET services=services||$2::jsonb WHERE character_id=$1',[id,patch]);
 if(inventory)Object.assign(stock,patch);
}
