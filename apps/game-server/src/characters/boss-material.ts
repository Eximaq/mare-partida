import {randomInt} from 'node:crypto';
import type {PoolClient} from 'pg';
import {tiers} from './potion-tiers.js';

// Encounter settlement holds the participant lock. Record misses to prevent rerolls.
export async function bossMaterial(c:PoolClient,id:string,event:string,roll=()=>randomInt(100)/100){
 const job=(await c.query('SELECT profession FROM mare_game.character_professions WHERE character_id=$1',[id])).rows[0]?.profession;
 const drop=tiers.materialDrop(job,1,roll);
 if(!drop)return;
 const receipt=await c.query(`INSERT INTO mare_game.profession_receipts(character_id,request_id,details)
  VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`,[id,event,{op:'bossMaterial',...drop}]);
 if(!drop.quantity||!receipt.rowCount)return;
 await c.query(`UPDATE mare_game.game_inventory SET services=jsonb_set(services,ARRAY[$2::text],
  to_jsonb(coalesce((services->>$2::text)::int,0)+1)) WHERE character_id=$1`,[id,drop.key]);
 await c.query('UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=$1',[id]);
}
