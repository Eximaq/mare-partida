'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const F=require('../forge-system.js'),B=require('../inventory-batch.js'),P=require('../prison-system.js'),A=require('../akuma-system.js');
const defs=require('../item-catalog.js').create({forge:F,prison:P,haki:require('../haki-system.js'),akuma:A,hakiProgression:require('../haki-progression.js')}).items;
const source=fs.readFileSync(require.resolve('../game.js'),'utf8'),start=source.indexOf('  function loadGame('),end=source.indexOf('  function elapsedString(',start);
assert.ok(start>=0&&end>start);
const identity={migrate:g=>g};
function pearl(id,origin,level=1,extra={}){const pearlId='pearl_for_'+level;return {id,def:defs.findIndex(d=>d.pearlId===pearlId),pearlId,level:1,plus:0,locked:false,origin,qty:2,...extra};}
function load(inventory,warehouse=inventory){
 const game={characterId:'captain',classId:'sword',factionId:'pirate',area:'beach',level:1,name:'Captain',equipment:{},inventory,warehouse};
 const context={classes:{sword:{}},zones:{beach:{}},factions:{pirate:{}},itemDefs:defs,inventorySlotsLeft:[],inventorySlotsRight:[],STORAGE_KEY:'save',localStorage:{getItem:()=>JSON.stringify(game)},preserveSave(){},
  MareCosmetics:{normalize:v=>v},MareAwakening:require('../awakening-system.js'),MareCharacterAppearance:{normalize:v=>v},MareCharacterCatalog:{migrateXP:g=>g},
  MareInventoryBatch:B,MarePrison:P,MareForge:F,MareAkuma:A,MareCharacters:identity,MareHunt:identity,MareHierarchy:identity,MareBossDungeons:identity,MareTalents:{...identity,VERSION:3},MareHaki:identity,MareHakiProgression:{VERSION:1}};
 return vm.runInNewContext(source.slice(start,end)+'\nloadGame();',context);
}
test('loading legacy saves binds low-tier prison pearls before origin-independent compaction',()=>{
 const result=load([pearl('free','Compra'),pearl('prison','Impel Down · Caixa')]);assert.ok(result);
 for(const place of ['inventory','warehouse']){
  assert.equal(result[place].length,2,'A free pearl must not absorb a bound prison reward');
  assert.equal(result[place].find(i=>i.id==='prison').boundToCharacter,'captain');
  assert.equal(result[place].find(i=>i.id==='free').boundToCharacter,undefined);
  assert.equal(result[place].reduce((sum,i)=>sum+B.quantity(i),0),4);
 }
});
test('loading releases level 4+ pearl bindings before merging equivalent origins',()=>{
 const result=load([pearl('free','Forja',4),pearl('prison','Impel Down',4,{binding:'character',boundToCharacter:'captain'})]);assert.ok(result);
 for(const place of ['inventory','warehouse']){
  assert.equal(result[place].length,1);assert.equal(B.quantity(result[place][0]),4);
  assert.equal(result[place][0].binding,undefined);assert.equal(result[place][0].boundToCharacter,undefined);
 }
});
