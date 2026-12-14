import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {test} from 'node:test';
import {characterCommandSchema} from '@mare/shared';
import {getGameCatalog} from '../../apps/game-server/src/gameplay/catalog.js';
import {itemTradeRestriction} from '../../apps/game-server/src/characters/item-negotiability.js';
import {authDatabase} from './auth-support.mjs';

const defs=getGameCatalog().items;
async function actor(service:any,pool:any){
 const login=await service.login(randomUUID()+'@example.invalid','fixture');
 const {id}=await service.createCharacter(login.token,{name:'Forja Segura',classId:'sword',factionId:'pirate'});
 const lease=await service.acquireControl(login.token,id),read=()=>service.onlineState(login.token,id);
 const prepare=async(action:string,payload:object={})=>characterCommandSchema.parse({action,payload,requestId:randomUUID(),expectedVersion:(await read()).state.version,control:{epoch:lease.epoch,token:lease.token}});
 const send=(input:Awaited<ReturnType<typeof prepare>>)=>service.command(login.token,id,input);
 const act=async(action:string,payload:object={})=>send(await prepare(action,payload));
 await act('items.initialize');
 const before=await read(),equipment=before.originalInventory.equipment;
 delete equipment.weapon.binding;delete equipment.weapon.boundToCharacter; // Tradable fixture for pearl release.
 equipment.weapon.plus=5;equipment.weapon.level=20;
 const consumable=(itemId:string)=>({id:randomUUID(),def:defs.findIndex(d=>d.id===itemId),level:1,plus:0,locked:false,obtainedAt:1,qty:2,binding:'character',boundToCharacter:id});
 const star=consumable('laugh-tale-star'),anchor=consumable('kairoseki-anchor');
 await pool.query('UPDATE mare_game.character_progression SET gold=1000000,level=20 WHERE character_id=$1',[id]);
 await pool.query('UPDATE mare_game.game_inventory SET equipment=$2::jsonb,inventory=$3::jsonb,materials=1000 WHERE character_id=$1',[id,JSON.stringify(equipment),JSON.stringify([star,anchor])]);
 return {id,read,prepare,send,act,star,anchor};
}

test('online guaranteed upgrade consumes one star once under concurrent replay and preserves the anchor',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service,pool),before=await a.read();
 const command=await a.prepare('forge.execute',{operation:{type:'upgrade',itemId:before.originalInventory.equipment.weapon.id,expectedSeq:before.originalInventory.forgeSeq,successItemId:a.star.id,protectionItemId:a.anchor.id}});
 const results=await Promise.all([a.send(command),a.send(command)]);assert.deepEqual(results[0],results[1]);
 const after=await a.read();
 assert.equal(after.state.gold,'944274');assert.equal(after.originalInventory.materials,965);
 assert.equal(after.originalInventory.equipment.weapon.plus,6);assert.equal(after.originalInventory.forgeSeq,before.originalInventory.forgeSeq+1);
 assert.equal(after.originalInventory.inventory.find((i:any)=>i.id===a.star.id).qty,1);
 assert.equal(after.originalInventory.inventory.find((i:any)=>i.id===a.anchor.id).qty,2);
 assert.equal(after.originalInventory.forgeHistory.at(-1).chance,1);
 assert.equal(after.originalInventory.forgeHistory.at(-1).consumedBoosters.length,1);
}));

test('online protected upgrade consumes one anchor and never reduces +5, regardless of server RNG',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service,pool),before=await a.read();
 await a.act('forge.execute',{operation:{type:'upgrade',itemId:before.originalInventory.equipment.weapon.id,expectedSeq:before.originalInventory.forgeSeq,protectionItemId:a.anchor.id}});
 const after=await a.read(),outcome=after.originalInventory.forgeHistory.at(-1);
 assert.equal(after.originalInventory.equipment.weapon.plus,outcome.success?6:5);
 assert.equal(after.originalInventory.inventory.find((i:any)=>i.id===a.anchor.id).qty,1);
 assert.equal(after.state.gold,'944274');assert.equal(after.originalInventory.materials,965);
}));

test('a missing selected booster fails the online transaction without economic or refinement changes',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service,pool),before=await a.read();
 await assert.rejects(a.act('forge.execute',{operation:{type:'upgrade',itemId:before.originalInventory.equipment.weapon.id,expectedSeq:before.originalInventory.forgeSeq,successItemId:randomUUID()}}),{code:'forge_operation_rejected'});
 const after=await a.read();assert.equal(after.state.gold,before.state.gold);assert.equal(after.state.version,before.state.version);assert.deepEqual(after.originalInventory,before.originalInventory);
}));

test('a bound pearl survives online socket installation and removal without permanently binding the equipment',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service,pool),before=await a.read(),equipment=before.originalInventory.equipment;
 equipment.weapon.rarity='rare';equipment.weapon.sockets=[null,null];
 const pearl={id:randomUUID(),def:defs.findIndex(d=>d.pearlId==='pearl_for_1'),pearlId:'pearl_for_1',level:1,plus:0,locked:false,obtainedAt:1,binding:'character',boundToCharacter:a.id};
 await pool.query('UPDATE mare_game.game_inventory SET equipment=$2::jsonb,inventory=$3::jsonb WHERE character_id=$1',[a.id,JSON.stringify(equipment),JSON.stringify([pearl])]);
 await a.act('forge.execute',{operation:{type:'imbue',itemId:equipment.weapon.id,expectedSeq:0,pearlItemId:pearl.id,socket:0}});
 const installed=await a.read(),weapon=installed.originalInventory.equipment.weapon;
 assert.equal(weapon.socketBindings[0],a.id);assert.equal(weapon.binding,undefined);assert.equal(weapon.boundToCharacter,undefined);assert.equal(itemTradeRestriction(weapon),'bound');
 await a.act('forge.execute',{operation:{type:'remove',itemId:equipment.weapon.id,expectedSeq:1,socket:0}});
 const removed=await a.read(),returned=removed.originalInventory.inventory.find((i:any)=>i.pearlId==='pearl_for_1');
 assert.equal(returned.binding,'character');assert.equal(returned.boundToCharacter,a.id);assert.equal(removed.originalInventory.equipment.weapon.socketBindings[0],null);assert.equal(itemTradeRestriction(removed.originalInventory.equipment.weapon),null);
}));

test('an unbound event pearl stays negotiable through online installation, reload and removal',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service,pool),before=await a.read(),equipment=before.originalInventory.equipment;
 equipment.weapon.rarity='rare';equipment.weapon.sockets=[null,null];
 const pearl={id:randomUUID(),def:defs.findIndex(d=>d.pearlId==='pearl_for_1'),pearlId:'pearl_for_1',level:1,plus:0,locked:false,obtainedAt:1,origin:'Evento'};
 await pool.query('UPDATE mare_game.game_inventory SET equipment=$2::jsonb,inventory=$3::jsonb WHERE character_id=$1',[a.id,JSON.stringify(equipment),JSON.stringify([pearl])]);
 await a.act('forge.execute',{operation:{type:'imbue',itemId:equipment.weapon.id,expectedSeq:0,pearlItemId:pearl.id,socket:0}});
 const installed=await a.read();
 assert.equal(itemTradeRestriction(installed.originalInventory.equipment.weapon),null);
 await a.act('forge.execute',{operation:{type:'remove',itemId:equipment.weapon.id,expectedSeq:1,socket:0}});
 const removed=await a.read(),returned=removed.originalInventory.inventory.find((i:any)=>i.pearlId==='pearl_for_1');
 assert.equal(returned.binding,undefined);assert.equal(returned.boundToCharacter,undefined);assert.equal(itemTradeRestriction(returned),null);
}));
