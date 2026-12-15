'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('../inventory-batch.js');const ui=require('../utilities-ui.js');
function render(game,state,defs){
 const previous=global.document;global.document={activeElement:null};
 const body={innerHTML:'',scrollTop:0,contains:()=>false,querySelector:()=>null,querySelectorAll:()=>[]};
 try{ui.renderWarehouse(body,{game,ui:state,defs,icon:()=>'',name:i=>i.name||i.id,rarity:()=> 'rare',onTransfer(){}});return body.innerHTML;}finally{global.document=previous;}
}
const fruit=(id,qty)=>({id,def:0,name:'Kuku',type:'akuma_no_mi',fruitId:'akuma_kuku_kuku',rank:'E',qty,locked:false,level:1,plus:0});
const defs=[{type:'akuma_no_mi',fruitId:'akuma_kuku_kuku',rank:'E',rarity:'rare'},{name:'Espada'}];
test('warehouse renderer keeps all selected storage IDs through filtering and renders one batch withdrawal action',()=>{
 const state=ui.createState();state.warehouse.selected=['first','second'];state.warehouse.search='first';
 const html=render({inventory:[],warehouse:[{id:'first',def:1},{id:'second',def:1}]},state,defs);
 assert.deepEqual(state.warehouse.selected,['first','second']);assert.match(html,/Retirar 2 itens/);assert.match(html,/data-warehouse-select-page="warehouse"/);
 assert.doesNotMatch(html,/<button[^>]*data-warehouse-action="withdraw"[^>]*disabled/);
});
test('warehouse renderer checks capacity after compatible stacks merge, in either direction',()=>{
 const fill=Array.from({length:249},(_,i)=>({id:'gear-'+i,def:1}));
 const state=ui.createState();state.warehouse.selected=['stored-a','stored-b'];
 const html=render({inventory:[fruit('bag',2),...fill],warehouse:[fruit('stored-a',3),fruit('stored-b',4)]},state,defs);
 assert.doesNotMatch(html,/<button[^>]*data-warehouse-action="withdraw"[^>]*disabled/);
 const blocked=render({inventory:fill,warehouse:[{id:'stored-a',def:1},{id:'stored-b',def:1}]},state,defs);
 assert.match(blocked,/<button[^>]*data-warehouse-action="withdraw"[^>]*disabled/);
 const reserved=render({inventory:[fruit('bag',2),...fill],warehouse:[fruit('stored-a',3),fruit('stored-b',4)],reservedItemIds:['bag']},state,defs);
 assert.match(reserved,/<button[^>]*data-warehouse-action="withdraw"[^>]*disabled/,'a destination reservation must not look like available stack space');
});
