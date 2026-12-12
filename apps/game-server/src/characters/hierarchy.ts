import {createRequire} from 'node:module';
import type {PoolClient} from 'pg';
import type {CharacterState} from '@mare/shared';
import {AuthFault} from '../auth/errors.js';
import {publicOutfit} from './peer-appearance.js';
import {crewAvailable} from './crew-store.js';
import {permanentCharacterPower} from './power.js';
import {getGameCatalog} from '../gameplay/catalog.js';
import {recordBerrySpend} from './berry-economy.js';
import {inventoryBatch,readOriginalInventory,reservedInventoryItems,writeInventory} from '../gameplay/inventory.js';
const H=createRequire(import.meta.url)('../../../../hierarchy-system.js');
const coinDef=()=>getGameCatalog().items.findIndex(item=>item.id===H.coin.id);
export function commanderCoinIndex(){const def=coinDef();if(def<0)throw new AuthFault(503,'hierarchy_unavailable');return def;}
async function coinStock(client:PoolClient,id:string){
 const stock=await readOriginalInventory(client,id),def=commanderCoinIndex(),items=stock?.inventory??[];
 const reserved=items.some(item=>item.def===def)?await reservedInventoryItems(client,id):new Set<string>();
 const eligible=items.filter(item=>item.def===def&&!item.locked&&!reserved.has(item.id));
 const count=eligible.reduce((total,item)=>total+inventoryBatch.quantity(item),0);
 const total=items.filter(item=>item.def===def).reduce((sum,item)=>sum+inventoryBatch.quantity(item),0);
 return {stock,eligible,count,total};
}
async function available(client:PoolClient){return !!(await client.query("SELECT to_regclass('mare_game.character_hierarchy') present")).rows[0].present;}
export async function readHierarchyTiers(client:PoolClient,ids:string[]){
 if(!ids.length||!await available(client))return new Map<string,number>();
 const {rows}=await client.query<{character_id:string;tier:number}>(
   'SELECT character_id,tier FROM mare_game.character_hierarchy WHERE character_id=ANY($1::uuid[])',[ids]);
 return new Map(rows.map(row=>[row.character_id,row.tier]));
}
export async function refreshHierarchyPower(client:PoolClient,id:string,power:number){
 if(!await available(client))return;
 await client.query('INSERT INTO mare_game.character_hierarchy(character_id,power) VALUES($1,$2) ON CONFLICT(character_id) DO UPDATE SET power=EXCLUDED.power WHERE mare_game.character_hierarchy.power<>EXCLUDED.power',[id,power]);
}
export async function readHierarchy(client:PoolClient,id:string,state:CharacterState,power?:number){
 if(!await available(client))return null;
 await refreshHierarchyPower(client,id,power??await permanentCharacterPower(client,id,state));
 const r=(await client.query('SELECT h.tier,h.power,c.faction_id FROM mare_game.character_hierarchy h JOIN mare_game.characters c ON c.id=h.character_id WHERE h.character_id=$1',[id])).rows[0];
 const balance=H.costs[r.tier+1]?await coinStock(client,id):null;
 return {rulesetId:'original-hierarchy-v1',tier:r.tier,title:H.title(r.faction_id,r.tier),power:r.power,bonusPercent:H.bonus(r.tier),next:{...H.next(r.tier,state.level,balance?.count,Number(state.gold)),...(balance?{total:balance.total}:{})}};
}
export async function promoteHierarchy(client:PoolClient,id:string,requestId:string,state:CharacterState,expectedTier:number){
 const view=await readHierarchy(client,id,state);if(!view)throw new AuthFault(503,'hierarchy_unavailable');
 if(view.tier!==expectedTier)throw new AuthFault(409,'hierarchy_tier_conflict');
 if(view.next.state==='locked')throw new AuthFault(409,'hierarchy_locked');
 if(view.next.state==='items')throw new AuthFault(409,'hierarchy_items_required');
 if(view.next.state==='gold')throw new AuthFault(409,'hierarchy_gold_required');
 if(view.next.state!=='ready')throw new AuthFault(409,'hierarchy_level_required');
 if(state.version>=Number.MAX_SAFE_INTEGER)throw new AuthFault(503,'state_version_exhausted');
 const paid=await client.query('UPDATE mare_game.character_progression SET gold=gold-$2 WHERE character_id=$1 AND gold>=$2',[id,String(view.next.goldCost)]);
 if(!paid.rowCount)throw new AuthFault(409,'hierarchy_gold_required');
 await recordBerrySpend(client,id,requestId,'hierarchy.promote',view.next.goldCost);
 if(view.next.cost){
  const {stock,eligible,count}=await coinStock(client,id);
  if(!stock||count<view.next.cost)throw new AuthFault(409,'hierarchy_items_required');
  let remaining=view.next.cost;
  for(const item of eligible){
   const units=Math.min(remaining,inventoryBatch.quantity(item));
   const updated=inventoryBatch.consume(stock.inventory,item.id,units);
   if(!updated)throw new AuthFault(409,'hierarchy_items_required');
   stock.inventory=updated;remaining-=units;
   if(remaining===0)break;
  }
  await writeInventory(client,id,stock);
 }
 await client.query('INSERT INTO mare_game.hierarchy_promotions(character_id,request_id,tier_before,tier_after,level,version_before) VALUES($1,$2,$3,$4,$5,$6)',[id,requestId,view.tier,view.next.target,state.level,state.version]);
 await client.query('UPDATE mare_game.character_hierarchy SET tier=$2 WHERE character_id=$1',[id,view.next.target]);
 await client.query('UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=$1',[id]);
}
const rankedCharacters=`mare_game.characters c JOIN mare_game.character_progression p ON p.character_id=c.id
 LEFT JOIN mare_game.character_hierarchy h ON h.character_id=c.id`;
const rankingOrder='COALESCE(h.tier,1) DESC,p.level DESC,COALESCE(h.power,0) DESC,c.id';

export async function hierarchyPosition(client:PoolClient,accountId:string){
 if(!await available(client))throw new AuthFault(503,'hierarchy_unavailable');
 const {rows}=await client.query<{position:number}>(`SELECT position FROM (
   SELECT c.account_id,row_number() OVER (ORDER BY ${rankingOrder})::int AS position
   FROM ${rankedCharacters}
 ) ranked WHERE account_id=$1`,[accountId]);
 return {position:rows[0]?.position??null};
}

export async function hierarchyRanking(client:PoolClient,faction:string|null){
 if(!await available(client))throw new AuthFault(503,'hierarchy_unavailable');
 const crews=await crewAvailable(client);
 const rows=(await client.query(`SELECT c.id player_id,c.name,c.class_id,c.faction_id faction,p.level,COALESCE(h.tier,1) tier,COALESCE(h.power,0) power,pr.appearance,pr.preferences,i.equipment,to_jsonb(pr)->'cosmetics'->'equipped' cosmetics${crews?',g.tag crew_tag,g.flag crew_flag':''}
 FROM ${rankedCharacters}
 LEFT JOIN mare_game.character_profile pr ON pr.character_id=c.id LEFT JOIN mare_game.game_inventory i ON i.character_id=c.id
 ${crews?'LEFT JOIN mare_game.crew_members m ON m.character_id=c.id LEFT JOIN mare_game.crews g ON g.id=m.crew_id AND g.dissolved_at IS NULL':''}
 WHERE ($1::text IS NULL OR c.faction_id=$1) ORDER BY ${rankingOrder} LIMIT 10`,[faction])).rows;
 return {faction,leaderboard:rows.map(({crew_tag,crew_flag,appearance,preferences,equipment,cosmetics,...r})=>({...r,id:r.player_id,classId:r.class_id,factionId:r.faction,...publicOutfit(appearance,preferences,equipment,cosmetics),...(crew_tag?{crew:{tag:crew_tag,flag:crew_flag}}:{}),rank_title:H.title(r.faction,r.tier),portrait:''}))};
}
