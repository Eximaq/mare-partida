import {randomUUID} from 'node:crypto';
import type {PoolClient} from 'pg';
import {AuthFault} from '../auth/errors.js';
import {getGameCatalog} from '../gameplay/catalog.js';
import {readOriginalInventory,writeInventory,compactInventoryStacks} from '../gameplay/inventory.js';
import {readReferrals} from './referral-store.js';

export async function claimReferral(client:PoolClient,characterId:string,milestone:5|10|20) {
  const {rows:[owner]}=await client.query<{account_id:string}>(
    'SELECT account_id FROM mare_game.characters WHERE id=$1',[characterId],
  );
  const accountId=owner!.account_id;
  const {qualified,claimed}=await readReferrals(client,accountId);
  if (claimed.includes(milestone)) throw new AuthFault(409,'referral_already_claimed');
  if (qualified<milestone) throw new AuthFault(409,'referral_not_qualified');

  if (milestone===5) {
    const {rows:[grant]}=await client.query<{status:string}>(
      'SELECT mare_game.claim_referral_vip($1) AS status',[accountId],
    );
    if (grant!.status!=='ok') throw new AuthFault(409,grant!.status);
  } else {
    const stock=await readOriginalInventory(client,characterId);
    if (!stock) throw new AuthFault(409,'original_inventory_required');
    const {items,capacity}=getGameCatalog();
    const materialId=milestone===10?'epic_weapon_fragment':'akuma_fragment_c';
    const def=items.findIndex(item=>item.materialId===materialId);
    const model=items[def];
    if (!model) throw new AuthFault(503,'referrals_unavailable');
    stock.inventory.push({
      id:randomUUID(),def,materialId,quantity:20,rarity:'epic',level:1,plus:0,locked:false,
      origin:'Indicação de amigos',obtainedAt:Date.now(),
      ...(milestone===10?{binding:'character',boundToCharacter:characterId}:{rank:'C'}),
    });
    stock.inventory=await compactInventoryStacks(client,characterId,stock.inventory);
    if (stock.inventory.length>capacity) throw new AuthFault(409,'inventory_full');
    await writeInventory(client,characterId,stock);
    await client.query('INSERT INTO mare_game.referral_claims(account_id,milestone) VALUES($1,$2)',[accountId,milestone]);
  }
  const changed=await client.query(
    'UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=$1 AND state_version<9007199254740991',
    [characterId],
  );
  if (!changed.rowCount) throw new AuthFault(503,'state_version_exhausted');
}
