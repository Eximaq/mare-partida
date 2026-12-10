'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const forge=require('../forge-system.js');
const defs=require('../item-catalog.js').create({forge,prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:require('../akuma-system.js'),hakiProgression:require('../haki-progression.js')}).items;
const piece=(def,level)=>forge.normalizeItem({id:'level-piece-'+def,def,level,plus:0,locked:false,obtainedAt:1,rarity:defs[def].rarity,extras:[],sockets:[]},defs,()=>0);

test('over-level equipped pieces give no stats, pearls or set thresholds and remain owned',()=>{
  const allowed=piece(129,10),blocked=piece(130,11);
  blocked.sockets=['pearl_for_5'];
  const equipped={head:allowed,coat:blocked},snapshot=structuredClone(equipped);
  assert.deepEqual(forge.aggregate(equipped,defs,10),forge.aggregate({head:allowed},defs),
    'the level-11 coat must contribute neither stats, its strength pearl nor the two-piece set');
  assert.deepEqual(equipped,snapshot,'enforcing level never deletes, moves or rewrites an owned item');
  assert.deepEqual(forge.aggregate(equipped,defs,11),forge.aggregate(equipped,defs),
    'reaching the required level restores the existing piece without a grant or migration');
});

test('equal and lower-level gear keeps all stats while higher-level weapons are inactive',()=>{
  const weapon=piece(0,10),boots=piece(8,9),equipment={weapon,boots};
  assert.deepEqual(forge.aggregate(equipment,defs,10),forge.aggregate(equipment,defs));
  assert.deepEqual(forge.aggregate(equipment,defs,9),forge.aggregate({boots},defs));
  assert.deepEqual(forge.aggregate(equipment,defs,1),forge.aggregate({},defs));
});
