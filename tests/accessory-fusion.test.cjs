'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const forge=require('../forge-system.js');
const sets=require('../equipment-sets.js');
const defs=require('../item-catalog.js').create({forge,prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:require('../akuma-system.js'),hakiProgression:require('../haki-progression.js')}).items;
const owner='11111111-1111-4111-8111-111111111111';
const classes=['sword','brawler','gunner','rogue','cyborg','strategist','healer'];
function fixture(def=276,classId='sword',rarity=defs[def].rarity){
 const inventory=Array.from({length:6},(_,n)=>forge.generateItem({id:'material-'+n,def,level:10+n,plus:n,rarity,locked:false,obtainedAt:1},defs,()=>.5,{potential:50}));
 inventory.push(forge.generateItem({id:'keep',def:0,level:1,plus:0,rarity:'common',locked:false,obtainedAt:1},defs,()=>.5,{potential:50}));
 return {characterId:owner,classId,gold:10000,materials:1000,forgeSeq:0,inventory,equipment:{}};
}
const command=(g,slot)=>({type:'fuseEquipment',itemIds:g.inventory.slice(0,6).map(i=>i.id),slot,expectedSeq:0});

test('six rare accessories produce the chosen basic accessory slot without a Common catalog model',()=>{
 for(const [slot,source,expected] of [['necklace',276,20],['ring',277,27],['charm',278,10]])for(const classId of classes){
  const g=fixture(source,classId),before=structuredClone(g),operation=command(g,slot);
  const plan=forge.equipmentFusion(g,operation.itemIds,slot,defs);
  assert.equal(plan.error,undefined,slot+' '+classId+': '+plan.error);
  assert.equal(plan.def,expected);assert.equal(plan.target,'epic');
  const result=forge.execute(g,operation,defs,()=>.5,1000);
  assert.equal(result.ok,true,result.message);
  const output=result.state.inventory.find(i=>i.id!== 'keep');
  assert.equal(output.def,expected);assert.equal(output.rarity,'epic');
  assert.equal(output.level,10);assert.equal(output.plus,0);
  assert.equal(output.generation.family,'basic');assert.equal(output.generation.nativeRarity,'common');
  assert.equal(output.generation.baseMultiplier,1.49);
  assert.equal(sets.forItem(output,defs),null,'fusion does not grant a set from its consumed materials');
  assert.equal(result.state.inventory.length,2);assert.equal(result.state.gold,9160);assert.equal(result.state.materials,976);
  assert.deepEqual(result.state.inventory.find(i=>i.id==='keep'),g.inventory.at(-1));
  assert.equal(result.state.forgeSeq,1);assert.deepEqual(forge.migrate(result.state,defs),result.state);
  assert.equal(forge.execute(result.state,operation,defs,()=>.5,1000).ok,false,'the same revision cannot consume resources twice');
  assert.deepEqual(g,before,'preview and transition preserve their input');
 }
});

test('accessory fusion uses the existing rarity progression without generating reserved set models',()=>{
 for(const [source,target,gold,materials] of [['common','uncommon',455,18],['uncommon','rare',595,21],['rare','epic',840,24],['epic','legendary',1400,30]]){
  const g=fixture(20,'healer',source),result=forge.execute(g,command(g,'necklace'),defs,()=>.5,1000);
  assert.equal(result.ok,true,result.message);
  const output=result.state.inventory.find(i=>i.id!=='keep');
  assert.equal(output.def,20);assert.equal(output.rarity,target);
  assert.equal(result.state.gold,10000-gold);assert.equal(result.state.materials,1000-materials);
  assert(output.def<276,'reserved Legendary/Supreme identities remain outside fusion');
 }
 for(const def of [294,303]){
  const g=fixture(def),before=structuredClone(g);
  assert.equal(forge.execute(g,command(g,'necklace'),defs,()=>.5).ok,false);
  assert.deepEqual(g,before);
 }
});

test('an owned bound material keeps the fused accessory bound to the same character',()=>{
 const g=fixture();Object.assign(g.inventory[2],{binding:'character',boundToCharacter:owner});
 const result=forge.execute(g,command(g,'necklace'),defs,()=>.5,1000);
 assert.equal(result.ok,true,result.message);
 const output=result.state.inventory.find(i=>i.id!=='keep');
 assert.equal(output.binding,'character');assert.equal(output.boundToCharacter,owner);
 assert.deepEqual(forge.migrate(result.state,defs).inventory,result.state.inventory);
});

test('unavailable materials and failed accessory fusion never consume money or owned equipment',()=>{
 for(const mutate of [
  g=>g.inventory[0].locked=true,
  g=>g.inventory[0].sockets[0]='pearl_for_1',
  g=>g.inventory[0].reserved=true,
  g=>g.reservedItemIds=['material-0'],
  g=>Object.assign(g.inventory[0],{binding:'character',boundToCharacter:'22222222-2222-4222-8222-222222222222'}),
  g=>Object.assign(g.inventory[0],{binding:'character'}),
  g=>Object.assign(g.inventory[0],{binding:'account'}),
  g=>g.gold=839,
  g=>g.materials=23,
 ]){
  const g=fixture();mutate(g);const before=structuredClone(g);
  assert.equal(forge.execute(g,command(g,'necklace'),defs,()=>.5,1000).ok,false);
  assert.deepEqual(g,before);
 }
 const g=fixture(),before=structuredClone(g);
 assert.equal(forge.execute(g,command(g,'necklace'),defs,()=>{throw Error('rng unavailable');},1000).ok,false);
 assert.deepEqual(g,before);
});

test('an unavailable accessory template never falls back to a fixed-rarity or special model',()=>{
 const g=fixture(),catalog=defs.map(d=>({...d}));
 catalog[20].unavailable=true;
 assert.equal(forge.execute(g,command(g,'necklace'),catalog,()=>.5).ok,false);
 delete catalog[20].unavailable;catalog[20].normalDrop=false;
 assert.equal(forge.execute(g,command(g,'necklace'),catalog,()=>.5).ok,false);
});

test('weapon fusion keeps the original class-specific Common template',()=>{
 for(const [classId,expected]of [['sword',0],['brawler',2],['gunner',4],['rogue',12],['cyborg',14],['strategist',16],['healer',31]]){
  const g=fixture(276,classId),result=forge.execute(g,command(g,'weapon'),defs,()=>.5,1000);
  assert.equal(result.ok,true,result.message);
  const output=result.state.inventory.find(i=>i.id!=='keep');
  assert.equal(output.def,expected);assert.equal(output.rarity,'epic');assert.equal(output.generation.family,'basic');
 }
});
