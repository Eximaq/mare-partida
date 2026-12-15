'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const vm=require('node:vm');
const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'../game.js'),'utf8');
const controls=require('../inventory-controls.js');
const fn=name=>source.match(new RegExp('  function '+name+'\\([^]*?\\n  }'))[0];

test('inventory grid ignores combat counters, balance and in-flight state but keeps item and permission changes',()=>{
  const game={inventory:Array.from({length:240},(_,i)=>({id:'i'+i,def:i,qty:1})),equipment:{},gold:0,stats:{damage:0,kills:0}};
  const client={data:{online:{state:{version:1}}},available:true,controlled:true,pending:null,busy:false};
  const ctx=vm.createContext({MareInventoryControls:controls,game,ONLINE_GAME:client,currentPanel:'inventory',
    forgeUI:{tab:'upgrade'},inventoryProjection:null,inventoryViewPanel:null,inventoryViewKey:null,selectedItem:'i0',getDerived:()=>({maxHP:10,maxEnergy:10})});
  vm.runInContext(fn('currentInventoryStamp'),ctx);
  const stamp=()=>vm.runInContext('currentInventoryStamp()',ctx);
  function snapshot(){client.data={...client.data};return stamp();}
  const original=stamp();
  for(let i=0;i<40;i++){
    game.stats.damage++;game.stats.kills++;game.gold++;
    assert.equal(snapshot()===original,true,'unrelated reward changed the bag');
    client.busy=true;client.pending={};assert.equal(stamp()===original,true);
    client.busy=false;client.pending=null;assert.equal(stamp()===original,true);
  }
  for(const edit of [()=>game.inventory[239].qty++,()=>game.inventory[0].locked=true,
      ()=>game.equipment.weapon=game.inventory.pop(),()=>game.materials=5,()=>game.level=4,
      ()=>client.controlled=false,()=>client.available=false]){
    const before=stamp();edit();assert.equal(snapshot()!==before,true);
  }
  ctx.currentPanel='forge';
  const forge=stamp();game.gold++;assert.equal(snapshot()!==forge,true,'forge needs prices');
  const idle=stamp();client.busy=true;assert.equal(stamp(),idle,'background commands preserve the forge controls');
  ctx.currentPanel='inventory';client.busy=false;ctx.selectedItem='virtual-potion';
  game.hp=7;const low=stamp();game.hp=10;assert.equal(stamp()===low,true);
});

test('synchronization updates the existing controls without enabling blocked actions',()=>{
  const client={data:{online:{cosmetics:{}}},pending:null,busy:false,controlled:true};
  const game={hp:8,energy:10},potion={dataset:{invUsePotion:'health'}},cosmetic={},reset={dataset:{usePointReset:'a'}};
  const panel={querySelector:s=>({'[data-inv-use-potion]':potion,'[data-inv-cosmetic-action]':cosmetic,'[data-use-point-reset]':reset})[s]};
  const ctx=vm.createContext({ONLINE_GAME:client,game,$:()=>panel,getDerived:()=>({maxHP:10,maxEnergy:10}),
    pointResetStatus:()=>({ok:!client.busy&&!client.pending})});
  const run=()=>vm.runInContext(fn('syncInventoryActions')+'\n'+fn('cosmeticActionAvailable')+';syncInventoryActions()',ctx);
  client.busy=true;run();assert.equal(cosmetic.disabled,true);assert.equal(reset.disabled,true);assert.equal(potion.disabled,false);
  client.busy=false;client.pending={};game.hp=10;run();assert.equal(cosmetic.disabled,true);assert.equal(potion.disabled,true);
  client.pending=null;run();assert.equal(cosmetic.disabled,false);assert.equal(reset.disabled,false);
  client.controlled=false;run();assert.equal(cosmetic.disabled,true);
});

test('repeating the same HUD text preserves its text node',()=>{
  let writes=0,value='12';
  const node={get textContent(){return value},set textContent(v){writes++;value=v}};
  const ctx=vm.createContext({node});
  vm.runInContext(fn('setHudText')+';setHudText(node,12);setHudText(node,13);setHudText(node,"13")',ctx);
  assert.equal(value,'13');assert.equal(writes,1);
});

test('only the covered map yields time, closing inventory or entering PvP resumes immediately',()=>{
  let paints=0,now=0,hidden=false,pvp=false;
  const ctx=vm.createContext({performance:{now:()=>now},game:{},currentPanel:'inventory',scene:'lobby',
    isOnlinePvpCombat:()=>pvp,inventoryPaintAfter:0,inventoryYieldFrame:false,presentWorld:skip=>{if(!skip)paints++;},
    $:()=>({classList:{contains:()=>hidden}})});
  vm.runInContext(fn('presentGameWorld'),ctx);
  const frame=()=>vm.runInContext('presentGameWorld()',ctx);
  frame();now=16;frame();assert.equal(paints,1);
  now=90;frame();assert.equal(paints,2);
  now=205;frame();assert.equal(paints,2,'expensive drawing still leaves one frame for input');
  now=325;frame();assert.equal(paints,3);
  ctx.currentPanel=null;frame();assert.equal(paints,4);
  ctx.currentPanel='inventory';frame();assert.equal(paints,5);
  pvp=true;frame();assert.equal(paints,6);
  pvp=false;ctx.scene='battlefield';frame();frame();assert.equal(paints,8);
  ctx.scene='hunt';hidden=true;frame();frame();assert.equal(paints,10);
});

test('covered HUD keeps offline comparisons and achievements live, and never throttles PvP',()=>{
  let now=0,updates=0,comparisons=0,achievements=0,pvp=false;
  const ctx=vm.createContext({game:{},ONLINE_GAME:null,scene:'hunt',inventoryHudAfter:0,
    performance:{now:()=>now},isOnlinePvpCombat:()=>pvp,$:()=>({classList:{contains:()=>false}}),
    refreshInventoryComparison:()=>comparisons++,observeAchievements:()=>{achievements++;return ctx.game},
    updateUI:()=>updates++});
  const refresh=()=>vm.runInContext(fn('refreshCoveredHUD')+';refreshCoveredHUD()',ctx);
  refresh();now=300;refresh();now=600;refresh();
  assert.equal(updates,1);assert.equal(comparisons,2);assert.equal(achievements,2);
  ctx.ONLINE_GAME={};now=900;refresh();assert.equal(comparisons,2);
  now=1000;refresh();assert.equal(updates,2);
  pvp=true;now=1010;refresh();assert.equal(updates,3);
});
