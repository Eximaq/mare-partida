'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const N=require('../acquisition-notices.js');
require('../inventory-batch.js');
const F=require('../forge-system.js'),A=require('../akuma-system.js');
const defs=require('../item-catalog.js').create({forge:F,prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:A,hakiProgression:require('../haki-progression.js')}).items;
const boostDef=defs.findIndex(d=>d.kind==='xp-boost');
const boost=(id,qty,origin)=>({id,def:boostDef,qty,origin,level:1,plus:0,locked:false,rarity:defs[boostDef].rarity});
const pearl=(id,qty,level)=>({id,def:defs.findIndex(d=>d.pearlId==='pearl_for_'+level),pearlId:'pearl_for_'+level,qty,level:1,plus:0,locked:false,rarity:F.pearlById['pearl_for_'+level].rarity});
test('a confirmed gain added to an existing stack announces only new units, ignoring provenance',()=>{
 const before=[boost('a',2,'Missão'),boost('b',3,'Compra')],after=[boost('a',8,'Origens variadas')];
 const snapshot=JSON.stringify([before,after]);
 assert.equal(typeof N.inventoryGains,'function');
 const gains=N.inventoryGains(before,after,defs);
 assert.deepEqual(gains.map(g=>({id:g.item.id,quantity:g.quantity})),[{id:'a',quantity:3}]);
 assert.equal(JSON.stringify([before,after]),snapshot);
});
test('repacking existing stock is never an acquisition receipt',()=>{
 const before=[boost('a',2,'Missão'),boost('b',3,'Compra')],after=[boost('b',5,'Origens variadas')];
 assert.deepEqual(N.inventoryGains(before,after,defs),[]);
});
test('fusion into an already owned pearl type reveals only the resulting unit',()=>{
 const before=[pearl('materials',7,1),pearl('result',4,2)];
 const after=[pearl('materials',2,1),pearl('result',5,2)];
 assert.deepEqual(N.inventoryGains(before,after,defs).map(g=>({id:g.item.id,quantity:g.quantity})),[{id:'result',quantity:1}]);
});
test('overflow across two stacks is counted once and unique equipment stays distinct',()=>{
 const before=[boost('a',99998,'Compra')],gear={id:'new-gear',def:0,level:1,plus:0,locked:false,rarity:'common'};
 const after=[boost('a',99999,'Compra'),boost('overflow',1,'Missão'),gear];
 assert.deepEqual(N.inventoryGains(before,after,defs).map(g=>({id:g.item.id,quantity:g.quantity})),[{id:'a',quantity:2},{id:'new-gear',quantity:1}]);
});
test('the real confirmed box command emits the increase in an existing pearl stack',async()=>{
 const source=fs.readFileSync(require.resolve('../game.js'),'utf8'),notices=[],errors=[];
 const before={state:{version:7,gold:'10000'},originalInventory:{inventory:[pearl('existing',4,1)]}};
 const after={state:{version:8,gold:'10000'},originalInventory:{inventory:[pearl('existing',7,1)]}};
 const online={data:{online:before,character:{id:'captain'}},async command(){this.data.online=after;}};
 const c={ONLINE_GAME:online,MareAcquisitionNotices:N,itemDefs:defs,structuredClone,syncOnlineGame(){},renderPanel(){},rewardNotice:n=>notices.push(n),onlineUI:{error:e=>errors.push(e)}};
 const a=source.indexOf('  async function onlineItemCommand('),b=source.indexOf('  let onlineBattleSeq=',a);
 const x=source.indexOf('  function noticeBoxLoot('),y=source.indexOf('  function stackQuantityField(',x);
 const result=await vm.runInNewContext(source.slice(x,y)+source.slice(a,b)+"\nonlineItemCommand('items.open-box',{itemId:'box',quantity:3});",c);
 assert.equal(result,true);assert.deepEqual(errors,[]);
 assert.equal(notices.length,1);assert.equal(notices[0].quantity,3);assert.equal(notices[0].item.id,'existing');
});
