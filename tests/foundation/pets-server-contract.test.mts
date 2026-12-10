import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {characterCommandSchema,originalItemSchema} from '@mare/shared';
import {getGameCatalog} from '../../apps/game-server/src/gameplay/catalog.js';
import {itemTradeRestriction} from '../../apps/game-server/src/characters/item-negotiability.js';

const command=(action:string,payload:object)=>({action,payload,requestId:randomUUID(),expectedVersion:0,control:{epoch:1,token:'x'.repeat(43)}});

test('pet intents accept only a stable species ID and never trust caller requirements or effects',()=>{
 for(const [action,payload] of [['pet.unlock',{petId:'den_den_mushi'}],['pet.equip',{petId:'onimaru'}],['pet.unequip',{}]] as const)
  assert.equal(characterCommandSchema.safeParse(command(action,payload)).success,true);
 for(const payload of [{petId:'chopper'},{petId:'suu',power:999999},{petId:'hattori',critical:.99},{petId:'gonbe',fragments:20}])
  assert.equal(characterCommandSchema.safeParse(command('pet.unlock',payload)).success,false);
});

test('pet fragment instances require character binding and their exact species/material relationship',()=>{
 const fragment={id:'pet-fragment-test',def:276,level:1,plus:0,locked:false,obtainedAt:1,qty:20,rarity:'rare',binding:'character',boundToCharacter:randomUUID(),petSpecies:'gonbe',materialId:'pet_fragment_gonbe'};
 assert.equal(originalItemSchema.safeParse(fragment).success,true);
 for(const patch of [{binding:undefined},{boundToCharacter:undefined},{petSpecies:'salome'},{materialId:'pet_fragment_karoo'},{qty:0},{quantity:20}])
  assert.equal(originalItemSchema.safeParse({...fragment,...patch}).success,false);
});

test('pet fragments remain plain materials through forge normalization and cannot be negotiated',()=>{
 const forge=createRequire(import.meta.url)('../../forge-system.js'),defs=getGameCatalog().items;
 for(const [offset,species] of ['gonbe','karoo','kung_fu_dugong','salome','komachiyo','onimaru'].entries()){
  const item={id:'material-'+species,def:276+offset,level:1,plus:0,locked:false,obtainedAt:1,qty:20,rarity:defs[276+offset]!.rarity,binding:'character',boundToCharacter:randomUUID(),petSpecies:species,materialId:'pet_fragment_'+species};
  assert.deepEqual(forge.normalizeItem(item,defs,()=>{throw Error('A fragment must never roll equipment stats');}),item);
  assert.equal(itemTradeRestriction(item as any),'bound');assert.equal(forge.isGear(item,defs),false);
 }
});
