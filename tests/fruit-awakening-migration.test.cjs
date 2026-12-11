'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const E=require('../world-battle.cjs'),C=require('../character-system.js');
const deployed='65dc4cc0d736f39f0fcb3ff555535fb78883f3ea52ff012ab71b19938e5252ca';
test('awakening upgrade keeps the deployed encounter resources, actions and reward ledger intact',()=>{
 const stats=C.derive({classId:'sword',level:30},E.catalog.classes.sword,E.catalog.factions.pirate,{attack:0,defense:0,hp:0}),b=E.create('beach',stats,1000,()=>.5);
 Object.assign(b,{rulesHash:deployed,hp:37,energy:9,potionCooldown:41000,cooldowns:[16000,25000],targetId:b.mobs[0].id,metrics:{seconds:40,damage:1234},pending:{targetId:b.mobs[0].id,impactAt:2050,wear:{id:'equipment-action'}},projectiles:[{targetId:b.mobs[0].id,damage:19,phase:'flying'}]});
 b.mobs[0].hp=13;b.mobs[0].x+=21;b.hunts.areas.beach.respawns.collected=50000;
 b.fruit={id:'akuma_supa_supa',transformed:false,cooldowns:{'akuma_supa_supa:1':30000},effects:{supaUntil:6},advanced:null,time:1000,job:{id:'akuma_supa_supa',key:'1',targetId:b.mobs[0].id,impactAt:2050}};
 const before=JSON.parse(JSON.stringify(b));E.upgradeBalance(b);
 assert.equal(b.rulesHash,E.rulesHash);assert.deepEqual({...b,rulesHash:deployed},before);
 const migrated=JSON.parse(JSON.stringify(b));E.upgradeBalance(b);assert.deepEqual(b,migrated,'reloading must not reapply migration');
 const current=E.combatStats(b,{classId:'sword',fruitId:'akuma_supa_supa',baseStats:stats,stats,now:1000});
 assert.equal(b.fruit.tier,1);assert.equal(current.physical,stats.physical+10);assert.equal(b.hp,37);assert.equal(b.energy,9);
});
