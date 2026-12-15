const {test}=require('node:test'),assert=require('node:assert/strict');
const E=require('../world-battle.cjs'),C=require('../character-system.js'),F=require('../forge-system.js');
const {referenceProfile}=require('./fixtures/prison-reference.cjs');
test('tiered battle healing uses per-resource deadlines and instance rates',()=>{
 const b={hp:1,energy:1,dungeon:{}};
 assert.equal(E.applyBattlePotion(b,'health',400,10,0,.1,3).restored,132);
 assert.equal(E.applyBattlePotion(b,'mana',400,10,0,0,2).restored,110);
 assert.equal(E.applyBattlePotion(b,'health',400,11,0,0,1).error,'potion_cooldown');
 assert.equal(E.applyBattlePotion(b,'mana',400,11,0,0,3).error,'potion_cooldown');
 assert.equal(E.applyBattlePotion({hp:1},'health',400,10,0,0,3).restored,140);
});
test('meal multiplies the current attribute once including native and pearl bonuses',()=>{
 const g={classId:'sword',level:50,attributes:C.empty()},gear=F.aggregate({},[]);
 gear.pearlPercent.vitality=.2;
 const stats=food=>C.derive(g,E.catalog.classes.sword,E.catalog.factions.pirate,gear,{crewVitality:.1,food});
 const before=stats(),meal={attribute:'vitality',power:8};
 assert.equal(stats(meal).attributes.vitality,before.attributes.vitality*1.08);
 assert.deepEqual(stats(meal),stats(meal));
 assert.deepEqual(stats(),before);
});
test('fully socketed supreme weapon accepts one temporary pearl without modifying any item',()=>{
 const {equipment}=referenceProfile('sword',100,{rarity:'supreme',potential:90,plus:10});
 const defs=require('../item-catalog.js').create({forge:F,prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:require('../akuma-system.js'),hakiProgression:require('../haki-progression.js')}).items;
 const weapon=equipment.weapon;weapon.sockets.fill('pearl_for_5');
 assert.equal(weapon.sockets.length,5);
 const before=structuredClone(weapon),gear=F.aggregate(equipment,defs,100);
 const adjust=extra=>F.aggregate(equipment,defs,100,{weapon:weapon.id,...extra});
 assert.equal(adjust({kind:'slot',pearl:{pearlId:'pearl_for_5'}}).pearlPercent.strength,0.6);
 assert.equal(adjust({kind:'attack',power:6}).attack,gear.attack+F.itemStats(weapon,defs).attack*.06);
 assert.deepEqual(weapon,before);
});

test('officer rebalance keeps prior battle progress and potion deadlines intact',()=>{
 const saved={rulesHash:'ff512a202be75ceaed25fa0a2b7c4def20a70b8a4cb3454d91f40341a2eb6d5a',hp:80,energy:49,potionReadyAt:23456,manaPotionReadyAt:12345,mobs:[]};
 const battle=structuredClone(saved);
 E.upgradeBalance(battle);
 assert.deepEqual(battle,{...saved,rulesHash:E.rulesHash});
});
