import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {characterCommandSchema} from '@mare/shared';
import {authDatabase} from './auth-support.mjs';
const engine=createRequire(import.meta.url)('../../world-battle.cjs');
const item=(def:number,extra:object={})=>({id:randomUUID(),def,level:1,plus:0,locked:false,obtainedAt:1,...extra});
async function actor(service:any,pool:any){
 const login=await service.login(randomUUID()+'@example.invalid','fixture');
 const {id}=await service.createCharacter(login.token,{name:'Resgate'+randomUUID().replaceAll('-','').slice(0,6),classId:'sword',factionId:'pirate'});
 const lease=await service.acquireControl(login.token,id),read=()=>service.onlineState(login.token,id);
 const prepare=async(action:string,payload:object={})=>characterCommandSchema.parse({action,payload,requestId:randomUUID(),expectedVersion:(await read()).state.version,control:{epoch:lease.epoch,token:lease.token}});
 const send=(command:any)=>service.command(login.token,id,command),act=async(action:string,payload:object={})=>send(await prepare(action,payload));
 for(const action of ['items.initialize','world.initialize','battle.start'])await act(action);
 return {id,read,send,prepare,act,put:async(items:object[])=>pool.query('UPDATE mare_game.game_inventory SET inventory=$2 WHERE character_id=$1',[id,JSON.stringify(items)])};
}
test('server box openings settle RNG and Berry exactly once across retry/concurrency and reject wrong or protected items',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service,pool),small=item(257,{qty:2}),large=item(258),gear=item(259),epic=item(260);
 await a.put([small,large,gear,epic]);
 const before=await a.read(),command=await a.prepare('items.open-box',{itemId:small.id,quantity:2});
 const replies=await Promise.all([a.send(command),a.send(command)]);assert.deepEqual(replies[0],replies[1]);
 let after=await a.read(),gain=BigInt(after.state.gold)-BigInt(before.state.gold);assert(gain>=2000n&&gain<=50000n);
 assert.equal(after.originalInventory.inventory.some((i:any)=>i.id===small.id),false);
 assert.equal((await pool.query("SELECT count(*)::int n FROM mare_game.game_inventory_events WHERE character_id=$1 AND action='items.open-box'",[a.id])).rows[0].n,1);
 await assert.rejects(a.act('items.open-box',{itemId:small.id}),{code:'item_not_found'});
 await a.act('items.open-box',{itemId:large.id});after=await a.read();gain=BigInt(after.state.gold)-BigInt(before.state.gold);assert(gain>=4000n&&gain<=85000n);
 for(const [box,allowed] of [[gear,['common','uncommon','rare']],[epic,['epic']]] as const){
  const previous=await a.read();await a.act('items.open-box',{itemId:box.id});const next=await a.read();
  const created=next.originalInventory.inventory.filter((i:any)=>!previous.originalInventory.inventory.some((old:any)=>old.id===i.id));
  assert.equal(created.length,1);assert.equal(created[0].level,next.state.level);assert((allowed as readonly string[]).includes(created[0].rarity));
 }
 const locked=item(257,{locked:true});await a.put([locked]);await assert.rejects(a.act('items.open-box',{itemId:locked.id}),{code:'item_protected'});
 assert.deepEqual((await a.read()).originalInventory.inventory,[locked]);
}));
test('Impel migration binds existing supply and sockets, returns active listings, and is idempotent',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service,pool),b=await actor(service,pool),box=item(58,{origin:'Impel Down · Andar 1'}),pearl=item(33,{pearlId:'pearl_for_1',origin:'Impel Down · Andar 1'}),legacy=item(0,{sockets:['pearl_for_1']});
 await a.put([box,pearl,legacy]);
 const listed=item(58,{origin:'Impel Down'}),listing=(await pool.query("INSERT INTO mare_game.market_listings(seller_id,mode,item,details,quantity,min_offer,fee_bps,expires_at) VALUES($1,'auction',$2,'{\"name\":\"Caixa de Pérolas\"}',1,1000,1000,clock_timestamp()+interval '1 day') RETURNING id",[a.id,JSON.stringify(listed)])).rows[0].id;
 await pool.query('UPDATE mare_game.character_progression SET gold=5000 WHERE character_id=$1',[b.id]);
 await pool.query('INSERT INTO mare_game.market_proposals(listing_id,buyer_id,amount) VALUES($1,$2,1000)',[listing,b.id]);
 const trade=randomUUID();await pool.query("INSERT INTO mare_game.social_trades(id,initiator_id,target_id,status,expires_at) VALUES($1,$2,$3,'active',clock_timestamp()+interval '10 minutes')",[trade,a.id,b.id]);
 await pool.query('INSERT INTO mare_game.social_trade_members(character_id,trade_id) VALUES($1,$3),($2,$3)',[a.id,b.id,trade]);
 await pool.query('INSERT INTO mare_game.social_trade_reservations(character_id,item_id,trade_id,quantity,item) VALUES($1,$2,$3,1,$4)',[a.id,box.id,trade,JSON.stringify(box)]);
 await pool.query("UPDATE mare_game.character_battles SET simulation=jsonb_set(simulation,'{rulesHash}',to_jsonb('e381bc33173cd106bc6543b1d0ef6ae68043d30ba5cd84c7896c7ccd88ab2b94'::text)) WHERE character_id=$1",[a.id]);
 const battleBefore=(await pool.query('SELECT simulation FROM mare_game.character_battles WHERE character_id=$1',[a.id])).rows[0].simulation;
 let sql='';try{sql=await readFile(new URL('../../apps/game-server/migrations/0116_impel_reward_binding.sql',import.meta.url),'utf8');}catch(error){if((error as any).code!=='ENOENT')throw error;}
 const client=await pool.connect();try{await client.query('BEGIN');if(sql)await client.query(sql);await client.query('COMMIT');}finally{client.release();}
 const stored=(await pool.query('SELECT inventory FROM mare_game.game_inventory WHERE character_id=$1',[a.id])).rows[0].inventory;
 assert.equal(stored[0].boundToCharacter,a.id);assert.equal(stored[1].boundToCharacter,a.id);assert.equal(stored[2].socketBindings[0],a.id);assert.equal(stored[2].binding,undefined);
 const sale=(await pool.query('SELECT status,delivery_mail_id FROM mare_game.market_listings WHERE id=$1',[listing])).rows[0];assert.equal(sale.status,'cancelled');assert(sale.delivery_mail_id);
 const mail=(await pool.query('SELECT attachments FROM mare_game.social_mail WHERE id=$1',[sale.delivery_mail_id])).rows[0];assert.equal(mail.attachments[0].boundToCharacter,a.id);
 assert.equal((await pool.query('SELECT gold FROM mare_game.character_progression WHERE character_id=$1',[b.id])).rows[0].gold,'6000');
 assert.equal((await pool.query('SELECT status FROM mare_game.market_proposals WHERE listing_id=$1',[listing])).rows[0].status,'closed');
 assert.equal((await pool.query('SELECT status FROM mare_game.social_trades WHERE id=$1',[trade])).rows[0].status,'cancelled');
 assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.social_trade_reservations WHERE trade_id=$1',[trade])).rows[0].n,0);
 // 0116 stores its historical signature. The live engine upgrades it on read.
 const migrated=(await pool.query('SELECT simulation FROM mare_game.character_battles WHERE character_id=$1',[a.id])).rows[0].simulation;
 assert.deepEqual(migrated,{...battleBefore,rulesHash:'528ad64b7ed71f975ecd4805ccece680f1b828dbe3eedaf5e37045ba397ef95e'});
 engine.upgradeBalance(migrated);
 assert.deepEqual(migrated,{...battleBefore,rulesHash:engine.rulesHash});
 const repeat=await pool.connect();try{await repeat.query('BEGIN');await repeat.query(sql);await repeat.query('COMMIT');}finally{repeat.release();}
 assert.deepEqual((await pool.query('SELECT inventory FROM mare_game.game_inventory WHERE character_id=$1',[a.id])).rows[0].inventory,stored);
 assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.social_mail WHERE id=$1',[sale.delivery_mail_id])).rows[0].n,1);
}));
