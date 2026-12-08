'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const forge = require('../forge-system.js');
const characters = require('../character-system.js');
const catalog = require('../item-catalog.js').create({forge, prison:require('../prison-system.js'), haki:require('../haki-system.js'), akuma:require('../akuma-system.js'), hakiProgression:require('../haki-progression.js')});
const rules = require('../character-catalog.js').create({characters});
const defs = catalog.items;
const sets = require('../equipment-sets.js');
const item = def => ({id:'piece-'+def,def,level:5,plus:0,rarity:defs[def].rarity,potential:50,extras:[],sockets:[]});
const equipment = ids => Object.fromEntries(ids.map(id => [defs[id].slot,item(id)]));
const close = (actual,expected,message) => assert(Math.abs(actual-expected)<1e-10,`${message}: ${actual} != ${expected}`);
function derive(equipped,{classId='sword',withoutSets=false,attributes=characters.empty()}={}) {
  const gear=forge.aggregate(equipped,defs);
  if(withoutSets)gear.setBonuses={};
  return characters.derive({classId,level:5,attributes},rules.classes[classId],rules.factions.pirate,gear);
}

test('equipping the second, fourth and seventh Corsário pieces activates their real combat bonuses',()=>{
  for(const [ids,physical,elemental,speed] of [
    [[129],1,1,1],[[129,130],1.02,1.02,1],[[129,130,131],1.02,1.02,1],
    [[129,130,131,132],1.02,1.02,1.04],[[129,130,131,132,133,134],1.02,1.02,1.04],
    [[129,130,131,132,133,134,135],1.08,1.02,1.04],
  ]) {
    const eq=equipment(ids),base=derive(eq,{withoutSets:true}),actual=derive(eq);
    close(actual.physical/base.physical,physical,ids.length+' pieces physical');
    close(actual.elemental/base.elemental,elemental,ids.length+' pieces elemental');
    close(actual.speed/base.speed,speed,ids.length+' pieces speed');
    close(actual.attack,actual.physical,'physical class attack follows physical damage');
  }
});

test('each complete family grants its own distinct bonuses instead of treating rarity as a set',()=>{
  const cases=[
    [136,{maxHP:1.10,defense:1.09}],
    [143,{maxEnergy:1.04,elemental:1.07,energyRegen:1.08}],
    [150,{physical:1.11,elemental:1.03,defense:1.05}],
    [157,{elemental:1.12,speed:1.04,maxEnergy:1.05}],
    [164,{maxEnergy:1.05,healing:1.06,regenBuff:1.06,maxHP:1.08,energyRegen:1.05}],
    [171,{physical:1.12,elemental:1.12,critMultiplier:1.08}],
    [178,{physical:1.15,elemental:1.15,maxHP:1.05}],
  ];
  for(const [first,ratios] of cases) {
    const eq=equipment(Array.from({length:7},(_,i)=>first+i));
    const base=derive(eq,{classId:'healer',withoutSets:true}),actual=derive(eq,{classId:'healer'});
    for(const key of ['physical','elemental','speed','maxHP','maxEnergy','defense','critMultiplier','healing','regenBuff','energyRegen'])
      close(actual[key]/base[key],ratios[key]??1,defs[first].name+' '+key);
    close(actual.attack,actual.elemental,'magic class attack follows elemental damage');
  }
});

test('mixed sets activate only their own milestones and recalculation never persists bonuses',()=>{
  const eq=equipment([129,130,138,139,140,141,142]),snapshot=JSON.stringify(eq);
  const actual=derive(eq),base=derive(eq,{withoutSets:true});
  close(actual.physical/base.physical,1.02,'Corsário two-piece attack');
  close(actual.maxHP/base.maxHP,1.04,'Peregrino two-piece HP');
  close(actual.defense/base.defense,1.05,'Peregrino four-piece defense');
  assert.deepEqual(derive(eq),actual);
  assert.deepEqual(derive(JSON.parse(snapshot)),actual);
  assert.equal(JSON.stringify(eq),snapshot,'no saved instance receives calculated bonuses');
  eq.coat=null;
  close(derive(eq).physical/derive(eq,{withoutSets:true}).physical,1,'removing the second piece removes the attack bonus');
});

test('only distinct equipped instances in their canonical slots count toward a set',()=>{
  const first=item(129),second=item(130);
  const cases=[
    [{head:second,coat:first},0],
    [{head:first,coat:{...second,id:first.id}},1],
    [{head:first,necklace:second},1],
    [{head:first,coat:{...second,type:'akuma_no_mi'}},1],
    [{head:first,coat:{...second,pearlId:'pearl_for_1'}},1],
    [{inventory:[first,second],visual_completo:item(246)},0],
    [{head:first,coat:{...second,setId:'horizonte-final'}},2],
  ];
  for(const [eq,count] of cases){
    const rows=sets.progress(eq,defs),corsario=rows.find(row=>row.id==='corsario-das-mares');
    assert.equal(corsario.count,count);
    assert.equal(rows.find(row=>row.id==='horizonte-final').count,0);
    assert.equal(corsario.bonuses[0].active,count>=2);
  }
  const mixed=equipment([129,137,145,153,161,169,177]);
  assert.deepEqual(sets.aggregate(mixed,defs),{},'seven unrelated pieces do not unlock a seven-piece bonus');
  assert.deepEqual(sets.aggregate(null,defs),{});
});

test('catalog membership survives quality changes and can identify market snapshots without trusting setId',()=>{
  const altered={...item(152),rarity:'supreme',level:100,plus:20,setId:'horizonte-final'};
  assert.equal(sets.forItem(altered,defs).name,'Almirante Carmesim');
  assert.equal(sets.forItem({catalogId:152},defs).id,'almirante-carmesim');
  assert.equal(sets.forItem({def:1,setId:'almirante-carmesim'},defs),null);
  assert.equal(sets.forItem({def:-1},defs),null);
  assert.equal(sets.forItem({def:'152'},defs),null);
  assert.equal(sets.forItem({def:152},{152:{slot:'weapon'}}),null);
  assert.equal(sets.forItem({def:246},defs),null);
  assert.equal(defs[152].name,'Manoplas da Autoridade');
  assert(!defs.some(def=>Object.hasOwn(def,'setId')),'Set membership preserves the published catalog definitions');
  const rows=sets.progress(equipment([150,151,152,153]),defs),row=rows.find(x=>x.id==='almirante-carmesim');
  assert.equal(row.count,4);assert.equal(row.total,7);
  assert.deepEqual(row.bonuses.map(x=>[x.required,x.active]),[[2,true],[4,true],[7,false]]);
  assert.equal(row.pieces.find(x=>x.catalogId===152).name,'Manoplas da Autoridade');
  assert.equal(row.pieces.find(x=>x.catalogId===152).equipped,true);
  assert.equal(row.pieces.find(x=>x.catalogId===156).equipped,false);
});

test('set bonuses preserve combat caps and increase the same power and damage used in combat',()=>{
  const eq=equipment([157,158,159,160,161,162,163]);
  const base=derive(eq,{classId:'strategist',withoutSets:true}),actual=derive(eq,{classId:'strategist'});
  assert(actual.power>base.power);
  assert(characters.damage(actual,0,{type:'elemental',multiplier:2.4})>characters.damage(base,0,{type:'elemental',multiplier:2.4}));
  const capped=derive(eq,{classId:'rogue',attributes:{...characters.empty(),dexterity:1000000}});
  assert(capped.speed<=require('../attribute-rules.js').maxBasicAttacks);
  assert(capped.crit<=.65);assert(capped.evasion<=.45);
  assert(Object.values(capped).filter(value=>typeof value==='number').every(Number.isFinite));
  const gear=forge.aggregate({},defs);
  assert.equal(gear.setBonuses,undefined,'ordinary equipment retains the previous aggregate shape');
});

test('browser and Node derive identical set effects from identical equipped catalog IDs',()=>{
  const context=vm.createContext({});
  vm.runInContext(fs.readFileSync(require.resolve('../equipment-sets.js'),'utf8'),context);
  const browser=context.MareEquipmentSets,eq=equipment([171,172,173,174,175,176,177]);
  assert.deepEqual(JSON.parse(JSON.stringify(browser.progress(eq,defs))),sets.progress(eq,defs));
  const raw={physical:100,elemental:200,attack:100,critMultiplier:1.65,speed:1,defense:30,maxHP:500,maxEnergy:100,healing:12,energyRegen:2};
  const before=JSON.stringify(raw),actual=browser.applyStats(raw,browser.aggregate(eq,defs),{magic:true});
  close(actual.physical,112,'browser physical');close(actual.elemental,224,'browser elemental');
  close(actual.attack,224,'browser magic attack');close(actual.critMultiplier,1.782,'browser critical multiplier');
  assert.equal(JSON.stringify(raw),before,'applying modifiers does not mutate the source stats');
  assert.deepEqual(JSON.parse(JSON.stringify(actual)),sets.applyStats(raw,sets.aggregate(eq,defs),{magic:true}));
});
