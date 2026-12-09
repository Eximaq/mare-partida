'use strict';
// Run with: node tools/measure_dungeon_balance.cjs. No saves or services are touched.
const {fightDungeon}=require('../tests/fixtures/dungeon-reference.cjs');
const rows=[];
for(const id of ['alvida','morgan','krieg','crocodile','kuma','akainu']){
 for(const options of [{rarity:'common',potential:40,plus:3},{rarity:'epic',potential:70,plus:7},{rarity:'supreme',potential:100,plus:20}]){
  const active=fightDungeon(id,options),idle=fightDungeon(id,{...options,attack:false});
  const {potionUses,...row}=active;rows.push({...row,idleSurvivalSeconds:idle.result==='timeout'?'>180':idle.seconds,idlePotionsUsed:idle.potionsUsed});
 }
}
console.log(JSON.stringify({method:'Real authoritative engine; sword/pirate, every available equipment slot, equal player/boss level, fixed seed 1, 55/25/20 attributes, no fruit/talents/compendium/crew, 100 health and 50 mana potions, shared 15s interval, health65%/mana20%, 100ms steps. Common/epic/supreme are diagnostic samples, not production accounts.',rows},null,2));
