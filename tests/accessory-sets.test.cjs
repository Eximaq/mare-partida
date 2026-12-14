'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs');
const vm=require('node:vm');
const forge=require('../forge-system.js');
const characters=require('../character-system.js');
const sets=require('../equipment-sets.js');
const ui=require('../equipment-sets-ui.js');
const defs=require('../item-catalog.js').create({forge,prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:require('../akuma-system.js'),hakiProgression:require('../haki-progression.js')}).items;
const rules=require('../character-catalog.js').create({characters});
const item=def=>({id:'accessory-'+def,def,level:20,plus:0,rarity:defs[def]?.rarity||'rare',potential:50,extras:[],sockets:[]});
const trio=first=>({necklace:item(first),ring:item(first+1),charm:item(first+2)});
const close=(actual,expected,message='')=>assert(Math.abs(actual-expected)<1e-8,`${message}: ${actual} != ${expected}`);
function derive(equipment,{classId='rogue',level=40,withoutSets=false,modifiers,attributes=characters.empty(),gearOverride={},crewVitality=0}={}){
  const gear={...forge.aggregate(equipment,defs),...gearOverride};
  if(withoutSets)delete gear.setBonuses;
  if(modifiers)gear.setBonuses=modifiers;
  return characters.derive({classId,level,attributes},rules.classes[classId],rules.factions.pirate,gear,{crewVitality});
}
function row(equipment,id='passos-sabaody'){
  const progress=sets.progress(equipment,defs).find(set=>set.id===id);
  assert(progress,'equipped progress must include '+id);
  return progress;
}

test('attribute set percentages enter real character formulas before damage, resources and healing are derived',()=>{
  for(const [classId,attribute,modifier,field] of [
    ['sword','strength','strengthPercent','physical'],['rogue','dexterity','dexterityPercent','speed'],
    ['cyborg','vitality','vitalityPercent','maxHP'],['strategist','intelligence','intelligencePercent','elemental'],
    ['healer','spirit','spiritPercent','healing'],
  ]){
    const base=derive({}, {classId}),actual=derive({}, {classId,modifiers:{[modifier]:.05}});
    close(actual.attributes[attribute],base.attributes[attribute]*1.05,attribute);
    assert(actual[field]>base[field],attribute+' must affect '+field);
    assert(actual.power>base.power,attribute+' must affect the power displayed by the real character');
  }
});

test('accessories activate the second-piece attribute bonus and add the third-piece combat bonus cumulatively',()=>{
  for(const level of [20,40])for(const [equipment,attributeRatio,speedRatio,count,active] of [
    [{necklace:item(276)},1,1,1,[false,false]],
    [{necklace:item(276),ring:item(277)},1.02,1,2,[true,false]],
    [trio(276),1.02,1.03,3,[true,true]],
  ]){
    const base=derive(equipment,{level,withoutSets:true}),actual=derive(equipment,{level});
    const withAttributes=derive(equipment,{level,modifiers:{dexterityPercent:count>=2?.02:0}});
    close(actual.attributes.dexterity/base.attributes.dexterity,attributeRatio);
    close(actual.speed,Math.min(2,withAttributes.speed*speedRatio),'set speed respects the existing cap');
    const progress=row(equipment);
    assert.equal(progress.count,count);assert.equal(progress.total,3);
    assert.deepEqual(progress.bonuses.map(bonus=>bonus.active),active);
  }
});

test('each accessory family applies its class-oriented bonuses through the real forge and character consumers',()=>{
  const cases=[
    [279,'brawler','strength','strengthPercent',.02,'maxHP',1.03],
    [282,'strategist','intelligence','intelligencePercent',.02,'elemental',1.03],
    [285,'gunner','dexterity','dexterityPercent',.03,'critMultiplier',1.04],
    [288,'cyborg','vitality','vitalityPercent',.03,'defense',1.04],
    [291,'healer','spirit','spiritPercent',.03,'healing',1.04],
    [294,'sword','strength','strengthPercent',.04,'physical',1.05],
    [297,'rogue','dexterity','dexterityPercent',.04,'critMultiplier',1.05],
    [300,'strategist','intelligence','intelligencePercent',.04,'elemental',1.05],
    [303,'brawler','strength','strengthPercent',.05,'maxHP',1.05],
  ];
  for(const [first,classId,attribute,modifier,percent,field,ratio] of cases){
    const equipment=trio(first),attributes={...characters.empty(),[attribute]:100};
    const base=derive(equipment,{classId,attributes,withoutSets:true});
    assert.equal(sets.forItem(first,defs)?.preferredClass,classId);
    const actual=derive(equipment,{classId,attributes}),withAttributes=derive(equipment,{classId,attributes,modifiers:{[modifier]:percent}});
    close(actual.attributes[attribute]/base.attributes[attribute],1+percent,first+' '+attribute);
    close(actual[field]/withAttributes[field],ratio,first+' '+field);
    assert(actual.power>base.power,first+' set increases real combat power');
    close(actual.attack,actual[characters.roles[classId].magic?'elemental':'physical']);
  }
});

test('a clothing set and an accessory set keep separate counts and combine their effects',()=>{
  const equipment={head:item(129),coat:item(130),gloves:item(131),belt:item(132),legs:item(133),boots:item(134),cloak:item(135),...trio(276)};
  assert.deepEqual(sets.aggregate(equipment,defs),{attackPercent:.02,attackSpeedPercent:.07,physicalDamagePercent:.06,dexterityPercent:.02});
  const reference=derive(equipment,{modifiers:{dexterityPercent:.02}}),actual=derive(equipment);
  close(actual.physical/reference.physical,1.08);close(actual.elemental/reference.elemental,1.02);close(actual.speed,Math.min(2,reference.speed*1.07));
  assert.equal(row(equipment,'corsario-das-mares').count,7);
  assert.equal(row(equipment).count,3);
  assert.deepEqual(row(equipment,'corsario-das-mares').bonuses.map(bonus=>[bonus.required,bonus.active]),[[2,true],[4,true],[7,true]]);
});

test('mixing accessory families never converts three unrelated slots into a complete set',()=>{
  const equipment={necklace:item(276),ring:item(277),charm:item(281)};
  assert.deepEqual(sets.aggregate(equipment,defs),{dexterityPercent:.02});
  assert.equal(row(equipment).count,2);assert.equal(row(equipment,'punhos-dressrosa').count,1);
  equipment.ring=item(280);
  assert.deepEqual(sets.aggregate(equipment,defs),{strengthPercent:.02});
  assert.equal(row(equipment).count,1);assert.equal(row(equipment,'punhos-dressrosa').count,2);
});

test('one instance reused in two accessory slots cannot unlock a bonus',()=>{
  const equipment={necklace:item(276),ring:{...item(277),id:'accessory-276'}};
  assert.deepEqual(sets.aggregate(equipment,defs),{});assert.equal(row(equipment).count,1);
  equipment.charm=item(278);
  assert.equal(row(equipment).count,2);assert.deepEqual(sets.aggregate(equipment,defs),{dexterityPercent:.02});
});

test('accessory membership rejects inventory entries, wrong slots and forged association metadata',()=>{
  const equipment={necklace:item(277),ring:item(276),charm:{...item(11),setId:'passos-sabaody'},inventory:[item(276),item(277),item(278)]};
  assert.deepEqual(sets.aggregate(equipment,defs),{});assert.equal(row(equipment).count,0);
  assert.equal(sets.forItem({def:11,setId:'passos-sabaody'},defs),null);
  assert.equal(sets.forItem({def:'276'},defs),null);
  assert.equal(sets.forItem({def:276},{276:{slot:'ring'}}),null);
  assert.equal(sets.forItem({def:276},{276:{slot:'necklace',kind:'pearl'}}),null);
  const forged={...item(276),setId:'legado-joy-boy',catalogId:303};
  assert.equal(sets.forItem(forged,defs)?.id,'passos-sabaody');
  assert.equal(sets.forItem({catalogId:305},defs)?.id,'legado-joy-boy');
  assert.deepEqual(sets.aggregate({necklace:forged,ring:item(277)},defs),{dexterityPercent:.02});
  for(const invalid of [{...item(277),pearlId:'pearl_for_1'},{...item(277),type:'akuma_no_mi'}])
    assert.deepEqual(sets.aggregate({necklace:item(276),ring:invalid},defs),{});
});

test('removal, replacement, reversed slot order and reload recalculate without double-applying or persisting bonuses',()=>{
  const equipment=trio(276),snapshot=JSON.stringify(equipment),before=derive(equipment);
  assert.deepEqual(derive(JSON.parse(snapshot)),before);
  assert.deepEqual(derive(Object.fromEntries(Object.entries(equipment).reverse())),before);
  assert.deepEqual(derive(equipment),before);
  assert.equal(JSON.stringify(equipment),snapshot);
  equipment.charm=null;
  assert.deepEqual(sets.aggregate(equipment,defs),{dexterityPercent:.02});
  equipment.ring=item(280);
  assert.deepEqual(sets.aggregate(equipment,defs),{});
  assert.deepEqual(sets.aggregate(null,defs),{});
});

test('attribute percentages compose once with equipment, pearls and crew vitality while preserving caps',()=>{
  const gearOverride={attributes:{strength:8,dexterity:10,vitality:12,intelligence:6,spirit:4},pearlPercent:{strength:.1,dexterity:.1,vitality:.1,intelligence:.1,spirit:.1},akumaRegistered:20};
  const options={classId:'cyborg',gearOverride,crewVitality:.1};
  const base=derive({},options),actual=derive({},{...options,modifiers:{strengthPercent:.05,dexterityPercent:.05,vitalityPercent:.05,intelligencePercent:.05,spiritPercent:.05}});
  for(const key of characters.keys)close(actual.attributes[key],base.attributes[key]*1.05,key);
  assert.deepEqual(actual.preAttributes,base.preAttributes,'derived set percentages do not change allocated or pre-pearl values');
  const capped=derive(trio(276),{attributes:{...characters.empty(),dexterity:1000000}});
  assert(capped.speed<=require('../attribute-rules.js').maxBasicAttacks);
  assert(capped.crit<=.65);assert(capped.evasion<=.45);
  assert(Object.values(capped).filter(value=>typeof value==='number').every(Number.isFinite));
});

test('invalid attribute modifiers cannot poison the derived character or modify unrelated fields',()=>{
  const modifiers={strengthPercent:NaN,dexterityPercent:Infinity,vitalityPercent:-1,intelligencePercent:'0.5',spiritPercent:null,unknownPercent:100};
  assert.deepEqual(derive({},{modifiers}),derive({}));
});

test('browser and Node share attribute and accessory rules without mutating their inputs',()=>{
  const context=vm.createContext({});
  vm.runInContext(fs.readFileSync(require.resolve('../equipment-sets.js'),'utf8'),context);
  const browser=context.MareEquipmentSets,equipment=trio(303);
  assert.deepEqual(JSON.parse(JSON.stringify(browser.progress(equipment,defs))),sets.progress(equipment,defs));
  assert.equal(typeof browser.applyAttributes,'function','shared attribute application must be available to the browser');
  const attributes={strength:100,dexterity:200,vitality:300,intelligence:400,spirit:500},snapshot=JSON.stringify(attributes);
  const adjusted=browser.applyAttributes(attributes,browser.aggregate(equipment,defs));
  assert.deepEqual(JSON.parse(JSON.stringify(adjusted)),{strength:105,dexterity:200,vitality:300,intelligence:400,spirit:500});
  assert.equal(JSON.stringify(attributes),snapshot);
});

test('item details show three named pieces, clear class guidance and the existing cumulative progress states',()=>{
  const equipment={necklace:item(276),ring:item(277)},model=ui.itemModel(item(276),equipment,defs);
  assert(model,'the real item detail consumer must recognize accessories');
  assert.equal(model.count,2);assert.equal(model.total,3);
  assert.equal(model.preferredClass,'rogue');assert.equal(model.preferredClassName,'Assassino');
  assert.deepEqual(model.bonuses.map(bonus=>[bonus.required,bonus.active]),[[2,true],[3,false]]);
  const html=ui.itemHTML(item(276),equipment,defs);
  assert.match(html,/2\/3/);assert.match(html,/3\/3/);assert.match(html,/Requer 3 peças/);assert.match(html,/Ativo/);
  assert.match(html,/Favorece: Assassino/);assert.equal((html.match(/data-set-piece=/g)||[]).length,3);
  assert.match(ui.summary(equipment,defs),/Passos de Sabaody/);
  assert(!ui.itemHTML(item(276),equipment,defs,{compact:true}).includes('data-set-piece='));
  const otherClass=derive(equipment,{classId:'healer'}),base=derive(equipment,{classId:'healer',withoutSets:true});
  close(otherClass.attributes.dexterity/base.attributes.dexterity,1.02,'class guidance is not an equip restriction');
});

test('public inspection without equipped data cannot claim accessory bonuses as active',()=>{
  const html=ui.itemHTML({catalogId:303},null,defs);
  assert.match(html,/3 peças/);assert.match(html,/Requer 2 peças/);assert.match(html,/Requer 3 peças/);
  assert.match(html,/Favorece: Lutador/);assert(!html.includes('data-active="true"'));
});

test('the inventory comparison detects a new set bonus when the replacement has identical individual stats',()=>{
  const game={classId:'strategist',factionId:'pirate',level:40,attributes:characters.empty(),equipment:{necklace:item(282),ring:item(280)}};
  const candidate=item(283),snapshot=JSON.stringify(game);
  assert.deepEqual(forge.itemStats(candidate,defs),forge.itemStats(game.equipment.ring,defs),'individual stats cannot explain the comparison gain');
  const source=fs.readFileSync(require.resolve('../game.js'),'utf8'),start=source.indexOf('  function inventoryComparisonData(item){');
  const end=source.indexOf('\n  function refreshInventoryComparison',start);
  const context=vm.createContext({game,ONLINE_GAME:null,itemDefs:defs,MareForge:forge,MareUI:require('../ui-system.js'),MareEquipmentComparison:require('../equipment-comparison.js'),
    itemBase:item=>defs[item.def],hasEquipped:item=>Object.values(game.equipment).some(equipped=>equipped?.id===item.id),
    isWeaponCompatible:()=>true,getDerived:(state,runtime,options={})=>{const gear=forge.aggregate(state.equipment,defs);if(Object.hasOwn(options,'equipmentSetBonuses'))gear.setBonuses=options.equipmentSetBonuses;return characters.derive(state,rules.classes[state.classId],rules.factions[state.factionId],gear);}});
  vm.runInContext(source.slice(start,end),context);
  const comparison=context.inventoryComparisonData(candidate);
  assert.equal(comparison.state,'better');assert(comparison.delta>0);
  assert(comparison.deltas.some(delta=>delta.name==='Ataque'&&delta.value>0),'comparison must include the elemental gain from INT');
  assert.equal(JSON.stringify(game),snapshot,'a comparison cannot equip the item or persist the set bonus');
});
