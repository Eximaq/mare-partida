'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const E=require('../world-battle.cjs');
const C=require('../character-system.js');

// f7e658a (#470), calculated from its 100 signed sources, before the
// presentation-only integration. Losing this predecessor blocks saved fights.
const deployedRules='fe6754cb5f62e47b4942337244639b0c552de4036aad31824054df211f67464c';
// f6fd284, after #499 and the consolidated presentation work, immediately
// before adding bounded area-projectile history.
const beforeBarrageHistory='8c1a00f0d5e307447845cd83ea6c2ff9c0a80826fe69426b6b9c49b54dc1e8d4';

for(const [revision,hash]of [['Coliseu-era',deployedRules],['pre-barrage-history',beforeBarrageHistory]])test('the '+revision+' fight survives presentation upgrade byte-for-byte except its signature',()=>{
 const stats=C.derive({classId:'gunner',level:60,attributes:C.empty()},E.catalog.classes.gunner,E.catalog.factions.pirate,{attack:0,defense:0,hp:0});
 const b=E.create('beach',stats,1730000000000,()=>.5),target=b.mobs[0];
 Object.assign(b,{rulesHash:hash,hp:137,energy:83,auto:false,autoSkills:false,
  attackClock:.413,cooldowns:[2.75,8.125],potionReadyAt:1730000003456,
  targetId:target.id,pending:{targetId:target.id,remaining:.217},
  contributions:{observer:{damage:0,healing:0},attacker:{damage:391,healing:21}},
  rewardReceipt:{id:'already-credited',receivedAt:1730000000100},
  events:[{id:'saved-impact',type:'hurt',at:1730000000150,amount:19}],
  projectiles:[{id:'in-flight-shot',targetId:target.id,x:target.x-31,y:target.y,remaining:.19}]});
 Object.assign(target,{hp:target.maxHP-7,x:target.x+3,engaged:true,attackClock:.29,
  action:{id:'pending-boss-hit',startedAt:1730000000000,impactAt:1730000000450,endAt:1730000000850}});
 const snapshot=JSON.parse(JSON.stringify(b));
 const expected={...structuredClone(snapshot),rulesHash:E.rulesHash};
 E.upgradeBalance(snapshot);
 assert.deepEqual(snapshot,expected,'HP, clocks, RNG/state, pending hits and receipts must survive the compatible release');
 E.upgradeBalance(snapshot);
 assert.deepEqual(snapshot,expected,'reading the upgraded fight again must be idempotent');
});

test('presentation compatibility does not accept an unrecognized combat revision',()=>{
 const b={rulesHash:'not-a-known-deployed-revision',hp:13,energy:7,mobs:[],pending:{remaining:.4}};
 const before=structuredClone(b);E.upgradeBalance(b);assert.deepEqual(b,before);
});
