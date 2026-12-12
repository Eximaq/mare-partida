import {createHash,randomUUID} from 'node:crypto';
import {advanceLevel} from './progression.js';
import {readCharacterState} from './state.js';
import type {PoolClient} from 'pg';
import {issueBerry} from './berry-economy.js';

export type TerritoryBenefits=Partial<Record<'berry'|'xp'|'attack'|'defense'|'hp'|'energy'|'drop'|'combatXp'|'skillDamage',number>>;
export async function territoryBenefits(c:PoolClient,ids:readonly string[],known?:boolean){
  if(!ids.length||!(known??(await c.query("SELECT to_regclass('mare_game.kingdom_war_grants') IS NOT NULL AS present")).rows[0].present))return new Map<string,TerritoryBenefits>();
  const rows=(await c.query(`SELECT character_id,benefits FROM mare_game.kingdom_war_grants
    WHERE character_id=ANY($1::uuid[]) AND starts_at<=clock_timestamp() AND expires_at>clock_timestamp() AND revoked_at IS NULL`,[ids])).rows;
  return new Map<string,TerritoryBenefits>(rows.map(r=>[r.character_id,r.benefits]));
}
export async function settleTerritoryProduction(c:PoolClient,id:string){
  if(!(await c.query("SELECT to_regclass('mare_game.kingdom_war_grants') IS NOT NULL AS present")).rows[0].present)return;
  const rows=(await c.query(`SELECT edition_id,benefits,credited_hours,
    greatest(0,floor(extract(epoch FROM (least(clock_timestamp(),expires_at,revoked_at)-starts_at))/3600))::int AS hours
    FROM mare_game.kingdom_war_grants WHERE character_id=$1 AND starts_at<clock_timestamp()
      AND (benefits ? 'berry' OR benefits ? 'xp') ORDER BY edition_id FOR UPDATE`,[id])).rows;
  let gold=0n,xp=0n;
  for(const row of rows){
    const delta=row.hours-row.credited_hours;if(delta<=0)continue;
    gold+=BigInt(delta)*BigInt(row.benefits.berry??0);xp+=BigInt(delta)*BigInt(row.benefits.xp??0);
    await c.query('UPDATE mare_game.kingdom_war_grants SET credited_hours=$3 WHERE edition_id=$1 AND character_id=$2',[row.edition_id,id,row.hours]);
  }
  if(gold||xp){
    const requestId=randomUUID();
    if(gold)gold=(await issueBerry(c,id,requestId,'war.production',gold)).amount;
    await c.query(`UPDATE mare_game.character_progression SET
      gold=gold+$2,experience=least(9223372036854775807,experience::numeric+$3)::bigint WHERE character_id=$1`,[id,gold.toString(),xp.toString()]);
    if(xp)await advanceLevel(c,id,requestId,await readCharacterState(c,id));
    await c.query('UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=$1 AND state_version<9007199254740991',[id]);
    const state=await readCharacterState(c,id),hash=createHash('sha256').update('war.reward:'+requestId).digest('hex');
    await c.query('INSERT INTO mare_game.character_commands(character_id,request_id,request_hash,result) VALUES($1,$2,$3,$4)',
      [id,requestId,hash,JSON.stringify({requestId,action:'war.reward',state})]);
  }
}
