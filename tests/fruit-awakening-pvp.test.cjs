'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const D=require('../duel-combat.cjs'),E=require('../world-battle.cjs'),C=require('../character-system.js'),P=require('../akuma-passives.js');
function fixture(fruitId,opponentFruit=null){
 function input(id){const base={...C.derive({classId:'sword',level:30},E.catalog.classes.sword,E.catalog.factions.pirate,{attack:0,defense:0,hp:0}),fruitTier:5,physical:100,attack:100,elemental:0,defense:100,magicDefense:100,maxHP:10000,maxEnergy:1000,speed:1,range:96,crit:0,evasion:0,accuracy:1,mitigation:0,impactResistancePercent:0,healthRegen:0,vitalityHealthRegen:0,vitalityRegenRate:0,energyRegen:0};return {classId:'sword',factionId:'pirate',level:30,fruitId:id,baseStats:base,stats:P.apply(base,id,{tier:5}),build:require('../talent-system.js').empty(),preferences:{autoHealthPotion:false,autoManaPotion:false}};}
 const inputs={a:input(fruitId),b:input(opponentFruit)},match=D.create('a','b',100000,inputs,{allowAkuma:true,allowPotions:false});match.phase='active';match.startsAt=100000;match.endsAt=190000;
 const a=match.actors.a,b=match.actors.b;b.hero.x=a.hero.x+40;b.hero.y=a.hero.y;
 const act=(action,payload={},id='a')=>D.act(match,id,{action,payload},match.tick),step=ms=>D.step(match,match.tick+ms,()=>Infinity,()=>.5);
 act('battle.target',{targetId:'b'});act('battle.target',{targetId:'a'},'b');return {match,a,b,act,step};
}
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
test('awakened Supa enters the PvP damage policy once and preserves the entry Tier snapshot',()=>{
 const f=fixture('akuma_supa_supa'),hp=f.b.battle.hp;
 assert.deepEqual(f.act('fruit.cast',{key:'1'}),{ok:true});f.step(400);
 close(hp-f.b.battle.hp,48);assert.equal(f.a.battle.fruit.tier,5);
 const copy=JSON.parse(JSON.stringify(f.match));assert.equal(copy.actors.a.baseStats.fruitTier,5);D.step(copy,copy.tick+50,()=>Infinity,()=>.5);assert.equal(copy.actors.a.battle.fruit.tier,5);
});
test('PvP incoming damage uses Girafa Tier mitigation after the mode policy',()=>{
 const f=fixture('akuma_supa_supa','akuma_ushi_giraffe');assert.deepEqual(f.act('fruit.transform',{enabled:true},'b'),{ok:true});assert.deepEqual(f.act('fruit.cast',{key:'2'},'b'),{ok:true});f.step(50);
 const hp=f.b.battle.hp;assert.deepEqual(f.act('fruit.cast',{key:'1'}),{ok:true});f.step(400);
 const sent=f.a.battle.events.filter(e=>e.type==='damage').at(-1).amount;close(hp-f.b.battle.hp,sent*.52);
});
test('Wolf Tier lifesteal heals from actual PvP HP lost without multiplying the passive twice',()=>{
 const f=fixture('akuma_inu_wolf');assert.deepEqual(f.act('fruit.transform',{enabled:true}),{ok:true});assert.deepEqual(f.act('fruit.cast',{key:'2'}),{ok:true});f.step(50);
 f.a.hp=f.a.battle.hp=5000;const hp=f.b.battle.hp;assert.deepEqual(f.act('duel.execute',{op:'attack',targetId:'b'}),{ok:true});f.step(1300);
 const dealt=hp-f.b.battle.hp;assert.ok(dealt>0);close(f.a.battle.hp-5000,dealt*.18);
});
test('Kobu Tier attack reduction reaches the player attacker in PvP',()=>{
 const f=fixture('akuma_kobu_kobu');assert.deepEqual(f.act('fruit.cast',{key:'2'}),{ok:true});f.step(400);
 assert.equal(f.b.control.kobuDebuffStrength,.24);
 const weakened=E.combatStats(f.b.battle,{...f.b,now:f.match.tick});close(weakened.physical,76);
});

test('collective PvP retains awakened Dachshund defense reduction between simulation ticks',()=>{
 const f=fixture('akuma_inu_dachshund'),K=require('../kingdom-war-combat.cjs'),nav=require('../coliseu-combat.cjs').navigation();
 const inputs=Object.fromEntries(Object.entries(f.match.actors).map(([id,a])=>[id,{classId:a.classId,factionId:a.factionId,level:a.level,stats:a.stats,baseStats:a.baseStats,fruitId:a.fruitId,build:a.build}]));
 const options={navigation:nav,spawn:(_,side)=>({...f.match.actors[side==='attack'?'a':'b'].hero})},actors=K.create(['a'],['b'],100000,'dressrosa-colosseum',inputs,options),a=actors.a,b=actors.b;
 for(const actor of Object.values(actors))actor.battle.autoSkills=false;
 a.battle.targetId='b';a.battle.mobs=[{...b.hero,id:'b',alive:true,hp:b.hp,defense:100,magicDefense:100}];
 const c={...a,now:100000,nav};assert.ok(E.fruitTransform(a.battle,true,c));assert.ok(E.fruitCast(a.battle,'3',c));
 const match={tick:100000,arena:'dressrosa-colosseum',actors};K.step(match,100050,()=>Infinity,()=>.5,options);
 close(b.control.zoanDefenseReduction,.06);close(b.control.zoanDefenseUntil,103.05);
 const saved=JSON.parse(JSON.stringify(match));K.step(saved,100100,()=>Infinity,()=>.5,options);
 close(saved.actors.b.control.zoanDefenseReduction,.06);
});
