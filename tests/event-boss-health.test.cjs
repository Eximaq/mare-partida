'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const admirals=require('../weekly-admirals.js'),akainu=require('../akainu-combat.js');
const swords=require('../daily-sword-battle.cjs');
const bosses=Object.keys(require('../daily-sword-boss-specials.json').actors);

test('all three weekly admirals spawn with one million HP despite saved legacy health',()=>{
 assert.deepEqual([...admirals.ids].sort(),['akainu','aokiji','kizaru']);
 for(const id of admirals.ids){
  const profile=admirals.balanceProfile(id,{hp:300000,speed:93,level:160,attack:999999});
  const boss=admirals.initialize(akainu.create({id:'event-'+id,x:512,y:512,profile,now:1000}),id);
  assert.equal(boss.hp,1000000,id+' current HP');assert.equal(boss.maxHP,1000000,id+' maximum HP');
  assert.equal(boss.profile.hp,1000000,id+' serialized profile');
  assert.equal(boss.speed,93);assert.equal(boss.level,160);
  assert.equal(boss.defense,4500);assert.equal(boss.magicDefense,1650);
  assert.equal(admirals.attackAmount(2400),120,'weekly damage retains the same defender-HP rule');
 }
});

test('every Seven Blades rotation spawns with one million current and maximum HP',()=>{
 assert.equal(bosses.length,7,'all seven selectable bosses are covered');
 for(const id of bosses){
  const boss=swords.create({id:'event-'+id,boss:id,x:512,y:512,now:1000});
  assert.equal(boss.hp,1000000,id+' current HP');assert.equal(boss.maxHP,1000000,id+' maximum HP');
  assert.equal(boss.profile.hp,1000000,id+' serialized profile');
  assert.equal(boss.dailySwordBossId,id);assert.equal(boss.nextAoeAt,4500);
 }
});
