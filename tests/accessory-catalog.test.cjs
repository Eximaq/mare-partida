'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const fs=require('node:fs');
const path=require('node:path');
const forge=require('../forge-system.js');
const rewards=require('../reward-items.js');
const dungeons=require('../boss-dungeon-system.js');
const art=require('../item-art.js');
const catalog=require('../item-catalog.js').create({forge,prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:require('../akuma-system.js'),hakiProgression:require('../haki-progression.js')});
const defs=catalog.items;
const seed=n=>()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
const stream=values=>{let index=0;return()=>values[index++]??.5;};
const make=(def,potential=50,n=3)=>forge.generateItem({id:'accessory-'+def,def,level:50,rarity:defs[def].rarity,plus:0,locked:false},defs,seed(n),{potential,source:'accessory-test'});
const signatureStats=['dexterity','crit','energy','vitality','strength','hp','spirit','intelligence','energy','energy','crit','dexterity','hp','vitality','energy','spirit','intelligence','hp','vitality','strength','energy','dexterity','crit','spirit','energy','intelligence','spirit','vitality','strength','hp'];

test('new accessory trios append after all 276 saved identities with three class profiles per regular rarity and one supreme per slot',()=>{
  assert.equal(createHash('sha256').update(JSON.stringify(defs.slice(0,276))).digest('hex'),'97cd4b68b664e1161d68bc851168fda9caa993e85d0d2ff0e7e6b08b61173cbb');
  const added=defs.slice(276);
  assert.equal(added.length,30);
  assert.equal(new Set(added.map(def=>def.id)).size,30);
  for(const [slot,total] of [['necklace',11],['ring',12],['charm',12]]){
    const all=defs.filter(def=>def.slot===slot);
    assert.equal(all.length,total);
    assert.equal(all.filter(def=>def.rarity==='supreme').length,1);
    assert.deepEqual(added.filter(def=>def.slot===slot).map(def=>def.rarity),['rare','rare','rare','epic','epic','epic','legendary','legendary','legendary','supreme']);
  }
  assert.deepEqual(added.filter((_,i)=>i%3===0).map(def=>def.recommendedClass),['rogue','brawler','strategist','gunner','cyborg','healer','sword','rogue','strategist','brawler']);
  for(const def of added){assert.equal(def.fixedRarity,true);assert.equal(def.requiredClass,undefined);assert.equal(def.kind,undefined);}
});

test('each generated accessory has its own guaranteed main extra, a full rarity budget and flexible remaining extras',()=>{
  assert.equal(defs.slice(276).length,30);
  for(let id=276;id<=305;id++)for(const potential of [0,50,100])for(const n of [1,17,99]){
    const item=make(id,potential,n),def=defs[id];
    assert.equal(item.extras[0].stat,signatureStats[id-276],def.name);
    assert(item.extras[0].value>0,def.name);
    assert.equal(item.extras.length,forge.rarity[def.rarity].extras);
    assert.equal(new Set(item.extras.map(extra=>extra.stat)).size,item.extras.length);
    assert(item.extras.every(extra=>def.extraPool.includes(extra.stat)));
    assert.equal(item.extras.reduce((sum,extra)=>sum+extra.points,0),item.generation.extraBudget);
    const state={inventory:[item],equipment:{},forgeSeq:0};
    const once=forge.migrate(state,defs);
    assert.deepEqual(forge.migrate(once,defs),once);
    assert.deepEqual(once.inventory[0].extras,item.extras);
  }
});

test('accessory full reforging keeps its profile while individual reforging remains an intentional customization',()=>{
  assert.equal(defs.slice(276).length,30);
  for(const id of [276,285,294,303]){
    const item=make(id),state={inventory:[item],equipment:{},classId:defs[id].recommendedClass,gold:1e9,materials:1e6,forgeSeq:0};
    const snapshot=JSON.stringify(state);
    const all=forge.execute(state,{type:'reforge',itemId:item.id,expectedSeq:0},defs,seed(7));
    assert(all.ok,all.message);
    assert.equal(all.state.inventory[0].extras[0].stat,signatureStats[id-276]);
    assert.equal(all.state.inventory[0].potential,50);
    const single=forge.execute(state,{type:'reforgeLine',itemId:item.id,line:0,expectedSeq:0},defs,seed(9));
    assert(single.ok,single.message);
    assert.equal(single.state.inventory[0].extras.length,item.extras.length);
    assert.equal(single.state.inventory[0].extras.reduce((sum,extra)=>sum+extra.points,0),item.generation.extraBudget);
    assert.deepEqual(single.state.inventory[0].extras.slice(1),item.extras.slice(1));
    assert.equal(JSON.stringify(state),snapshot);
  }
});

test('adding accessory profiles does not reroll or inflate any pre-existing equipment model',()=>{
  const rows=[];
  for(const [def,d] of defs.slice(0,276).entries())if(forge.isGear({def},defs))for(const level of [1,50,100])for(const potential of [0,50,100]){
    const item=forge.generateItem({id:'baseline-'+def,def,level,rarity:d.rarity,plus:0,locked:false},defs,seed(123+def),{potential,source:'accessory-regression'});
    rows.push({def,level,potential,item,stats:forge.itemStats(item,defs)});
  }
  assert.equal(createHash('sha256').update(JSON.stringify(rows)).digest('hex'),'09fccf24003d50ee55b9033ace31f807fd2c51991f2250a3a067f0e77fc109af');
});

test('reloading preserves an intentionally replaced signature instead of granting its original attribute again',()=>{
  const item=forge.generateItem({id:'custom-profile',def:276,level:5,plus:0,rarity:'rare'},defs,()=>.5,{potential:0});
  const state={inventory:[item],equipment:{},classId:'rogue',gold:1e9,materials:1e6,forgeSeq:0};
  const result=forge.execute(state,{type:'reforgeLine',itemId:item.id,line:0,expectedSeq:0},defs,()=>.9999);
  assert.equal(result.ok,true);
  assert.equal(result.state.inventory[0].extras[0].stat,'energy');
  const reloaded=forge.migrate(JSON.parse(JSON.stringify(result.state)),defs);
  assert.deepEqual(reloaded.inventory[0].extras,result.state.inventory[0].extras);
  assert.equal(reloaded.gold,result.state.gold);
  assert.equal(reloaded.forgeSeq,1);
});

test('reserved equipment is never selected by map loot, even in the legendary roll',()=>{
  const candidates=[
    {name:'Existing legendary',slot:'ring',rarity:'legendary'},
    {name:'Reserved legendary',slot:'ring',rarity:'legendary',normalDrop:false},
  ];
  const plan=forge.normalLoot(candidates,100,{min:100,max:110},stream([0,.999999,.999999]),{source:'world',level:100});
  assert.equal(plan.def,0);
  assert.equal(defs.slice(294,306).length,12);
  for(const def of defs.slice(294,306))assert.equal(def.normalDrop,false);
  for(let pick=0;pick<500;pick++){
    const loot=forge.normalLoot(defs,100,{min:100,max:110},stream([0,.999999,pick/500]),{source:'world',level:100});
    assert(loot.def<276,'new legendary and supreme accessories stay out of world loot');
  }
  for(const [rarity,roll] of [['rare',.9],['epic',.97]]){
    const pool=defs.map((def,id)=>({def,id})).filter(({def})=>!def.kind&&def.type!=='akuma_no_mi'&&def.rarity===rarity&&!def.unavailable&&def.normalDrop!==false);
    for(const {id}of pool.filter(({id})=>id>=276)){
      const index=pool.findIndex(row=>row.id===id);
      const loot=forge.normalLoot(defs,50,{min:40,max:60},stream([0,roll,(index+.5)/pool.length]));
      assert.equal(loot.def,id,'new rare and epic accessories remain obtainable');
    }
  }
  assert.equal(forge.normalLoot(defs,50,{min:40,max:60},()=>forge.generationRules.normalGearChance),null,'the total gear-drop gate does not grow');
});

test('reward boxes honor the same reserved-drop policy without consuming a box when the pool is empty',()=>{
  const candidates=[{id:'test-box',kind:'equipment-box',slot:'consumable',equipmentRarities:['legendary'],rarity:'legendary'},
    {name:'Reserved',slot:'ring',rarity:'legendary',normalDrop:false}];
  const state={characterId:'captain',level:100,gold:1000,inventory:[{id:'box',def:0,qty:1}],equipment:{}};
  const snapshot=JSON.stringify(state);
  assert.equal(rewards.openBox(state,'box',candidates,()=>.5).ok,false);
  assert.equal(JSON.stringify(state),snapshot);
  const epicDefs=[{...dungeons.epicBox},{name:'Reserved epic',slot:'ring',rarity:'epic',normalDrop:false}];
  const epicState={...state,inventory:[{id:'box',def:0,level:20,rarity:'epic'}]};
  assert.equal(dungeons.openEpicBox(epicState,'box',epicDefs,()=>.5).ok,false);
});

test('accessory slots keep the approved character projection unchanged and all icons resolve to existing approved files',()=>{
  const runtime=require('../player-v6-runtime.js');
  const player={classId:'sword',equipment:{weapon:{def:0},coat:{def:6},head:{def:18}}};
  const before=runtime.projectState(player);
  assert.equal(defs.slice(276).length,30);
  for(let first=276;first<=303;first+=3){
    const equipment={...player.equipment,necklace:make(first),ring:make(first+1),charm:make(first+2)};
    assert.deepEqual(runtime.projectState({...player,equipment}),before);
  }
  for(let id=276;id<=305;id++){
    const resolved=art.path(id,defs[id]);
    assert(resolved,defs[id].name);
    assert(art.isApprovedPath(resolved));
    assert(fs.existsSync(path.join(__dirname,'..',resolved)));
  }
});
