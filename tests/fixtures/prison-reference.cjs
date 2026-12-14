'use strict';
// Deterministic diagnostic builds, not a claim about the live player population.
// The potion/prison release baseline used the first 276 catalog entries. Keep
// that historical sample stable; pass catalogLimit:Infinity for the expansion.
const C=require('../../character-system.js'),F=require('../../forge-system.js'),P=require('../../prison-system.js'),E=require('../../world-battle.cjs');
const itemCatalog=require('../../item-catalog.js');
const I=itemCatalog.create({forge:F,prison:P,haki:require('../../haki-system.js'),akuma:require('../../akuma-system.js'),hakiProgression:require('../../haki-progression.js')});
const maps=require('../../world-catalog.cjs').load(),nav=maps.navigation('impel-down'),tiers=Object.keys(F.rarity);
const random=seed=>()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
function referenceProfile(classId,level,{rarity='rare',potential=40,plus=3,catalogLimit=276}={}){
 const attributes=C.empty(),budget=C.earned(level),role=C.roles[classId];
 attributes[role.primary]+=Math.floor(budget*.55);attributes[role.secondary]+=Math.floor(budget*.25);attributes.vitality+=budget-C.spent(attributes);
 const equipment={},rng=random(422);
 for(const slot of [...I.inventorySlotsLeft,...I.inventorySlotsRight]){
  if(slot==='akuma_no_mi')continue;
  const candidates=I.items.slice(0,catalogLimit===Infinity?undefined:catalogLimit).map((d,i)=>({d,i})).filter(({d})=>!d.kind&&d.type!=='akuma_no_mi'&&d.slot===slot&&(slot!=='weapon'||d.type===classId)&&tiers.indexOf(d.rarity)<=tiers.indexOf(rarity)&&!d.unavailable&&d.normalDrop!==false).sort((a,b)=>tiers.indexOf(b.d.rarity)-tiers.indexOf(a.d.rarity)||a.i-b.i);
  const chosen=candidates[0];if(!chosen)continue;
  equipment[slot]=F.generateItem({id:'reference-'+slot,def:chosen.i,level,rarity:chosen.d.rarity,plus},I.items,rng,{potential,source:'diagnostic'});
 }
 const stats=C.derive({classId,level,attributes},E.catalog.classes[classId],E.catalog.factions.pirate,F.aggregate(equipment,I.items));
 return {stats,attributes,equipment};
}
function fightPrison(classId,level,floor,stats,seed=1,{potions=0,manaPotions=0,preferences={},potionHealingBonus=0,maxSeconds=300}={}){
 const rng=random(seed),b=E.create(null,stats,0,rng),hero={...maps.maps['impel-down'].spawn};
 const spec=P.rollEncounter(floor,E.prisonCatalog,rng);
 E.enterPrison(b,spec,stats,hero);let result='timeout',elapsed=0;
 const stock={potions,manaPotions},potionUses=[];
 const context={hero,nav,stats,baseStats:stats,classId,factionId:'pirate',level,build:{nodes:{},keystone:null,ultimate:null},rng,dt:.1,preferences,potionHealingBonus};
 for(;elapsed<maxSeconds;elapsed+=.1){
  const previousSeq=b.seq;
  const outcome=E.step(b,{...context,...stock,now:Math.round((elapsed+.1)*1000)});
  // The authoritative worker debits these results before the next tick. Keeping
  // the remaining stock here prevents the diagnostic from refilling every step.
  stock.potions-=outcome.potionsUsed;stock.manaPotions-=outcome.manaPotionsUsed;
  for(const event of b.events.filter(event=>event.seq>previousSeq&&event.type==='potion'))potionUses.push({kind:event.kind,amount:event.amount,at:b.potionReadyAt-itemCatalog.potionRules.cooldownMs});
  if(outcome.kills.length){result='win';break;}if(b.hp<=0){result='loss';break;}
 }
 const potionsUsed=potions-stock.potions,manaPotionsUsed=manaPotions-stock.manaPotions;
 return {floor,result,seconds:Math.round(elapsed*10)/10,playerHP:Math.round(b.hp),enemyHP:Math.round(b.mobs[0].hp),potionsUsed,manaPotionsUsed,potionsRemaining:stock.potions,manaPotionsRemaining:stock.manaPotions,potionCost:potionsUsed*itemCatalog.potions.health.price+manaPotionsUsed*itemCatalog.potions.mana.price,potionUses};
}
module.exports={referenceProfile,fightPrison};
