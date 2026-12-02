'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {load}=require('../world-catalog.cjs');
const maps=require('../world-map-exports.js'),behavior=require('../monster-behavior.js');

const cases=[
 {id:'dawn',area:'beach',travel:'dawn',spawn:{x:1536,y:1808},returnPoint:{x:1536,y:2112},
  solid:{x:530,y:754},open:{x:880,y:1120},sectors:['cais','corsarios','estaleiro','mercado','ancoras','farol','caldeira'],count:15},
 {id:'conchas',area:'swamp',travel:'conchas',spawn:{x:1536,y:1968},returnPoint:{x:1536,y:2112},
  solid:{x:1170,y:741},open:{x:620,y:1660},sectors:['areia-sul','caminho-central','ruas-do-porto','praca-das-conchas'],count:8},
 {id:'orange',area:'orange',travel:'orange-town',spawn:{x:1536,y:1712},returnPoint:{x:1536,y:1984},
  solid:{x:710,y:1140},open:{x:900,y:780},sectors:['cais','rua','praca','armazens','jardins'],count:10},
 {id:'rare',area:'rare',travel:'animais-raros',spawn:{x:1504,y:1952},returnPoint:{x:1504,y:2112},
  solid:{x:2043,y:633},open:{x:1560,y:650},sectors:['entrada','subbosque','mata-fechada','copa-antiga'],count:8}
];

for(const c of cases){
 test(c.id+' uses the modular objects for client and server collision',()=>{
  const world=load();
  for(const nav of [world.originalNavigation(c.id),world.navigation(c.id)]){
   assert.equal(nav.walkable(c.solid.x,c.solid.y),false,'the visible new building/root is solid');
   assert.equal(nav.walkable(c.open.x,c.open.y),true,'the authored approach is clear');
   assert(nav.path(c.spawn,c.open).length,'arrival reaches the new approach');
   assert.equal(nav.walkable(3000,2200),false,'open sea stays outside navigation');
  }
 });

 test(c.id+' keeps its arrival, return, encounter identities and connected sectors',()=>{
  const world=load(),source=maps.get(c.id),nav=world.navigation(c.id),slots=behavior.slots(c.area);
  assert.deepEqual({...source.spawn},c.spawn);
  assert.deepEqual({x:source.returnPoint.x,y:source.returnPoint.y},c.returnPoint);
  assert.deepEqual(source.districts.map(p=>p.id),c.sectors);
  assert.equal(slots.length,c.count);
  const expected=c.sectors.flatMap(s=>[c.area+'-'+s+'-0',c.area+'-'+s+'-1']);
  if(c.id==='dawn')expected.push('beach-boss');
  assert.deepEqual(slots.map(p=>p.id),expected);
  for(const point of [source.returnPoint,...source.districts,...source.goals,...slots]){
   assert(nav.walkable(point.x,point.y),point.id+' is on visible floor');
   assert(nav.path(source.spawn,point).length,point.id+' connects to arrival');
  }
  for(const slot of slots)assert(Math.hypot(slot.x-c.spawn.x,slot.y-c.spawn.y)>200,slot.id+' stays clear of arrival');
  assert.deepEqual(source.interactions.map(p=>p.id),['return'],'preview actions cannot grant items or economy');
 });
}

test('Orange keeps its wooden pier surface and a stone town surface for existing footsteps',()=>{
 const source=maps.get('orange');
 assert.equal(typeof source.surfaceAt,'function');
 assert.equal(source.surfaceAt(1536,1984),'madeira');
 assert.equal(source.surfaceAt(900,780),'cimento');
 assert.equal(source.surfaceAt(3000,2200),null);
 assert.equal(globalThis.MareOrangeTownLayout.surfaceAt(900,780),'cimento','existing audio follows the promoted floor');
 assert.equal(globalThis.MareOrangeTownLayout.surfaceAt(1536,1984),'madeira');
});
