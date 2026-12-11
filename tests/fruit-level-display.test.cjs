'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),tips=require('../game-tooltips.js');
test('fruit tooltips ignore legacy item level while showing an explicitly supplied character Tier',()=>{
 const item={name:'Supa Supa no Mi',slot:'akuma_no_mi',level:77,rank:'D',rarity:'uncommon',stats:{}};
 const trade=tips.itemHTML(item);assert.doesNotMatch(trade,/\bLV\b|nível|Tier/);assert.match(trade,/RANK D/);
 const owned=tips.itemHTML({...item,tier:3});assert.match(owned,/Tier 3\/5/);assert.doesNotMatch(owned,/\bLV\b|nível/);
 const weapon=tips.itemHTML({name:'Espada',slot:'weapon',gear:true,showLevel:true,level:77});assert.match(weapon,/LV 77/);
});
