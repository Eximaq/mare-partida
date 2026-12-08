'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const E=require('../world-battle.cjs'),C=require('../character-system.js'),T=require('../talent-system.js');
function fixture(classId='gunner',keystone=null,ultimate=null){
 const stats={...C.derive({classId,level:20},E.catalog.classes[classId],E.catalog.factions.pirate,{attack:0,defense:0,hp:0}),
  physical:400,elemental:400,attack:400,maxHP:2000,maxEnergy:2000,healthRegen:0,vitalityHealthRegen:0,vitalityRegenRate:0,energyRegen:0,accuracy:1,crit:0,evasion:0,defense:0,magicDefense:0,range:180,speed:1};
 const b=E.create(null,stats,1000,()=>.5);b.area='beach';b.auto=b.autoSkills=false;
 const target={id:'first',x:1030,y:1000,alive:true,hp:10000,maxHP:10000,defense:0,magicDefense:0,evasion:0,source:'duel',type:'fighter',reach:40};
 b.mobs=[target,{...target,id:'second',x:1070}];b.targetId=target.id;
 const hero={x:1000,y:1000,direction:'right'},nav={map:{spawn:hero,width:3072,height:2304},walkable:()=>true,projectileClear:()=>true};
 const context={hero,nav,stats,baseStats:stats,classId,factionId:'pirate',level:20,build:{...T.empty(),keystone,ultimate},rng:()=>.1,shared:{actorId:'caster',owns:()=>false}};
 let now=1000;const step=(dt=.05)=>E.step(b,{...context,now:now+=dt*1000,dt});
 return {b,stats,target,context,step};
}
for(const [keystone,ultimate] of [['pierce',null],[null,'ricochet']])test((keystone||ultimate)+' emits a confirmed secondary launch and correlates its impact without extra damage',()=>{
 const f=fixture('gunner',keystone,ultimate);f.b.pending={targetId:'first',remaining:0,attackSeq:1};f.b.seq=1;
 const history=new Map();for(let i=0;i<50;i++){f.step();for(const e of f.b.events)history.set(e.seq,e);}
 const events=[...history.values()],launch=events.find(e=>e.type==='projectile'&&e.source==='talent');
 assert.ok(launch,'secondary talent projectile must be visible to the remote renderer');
 assert.equal(launch.kind,'gunner');assert.equal(launch.x,1030);assert.equal(launch.y,1000);
 assert.equal(launch.attackSeq,launch.seq);
 const impact=events.find(e=>e.type==='damage'&&e.attackSeq===launch.attackSeq&&e.id===launch.id);
 assert.ok(impact,'secondary impact must correlate with its launch');assert.ok(impact.at>=launch.at);
 assert.equal(f.b.mobs.find(m=>m.id===launch.id).hp,10000-events.filter(e=>e.type==='damage'&&e.id===launch.id).reduce((n,e)=>n+e.amount,0));
 assert.equal(events.filter(e=>e.type==='attack').length,0,'secondary presentation never initiates another basic attack');
});
test('an explicit basic attack uses the authored wind-up without enabling automatic combat',()=>{
 const f=fixture('sword');assert.equal(typeof E.attack,'function','the engine must expose a manual attack entry point');
 assert.equal(E.attack(f.b,{...f.context,now:1000}),true);assert.equal(f.b.auto,false);
 assert.equal(f.target.hp,10000);assert.equal(f.b.events.at(-1).type,'attack');
 f.step(.2);assert.equal(f.target.hp,10000);for(let i=0;i<20&&f.b.pending;i++)f.step();assert.ok(f.target.hp<10000);
 const hp=f.target.hp;for(let i=0;i<20;i++)f.step(.1);assert.equal(f.target.hp,hp);
});
for(const [classId,index] of [['cyborg',1],['healer',0],['healer',1]])test(classId+' self skill '+index+' emits its effect only after the authoritative resolution',()=>{
 const f=fixture(classId);f.b.hp=1000;assert.equal(E.skill(f.b,index,{...f.context,now:1000}),true);
 assert.equal(f.b.events.some(e=>e.type==='skillEffect'),false);
 for(let i=0;i<20;i++)f.step();
 const effects=f.b.events.filter(e=>e.type==='skillEffect');assert.equal(effects.length,1);
 assert.equal(effects[0].id,'caster');assert.equal(effects[0].source,'class');assert.equal(effects[0].skillIndex,index);
 assert.ok(effects[0].at>1000);assert.ok(Number.isInteger(effects[0].attackSeq));
});
test('the exact equipment-set main signature upgrades without restarting saved combat',()=>{
 const f=fixture('sword');f.b.rulesHash='c1995229603f9d71f6dbb157d8533b99213562f212caf4af14b7dcd57c6c5345';
 f.b.hp=901;f.b.cooldowns=[3.5,7];f.target.hp=9990;f.b.pending={targetId:'first',remaining:.25,attackSeq:12};
 f.b.potionReadyAt=5000;f.b.wearConfirmed=['existing-receipt'];
 const expected=structuredClone({...f.b,rulesHash:E.rulesHash});E.upgradeBalance(f.b);assert.deepEqual(f.b,expected);
 E.upgradeBalance(f.b);assert.deepEqual(f.b,expected,'migration is idempotent');
});
