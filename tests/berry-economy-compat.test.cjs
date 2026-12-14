'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const E=require('../world-battle.cjs');
const C=require('../character-system.js');

// Recorded on the prior PR (9bfefda) and main (ada5b32), respectively.
for(const predecessor of ['1c482e74b9fdc40f0c0d3761c8c2fc8ab46fc5e53dd2c100ac9c8dc02c2a13b4','65dc4cc0d736f39f0fcb3ff555535fb78883f3ea52ff012ab71b19938e5252ca'])
test(predecessor.slice(0,7)+' Berry prices resume the deployed fight with its build, timers and already credited loot intact',()=>{
 const player={classId:'gunner',level:60,attributes:{strength:30,dexterity:30,vitality:30,intelligence:30,spirit:30},gold:87654,
  talentBuilds:{gunner:{nodes:{'gunner-0-0':3},keystone:null,ultimate:null}},
  inventory:[{id:'loot-already-received',defIndex:8,forge:0}],attributeBuild:{automatic:true,goldBudget:0}};
 const stats=C.derive(player,E.catalog.classes.gunner,E.catalog.factions.pirate,{attack:0,defense:0,hp:0});
 const saved=JSON.parse(JSON.stringify(E.create('beach',stats,1730000000000,()=>.5))),target=saved.mobs[0];
 Object.assign(saved,{rulesHash:predecessor,hp:137,energy:83,auto:false,autoSkills:false,
  attackClock:.413,cooldowns:[2.75,8.125],potionReadyAt:1730000003456,
  targetId:target.id,pending:{targetId:target.id,remaining:.217},
  talents:structuredClone(player.talentBuilds.gunner),talentCooldowns:{gunner:1730000008000},
  contributions:{attacker:{damage:391,healing:21}},
  rewardReceipt:{id:'already-credited',receivedAt:1730000000100,gold:123},
  events:[{id:'saved-impact',type:'hurt',at:1730000000150,amount:19}],
  projectiles:[{id:'in-flight-shot',targetId:target.id,x:target.x-31,y:target.y,remaining:.19}]});
 Object.assign(target,{hp:target.maxHP-7,x:target.x+3,engaged:true,attackClock:.29,
  action:{id:'pending-hit',startedAt:1730000000000,impactAt:1730000000450,endAt:1730000000850}});
 Object.assign(saved.mobs[1],{alive:false,hp:0,respawnAt:1730000040000,rewarded:true});
 const before=structuredClone({player,battle:saved}),expected={...before.battle,rulesHash:E.rulesHash};
 E.upgradeBalance(saved);
 assert.deepEqual(saved,expected,'the economy upgrade must only change the known signature');
 assert.deepEqual(player,before.player,'saved money, purchased points and already awarded loot are not repriced');
 E.upgradeBalance(saved);
 assert.deepEqual(saved,expected,'repeated reads cannot reset an encounter or repeat a reward');
});

test('Berry compatibility keeps an unknown deployed ruleset blocked',()=>{
 const saved={rulesHash:'unrecognized-berry-predecessor',hp:13,energy:7,mobs:[],pending:{remaining:.4},rewardReceipt:{id:'credited'}};
 const before=structuredClone(saved);E.upgradeBalance(saved);assert.deepEqual(saved,before);
});
