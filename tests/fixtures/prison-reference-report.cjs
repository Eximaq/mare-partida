'use strict';
// Explicit diagnostic command, outside the unit-test glob. Each JSON line is a
// reproducible set of three real-engine duels with a finite potion reserve.
const {referenceProfile,fightPrison}=require('./prison-reference.cjs');
const classes=['sword','brawler','gunner','rogue','cyborg','strategist','healer'];
function report(classId,level,floor,gear,healthPotionPercent){
 const profile=referenceProfile(classId,level,gear==='stronger'?{rarity:'epic',potential:70,plus:7}:{});
 const options={potions:100,manaPotions:50,preferences:{autoHealthPotion:true,healthPotionPercent,autoManaPotion:true},maxSeconds:600};
 const duels=[1,2,3].map(seed=>{
  const {potionUses,...result}=fightPrison(classId,level,floor,profile.stats,seed,options);
  return {seed,...result};
 });
 process.stdout.write(JSON.stringify({classId,level,floor,gear,healthPotionPercent,duels})+'\n');
}
for(const [level,mark] of [[25,10],[50,30],[100,50],[150,75]])for(const classId of classes)
 for(const healthPotionPercent of [40,70])for(const floor of [mark,mark+5,mark+10])report(classId,level,floor,'reference',healthPotionPercent);
for(const classId of classes)for(const healthPotionPercent of [40,70])for(const floor of [15,20])report(classId,25,floor,'stronger',healthPotionPercent);
