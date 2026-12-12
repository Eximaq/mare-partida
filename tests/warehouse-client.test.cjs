'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const warehousePath=path.join(__dirname,'../warehouse-system.js');
const warehouse=()=>{assert(fs.existsSync(warehousePath),'warehouse transfers must be available');return require(warehousePath);};
const {validIntent}=require('../apps/account-client/game-session.js');
const {project}=require('../apps/account-client/game-ui.js');
const source=fs.readFileSync(path.join(__dirname,'../game.js'),'utf8');
const owner='00000000-0000-4000-8000-000000000001';
const item=(id,extra={})=>({id,def:8,level:70,plus:9,locked:true,rarity:'epic',potential:91,sockets:['pearl_vit_1'],socketBindings:[owner],binding:'character',boundToCharacter:owner,durability:64,origin:'Masmorra',generation:{family:'emperor'},...extra});
const fillers=(count,prefix)=>Array.from({length:count},(_,n)=>item(prefix+n));
const seed=()=>({characterId:owner,gold:123,hp:45,equipment:{weapon:item('equipped')},inventory:[item('bag')],warehouse:[]});

test('legacy save migration creates empty warehouse without truncating or regranting items',()=>{
  const W=warehouse(),legacy=seed();delete legacy.warehouse;const before=structuredClone(legacy);
  const migrated=W.migrate(legacy);
  assert.deepEqual(migrated.warehouse,[]);assert.deepEqual(migrated.inventory,legacy.inventory);assert.deepEqual(legacy,before);
  assert.deepEqual(W.migrate(JSON.parse(JSON.stringify(migrated))),migrated);
  const existing={...legacy,warehouse:fillers(301,'existing')};
  assert.deepEqual(W.migrate(existing).warehouse,existing.warehouse,'migration must never delete saved items above the new limit');
});

test('deposit, reload and withdraw preserve the whole item and never replay the same transfer',()=>{
  const W=warehouse(),state=seed(),before=structuredClone(state);let saved;
  const stored=W.transfer(state,'deposit','bag',{commit:next=>{saved=JSON.stringify(next);}});
  assert.equal(stored.ok,true);assert.deepEqual(state,before);assert.deepEqual(stored.state.inventory,[]);
  assert.deepEqual(stored.state.warehouse,[before.inventory[0]]);assert.equal(stored.state.gold,123);assert.equal(stored.state.hp,45);
  assert.equal(W.transfer(stored.state,'deposit','bag').ok,false);
  const retrieved=W.transfer(W.migrate(JSON.parse(saved)),'withdraw','bag');
  assert.equal(retrieved.ok,true);assert.deepEqual(retrieved.state.inventory,before.inventory);assert.deepEqual(retrieved.state.warehouse,[]);
  assert.deepEqual(retrieved.state.equipment,before.equipment);
  assert.equal(W.transfer(retrieved.state,'withdraw','bag').ok,false);
});

test('warehouse accepts its 300th slot and rejects the 301st without consuming a source stack',()=>{
  const W=warehouse(),state=seed();state.inventory=[item('stack',{def:258,qty:99999}),item('next')];state.warehouse=fillers(299,'stored');
  const stored=W.transfer(state,'deposit','stack');assert.equal(stored.ok,true);
  assert.equal(stored.state.warehouse.length,300);assert.deepEqual(stored.state.warehouse.find(i=>i.id==='stack'),state.inventory[0]);
  const before=JSON.stringify(stored.state);const full=W.transfer(stored.state,'deposit','next');
  assert.equal(full.ok,false);assert.equal(full.error,'warehouse_full');assert.equal(JSON.stringify(stored.state),before);
});

test('withdrawal fills the 250th inventory slot and preserves storage when the bag is full',()=>{
  const W=warehouse(),state=seed();state.inventory=fillers(249,'bag');state.warehouse=[item('stored'),item('next')];
  const result=W.transfer(state,'withdraw','stored');assert.equal(result.ok,true);assert.equal(result.state.inventory.length,250);
  const before=JSON.stringify(result.state);const full=W.transfer(result.state,'withdraw','next');
  assert.equal(full.ok,false);assert.equal(full.error,'inventory_full');assert.equal(JSON.stringify(result.state),before);
});

test('equipped, reserved, foreign and ambiguous item identities cannot transfer',()=>{
  const W=warehouse();
  for(const [state,direction,id] of [
    [seed(),'deposit','equipped'],
    [{...seed(),inventory:[item('bag',{reserved:true})]},'deposit','bag'],
    [{...seed(),inventory:[item('bag',{boundToCharacter:'other'})]},'deposit','bag'],
    [{...seed(),warehouse:[item('bag')]},'deposit','bag'],
    [{...seed(),inventory:[item('bag'),item('bag')]},'deposit','bag'],
    [seed(),'deposit','missing'],
    [seed(),'invalid','bag'],
  ]){
    const before=structuredClone(state);let commits=0;
    assert.equal(W.transfer(state,direction,id,{commit:()=>commits++}).ok,false);
    assert.deepEqual(state,before);assert.equal(commits,0);
  }
});

test('persistence failure leaves both containers unchanged',()=>{
  const W=warehouse();
  for(const commit of [()=>{throw Error('quota');},()=>false]){
    const state=seed(),before=structuredClone(state),result=W.transfer(state,'deposit','bag',{commit});
    assert.equal(result.ok,false);assert.equal(result.error,'warehouse_save_failed');assert.deepEqual(state,before);
  }
});

test('batch deposit moves every selected instance together and preserves the exact items after reload',()=>{
  const W=warehouse(),state=seed();state.inventory.push(item('stack',{def:258,qty:42}),item('leave'));
  const before=structuredClone(state);let saved,commits=0;
  const result=W.transfer(state,'deposit',['bag','stack'],{commit:next=>{commits++;saved=JSON.stringify(next);}});
  assert.equal(result.ok,true);assert.equal(commits,1);assert.deepEqual(state,before);
  assert.deepEqual(result.state.inventory,[before.inventory[2]]);
  assert.deepEqual(result.state.warehouse,before.inventory.slice(0,2));
  assert.deepEqual(W.migrate(JSON.parse(saved)),result.state);
  assert.equal(W.transfer(result.state,'deposit',['bag','stack']).ok,false);
});

test('batch deposit is atomic when capacity, any selected item or saving prevents the transfer',()=>{
  const W=warehouse();
  for(const [change,ids,error] of [
    [state=>{state.warehouse=fillers(299,'stored');},['bag','second'],'warehouse_full'],
    [()=>{},['bag','missing'],'item_not_found'],
    [()=>{},['bag','equipped'],'item_equipped'],
    [state=>{state.inventory[1].reserved=true;},['bag','second'],'trade_item_reserved'],
    [state=>{state.inventory[1].boundToCharacter='other';},['bag','second'],'item_bound'],
    [()=>{},['bag','bag'],'warehouse_duplicate_item'],
    [()=>{},[],'invalid_command'],
  ]){
    const state=seed();state.inventory.push(item('second'));change(state);const before=structuredClone(state);let commits=0;
    const result=W.transfer(state,'deposit',ids,{commit:()=>commits++});
    assert.equal(result.error,error);assert.deepEqual(state,before);assert.equal(commits,0);
  }
  for(const commit of [()=>false,()=>{throw Error('quota');}]){
    const state=seed();state.inventory.push(item('second'));const before=structuredClone(state);
    const result=W.transfer(state,'deposit',['bag','second'],{commit});
    assert.equal(result.error,'warehouse_save_failed');assert.deepEqual(state,before);
  }
});

test('warehouse batch intent accepts unique IDs without client supplied quantities or item data',()=>{
  assert.equal(validIntent('items.store',{itemIds:['one','two']}),true);
  assert.equal(validIntent('items.store',{itemIds:Array.from({length:250},(_,n)=>'item-'+n)}),true);
  for(const payload of [{itemIds:[]},{itemIds:['one','one']},{itemIds:['']},{itemIds:['one'],itemId:'one'},
    {itemIds:['one'],quantity:2},{itemIds:['one'],capacity:999},{itemIds:Array.from({length:251},(_,n)=>'item-'+n)}]){
    assert.equal(validIntent('items.store',payload),false);
  }
});

test('warehouse intents accept owned item IDs only and reject forged quantities and contents',()=>{
  for(const action of ['items.store','items.withdraw']){
    assert.equal(validIntent(action,{itemId:'owned-item'}),true);
    for(const payload of [{},{itemId:''},{itemId:'x',quantity:1},{itemId:'x',ownerId:'other'},{itemId:'x',item:item('x')},{itemId:'x',capacity:999}])assert.equal(validIntent(action,payload),false);
  }
  const ids=Array.from({length:250},(_,n)=>'bag-'+n);
  assert.equal(validIntent('items.lock-batch',{itemIds:ids,locked:true}),true);
  assert.equal(validIntent('items.lock-batch',{itemIds:[...ids,'overflow'],locked:true}),false);
  const items=ids.map(itemId=>({itemId,quantity:1,unitPrice:21}));
  assert.equal(validIntent('items.sell-batch',{items}),true);assert.equal(validIntent('items.sell-batch',{items:[...items,{itemId:'overflow',quantity:1,unitPrice:21}]}),false);
  assert.equal(validIntent('forge.execute',{operation:{type:'dismantle',itemIds:ids,expectedSeq:0}}),true);
  assert.equal(validIntent('forge.execute',{operation:{type:'dismantle',itemIds:[...ids,'overflow'],expectedSeq:0}}),false);
  assert.equal(validIntent('items.open-box',{itemId:'boxes',quantity:250}),true);
  assert.equal(validIntent('items.open-box',{itemId:'boxes',quantity:251}),false);
});

test('online projection preserves warehouse across world frames and isolates another character and old snapshots',()=>{
  const data={character:{id:owner,name:'Nauta',classId:'sword',factionId:'pirate'},online:{state:{level:1,gold:'1'},progression:{xpIntoLevel:'0'},attributes:{allocated:{},available:0},combat:{},combatPreview:{maxHp:60},originalInventory:{inventory:[],warehouse:[item('stored')],equipment:{},potions:0,materials:0}}};
  const base={stats:{},equipment:{},warehouse:[item('local')]};
  const initial=project(base,data);assert.deepEqual(initial.warehouse,[item('stored')]);
  initial.warehouse[0].plus=10;assert.equal(data.online.originalInventory.warehouse[0].plus,9);
  const nextFrame={...data,online:{...data.online}};
  assert.strictEqual(project(initial,nextFrame,data).warehouse,initial.warehouse,'unchanged inventory frame keeps the same projected warehouse');
  const oldSnapshot=structuredClone(data);delete oldSnapshot.online.originalInventory.warehouse;
  assert.deepEqual(project(initial,oldSnapshot,data).warehouse,[],'old receipts cannot retain a prior character warehouse');
  const noInventory={...oldSnapshot,online:{...oldSnapshot.online,originalInventory:null}};
  assert.deepEqual(project(initial,noInventory,data).warehouse,[]);
});

test('online warehouse handler submits an intent and never moves items before confirmation',async()=>{
  const start=source.indexOf('  async function transferWarehouseItem('),end=source.indexOf('\n  function ',start+3);
  assert(start>=0,'game must wire warehouse transfers to the authoritative command');
  const state=seed(),before=structuredClone(state),calls=[];
  const box={game:state,warehouseTransferBusy:false,ONLINE_GAME:{available:true,controlled:true,busy:false,pending:null,data:{online:{originalInventory:{warehouse:[]}}}},onlineItemCommand:async(action,payload)=>{calls.push([action,payload]);return false;},renderPanel(){},currentPanel:'warehouse',toast(){},updateUI(){}};
  vm.runInNewContext(source.slice(start,end)+';globalThis.transfer=transferWarehouseItem;',box);
  assert.equal(await box.transfer('deposit','bag'),false);assert.deepEqual(state,before);assert.equal(box.warehouseTransferBusy,false);
  assert.equal(calls.length,1);assert.equal(calls[0][0],'items.store');assert.equal(calls[0][1].itemId,'bag');
  assert.equal(await box.transfer('deposit',['bag','second']),false);assert.deepEqual(state,before);
  assert.equal(calls.length,2);assert.equal(calls[1][0],'items.store');assert.deepEqual(Array.from(calls[1][1].itemIds),['bag','second']);
  box.ONLINE_GAME.pending={requestId:'waiting'};
  assert.equal(await box.transfer('deposit','bag'),false);assert.equal(calls.length,2);
});

test('unequipping a visual can use inventory slots 121 through 250 but cannot overflow',()=>{
  const F=require('../forge-system.js'),V=require('../visual-completo.js');
  const catalog=require('../item-catalog.js').create({forge:F,prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:require('../akuma-system.js'),hakiProgression:require('../haki-progression.js')});
  const visual=item('visual',{def:catalog.items.findIndex(d=>d.id==='visual_completo_zoro')});
  const state={...seed(),classId:'sword',inventory:fillers(249,'bag'),equipment:{visual_completo:visual}};
  const result=V.unequip(state,catalog.items);assert.equal(result.ok,true);assert.equal(result.state.inventory.length,250);
  assert.equal(V.unequip({...state,inventory:fillers(250,'full')},catalog.items).ok,false);
});

test('Donquixote potion purchase works from Utilities outside the port and persists before spending',async()=>{
  const start=source.indexOf('  async function purchasePotion('),end=source.indexOf('  function potionDescription(',start);
  const catalog=require('../item-catalog.js');let saved;
  const box={game:{gold:230,potions:0},merchantPurchaseBusy:false,nearMerchant:()=>false,potions:catalog.potions,potionRules:catalog.potionRules,ONLINE_GAME:null,suppressSave:false,saveWriter:{owner:true},observeAchievements:s=>s,localStorage:{setItem:(_key,value)=>{saved=value;}},STORAGE_KEY:'test',toast(){},potionReceipt(){},updateUI(){},renderPanel(){},currentPanel:'shop'};
  vm.runInNewContext(source.slice(start,end)+';globalThis.buy=purchasePotion;',box);
  assert.equal(await box.buy('health',2),true);assert.equal(box.game.gold,30);assert.equal(box.game.potions,2);
  assert.equal(JSON.parse(saved).gold,30);
  box.game.gold=100;box.localStorage.setItem=()=>{throw Error('quota');};
  assert.equal(await box.buy('health',1),false);assert.equal(box.game.gold,100);assert.equal(box.game.potions,2);
});
