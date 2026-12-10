import type {PoolClient} from 'pg';
import {AuthFault} from '../auth/errors.js';
import {crewMaterialProfessions,crewShipMaterials,crewExpeditionPolicy,type CrewMaterialRequirement} from './crew-config.js';

export async function crewMaterialsAvailable(client:PoolClient){
  return Boolean((await client.query("SELECT to_regclass('mare_game.crew_ship_materials') present")).rows[0]?.present);
}

export async function readCrewMaterials(client:PoolClient,crewId:string,dayKey:string){
  const available=await crewMaterialsAvailable(client);
  const balances=available?(await client.query<{profession:string;amount:string}>(
    'SELECT profession,amount::text amount FROM mare_game.crew_ship_materials WHERE crew_id=$1',[crewId])).rows:[];
  const daily=available?(await client.query<{profession:string;amount:number;contributors:number}>(`
    SELECT profession,COALESCE(sum(material_amount),0)::int amount,count(*)::int contributors
    FROM mare_game.crew_expedition_runs WHERE crew_id=$1 AND day_key=$2::date AND settled_at IS NOT NULL
      AND status IN ('completed','defeated') AND damage>0 GROUP BY profession`,[crewId,dayKey])).rows:[];
  return crewMaterialProfessions.map(profession=>({profession,name:crewShipMaterials[profession].name,
    amount:Number(balances.find(row=>row.profession===profession)?.amount??0),
    dailyAmount:daily.find(row=>row.profession===profession)?.amount??0,dailyLimit:crewExpeditionPolicy.materialDailyLimit,
    contributors:daily.find(row=>row.profession===profession)?.contributors??0}));
}

/** Caller holds the crew row lock. Debit and the upgrade share one transaction. */
export async function spendCrewMaterials(client:PoolClient,crewId:string,characterId:string,requestId:string,requirements:readonly CrewMaterialRequirement[]){
  if(!await crewMaterialsAvailable(client))throw new AuthFault(503,'crew_expedition_unavailable');
  const rows=(await client.query<{profession:string;amount:string}>(
    'SELECT profession,amount::text amount FROM mare_game.crew_ship_materials WHERE crew_id=$1 ORDER BY profession FOR UPDATE',[crewId])).rows;
  for(const requirement of requirements){
    if(Number(rows.find(row=>row.profession===requirement.profession)?.amount??0)<requirement.required)
      throw new AuthFault(409,'crew_insufficient_materials');
  }
  for(const {profession,required} of requirements){
    await client.query('UPDATE mare_game.crew_ship_materials SET amount=amount-$3 WHERE crew_id=$1 AND profession=$2',[crewId,profession,required]);
    await client.query(`INSERT INTO mare_game.crew_ship_material_ledger(crew_id,character_id,source_id,profession,kind,amount)
      VALUES($1,$2,$3,$4,'upgrade',$5)`,[crewId,characterId,requestId,profession,-required]);
  }
}
