'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),P=require('../prison-system.js');
const catalog={bandit:{name:'Corsário',hp:100,atk:20,def:10,boss:false},spirit:{name:'Sentinela',hp:200,atk:30,def:20},boss:{name:'Guardião',hp:350,atk:50,def:30,boss:true}};
test('live prison preserves base values and applies the floor and global curves',()=>{
 assert.equal(P.multiplier(1),1);assert.equal(P.multiplier(2),1.026);assert.ok(Math.abs(P.multiplier(3)-1.026**2)<1e-12);assert(P.multiplier(100)>30&&P.multiplier(100)<35);
 assert.equal(P.minimumEntryLevel(99),1);assert.equal(P.minimumEntryLevel(100),200);
 assert(!P.canEnter({level:199,impelDown:{cleared:99}},100));assert(P.canEnter({level:200,impelDown:{cleared:99}},100));
 const scaled=P.scaleMonster(catalog.bandit,2);assert.deepEqual([scaled.hp,scaled.atk,scaled.def,scaled.attributePoints],[185,30,18,15]);assert.equal(catalog.bandit.hp,100);
 for(let f=1;f<=100;f++)assert.ok(Number.isFinite(P.multiplier(f)));
 assert.equal(P.available,true);
});
test('normal floors draw exactly one existing common and every fifth floor uses the boss hook',()=>{
 assert.equal(typeof P.createRun,'function');let draws=0,bosses=[];const run=P.createRun({catalog,random:()=>{draws++;return .99;},spawnBoss:f=>{bosses.push(f);return {type:'boss',...catalog.boss};}});
 assert.equal(run.currentFloor,1);
 for(let f=1;f<=10;f++){
  const enemy=run.startFloor();assert.equal(run.startFloor(),enemy,'a repeated start must reuse the single encounter');assert.equal(enemy.type,f%5===0?'boss':'spirit');
  assert.equal(run.defeat('wrong'),false);assert.equal(run.defeat(enemy.token),true);assert.equal(run.defeat(enemy.token),false);run.advance();assert.equal(run.currentFloor,f+1);
 }
 assert.equal(draws,8);assert.deepEqual(bosses,[5,10]);assert.equal(catalog.spirit.hp,200);
});
test('the elite uses an existing sprite and receives its boss multiplier once',()=>{
 assert.equal(typeof P.spawnImpelDownBoss,'function');const boss=P.spawnImpelDownBoss(5,catalog);
 assert.equal(boss.type,'bandit');assert.equal(boss.prisonElite,true);assert(P.scaleMonster(boss,5).hp>P.scaleMonster(catalog.bandit,5).hp);
});
