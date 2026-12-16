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

test('the prison diagnostic uses finite server-style potion stock and the shared automatic cooldown',()=>{
 const profile=referenceProfile('sword',25);
 const supply={potions:20,manaPotions:10};
 const inactive=fightPrison('sword',25,15,profile.stats,1,supply);
 assert.equal(inactive.potionsUsed,0,'Automatic use stays off until the preference is enabled');
 assert.equal(inactive.manaPotionsUsed,0);
 const active=fightPrison('sword',25,15,profile.stats,1,{...supply,preferences:{autoHealthPotion:true,autoManaPotion:true}});
 assert(active.potionsUsed>0,'The real engine must consume health potions during the duel');
 assert.equal(active.potionsRemaining,supply.potions-active.potionsUsed);
 assert.equal(active.manaPotionsRemaining,supply.manaPotions-active.manaPotionsUsed);
 for(let i=1;i<active.potionUses.length;i++)assert(active.potionUses[i].at-active.potionUses[i-1].at>=9000,'Life and energy share the engine cooldown');
 const scarce=fightPrison('sword',25,30,profile.stats,1,{potions:1,manaPotions:1,preferences:{autoHealthPotion:true,autoManaPotion:true}});
 assert.equal(scarce.potionsUsed,1);
 assert(scarce.manaPotionsUsed<=1);
 assert.equal(scarce.potionsRemaining,0);
 assert(scarce.manaPotionsRemaining>=0);
 assert.deepEqual(supply,{potions:20,manaPotions:10},'Each attempt starts from a fresh finite stock');
});

test('nine-second potions improve survival but stronger equipment remains necessary at the prison milestone',()=>{
 const ordinary=referenceProfile('sword',25);
 const stronger=referenceProfile('sword',25,{rarity:'epic',potential:70,plus:7});
 for(const healthPotionPercent of [40,70])for(const seed of [1,2,3]){
  const options={potions:100,manaPotions:50,preferences:{autoHealthPotion:true,healthPotionPercent,autoManaPotion:true}};
  const milestone=fightPrison('sword',25,10,ordinary.stats,seed,options);
  assert.equal(milestone.result,'loss',`The old three-second potion sustain no longer carries rare +3 through floor 10 (${healthPotionPercent}%, seed ${seed})`);
  assert(milestone.potionsUsed>0&&milestone.potionsRemaining>0,'The loss must reflect cooldown and equipment, not missing or unused potions');
  assert.equal(fightPrison('sword',25,10,stronger.stats,seed,options).result,'win','Prepared equipment at the same level can still clear the milestone');
  const beyond=fightPrison('sword',25,20,ordinary.stats,seed,options);
  assert.equal(beyond.result,'loss',`Monster strength matters beyond the reference even with ample stock (${healthPotionPercent}%, seed ${seed})`);
  assert(beyond.potionsRemaining>0,'The loss must not be caused by an empty supply');
  assert.equal(fightPrison('sword',25,20,stronger.stats,seed,options).result,'win','Better equipment at the same level still exceeds the reference');
 }
});

test('level 100 reference can progress into the fifties with room to improve at 60',()=>{
 const supply={potions:100,manaPotions:50,preferences:{autoHealthPotion:true,autoManaPotion:true}};
 for(const id of ['sword','gunner']){
  const equipped=referenceProfile(id,100,{rarity:'legendary',potential:80,plus:8}).stats;
  const stronger=referenceProfile(id,100,{rarity:'supreme',potential:100,plus:10}).stats;
  assert.equal(fightPrison(id,100,55,equipped,1,supply).result,'win');
  assert.equal(fightPrison(id,100,65,equipped,1,supply).result,'loss');
  assert.equal(fightPrison(id,100,60,stronger,1,supply).result,'win');
 }
 for(const id of ['sword','gunner','brawler','rogue','strategist','cyborg','healer']){
  const equipped=referenceProfile(id,100,{rarity:'supreme',potential:100,plus:10}).stats;
  assert.equal(fightPrison(id,100,100,equipped,1,supply).result,'loss',id);
 }
});
