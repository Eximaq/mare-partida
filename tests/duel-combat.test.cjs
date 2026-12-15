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
for(const action of ['world.move','world.stop'])test('duel movement can preserve a newly selected opponent without starting an attack: '+action,()=>{
 const f=fixture(),x=f.a.hero.x,y=f.a.hero.y;
 assert.deepEqual(f.act(action,action==='world.move'?{x,y:y+80,targetId:'b'}:{targetId:'b'}),{ok:true});
 assert.equal(f.a.battle.targetId,'b');f.step(1000);
 assert.equal(f.b.hp,10000);assert.equal(f.a.battle.events.some(e=>e.type==='attack'),false);
 assert.equal(f.a.battle.auto,false);assert.equal(f.a.battle.autoSkills,false);
 assert.equal(f.a.hero.x,x);assert.equal(f.a.hero.y,action==='world.move'?y+80:y);
});
test('an obsolete or forged target cannot prevent accepted duel movement or acquire an outsider',()=>{
 const f=fixture(),at={x:f.a.hero.x,y:f.a.hero.y};
 assert.deepEqual(f.act('world.move',{x:at.x,y:at.y+80,targetId:'outsider'}),{ok:true});
 assert.equal(f.a.battle.targetId,null);f.step(1000);assert.equal(f.a.hero.y,at.y+80);
});
test('one manual click approaches a distant opponent and resolves only one strike',()=>{
 const f=fixture({gap:240}),origin=f.a.hero.x;
 f.a.stats.range=f.a.baseStats.range=45;f.a.stats.moveSpeed=f.a.baseStats.moveSpeed=120;
 assert.deepEqual(f.act('duel.execute',{op:'attack',targetId:'b'}),{ok:true});
 assert.equal(f.a.battle.pending,null);assert.ok(D.motion(f.match,'a').path.length);
 f.step(100);assert.ok(f.a.hero.x>origin);assert.equal(f.b.hp,10000);
 f.step(3900);assert.equal(f.b.hp,9892);assert.equal(f.a.battle.events.filter(e=>e.type==='attack').length,1);
 assert.equal(f.a.battle.auto,false);assert.equal(f.a.battle.autoSkills,false);
 assert.ok(Math.abs(f.b.hero.x-f.a.hero.x)>20,'approach stops at weapon range, not inside its opponent');
 const at=f.a.hero.x;f.step(3000);assert.equal(f.a.hero.x,at);assert.equal(f.b.hp,9892);
});
for(const action of ['world.move','world.stop','battle.target'])test('a later '+action+' replaces a pending click approach',()=>{
 const f=fixture({gap:240});f.a.stats.range=f.a.baseStats.range=45;
 assert.deepEqual(f.act('duel.execute',{op:'attack',targetId:'b'}),{ok:true});f.step(100);
 const at={x:f.a.hero.x,y:f.a.hero.y},payload=action==='world.move'?{x:at.x,y:at.y+80}:action==='battle.target'?{targetId:'b'}:{};
 assert.deepEqual(f.act(action,payload),{ok:true});f.step(4000);
 assert.equal(f.b.hp,10000);assert.equal(f.a.battle.events.some(e=>e.type==='attack'),false);
 assert.equal(f.a.hero.x,at.x);
});
test('a click approach follows a moving opponent at the authored speed',()=>{
 const f=fixture({gap:240});f.a.stats.range=f.a.baseStats.range=45;f.a.stats.moveSpeed=f.a.baseStats.moveSpeed=120;
 assert.deepEqual(f.act('duel.execute',{op:'attack',targetId:'b'}),{ok:true});f.step(300);
 f.b.hero.x+=70;f.b.hero.y+=40;const start={...f.a.hero};f.step(50);
 assert.ok(Math.hypot(f.a.hero.x-start.x,f.a.hero.y-start.y)<=6.001,'no teleport while retargeting');
 f.step(3900);assert.equal(f.b.hp,9892);assert.equal(f.a.battle.events.filter(e=>e.type==='attack').length,1);
});
test('approaching cannot bypass a pending strike cooldown or borrow elapsed wind-up time',()=>{
 const f=fixture({gap:240});f.a.stats.range=f.a.baseStats.range=45;f.a.stats.moveSpeed=f.a.baseStats.moveSpeed=500;
 f.a.battle.nextBasicAt=f.match.tick+1000;
 assert.deepEqual(f.act('duel.execute',{op:'attack',targetId:'b'}),{ok:true});f.step(500);
 assert.equal(f.a.battle.events.some(e=>e.type==='attack'),false);assert.equal(f.b.hp,10000);
 f.step(500);const pose=f.a.battle.events.find(e=>e.type==='attack');assert.equal(pose.startedAt,101000);
 assert.equal(f.a.battle.pending.remaining,.5);f.step(450);assert.equal(f.b.hp,10000);
 f.drain();assert.equal(f.b.hp,9892);f.step(2000);assert.equal(f.a.battle.events.filter(e=>e.type==='attack').length,1);
});
test('a click approach follows arena corners instead of crossing blocked geometry',()=>{
 const f=fixture({gap:240});f.a.stats.range=f.a.baseStats.range=45;
 Object.assign(f.a.hero,{x:1256,y:1270});Object.assign(f.b.hero,{x:1536,y:2200});
 assert.deepEqual(f.act('duel.execute',{op:'attack',targetId:'b'}),{ok:true});assert.ok(f.a.manualPath.length>1);
 let prior={...f.a.hero};
 for(let i=0;i<50;i++){
  f.step(50);assert.equal(D.navigation().walkable(f.a.hero.x,f.a.hero.y),true);
  assert.equal(D.navigation().clear(prior,f.a.hero),true);prior={...f.a.hero};
 }
 assert.equal(f.b.hp,10000,'a distant enemy cannot be damaged through the arena wall');
});
for(const condition of ['death','stun','freeze'])test('a pending click never attacks through '+condition,()=>{
 const f=fixture({gap:240});f.a.stats.range=f.a.baseStats.range=45;
 assert.deepEqual(f.act('duel.execute',{op:'attack',targetId:'b'}),{ok:true});f.step(100);
 if(condition==='death')f.b.battle.hp=0;
 else f.a.control=condition==='stun'?{stunRemaining:2}:{rankSFreezeUntil:104};
 const at={x:f.a.hero.x,y:f.a.hero.y};f.step(1000);
 assert.equal(f.a.battle.events.some(e=>e.type==='attack'),false);assert.deepEqual({x:f.a.hero.x,y:f.a.hero.y},at);
});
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
 f.drain();assert.equal(hp-f.b.hp,108,'404 base damage plus 7% melee, reduced once to 108');
 assert.equal(f.a.battle.events.filter(e=>e.type==='damage').length,1);f.step(3000);assert.equal(hp-f.b.hp,108);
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
 assert.equal(f.b.hp,10000);assert.ok(f.a.battle.cooldowns[0]>0);f.drain();assert.equal(10000-f.b.hp,270);
 const hit=f.a.battle.events.find(e=>e.type==='damage');assert.equal(hit.skillIndex,0);assert.equal(hit.source,'class');
 assert.equal(hit.attackSeq,f.a.battle.events.find(e=>e.type==='skill').seq);assert.ok(f.act('battle.skill',{index:0}).error);
});
test('an interrupted self skill never emits a confirmed effect',()=>{
 const f=fixture({classId:'healer'});f.a.battle.hp=4000;assert.deepEqual(f.act('battle.skill',{index:0}),{ok:true});
 f.a.control.talentControl={type:'stun',remaining:2};f.step(1000);
 assert.equal(f.a.battle.skillJob,null);assert.equal(f.a.battle.events.some(e=>e.type==='skillEffect'),false);
 assert.equal(f.a.battle.hp,4000);assert.ok(f.a.battle.peerPoseFloor>0);
});
test('manual duel secondary areas resolve without selecting an opponent and cancel without a false impact',()=>{
 for(const classId of ['sword','rogue','gunner','strategist']){
  const f=fixture({classId}),origin={x:f.a.hero.x,y:f.a.hero.y};
  assert.equal(f.a.battle.targetId,null);assert.deepEqual(f.act('battle.skill',{index:1}),{ok:true});
  assert.equal(f.b.hp,10000);assert.equal(f.a.battle.events.some(e=>e.type==='skillEffect'),false);
  f.drain();assert(f.b.hp<10000,classId);
  const effects=f.a.battle.events.filter(e=>e.type==='skillEffect');assert.equal(effects.length,1,classId);
  assert.equal(effects[0].id,'a');assert.deepEqual({x:effects[0].x,y:effects[0].y},origin);
  assert.equal(f.a.battle.auto,false);assert.equal(f.a.battle.autoSkills,false);
 }
 const cancelled=fixture();assert.deepEqual(cancelled.act('battle.skill',{index:1}),{ok:true});
 cancelled.a.control.talentControl={type:'stun',remaining:2};cancelled.step(1000);
 assert.equal(cancelled.b.hp,10000);assert.equal(cancelled.a.battle.skillJob,null);
 assert.equal(cancelled.a.battle.events.some(e=>e.type==='skillEffect'),false);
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
 assert.equal(f.a.consumedPotions.energy,0,'mana waits for the shared nine-second potion cooldown');
 f.step(5000);f.step(1000);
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

function walkingFixture(options){
 const f=fixture(options);f.a.stats.moveSpeed=f.a.baseStats.moveSpeed=120;return f;
}
test('a manual strike keeps the selected destination and walks during its wind-up',()=>{
 const f=walkingFixture(),origin={...f.a.hero};
 assert.deepEqual(f.act('world.move',{x:origin.x,y:origin.y+150}),{ok:true});
 assert.deepEqual(f.act('duel.execute',{op:'attack',targetId:'b'}),{ok:true});
 f.step(100);
 assert.equal(f.a.hero.y,origin.y+12,'120 pixels/second must continue during the attack');
 assert.equal(f.a.hero.moving,1);assert.ok(f.a.battle.pending);assert.equal(f.b.hp,10000);
 const destination=f.a.manualPath.at(-1);assert.deepEqual([destination.x,destination.y],[origin.x,origin.y+150]);
});
for(const kind of ['basic','class','fruit'])test('a moving duel '+kind+' accepts redirection without bypassing its cooldown or impact',()=>{
 const f=walkingFixture({fruitId:kind==='fruit'?'akuma_mera_mera':null}),origin={...f.a.hero};
 f.act('battle.target',{targetId:'b'});
 const command=kind==='basic'?['duel.execute',{op:'attack',targetId:'b'}]:kind==='class'?['battle.skill',{index:0}]:['fruit.cast',{key:'1'}];
 assert.deepEqual(f.act(...command),{ok:true});const energy=f.a.battle.energy;
 assert.deepEqual(f.act('world.move',{x:origin.x,y:origin.y+150}),{ok:true});f.step(100);
 assert.equal(f.a.hero.y,origin.y+12);assert.equal(f.b.hp,10000);
 assert.deepEqual(f.act('world.move',{x:origin.x,y:origin.y-150}),{ok:true});f.step(100);
 assert.equal(f.a.hero.y,origin.y);assert.ok(f.act(...command).error,'walking cannot reset the active action');
 assert.equal(f.a.battle.energy,energy);assert.equal(f.a.battle.auto,false);assert.equal(f.a.battle.autoSkills,false);
 f.step(1200);assert.ok(f.b.hp<10000,'the accepted action still resolves against an in-range target');
});
test('movement continues through a fruit recovery without replaying damage or resetting its cooldown',()=>{
 const f=walkingFixture({fruitId:'akuma_mera_mera'}),origin={...f.a.hero};
 f.act('battle.target',{targetId:'b'});assert.deepEqual(f.act('fruit.cast',{key:'1'}),{ok:true});
 f.step(300);assert.equal(f.a.battle.fruit.job,null);assert.ok(f.a.battle.actionLockUntil>f.match.tick);
 const cooldowns=structuredClone(f.a.battle.fruit.cooldowns),energy=f.a.battle.energy;
 f.act('world.move',{x:origin.x,y:origin.y+100});f.step(100);
 assert.equal(f.a.hero.y,origin.y+12);assert.deepEqual(f.a.battle.fruit.cooldowns,cooldowns);
 assert.equal(f.a.battle.energy,energy);assert.ok(f.act('fruit.cast',{key:'1'}).error);
 assert.equal(f.a.battle.events.filter(e=>e.type==='fruitPose').length,1);
});
test('both duel participants move during simultaneous attacks without waiting for each other',()=>{
 const f=walkingFixture(),a={...f.a.hero},b={...f.b.hero};f.b.stats.moveSpeed=f.b.baseStats.moveSpeed=120;
 assert.deepEqual(f.act('duel.execute',{op:'attack',targetId:'b'}),{ok:true});
 assert.deepEqual(f.act('duel.execute',{op:'attack',targetId:'a'},'b'),{ok:true});
 f.act('world.move',{x:a.x,y:a.y+100});f.act('world.move',{x:b.x,y:b.y+100},'b');f.step(100);
 assert.equal(f.a.hero.y,a.y+12);assert.equal(f.b.hero.y,b.y+12);
 assert.ok(f.a.battle.pending);assert.ok(f.b.battle.pending);assert.equal(f.a.hp,10000);assert.equal(f.b.hp,10000);
});
test('manual stop halts walking while the accepted strike resolves once',()=>{
 const f=walkingFixture(),origin={...f.a.hero};f.act('duel.execute',{op:'attack',targetId:'b'});
 f.act('world.move',{x:origin.x,y:origin.y+150});f.step(100);assert.equal(f.a.hero.y,origin.y+12);
 assert.deepEqual(f.act('world.stop'),{ok:true});f.step(700);
 assert.equal(f.a.hero.y,origin.y+12);assert.equal(f.a.hero.moving,0);assert.equal(f.b.hp,9892);
 assert.equal(f.a.battle.events.filter(e=>e.type==='damage').length,1);
});
test('leaving melee range while winding up does not create a remote hit',()=>{
 const f=walkingFixture({gap:40});f.a.stats.range=f.a.baseStats.range=45;
 const origin={...f.a.hero};f.act('duel.execute',{op:'attack',targetId:'b'});
 f.act('world.move',{x:origin.x-150,y:origin.y});f.step(600);
 assert.equal(f.a.hero.x,origin.x-72);assert.equal(f.b.hp,10000);
 assert.equal(f.a.battle.events.some(e=>e.type==='damage'),false);
});
for(const control of ['root','stun','freeze'])test('a duel '+control+' still stops an existing walking command during a strike',()=>{
 const f=walkingFixture(),origin={...f.a.hero};f.act('duel.execute',{op:'attack',targetId:'b'});
 f.act('world.move',{x:origin.x,y:origin.y+150});f.step(100);assert.equal(f.a.hero.y,origin.y+12);
 f.a.control[control==='root'?'rootUntil':control==='stun'?'stunUntil':'frozenUntil']=f.match.tick+300;
 f.step(200);assert.equal(f.a.hero.y,origin.y+12);
 assert.ok(f.act('world.move',{x:origin.x,y:origin.y-150}).error);
 f.step(150);assert.ok(f.a.hero.y>origin.y+12,'the retained destination resumes after control expires');
});
test('a fruit dash owns the whole finishing tick and cannot add a second walk step',()=>{
 const f=walkingFixture({fruitId:'akuma_uma_uma',gap:1000}),origin={...f.a.hero};
 assert.deepEqual(f.act('fruit.transform',{enabled:true}),{ok:true});
 f.act('battle.target',{targetId:'b'});f.act('world.move',{x:origin.x,y:origin.y+200});
 assert.deepEqual(f.act('fruit.cast',{key:'2'}),{ok:true});f.step(350);
 assert.equal(f.a.battle.fruit.effects.dash,undefined);
 assert.equal(f.a.hero.x,origin.x+256,'the authored dash travels exactly its own distance');
 assert.equal(f.a.hero.y,origin.y,'normal walking cannot be added on the dash completion tick');
 f.step(50);assert.ok(f.a.hero.y>origin.y,'the queued destination resumes on the next tick');
});
test('the shared engine retains its original attack movement lock outside manual duels',()=>{
 const f=walkingFixture(),origin={...f.a.hero};f.act('duel.execute',{op:'attack',targetId:'b'});
 f.act('world.move',{x:origin.x,y:origin.y+150});const c=D.context(f.match,'a',f.match.tick+100);
 delete c.manualMovementDuringActions;
 E.step(f.a.battle,{...c,dt:.1,rng:()=>.5});
 assert.equal(f.a.hero.y,origin.y);assert.ok(f.a.battle.pending);assert.ok(f.a.manualPath.length);
});
test('a stationary Jiki charge retains its existing ability to walk without releasing the charge',()=>{
 const f=walkingFixture({fruitId:'akuma_jiki_jiki'}),origin={...f.a.hero};
 f.act('battle.target',{targetId:'b'});assert.deepEqual(f.act('fruit.cast',{key:'1'}),{ok:true});f.step(600);
 assert.ok(f.a.battle.fruit.effects.jikiCharge);
 f.act('world.move',{x:origin.x,y:origin.y+100});f.step(100);
 assert.equal(f.a.hero.y,origin.y+12);assert.ok(f.a.battle.fruit.effects.jikiCharge);
});
