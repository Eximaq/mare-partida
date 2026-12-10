'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {validIntent}=require('../apps/account-client/game-session.js');
const rules=require('../pet-rules.js');
test('the actual session accepts exact pet intents without accepting client ownership or effects',()=>{
 for(const pet of rules.catalog){
  assert.equal(validIntent('pet.equip',{petId:pet.id}),true,pet.id);
  assert.equal(validIntent('pet.unlock',{petId:pet.id}),pet.unlock.kind!=='vip_purchase',pet.id);
 }
 assert.equal(validIntent('pet.unequip',{}),true);
 for(const payload of [{petId:'unknown'},{petId:'onimaru',reduction:.99},{petId:'suu',unlocked:true},{petId:'gonbe',quantity:0},{petId:'hattori',power:30000},{petId:'den_den_mushi',requirements:{eligible:true}}]){
  assert.equal(validIntent('pet.equip',payload),false);
  assert.equal(validIntent('pet.unlock',payload),false);
 }
 assert.equal(validIntent('pet.unequip',{petId:'gonbe'}),false);
});
