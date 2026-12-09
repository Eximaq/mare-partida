'use strict';
const assert=require('node:assert/strict'),test=require('node:test'),fs=require('node:fs'),vm=require('node:vm');
const F=require('../forge-system.js'),L=require('../loot-automation.js');
const defs=require('../item-catalog.js').create({forge:F,prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:require('../akuma-system.js'),hakiProgression:require('../haki-progression.js')}).items;
const source=fs.readFileSync(require.resolve('../game.js'),'utf8');
const gear=(id,potential=20)=>F.generateItem({id,def:0,level:10,rarity:'common',plus:0,locked:false},defs,()=>.5,{potential,source:'map:beach'});
function fixture({action='dismantle',full=false,fail=false}={}){
 const start=source.indexOf('  function receiveHuntEquipment('),end=source.indexOf('  function killMob(',start);
 assert(start>=0&&end>start,'New map drops must be handled by the loot automation before taking a bag slot');
 const existing=gear('old'),game={characterId:'local',gold:100,materials:3,stats:{goldEarned:0},preferences:{huntLoot:{action,minPotential:80,rarities:['common']}},equipment:{},inventory:full?Array.from({length:250},(_,i)=>({...existing,id:'old-'+i})):[existing],warehouse:[gear('stored')]};
 const box={game,itemDefs:defs,BAG_CAPACITY:250,ONLINE_GAME:null,MareLootAutomation:L,MareForge:F,suppressSave:false,saveWriter:{owner:true},STORAGE_KEY:'isolated-loot',session:{gold:0},observeAchievements:value=>value,addLoot(){},rewardNotice(){},toast(){},fmt:String,localStorage:{setItem(key,value){if(fail)throw Error('quota');box.saved=JSON.parse(value);}}};
 vm.runInNewContext(source.slice(start,end)+';globalThis.receive=receiveHuntEquipment;',box);return box;
}
test('new eligible drops dismantle even with a full bag without touching stored equipment',()=>{
 const b=fixture({full:true}),before=structuredClone(b.game),item=gear('new');
 assert.equal(b.receive(item),true);assert.equal(b.game.materials,5);
 assert.deepEqual(b.game.inventory,before.inventory);assert.deepEqual(b.game.warehouse,before.warehouse);
 assert.equal(b.game.gold,100);assert.equal(b.saved.materials,5);
});
test('selling new loot credits the existing price once and preserves earlier inventory',()=>{
 const b=fixture({action:'sell'}),old=b.game.inventory[0];
 assert.equal(b.receive(gear('new')),true);assert.equal(b.game.gold,184);assert.equal(b.game.stats.goldEarned,84);
 assert.equal(b.game.inventory[0],old);assert.equal(b.game.inventory.length,1);assert.equal(b.saved.gold,184);
});
test('items at the preservation threshold are kept and normal capacity stays enforced',()=>{
 const b=fixture(),item=gear('new',80);assert.equal(b.receive(item),true);
 assert.equal(b.game.inventory[0],item);assert.equal(b.game.materials,3);
 const full=fixture({full:true});assert.equal(full.receive(gear('full',80)),false);assert.equal(full.game.inventory.length,250);
});
test('failed local persistence preserves the dropped item rather than applying a destructive conversion',()=>{
 const b=fixture({fail:true}),item=gear('new');assert.equal(b.receive(item),true);
 assert.equal(b.game.materials,3);assert.equal(b.game.gold,100);assert.equal(b.game.inventory[0],item);
 assert.equal(b.saved,undefined);
});
test('online drops never run the local economic handler',()=>{
 const b=fixture(),before=structuredClone(b.game);b.ONLINE_GAME={};
 assert.equal(b.receive(gear('new')),false);assert.deepEqual(b.game,before);assert.equal(b.saved,undefined);
});
