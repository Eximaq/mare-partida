import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {characterCommandSchema} from '@mare/shared';
import {getGameCatalog} from '../../apps/game-server/src/gameplay/catalog.js';
import {validateInventoryItem} from '../../apps/game-server/src/gameplay/inventory.js';
import {itemTradeQuantity,itemTradeStackable} from '../../apps/game-server/src/characters/item-negotiability.js';

const {validIntent}=createRequire(import.meta.url)('../../apps/account-client/game-session.js');
const command=(operation:unknown)=>({requestId:randomUUID(),expectedVersion:1,control:{epoch:1,token:'a'.repeat(43)},action:'forge.execute',payload:{operation}});

test('the command schema allows five pearl units from repeated stack IDs while equipment remains unique',()=>{
 const itemIds=['pearl:a','pearl:a','pearl:a','pearl:b','pearl:b'];
 assert.equal(characterCommandSchema.safeParse(command({type:'fuse',expectedSeq:0,itemIds})).success,true);
 for(const length of [0,4,6])assert.equal(characterCommandSchema.safeParse(command({type:'fuse',expectedSeq:0,itemIds:Array(length).fill('pearl:a')})).success,false);
 assert.equal(characterCommandSchema.safeParse(command({type:'fuseEquipment',expectedSeq:0,itemIds:Array(6).fill('gear:a'),slot:'weapon'})).success,false);
 assert.equal(characterCommandSchema.safeParse(command({type:'dismantle',expectedSeq:0,itemIds:['gear:a','gear:a']})).success,false);
});

test('the online client admits stacked pearl fusion without admitting duplicate equipment or extra quantity fields',()=>{
 const payload={operation:{type:'fuse',expectedSeq:0,itemIds:Array(5).fill('pearl:a')}};
 assert.equal(validIntent('forge.execute',payload),true);
 assert.equal(validIntent('forge.execute',{operation:{...payload.operation,quantity:5}}),false);
 assert.equal(validIntent('forge.execute',{operation:{type:'fuseEquipment',expectedSeq:0,itemIds:Array(6).fill('gear:a'),slot:'weapon'}}),false);
 assert.equal(validIntent('forge.execute',{operation:{type:'dismantle',expectedSeq:0,itemIds:['gear:a','gear:a']}}),false);
});

test('weapon fragments preserve their quantity format and whole-lot trading contract',()=>{
 const defs=getGameCatalog().items,def=defs.findIndex(d=>d.materialId==='legendary_weapon_fragment');
 const item={id:randomUUID(),def,level:1,plus:0,locked:false,obtainedAt:1,materialId:'legendary_weapon_fragment' as const,quantity:7};
 assert.doesNotThrow(()=>validateInventoryItem(item));
 assert.equal(itemTradeStackable(defs[def]),false);
 assert.equal(itemTradeQuantity(item),1);
 assert.throws(()=>validateInventoryItem({...item,qty:2}),{code:'original_inventory_unavailable'});
});
