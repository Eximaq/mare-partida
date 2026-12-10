'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const forge=require('../forge-system.js'),batch=require('../inventory-batch.js'),visual=require('../visual-completo.js');
const source=fs.readFileSync(path.join(__dirname,'../game.js'),'utf8');
const definitions=[
 {name:'Espada',slot:'weapon',type:'sword',rarity:'rare'},
 {name:'Peitoral',slot:'coat',rarity:'common'},
 {name:'Pérola',slot:'pearl',kind:'pearl',rarity:'rare'},
 {name:'Livro',kind:'haki-book',rarity:'rare'},
 visual.luffyDefinition,
 {name:'Fruta',slot:'akuma_no_mi',type:'akuma_no_mi',rarity:'rare'},
 {name:'Material',slot:'material',kind:'guardian-material',rarity:'rare'}
];
const item=(id,def,extra={})=>({id,def,level:10,plus:0,locked:false,...extra});
function fixture(){
 const game={inventory:[...Array.from({length:81},(_,i)=>item('common-'+i,1)),
   item('rare-a',0),item('rare-locked',0,{locked:true}),item('rare-reserved',0,{reserved:true}),
   item('rare-pearl',2),item('rare-book',3,{qty:12}),item('skin',4),item('fruit',5),item('material',6)],
   equipment:{weapon:item('equipped',0)},gold:100};
 const context=vm.createContext({game,itemDefs:definitions,inventorySelection:{active:true,ids:new Set(['rare-book'])},
   inventoryUI:{page:1,pageSize:10,rarity:'common',category:'consumables',query:'Livro'},
   MareForge:forge,MareVisualCompleto:visual,
   rarityNames:Object.fromEntries(Object.entries(forge.rarity).map(([key,value])=>[key,value.name])),
   itemRarity:entry=>entry.rarity||definitions[entry.def]?.rarity});
 const start=source.indexOf('  function selectInventoryBatch('),end=source.indexOf('  function batchButton(',start);
 if(start>=0&&end>start)vm.runInContext(source.slice(start,end),context);
 return {game,context,select(scope){assert.equal(typeof context.selectInventoryBatch,'function','bulk selection action is available');return context.selectInventoryBatch(scope);},ids(){return [...context.inventorySelection.ids];}};
}
test('rarity selection replaces hidden selections and includes equipment on every page regardless of the visible filters',()=>{
 const f=fixture(),before=JSON.stringify(f.game);
 f.select('rare');
 assert.deepEqual(f.ids(),['rare-a','rare-locked','rare-reserved']);
 assert.equal(JSON.stringify(f.game),before,'selecting never changes inventory, locks, equipped items or Berry');
 assert.equal(f.context.inventorySelection.active,true);
});
test('all equipment excludes fruit, pearls, consumables, materials and complete visuals, without repeated IDs',()=>{
 const f=fixture();f.select('equipment');f.select('equipment');
 assert.equal(f.ids().length,84);
 for(const id of ['rare-pearl','rare-book','skin','fruit','material','equipped'])assert.equal(f.context.inventorySelection.ids.has(id),false,id);
 f.select('rare');assert.deepEqual(f.ids(),['rare-a','rare-locked','rare-reserved']);
});
test('all items reaches the full bag while keeping cosmetics and equipped items outside the batch',()=>{
 const f=fixture();f.select('all');f.select('all');
 assert.equal(f.ids().length,88);
 for(const id of ['rare-pearl','rare-book','fruit','material','common-80'])assert.equal(f.context.inventorySelection.ids.has(id),true,id);
 assert.equal(f.context.inventorySelection.ids.has('skin'),false);
 assert.equal(f.context.inventorySelection.ids.has('equipped'),false);
 assert.equal(f.game.inventory.find(i=>i.id==='rare-book').qty,12);
});
test('every official rarity uses the item rarity, falls back to the definition, and an unknown rarity leaves selection intact',()=>{
 const f=fixture();
 f.game.inventory=Object.keys(forge.rarity).map((rarity,index)=>item('rank-'+index,1,{rarity}));
 for(const [index,rarity] of Object.keys(forge.rarity).entries()){
   f.select(rarity);assert.deepEqual(f.ids(),['rank-'+index]);
 }
 f.select('invalid');assert.deepEqual(f.ids(),['rank-5']);
 f.game.inventory=[item('fallback',0)];f.select('rare');assert.deepEqual(f.ids(),['fallback']);
 f.select('epic');assert.deepEqual(f.ids(),[]);
});
test('bulk selection retains the existing protection against selling locked or reserved equipment',()=>{
 const f=fixture();f.select('rare');
 assert.equal(batch.preview(f.game,f.ids(),definitions).error,'Item bloqueado');
 f.game.inventory=f.game.inventory.filter(i=>i.id!=='rare-locked');f.select('rare');
 assert.equal(batch.preview(f.game,f.ids(),definitions).error,'Item reservado');
 f.game.inventory=f.game.inventory.filter(i=>i.id!=='rare-reserved');f.select('rare');
 const result=batch.preview(f.game,f.ids(),definitions);
 assert.equal(result.error,'');assert.deepEqual(result.items,[{itemId:'rare-a',quantity:1,unitPrice:84}]);
});
