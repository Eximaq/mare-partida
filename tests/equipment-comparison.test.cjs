'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const forge=require('../forge-system.js');
const characters=require('../character-system.js');
const attributeRules=require('../attribute-rules.js');
const sets=require('../equipment-sets.js');
const defs=require('../item-catalog.js').create({forge,prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:require('../akuma-system.js'),hakiProgression:require('../haki-progression.js')}).items;
const catalog=require('../character-catalog.js').create({characters});
const modulePath=require('node:path').join(__dirname,'../equipment-comparison.js');
const api=()=>{assert(fs.existsSync(modulePath),'the inventory needs the real contribution model');return require(modulePath);};
const close=(actual,expected)=>assert(Math.abs(actual-expected)<1e-8,`${actual} != ${expected}`);
const item=(def,id='item-'+def)=>forge.generateItem({def,id,level:20,rarity:defs[def].rarity,plus:0},defs,()=>.5,{potential:50});
const state=(equipment={},extra={})=>({classId:'strategist',factionId:'pirate',level:40,hierarchyTier:1,attributes:{...characters.empty(),intelligence:100},equipment,...extra});
function derive(g,options={}){
  const gear=forge.aggregate(g.equipment,defs,g.level);
  if(Object.hasOwn(options,'equipmentSetBonuses'))gear.setBonuses=options.equipmentSetBonuses;
  return attributeRules.finalize(characters.derive(g,catalog.classes[g.classId],catalog.factions[g.factionId],gear),g.hierarchyTier);
}
const inspect=(g,i)=>api().analyze({state:g,item:i,defs,derive});
const stage=(result,id)=>result.stages.find(row=>row.id===id);

test('source contributions reconcile exactly to the real character before and after a swap',()=>{
  const old=item(283,'old'),candidate={...item(283,'new'),potential:85,plus:7,extras:[{stat:'intelligence',value:40},{stat:'energy',value:20}],sockets:['pearl_int_3']};
  const g=state({necklace:item(282),ring:old}),snapshot=JSON.stringify(g),candidateSnapshot=JSON.stringify(candidate),result=inspect(g,candidate);
  assert.deepEqual(result.stages.map(row=>row.id),['base','potential','upgrade','extras','pearls','sets']);
  assert.equal(result.before.power,derive(g).power);
  assert.equal(result.after.power,derive({...g,equipment:{...g.equipment,ring:candidate}}).power);
  assert.equal(result.delta,result.after.power-result.before.power);
  assert.equal(result.stages.reduce((sum,row)=>sum+row.delta,0),result.delta);
  assert.equal(result.stages.reduce((sum,row)=>sum+row.current,0),result.before.power-result.baseline.power);
  assert.equal(result.stages.reduce((sum,row)=>sum+row.selected,0),result.after.power-result.baseline.power);
  assert.equal(JSON.stringify(g),snapshot);assert.equal(JSON.stringify(candidate),candidateSnapshot);
});

test('each real source can change power without leaking its effect into a later source',()=>{
  const base={...item(283),potential:0,plus:0,extras:[],sockets:[]};
  for(const [source,changed] of [
    ['potential',{potential:80}],['upgrade',{plus:10}],
    ['extras',{extras:[{stat:'intelligence',value:100}]}],['pearls',{sockets:['pearl_int_3']}],
  ]){
    const g=state({ring:base}),result=inspect(g,{...base,id:'candidate',...changed});
    assert(stage(result,source).delta>0,source+' must affect the real character');
    assert.equal(result.stages.filter(row=>row.delta!==0).length,1,source+' must be attributed once');
  }
});

test('set attribution detects a second piece despite identical individual item stats',()=>{
  const candidate={...item(283),extras:[],sockets:[]},old={...candidate,id:'old',def:280};
  const g=state({necklace:item(282),ring:old}),result=inspect(g,candidate);
  assert.deepEqual(forge.itemStats(old,defs),forge.itemStats(candidate,defs));
  assert(result.delta>0);assert.equal(stage(result,'sets').delta,result.delta);
  assert.deepEqual(result.stages.filter(row=>row.id!=='sets').map(row=>row.delta),[0,0,0,0,0]);
  assert(result.changes.some(row=>row.key==='intelligence'&&row.delta>0));
  assert(result.changes.some(row=>row.key==='elemental'&&row.delta>0));
});

test('breaking a full set reports its lost bonus and preserves unrelated clothing sets',()=>{
  const old={...item(284),extras:[],sockets:[]},candidate={...old,id:'replacement',def:281};
  const clothing=Object.fromEntries([129,130,131,132,133,134,135].map(id=>[defs[id].slot,item(id)]));
  const g=state({...clothing,necklace:item(282),ring:item(283),charm:old}),result=inspect(g,candidate);
  assert(result.delta<0);assert.equal(stage(result,'sets').delta,result.delta);
  assert.equal(stage(result,'sets').selected,0,'clothing bonuses already exist in the shared baseline');
  const noSlot={...g,equipment:{...g.equipment,charm:null}};
  assert.equal(result.baseline.power,derive(noSlot).power);
  assert.equal(result.after.power,derive({...g,equipment:{...g.equipment,charm:candidate}}).power);
});

test('caps and nonlinear attribute curves use real incremental changes',()=>{
  const old={...item(277),potential:0,extras:[],sockets:[]},candidate={...old,id:'capped',extras:[{stat:'dexterity',value:50000}]};
  const g=state({ring:old},{classId:'rogue',level:200,attributes:{...characters.empty(),dexterity:10000}}),result=inspect(g,candidate);
  assert.equal(result.before.speed,2);assert.equal(result.after.speed,2);
  assert(!result.changes.some(row=>row.key==='speed'&&row.delta!==0));
  assert(result.changes.find(row=>row.key==='dexterity').delta>0);
  assert.equal(result.stages.reduce((sum,row)=>sum+row.delta,0),result.delta);
});

test('legacy potential contributes zero and durability remains part of the real base',()=>{
  const old={id:'worn',def:6,rarity:'common',level:10,plus:0,baseStats:{attack:0,defense:35,hp:100},baseAttributes:{strength:0,dexterity:0,vitality:5,intelligence:0,spirit:0},extras:[],sockets:[],generation:{version:0,family:'legacy'},potential:null,durability:0};
  const g=state({coat:old}),result=inspect(g,{...old,id:'repaired',durability:forge.maxDurability});
  assert.equal(stage(result,'potential').current,0);assert.equal(stage(result,'potential').selected,0);
  assert.equal(result.before.power,derive(g).power);
  assert.equal(result.after.power,derive({...g,equipment:{coat:{...old,id:'repaired',durability:forge.maxDurability}}}).power);
  assert(result.delta>0,'a real durability repair must be reflected');
});

test('empty slot and already equipped item both retain a complete inspectable breakdown',()=>{
  const candidate=item(282),empty=inspect(state(),candidate),equipped=inspect(state({necklace:candidate}),candidate);
  assert.equal(empty.before.power,empty.baseline.power);assert(empty.delta>0);
  assert(empty.stages.every(row=>row.current===0));
  assert.equal(equipped.delta,0);assert(equipped.stages.every(row=>row.delta===0));
  assert(equipped.stages.some(row=>row.current>0));
});

test('swapping, reversing equipment order and reloading cannot accumulate projection bonuses',()=>{
  const old=item(280),candidate=item(283),g=state({necklace:item(282),ring:old});
  const first=inspect(g,candidate),reloaded=inspect(JSON.parse(JSON.stringify(g)),JSON.parse(JSON.stringify(candidate)));
  const reverseOrder=inspect({...g,equipment:Object.fromEntries(Object.entries(g.equipment).reverse())},candidate);
  const undo=inspect({...g,equipment:{...g.equipment,ring:candidate}},old);
  assert.deepEqual(reloaded,first);assert.deepEqual(reverseOrder,first);assert.equal(undo.delta,-first.delta);
});

test('details expose real metrics and source values without requiring hover',()=>{
  const g=state({necklace:item(282),ring:item(280)}),result=inspect(g,item(283)),html=api().render(result);
  assert.match(html,/<details[^>]*data-comparison-details/);
  assert.match(html,/<summary[^>]*>Poder e atributos por fonte<\/summary>/);
  assert.match(html,/Efeito real da troca/);assert.match(html,/Potencial/);assert.match(html,/Aprimoramento/);
  assert.match(html,/Extras da reforja/);assert.match(html,/Pérolas/);assert.match(html,/Conjuntos/);
  assert.equal((html.match(/data-comparison-source=/g)||[]).length,6);
  assert.match(html,/data-comparison-stat="intelligence"/);assert.match(html,/data-comparison-stat="elemental"/);
  assert.match(html,/limites/);assert.match(html,/ordem/);assert.match(html,/temporários/);
  assert(!html.includes('NaN'));assert(!html.includes('undefined'));
});

test('invalid items and incomplete projections never display a false improvement',()=>{
  assert.equal(inspect(state(),null),null);
  const underLevel=state({}, {level:1});assert.equal(inspect(underLevel,item(282)),null);
  const incomplete=api().analyze({state:state(),item:item(282),defs,derive:()=>({power:NaN})});
  assert.equal(incomplete,null);assert.equal(api().render(null),'');
});

test('the live derivation can hold the preexisting set bonuses fixed for intermediate comparison stages',()=>{
  const source=fs.readFileSync(require.resolve('../game.js'),'utf8');
  const from=source.indexOf('  function getDerived('),to=source.indexOf('\n  function xpNeeded(',from);
  const g=state({necklace:item(282),ring:item(283)}),context=vm.createContext({
    game:g,session:null,ONLINE_GAME:null,itemDefs:defs,classes:catalog.classes,factions:catalog.factions,
    MareForge:forge,MareCharacters:characters,MareAttributeRules:attributeRules,
    MareAkuma:require('../akuma-system.js'),MareAkumaPassives:require('../akuma-passives.js'),
    MareTalents:require('../talent-system.js'),MareHaki:require('../haki-system.js'),
    MareRankB:require('../rank-b-system.js'),MareRankCExpansion:require('../rank-c-expansion.js'),
    MareCombatBalance:require('../combat-balance.js'),
  });
  vm.runInContext(source.slice(from,to),context);
  const actual=context.getDerived({...g},null),held=context.getDerived({...g},null,{equipmentSetBonuses:{}});
  close(actual.attributes.intelligence,held.attributes.intelligence*1.02);
  assert(actual.power>held.power);assert.deepEqual(sets.aggregate(g.equipment,defs),{intelligencePercent:.02});
});

function liveComparison(g){
  let derivations=0;
  const source=fs.readFileSync(require.resolve('../game.js'),'utf8'),from=source.indexOf('  function inventoryComparisonData(item){'),to=source.indexOf('\n  function refreshInventoryComparison',from);
  const context=vm.createContext({game:g,ONLINE_GAME:null,itemDefs:defs,MareForge:forge,MareEquipmentComparison:api(),MareUI:require('../ui-system.js'),
    itemBase:i=>defs[i.def],hasEquipped:i=>Object.values(g.equipment).some(old=>old?.id===i.id),
    isWeaponCompatible:i=>forge.meetsLevelRequirement(i,defs,g.level)&&(defs[i.def].slot!=='weapon'||defs[i.def].type===g.classId),
    getDerived:(s,runtime,options)=>{derivations++;return derive(s,options);},
  });
  vm.runInContext(source.slice(from,to),context);
  return {compare:context.inventoryComparisonData,count:()=>derivations};
}

test('live item selection exposes the same reconciled sources used by the visible comparison',()=>{
  const g=state({necklace:item(282),ring:item(280)}),candidate=item(283),live=liveComparison(g),result=live.compare(candidate);
  assert(result.breakdown,'the visible comparison must carry the source model');
  assert.equal(result.delta,result.breakdown.delta);
  assert.equal(result.breakdown.after.power,derive({...g,equipment:{...g.equipment,ring:candidate}}).power);
});

test('HUD refreshes reuse sources until a permanent combat input or selection changes',()=>{
  const g=state({necklace:item(282),ring:item(280)}),candidate=item(283),live=liveComparison(g),first=live.compare(candidate),calls=live.count();
  g.hp=5;g.energy=1;g.totalPlay=500;g.gold=999;g.fruitCooldowns={x:10};g.inventory=[item(284)];
  assert.equal(live.compare(candidate),first,'unchanged selection reuses its immutable comparison');
  assert.equal(live.count(),calls,'the periodic HUD must not rerun source projections');
  g.equipment.necklace.plus=10;
  const changed=live.compare(candidate);assert.notEqual(changed,first);assert(live.count()>calls);
  assert.equal(changed.breakdown.after.power,derive({...g,equipment:{...g.equipment,ring:candidate}}).power);
  g.attributes.intelligence+=100;
  assert.notEqual(live.compare(candidate),changed);
  assert.notEqual(live.compare({...candidate,potential:99}),changed);
});

test('an incompatible item retains its equip restriction and no detailed gain is shown',()=>{
  const g=state({}, {level:1}),result=liveComparison(g).compare(item(283));
  assert.equal(result.state,'incompatible');assert.equal(result.breakdown,null);assert.equal(result.delta,null);
});

function onlineProjection(g,territory){
  const source=fs.readFileSync(require.resolve('../game.js'),'utf8');
  const from=source.indexOf('  function getDerived('),to=source.indexOf('\n  function xpNeeded(',from);
  const compareFrom=source.indexOf('  function inventoryComparisonData(item){'),compareTo=source.indexOf('\n  function refreshInventoryComparison',compareFrom);
  const online={data:{online:{combatPreview:{crewVitality:0,...(territory?{territory}:{})}}}};
  const context=vm.createContext({game:g,session:null,ONLINE_GAME:online,itemDefs:defs,classes:catalog.classes,factions:catalog.factions,
    MareForge:forge,MareCharacters:characters,MareAttributeRules:attributeRules,MareEquipmentComparison:api(),MareUI:require('../ui-system.js'),
    MareAkuma:require('../akuma-system.js'),MareAkumaPassives:require('../akuma-passives.js'),MareTalents:require('../talent-system.js'),MareHaki:require('../haki-system.js'),
    MareRankB:require('../rank-b-system.js'),MareRankCExpansion:require('../rank-c-expansion.js'),MareCombatBalance:require('../combat-balance.js'),
    MareOnlineGameUI:{derived:()=>{throw Error('source projection cannot use the authoritative current-loadout snapshot');}},
    itemBase:i=>defs[i.def],hasEquipped:i=>Object.values(g.equipment).some(old=>old?.id===i.id),isWeaponCompatible:()=>true,
  });
  vm.runInContext(source.slice(from,to)+'\n'+source.slice(compareFrom,compareTo),context);
  return {derive:context.getDerived,compare:context.inventoryComparisonData,online,context};
}

test('online projections include explicit permanent territory bonuses before flat talents',()=>{
  const g=state({necklace:item(20)},{classId:'sword',hierarchyTier:0,attributes:characters.empty(),talentBuilds:{sword:{nodes:{'sword-0-3':1},keystone:null,ultimate:null}}});
  const noTerritory=onlineProjection(g),active=onlineProjection(g,{attack:.1,defense:.1,hp:.1,energy:.1});
  const before=noTerritory.derive({...g},null),after=active.derive({...g},null);
  close(after.attack,(before.attack-2)*1.1+2);
  close(after.physical,(before.physical-2)*1.1+2);
  for(const key of ['elemental','defense','maxHP','maxEnergy'])close(after[key],before[key]*1.1);
  assert(after.power>before.power);
});

test('territory ownership changes invalidate the cached swap and all source totals stay exact',()=>{
  const g=state({necklace:item(20)},{classId:'sword',attributes:characters.empty()}),candidate={...item(285),potential:70,plus:5};
  const live=onlineProjection(g),before=live.compare(candidate);
  live.online.data.online.combatPreview.territory={attack:.1,defense:.1,hp:.1,energy:.1};
  const after=live.compare(candidate);
  assert.notEqual(after,before);
  close(after.breakdown.after.maxHP,before.breakdown.after.maxHP*1.1);
  assert(after.delta>before.delta);
  assert.equal(after.breakdown.stages.reduce((sum,row)=>sum+row.delta,0),after.delta);
});

test('old combat previews without territory retain the original permanent projection',()=>{
  const g=state({necklace:item(282)}),legacy=onlineProjection(g),explicitEmpty=onlineProjection(g,{});
  assert.deepEqual(JSON.parse(JSON.stringify(legacy.derive({...g},null))),JSON.parse(JSON.stringify(explicitEmpty.derive({...g},null))));
});

test('online snapshots refresh the selected comparison only for permanent changes without replacing the bag',()=>{
  const candidate={...item(285),potential:70,plus:5},g=state({necklace:item(20)},{classId:'sword',attributes:characters.empty(),inventory:[candidate]});
  const live=onlineProjection(g),ctx=live.context,client=live.online,source=fs.readFileSync(require.resolve('../game.js'),'utf8');
  let renders=0,refreshes=0,derivations=0,visible;
  const originalDerive=ctx.getDerived;
  ctx.getDerived=(...args)=>{derivations++;return originalDerive(...args);};
  const noop=()=>{},nodes=new Map(),refresh=()=>{refreshes++;visible=live.compare(candidate);};
  Object.assign(client,{available:true,controlled:true,pending:null,busy:false});
  Object.assign(client.data.online,{state:{version:1,gold:'0'},combat:{status:'claimed'},originalInventory:{}});
  ctx.MareOnlineGameUI.project=current=>current;
  Object.assign(ctx,{session:{},currentPanel:'inventory',scene:'lobby',world:{},document:{hidden:false},
    syncOnlinePvpSelection:noop,flushOnlinePvpMovement:noop,applyOnlineEquipment:noop,notifyCompletedMissions:noop,
    MareCharacterAppearance:{read:()=>({})},MareHudTelemetry:{syncRewards:noop},syncOnlineWorld:noop,refreshCoveredHUD:noop,
    onlineProjectionSnapshot:null,onlineInventoryStamp:null,inventoryProjection:null,inventoryViewPanel:null,inventoryViewKey:null,
    MareInventoryControls:require('../inventory-controls.js'),forgeUI:{tab:'upgrade'},
    invSelected:()=>({kind:'gear',item:candidate}),refreshInventoryComparison:refresh,syncInventoryActions:noop,
    renderPanel:()=>{renders++;refresh();},$:id=>{if(!nodes.has(id))nodes.set(id,{textContent:''});return nodes.get(id);},
  });
  for(const name of ['currentInventoryStamp','syncOnlineGame'])vm.runInContext(source.match(new RegExp('  function '+name+'\\([^]*?\\n  }'))[0],ctx);
  const snapshot=()=>{client.data={...client.data,online:{...client.data.online,state:{...client.data.online.state,version:client.data.online.state.version+1}}};ctx.syncOnlineGame();};
  snapshot();const first=visible,calls=derivations,initialRefreshes=refreshes;
  assert.equal(renders,1);
  for(let n=0;n<10;n++){g.hp=n;g.energy=n;g.gold=n;g.totalPlay=n;client.data.online.state.gold=String(n);snapshot();ctx.syncOnlineGame();}
  assert.equal(visible,first);assert.equal(derivations,calls);assert.equal(refreshes,initialRefreshes);assert.equal(renders,1);
  client.data.online.combatPreview.territory={attack:.1,defense:.1,hp:.1,energy:.1};snapshot();
  assert.notEqual(visible,first,'a territory snapshot must refresh the visible selection even when the bag is unchanged');
  close(visible.breakdown.after.maxHP,first.breakdown.after.maxHP*1.1);
  assert.equal(derivations,calls+13);assert.equal(renders,1);assert.equal(refreshes,initialRefreshes+1);
  for(const change of [()=>client.data.online.combatPreview.crewVitality=5,()=>g.hierarchyTier++,()=>g.talentBuilds={sword:{nodes:{'sword-0-3':1}}}]){
    const previous=visible,count=derivations;change();snapshot();
    assert.notEqual(visible,previous);assert.equal(derivations,count+13);assert.equal(renders,1);
    assert.equal(visible.breakdown.stages.reduce((sum,row)=>sum+row.delta,0),visible.delta);
    snapshot();assert.equal(derivations,count+13);
  }
});

test('the comparison browser fixture serves its page and modules without an external server',async t=>{
  const helper=require('node:path').join(__dirname,'helpers/inventory-comparison-server.cjs');
  assert(fs.existsSync(helper),'the standalone browser smoke needs its own static server');
  const server=await require(helper).startComparisonServer();t.after(()=>server.close());
  const page=await fetch(server.url);
  assert.equal(page.status,200);assert.match(page.headers.get('content-type'),/^text\/html/);
  assert.match(await page.text(),/equipment-comparison\.js/);
  const script=await fetch(new URL('equipment-comparison.js?v=review',server.url));
  assert.equal(script.status,200);assert.match(script.headers.get('content-type'),/javascript/);
  assert.match(await script.text(),/MareEquipmentComparison/);
  const missing=await fetch(new URL('missing-comparison-fixture.html',server.url));assert.equal(missing.status,404);
});
