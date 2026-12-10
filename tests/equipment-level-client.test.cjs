'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs');
const vm=require('node:vm');
const forge=require('../forge-system.js');
const defs=require('../item-catalog.js').create({forge,prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:require('../akuma-system.js'),hakiProgression:require('../haki-progression.js')}).items;
const source=fs.readFileSync(require.resolve('../game.js'),'utf8');
function functionSource(name){
  const start=source.search(new RegExp('(?:async )?function '+name+'\\('));
  assert.notEqual(start,-1);
  const rest=source.slice(start),next=rest.search(/\n  (?:async )?function [A-Za-z_$]/);
  return next<0?rest:rest.slice(0,next);
}
const item=(id,level)=>forge.normalizeItem({id,def:0,level,plus:0,locked:false,obtainedAt:1,rarity:'common',extras:[],sockets:[]},defs,()=>0);
function client(){
  const commands=[],notices=[],game={level:10,classId:'sword',inventory:[item('higher',11),item('equal',10),item('lower',9)],equipment:{weapon:null}};
  const context=vm.createContext({game,MareForge:forge,itemDefs:defs,ONLINE_GAME:{},
    itemBase:i=>defs[i?.def],toast:message=>notices.push(message),
    onlineItemCommand:async(action,payload)=>{commands.push({action,payload});return true;},
    inventorySlotsLeft:['weapon'],inventorySlotsRight:[],itemPower:i=>forge.itemStats(i,defs).attack});
  for(const name of ['equipItem','isWeaponCompatible','equipBest'])vm.runInContext(functionSource(name),context);
  return {context,commands,notices,game};
}

test('direct online equip is blocked above the character level before sending a command',async()=>{
  const {context,commands,notices,game}=client(),before=structuredClone(game);
  await context.equipItem('higher');
  assert.equal(commands.length,0,'double click and direct handlers cannot submit over-level gear');
  assert.equal(notices.length,1);assert.match(notices[0],/11/);
  assert.deepEqual(game,before);
  await context.equipItem('equal');await context.equipItem('lower');
  assert.deepEqual(commands.map(c=>c.payload.itemId),['equal','lower']);
});

test('equip best ignores stronger gear above the character level',async()=>{
  const {context,commands}=client();
  await context.equipBest();
  assert.deepEqual(commands.map(c=>c.payload.itemId),['equal']);
});

test('online equip best replaces an inactive over-level equipped item with eligible gear',async()=>{
  const {context,commands,game}=client();
  game.equipment.weapon=item('old-inactive',100);
  await context.equipBest();
  assert.deepEqual(commands.map(c=>({action:c.action,itemId:c.payload.itemId})),[{action:'items.equip',itemId:'equal'}]);
});

test('offline equip best replaces inactive gear and preserves the old item in the bag exactly once',async()=>{
  const {context,game}=client(),old=item('old-inactive',100),saved=[];
  game.equipment.weapon=old;game.hp=40;
  Object.assign(context,{ONLINE_GAME:null,selectedItem:null,getDerived:()=>({maxHP:80}),recordEquipmentChange:()=>{},
    saveGame:()=>saved.push(structuredClone(game)),updateUI:()=>{},renderPanel:()=>{}});
  await context.equipBest();
  assert.equal(game.equipment.weapon.id,'equal');
  assert.deepEqual(game.inventory.map(i=>i.id),['higher','lower','old-inactive']);
  assert.deepEqual(game.inventory.at(-1),old);
  assert.equal(saved.length,1);
  assert.deepEqual(saved[0].inventory.map(i=>i.id),['higher','lower','old-inactive']);
  const after=structuredClone(game);
  await context.equipBest();
  assert.deepEqual(game,after,'repeating best-equip must not duplicate the old item');
  assert.equal(saved.length,1);
});

test('item tooltip explains a failed level requirement without marking the correct class incompatible',()=>{
  const tooltips=require('../game-tooltips.js');
  const html=tooltips.itemHTML({name:'LV. 11 Espada',gear:true,level:11,requiredLevel:11,levelAllowed:false,className:'Espadachim',allowed:true,stats:{attack:10}},null);
  assert.match(html,/Requer nível 11/);
  assert.match(html,/game-tip-class allowed/);
});
