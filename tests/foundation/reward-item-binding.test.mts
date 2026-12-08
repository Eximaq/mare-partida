import test from 'node:test';
import assert from 'node:assert/strict';
import {getGameCatalog} from '../../apps/game-server/src/gameplay/catalog.js';
import {itemTradeRestriction} from '../../apps/game-server/src/characters/item-negotiability.js';
import {originalItemSchema} from '@mare/shared';
import {originalInventoryView,validateInventoryItem} from '../../apps/game-server/src/gameplay/inventory.js';
import {createRequire} from 'node:module';
const engine=createRequire(import.meta.url)('../../world-battle.cjs');
const owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
const c=getGameCatalog(),item=(def=0,extra:any={})=>({id:'item',def,level:1,plus:0,locked:false,obtainedAt:1,...extra});
test('new consumable definitions pass the persisted server item schema',()=>{
 for(const def of [255,256,257,258,259,260])assert.equal(originalItemSchema.safeParse(item(def,{qty:2})).success,true);
});
test('a slotted bound pearl blocks trading until removed without binding the gear permanently',()=>{
 const socketed=item(0,{sockets:['pearl_for_1'],socketBindings:[owner]});
 assert.equal(originalItemSchema.safeParse(socketed).success,true);assert.equal(itemTradeRestriction(socketed),'bound');
 assert.equal(itemTradeRestriction(item(0,{sockets:[null],socketBindings:[null]})),null);
 assert.equal(itemTradeRestriction(item(58)),'bound');
 assert.equal(itemTradeRestriction(item(33,{pearlId:'pearl_for_1',origin:'Impel Down · Andar 1'})),'bound');
 assert.equal(itemTradeRestriction(item(33,{pearlId:'pearl_for_1',origin:'Evento antigo'})),null);
});
test('inventory reads bind Impel legacy supply before it can be used or transferred',()=>{
 const row={inventory:[item(58),item(33,{id:'pearl',pearlId:'pearl_for_1',origin:'Impel Down'})],equipment:Object.fromEntries(c.slots.map(slot=>[slot,null])),materials:0,potions:0,forge_seq:0,forge_history:[]};
 const result=originalInventoryView(row,owner)!;assert.equal(result.inventory[0]!.boundToCharacter,owner);assert.equal(result.inventory[1]!.boundToCharacter,owner);
 assert.equal(row.inventory[0].binding,undefined);
 assert.throws(()=>originalInventoryView({...row,inventory:null},owner),'invalid persisted inventory must not be replaced with an empty bag');
 assert.throws(()=>validateInventoryItem(item(0,{sockets:['pearl_for_1'],socketBindings:[other]}),owner));
 assert.throws(()=>validateInventoryItem(item(0,{sockets:[null],socketBindings:[owner]}),owner));
});
test('forge consumables preserve an encounter from the exact prior live release',()=>{
 const saved={rulesHash:'e381bc33173cd106bc6543b1d0ef6ae68043d30ba5cd84c7896c7ccd88ab2b94',area:'beach',auto:true,hp:31,energy:29,clock:345,mobs:[],pending:{id:'attack',impactAt:346},rewardIds:['receipt']};
 const before=structuredClone(saved);engine.upgradeBalance(saved);
 assert.deepEqual(saved,{...before,rulesHash:engine.rulesHash});
 engine.upgradeBalance(saved);assert.deepEqual(saved,{...before,rulesHash:engine.rulesHash});
});
