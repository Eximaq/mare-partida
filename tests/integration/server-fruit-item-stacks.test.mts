import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {test} from 'node:test';
import type pg from 'pg';
import type {CharacterCommand,OriginalItemInstance} from '@mare/shared';
import type {AuthService} from '../../apps/game-server/src/auth/service.js';
import {getGameCatalog} from '../../apps/game-server/src/gameplay/catalog.js';
import {readOriginalInventory,writeInventory} from '../../apps/game-server/src/gameplay/inventory.js';
import {authDatabase} from './auth-support.mjs';
const {items}=getGameCatalog();
const fruit=(qty:number,fruitId='akuma_kuku_kuku',extra:Partial<OriginalItemInstance>={}):OriginalItemInstance=>{
 const def=items.findIndex(d=>d.fruitId===fruitId);
 return {id:randomUUID(),def,type:'akuma_no_mi',fruitId,rank:items[def]!.rank as OriginalItemInstance['rank'],rarity:items[def]!.rarity as OriginalItemInstance['rarity'],qty,level:1,plus:0,locked:false,obtainedAt:1,origin:'Caçada',...extra};
};
const gear=():OriginalItemInstance=>({id:randomUUID(),def:0,level:1,plus:0,locked:false,obtainedAt:1});
async function actor(service:AuthService,name:string){
 const login=await service.login(randomUUID()+'@example.invalid','fixture');
 const {id}=await service.createCharacter(login.token,{name,classId:'sword',factionId:'pirate'}),lease=await service.acquireControl(login.token,id);
 const input=async(action:string,payload:object={}):Promise<CharacterCommand>=>({requestId:randomUUID(),action,payload,expectedVersion:(await service.characterState(login.token,id)).version,control:{epoch:lease.epoch,token:lease.token}} as CharacterCommand);
 const send=(request:CharacterCommand)=>service.command(login.token,id,request),act=async(action:string,payload:object={})=>send(await input(action,payload));
 const read=()=>service.onlineState(login.token,id),heartbeat=()=>service.socialState(login.token,id,{view:'badge'});
 await act('items.initialize');return {id,name,login,input,send,act,read,heartbeat};
}
async function seed(pool:pg.Pool,id:string,inventory:OriginalItemInstance[],warehouse?:OriginalItemInstance[]){
 await pool.query('UPDATE mare_game.game_inventory SET inventory=$2::jsonb,warehouse=COALESCE($3::jsonb,warehouse) WHERE character_id=$1',[id,JSON.stringify(inventory),warehouse===undefined?null:JSON.stringify(warehouse)]);
}

test('fruit stacks compact on authoritative write and equip, register, split and unequip replay without losing units',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service,'Pilhas de Frutas'),first=fruit(3),second=fruit(4,'akuma_kuku_kuku',{origin:'Correio'}),client=await pool.connect();
 try{
  const stock=(await readOriginalInventory(client,a.id))!;stock.inventory=[first,second];await writeInventory(client,a.id,stock);
  assert.equal(stock.inventory.length,1);assert.equal(stock.inventory[0]!.qty,7);assert.equal(stock.inventory[0]!.id,first.id);
  await writeInventory(client,a.id,(await readOriginalInventory(client,a.id))!);
  assert.equal((await readOriginalInventory(client,a.id))!.inventory[0]!.qty,7);
 }finally{client.release();}
 const equip=await a.input('items.equip',{itemId:first.id}),receipt=await a.send(equip);assert.deepEqual(await a.send(equip),receipt);
 let stock=(await a.read()).originalInventory!;
 assert.equal(stock.inventory[0]!.id,first.id);assert.equal(stock.inventory[0]!.qty,6);assert.equal(stock.equipment.akuma_no_mi!.qty,1);assert.notEqual(stock.equipment.akuma_no_mi!.id,first.id);
 await a.act('fruit.register',{itemId:first.id});assert.equal((await a.read()).originalInventory!.inventory[0]!.qty,6);
 const unequip=await a.input('items.unequip',{slot:'akuma_no_mi'});await a.send(unequip);await a.send(unequip);
 stock=(await a.read()).originalInventory!;assert.equal(stock.equipment.akuma_no_mi,null);assert.equal(stock.inventory.length,1);assert.equal(stock.inventory[0]!.qty,7);
 const split=await a.input('items.split',{itemId:first.id,quantity:2});await a.send(split);await a.send(split);
 stock=(await a.read()).originalInventory!;assert.deepEqual(stock.inventory.map(i=>i.qty),[5,2]);
 await a.act('items.merge',{itemId:stock.inventory[1]!.id,targetId:first.id});stock=(await a.read()).originalInventory!;assert.equal(stock.inventory.length,1);assert.equal(stock.inventory[0]!.qty,7);
}));

test('batch withdrawal rejects partial capacity and accepts compatible fruit piles with an immutable replay receipt',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service,'Retirada de Frutas'),one=fruit(2),two=fruit(3,'akuma_beri_beri');
 await seed(pool,a.id,Array.from({length:249},gear),[one,two]);const before=(await a.read()).originalInventory;
 await assert.rejects(a.act('items.withdraw',{itemIds:[one.id,two.id]}),{code:'inventory_full'});assert.deepEqual((await a.read()).originalInventory,before);
 const third=fruit(3),current=fruit(10);
 await seed(pool,a.id,[current,...Array.from({length:249},gear)],[one,third]);
 const request=await a.input('items.withdraw',{itemIds:[one.id,third.id]}),receipt=await a.send(request);assert.deepEqual(await a.send(request),receipt);
 const after=(await a.read()).originalInventory!;assert.equal(after.warehouse!.length,0);assert.equal(after.inventory.length,250);assert.equal(after.inventory.find(i=>i.fruitId==='akuma_kuku_kuku')!.qty,15);
 assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.game_inventory_events WHERE request_id=$1',[request.requestId])).rows[0].n,1);
}));

test('an active trade reserves the whole fruit identity and transfers only the reviewed quantity once',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service,'Ofertante Fruta'),b=await actor(service,'Recebedor Fruta'),offered=fruit(6),existing=fruit(2);
 await seed(pool,a.id,[offered]);await seed(pool,b.id,[existing]);await a.heartbeat();await b.heartbeat();
 await a.act('trade.invite',{name:b.name});
 const pending=(await service.socialState(b.login.token,b.id,{view:'trade'}) as any).invites.find((i:any)=>i.initiatorId===a.id);
 await b.act('trade.respond',{tradeId:pending.id,accept:true});await a.act('trade.offer',{tradeId:pending.id,expectedOfferVersion:0,itemId:offered.id,quantity:3});
 await assert.rejects(a.act('items.equip',{itemId:offered.id}),{code:'trade_item_reserved'});
 await assert.rejects(a.act('items.split',{itemId:offered.id,quantity:1}),{code:'inventory_preview_changed'});
 assert.equal((await a.read()).originalInventory!.inventory[0]!.qty,6);
 await a.act('trade.lock',{tradeId:pending.id,expectedOfferVersion:1,locked:true});await b.act('trade.lock',{tradeId:pending.id,expectedOfferVersion:1,locked:true});
 await a.act('trade.confirm',{tradeId:pending.id,expectedOfferVersion:1});const request=await b.input('trade.confirm',{tradeId:pending.id,expectedOfferVersion:1}),receipt=await b.send(request);assert.deepEqual(await b.send(request),receipt);
 const left=(await a.read()).originalInventory!.inventory,right=(await b.read()).originalInventory!.inventory;
 assert.equal(left.length,1);assert.equal(left[0]!.id,offered.id);assert.equal(left[0]!.qty,3);assert.equal(right.length,1);assert.equal(right[0]!.id,existing.id);assert.equal(right[0]!.qty,5);
}));

test('market escrow splits a fruit stack and mail delivery merges only the purchased units into a full bag',()=>authDatabase(async({service,pool})=>{
 const seller=await actor(service,'Mercador Fruta'),buyer=await actor(service,'Comprador Fruta'),offered=fruit(8),existing=fruit(2);
 await seed(pool,seller.id,[offered]);await seed(pool,buyer.id,[existing,...Array.from({length:249},gear)]);
 await pool.query('UPDATE mare_game.character_progression SET gold=10000 WHERE character_id=$1',[buyer.id]);
 const publish=await seller.input('market.execute',{kind:'market_publish',itemId:offered.id,quantity:3,mode:'direct',price:100,hours:24}),published=await seller.send(publish);assert.deepEqual(await seller.send(publish),published);
 const listing=(await pool.query('SELECT id,version,quantity,item FROM mare_game.market_listings WHERE seller_id=$1',[seller.id])).rows[0];
 assert.equal(listing.quantity,3);assert.equal(listing.item.qty,3);assert.notEqual(listing.item.id,offered.id);assert.equal((await seller.read()).originalInventory!.inventory[0]!.qty,5);
 const purchase=await buyer.input('market.execute',{kind:'market_buy',listingId:listing.id,version:listing.version,amount:100}),bought=await buyer.send(purchase);assert.deepEqual(await buyer.send(purchase),bought);
 const {delivery_mail_id:mailId}=(await pool.query('SELECT delivery_mail_id FROM mare_game.market_listings WHERE id=$1',[listing.id])).rows[0];assert(mailId);
 const claim=await buyer.input('mail.claim',{mailId}),claimed=await buyer.send(claim);assert.deepEqual(await buyer.send(claim),claimed);
 const bag=(await buyer.read()).originalInventory!.inventory;assert.equal(bag.length,250);assert.equal(bag.find(i=>i.id===existing.id)!.qty,5);assert.equal((await seller.read()).originalInventory!.inventory[0]!.qty,5);
 assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.game_inventory_events WHERE request_id=$1',[claim.requestId])).rows[0].n,1);
}));
