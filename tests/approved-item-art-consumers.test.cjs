'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const F=require('../forge-system.js'),D=require('../boss-dungeon-system.js'),S=require('../sword-compendium.js');
const P=require('../prison-system.js'),Art=require('../item-art.js');
const repo=path.resolve(__dirname,'..');

// Exercise the real presentation resolver. Literal expected asset paths keep
// rank, recipe and collection aliases independently observable in rendered HTML.
function load(files){
 const context=vm.createContext({
  MareForge:F,MareBossDungeons:D,MareSwordCompendium:S,MarePrison:P,MareItemArt:Art
 });
 for(const file of files)vm.runInContext(fs.readFileSync(path.join(repo,file),'utf8'),context,{filename:file});
 return context;
}
const images=html=>[...html.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/g)].map(match=>match[1]);

test('the sword collection shows the approved complete sword for inventory and collection-only ranks',()=>{
 const c=load(['sword-compendium-ui.js']);
 assert(images(c.MareSwordCompendiumUI.render({},'S')).includes('assets/ui/items-approved/compendium-yoru.png'));
 assert(images(c.MareSwordCompendiumUI.render({},'A')).includes('assets/ui/items-approved/item-230.png'));
});

test('dungeon rewards distinguish Akuma ranks and both weapon-fragment recipes despite shared legacy paths',()=>{
 const c=load(['boss-dungeon-ui.js']);
 const game={level:75,characterId:'captain',inventory:[],stats:{goldEarned:0},bossDungeons:{records:{alvida:{phase:'pending',reward:{items:[
  {materialId:'akuma_fragment_e',quantity:2},{materialId:'akuma_fragment_b',quantity:1},
  {materialId:'epic_weapon_fragment',quantity:3},{materialId:'legendary_weapon_fragment',quantity:4},
  {itemId:'epic-equipment-box',quantity:1}
 ]}}}}};
 const before=JSON.stringify(game),rendered=images(c.MareBossDungeonUI.render(game,'alvida',()=>100,String));
 for(const expected of ['assets/ui/items-approved/item-103.png','assets/ui/items-approved/item-106.png','assets/ui/items-approved/item-185.png','assets/ui/items-approved/item-229.png','assets/ui/items-approved/item-188.png'])assert(rendered.includes(expected),expected);
 assert.equal(JSON.stringify(game),before,'Presenting reward art does not alter a reward or claim it');
});

test('weekly boss rewards show rank B art rather than the shared rank E fallback',()=>{
 const c=load(['weekly-boss-ui.js']);
 const rendered=images(c.MareWeeklyBossUI.render({lootRules:{rankBChance:1,hakiChance:1,armamentShare:.5}},{},'akainu',0));
 assert(rendered.includes('assets/ui/items-approved/item-106.png'));
 assert(rendered.includes('assets/ui/items-approved/item-100.png'));
 assert(rendered.includes('assets/ui/items-approved/item-101.png'));
 assert(!rendered.includes('assets/ui/items-approved/item-103.png'));
});

test('forge confirmation uses the correct approved fragment for each recipe without changing costs',()=>{
 const c=load(['operation-summary.js']);
 const state={level:1,forgeSeq:0,equipment:{},inventory:[],gold:0,materials:0};
 for(const [type,expected] of [['formEpicWeapon','assets/ui/items-approved/item-185.png'],['formLegendaryWeapon','assets/ui/items-approved/item-229.png']]){
  const before=JSON.stringify(state),model=c.MareOperationSummary.forge(state,{type,expectedSeq:0},[]);
  assert.equal(model.subject.icon,expected);
  assert.equal(model.costs[0].icon,expected);
  assert.equal(model.costs[0].needed,20);
  assert.equal(JSON.stringify(state),before);
 }
});

test('Haki material icons switch to approved art while skill icons retain their own artwork',()=>{
 const c=load(['haki-ui.js']);
 for(const [id,expected] of [['book','assets/ui/items-approved/item-61.png'],['fragment-armament','assets/ui/items-approved/item-100.png'],['fragment-observation','assets/ui/items-approved/item-101.png'],['fragment-conqueror','assets/ui/items-approved/item-102.png']])assert.deepEqual(images(c.MareHakiUI.icon(id)),[expected]);
 assert.deepEqual(images(c.MareHakiUI.icon('armament')),['assets/haki/mastery/armament.png']);
});

test('Impel milestones use the three approved pearl-box identities',()=>{
 const c=load(['voyage-ui.js']);
 const html=c.MareVoyageUI.prison({system:P,game:{impelDown:{cleared:4,claimed:[]}},floor:5});
 const rendered=images(html);
 for(const expected of ['assets/ui/items-approved/item-58.png','assets/ui/items-approved/item-59.png','assets/ui/items-approved/item-60.png'])assert(rendered.includes(expected),expected);
});

test('the God Valley shop uses approved Haki materials without changing faction prices or currency',()=>{
 const c=load(['god-valley-war-ui.js']);
 const data={available:true,coins:10,shop:[
  {branch:'armament',name:'Fragmento de Haki do Armamento',price:5},
  {branch:'observation',name:'Fragmento de Haki da Observação',price:6}
 ]},state={available:true,controlled:true};
 const before=JSON.stringify(data),model=c.MareGodValleyWarUI.model(data,state,0);
 assert.deepEqual(model.products.map(product=>product.art),['assets/ui/items-approved/item-100.png','assets/ui/items-approved/item-101.png']);
 assert.deepEqual(model.products.map(product=>product.price),[5,6]);
 const rendered=images(c.MareGodValleyWarUI.render(data,state,'shop',0));
 assert(rendered.includes('assets/ui/items-approved/item-100.png'));
 assert(rendered.includes('assets/ui/items-approved/item-101.png'));
 assert(rendered.includes('assets/good-valley/faction-coin.png'));
 assert.equal(JSON.stringify(data),before);
});
