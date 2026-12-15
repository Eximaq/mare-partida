import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,readdir,copyFile,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {authDatabase} from './auth-support.mjs';
import {applyMigrations} from '../../apps/game-server/src/db/migrations.js';
import {getGameCatalog} from '../../apps/game-server/src/gameplay/catalog.js';
import {characterCommandSchema} from '@mare/shared';
const defs=getGameCatalog().items;
const migrationDirectory=fileURLToPath(new URL('../../apps/game-server/migrations/',import.meta.url));
async function actor(f:any){
 const login=await f.service.login(randomUUID()+'@example.invalid','fixture');
 const name='Pérolas '+randomUUID().slice(0,8),{id}=await f.service.createCharacter(login.token,{name,classId:'sword',factionId:'pirate'});
 const control=await f.service.acquireControl(login.token,id);
 const input=async(action:string,payload:object={})=>characterCommandSchema.parse({action,payload,requestId:randomUUID(),expectedVersion:(await f.service.characterState(login.token,id)).version,control:{epoch:control.epoch,token:control.token}});
 const send=(command:any)=>f.service.command(login.token,id,command),act=async(action:string,payload:object={})=>send(await input(action,payload));
 const social=(view:string)=>f.service.socialState(login.token,id,{view});
 await act('items.initialize');await social('badge');
 return {id,name,input,send,act,social};
}
function pearl(owner:string,id:string){return {id:randomUUID(),def:defs.findIndex(d=>d.pearlId===id),pearlId:id,level:1,plus:0,locked:false,obtainedAt:20,binding:'character',boundToCharacter:owner,origin:'Impel Down'};}

test('existing high pearls migrate in place then trade and sell once through real server transactions',async()=>{
 const before=await mkdtemp(join(tmpdir(),'mare-pearl-before-'));
 try{
  // A deployed predecessor is a complete prefix, with later releases still pending.
  for(const file of await readdir(migrationDirectory))if(file.endsWith('.sql')&&file<'0134_pearl_level4_trade.sql')await copyFile(join(migrationDirectory,file),join(before,file));
  await authDatabase(async f=>{
   const a=await actor(f),b=await actor(f);
   const level4=pearl(a.id,'pearl_for_4'),level5=pearl(a.id,'pearl_int_5'),low=pearl(a.id,'pearl_vit_3'),stored=pearl(a.id,'pearl_esp_5');
   const inventoryRow=async(id:string)=>(await f.pool.query('SELECT inventory,warehouse,equipment FROM mare_game.game_inventory WHERE character_id=$1',[id])).rows[0];
   const existing=await inventoryRow(a.id);
   existing.equipment.weapon={...existing.equipment.weapon,rarity:'rare',sockets:['pearl_for_4','pearl_vit_3'],socketBindings:[a.id,a.id]};
   await f.pool.query('UPDATE mare_game.game_inventory SET inventory=$2,warehouse=$3,equipment=$4 WHERE character_id=$1',
    [a.id,JSON.stringify([level4,level5,low]),JSON.stringify([stored]),JSON.stringify(existing.equipment)]);
   const mailed=pearl(a.id,'pearl_des_4'),claimed=pearl(a.id,'pearl_des_5');
   const claimedRequest=(await f.pool.query('SELECT request_id FROM mare_game.character_commands WHERE character_id=$1 LIMIT 1',[a.id])).rows[0].request_id;
   const letters=await f.pool.query(`INSERT INTO mare_game.social_mail(character_id,source,source_id,reward_id,title,message,attachments,claimed_at,claimed_request_id)
    VALUES($1,'event','pearl-fixture','pending','Pérola','Teste',$2,NULL,NULL),($1,'event','pearl-fixture','claimed','Pérola','Teste',$3,clock_timestamp(),$4) RETURNING id,reward_id`,[a.id,JSON.stringify([mailed]),JSON.stringify([claimed]),claimedRequest]);
   await applyMigrations(f.pool,migrationDirectory);
   const migrated=await inventoryRow(a.id);
   assert.equal(migrated.inventory[0].binding,undefined);assert.equal(migrated.inventory[1].boundToCharacter,undefined);
   assert.deepEqual(migrated.inventory.map((i:any)=>i.id),[level4.id,level5.id,low.id]);
   assert.equal(migrated.inventory[2].boundToCharacter,a.id);
   assert.equal(migrated.warehouse[0].id,stored.id);assert.equal(migrated.warehouse[0].binding,undefined);
   assert.deepEqual(migrated.equipment.weapon.socketBindings,[null,a.id]);
   const rows=(await f.pool.query('SELECT reward_id,attachments FROM mare_game.social_mail WHERE source_id=$1 ORDER BY reward_id',['pearl-fixture'])).rows;
   assert.deepEqual(rows.find((r:any)=>r.reward_id==='claimed').attachments,[claimed],'claimed receipts remain historical');
   assert.equal(rows.find((r:any)=>r.reward_id==='pending').attachments[0].binding,undefined);
   await f.pool.query(await readFile(join(migrationDirectory,'0134_pearl_level4_trade.sql'),'utf8'));
   assert.deepEqual(await inventoryRow(a.id),migrated,'reapplying migration preserves identities and quantities');
   await a.act('mail.claim',{mailId:letters.rows.find((r:any)=>r.reward_id==='pending').id});
   assert.equal((await inventoryRow(a.id)).inventory.find((i:any)=>i.id===mailed.id).binding,undefined);

   await f.pool.query('UPDATE mare_game.character_progression SET gold=10000 WHERE character_id=$1',[b.id]);
   const publication=await a.input('market.execute',{kind:'market_publish',mode:'direct',itemId:level5.id,quantity:1,price:100,hours:24});
   const published:any=await a.send(publication);assert.deepEqual(await a.send(publication),published);
   const purchase=await b.input('market.execute',{kind:'market_buy',listingId:published.market.listingId,version:published.market.version,amount:100});
   const bought=await b.send(purchase);assert.deepEqual(await b.send(purchase),bought);
   const marketMail=(await f.pool.query("SELECT id FROM mare_game.social_mail WHERE character_id=$1 AND source='market' AND source_id=$2",[b.id,published.market.listingId])).rows[0].id;
   await b.act('mail.claim',{mailId:marketMail});
   await assert.rejects(a.act('market.execute',{kind:'market_publish',mode:'direct',itemId:low.id,quantity:1,price:100,hours:24}),{code:'market_item_untradable'});

   await a.social('badge');await b.social('badge');await a.act('trade.invite',{name:b.name});
   const invite=(await b.social('trade')).invites.find((i:any)=>i.initiatorId===a.id);
   await b.act('trade.respond',{tradeId:invite.id,accept:true});
   await a.act('trade.offer',{tradeId:invite.id,expectedOfferVersion:0,itemId:level4.id,quantity:1});
   for(const who of [a,b])await who.act('trade.lock',{tradeId:invite.id,expectedOfferVersion:1,locked:true});
   await a.act('trade.confirm',{tradeId:invite.id,expectedOfferVersion:1});
   const confirmation=await b.input('trade.confirm',{tradeId:invite.id,expectedOfferVersion:1});
   const receipt=await b.send(confirmation);assert.deepEqual(await b.send(confirmation),receipt);
   const receiver=(await inventoryRow(b.id)).inventory;
   for(const id of [level4.id,level5.id]){
    assert.equal(receiver.filter((i:any)=>i.id===id).length,1);
    assert.equal(receiver.find((i:any)=>i.id===id).binding,undefined);
    assert.equal(receiver.find((i:any)=>i.id===id).boundToCharacter,undefined);
   }
   const sender=(await inventoryRow(a.id)).inventory;
   assert.equal(sender.some((i:any)=>i.id===level4.id||i.id===level5.id),false);
   assert.equal(sender.find((i:any)=>i.id===low.id).boundToCharacter,a.id);
  },before);
 }finally{await rm(before,{recursive:true,force:true});}
});
