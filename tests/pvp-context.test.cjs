'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const E=require('../world-battle.cjs'),characters=require('../character-system.js');
const Kingdom=require('../kingdom-war-combat.cjs'),Coliseu=require('../coliseu-combat.cjs');
const Valley=require('../god-valley-war-combat.cjs'),Rules=require('../god-valley-war-rules.cjs');
const Talents=require('../talent-system.js');

function fighter(id,classId='sword',factionId='pirate'){
 const stats=characters.derive({classId,level:40},E.catalog.classes[classId],E.catalog.factions[factionId],{attack:0,defense:0,hp:0});
 Object.assign(stats,{maxHP:1000,maxEnergy:500,physical:200,elemental:200,attack:200,defense:0,magicDefense:0,
  healthRegen:0,vitalityHealthRegen:0,vitalityRegenRate:0,energyRegen:0,healing:80,healingReceivedPercent:0,
  protection:0,mitigation:0,impactResistancePercent:0,crit:0,evasion:0,accuracy:.99});
 return {id,classId,factionId,level:40,stats,baseStats:structuredClone(stats),build:Talents.empty(),haki:{unlocked:false},
  preferences:{autoHealthPotion:false,autoManaPotion:false}};
}
function kingdom(inputs,attack=['tank'],defend=['enemy']){
 const arena='kingdom-war-bastion',actors=Kingdom.create(attack,defend,1000,arena,inputs);
 for(const a of Object.values(actors)){a.battle.autoSkills=false;a.battle.attackClock=99;}
 return {arena,tick:1000,actors};
}
function valley(){
 const rows=Rules.policy.factions.flatMap(factionId=>Array.from({length:5},(_,i)=>({id:`${factionId}-${i}`,accountId:`${factionId}-account-${i}`,factionId,level:40})));
 const inputs=Object.fromEntries(rows.map(p=>[p.id,fighter(p.id,p.id==='pirate-0'?'cyborg':p.id==='pirate-1'?'healer':'sword',p.factionId)]));
 const actors=Valley.create(rows,1000,inputs);
 for(const a of Object.values(actors)){a.battle.auto=false;a.battle.autoSkills=false;a.battle.attackClock=99;a.protectedUntil=0;}
 return {room:{phase:'active',tick:1000,endsAt:100000,actors,scores:Object.fromEntries(Rules.policy.factions.map(f=>[f,0]))},inputs};
}

// A lost PvP context would leave the Cyborg at its canonical 1000 HP. Entry,
// combat and replay must instead share the 750 HP pool without mutating loadouts.
test('Kingdom starts a full contextual HP pool while keeping canonical fighter stats intact',()=>{
 const inputs={tank:fighter('tank','cyborg'),enemy:fighter('enemy')},before=structuredClone(inputs);
 const match=kingdom(inputs),tank=match.actors.tank;
 assert.equal(tank.battle.hp,750);
 assert.equal(tank.hp,750);assert.equal(tank.maxHp,750);
 assert.equal(tank.stats.maxHP,1000);assert.equal(tank.baseStats.maxHP,1000);
 assert.deepEqual(inputs,before);
});

test('Coliseu first frame and subsequent replay use the contextual maximum without changing source loadouts',()=>{
 const inputs={tank:fighter('tank','cyborg'),enemy:fighter('enemy')},before=structuredClone(inputs);
 const replay=Coliseu.simulate('tank','enemy',inputs,{startedAt:1000,rng:()=>.5});
 const tank=replay.frames[0].actors.find(a=>a.id==='tank');
 assert.equal(tank.hp,750);assert.equal(tank.maxHP,750);
 for(const frame of replay.frames)for(const actor of frame.actors)assert(actor.hp<=actor.maxHP);
 assert.deepEqual(inputs,before);
});

test('Coliseu replay reports a temporary Bison HP increase without clipping it to canonical equipment stats',()=>{
 const bison=fighter('bison'),enemy=fighter('enemy');bison.fruitId='akuma_ushi_bison';bison.stats.maxHP=1240;
 enemy.stats.maxHP=10000;enemy.baseStats=structuredClone(enemy.stats);
 const replay=Coliseu.simulate('bison','enemy',{bison,enemy},{startedAt:1000,rng:()=>.5});
 const views=replay.frames.map(frame=>frame.actors.find(actor=>actor.id==='bison'));
 assert(replay.frames.some(frame=>frame.events.some(event=>event.actorId==='bison'&&event.type==='fruit'&&event.key==='2')),'the Bison buff actually resolved');
 assert(views.some(actor=>actor.maxHP===1488),'the 20% Bison buff is visible on top of 1000 base + 240 passive HP');
 assert(views.every(actor=>actor.hp<=actor.maxHP));
});

test('God Valley target views and respawn restore the same contextual maximum',()=>{
 const {room,inputs}=valley(),tank=room.actors['pirate-0'];
 assert.equal(tank.hp,750);assert.equal(tank.maxHp,750);
 const target=Valley.targets(room,room.actors['marine-0'],1000).find(a=>a.id===tank.id);
 assert.equal(target.hp,750);assert.equal(target.maxHP,750);
 tank.battle.hp=tank.hp=0;tank.diedAt=1000;room.tick=15950;
 Valley.step(room,16000,id=>id===tank.id,{rng:()=>.5});
 assert.equal(tank.battle.hp,750);assert.equal(tank.hp,750);assert.equal(tank.maxHp,750);
 assert.equal(inputs[tank.id].stats.maxHP,1000);assert.equal(tank.stats.maxHP,1000);
});

test('Kingdom migrates a legacy HP fraction once across reloads and does not revive a dead participant',()=>{
 let match=kingdom({tank:fighter('tank','cyborg'),enemy:fighter('enemy','cyborg')});
 for(const a of Object.values(match.actors)){delete a.combatProfile;delete a.combatMode;delete a.maxHp;a.hp=a.battle.hp=500;a.battle.cooldowns=[3,7];}
 match.actors.enemy.hp=match.actors.enemy.battle.hp=0;
 Kingdom.step(match,1000,()=>Infinity,()=>.5);
 assert.equal(match.actors.tank.battle.hp,375);assert.equal(match.actors.tank.hp,375);
 assert.equal(match.actors.enemy.battle.hp,0);
 assert.deepEqual(match.actors.tank.battle.cooldowns,[3,7]);
 match=JSON.parse(JSON.stringify(match));
 Kingdom.step(match,1000,()=>Infinity,()=>.5);
 assert.equal(match.actors.tank.battle.hp,375);assert.equal(match.actors.tank.maxHp,750);
});

test('God Valley migrates current PvP wounds with HP but preserves historical participation metrics',()=>{
 let {room}=valley();let tank=room.actors['pirate-0'];
 delete tank.combatProfile;delete tank.combatMode;tank.maxHp=1000;tank.hp=tank.battle.hp=500;
 Object.assign(tank.metrics,{pvpWounds:400,damageReceived:600,receivedNormalized:.6,healingDone:200});
 tank.battle.cooldowns=[2,9];
 Valley.step(room,1000,()=>false,{rng:()=>.5});
 assert.equal(tank.battle.hp,375);assert.equal(tank.metrics.pvpWounds,300);
 assert.equal(tank.metrics.damageReceived,600);assert.equal(tank.metrics.receivedNormalized,.6);assert.equal(tank.metrics.healingDone,200);
 assert.deepEqual(tank.battle.cooldowns,[2,9]);
 room=JSON.parse(JSON.stringify(room));Valley.step(room,1000,()=>false,{rng:()=>.5});tank=room.actors['pirate-0'];
 assert.equal(tank.battle.hp,375);assert.equal(tank.metrics.pvpWounds,300);
});

test('Kingdom ally healing stops at the contextual HP maximum',()=>{
 const match=kingdom({tank:fighter('tank','cyborg'),healer:fighter('healer','healer'),enemy:fighter('enemy')},['tank','healer']);
 const tank=match.actors.tank,healer=match.actors.healer;
 tank.hp=tank.battle.hp=730;Object.assign(tank.hero,{x:1100,y:896});Object.assign(healer.hero,{x:1150,y:896});
 healer.battle.skillJob={index:0,remaining:0};
 Kingdom.step(match,1050,()=>Infinity,()=>.5);
 assert.equal(tank.battle.hp,750);assert.equal(tank.hp,750);
 assert(match.participation.healer.includes('support'));
});

test('God Valley credits only effective ally healing and never credits the caster as the healed target',()=>{
 const {room}=valley(),tank=room.actors['pirate-0'],healer=room.actors['pirate-1'];
 tank.hp=tank.battle.hp=700;tank.metrics.pvpWounds=50;
 healer.hp=healer.battle.hp=950;healer.metrics.pvpWounds=50;
 Object.assign(tank.hero,{x:1900,y:1500});Object.assign(healer.hero,{x:1950,y:1500});
 healer.battle.skillJob={index:0,remaining:0};
 Valley.step(room,1050,id=>id===healer.id,{rng:()=>.5});
 assert.equal(tank.battle.hp,750);assert.equal(healer.metrics.healingDone,50);
 assert.equal(healer.metrics.healingNormalized,50/750);assert.equal(tank.metrics.pvpWounds,0);
 assert.equal(healer.metrics.pvpWounds,50,'healing an ally does not erase the caster\'s unrelated wounds');
});

for(const [mode,expected] of [['pvp',125],['pve',200]])test(`Phoenix recovery pulse applies ${mode} healing rules once`,()=>{
 const f=fighter('phoenix');f.fruitId='akuma_tori_phoenix';
 const battle=E.create(null,f.stats,1000);battle.area='good-valley';battle.auto=false;battle.autoSkills=false;
 const heals=[],hero={x:1000,y:1000,direction:'right'},context={...f,combatMode:mode,hero,now:1000,dt:0,rng:()=>.5,shared:{actorId:'phoenix',owns:()=>false},
  nav:{map:{width:4096,height:3072,spawn:hero},projectileClear:()=>true,walkable:()=>true},
  ...(mode==='pvp'?{pvp:{hit(){},healed:(amount,details)=>heals.push({amount,...details})}}:{})};
 E.combatStats(battle,context);battle.hp=100;battle.fruit.effects.phoenixElapsed=9.95;
 E.step(battle,{...context,now:1050,dt:.05});
 assert.equal(battle.hp,expected);
 if(mode==='pvp')assert.deepEqual(heals,[{amount:25,reason:'regen'}],'passive recovery does not earn active-healing credit');
});

test('Phoenix area recovery applies the same PvP scale to an ally as to its caster',()=>{
 const f=fighter('phoenix','healer');f.fruitId='akuma_tori_phoenix';
 const battle=E.create(null,f.stats,1000);battle.area='good-valley';battle.auto=false;battle.autoSkills=false;battle.hp=100;
 const hero={x:1000,y:1000,direction:'right'},ally={id:'ally',b:{hp:100},hero:{x:1050,y:1000},stats:structuredClone(f.stats)};
 const context={...f,combatMode:'pvp',hero,now:1000,dt:0,rng:()=>.5,allies:[ally],shared:{actorId:'phoenix',owns:()=>false},pvp:{hit(){}},
  nav:{map:{width:4096,height:3072,spawn:hero},projectileClear:()=>true,walkable:()=>true}};
 assert(E.fruitTransform(battle,true,context));assert(E.fruitCast(battle,'2',context));
 for(let i=1;i<=22;i++)E.step(battle,{...context,now:1000+i*50,dt:.05});
 assert.equal(ally.b.hp,137.5,'one 15% pulse is reduced once to 3.75% in PvP');
 assert.equal(battle.hp,137.5);
});
