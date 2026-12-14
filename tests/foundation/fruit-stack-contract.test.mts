import assert from 'node:assert/strict';
import {test} from 'node:test';
import {originalInventorySchema,type OriginalItemInstance} from '@mare/shared';
import {getGameCatalog} from '../../apps/game-server/src/gameplay/catalog.js';
import {validateInventoryItem} from '../../apps/game-server/src/gameplay/inventory.js';
import {marketItemDetails} from '../../apps/game-server/src/characters/market.js';
import {itemTradeQuantity,itemTradeRestriction} from '../../apps/game-server/src/characters/item-negotiability.js';
const catalog=getGameCatalog(),def=catalog.items.findIndex(d=>d.fruitId==='akuma_supa_supa');
const fruit=(qty=3):OriginalItemInstance=>({id:'owned-fruit',def,type:'akuma_no_mi',fruitId:'akuma_supa_supa',rank:'D',rarity:'uncommon',qty,level:1,plus:0,locked:false,obtainedAt:1});
const stock=()=>({catalogId:'original-game-v1',inventory:[fruit()],warehouse:[{...fruit(7),id:'stored-fruit'}],equipment:Object.fromEntries(catalog.slots.map(slot=>[slot,null])),potions:0,materials:0,forgeVersion:5,forgeSeq:0,forgeHistory:[]});

test('server validation accepts fruit quantities in storage while equipment accepts exactly one unit',()=>{
 const item=fruit();assert.doesNotThrow(()=>validateInventoryItem(item));
 const state=stock();assert.equal(originalInventorySchema.safeParse(state).success,true);
 assert.equal(originalInventorySchema.safeParse({...state,equipment:{...state.equipment,akuma_no_mi:{...item,id:'equipped',qty:1}}}).success,true);
 assert.equal(originalInventorySchema.safeParse({...state,equipment:{...state.equipment,akuma_no_mi:{...item,id:'equipped'}}}).success,false,'an equipped stack would multiply or discard owned units');
 for(const change of [{qty:0},{qty:100000},{quantity:3},{rank:'S'},{fruitId:'akuma_kuku_kuku'}]){
  assert.throws(()=>validateInventoryItem({...item,...change} as OriginalItemInstance),/original_inventory_unavailable/,JSON.stringify(change));
 }
});

test('market and trade expose the real fruit quantity without releasing locks or bindings',()=>{
 const item=fruit(8),details=marketItemDetails(item);
 assert.equal(details.category,'fruits');assert.equal(details.stackable,true);assert.equal(details.quantity,8);assert.equal(details.rank,'D');
 assert.equal(itemTradeQuantity(item),8);assert.equal(itemTradeRestriction(item),null);
 assert.equal(itemTradeRestriction({...item,locked:true}),'locked');
 assert.equal(itemTradeRestriction({...item,binding:'character',boundToCharacter:'00000000-0000-4000-8000-000000000001'}),'bound');
});
