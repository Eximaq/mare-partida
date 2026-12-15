import type {PoolClient} from 'pg';
import {createRequire} from 'node:module';
import {AuthFault} from '../auth/errors.js';

const rules=createRequire(import.meta.url)('../../../../profession-services.js');

// The caller holds the crew row lock for supply, stock debit and settlement.
export async function supplyLot(c:PoolClient,crew:string,product:string,producer:string,request:string,quantity:number){
 await c.query(`INSERT INTO mare_game.profession_lots(crew_id,product,producer,request_id,quantity,remaining)
  VALUES($1,$2,$3,$4,$5,$5)`,[crew,product,producer,request,quantity]);
}
export async function settleSale(c:PoolClient,crew:string,product:string,buyer:string,request:string,quantity:number,total:number){
 const {rows}=await c.query<{producer:string|null;sold:number}>(`
  WITH stock AS (
   SELECT id,remaining FROM mare_game.profession_lots WHERE crew_id=$1 AND product=$2 AND remaining>0
    ORDER BY id LIMIT $3
  ), slices AS (
   SELECT id,least(remaining,$3::int+remaining-sum(remaining) OVER(ORDER BY id))::int sold FROM stock
  ), debited AS (
   UPDATE mare_game.profession_lots l SET remaining=l.remaining-s.sold FROM slices s
    WHERE l.id=s.id AND s.sold>0 RETURNING l.id,l.producer,s.sold
  ) SELECT producer,sold FROM debited ORDER BY id`,[crew,product,quantity]);
 if(rows.reduce((n,r)=>n+r.sold,0)!==quantity)throw new AuthFault(409,'service_stock_changed');
 const payouts:Map<string,number>=rules.commissions(total,quantity,buyer,rows);
 const ids=[...payouts.keys()].sort();
 if(!ids.length)return total;
 const locks=await c.query('SELECT id FROM mare_game.characters WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE SKIP LOCKED',[ids]);
 if(locks.rowCount!==ids.length)throw new AuthFault(409,'service_provider_busy');
 // No XP, mission progress, party bonuses or other loot modifiers on a sale.
 const amounts=ids.map(id=>payouts.get(id)!);
 const paid=await c.query(`WITH receipts AS (
  INSERT INTO mare_game.profession_commissions(buyer,request_id,producer,product,amount)
   SELECT $1,$2,producer,$3,amount FROM unnest($4::uuid[],$5::bigint[]) AS p(producer,amount)
   RETURNING producer,amount
 ) UPDATE mare_game.character_progression p SET gold=p.gold+r.amount FROM receipts r
   WHERE p.character_id=r.producer AND p.gold<=9007199254740991-r.amount`,[buyer,request,product,ids,amounts]);
 if(paid.rowCount!==ids.length)throw new AuthFault(409,'progression_limit');
 await c.query('UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=ANY($1::uuid[])',[ids]);
 return total-amounts.reduce((n,amount)=>n+amount,0);
}
