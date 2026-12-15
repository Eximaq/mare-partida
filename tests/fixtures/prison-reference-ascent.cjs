'use strict';
// Explicit diagnostic command: one finite supply across sequential real-engine floors.
const requireGame=require('node:module').createRequire(require('node:path').resolve(__dirname,'../../package.json'));
const {referenceProfile}=requireGame('./tests/fixtures/prison-reference.cjs'),P=requireGame('./prison-system.js'),E=requireGame('./world-battle.cjs');
const maps=requireGame('./world-catalog.cjs').load(),nav=maps.navigation('impel-down');
function climb(classId,level,from,to,seed,equipment){
 const rng=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
 const {stats}=referenceProfile(classId,level,equipment),b=E.create(null,stats,0,rng),hero={...maps.maps['impel-down'].spawn};
 const stock={potions:100,manaPotions:50};let clock=0;const stages=[];
 const context={hero,nav,stats,baseStats:stats,classId,factionId:'pirate',level,build:{nodes:{},keystone:null,ultimate:null},rng,dt:.1,preferences:{autoHealthPotion:true,autoManaPotion:true}};
 function tick(){clock+=100;const outcome=E.step(b,{...context,...stock,now:clock});stock.potions-=outcome.potionsUsed;stock.manaPotions-=outcome.manaPotionsUsed;return outcome;}
 for(let floor=from;floor<=to;floor++){
  E.enterPrison(b,P.rollEncounter(floor,E.prisonCatalog,rng),stats,hero);
  const start=clock,initial={...stock},entryEnergy=b.energy;let outcome='timeout',lowEnergy=b.energy;
  for(let step=0;step<6000;step++){
   const result=tick();lowEnergy=Math.min(lowEnergy,b.energy);
   if(result.kills.length){outcome='win';break;}if(b.hp<=0){outcome='loss';break;}
  }
  stages.push({floor,result:outcome,seconds:(clock-start)/1000,hp:Math.round(b.hp),entryEnergy:Math.round(entryEnergy),exitEnergy:Math.round(b.energy),minimumEnergyPercent:Math.round(lowEnergy/stats.maxEnergy*100),potionsUsed:initial.potions-stock.potions,manaPotionsUsed:initial.manaPotions-stock.manaPotions,remaining:{...stock}});
  if(outcome!=='win')break;
  for(let transition=0;transition<9;transition++)tick();
 }
 return {classId,level,from,to,stages};
}
module.exports={climb};
if(require.main===module)for(const [level,from,to] of [[25,1,30],[50,25,50],[100,45,70],[150,70,95]])for(const classId of ['sword','brawler','gunner','rogue','cyborg','strategist','healer']){
 process.stdout.write(JSON.stringify(climb(classId,level,from,to,1))+'\n');
}
