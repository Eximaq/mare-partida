'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const A=require('../akuma-system.js');
const C=require('../compendium-ui.js');
const UI=require('../awakening-ui.js');
const defs=require('../item-catalog.js').create({forge:require('../forge-system.js'),prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:A,hakiProgression:require('../haki-progression.js')}).items;
// The exact material identity is part of the approved catalog contract.
const essence=defs.findIndex(d=>d.id==='awakening-essence');
assert.notEqual(essence,-1,'The real item catalog contains the awakening essence');
const fruitItem=(id,index)=>({id:id+'-'+index,def:defs.findIndex(d=>d.fruitId===id),fruitId:id,type:'akuma_no_mi',level:1,plus:0,locked:false});
function game(){return {onlineFruits:true,gold:100000,akumaCompendium:[],fruitAwakening:{version:1,tiers:{},available:true},equipment:{akuma_no_mi:null},inventory:[fruitItem('akuma_supa_supa',0),...Array.from({length:3},(_,i)=>fruitItem('akuma_jiki_jiki',i)),{id:'essence-stack',def:essence,qty:1}]};}

test('a lower-listed fruit with all resources rises first without replacing the selected fruit',()=>{
 const state=C.createState();state.selected='akuma_supa_supa';
 const result=C.model(game(),state,250,defs);
 assert.equal(result.rows[0].id,'akuma_jiki_jiki');
 assert.equal(result.selected.id,'akuma_supa_supa');
 assert.equal(result.awakeningReadyCount,1);
});

test('rank filters do not change the global awakening notification count',()=>{
 const state=C.createState();state.rank='D';
 const result=C.model(game(),state,250,defs);
 assert.equal(result.rows.length,5);
 assert.equal(result.awakeningReadyCount,1);
 assert.equal(result.awakeningReadyIds.has('akuma_jiki_jiki'),true);
});

test('spending shared essence removes readiness while retaining normal collection registration',()=>{
 const current=game();current.inventory=current.inventory.filter(i=>i.def!==essence);
 const result=C.model(current,C.createState(),250,defs);
 assert.equal(result.awakeningReadyCount,0);
 assert.equal(C.registration(current,A.byId('akuma_jiki_jiki')).eligible,true);
 assert.equal(result.rows.length,30);
});

test('the current Tier is a progress marker, never a fictitious Tier 0 upgrade',()=>{
 const current=game(),state=UI.createState();state.selected='akuma_jiki_jiki';state.targetTier=1;
 const view=UI.model(current,state,defs);
 assert.equal(view.targetTier,2);
 assert.equal(view.q.tier,1);
 current.fruitAwakening.tiers.akuma_jiki_jiki=5;
 assert.equal(UI.model(current,state,defs).targetTier,5);
});

test('online Berry precision and reserved inventory each invalidate displayed readiness',()=>{
 const current=game(),before=UI.signature(current,defs);
 current.fruitAwakeningBerry='9007199254740993';
 assert.notEqual(UI.signature(current,defs),before);
 const precise=UI.signature(current,defs);
 current.reservedItemIds=['akuma_jiki_jiki-1'];
 assert.notEqual(UI.signature(current,defs),precise);
});
