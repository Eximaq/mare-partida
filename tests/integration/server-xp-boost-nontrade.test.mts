import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,readdir,copyFile,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {characterCommandSchema,type CharacterCommand,type OriginalItemInstance} from '@mare/shared';
import {authDatabase,seedKairoseki} from './auth-support.mjs';
import {parseMarketRead,marketItemDetails,executeMarket} from '../../apps/game-server/src/characters/market.js';

const item=(def:number,extra:object={}):OriginalItemInstance=>({id:randomUUID(),def,level:1,plus:0,locked:false,obtainedAt:1,qty:2,rarity:'epic',...extra});
const migrations=fileURLToPath(new URL('../../apps/game-server/migrations/',import.meta.url));
const policyMigration='0120_xp_boost_nontrade.sql';

async function actor(service:any,pool:any){
 const login=await service.login(randomUUID()+'@example.invalid','fixture');
 const {id}=await service.createCharacter(login.token,{name:'Boost '+randomUUID().slice(0,6),classId:'sword',factionId:'pirate'});
 const lease=await service.acquireControl(login.token,id),read=()=>service.onlineState(login.token,id);
 const prepare=async(action:string,payload:object={})=>characterCommandSchema.parse({action,payload,requestId:randomUUID(),expectedVersion:(await read()).state.version,control:{epoch:lease.epoch,token:lease.token}});
 const act=async(action:string,payload:object={})=>service.command(login.token,id,await prepare(action,payload));
 const trades=()=>service.socialState(login.token,id,{view:'trade'});
 const market=(view:string)=>service.marketState(login.token,id,parseMarketRead(new URLSearchParams('view='+view)));
 await act('items.initialize');await service.socialState(login.token,id,{view:'badge'});
 await pool.query('UPDATE mare_game.character_progression SET gold=5000 WHERE character_id=$1',[id]);
 return {id,read,prepare,act,trades,market,put:async(items:OriginalItemInstance[])=>pool.query('UPDATE mare_game.game_inventory SET inventory=$2 WHERE character_id=$1',[id,JSON.stringify(items)])};
}

test('old XP boosts and new contract rewards cannot be listed, offered or sold, while owner activation still works',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service,pool),b=await actor(service,pool),peerBefore=(await b.read()).originalInventory.inventory;
 const daily=(await a.read()).contracts.daily;
 for(const goal of daily.objectives)goal.current=goal.target;
 await pool.query('UPDATE mare_game.contract_daily_cycles SET state=$3 WHERE character_id=$1 AND cycle=$2',[a.id,daily.cycle,JSON.stringify(daily)]);
 await a.act('contract.claim',{contractId:'daily-reward'});
 const earned=(await a.read()).originalInventory.inventory.find((entry:OriginalItemInstance)=>entry.origin==='Missões diárias');
 assert.ok(earned);
 const legacy=item(186,{origin:'Missões semanais'}),shop=item(247);
 await a.put([earned,legacy,shop]);
 assert.deepEqual((await a.market('inventory')).entries,[]);
 assert.deepEqual((await a.trades()).eligibleItems,[]);
 await a.act('trade.invite',{targetId:b.id});
 const invitation=(await b.trades()).invites[0];
 await b.act('trade.respond',{tradeId:invitation.id,accept:true});
 for(const boost of [earned,legacy,shop]){
  await assert.rejects(a.act('market.execute',{kind:'market_publish',itemId:boost.id,quantity:1,mode:'direct',price:100,hours:24}),{code:'market_item_untradable'});
  await assert.rejects(a.act('trade.offer',{tradeId:invitation.id,expectedOfferVersion:0,itemId:boost.id,quantity:1}),{code:'trade_item_ineligible'});
  await assert.rejects(a.act('items.sell',{itemId:boost.id}),{code:'item_protected'});
  await assert.rejects(a.act('items.sell-batch',{items:[{itemId:boost.id,quantity:boost.qty??1,unitPrice:21}]}),{code:'item_protected'});
 }
 assert.deepEqual((await a.read()).originalInventory.inventory,[earned,legacy,shop]);
 // Use the ordinary owner command; only activation consumes the earned boost.
 await a.act('items.use-xp-boost',{itemId:earned.id});
 const after=await a.read();
 assert.ok(after.contracts.xpBoostUntil>Date.now()+3_500_000);
 assert.deepEqual(after.originalInventory.inventory,[legacy,shop]);
 assert.equal(after.state.gold,'5000');
 assert.deepEqual((await b.read()).originalInventory.inventory,peerBefore);
}));

test('XP migration returns legacy listings, refunds both currencies, releases trades and keeps old sales intact on repeat',async()=>{
 const previous=await mkdtemp(join(tmpdir(),'kaizoku-xp-before-'));
 try{
  for(const name of await readdir(migrations))if(name.endsWith('.sql')&&name<policyMigration)await copyFile(join(migrations,name),join(previous,name));
  await authDatabase(async({service,pool})=>{
   const a=await actor(service,pool),b=await actor(service,pool);
   await seedKairoseki(pool,b.id,1000);
   const berry=item(186),kairoseki=item(247),reserved=item(186),sold=item(186);
   await a.put([berry,kairoseki,sold,reserved]);
   const command=async(id:string,data:object)=>(await pool.query('SELECT mare_game.market_command($1,$2::jsonb,1000,20,0) receipt',[id,JSON.stringify(data)])).rows[0].receipt;
   const publish=async(boost:OriginalItemInstance,currency='berry',mode='auction')=>command(a.id,{kind:'market_publish',itemId:boost.id,item:boost,details:marketItemDetails(boost),quantity:2,hours:24,currency,mode,...(mode==='auction'?{minOffer:100}:{price:100})});
   const historical=await publish(sold,'berry','direct');
   const completed=await command(b.id,{kind:'market_buy',listingId:historical.listingId,version:1,amount:100});
   const sales=[await publish(berry),await publish(kairoseki,'kairoseki')];
   const offers=[];
   for(const listing of sales)offers.push(await command(b.id,{kind:'market_offer',listingId:listing.listingId,version:1,amount:300}));
   const trade=randomUUID();
   await pool.query("INSERT INTO mare_game.social_trades(id,initiator_id,target_id,status,expires_at) VALUES($1,$2,$3,'active',clock_timestamp()+interval '5 minutes')",[trade,a.id,b.id]);
   await pool.query('INSERT INTO mare_game.social_trade_members(character_id,trade_id) VALUES($1,$3),($2,$3)',[a.id,b.id,trade]);
   await pool.query('INSERT INTO mare_game.social_trade_reservations(character_id,item_id,trade_id,quantity,item) VALUES($1,$2,$3,1,$4)',[a.id,reserved.id,trade,JSON.stringify(reserved)]);
   const inventoryBefore=(await pool.query('SELECT inventory FROM mare_game.game_inventory WHERE character_id=$1',[a.id])).rows[0].inventory;
   const historicalBefore=(await pool.query('SELECT * FROM mare_game.market_listings WHERE id=$1',[historical.listingId])).rows[0];
   const client=await pool.connect();
   try{
    const offer=await b.prepare('market.execute',{kind:'market_offer',listingId:sales[0].listingId,version:1,amount:301,proposalId:offers[0].proposalId,proposalVersion:offers[0].proposalVersion});
    await assert.rejects(executeMarket(client,b.id,offer as Extract<CharacterCommand,{action:'market.execute'}>),{code:'market_item_untradable'},'runtime rechecks legacy escrow against the current catalog');
   }finally{client.release();}
   let sql='';try{sql=await readFile(join(migrations,policyMigration),'utf8');}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
   await pool.query(sql||'SELECT 1');
   const rows=(await pool.query('SELECT status,delivery_mail_id,item FROM mare_game.market_listings WHERE id=ANY($1::uuid[]) ORDER BY currency',[sales.map(row=>row.listingId)])).rows;
   assert.deepEqual(rows.map(row=>row.status),['cancelled','cancelled']);
   const mails=(await pool.query('SELECT character_id,attachments FROM mare_game.social_mail WHERE id=ANY($1::uuid[]) ORDER BY id',[rows.map(row=>row.delivery_mail_id)])).rows;
   assert.equal(mails.length,2);assert.ok(mails.every(row=>row.character_id===a.id));
   assert.deepEqual(mails.flatMap(row=>row.attachments).map(boost=>boost.id).sort(),[berry.id,kairoseki.id].sort());
   const wallets=async()=>({berry:(await pool.query('SELECT gold FROM mare_game.character_progression WHERE character_id=$1',[b.id])).rows[0].gold,kairoseki:(await pool.query('SELECT balance FROM mare_game.account_kairoseki WHERE account_id=(SELECT account_id FROM mare_game.characters WHERE id=$1)',[b.id])).rows[0].balance});
   assert.deepEqual(await wallets(),{berry:'4900',kairoseki:'1000'});
   assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.market_proposals WHERE listing_id=ANY($1::uuid[]) AND status=\'pending\'',[sales.map(row=>row.listingId)])).rows[0].n,0);
   assert.equal((await pool.query('SELECT status FROM mare_game.social_trades WHERE id=$1',[trade])).rows[0].status,'cancelled');
   assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.social_trade_reservations WHERE trade_id=$1',[trade])).rows[0].n,0);
   assert.deepEqual((await pool.query('SELECT inventory FROM mare_game.game_inventory WHERE character_id=$1',[a.id])).rows[0].inventory,inventoryBefore);
   assert.deepEqual((await pool.query('SELECT * FROM mare_game.market_listings WHERE id=$1',[historical.listingId])).rows[0],historicalBefore);
   await assert.rejects(publish(reserved),{message:'market_item_untradable'});
   assert.deepEqual((await pool.query('SELECT inventory FROM mare_game.game_inventory WHERE character_id=$1',[a.id])).rows[0].inventory,inventoryBefore,'rejected SQL publication rolls back inventory removal');
   const count=(await pool.query('SELECT count(*)::int n FROM mare_game.social_mail')).rows[0].n;
   await pool.query(sql);
   assert.deepEqual(await wallets(),{berry:'4900',kairoseki:'1000'});
   assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.social_mail')).rows[0].n,count);
   await a.act('mail.claim',{mailId:rows[0].delivery_mail_id});
   assert.equal((await a.read()).originalInventory.inventory.filter((boost:OriginalItemInstance)=>boost.def===186).reduce((sum:number,boost:OriginalItemInstance)=>sum+(boost.qty??1),0),4,'returned XP stacks with the two still-owned boosts');
   await a.act('mail.claim',{mailId:rows[0].delivery_mail_id});
   assert.equal((await a.read()).originalInventory.inventory.filter((boost:OriginalItemInstance)=>boost.def===186).reduce((sum:number,boost:OriginalItemInstance)=>sum+(boost.qty??1),0),4,'claim retry cannot duplicate returned escrow');
   await b.act('mail.claim',{mailId:completed.mailId});
   assert.ok((await b.read()).originalInventory.inventory.some((boost:OriginalItemInstance)=>boost.id===sold.id),'previously completed purchases remain redeemable');
  },previous);
 }finally{await rm(previous,{recursive:true,force:true});}
});
