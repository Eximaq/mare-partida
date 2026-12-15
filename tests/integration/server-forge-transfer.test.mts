import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {test} from 'node:test';
import {characterCommandSchema} from '@mare/shared';
import {getGameCatalog} from '../../apps/game-server/src/gameplay/catalog.js';
import {authDatabase} from './auth-support.mjs';

const defs=getGameCatalog().items;
async function actor(service:any,pool:any,name='Forja Navegante'){
 const login=await service.login(randomUUID()+'@example.invalid','fixture');
 const {id}=await service.createCharacter(login.token,{name,classId:'sword',factionId:'pirate'});
 const lease=await service.acquireControl(login.token,id),read=()=>service.onlineState(login.token,id);
 const prepare=async(action:string,payload:object={})=>characterCommandSchema.parse({action,payload,requestId:randomUUID(),expectedVersion:(await read()).state.version,control:{epoch:lease.epoch,token:lease.token}});
 const send=(input:Awaited<ReturnType<typeof prepare>>)=>service.command(login.token,id,input);
 const act=async(action:string,payload:object={})=>send(await prepare(action,payload));
 const social=(view:'badge'|'trade')=>service.socialState(login.token,id,{view});
 await act('items.initialize');
 const before=await read(),equipment=before.originalInventory.equipment;
 equipment.weapon.plus=3;equipment.weapon.level=1;
 const target={...equipment.weapon,id:randomUUID(),def:1,level:20,plus:0};
 await pool.query('UPDATE mare_game.character_progression SET gold=1000000,level=20 WHERE character_id=$1',[id]);
 await pool.query('UPDATE mare_game.game_inventory SET equipment=$2::jsonb,inventory=$3::jsonb WHERE character_id=$1',[id,JSON.stringify(equipment),JSON.stringify([target])]);
 return {id,read,prepare,send,act,social,sourceId:equipment.weapon.id,targetId:target.id};
}

test('official medal purchase and transfer each commit exactly once under concurrent replay',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service,pool);
 const purchase=await a.prepare('items.buy-transfer-medal');
 const bought=await Promise.all([a.send(purchase),a.send(purchase)]);assert.deepEqual(bought[0],bought[1]);
 const inventory=(await a.read()).originalInventory;
 const medal=inventory.inventory.find((i:any)=>defs[i.def]?.id==='transfer-medal');
 assert.ok(medal);assert.equal(medal.qty,1);assert.equal((await a.read()).state.gold,'950000');
 const command=await a.prepare('forge.execute',{operation:{type:'transfer',itemId:a.sourceId,targetItemId:a.targetId,medalItemId:medal.id,expectedSeq:inventory.forgeSeq}});
 assert.equal(characterCommandSchema.safeParse({...command,payload:{operation:{type:'transfer',itemId:a.sourceId,targetItemId:a.targetId,expectedSeq:inventory.forgeSeq}}}).success,false);
 const transferred=await Promise.all([a.send(command),a.send(command)]);assert.deepEqual(transferred[0],transferred[1]);
 const after=await a.read();
 assert.equal(after.state.gold,'943000');assert.equal(after.originalInventory.equipment.weapon.plus,0);
 const target=after.originalInventory.inventory.find((i:any)=>i.id===a.targetId);
 assert.equal(target.plus,3);assert.equal(target.level,20);
 assert.equal(after.originalInventory.inventory.some((i:any)=>i.id===medal.id),false);
 assert.equal(after.originalInventory.forgeSeq,1);
 assert.equal(after.originalInventory.forgeHistory.at(-1).cost.gold,7000);
 const events=await pool.query('SELECT action,gold_delta::text FROM mare_game.game_inventory_events WHERE character_id=$1 AND request_id=ANY($2::uuid[]) ORDER BY action',[a.id,[purchase.requestId,command.requestId]]);
 assert.deepEqual(events.rows,[{action:'forge.execute',gold_delta:'-7000'},{action:'items.buy-transfer-medal',gold_delta:'-50000'}]);
}));

test('a +6 target credits existing refinement in the authoritative transaction and replay',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service,pool),seeded=await a.read();
 const equipment=seeded.originalInventory.equipment,inventory=seeded.originalInventory.inventory;
 equipment.weapon.plus=10;inventory.find((item:any)=>item.id===a.targetId).plus=6;
 await pool.query('UPDATE mare_game.game_inventory SET equipment=$2::jsonb,inventory=$3::jsonb WHERE character_id=$1',[a.id,JSON.stringify(equipment),JSON.stringify(inventory)]);
 await pool.query('UPDATE mare_game.character_progression SET gold=197000 WHERE character_id=$1',[a.id]);
 await a.act('items.buy-transfer-medal');
 const ready=await a.read(),medal=ready.originalInventory.inventory.find((item:any)=>defs[item.def]?.id==='transfer-medal');
 assert.equal(ready.state.gold,'147000');
 const command=await a.prepare('forge.execute',{operation:{type:'transfer',itemId:a.sourceId,targetItemId:a.targetId,medalItemId:medal.id,expectedSeq:0}});
 const sent=await Promise.all([a.send(command),a.send(command)]);assert.deepEqual(sent[0],sent[1]);
 const after=await a.read();
 assert.equal(after.state.gold,'0');assert.equal(after.originalInventory.equipment.weapon.plus,0);
 assert.equal(after.originalInventory.inventory.find((item:any)=>item.id===a.targetId).plus,10);
 assert.equal(after.originalInventory.inventory.some((item:any)=>item.id===medal.id),false);
 assert.equal(after.originalInventory.forgeSeq,1);assert.equal(after.originalInventory.forgeHistory.at(-1).cost.gold,147000);
 const events=await pool.query('SELECT gold_delta::text FROM mare_game.game_inventory_events WHERE character_id=$1 AND request_id=$2',[a.id,command.requestId]);
 assert.deepEqual(events.rows,[{gold_delta:'-147000'}]);
}));

test('missing medal, cross-family equipment, stale sequence and insufficient Berry reject without economic change',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service,pool);
 const operation={type:'transfer',itemId:a.sourceId,targetItemId:a.targetId,medalItemId:randomUUID(),expectedSeq:0};
 const before=await a.read();
 await assert.rejects(a.act('forge.execute',{operation}),{code:'forge_operation_rejected'});
 assert.deepEqual((await a.read()).originalInventory,before.originalInventory);
 await a.act('items.buy-transfer-medal');
 const seeded=await a.read();
 operation.medalItemId=seeded.originalInventory.inventory.find((i:any)=>defs[i.def]?.id==='transfer-medal').id;
 for(const change of ['family','funds','sequence']){
  const bag=structuredClone(seeded.originalInventory.inventory);
  if(change==='family')bag.find((i:any)=>i.id===a.targetId).def=4;
  await pool.query('UPDATE mare_game.game_inventory SET inventory=$2::jsonb WHERE character_id=$1',[a.id,JSON.stringify(bag)]);
  await pool.query('UPDATE mare_game.character_progression SET gold=$2 WHERE character_id=$1',[a.id,change==='funds'?6999:950000]);
  const snapshot=await a.read();
  await assert.rejects(a.act('forge.execute',{operation:{...operation,expectedSeq:change==='sequence'?1:0}}),{code:'forge_operation_rejected'});
  const after=await a.read();assert.deepEqual(after.originalInventory,snapshot.originalInventory);assert.deepEqual(after.state,snapshot.state);
 }
}));

test('a reserved confirmed medal never substitutes another character-bound medal',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service,pool),b=await actor(service,pool,'Forja Visitante');
 await a.act('items.buy-transfer-medal');
 const seeded=await a.read(),medal=seeded.originalInventory.inventory.find((i:any)=>defs[i.def]?.id==='transfer-medal');
 const bound={...medal,id:randomUUID(),binding:'character',boundToCharacter:a.id};
 await pool.query('UPDATE mare_game.game_inventory SET inventory=$2::jsonb WHERE character_id=$1',[a.id,JSON.stringify([...seeded.originalInventory.inventory,bound])]);
 await a.social('badge');await b.social('badge');
 await a.act('trade.invite',{targetId:b.id});
 const invite=(await b.social('trade')).invites.find((i:any)=>i.initiatorId===a.id);
 assert.ok(invite);
 await b.act('trade.respond',{tradeId:invite.id,accept:true});
 await a.act('trade.offer',{tradeId:invite.id,expectedOfferVersion:0,itemId:medal.id,quantity:1});
 const before=await a.read();
 await assert.rejects(a.act('forge.execute',{operation:{type:'transfer',itemId:a.sourceId,targetItemId:a.targetId,medalItemId:medal.id,expectedSeq:0}}),{code:'forge_operation_rejected'});
 const after=await a.read();
 assert.deepEqual(after.state,before.state);
 assert.deepEqual(after.originalInventory,before.originalInventory);
 assert.equal(after.originalInventory.inventory.find((i:any)=>i.id===a.targetId).boundToCharacter,undefined);
}));

test('purchase cannot accept a client price and a full bag may extend an existing medal stack',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service,pool);
 const command=await a.prepare('items.buy-transfer-medal');
 assert.equal(characterCommandSchema.safeParse({...command,payload:{price:1}}).success,false);
 await a.send(command);
 const seeded=await a.read(),medal=seeded.originalInventory.inventory.find((i:any)=>defs[i.def]?.id==='transfer-medal');
 const bag=[medal,...Array.from({length:249},()=>({...seeded.originalInventory.inventory[0],id:randomUUID()}))];
 await pool.query('UPDATE mare_game.game_inventory SET inventory=$2::jsonb WHERE character_id=$1',[a.id,JSON.stringify(bag)]);
 await a.act('items.buy-transfer-medal');
 const after=await a.read();assert.equal(after.originalInventory.inventory.length,250);
 assert.equal(after.originalInventory.inventory.find((i:any)=>i.id===medal.id).qty,2);assert.equal(after.state.gold,'900000');
}));
