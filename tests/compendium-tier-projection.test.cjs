'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),ui=require('../apps/account-client/game-ui.js');
test('online compendium tiers replace local progress and expose deployment availability',()=>{
 const base={inventory:[],equipment:{},stats:{},akumaCompendium:['akuma_kuku_kuku'],akumaCompendiumTiers:{akuma_kuku_kuku:5}},data={character:{id:'p',name:'Pirata',classId:'sword',factionId:'pirate'},online:{state:{level:1,gold:'120'},progression:{xpIntoLevel:'0'},combatPreview:{maxHp:200},attributes:{allocated:{},available:0},fruits:{registered:['akuma_kuku_kuku'],registeredTiers:{akuma_kuku_kuku:3},compendiumTiersAvailable:true}}};
 const result=ui.project(base,data);assert.deepEqual(result.akumaCompendiumTiers,{akuma_kuku_kuku:3});assert.equal(result.akumaCompendiumTiersAvailable,true);
 result.akumaCompendiumTiers.akuma_kuku_kuku=4;assert.equal(data.online.fruits.registeredTiers.akuma_kuku_kuku,3);
 const old=ui.project(base,{...data,online:{...data.online,fruits:{registered:['akuma_kuku_kuku']}}});assert.deepEqual(old.akumaCompendiumTiers,{});assert.equal(old.akumaCompendiumTiersAvailable,false);
});
