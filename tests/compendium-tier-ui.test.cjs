'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const A=require('../akuma-system.js'),C=require('../compendium-ui.js');
const fruit='akuma_supa_supa';
const owned={id:'owned-fruit',type:'akuma_no_mi',fruitId:fruit};
const fixture=()=>({onlineFruits:true,inventory:[{...owned}],equipment:{},gold:0,akumaCompendium:[fruit],akumaCompendiumTiers:{[fruit]:2},akumaCompendiumTiersAvailable:true,fruitAwakening:{version:1,tiers:{[fruit]:5},available:true}});
const state=()=>({...C.createState(),selected:fruit});

test('an attained Tier 5 can register all missing milestones with life preview separated from strength',()=>{
 const game=fixture(),before=structuredClone(game),m=C.model(game,state());
 assert.equal(m.status.eligible,true,'an already registered fruit can record attained tiers');
 assert.equal(m.status.registeredTier,2);assert.equal(m.status.targetTier,5);
 assert.equal(m.milestoneCount,2);assert.equal(m.milestoneTotal,110);
 assert.deepEqual(m.bonuses,{hp:.2,strength:.1,afterHP:1.1,afterStrength:.1});
 assert.equal(m.status.milestones.filter(row=>row.registered).length,2);
 assert.equal(m.status.milestones.filter(row=>row.ready).length,3);
 assert.deepEqual(game,before,'comparison does not register progress or consume any inventory or currency');
});

test('the first registration of an awakened fruit includes its base and reached life milestones once',()=>{
 const game=fixture();game.akumaCompendium=[];game.akumaCompendiumTiers={};game.fruitAwakening.tiers[fruit]=3;
 const m=C.model(game,state());
 assert.equal(m.status.eligible,true);assert.equal(m.status.targetTier,3);
 assert.deepEqual(m.bonuses,{hp:0,strength:0,afterHP:.4,afterStrength:.1});
 assert.equal(m.status.milestones.filter(row=>row.ready).length,3);
});

test('recorded milestones remain counted without the fruit and a weaker current tier never offers a downgrade',()=>{
 const game=fixture();game.inventory=[];game.akumaCompendiumTiers[fruit]=4;game.fruitAwakening.tiers[fruit]=2;
 const m=C.model(game,state());
 assert.equal(m.status.eligible,false);assert.equal(m.status.registeredTier,4);
 assert.equal(m.milestoneCount,4);assert.equal(m.bonuses.hp,.7);assert.equal(m.bonuses.strength,.1);
 game.fruitAwakening.tiers[fruit]=5;
 assert.equal(C.model(game,state()).status.eligible,false,'an unowned fruit cannot record an upgrade');
});

test('missing tier storage permits only Tier 1 base records and blocks awakened fruits as a whole',()=>{
 const game=fixture();game.akumaCompendiumTiersAvailable=false;
 assert.equal(C.model(game,state()).status.eligible,false);
 game.akumaCompendium=[];game.akumaCompendiumTiers={};
 assert.equal(C.model(game,state()).status.eligible,false,'do not report base success while the attained milestones cannot persist');
 game.fruitAwakening.tiers={};
 const m=C.model(game,state());assert.equal(m.status.eligible,true);
 assert.deepEqual(m.bonuses,{hp:0,strength:0,afterHP:.1,afterStrength:.1});
});

test('the complete permanent collection is 110 milestones with 23 percent base life and 3 percent base strength',()=>{
 const game=fixture();game.inventory=[];game.akumaCompendium=A.catalog.map(f=>f.id);game.akumaCompendiumTiers=Object.fromEntries(A.catalog.map(f=>[f.id,5]));
 const m=C.model(game,{...state(),rank:'S'});
 assert.equal(m.rows.length,5);assert.equal(m.count,30);
 assert.equal(m.milestoneCount,110);assert.equal(m.milestoneTotal,110);
 assert.deepEqual(m.bonuses,{hp:23,strength:3,afterHP:23,afterStrength:3});
 assert.equal(m.status.milestones.length,1,'rank A/S can record the base but have no released tier milestones');
});

test('the existing offline base demonstration remains available while all tier upgrades require a possessed fruit',()=>{
 const game={inventory:[],equipment:{},akumaCompendium:[],fruitAwakening:{version:1,tiers:{}}};
 assert.equal(C.registration(game,A.byId(fruit)).eligible,true);
 game.akumaCompendium=[fruit];game.fruitAwakening.tiers[fruit]=2;
 assert.equal(C.registration(game,A.byId(fruit)).eligible,false);
 game.inventory.push({...owned});
 assert.equal(C.registration(game,A.byId(fruit)).eligible,true);
});
