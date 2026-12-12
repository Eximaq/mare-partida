import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {authDatabase} from './auth-support.mjs';
import {getGameCatalog} from '../../apps/game-server/src/gameplay/catalog.js';
import {sendOfficialMail} from '../../apps/game-server/src/characters/mail.js';

const {items:defs}=getGameCatalog(),forge=createRequire(import.meta.url)('../../forge-system.js');
const item=(def:number,origin:string,extra:Record<string,unknown>={})=>({id:randomUUID(),def,level:1,plus:0,locked:false,obtainedAt:1,origin,...extra});
const consumable=(kind:string,qty:number,origin:string,extra:Record<string,unknown>={})=>item(defs.findIndex(d=>d.kind===kind),origin,{qty,...extra});
const pearl=(pearlId:string,origin:string,qty?:number)=>item(defs.findIndex(d=>d.pearlId===pearlId),origin,{pearlId,...(qty===undefined?{}:{qty})});
const fragment=(rank:string,quantity:number,origin:string,extra:Record<string,unknown>={})=>{
 const def=defs.findIndex(d=>d.kind==='akuma-fragment'&&d.rank===rank);
 return item(def,origin,{rank,materialId:defs[def]!.materialId,rarity:defs[def]!.rarity,quantity,...extra});
};
const gear=()=>forge.normalizeItem(item(0,'Equipamento preservado',{rarity:'epic'}),defs,()=>0);

async function actor(f:any){
 const name='Stack'+randomUUID().replaceAll('-','').slice(0,10),email=randomUUID()+'@example.invalid';
 const login=await f.service.login(email,'fixture'),c=await f.service.createCharacter(login.token,{name,classId:'sword',factionId:'pirate'}),lease=await f.service.acquireControl(login.token,c.id);
 const state=()=>f.service.characterState(login.token,c.id),read=()=>f.service.onlineState(login.token,c.id),input=async(action:string,payload:any={})=>({requestId:randomUUID(),expectedVersion:(await state()).version,action,payload,control:{epoch:lease.epoch,token:lease.token}}),send=(request:any)=>f.service.command(login.token,c.id,request),act=async(action:string,payload:any={})=>send(await input(action,payload));
 const social=(view:string)=>f.service.socialState(login.token,c.id,{view});
 await act('items.initialize');return {id:c.id,name,email,login,read,state,input,send,act,social};
}
async function seed(f:any,a:any,inventory:any[],warehouse:any[]=[]){
 await f.pool.query('UPDATE mare_game.game_inventory SET inventory=$2::jsonb,warehouse=$3::jsonb WHERE character_id=$1',[a.id,JSON.stringify(inventory),JSON.stringify(warehouse)]);
}
async function reserve(f:any,a:any,b:any,entry:any){
 const tradeId=randomUUID();
 await f.pool.query("INSERT INTO mare_game.social_trades(id,initiator_id,target_id,status,expires_at) VALUES($1,$2,$3,'active',clock_timestamp()+interval '1 hour')",[tradeId,a.id,b.id]);
 await f.pool.query('INSERT INTO mare_game.social_trade_members(character_id,trade_id) VALUES($1,$3),($2,$3)',[a.id,b.id,tradeId]);
 await f.pool.query('INSERT INTO mare_game.social_trade_reservations(character_id,item_id,trade_id,quantity,item) VALUES($1,$2,$3,1,$4)',[a.id,entry.id,tradeId,JSON.stringify(entry)]);
 return tradeId;
}
async function mail(f:any,a:any,attachments:any[]){
 const client=await f.pool.connect();
 try{return await sendOfficialMail(client,a.id,{source:'event',sourceId:randomUUID(),rewardId:'stack-test',title:'Prêmio de teste',message:'Entrega de itens',makeAttachments:()=>attachments});}
 finally{client.release();}
}
const qty=(entry:any)=>entry.quantity??entry.qty??1;

test('pearl boxes fill existing stacks in a full bag with an immutable replayable receipt',()=>authDatabase(async f=>{
 const a=await actor(f),boxDef=defs.findIndex(d=>d.kind==='pearl-box'&&d.boxLevel===1);
 const box=item(boxDef,'Impel Down',{qty:4,binding:'character',boundToCharacter:a.id});
 const stones=defs.filter(d=>d.kind==='pearl'&&typeof d.pearlId==='string'&&d.pearlId.endsWith('_1')).map(d=>({...pearl(String(d.pearlId),'Forja',2),binding:'character',boundToCharacter:a.id}));
 await seed(f,a,[box,...stones,...Array.from({length:244},gear)]);
 const before=await a.state(),request=await a.input('items.open-box',{itemId:box.id,quantity:3});
 const receipt=await a.send(request);assert.deepEqual(await a.send(request),receipt);
 const after=await a.read(),bag=after.originalInventory.inventory;
 assert.equal(bag.length,250);assert.equal(bag.find((entry:any)=>entry.id===box.id).qty,1);
 assert.equal(bag.filter((entry:any)=>defs[entry.def]?.kind==='pearl').reduce((sum:number,entry:any)=>sum+qty(entry),0),13);
 assert.equal(after.state.gold,before.gold);assert.equal(after.state.version,before.version+1);
}));

test('saving an existing inventory compacts matching origins in bag and warehouse without touching reserved or distinct traits',()=>authDatabase(async f=>{
 const a=await actor(f),b=await actor(f),marker=gear(),reserved=consumable('haki-book',7,'Livro reservado'),bookA=consumable('haki-book',2,'Caçada'),bookB=consumable('haki-book',3,'Correio'),locked=consumable('haki-book',4,'Evento',{locked:true});
 const xpA=consumable('xp-boost',2,'Login'),xpB=consumable('xp-boost',3,'Indicação'),pearlA=pearl('pearl_for_4','Impel Down'),pearlB=pearl('pearl_for_4','Mercado'),otherPearl=pearl('pearl_des_4','Mercado');
 const fragA=fragment('E',6,'Mapa'),fragB=fragment('E',8,'Evento'),bound=fragment('E',2,'Masmorra',{binding:'character',boundToCharacter:a.id}),otherRank=fragment('D',4,'Mapa');
 const storedA=pearl('pearl_for_5','Andar alto'),storedB=pearl('pearl_for_5','Troca');
 await seed(f,a,[marker,reserved,bookA,bookB,locked,xpA,xpB,pearlA,pearlB,otherPearl,fragA,fragB,bound,otherRank],[storedA,storedB]);
 await reserve(f,a,b,reserved);
 const original=(await f.pool.query('SELECT alpha_snapshot FROM mare_game.game_inventory WHERE character_id=$1',[a.id])).rows[0].alpha_snapshot,progress=await a.state();
 const command=await a.input('items.lock',{itemId:marker.id,locked:true}),receipt=await a.send(command);assert.deepEqual(await a.send(command),receipt);
 const after=await a.read(),bag=after.originalInventory.inventory,warehouse=after.originalInventory.warehouse;
 assert.deepEqual(bag.find((x:any)=>x.id===reserved.id),reserved);
 assert.deepEqual(bag.find((x:any)=>x.id===locked.id),locked);
 assert.equal(qty(bag.find((x:any)=>x.id===bookA.id)),5);
 assert.equal(qty(bag.find((x:any)=>x.id===xpA.id)),5);
 assert.equal(qty(bag.find((x:any)=>x.id===pearlA.id)),2);
 assert.equal(qty(bag.find((x:any)=>x.id===fragA.id)),14);
 assert.deepEqual(bag.find((x:any)=>x.id===bound.id),bound);
 assert.deepEqual(bag.find((x:any)=>x.id===otherRank.id),otherRank);
 assert.deepEqual(bag.find((x:any)=>x.id===otherPearl.id),otherPearl);
 for(const removed of [bookB,xpB,pearlB,fragB])assert.equal(bag.some((x:any)=>x.id===removed.id),false);
 assert.deepEqual(warehouse.map((x:any)=>[x.id,qty(x)]),[[storedA.id,2]]);
 assert.equal(after.state.gold,progress.gold);assert.equal(after.state.experience,progress.experience);
 assert.deepEqual((await f.pool.query('SELECT alpha_snapshot FROM mare_game.game_inventory WHERE character_id=$1',[a.id])).rows[0].alpha_snapshot,original);
 const login=await f.service.login(a.email,'fixture');assert.deepEqual((await f.service.onlineState(login.token,a.id)).originalInventory,after.originalInventory);
 assert.deepEqual((await f.pool.query('SELECT item FROM mare_game.social_trade_reservations WHERE character_id=$1',[a.id])).rows[0].item,reserved);
}));

test('manual cross-origin merge and warehouse transfers preserve fragment totals and their bindings through replay',()=>authDatabase(async f=>{
 const a=await actor(f),first=fragment('C',6,'Caçada'),second=fragment('C',7,'Poneglyph'),bound=fragment('C',5,'Masmorra',{binding:'character',boundToCharacter:a.id});
 await seed(f,a,[first,second,bound]);
 const request=await a.input('items.merge',{itemId:second.id,targetId:first.id}),receipt=await a.send(request);assert.deepEqual(await a.send(request),receipt);
 let view=await a.read();assert.deepEqual(view.originalInventory.inventory.map((x:any)=>[x.id,x.quantity]),[[first.id,13],[bound.id,5]]);
 await assert.rejects(a.act('items.merge',{itemId:bound.id,targetId:first.id}),{code:'inventory_preview_changed'});
 await a.act('items.store',{itemIds:[first.id,bound.id]});view=await a.read();assert.equal(view.originalInventory.inventory.length,0);assert.equal(view.originalInventory.warehouse.reduce((n:number,x:any)=>n+qty(x),0),18);
 await a.act('items.withdraw',{itemIds:[first.id,bound.id]});view=await a.read();assert.equal(view.originalInventory.warehouse.length,0);assert.equal(view.originalInventory.inventory.reduce((n:number,x:any)=>n+qty(x),0),18);assert.equal(view.originalInventory.inventory.find((x:any)=>x.id===bound.id).boundToCharacter,a.id);
}));

test('mail fills matching pearl stacks in a full bag without changing immutable attachments or claiming incompatible pearls',()=>authDatabase(async f=>{
 const a=await actor(f),existing=pearl('pearl_for_4','Impel Down'),incoming=pearl('pearl_for_4','Prêmio'),incompatible=pearl('pearl_des_4','Prêmio');
 await seed(f,a,[...Array.from({length:249},gear),existing]);
 const mailId=await mail(f,a,[incoming]),otherId=await mail(f,a,[incompatible]),request=await a.input('mail.claim',{mailId});
 const receipt=await a.send(request);assert.deepEqual(await a.send(request),receipt);
 let view=await a.read();assert.equal(view.originalInventory.inventory.length,250);assert.equal(qty(view.originalInventory.inventory.find((x:any)=>x.id===existing.id)),2);
 await a.act('mail.claim',{mailId:otherId});view=await a.read();assert.equal(view.originalInventory.inventory.length,250);assert.equal(view.originalInventory.inventory.some((x:any)=>x.id===incompatible.id),false);
 const saved=(await f.pool.query('SELECT id,attachments,claimed_at FROM mare_game.social_mail WHERE id=ANY($1::uuid[])',[[mailId,otherId]])).rows;
 assert.deepEqual(saved.find((r:any)=>r.id===mailId).attachments,[incoming]);assert.ok(saved.find((r:any)=>r.id===mailId).claimed_at);assert.equal(saved.find((r:any)=>r.id===otherId).claimed_at,null);
}));

test('trade transfers only the agreed pearl quantity and merges matching origins after releasing reservations',()=>authDatabase(async f=>{
 const a=await actor(f),b=await actor(f),offered=pearl('pearl_for_4','Impel Down',5),existing=pearl('pearl_for_4','Evento',2),different=pearl('pearl_des_4','Evento',3);
 await seed(f,a,[offered]);await seed(f,b,[existing,different]);await a.social('badge');await b.social('badge');
 await a.act('trade.invite',{name:b.name});const tradeId=(await b.social('trade')).invites[0].id;await b.act('trade.respond',{tradeId,accept:true});
 await a.act('trade.offer',{tradeId,expectedOfferVersion:0,itemId:offered.id,quantity:3});
 await assert.rejects(a.act('items.merge',{itemId:offered.id}),{code:'inventory_preview_changed'});
 await a.act('trade.lock',{tradeId,expectedOfferVersion:1,locked:true});await b.act('trade.lock',{tradeId,expectedOfferVersion:1,locked:true});await a.act('trade.confirm',{tradeId,expectedOfferVersion:1});
 const confirm=await b.input('trade.confirm',{tradeId,expectedOfferVersion:1}),receipt=await b.send(confirm);assert.deepEqual(await b.send(confirm),receipt);
 const own=(await a.read()).originalInventory.inventory,peer=(await b.read()).originalInventory.inventory;
 assert.deepEqual(own.map((x:any)=>[x.id,qty(x)]),[[offered.id,2]]);
 assert.deepEqual(peer.map((x:any)=>[x.id,qty(x)]),[[existing.id,5],[different.id,3]]);
 const saved=(await f.pool.query('SELECT status,receipt FROM mare_game.social_trades WHERE id=$1',[tradeId])).rows[0];assert.equal(saved.status,'completed');assert.equal(saved.receipt.initiator[0].quantity,3);assert.equal(saved.receipt.initiator[0].item.qty,3);
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.social_trade_reservations WHERE trade_id=$1',[tradeId])).rows[0].n,0);
}));

test('market partial pearl lots keep escrow quantity and immutable mail while delivery combines different origins',()=>authDatabase(async f=>{
 const seller=await actor(f),buyer=await actor(f),offered=pearl('pearl_for_4','Impel Down',5),owned=pearl('pearl_for_4','Evento',2);
 await seed(f,seller,[offered]);await seed(f,buyer,[owned]);await f.pool.query('UPDATE mare_game.character_progression SET gold=10000 WHERE character_id=$1',[buyer.id]);
 const publication=await seller.input('market.execute',{kind:'market_publish',mode:'direct',itemId:offered.id,quantity:3,price:1000,hours:24}),published=await seller.send(publication);assert.deepEqual(await seller.send(publication),published);
 assert.deepEqual((await seller.read()).originalInventory.inventory.map((x:any)=>[x.id,qty(x)]),[[offered.id,2]]);
 const request=await buyer.input('market.execute',{kind:'market_buy',listingId:published.market.listingId,version:published.market.version,amount:1000}),bought=await buyer.send(request);assert.deepEqual(await buyer.send(request),bought);
 const claim=await buyer.input('mail.claim',{mailId:bought.market.mailId}),receipt=await buyer.send(claim);assert.deepEqual(await buyer.send(claim),receipt);
 const after=await buyer.read();assert.deepEqual(after.originalInventory.inventory.map((x:any)=>[x.id,qty(x)]),[[owned.id,5]]);assert.equal(after.state.gold,'9000');
 const escrow=(await f.pool.query('SELECT item,quantity,status FROM mare_game.market_listings WHERE id=$1',[published.market.listingId])).rows[0],letter=(await f.pool.query('SELECT attachments FROM mare_game.social_mail WHERE id=$1',[bought.market.mailId])).rows[0];
 assert.equal(escrow.quantity,3);assert.equal(escrow.item.qty,3);assert.equal(escrow.status,'sold');assert.deepEqual(letter.attachments,[escrow.item]);assert.notEqual(escrow.item.id,offered.id);
}));

test('pearl imbue consumes one and repeated-ID fusion consumes exactly five with replay and insufficient-quantity rollback',()=>authDatabase(async f=>{
 const a=await actor(f),weapon=gear(),pearls=pearl('pearl_for_1','Impel Down',8);weapon.sockets=[null];
 await seed(f,a,[weapon,pearls]);await f.pool.query('UPDATE mare_game.character_progression SET gold=100000 WHERE character_id=$1',[a.id]);
 const imbue=await a.input('forge.execute',{operation:{type:'imbue',expectedSeq:0,itemId:weapon.id,pearlItemId:pearls.id,socket:0}}),imbued=await a.send(imbue);assert.deepEqual(await a.send(imbue),imbued);
 let view=await a.read();assert.equal(qty(view.originalInventory.inventory.find((x:any)=>x.id===pearls.id)),7);assert.equal(view.originalInventory.inventory.find((x:any)=>x.id===weapon.id).sockets[0],'pearl_for_1');
 const fuse=await a.input('forge.execute',{operation:{type:'fuse',expectedSeq:1,itemIds:Array(5).fill(pearls.id)}}),fused=await a.send(fuse);assert.deepEqual(await a.send(fuse),fused);
 view=await a.read();assert.equal(qty(view.originalInventory.inventory.find((x:any)=>x.id===pearls.id)),2);const before=view;
 await assert.rejects(a.act('forge.execute',{operation:{type:'fuse',expectedSeq:2,itemIds:Array(5).fill(pearls.id)}}),{code:'forge_operation_rejected'});const rejected=await a.read();assert.deepEqual(rejected.state,before.state);assert.deepEqual(rejected.originalInventory,before.originalInventory);
}));

test('quantity-based weapon fragments remain valid after stack normalization and preserve total material',()=>authDatabase(async f=>{
 const a=await actor(f),marker=gear(),def=defs.findIndex(d=>d.materialId==='legendary_weapon_fragment'),first=item(def,'Guardião A',{materialId:'legendary_weapon_fragment',quantity:3}),second=item(def,'Guardião B',{materialId:'legendary_weapon_fragment',quantity:4});
 await seed(f,a,[marker,first,second]);await a.act('items.lock',{itemId:marker.id,locked:true});
 const bag=(await a.read()).originalInventory.inventory;
 assert.deepEqual(bag.filter((x:any)=>x.materialId==='legendary_weapon_fragment').map((x:any)=>[x.id,x.quantity,x.qty]),[[first.id,7,undefined]]);
}));

test('removing a socketed pearl combines only free stock and preserves an unrelated reserved stack exactly',()=>authDatabase(async f=>{
 const a=await actor(f),b=await actor(f),weapon=gear(),reserved=pearl('pearl_for_4','Oferta reservada',3),free=pearl('pearl_for_4','Estoque livre',2);
 weapon.sockets=['pearl_for_4'];weapon.socketBindings=[null];
 await seed(f,a,[weapon,reserved,free]);await reserve(f,a,b,reserved);await f.pool.query('UPDATE mare_game.character_progression SET gold=10000 WHERE character_id=$1',[a.id]);
 const request=await a.input('forge.execute',{operation:{type:'remove',expectedSeq:0,itemId:weapon.id,socket:0}}),receipt=await a.send(request);assert.deepEqual(await a.send(request),receipt);
 const view=await a.read(),bag=view.originalInventory.inventory;
 assert.deepEqual(bag.find((x:any)=>x.id===reserved.id),reserved);
 assert.equal(qty(bag.find((x:any)=>x.id===free.id)),3);
 assert.equal(bag.find((x:any)=>x.id===weapon.id).sockets[0],null);
 assert.equal(bag.filter((x:any)=>x.pearlId==='pearl_for_4').reduce((total:number,x:any)=>total+qty(x),0),6);
 assert.equal(view.state.gold,'9769');assert.equal(view.originalInventory.forgeSeq,1);
 assert.deepEqual((await f.pool.query('SELECT item FROM mare_game.social_trade_reservations WHERE character_id=$1 AND item_id=$2',[a.id,reserved.id])).rows[0].item,reserved);
}));
