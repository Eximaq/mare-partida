'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),P=require('../prison-system.js');
const catalog={bandit:{name:'Corsário',hp:100,atk:20,def:10,boss:false},spirit:{name:'Sentinela',hp:200,atk:30,def:20},boss:{name:'Guardião',hp:350,atk:50,def:30,boss:true}};
test('live prison uses the floor curve and keeps the final level gate',()=>{
 assert.equal(P.minimumEntryLevel(99),1);assert.equal(P.minimumEntryLevel(100),200);
 assert(!P.canEnter({level:199,impelDown:{cleared:99}},100));assert(P.canEnter({level:200,impelDown:{cleared:99}},100));
 const first=P.scaleMonster(catalog.spirit,1),next=P.scaleMonster(catalog.bandit,2);
 assert.deepEqual([first.hp,first.atk,first.def,first.magicDefense],[370,25,13,10]);
 assert.deepEqual([next.hp,next.atk,next.def,next.magicDefense],[416,28,14,11]);
 assert.equal(catalog.bandit.hp,100);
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
test('the guardian keeps its identity within the same ascending curve',()=>{
 assert.equal(typeof P.spawnImpelDownBoss,'function');const boss=P.spawnImpelDownBoss(5,catalog);
 assert.equal(boss.type,'bandit');assert.equal(boss.prisonElite,true);assert(P.scaleMonster(boss,5).hp>P.scaleMonster(catalog.spirit,4).hp);assert(P.scaleMonster(boss,5).hp<P.scaleMonster(catalog.bandit,6).hp);
});
