'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const A=require('../akuma-system.js'),AW=require('../awakening-system.js');
const source=fs.readFileSync(require.resolve('../game.js'),'utf8');
const start=source.indexOf('  const pendingFruitRegistrations=new Set();'),end=source.indexOf('  function equippedZoan(',start);
assert.ok(start>=0&&end>start);
const fruitId='akuma_kuku_kuku';
function fixture({registered=true,tier=5,storageFailure=false}={}){
 const game={characterId:'captain',akumaPlayerId:'offline-captain',gold:12345,inventory:[{id:'base-fruit',def:0,fruitId,type:'akuma_no_mi'}],equipment:{},akumaCompendium:registered?[fruitId]:[],akumaCompendiumTiers:{},fruitAwakening:{version:1,tiers:{[fruitId]:tier}}};
 const notices=[],saved=[],requests=[];
 const context={game,ONLINE_GAME:null,MareAkuma:A,MareAwakening:AW,MareBossDungeons:{owner:item=>!item.boundToCharacter||item.boundToCharacter==='captain'},itemDefs:[{fruitId}],BAG_CAPACITY:250,akumaBackend:false,DEV_ACTIVE:false,
  suppressSave:false,saveWriter:{owner:true,exclusive:true},localStorage:{setItem(key,value){if(storageFailure)throw Error('storage_full');saved.push(JSON.parse(value));}},STORAGE_KEY:'save',
  newItem:()=>assert.fail('An owned fruit must not be granted again'),observeAchievements:g=>g,renderPanel(){},updateUI(){},$:()=>({style:{}}),toast:(...args)=>notices.push(args),akumaRequest:async(...args)=>requests.push(args)};
 vm.createContext(context);vm.runInContext(source.slice(start,end)+'\nglobalThis.runRegistration=registerFruit;',context);
 return {context,saved,notices,requests,register:()=>context.runRegistration(fruitId)};
}
test('offline registration upgrades an existing record to the awakened tier without spending its fruit or wallet',async()=>{
 const f=fixture(),before=structuredClone(f.context.game);await f.register();
 assert.equal(f.context.game.akumaCompendiumTiers[fruitId],5);
 assert.deepEqual(JSON.parse(JSON.stringify(f.context.game.inventory)),before.inventory);assert.equal(f.context.game.gold,before.gold);
 assert.equal(f.saved.length,1);assert.equal(f.saved[0].akumaCompendiumTiers[fruitId],5);
 await f.register();assert.equal(f.saved.length,1,'Repeated registration does not award or persist twice');
});
test('a first offline registration also records the already attained tier and saves once',async()=>{
 const f=fixture({registered:false,tier:3});await f.register();
 assert.deepEqual(Array.from(f.context.game.akumaCompendium),[fruitId]);assert.equal(f.context.game.akumaCompendiumTiers[fruitId],3);
 assert.equal(f.saved.length,1);assert.equal(f.context.game.inventory.length,1);
});
test('storage failure preserves the prior permanent record and permits a later retry',async()=>{
 const f=fixture({storageFailure:true}),before=f.context.game;await f.register();
 assert.equal(f.context.game,before);assert.equal(f.context.game.akumaCompendiumTiers[fruitId],undefined);assert.equal(f.saved.length,0);
 assert.match(f.notices.at(-1)[0],/Não foi possível registrar/);
});
test('upgraded registration still requires possession of an owned fruit',async()=>{
 for(const inventory of [[],[{id:'foreign',def:0,fruitId,type:'akuma_no_mi',binding:'character',boundToCharacter:'another-captain'}]]){
  const f=fixture();f.context.game.inventory=inventory;await f.register();
  assert.equal(f.saved.length,0);assert.equal(f.context.game.akumaCompendiumTiers[fruitId],undefined);
 }
});
test('read-only offline sessions cannot register compendium progress',async()=>{
 const f=fixture();f.context.saveWriter.owner=false;await f.register();assert.equal(f.saved.length,0);
});
test('a first record of an already awakened fruit never grants a demonstration copy',async()=>{
 for(const movedDuringRequest of [false,true]){
  const f=fixture({registered:false,tier:3});let minted=0;
  f.context.newItem=()=>{minted++;return {id:'minted-copy',def:0,fruitId};};
  const move=()=>{f.context.game.warehouse=[...f.context.game.inventory];f.context.game.inventory=[];};
  if(movedDuringRequest){f.context.akumaBackend=true;f.context.akumaRequest=async()=>move();}else move();
  await f.register();assert.equal(minted,0,'Only an initial Tier 1 demonstration may grant a copy');
  assert.equal(f.saved.length,0);assert.equal(f.context.game.akumaCompendium.length,0);
  assert.equal(f.context.game.warehouse.length,1);assert.equal(f.context.game.inventory.length,0);
 }
});
test('registration revalidates the owned copy after an asynchronous legacy request',async()=>{
 const f=fixture({registered:false,tier:3});f.context.akumaBackend=true;
 f.context.akumaRequest=async()=>{Object.assign(f.context.game.inventory[0],{binding:'character',boundToCharacter:'another-captain'});};
 await f.register();assert.equal(f.saved.length,0);assert.equal(f.context.game.akumaCompendium.length,0);
});
