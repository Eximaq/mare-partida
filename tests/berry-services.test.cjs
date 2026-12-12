'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const F=require('../forge-system.js');
const H=require('../haki-system.js');
const D=require('../boss-dungeon-system.js');
const Y=require('../hierarchy-system.js');

const gearDefs=[{name:'Espada',slot:'weapon',type:'sword',rarity:'common',attack:10},...F.pearls.map(p=>({name:p.name,kind:'pearl',pearlId:p.id,slot:'pearl',rarity:p.rarity}))];
const gear=()=>F.migrate({characterId:'owner',classId:'sword',gold:5000,materials:10000,inventory:[],equipment:{weapon:{id:'weapon',def:0,level:70,plus:0,rarity:'common'}}},gearDefs);
test('a first refinement spends the 5000 minimum once and rejects a stale replay',()=>{
 const before=gear(),done=F.execute(before,{type:'upgrade',itemId:'weapon',expectedSeq:before.forgeSeq},gearDefs,()=>0);
 assert.equal(done.ok,true);assert.equal(done.state.gold,0);assert.equal(done.result.cost.gold,5000);
 assert.equal(before.gold,5000);assert.equal(done.state.equipment.weapon.plus,1);
 assert.equal(F.execute(done.state,{type:'upgrade',itemId:'weapon',expectedSeq:before.forgeSeq},gearDefs,()=>0).ok,false);
 const poor=gear();poor.gold=4999;assert.equal(F.execute(poor,{type:'upgrade',itemId:'weapon',expectedSeq:poor.forgeSeq},gearDefs,()=>0).ok,false);
 assert.equal(poor.gold,4999);assert.equal(poor.equipment.weapon.plus,0);
});
test('advanced forge costs retain material scaling and transfer doubles only the legacy service',()=>{
 assert.deepEqual(F.upgradeCost({level:70,plus:9}),{gold:376000,materials:116});
 assert.equal(F.upgradeCost({level:70,plus:19}).gold,1504000);
 assert.equal(F.transferCost({level:70,plus:1}).gold,3760);
 assert.equal(F.repairCost({def:0,level:70,rarity:'common',durability:0},gearDefs),90000);
 assert.equal(F.repairCost({def:0,level:70,rarity:'common',durability:F.maxDurability},gearDefs),0);
 assert.equal(F.removalCost({level:70,rarity:'common'},F.pearlById.pearl_for_1),5000);
 assert.deepEqual(F.fusion.map(row=>row.gold),[5000,15000,50000,150000]);
 const game=gear();game.inventory=Array.from({length:6},(_,i)=>F.normalizeItem({id:'material-'+i,def:0,level:1,plus:0,rarity:'common'},gearDefs));
 assert.equal(F.equipmentFusion(game,game.inventory.map(i=>i.id),'weapon',gearDefs).cost.gold,25000);
});
const hakiDefs=[H.book,...H.progression.fragments];
function haki(gold){let g=H.migrate({level:50,gold,inventory:[{id:'book',def:0}],equipment:{}});g=H.unlock(g,'book',hakiDefs).state;g.inventory.push({id:'fragments',def:1,qty:20});return g;}
test('Haki training requires both Berry and fragments and preserves both on persistence failure',()=>{
 assert.equal(H.progression.goldCost(haki(100000),H.progression.byId['armament-final']),100000);
 assert.equal(H.progression.goldCost(haki(100000),H.progression.byId['observation-final']),100000);
 assert.equal(H.progression.goldCost(haki(250000),H.progression.byId['conqueror-final']),250000);
 const poor=haki(19999),snapshot=structuredClone(poor);let writes=0;
 assert.equal(H.progression.invest(poor,'coating',0,hakiDefs,()=>{writes++;return true;}).ok,false);
 assert.equal(writes,0);assert.deepEqual(poor,snapshot);
 const ready=haki(20000),initial=structuredClone(ready);
 assert.equal(H.progression.invest(ready,'coating',0,hakiDefs,()=>false).ok,false);assert.deepEqual(ready,initial);
 const done=H.progression.invest(ready,'coating',0,hakiDefs,()=>true);
 assert.equal(done.ok,true);assert.equal(done.state.gold,0);assert.equal(done.state.inventory[0].qty,19);
 assert.equal(done.state.haki.mastery.ranks.coating,1);assert.deepEqual(ready,initial);
 assert.equal(H.progression.invest(done.state,'coating',0,hakiDefs,()=>true).ok,false);
});
const fruitDefs=[...D.fragments,{fruitId:'fruit-e'}],fruits=[{id:'fruit-e',rank:'E'}];
const fruitGame=gold=>D.migrate({characterId:'owner',level:20,gold,inventory:[{id:'fragments',def:0,materialId:D.fragments[0].materialId,rank:'E',quantity:10,boundToCharacter:'owner'}],equipment:{}});
test('forming an Akuma charges 5000 and ten fragments atomically without reroll on insufficient Berry',()=>{
 const poor=fruitGame(4999),snapshot=structuredClone(poor);let rolls=0;
 const options={expectedSeq:0,defs:fruitDefs,catalog:fruits,random:()=>{rolls++;return 0;},commit:()=>true};
 assert.equal(D.craft(poor,options).ok,false);assert.equal(rolls,0);assert.deepEqual(poor,snapshot);
 const ready=fruitGame(5000),initial=structuredClone(ready),failed=D.craft(ready,{...options,commit:()=>false});
 assert.equal(failed.ok,false);assert.deepEqual(ready,initial);
 const done=D.craft(ready,options);assert.equal(done.ok,true);assert.equal(done.state.gold,0);
 assert.equal(done.state.inventory.length,1);assert.equal(done.item.fruitId,'fruit-e');assert.equal(done.item.boundToCharacter,'owner');
 assert.equal(D.craft(done.state,options).ok,false);assert.deepEqual(ready,initial);
});
test('Hierarchy requires Berry in addition to level and Commander Coins without unlocking tier eight',()=>{
 assert.equal(Y.next(1,20,0,24999).state,'gold');
 assert.equal(Y.next(1,20,0,25000).state,'ready');
 assert.equal(Y.next(1,20,0,25000).goldCost,25000);
 assert.equal(Y.next(5,135,15,399999).state,'gold');
 assert.equal(Y.next(5,135,14,400000).state,'items');
 assert.equal(Y.next(5,135,15,400000).state,'ready');
 assert.equal(Y.next(7,200,100,10000000).state,'locked');
});
