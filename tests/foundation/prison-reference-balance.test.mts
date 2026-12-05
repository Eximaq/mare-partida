import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{referenceProfile,fightPrison}=require('../fixtures/prison-reference.cjs');

test('monster strength challenges a reference build while stronger equipment at the same level can overcome it',()=>{
 const ordinary=referenceProfile('sword',25);
 const stronger=referenceProfile('sword',25,{rarity:'epic',potential:70,plus:7});
 for(const seed of [1,2,3]){
  assert.equal(fightPrison('sword',25,15,ordinary.stats,seed).result,'loss',`Reference equipment should struggle at floor 15 (seed ${seed})`);
  assert.equal(fightPrison('sword',25,15,stronger.stats,seed).result,'win',`Better equipment can overcome the reference at the same level (seed ${seed})`);
 }
});
