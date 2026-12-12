'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const C=require('../character-system.js'),R=require('../attribute-rules.js'),E=require('../world-battle.cjs');
const F=require('../tools/class-balance/fixtures.cjs');
const Forge=require('../forge-system.js'),A=require('../akuma-system.js'),H=require('../haki-system.js');
const T=require('../talent-system.js'),TC=require('../talent-combat.js'),U=require('../ultimate-system.js');
const catalog=require('../character-catalog.js').create({characters:C});
const itemDefs=require('../item-catalog.js').create({forge:Forge,prison:require('../prison-system.js'),haki:H,akuma:A,hakiProgression:require('../haki-progression.js')}).items;
const source=fs.readFileSync(require.resolve('../game.js'),'utf8');
const names=new Set(['getDerived','heroAttack','restoreHero','useSkill','presentClassSkill','outputDamage','captureWear','livingMobs','distance','classSkillEffect','basicAttackIdentity']);
// These browser functions are declarations in the same IIFE. Extract their
// authored bodies and execute them; only presentation/transport are replaced.
const functions=[...names].map(name=>{
  const start=source.indexOf('  function '+name+'(');assert(start>=0,name);
  const next=source.indexOf('\n  function ',start+2);assert(next>start,name);
  return source.slice(start,next);
});
const near=(actual,expected,label='')=>assert(Math.abs(actual-expected)<1e-7,`${label}: ${actual} != ${expected}`);
const normal=object=>JSON.parse(JSON.stringify(object));

function fixture(classId){
  const fighter=F.fighter(classId),game={classId,level:40,factionId:'pirate',attributes:structuredClone(fighter.allocated),
    equipment:structuredClone(fighter.equipment),inventory:[],hierarchyTier:1,area:'beach',stats:{damage:0,kills:0,xpEarned:0},
    talentVersion:T.VERSION,talentLegacyBudget:0,talentBuilds:{[classId]:fighter.build},haki:structuredClone(fighter.haki),
    has_haki_unlocked:false,hp:fighter.stats.maxHP,energy:fighter.stats.maxEnergy,preferences:{healThreshold:.6}};
  const mob={id:'enemy',type:'crab',source:'world',level:1,x:130,y:100,anchorX:130,anchorY:100,alive:true,
    hp:1000000,maxHP:1000000,defense:50,magicDefense:50,evasion:0,attack:0,speed:0,reach:30,engaged:true,attackClock:99};
  const session={talents:TC.create(),haki:H.start(),guard:0,blessing:0,respawn:0,cooldowns:[0,0],skillEnergySpent:0,healingDone:0};
  const box={game,session,world:{hero:{x:100,y:100,direction:'right',facing:1},mobs:[mob],target:mob,time:1,fx:[],corpses:[]},
    scene:'hunt',ONLINE_GAME:null,classes:catalog.classes,factions:catalog.factions,itemDefs,
    MareCharacters:C,MareAttributeRules:R,MareForge:Forge,MareAkuma:A,MareAwakening:require('../awakening-system.js'),MareHaki:H,MareTalents:T,MareTalentCombat:TC,MareUltimates:U,
    MareCombatBalance:require('../combat-balance.js'),MareCombatPolicy:require('../combat-action-policy.js'),MareAkumaPassives:require('../akuma-passives.js'),
    MareRankA:require('../rank-a-system.js'),MareRankB:require('../rank-b-system.js'),MareRankC:require('../rank-c-system.js'),MareRankCExpansion:require('../rank-c-expansion.js'),
    MareUshi:require('../ushi-system.js'),MareWolf:require('../wolf-system.js'),MareRyu:require('../ryu-system.js'),
    MareCombatAnimation:require('../combat-animation.js'),MareCombatVfx:require('../combat-vfx.js'),
    MareMonsterBehavior:require('../monster-behavior.js'),MareSpriteCombatV2:{hurt(){}},
    actionLocked:()=>false,hoyaActive:()=>false,bisonShellActive:()=>false,horuBuffActive:()=>false,wolfAuraActive:()=>false,
    ryuSkillActive:()=>false,wolfSkillActive:()=>false,ushiSkillActive:()=>false,nekoSkillActive:()=>false,
    isNekoForm:()=>false,isUshiForm:()=>false,isWolfForm:()=>false,isRyuForm:()=>false,
    classCombatController:()=>null,classSkillReason:()=>false,basicAttackPose:()=>null,
    combatLine:()=>true,chooseTarget:()=>box.world.target,faceCombatTarget(){},
    equippedZoan:()=>{const fruit=A.itemData(game.equipment.akuma_no_mi,itemDefs);return A.isZoan(fruit)?fruit:null;},
    enemyArmor:(target,magic=false)=>magic?target.magicDefense:target.defense,
    spawnCombatFeedback(){},applyTalentContact(){},applyUltimateActions(){},emitCombatVfx(){},spawnVisual(){},playOrangeSfx(){},orangeBasicSfx:()=>'',
    killMob(){throw Error('fixture target must survive');},toast(){},syncBasicAttackVisual(){},
    lobby96:{projectileOrigin:()=>null},launchCombatProjectile:(_kind,_from,_to,impact)=>impact(),
    rand:(min,max)=>(min+max)/2,Math:Object.assign(Object.create(Math),{random:()=>.5})};
  require('./helpers/game-pvp-context.cjs')(box);
  vm.runInContext(functions.join('\n'),box);
  return {box,fighter,game,mob,session};
}

function serverAttack(fighter,{skillIndex=null,blessing=0}={}){
  const b=E.create('beach',fighter.stats,1000,()=>.5),hero={x:100,y:100,direction:'right'};
  const mob={...b.mobs[0],id:'enemy',x:130,y:100,anchorX:130,anchorY:100,hp:1000000,maxHP:1000000,
    defense:50,magicDefense:50,evasion:0,attack:0,speed:0,reach:30,engaged:true,attackClock:99};
  b.mobs=[mob];b.targetId=mob.id;b.autoSkills=false;b.blessing=blessing;
  if(fighter.classId==='healer')b.hp=fighter.stats.maxHP*.3;
  const nav={map:{spawn:{x:100,y:100},width:1000,height:1000},walkable:()=>true,clear:()=>true,projectileClear:()=>true,path:()=>[],follow(){},move(actor,dx,dy){actor.x+=dx;actor.y+=dy;}};
  let now=1000;
  const context=()=>({...fighter,hero,nav,now,rng:()=>.5,combatMode:'pve'});
  if(skillIndex!==null){b.auto=false;assert(E.skill(b,skillIndex,context()));}
  else{b.auto=true;now+=50;E.step(b,{...context(),dt:.05});b.auto=false;}
  for(let i=0;i<80&&mob.hp===1000000;i++){now+=50;E.step(b,{...context(),dt:.05});}
  assert(mob.hp<1000000,'server reference must land a hit');
  return 1000000-mob.hp;
}

test('offline previews reproduce the server contextual speed and regeneration without changing the save',()=>{
  for(const classId of F.classIds){
    const f=fixture(classId),before=normal(f.game),b=E.create(null,f.fighter.stats,1000,()=>.5);
    const server=E.combatStats(b,{...f.fighter,combatMode:'pve'}),client=f.box.getDerived();
    for(const key of ['maxHP','maxEnergy','physical','elemental','speed','healthRegen','vitalityHealthRegen','healing'])near(client[key],server[key],`${classId}/${key}`);
    const preview=f.box.getDerived({...f.game});
    near(preview.speed,server.speed);near(preview.healthRegen,server.healthRegen);
    assert.deepEqual(normal(f.game),before);
  }
});

test('browser basics and class strikes deal the same effective PvE damage as the server',()=>{
  for(const classId of F.classIds){
    const f=fixture(classId);assert(f.box.heroAttack(f.mob,1,null,false,true));
    near(1000000-f.mob.hp,serverAttack(f.fighter),classId+' basic');
    const skill=catalog.classes[classId].skills[0];
    if(skill.type==='strike'){
      const cast=fixture(classId);assert(cast.box.heroAttack(cast.mob,skill.multiplier,skill,false,true));
      near(1000000-cast.mob.hp,serverAttack(cast.fighter,{skillIndex:0}),classId+' strike');
    }
  }
});

test('the Cyborg client taunt uses the shared PvE skill without changing the authored catalog',()=>{
  const f=fixture('cyborg'),original=normal(catalog.classes.cyborg.skills[0]);
  assert(f.box.useSkill(0));f.session.basicAttack.clock.step(.3);
  near(1000000-f.mob.hp,serverAttack(f.fighter,{skillIndex:0}));
  assert.deepEqual(normal(catalog.classes.cyborg.skills[0]),original);
});

test('Restorative Tide heals with the shared potency and commits one offensive impact',()=>{
  const f=fixture('healer'),stats=f.box.getDerived();f.game.hp=stats.maxHP*.3;
  const before=f.game.hp,energy=f.game.energy;
  assert(f.box.useSkill(0));f.session.basicAttack.clock.step(.3);
  near(f.game.hp-before,stats.maxHP*.015+stats.healing*2);
  near(1000000-f.mob.hp,serverAttack(f.fighter,{skillIndex:0}));
  const hp=f.game.hp,mobHp=f.mob.hp;f.session.basicAttack.clock.step(.3);
  near(f.game.hp,hp);near(f.mob.hp,mobHp);near(f.game.energy,energy-24);
  assert.equal(f.session.skillUses[0],1);
});

test('the healer can recover without an enemy and never attacks an invalid target or casts at full health',()=>{
  for(const condition of ['absent','far','blocked']){
    const f=fixture('healer'),stats=f.box.getDerived();f.game.hp=stats.maxHP*.3;
    if(condition==='absent')f.box.world.target=null;
    if(condition==='far')f.mob.x=2000;
    if(condition==='blocked')f.box.combatLine=()=>false;
    const before=f.game.hp;assert(f.box.useSkill(0));f.session.basicAttack.clock.step(.3);
    near(f.game.hp-before,stats.maxHP*.015+stats.healing*2);near(f.mob.hp,1000000);
  }
  const full=fixture('healer');full.game.hp=full.box.getDerived().maxHP;
  const energy=full.game.energy;assert.equal(full.box.useSkill(0),false);near(full.game.energy,energy);near(full.mob.hp,1000000);
});

test('a restorative impact wears the captured equipment when the enemy becomes reachable during the cast',()=>{
  for(const situation of ['approaches','unblocked','stays-far']){
    const f=fixture('healer'),stats=f.box.getDerived(),weapon=f.game.equipment.weapon;
    const durability=Forge.durabilityOf(weapon);f.game.hp=stats.maxHP*.3;
    if(situation==='unblocked')f.box.combatLine=()=>false;
    else f.mob.x=f.box.world.hero.x+stats.range+5;
    assert(f.box.useSkill(0));
    assert.equal(Forge.durabilityOf(weapon),durability,'the cast itself must not consume durability');
    if(situation==='approaches')f.mob.x=f.box.world.hero.x+30;
    if(situation==='unblocked')f.box.combatLine=()=>true;
    f.session.basicAttack.clock.step(.3);
    const lands=situation!=='stays-far';
    assert.equal(f.mob.hp<1000000,lands,situation);
    assert.equal(Forge.durabilityOf(weapon),durability-(lands?1:0),situation);
    f.session.basicAttack.clock.step(.3);
    assert.equal(Forge.durabilityOf(weapon),durability-(lands?1:0),'an impact cannot consume durability twice');
  }
});

test('Blessing boosts only class offense, leaving fruit and reflection output unchanged',()=>{
  const f=fixture('healer');f.session.blessing=8;
  assert(f.box.heroAttack(f.mob,1,null,false,true));
  near(1000000-f.mob.hp,serverAttack(f.fighter,{blessing:8}));
  for(const source of ['fruit','reflection']){
    const before=f.mob.hp;f.box.outputDamage(f.mob,1000,false,{source});near(before-f.mob.hp,500);
  }
});

test('a transformed Zoan basic bypasses the class PvE multiplier',()=>{
  const f=fixture('cyborg');
  f.game.equipment.akuma_no_mi={type:'akuma_no_mi',fruitId:'akuma_tori_albatroz',level:1,plus:0};f.game.zoanTransformed=true;
  const fruit=f.box.equippedZoan();assert(fruit&&A.isZoan(fruit));
  const stats=f.box.getDerived(),raw=C.damage(stats,50,{type:'physical',multiplier:A.zoanBasicMultiplier(fruit,true),variance:1.01});
  assert(f.box.heroAttack(f.mob,1,null,false,true));near(1000000-f.mob.hp,C.monsterDamage(raw));
});

test('received-healing bonuses restore HP but do not increase the nominal Eternal Blessing budget',()=>{
  const f=fixture('healer'),fruitId='akuma_kuku_kuku';
  f.game.equipment.akuma_no_mi={type:'akuma_no_mi',fruitId,level:1,plus:0};
  f.game.talentBuilds.healer.ultimate='eternalBlessing';
  const stats=f.box.getDerived(),nominal=stats.maxHP*.015+stats.healing*2;
  assert(stats.healingReceivedPercent>0,'the real Kuku item supplies the received-healing bonus');
  f.game.hp=stats.maxHP;f.box.restoreHero(nominal);
  const clientBudget=f.session.talents.ultimate.holyHP;
  near(clientBudget,nominal*.1);near(f.session.talents.ultimate.holyAttack,nominal*.02);
  const gear=A.applyGear(Forge.aggregate(f.game.equipment,itemDefs),f.game.equipment.akuma_no_mi,itemDefs);gear.akumaRegistered=0;
  const baseStats={...C.derive(f.game,catalog.classes.healer,catalog.factions.pirate,gear),hierarchyTier:1};
  const hero={x:100,y:100,direction:'right'},nav={map:{spawn:hero,width:1000,height:1000},walkable:()=>true,projectileClear:()=>true};
  const context={...f.fighter,baseStats,fruitId,build:f.game.talentBuilds.healer,hero,nav,now:1050,dt:.05,rng:()=>.5,
    combatMode:'pve',shared:{actorId:'hero',owns:()=>false}};
  const serverBudget=cast=>{
    const b=E.create('beach',stats,1000,()=>.5);b.mobs=[{...b.mobs[0],...f.mob}];b.targetId=f.mob.id;b.autoSkills=false;
    near(E.combatStats(b,context).healingReceivedPercent,stats.healingReceivedPercent);
    if(cast)b.skillJob={index:0,targetId:f.mob.id,remaining:0};E.step(b,context);
    return b.talents.ultimate.holyHP;
  };
  // Subtract the identical passive regeneration tick to isolate the class cast.
  near(serverBudget(true)-serverBudget(false),clientBudget,'server/client nominal overheal');
  f.session.talents=TC.create();f.game.hp=stats.maxHP/2;
  near(f.box.restoreHero(nominal),nominal*(1+stats.healingReceivedPercent));
  near(f.session.talents.ultimate.holyHP,0);
});

test('offline second area skills land at four tiles while basic attacks and first skills retain their reach',()=>{
 for(const classId of ['sword','gunner','rogue','strategist']){
  const f=fixture(classId);f.mob.x=f.box.world.hero.x+256;
  assert.equal(f.box.heroAttack(f.mob,1,null,false,true),false,classId);
  assert.equal(f.box.useSkill(0,true),false,classId);
  assert(f.box.useSkill(1,true),classId);f.session.basicAttack.clock.step(.3);
  assert(f.mob.hp<1000000,classId);
 }
});

test('offline manual second area skills work without a target and stay centered on the hero',()=>{
 for(const classId of ['sword','gunner','rogue','strategist']){
  const f=fixture(classId);f.box.world.target=null;
  const remote={...f.mob,id:'remote',x:700};f.box.world.mobs.push(remote);
  assert(f.box.useSkill(1,true),classId);f.session.basicAttack.clock.step(.3);
  assert(f.mob.hp<1000000,classId);assert.equal(remote.hp,1000000,classId);
 }
 const automatic=fixture('sword');automatic.box.world.target=null;
 assert.equal(automatic.box.useSkill(1),false);
});
