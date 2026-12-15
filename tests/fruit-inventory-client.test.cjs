'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const akuma=require('../akuma-system.js'),batch=require('../inventory-batch.js'),forge=require('../forge-system.js'),dungeons=require('../boss-dungeon-system.js');
const defs=require('../item-catalog.js').create({forge,prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma,hakiProgression:require('../haki-progression.js')}).items;
const source=fs.readFileSync(require.resolve('../game.js'),'utf8');
const equip=source.slice(source.indexOf('  async function equipItem('),source.indexOf('\n  let equipping=',source.indexOf('  async function equipItem(')));
const unequip=source.slice(source.indexOf('  async function unequip('),source.indexOf('\n  function sellItem(',source.indexOf('  async function unequip(')));
const clearExpansion=source.slice(source.indexOf('  function clearExpansion(){'),source.indexOf('\n  function expansionView()',source.indexOf('  function clearExpansion(){')));
const fruit=(id,qty=1)=>({id,qty,def:defs.findIndex(d=>d.fruitId==='akuma_kuku_kuku'),type:'akuma_no_mi',fruitId:'akuma_kuku_kuku',rank:'E',rarity:'common',level:1,plus:0,locked:false,obtainedAt:1});
function runtime(inventory,{equipped=null,failSave=false,online=false}={}){
 const game={characterId:'00000000-0000-4000-8000-000000000001',level:100,classId:'sword',inventory,warehouse:[],equipment:{akuma_no_mi:equipped},hp:23,gold:17};
 const box={game,itemDefs:defs,BAG_CAPACITY:250,MareAkuma:akuma,MareInventoryBatch:batch,MareForge:forge,MareBossDungeons:dungeons,
  MareVisualCompleto:{isVisual:()=>false,slot:'visual_completo'},MareUshi:require('../ushi-system.js'),MareWolf:require('../wolf-system.js'),MareRyu:require('../ryu-system.js'),MareRankCExpansion:require('../rank-c-expansion.js'),
  ONLINE_GAME:online?{}:null,akumaBackend:false,suppressSave:false,saveWriter:{owner:true},STORAGE_KEY:'test-save',session:{},selectedItem:null,forgeUI:{},forgeOutcome:null,
  itemBase:item=>defs[item.def],getDerived:()=>({maxHP:100}),crypto:{randomUUID:()=> '00000000-0000-4000-8000-000000000099'},writes:[],intents:[],
  localStorage:{setItem:(key,value)=>{if(failSave)throw Error('quota');box.writes.push(JSON.parse(value));}},
  saveGame:()=>{if(failSave==='throw')throw Error('quota');if(failSave)return false;box.writes.push(JSON.parse(JSON.stringify(box.game)));return true;},
  onlineItemCommand:async(action,payload)=>{box.intents.push({action,payload});return false;}};
 for(const name of ['toast','renderPanel','updateUI','syncFruitVfx','recordEquipmentChange','clearJiki','clearHoya','clearRankB','clearExpansion','cancelNekoAction','clearUshiState','clearWolfState','clearRyuState'])box[name]=()=>{};
 vm.runInNewContext(equip+'\n'+unequip+'\nglobalThis.equip=equipItem;globalThis.remove=unequip;',box);return box;
}
test('real client equip handler separates one fruit and persists both unique identities',async()=>{
 const box=runtime([fruit('pile',3)]);await box.equip('pile');
 assert.equal(box.game.inventory.length,1);assert.equal(box.game.inventory[0].id,'pile');assert.equal(box.game.inventory[0].qty,2);
 assert.equal(box.game.equipment.akuma_no_mi.qty,1);assert.notEqual(box.game.equipment.akuma_no_mi.id,'pile');
 assert.equal(box.writes.at(-1).inventory[0].qty,2);assert.equal(box.writes.at(-1).equipment.akuma_no_mi.qty,1);
});
test('real client unequip handler returns a fruit to an existing pile in a full bag',async()=>{
 const box=runtime([fruit('pile',2),...Array.from({length:249},(_,i)=>({id:'gear-'+i,def:0,level:1,plus:0,locked:false,obtainedAt:1}))],{equipped:fruit('equipped')});
 await box.remove('akuma_no_mi');assert.equal(box.game.equipment.akuma_no_mi,null);assert.equal(box.game.inventory.length,250);assert.equal(box.game.inventory[0].qty,3);
});
test('failed client persistence leaves fruit piles and equipped unit unchanged',async()=>{
 for(const operation of ['equip','remove']){
  const box=runtime([fruit('pile',3)],{equipped:operation==='remove'?fruit('equipped'):null,failSave:true}),before=structuredClone(box.game);
  await box[operation](operation==='equip'?'pile':'akuma_no_mi');assert.deepEqual(box.game,before);assert.equal(box.writes.length,0);
 }
});
test('online fruit handlers wait for authoritative equip and unequip instead of editing a local pile',async()=>{
 const box=runtime([fruit('pile',3)],{online:true}),before=structuredClone(box.game);await box.equip('pile');await box.remove('akuma_no_mi');
 assert.deepEqual(box.game,before);assert.equal(box.writes.length,0);assert.deepEqual(JSON.parse(JSON.stringify(box.intents)),[{action:'items.equip',payload:{itemId:'pile'}},{action:'items.unequip',payload:{slot:'akuma_no_mi'}}]);
});
function protectedBison(operation,failSave=false){
 const bisonId=require('../rank-c-expansion.js').rules.bison.id,def=defs.findIndex(d=>d.fruitId===bisonId);
 const equipped={...fruit('equipped'),def,fruitId:bisonId,rank:defs[def].rank,rarity:defs[def].rarity};
 const box=runtime([fruit('pile',3)],{equipped,failSave});
 Object.assign(box.game,{hp:72,bisonHPScale:1.2,zoanTransformed:true});
 Object.assign(box.session,{bisonShellUntil:Date.now()+30000,bisonAction:{phase:'guard'},expansionFruitId:bisonId,kobuRecipients:[],expansionShots:[],expansionFx:[],kobuFlags:[]});
 box.world={mobs:[]};
 // Known source and destination HP isolate the ratio; the production cleanup runs below.
 box.getDerived=(state=box.game)=>({maxHP:state.equipment.akuma_no_mi?.fruitId===bisonId&&box.session.bisonShellUntil>0?120:100});
 vm.runInNewContext(clearExpansion,box);
 box.change=()=>box[operation](operation==='equip'?'pile':'akuma_no_mi');return box;
}
for(const operation of ['equip','remove']){
 test('client '+operation+' ends Bison protection once and persists the same HP ratio',async()=>{
  const box=protectedBison(operation);await box.change();
  assert.equal(box.game.hp,60);assert.equal(box.writes.at(-1).hp,60);
  assert.equal(box.game.bisonHPScale,undefined);assert.equal(box.writes.at(-1).bisonHPScale,undefined);
  assert.equal(box.session.bisonShellUntil,0);assert.equal(box.session.bisonAction,null);
  assert.equal(box.session.expansionFruitId,null);
 });
 test('failed client '+operation+' preserves Bison HP, fruit identities and temporary protection',async()=>{
  for(const failure of [true,'throw']){
   const box=protectedBison(operation,failure),before=structuredClone({game:box.game,session:box.session,world:box.world});
   await box.change();assert.deepEqual({game:box.game,session:box.session,world:box.world},before);assert.equal(box.writes.length,0);
  }
 });
}
