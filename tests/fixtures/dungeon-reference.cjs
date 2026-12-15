'use strict';
// Deterministic equipment samples, not a measurement of production accounts.
const E=require('../../world-battle.cjs'),D=require('../../boss-dungeon-system.js');
const maps=require('../../world-catalog.cjs').load(),nav=maps.navigation('quest-dungeons');
const {referenceProfile}=require('./prison-reference.cjs');
function fightDungeon(id,{classId='sword',rarity='epic',potential=70,plus=7,seed=1,attack=true,healthPotionPercent=65,maxSeconds=180}={}){
 const level=D.byId[id].level,stats=referenceProfile(classId,level,{rarity,potential,plus}).stats;
 const rng=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
 const b=E.create(null,stats,0,rng),hero={...nav.map.spawn};
 E.enterDungeon(b,id,{runId:'diagnostic-run',encounterId:'diagnostic-enemy',spawnId:'diagnostic-spawn',phase:'running'},stats,hero);
 if(!attack){b.auto=false;b.autoSkills=false;hero.x=b.mobs[0].x;hero.y=b.mobs[0].y+40;}
 const stock={potions:100,manaPotions:50};let minimumHP=b.hp,lastSeq=0,hits=0,result='timeout',elapsed=0;
 const potionUses=[];
 for(let tick=1;tick<=maxSeconds*10;tick++){
  elapsed=tick/10;
  const outcome=E.step(b,{hero,nav,stats,baseStats:stats,classId,factionId:'pirate',level,build:{nodes:{},keystone:null,ultimate:null},rng,now:tick*100,dt:.1,...stock,preferences:{autoHealthPotion:true,healthPotionPercent,autoManaPotion:true,manaPotionPercent:20}});
  stock.potions-=outcome.potionsUsed;stock.manaPotions-=outcome.manaPotionsUsed;
  for(const event of b.events.filter(e=>e.seq>lastSeq&&e.type==='potion')){
   potionUses.push({at:tick*100,kind:event.kind,readyAt:event.kind==='mana'?b.manaPotionReadyAt:b.potionReadyAt});
  }
  minimumHP=Math.min(minimumHP,b.hp);hits+=b.events.filter(event=>event.seq>lastSeq&&event.type==='hurt').length;lastSeq=b.seq;
  if(outcome.kills.length||b.hp<=0){result=outcome.kills.length?'win':'loss';break;}
 }
 return {id,level,classId,rarity,potential,plus,result,seconds:elapsed,minimumHPPercent:Number((100*minimumHP/stats.maxHP).toFixed(1)),potionsUsed:100-stock.potions,manaPotionsUsed:50-stock.manaPotions,hits,potionUses};
}
module.exports={fightDungeon};
