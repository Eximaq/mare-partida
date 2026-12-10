'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const E=require('../world-battle.cjs'),C=require('../character-system.js'),F=require('../forge-system.js');
const releases={
 'immediate-response PvP release 43186ad':'0e82b0547b4581f8b582a3b708b724643bca8ed544f927877df19a14f377e3ce',
 'main before inventory and Dachshund updates':'018214cd6b065b8c5f1a03111b3ed7ee18821c441ea8a53e6734d7affc1795aa',
 'current main including inventory and Dachshund updates':'f714d6ebd9c37b9767839c0c98268559a611824e888501282342bd7ca9ac3518',
 'original manual Duel release':'147a3dc36320981b0faebda8d1e98e2839ec3a80c6f30c091a0ad63aea20766d',
};
for(const [release,hash] of Object.entries(releases))test('PvP movement upgrade preserves the complete live hunt from '+release,()=>{
 const stats=C.derive({classId:'sword',level:40},E.catalog.classes.sword,E.catalog.factions.pirate,F.aggregate({},[]));
 const battle=E.create('beach',stats,100000,()=>.5);
 Object.assign(battle,{rulesHash:hash,hp:81,energy:37,auto:false,autoSkills:true,
  targetId:battle.mobs[0].id,attackClock:.35,nextBasicAt:100950,actionLockUntil:100700,
  pending:{targetId:battle.mobs[0].id,remaining:.3},cooldowns:[2.3,5.7],
  potionCooldownUntil:109000,manaPotionCooldownUntil:109000,manualPath:[{x:100,y:200}],
  lastCommandId:'already-applied-command',lootReceipts:['already-granted-loot']});
 const before=structuredClone(battle);E.upgradeBalance(battle);
 assert.equal(battle.rulesHash,E.rulesHash,'known published source hashes must be recognized');
 assert.deepEqual(battle,{...before,rulesHash:E.rulesHash},'resources, queued impacts, timers and receipt identities must survive');
});
