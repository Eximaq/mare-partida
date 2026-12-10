'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const D=require('../duel-combat.cjs'),E=require('../world-battle.cjs'),C=require('../character-system.js');
const T=require('../talent-system.js'),P=require('../akuma-passives.js');
function input(classId='sword',fruitId=null,extra={}){
 const base={...C.derive({classId,level:30},E.catalog.classes[classId],E.catalog.factions.pirate,{attack:0,defense:0,hp:0}),
  physical:400,elemental:400,attack:400,maxHP:10000,maxEnergy:2000,healthRegen:0,vitalityHealthRegen:0,vitalityRegenRate:0,energyRegen:0,
  accuracy:1,crit:0,evasion:0,defense:0,magicDefense:0,mitigation:0,impactResistancePercent:0,speed:1,range:200};
 return {classId,factionId:'pirate',level:30,stats:fruitId?P.apply(base,fruitId):base,baseStats:base,fruitId,build:T.empty(),
  preferences:{autoHealthPotion:false,autoManaPotion:false},potions:2,manaPotions:2,...extra};
}
function fixture({classId='sword',fruitId=null,opponentFruit=null,rules={allowAkuma:true,allowPotions:true},extra={},gap=40}={}){
 const inputs={a:input(classId,fruitId,extra),b:input('sword',opponentFruit)},match=D.create('a','b',100000,inputs,rules);
 match.phase='active';match.startsAt=100000;match.endsAt=190000;
 const a=match.actors.a,b=match.actors.b;b.hero.x=a.hero.x+gap;b.hero.y=a.hero.y;
 const step=(ms=50)=>D.step(match,match.tick+ms,()=>Infinity,()=>.5);
 const act=(action,payload={},id='a')=>D.act(match,id,{action,payload},match.tick);
 const drain=()=>{for(let i=0;i<50&&(a.battle.pending||a.battle.skillJob||a.battle.fruit?.job||a.battle.projectiles.length);i++)step();};
 return {match,inputs,a,b,step,act,drain};
}
test('a duel never starts, pursues, transforms or casts without player intent, including stale auto preferences',()=>{
 const f=fixture({fruitId:'akuma_inu_dachshund'}),before=structuredClone(f.inputs),origin={...f.a.hero},hp=f.b.hp;
 f.a.battle.auto=f.a.battle.autoSkills=true;f.a.battle.haki.auto='armament';f.a.battle.targetId='b';
 f.step(3000);
 assert.equal(f.a.battle.auto,false);assert.equal(f.a.battle.autoSkills,false);assert.equal(f.a.battle.fruit.transformed,false);
 assert.equal(f.a.battle.hakiRuntime.active,null);assert.equal(f.b.hp,hp);assert.deepEqual(f.a.hero,origin);
 assert.equal(f.a.battle.events.some(e=>['attack','skill','fruitPose'].includes(e.type)),false);
 assert.deepEqual(f.inputs,before,'the original world inputs remain isolated');
 assert.deepEqual(f.act('battle.auto',{enabled:true}),{error:'duel_auto_forbidden'});
});
test('target selection never attacks; one explicit strike uses the Coliseu 25% damage scale',()=>{
 const f=fixture(),hp=f.b.hp;assert.deepEqual(f.act('battle.target',{targetId:'b'}),{ok:true});f.step(1000);assert.equal(f.b.hp,hp);
 assert.deepEqual(f.act('duel.execute',{op:'attack',targetId:'b'}),{ok:true});assert.equal(f.b.hp,hp);f.step(100);assert.equal(f.b.hp,hp);
 f.drain();assert.equal(hp-f.b.hp,101,'404 authored damage is reduced once to 101');
 assert.equal(f.a.battle.events.filter(e=>e.type==='damage').length,1);f.step(3000);assert.equal(hp-f.b.hp,101);
 assert.deepEqual(f.a.battle.mobs,[]);assert.equal(f.a.battle.respawn,0);
});
test('north-facing gunner basic attacks emit a pose and a real projectile before impact',()=>{
 const f=fixture({classId:'gunner',gap:150});f.b.hero.x=f.a.hero.x;f.b.hero.y=f.a.hero.y-150;
 assert.deepEqual(f.act('duel.execute',{op:'attack',targetId:'b'}),{ok:true});
 const pose=f.a.battle.events.find(e=>e.type==='attack');assert.equal(pose.direction,'back');assert.equal(pose.id,'b');
 for(let i=0;i<30&&!f.a.battle.events.some(e=>e.type==='projectile');i++)f.step();
 const launch=f.a.battle.events.find(e=>e.type==='projectile');assert.ok(launch);assert.equal(launch.attackSeq,pose.seq);assert.equal(launch.id,'b');
 assert.equal(f.b.hp,10000);assert.ok(f.a.battle.projectiles.length);f.drain();assert.ok(f.b.hp<10000);
});
test('manual class skills share authoritative damage, pose and cooldown timing',()=>{
 const f=fixture();f.act('battle.target',{targetId:'b'});assert.deepEqual(f.act('battle.skill',{index:0}),{ok:true});
 assert.equal(f.b.hp,10000);assert.ok(f.a.battle.cooldowns[0]>0);f.drain();assert.equal(10000-f.b.hp,252);
 const hit=f.a.battle.events.find(e=>e.type==='damage');assert.equal(hit.skillIndex,0);assert.equal(hit.source,'class');
 assert.equal(hit.attackSeq,f.a.battle.events.find(e=>e.type==='skill').seq);assert.ok(f.act('battle.skill',{index:0}).error);
});
test('an interrupted self skill never emits a confirmed effect',()=>{
 const f=fixture({classId:'healer'});f.a.battle.hp=4000;assert.deepEqual(f.act('battle.skill',{index:0}),{ok:true});
 f.a.control.talentControl={type:'stun',remaining:2};f.step(1000);
 assert.equal(f.a.battle.skillJob,null);assert.equal(f.a.battle.events.some(e=>e.type==='skillEffect'),false);
 assert.equal(f.a.battle.hp,4000);assert.ok(f.a.battle.peerPoseFloor>0);
});
for(const kind of ['basic','class','fruit'])test('catch-up reaches the exact command time before a new '+kind+' wind-up',()=>{
 const f=fixture({fruitId:kind==='fruit'?'akuma_mera_mera':null}),issued=100427;
 D.step(f.match,issued,()=>Infinity,()=>.5);assert.equal(f.match.tick,issued);
 f.act('battle.target',{targetId:'b'});
 const cmd=kind==='basic'?['duel.execute',{op:'attack',targetId:'b'}]:kind==='class'?['battle.skill',{index:0}]:['fruit.cast',{key:'1'}];
 assert.deepEqual(f.act(...cmd),{ok:true});const hp=f.b.hp;
 f.step(1);assert.equal(f.b.hp,hp);assert.equal(f.match.tick,issued+1);
 const history=new Map();for(let i=0;i<40;i++){f.step(50);for(const e of f.a.battle.events)history.set(e.seq,e);}
 const events=[...history.values()].filter(e=>['attack','skill','fruitPose','projectile','damage'].includes(e.type));
 assert.ok(events.some(e=>e.type==='damage'));
 for(const e of events){if(Number.isFinite(e.at))assert.ok(e.at>=issued);if(Number.isFinite(e.startedAt))assert.ok(e.startedAt>=issued);}
});
test('disabled Akuma removes passives and refuses casts, transformations and summon movement',()=>{
 const f=fixture({fruitId:'akuma_inu_dachshund',rules:{allowAkuma:false,allowPotions:true}});
 assert.equal(f.a.fruitId,null);assert.equal(f.a.battle.fruit.id,null);
 assert.equal(D.context(f.match,'a',f.match.tick).stats.physical,f.a.baseStats.physical);
 for(const [action,payload] of [['fruit.cast',{key:'1'}],['fruit.transform',{enabled:true}],['fruit.move',{x:100,y:100}]])
  assert.deepEqual(f.act(action,payload),{error:'duel_akuma_forbidden'});
});
test('allowed fruit casts preserve body poses and confirmed damage through the shared worker',()=>{
 const f=fixture({fruitId:'akuma_mera_mera'});f.act('battle.target',{targetId:'b'});assert.deepEqual(f.act('fruit.cast',{key:'1'}),{ok:true});
 assert.equal(f.b.hp,10000);const history=new Map();for(let i=0;i<35;i++){f.step();for(const e of f.a.battle.events)history.set(e.seq,e);}
 assert.ok([...history.values()].some(e=>e.type==='fruitPose'));assert.ok([...history.values()].some(e=>e.type==='damage'&&e.id==='b'));
 assert.ok(f.b.hp<10000);assert.ok(Object.keys(f.a.battle.fruit.cooldowns).length);
});
test('Doku gas prevents a blinded opponent from attacking while allowing escape movement',()=>{
 const f=fixture({fruitId:'akuma_doku_doku'});f.act('battle.target',{targetId:'b'});assert.deepEqual(f.act('fruit.cast',{key:'2'}),{ok:true});
 for(let i=0;i<40&&!globalThis.MareRankA.attackBlocked(f.b.control,f.match.tick/1000);i++)f.step();
 assert.equal(globalThis.MareRankA.attackBlocked(f.b.control,f.match.tick/1000),true,'actual gas applies blind');
 assert.deepEqual(f.act('duel.execute',{op:'attack',targetId:'a'},'b'),{error:'battle_controlled'});
 const x=f.b.hero.x;assert.deepEqual(f.act('world.move',{x:x+70,y:f.b.hero.y},'b'),{ok:true});f.step(100);assert.ok(f.b.hero.x>x);
});
test('Yami Black Hole applies its authored eighty percent slow to manual movement',()=>{
 const f=fixture({fruitId:'akuma_yami_yami'});assert.deepEqual(f.act('fruit.cast',{key:'2'}),{ok:true});
 for(let i=0;i<30&&globalThis.MareRankA.slowFactor(f.b.control,f.match.tick/1000)===1;i++)f.step();
 assert.equal(globalThis.MareRankA.slowFactor(f.b.control,f.match.tick/1000),.2);
 const x=f.b.hero.x,speed=D.context(f.match,'b',f.match.tick).stats.moveSpeed;
 assert.deepEqual(f.act('world.move',{x:x+100,y:f.b.hero.y},'b'),{ok:true});f.step(100);
 assert.ok(Math.abs(f.b.hero.x-x-speed*.2*.1)<.001);
});
for(const allowed of [false,true])test('potion terms '+allowed+' control automatic use and account for stock once',()=>{
 const f=fixture({rules:{allowAkuma:true,allowPotions:allowed},extra:{potions:1,manaPotions:1,preferences:{autoHealthPotion:true,autoManaPotion:true}}});
 f.a.battle.hp=100;f.a.battle.energy=1;f.step(50);
 assert.equal(f.a.consumedPotions.health,allowed?1:0);assert.equal(f.a.battle.hp,allowed?2600:100);
 assert.equal(f.a.potions,1,'input stock is not decremented a second time');f.step(3000);
 assert.equal(f.a.consumedPotions.health,allowed?1:0);assert.equal(f.a.consumedPotions.energy,allowed?1:0);
 assert.equal(D.context(f.match,'a',f.match.tick).potions,0);assert.equal(f.a.battle.auto,false);
});
test('movement retains already released projectiles, cooldowns and target',()=>{
 const f=fixture({classId:'gunner',gap:160});f.act('duel.execute',{op:'attack',targetId:'b'});
 for(let i=0;i<40&&!f.a.battle.projectiles.length;i++)f.step();assert.ok(f.a.battle.projectiles.length);
 const target=f.a.battle.targetId;assert.deepEqual(f.act('world.move',{x:f.a.hero.x,y:f.a.hero.y+100}),{ok:true});
 assert.equal(f.a.battle.targetId,target);assert.ok(f.a.battle.projectiles.length);f.drain();assert.ok(f.b.hp<10000);
});
test('invalid targets and dead participants cannot attack or respawn in the duel',()=>{
 const f=fixture();assert.deepEqual(f.act('duel.execute',{op:'attack',targetId:'stranger'}),{error:'battle_target_missing'});
 assert.deepEqual(f.act('duel.execute',{op:'attack',targetId:'a'}),{error:'battle_target_missing'});
 f.a.battle.hp=0;assert.deepEqual(f.act('duel.execute',{op:'attack',targetId:'b'}),{error:'duel_not_active'});
 f.step(5000);assert.equal(f.a.battle.hp,0);assert.equal(f.b.hp,10000);
});
test('two rooms sharing input data never share health, cooldowns, positions or potion state',()=>{
 const f=fixture(),other=D.create('a','b',100000,f.inputs,{allowAkuma:true,allowPotions:true}),before=structuredClone(other);
 f.act('duel.execute',{op:'attack',targetId:'b'});f.drain();f.a.consumedPotions.health++;
 assert.deepEqual(other,before);assert.equal(f.inputs.a.stats.maxHP,10000);
 assert.deepEqual(D.targets(f.match,'a',f.match.tick).map(x=>[x.id,x.source]),[['b','duel']]);
});
test('already-derived equipment-set stats remain active and are never applied twice in a duel',()=>{
 const Forge=require('../forge-system.js'),items=require('../item-catalog.js').create({forge:Forge,prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:require('../akuma-system.js'),hakiProgression:require('../haki-progression.js')}).items;
 const eq=Object.fromEntries([129,130].map(def=>[items[def].slot,{id:'piece-'+def,def,level:5,plus:0,rarity:items[def].rarity,potential:50,extras:[],sockets:[]}]));
 const gear=Forge.aggregate(eq,items),derive=g=>C.derive({classId:'sword',level:30},E.catalog.classes.sword,E.catalog.factions.pirate,g);
 const plain=derive({...gear,setBonuses:{}}),stats=derive(gear);assert.ok(Math.abs(stats.physical-plain.physical*1.02)<1e-8);
 const f=fixture({extra:{stats,baseStats:structuredClone(stats)}});f.step(500);
 assert.equal(D.context(f.match,'a',f.match.tick).stats.physical,stats.physical);assert.equal(f.a.battle.hp,stats.maxHP);
});
test('a projectile reflected into a frozen caster consumes its frozen state only once',()=>{
 const f=fixture({classId:'gunner',opponentFruit:'akuma_supa_supa',gap:160});
 assert.deepEqual(f.act('duel.execute',{op:'attack',targetId:'b'}),{ok:true});
 for(let i=0;i<30&&!f.a.battle.projectiles.length;i++)f.step();assert.ok(f.a.battle.projectiles.length);
 f.a.control.rankSFreezeUntil=110;f.a.control.rankSFreezePower=400;
 for(let i=0;i<10&&f.a.control.rankSFreezeUntil>0;i++)f.step(50);
 assert.equal(f.a.control.rankSFreezeUntil,0);const hp=f.a.hp;assert.ok(hp<10000);
 f.step(1000);assert.equal(f.a.hp,hp,'already-consumed freeze cannot burst on a later tick');
});
