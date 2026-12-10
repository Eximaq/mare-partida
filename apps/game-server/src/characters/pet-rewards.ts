import {createRequire} from 'node:module';
import type {PoolClient} from 'pg';
const rules=createRequire(import.meta.url)('../../../../pet-rules.cjs');
type Kind='xp'|'berry';
/** Server-only individual hunt shares. Caller already owns the character lock
 * and transaction; the fractional ledger commits with the ordinary receipt. */
export async function petRewardLedger(client:PoolClient,id:string,petId:string|null|undefined,eligible:boolean){
 const enabled=eligible&&(petId==='den_den_mushi'||petId==='chouchou');
 let xp=0,berry=0,changed=false,totalXp=0,totalBerry=0;
 if(enabled){
  await client.query('INSERT INTO mare_game.character_pet_rewards(character_id) VALUES($1) ON CONFLICT DO NOTHING',[id]);
  const row=(await client.query('SELECT xp_remainder,berry_remainder FROM mare_game.character_pet_rewards WHERE character_id=$1 FOR UPDATE',[id])).rows[0];
  xp=Number(row.xp_remainder);berry=Number(row.berry_remainder);
 }
 return {
  reward(kind:Kind,base:number,amount:number,validMonster=true){
   if(!Number.isSafeInteger(amount)||amount<0||!Number.isFinite(base)||base<0)throw new RangeError('invalid_pet_reward');
   const prior=kind==='xp'?xp:berry;
   const result=rules.rewardBonus(petId,kind,{base,amount,remainder:prior,eligible:enabled&&validMonster});
   if(enabled&&result.remainder!==prior)changed=true;
   if(kind==='xp'){xp=result.remainder;totalXp+=result.bonus;}else{berry=result.remainder;totalBerry+=result.bonus;}
   return result;
  },
  summary(){return {version:rules.version,petId:enabled?petId:null,xpBonus:totalXp,berryBonus:totalBerry};},
  async save(){if(enabled&&changed)await client.query('UPDATE mare_game.character_pet_rewards SET xp_remainder=$2,berry_remainder=$3 WHERE character_id=$1',[id,xp,berry]);},
 };
}
