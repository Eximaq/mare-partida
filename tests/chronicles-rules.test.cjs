'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const R=require('../chronicles-rules.cjs');
const Archipelago=require('../archipelago.js');
const Dungeons=require('../boss-dungeon-system.js'),Characters=require('../character-system.js');

test('regional keys follow every current hunting area and exclude arenas and forged regions',()=>{
  for(const island of Archipelago.islands)assert.equal(R.guardianForArea(island.area)?.regionId,island.region,island.area);
  for(const area of ['quest-dungeons','impel-down','good-valley','santuario-poneglyphs','marineford-99',null,'__proto__'])assert.equal(R.guardianForArea(area),null);
  assert.equal(R.guardianForRegion('__proto__'),null);
  assert.equal(R.rollPoneglyph({area:'beach',source:'world',dropMultiplier:2},()=>.0019),262);
  assert.equal(R.rollPoneglyph({area:'beach',source:'world',dropMultiplier:2},()=>.002),null);
  assert.equal(R.rollPoneglyph({area:'beach',source:'weekly-boss',dropMultiplier:100},()=>0),null);
  assert.throws(()=>R.rollPoneglyph({area:'beach',source:'world'},()=>1),/RNG/);
});

test('profiles use final dungeon values once and remain independent of challenger level',()=>{
  const base=Dungeons.combatProfile('kuro'),profile=R.combatProfile('benn-beckman',1);
  assert.equal(profile.reference.attack,Characters.monsterAttackPower(base.attack,'boss-dungeon',40));
  assert.equal(profile.reference.maxHP,base.maxHP);
  assert.equal(profile.attack,Math.round(profile.reference.attack*profile.tuning.attack));
  assert.equal(profile.maxHP,Math.round(profile.reference.maxHP*profile.tuning.hp));
  assert.ok(R.combatProfile('benn-beckman',4).maxHP<profile.maxHP*2);
  assert.equal(R.combatProfile('enel',1).level,95);
  assert.throws(()=>R.combatProfile('toString',1));
});

test('rewards are fixed by guardian and independent rolls admit both rewards',()=>{
  const calls=[],xp=level=>{calls.push(level);return 12349;};
  assert.deepEqual(R.rewardsForGuardian('benn-beckman',xp),{xp:2469,berry:20000});
  assert.deepEqual(calls,[40]);
  const rolls=[.0049,.0499,.05];
  assert.deepEqual(R.rollRewards('benn-beckman',()=>rolls.shift()),[{def:269,qty:1},{def:229,quantity:1}]);
  const miss=[.005,.05,.05];assert.deepEqual(R.rollRewards('benn-beckman',()=>miss.shift()),[]);
  assert.equal(R.eligibleContribution({damage:0,healing:5,support:0,combatMs:50}),true);
  assert.equal(R.eligibleContribution({damage:0,healing:0,support:0,combatMs:60000}),false);
});

test('rooms own their mutable combat state and validate capacity before creation',()=>{
  const a=R.createRoom('marco','room-a',2,1000),b=R.createRoom('marco','room-b',2,1000);
  a.mobs[0].hp=1;a.contributions.a={damage:1};
  assert.ok(b.mobs[0].hp>1);assert.deepEqual(b.contributions,{});
  assert.equal(a.mobs[0].source,'chronicles');assert.equal(a.status,'active');
  assert.throws(()=>R.createRoom('marco','room-c',5,1000));
  assert.throws(()=>R.createRoom('marco','room-c',1,NaN));
});
