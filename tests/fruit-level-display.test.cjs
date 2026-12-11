'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),tips=require('../game-tooltips.js');
const fs=require('node:fs'),vm=require('node:vm'),A=require('../akuma-system.js');
const source=fs.readFileSync(require.resolve('../game.js'),'utf8');
function socialTooltipFixture(){
 const fruit=A.byId('akuma_kuku_kuku');
 const itemDefs=[{name:'Espada',slot:'weapon',type:'sword',rarity:'common'},
  {name:fruit.name,description:fruit.description,type:'akuma_no_mi',slot:'akuma_no_mi',fruitId:fruit.id,rank:fruit.rank,rarity:'rare'}];
 const offered={id:'offered-fruit',def:1,type:'akuma_no_mi',fruitId:fruit.id,level:77},equipped={...offered,id:'equipped-fruit'};
 const scope={itemDefs,game:{classId:'sword',level:30,inventory:[offered],equipment:{akuma_no_mi:equipped},fruitAwakening:{version:1,tiers:{[fruit.id]:5}}},currentPanel:'trade',
  MareAkuma:A,MareAwakening:require('../awakening-system.js'),MareForge:require('../forge-system.js'),MareBossDungeons:require('../boss-dungeon-system.js'),
  MareInventoryBatch:require('../inventory-batch.js'),MareItemArt:require('../item-art.js'),MareVisualCompleto:require('../visual-completo.js'),
  classes:{sword:{name:'Espadachim'}},slotNames:{akuma_no_mi:'AKUMA NO MI'},rarityNames:{rare:'Raro'},window:{},inventorySelection:{active:false},itemPower:()=>0,
  socialUI:{findItem:()=>({item:offered,qty:1})},MareTooltips:{attach:resolve=>{scope.resolve=resolve;}}};
 const section=(start,end)=>{
  const from=source.indexOf(start),to=source.indexOf(end,from);
  assert.ok(from>=0&&to>from,'game tooltip adapter must be present');
  return source.slice(from,to);
 };
 vm.runInNewContext(section('  function itemBase(','  function starterWeapon(')+
  section('  function tooltipItem(','  let backendFruitCatalog=')+
  section('  const gameTooltip=MareTooltips.attach(','  function statDeltaHtml('),scope);
 return {scope,resolve:dataset=>scope.resolve({dataset,matches:()=>false,hasAttribute:()=>false})};
}

test('received trade fruit uses base bonuses without inheriting the viewing character Tier',()=>{
 const {resolve}=socialTooltipFixture(),view=resolve({socialItem:'peer:offered-fruit'});
 assert.equal(view.item.tier,undefined);
 assert.equal(view.item.stats.healing_received_percent,.05);
 assert.equal(view.item.stats.max_hp_percent,.03);
 assert.equal(view.item.power,null);
 assert.doesNotMatch(tips.itemHTML(view.item),/Tier|\bLV\b/);
 assert.equal(view.equipped.tier,5,'the comparison keeps the viewer\'s own equipped Tier');
 assert.equal(view.equipped.stats.healing_received_percent,.06);
});

test('own trade and inventory fruit tooltips retain the character Tier and bonuses',()=>{
 const {scope,resolve}=socialTooltipFixture();
 for(const key of ['own:offered-fruit','eligible:offered-fruit']){
  const view=resolve({socialItem:key});
  assert.equal(view.item.tier,5);
  assert.equal(view.item.stats.healing_received_percent,.06);
  assert.match(tips.itemHTML(view.item),/Tier 5\/5/);
 }
 scope.currentPanel='inventory';
 const view=resolve({item:'offered-fruit'});
 assert.equal(view.item.tier,5);
 assert.equal(view.item.stats.healing_received_percent,.06);
});
test('fruit tooltips ignore legacy item level while showing an explicitly supplied character Tier',()=>{
 const item={name:'Supa Supa no Mi',slot:'akuma_no_mi',level:77,rank:'D',rarity:'uncommon',stats:{}};
 const trade=tips.itemHTML(item);assert.doesNotMatch(trade,/\bLV\b|nível|Tier/);assert.match(trade,/RANK D/);
 const owned=tips.itemHTML({...item,tier:3});assert.match(owned,/Tier 3\/5/);assert.doesNotMatch(owned,/\bLV\b|nível/);
 const weapon=tips.itemHTML({name:'Espada',slot:'weapon',gear:true,showLevel:true,level:77});assert.match(weapon,/LV 77/);
});
