import test from 'node:test';
import assert from 'node:assert/strict';
import {publicOutfit} from '../../apps/game-server/src/characters/peer-appearance.js';

test('public pet presentation exposes only the equipped stable ID, including with hidden equipment',()=>{
 const projected=(publicOutfit as any)({}, {hideItems:true}, {weapon:{def:1}}, {}, 'onimaru');
 assert.equal(projected.equippedPetId,'onimaru');
 assert.deepEqual(projected.equipment,{});
 assert.equal('petUnlocks' in projected,false);
 assert.equal('accountId' in projected,false);
});
test('public pet presentation clears unknown or unequipped IDs and preserves legacy callers',()=>{
 assert.equal((publicOutfit as any)({},null,null,{},'unknown_pet').equippedPetId,null);
 assert.equal((publicOutfit as any)({},null,null,{},null).equippedPetId,null);
 assert.equal('equippedPetId' in publicOutfit({},null,null,{}),false);
});
