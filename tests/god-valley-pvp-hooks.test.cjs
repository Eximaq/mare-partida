'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const E=require('../world-battle.cjs');
const chars=require('../character-system.js');
const catalog=require('../character-catalog.js').create({characters:chars});
function fixture(){
 const derived=chars.derive({classId:'sword',level:20,attributes:chars.empty()},catalog.classes.sword,catalog.factions.pirate,{attack:0,defense:0,hp:0});
 const stats={...derived,maxHP:100,maxEnergy:100,mitigation:0,impactResistancePercent:0,protection:0};
 const b=E.create(null,stats,1000);b.area='good-valley';b.auto=false;b.autoSkills=false;b.hp=50;
 const c={stats,classId:'sword',factionId:'pirate',level:20,hero:{x:100,y:100,direction:'front'},now:1000,dt:0,rng:()=>.99,shared:{actorId:'self',owns:()=>false},nav:{map:{spawn:{x:10,y:10},width:1000,height:1000},walkable:()=>true,projectileClear:()=>true}};
 return {b,c};
}
test('PvP impacts apply actual HP loss and report the originating player without monster loot',()=>{
 const {b,c}=fixture(),received=[];
 const source={id:'enemy',alive:true,hp:100,maxHP:100,x:120,y:100,source:'god-valley',type:'fighter',reach:80};
 const r=E.step(b,{...c,pvp:{impacts:[{source,amount:30,physical:true}],hit(){},received:(s,n)=>received.push([s.id,n])}});
 assert.equal(b.hp,20);
 assert.deepEqual(received,[['enemy',30]]);
 assert.deepEqual(r.kills,[]);
});
test('PvP overkill credits only actual damage and uses the arena respawn delay',()=>{
 const {b,c}=fixture(),received=[];
 b.hp=20;
 const source={id:'enemy',alive:true,hp:100,maxHP:100,x:120,y:100,source:'god-valley',type:'fighter',reach:80};
 E.step(b,{...c,pvp:{respawnSeconds:15,impacts:[{source,amount:500,physical:true}],hit(){},received:(_,n)=>received.push(n)}});
 assert.equal(b.hp,0);
 assert.equal(b.respawn,15);
 assert.deepEqual(received,[20]);
});
test('PvP healing telemetry distinguishes regeneration from a consumed potion',()=>{
 const {b,c}=fixture(),heals=[];
 c.stats.healthRegen=2;c.stats.vitalityHealthRegen=0;b.hp=10;
 const r=E.step(b,{...c,dt:.05,now:1050,potions:1,preferences:{autoHealthPotion:true,healthPotionPercent:70},pvp:{hit(){},healed:(n,meta)=>heals.push([n,meta.reason])}});
 assert.equal(r.potionsUsed,1);
 assert(heals.some(([n,reason])=>n>0&&reason==='regen'));
 assert(heals.some(([n,reason])=>n>0&&reason==='potion'));
});
test('Phoenix passive recovery updates PvP wounds without granting active-healing credit',()=>{
 const {b,c}=fixture(),heals=[];
 c.fruitId='akuma_tori_phoenix';c.stats.healthRegen=0;c.stats.vitalityHealthRegen=0;
 E.combatStats(b,c);b.fruit.effects.phoenixElapsed=9.95;b.hp=10;
 E.step(b,{...c,dt:.05,now:1050,pvp:{hit(){},healed:(n,meta)=>heals.push([n,meta.reason])}});
 assert(b.hp>10);
 assert(heals.some(([n,reason])=>n===2.5&&reason==='regen'),'the 10% passive pulse uses the shared 25% PvP recovery scale');
 assert.equal(heals.some(([,reason])=>reason==='fruit'),false);
});
