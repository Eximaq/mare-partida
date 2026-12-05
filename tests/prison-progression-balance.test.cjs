'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),P=require('../prison-system.js');

test('only sequential progress restricts entry, including the last floor for a low-level character',()=>{
 for(const floor of [1,10,11,30,31,50,51,75,76,99,100]){
  const game={level:1,impelDown:{cleared:floor-1,claimed:[]}};
  assert(P.canEnter(game,floor),`A level-one character can attempt their next unlocked floor ${floor}`);
  assert(!P.canEnter(game,floor+1),'An earlier victory cannot be skipped');
 }
 for(const floor of [0,-1,101,NaN,1.5])assert(!P.canEnter({level:200,impelDown:{cleared:0}},floor));
});

test('victory advances beyond the approximate level reference and grants each floor reward only once',()=>{
 const game={level:25,inventory:[],equipment:{},impelDown:{cleared:9,claimed:[],options:{autoAdvance:true,pauseBeforeBoss:false}}};
 const won=P.completeFloor(game,10,true,P.boxes);
 assert(won.ok);assert.equal(won.state.impelDown.cleared,10);
 assert.equal(won.state.inventory.length,1);assert.deepEqual(won.state.impelDown.claimed,[10]);
 assert.deepEqual(won.next,{floor:11,autoEnter:true});
 const next=P.completeFloor(won.state,11,true,P.boxes);
 assert(next.ok);assert.equal(next.state.impelDown.cleared,11);assert.deepEqual(next.state.impelDown.claimed,[10,11]);
 assert(!P.completeFloor(next.state,11,true,P.boxes).ok);
 assert.equal(game.impelDown.cleared,9);
});

test('a low-level character keeps old clears and can claim pending prizes and attempt the next floor',()=>{
 const game={level:1,inventory:[],equipment:{},impelDown:{cleared:75,claimed:[10],options:{autoAdvance:true,pauseBeforeBoss:false}}};
 const migrated=P.migrate(game);
 assert.equal(migrated.impelDown.cleared,75);assert.deepEqual(migrated.impelDown.claimed,[10]);
 assert(P.canInspect(migrated,75));assert(P.canEnter(migrated,76));assert.deepEqual(P.nextAction(migrated),{floor:76,autoEnter:true});
 const claimed=P.claimMilestone(migrated,75,P.boxes);
 assert(claimed.ok);assert.equal(claimed.state.impelDown.cleared,75);assert.deepEqual(claimed.state.impelDown.claimed,[10,75]);
 assert(!P.claimMilestone(claimed.state,75,P.boxes).ok);
});

test('the floor curve applies once while preserving the original monster resources',()=>{
 const base={hp:100,atk:20,def:10,speed:12,xp:33};
 for(const floor of [1,10,25,30,50,75,100]){
  const monster=P.scaleMonster(base,floor);
  assert.equal(monster.xp,33);
  assert.deepEqual(P.scaleMonster(monster,floor),monster,'reloading cannot multiply the increased curve again');
 }
 assert.deepEqual(base,{hp:100,atk:20,def:10,speed:12,xp:33});
});
