'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const F=require('../forge-system.js'),B=require('../inventory-batch.js');
require('../item-art.js');
const UI=require('../forge-ui.js');
const Utilities=require('../utilities-ui.js'),Warehouse=require('../warehouse-system.js');
const A=require('../akuma-system.js');
const defs=require('../item-catalog.js').create({forge:F,prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:A,hakiProgression:require('../haki-progression.js')}).items;
const source=fs.readFileSync(require.resolve('../game.js'),'utf8');
const pearl=(id,qty,extra={})=>({id,def:defs.findIndex(d=>d.pearlId==='pearl_for_1'),pearlId:'pearl_for_1',qty,level:1,plus:0,locked:false,rarity:'common',origin:'Teste',...extra});
function context(inventory){
 const game={characterId:'captain',classId:'sword',inventory,equipment:{},gold:1000000,materials:0,forgeSeq:1};
 const forgeUI={tab:'fusion',fusionMode:'pearls',pearlFusionIds:Array(5).fill(null),fusionIds:Array(6).fill(null),dismantleIds:[],filters:{},pearlFilters:{}};
 const sandbox={game,forgeUI,currentPanel:'forge',itemDefs:defs,MareForge:F,MareInventoryBatch:B,MareForgeUI:UI,forgeOutcome:null,renderPanel(){}};
 const start=source.indexOf('  function fusionInventoryStamp('),end=source.indexOf("  let forgeViewportKey=",start);
 assert.ok(start>=0&&end>start);
 vm.runInNewContext(source.slice(start,end),sandbox);
 return sandbox;
}
test('real fusion selector fills five unit slots from a three-unit and two-unit stack without consuming them',()=>{
 const c=context([pearl('three',3),pearl('two',2)]);
 for(let n=0;n<5;n++)assert.equal(c.addFusionMaterial('pearl_for_1'),true,'unit '+(n+1));
 assert.deepEqual(Array.from(c.forgeUI.pearlFusionIds),['three','three','three','two','two']);
 assert.equal(c.addFusionMaterial('pearl_for_1'),false);
 assert.deepEqual(c.game.inventory.map(B.quantity),[3,2]);
});
test('fusion selector excludes reserved, locked and foreign-owner stacks and notices quantity updates',()=>{
 const c=context([pearl('reserved',9),pearl('locked',8,{locked:true}),pearl('foreign',7,{binding:'character',boundToCharacter:'other'}),pearl('free',2)]);
 c.game.reservedItemIds=['reserved'];
 assert.equal(c.addFusionMaterial('pearl_for_1'),true);
 assert.equal(c.forgeUI.pearlFusionIds[0],'free');
 assert.equal(c.addFusionMaterial('pearl_for_1'),true);
 assert.equal(c.addFusionMaterial('pearl_for_1'),false);
 const stamp=c.fusionInventoryStamp();c.game.inventory.at(-1).qty=3;
 assert.notEqual(c.fusionInventoryStamp(),stamp);
 assert.equal(c.addFusionMaterial('pearl_for_1'),true);
});
test('pearl presentation counts units in merged stacks, separately from selected and locked units',()=>{
 const c=context([pearl('free',3),pearl('locked',7,{locked:true})]);
 c.forgeUI.pearlFusionIds=['free','free',null,null,null];
 const html=UI.render({game:c.game,defs,item:null,ui:c.forgeUI,result:null,derive:()=>({}),icon:()=>'',escapeHTML:String,fmt:String});
 assert.match(html,/10 pérolas/);
 assert.match(html,/1 livres · 2 nos slots/);
 assert.match(html,/7 bloqueadas/);
});
test('pearl inventory detail reports every unit instead of a fixed quantity of one',()=>{
 const start=source.indexOf('  function pearlInventoryDetail('),end=source.indexOf('  // INVENTÁRIO',start);
 const c={item:pearl('stock',6),itemDefs:defs,MareForge:F,MareInventoryBatch:B,MareBossDungeons:{bound:()=>false},itemIcon:()=>'',escapeHTML:String,rarityNames:{common:'Comum'}};
 const html=vm.runInNewContext(source.slice(start,end)+'\npearlInventoryDetail(item)',c);
 assert.match(html,/Quantidade: 6/);
});
test('real forge refresh retains repeated units, prunes only unavailable excess and removes one clicked slot',()=>{
 const c=context([pearl('free',3)]);c.forgeUI.pearlFusionIds=['free','free','free',null,null];
 Object.assign(c,{forgeTarget:()=>null,forgeViewportKey:'',ONLINE_GAME:null,getDerived:()=>({}),itemIcon:()=>'',escapeHTML:String,fmt:String,body:{innerHTML:''}});
 const start=source.indexOf('  function renderForge('),end=source.indexOf('  let forgeOperationBusy=',start);
 vm.runInNewContext(source.slice(start,end)+'\nrenderForge(body);',c);
 assert.deepEqual(Array.from(c.forgeUI.pearlFusionIds),['free','free','free',null,null]);
 const remove=source.split('\n').find(line=>line.includes("b=e.target.closest('[data-fusion-slot-index]')"));
 c.event={target:{closest:()=>({dataset:{fusionSlotIndex:'1'}})}};
 vm.runInNewContext('(function(e){let b;'+remove+'})(event);',c);
 assert.deepEqual(Array.from(c.forgeUI.pearlFusionIds),['free',null,'free',null,null]);
 c.game.inventory[0].qty=1;c.renderForge(c.body);
 assert.deepEqual(Array.from(c.forgeUI.pearlFusionIds),['free',null,null,null,null]);
});
test('warehouse permits a full destination when the complete selected stack fits existing stock',()=>{
 const def=defs.findIndex(d=>d.kind==='xp-boost'),base={def,level:1,plus:0,locked:false,rarity:defs[def].rarity};
 const game={inventory:[{...base,id:'incoming',qty:3,origin:'Missão'}],warehouse:[{...base,id:'stored',qty:2,origin:'Compra'},...Array.from({length:299},(_,n)=>({id:'gear-'+n,def:0}))],equipment:{}};
 const before=JSON.stringify(game),ui=Utilities.createState();ui.inventory.selected=['incoming'];
 assert.equal(Warehouse.transfer(game,'deposit',['incoming'],{defs}).ok,true,'The actual transfer fits through compaction');
 const body={innerHTML:'',scrollTop:0,contains:()=>false,querySelector:()=>null,querySelectorAll:()=>[]};
 const previous=globalThis.document;globalThis.document={activeElement:null};
 try{Utilities.renderWarehouse(body,{game,ui,defs,icon:()=>'',name:i=>defs[i.def].name,rarity:i=>i.rarity,onTransfer(){}});}
 finally{globalThis.document=previous;}
 const button=body.innerHTML.match(/<button[^>]*data-warehouse-action="deposit"[^>]*>/)?.[0];
 assert.ok(button);assert.equal(button.includes('disabled'),false);
 assert.match(body.innerHTML,/3 unidades/);
 assert.equal(JSON.stringify(game),before,'Rendering and capacity prediction never alter stock');
});
