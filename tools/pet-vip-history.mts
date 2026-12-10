import {parseArgs} from 'node:util';
import pg from 'pg';
import {recognizeVerifiedVipPurchase,revokeVerifiedVipPurchase} from '../apps/game-server/src/characters/pets.js';

const {values}=parseArgs({options:{operation:{type:'string'},account:{type:'string'},source:{type:'string'},product:{type:'string'},evidence:{type:'string'},operator:{type:'string'}}});
const {operation,account,source,product,evidence,operator}=values;
if(!['recognize','revoke'].includes(operation??'')||!account||!source||!evidence||!operator||operation==='recognize'&&!['vip-7d','vip-30d'].includes(product??'')){
 console.error('Usage: PET_ADMIN_DATABASE_URL=... node --import tsx tools/pet-vip-history.mts --operation recognize|revoke --account UUID --source UNIQUE_RECEIPT_REFERENCE --product vip-7d|vip-30d --evidence VERIFIED_REFERENCE_OR_CANCELLATION_REASON --operator ADMIN_ID');
 process.exitCode=2;
}else if(!process.env.PET_ADMIN_DATABASE_URL){
 console.error('PET_ADMIN_DATABASE_URL must identify an administrative database connection. No default connection is used.');process.exitCode=2;
}else{
 const pool=new pg.Pool({connectionString:process.env.PET_ADMIN_DATABASE_URL,max:1}),client=await pool.connect();
 try{
  await client.query('BEGIN');
  const changed=operation==='recognize'?await recognizeVerifiedVipPurchase(client,{accountId:account,sourceKey:source,product:product as 'vip-7d'|'vip-30d',evidence,operator}):
   await revokeVerifiedVipPurchase(client,{accountId:account,sourceKey:source,reason:evidence,operator});
  await client.query('COMMIT');
  console.log(JSON.stringify({committed:true,changed,operation,accountId:account,sourceKey:source}));
 }catch(error){
  await client.query('ROLLBACK');console.error('No change committed:',(error as {code?:string}).code??'administration_failed');process.exitCode=1;
 }finally{client.release();await pool.end();}
}
