'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const modulePath=path.join(__dirname,'../combat-feedback.js');
const Feedback=fs.existsSync(modulePath)?require(modulePath):null;
const source=fs.readFileSync(path.join(__dirname,'../game.js'),'utf8');
function declaration(name){
 const start=source.indexOf('  function '+name+'(');
 assert.ok(start>=0,name+' exists in the game consumer');
 const tail=source.slice(start+3),end=tail.search(/\n  (?:async )?function /);
 return end<0?source.slice(start):source.slice(start,start+3+end);
}
function install(scope,names){
 scope.globalThis=scope;
 for(const name of names)vm.runInNewContext(declaration(name),scope);
 return scope;
}
function damageContext(){
 const scope={MareCombatFeedback:Feedback,world:{fx:[],time:2,hero:{x:200,y:250}},
  game:{stats:{damage:0},equipment:{}},session:{haki:{}},ONLINE_GAME:null,itemDefs:[],
  MareMonsterBehavior:{hurt(){}},MareHaki:{touch(){}},
  MareCharacters:{monsterDamage:n=>n},MareSpriteCombatV2:{hurt(){}},
  MareAkuma:{itemData:()=>null},MareCombatVfx:{classify:()=>null},
  emitCombatVfx(){},getDerived:()=>({}),wolfAuraActive:()=>false,
  combatVisualHeight:()=>74,rand:()=>7,ambientReduced:()=>false,
  killMob(m){m.alive=false;},Math};
 const names=['spawnVisual'];
 if(source.includes('function spawnCombatFeedback('))names.push('spawnCombatFeedback');
 return install(scope,[...names,'outputDamage']);
}

test('real outgoing damage keeps its applied amount and attaches an aligned critical label',()=>{
 const c=damageContext(),target={id:'mob-1',x:350,y:400,hp:100,maxHP:100,alive:true};
 assert.equal(c.outputDamage(target,37,true),37);
 assert.equal(target.hp,63);
 assert.equal(c.game.stats.damage,37);
 assert.equal(c.world.fx.length,1);
 assert.equal(c.world.fx[0].type,'critical');
 assert.equal(c.world.fx[0].x,350,'damage must not jitter sideways');
 assert.equal(c.world.fx[0].text,'−37');
 assert.equal(c.world.fx[0].amount,37);
});

test('overkill displays the actual amount removed rather than nominal damage',()=>{
 const c=damageContext(),target={id:'mob-2',x:1,y:2,hp:9,maxHP:100,alive:true};
 assert.equal(c.outputDamage(target,500,false),9);
 assert.equal(target.hp,0);assert.equal(target.alive,false);
 assert.equal(c.world.fx[0].text,'−9');
});

test('resource feedback groups small receipts and flushes the last confirmed fraction',()=>{
 const scope=damageContext();
 install(scope,['queueResourceFeedback','flushResourceFeedback']);
 scope.queueResourceFeedback('heal',.1);scope.queueResourceFeedback('heal',.15);
 scope.flushResourceFeedback();assert.equal(scope.world.fx.length,0);
 scope.world.time+=1;scope.flushResourceFeedback();
 assert.equal(scope.world.fx.length,1);assert.equal(scope.world.fx[0].amount,.25);
 assert.equal(scope.world.fx[0].text,'+0,25');
 scope.world.time+=1;scope.flushResourceFeedback();assert.equal(scope.world.fx.length,1,'a consumed receipt is not emitted again');
});

test('online damage prefers an explicit confirmed amount and never reads snapshot HP',()=>{
 const scope=damageContext();install(scope,['confirmedDamageAmount','showOnlineDamage']);
 const target={id:'opponent',x:320,y:450,hp:999};
 scope.showOnlineDamage({type:'damage',seq:1,amount:80,actualAmount:23,critical:true},target);
 assert.equal(scope.world.fx[0].amount,23);assert.equal(scope.world.fx[0].type,'critical');
 scope.showOnlineDamage({type:'damage',seq:2,amount:100,hpBefore:12,hpAfter:0},target);
 assert.equal(scope.world.fx[1].amount,12);assert.equal(target.hp,999);
 scope.showOnlineDamage({type:'damage',seq:3,amount:80,actualAmount:0},target);
 assert.equal(scope.world.fx.length,2,'a confirmed fully absorbed hit does not show nominal damage');
});

test('the real online receipt consumer ignores zero damage without a hurt animation or flash',()=>{
 const scope=damageContext(),hurts=[];
 const battle={seq:1,mobs:[],cooldowns:[0,0],events:[{type:'hurt',seq:1,amount:0}]};
 Object.assign(scope,{ONLINE_GAME:{data:{character:{id:'self'},online:{battle}}},onlineBattleSnapshot:null,onlineBattleSeq:0,
  currentPanel:'',structuredClone,isOnlinePvpCombat:()=>false,syncOnlineFruit(){},
  MareTalentCombat:{create:()=>({})},MareUltimates:{start:()=>({})},
  MareHaki:{start:()=>({})},MareVisualCompletoRenderer:{equipped:()=>true},
  MareSpriteCombatV2:{hurt:(_hero,amount)=>hurts.push(amount)},
  MareOnlineGameUI:{godValleyPresentation:()=>null,battlePresentationEvents:b=>b.events}});
 scope.world.mobs=[];scope.game.hp=100;scope.world.hero.hit=0;
 install(scope,['isFreeClassAreaEffect','syncOnlineBattle']);scope.syncOnlineBattle();
 assert.equal(scope.world.fx.length,0);assert.deepEqual(hurts,[]);assert.equal(scope.world.hero.hit,0);
 scope.ONLINE_GAME.data.online.battle={...battle,seq:2,events:[{type:'hurt',seq:2,amount:17}]};
 scope.syncOnlineBattle();assert.deepEqual(hurts,[17]);assert.equal(scope.world.hero.hit,.2);
 assert.equal(scope.world.fx.length,1);assert.equal(scope.world.fx[0].amount,17);
});

test('the real incoming damage consumer renders the applied loss after defenses',()=>{
 const scope=damageContext();Object.assign(scope.game,{hp:100,energy:50,talentCooldowns:{}});
 Object.assign(scope.session,{respawn:0,guard:0,talents:{}});
 Object.assign(scope,{MareAwakening:require('../awakening-system.js'),DEV_ACTIVE:false,monsterTypes:{fighter:{reach:60}},hoyaActive:()=>false,supaShieldActive:()=>false,ushiBuffActive:()=>false,
  ryuSkillActive:()=>false,wolfSkillActive:()=>false,ushiSkillActive:()=>false,nekoSkillActive:()=>false,bisonSkillActive:()=>false,
  classCombatController:()=>null,getDerived:()=>({maxHP:100,maxEnergy:50,range:100}),
  MareRankA:{domeActive:()=>false,attackTags:()=>({projectile:false,melee:true})},
  MareRankCExpansion:{explosionImmune:()=>false},MareRankB:{reduction:n=>n},
  MareUshi:{rules:require('../ushi-system.js').rules,receive:n=>n},MareHakiProgression:{limits:{bossReduction:.1}},
  MareTalentCombat:{receive:(_game,_talents,{amount})=>({damage:amount})},
  MareAkumaPassives:{reflection:()=>0}});
 scope.MareCharacters.incoming=()=>23;scope.MareAkuma.retaliate=(_amount,damage)=>({damage});
 install(scope,['fruitUtilityMultiplier','takeDamage']);
 scope.takeDamage(500,{id:'enemy',source:'world',alive:false,type:'fighter'},true,false,false,null,false,false);
 assert.equal(scope.game.hp,77);assert.equal(scope.world.fx.length,1);
 assert.equal(scope.world.fx[0].type,'incoming');assert.equal(scope.world.fx[0].amount,23);
 assert.equal(scope.world.fx[0].text,'−23');assert.equal(scope.world.fx[0].x,scope.world.hero.x);
});

test('numeric effects reject invalid values and distinguish damage from recovered resources',()=>{
 assert.ok(Feedback,'the shared Canvas feedback implementation is available');
 for(const type of ['normal','critical','incoming'])assert.equal(Feedback.create({type,amount:1234,x:0,y:0}).text,'−1.234');
 for(const type of ['heal','energy'])assert.equal(Feedback.create({type,amount:58,x:0,y:0}).text,'+58');
 for(const amount of [0,-2,NaN,Infinity])assert.equal(Feedback.create({type:'heal',amount,x:0,y:0}),null);
 const critical=Feedback.create({type:'critical',amount:4,x:0,y:0});
 const basic=Feedback.create({type:'normal',amount:4,x:0,y:0});
 assert.ok(Feedback.layout(critical).fontSize>Feedback.layout(basic).fontSize);
 assert.notEqual(Feedback.style('critical').icon,Feedback.style('normal').icon);
 assert.notEqual(Feedback.style('heal').icon,Feedback.style('energy').icon);
 assert.equal(Feedback.create({type:'heal',amount:.25,x:0,y:0}).text,'+0,25','positive fractional recovery must not display as zero');
});

test('target lanes stay separate, aggregate overflow and never discard nontext combat effects',()=>{
 assert.ok(Feedback);
 const ring={ring:1,life:1,max:1},fx=[ring];
 for(let i=0;i<12;i++)Feedback.enqueue(fx,{type:'normal',amount:10,x:80,y:50,targetId:'mob'});
 const labels=fx.filter(f=>f.combatFeedback);
 assert.ok(labels.length<=3);
 assert.equal(new Set(labels.map(f=>f.lane)).size,labels.length);
 assert.equal(labels.reduce((n,f)=>n+f.amount,0),120,'aggregation keeps all confirmed numeric amounts');
 assert.equal(fx[0],ring);
 for(let i=0;i<200;i++)Feedback.enqueue(fx,{type:'incoming',amount:1,x:i,y:50,targetId:'other-'+i});
 assert.ok(fx.filter(f=>f.combatFeedback).length<=48);
 assert.ok(fx.includes(ring));
});

test('reduced motion fixes position and long statuses stay bounded',()=>{
 assert.ok(Feedback);
 const effect=Feedback.create({type:'status',text:'X'.repeat(1000),x:100,y:70,lane:1});
 assert.ok(effect.text.length<=28);
 const start=Feedback.layout(effect,{reducedMotion:true});
 effect.life=effect.max*.45;
 const middle=Feedback.layout(effect,{reducedMotion:true});
 assert.equal(start.x,middle.x);assert.equal(start.y,middle.y);
 assert.ok(middle.alpha>0);
 effect.life=0;assert.equal(Feedback.layout(effect),null);
});

test('Canvas drawing restores transforms and keeps the full label within its declared bounds',()=>{
 assert.ok(Feedback);
 const {createCanvas}=require('@napi-rs/canvas');
 const canvas=createCanvas(420,180),ctx=canvas.getContext('2d');
 ctx.globalAlpha=.7;ctx.translate(10,5);
 const before=ctx.getTransform(),alpha=ctx.globalAlpha;
 const effect=Feedback.create({type:'critical',amount:123456789,x:200,y:90});
 const result=Feedback.draw(ctx,effect,{scale:1});
 assert.ok(result.width>0&&result.width<=176);
 assert.equal(ctx.globalAlpha,alpha);
 assert.deepEqual(ctx.getTransform(),before);
 const pixels=ctx.getImageData(0,0,420,180).data;
 assert.ok(pixels.some((v,i)=>i%4===3&&v>0),'the actual renderer draws visible pixels');
});

const Engine=require('../world-battle.cjs'),Characters=require('../character-system.js'),Talents=require('../talent-system.js');
function recoveryContext(){
 const classId='healer',stats=Characters.derive({classId,level:40},Engine.catalog.classes[classId],Engine.catalog.factions.pirate,{attack:0,defense:0,hp:0});
 Object.assign(stats,{maxHP:1000,maxEnergy:300,healing:50,healthRegen:0,vitalityHealthRegen:0,vitalityRegenRate:0,regenBuff:0,energyRegen:0,healingReceivedPercent:0});
 const battle=Engine.create(null,stats,1000,()=>.5);battle.area='beach';battle.auto=false;battle.autoSkills=false;battle.mobs=[];
 const context={stats,classId,level:40,factionId:'pirate',hero:{x:1000,y:1000,direction:'right'},
  nav:{map:{spawn:{x:1000,y:1000},width:3072,height:2304},walkable:()=>true,projectileClear:()=>true},
  build:Talents.empty(),shared:{actorId:'self',owns:()=>false},now:1050,dt:.05,rng:()=>.5};
 return {battle,context,stats};
}

test('fruit and talent immunities emit a confirmed zero hurt receipt without changing their protection',()=>{
 const source={id:'attacker',source:'duel-player',type:'fighter',reach:40,x:1020,y:1000,hp:100,alive:true,attack:50};
 const impact=amount=>({impacts:[{source,amount,physical:true}]});
 const fruit=recoveryContext();fruit.context.fruitId='akuma_beri_beri';
 require('../fruit-runtime.cjs').state(fruit.battle,fruit.context).effects.invulnerableUntil=2.5;
 const beforeHP=fruit.battle.hp,beforeEnergy=fruit.battle.energy,until=fruit.battle.fruit.effects.invulnerableUntil,fruitSeq=fruit.battle.seq;
 Engine.step(fruit.battle,{...fruit.context,dt:0,pvp:impact(50)});
 assert.deepEqual(fruit.battle.events.filter(e=>e.seq>fruitSeq&&e.type==='hurt').map(e=>e.amount),[0]);
 assert.equal(fruit.battle.hp,beforeHP);assert.equal(fruit.battle.energy,beforeEnergy);assert.equal(fruit.battle.fruit.effects.invulnerableUntil,until);
 const immortal=recoveryContext();immortal.context.classId='brawler';immortal.context.build={...Talents.empty(),ultimate:'immortal'};
 Engine.step(immortal.battle,{...immortal.context,dt:0,pvp:impact(2000)});
 assert.equal(immortal.battle.hp,1);assert.equal(immortal.battle.talents.ultimate.immortal,5);
 const immortalSeq=immortal.battle.seq,cooldown=immortal.battle.talentCooldowns.immortalUntil;
 Engine.step(immortal.battle,{...immortal.context,now:1100,dt:0,pvp:impact(50)});
 assert.deepEqual(immortal.battle.events.filter(e=>e.seq>immortalSeq&&e.type==='hurt').map(e=>e.amount),[0]);
 assert.equal(immortal.battle.hp,1);assert.equal(immortal.battle.talents.ultimate.immortal,5);assert.equal(immortal.battle.talentCooldowns.immortalUntil,cooldown);
 const hidden=recoveryContext();hidden.context.classId='gunner';hidden.context.build={...Talents.empty(),ultimate:'camouflage'};
 for(const now of [2000,3000,4000])Engine.step(hidden.battle,{...hidden.context,now,dt:1});
 assert.equal(hidden.battle.talents.ultimate.hidden,true);const hiddenSeq=hidden.battle.seq;
 Engine.step(hidden.battle,{...hidden.context,now:4000,dt:0,pvp:impact(50)});
 assert.deepEqual(hidden.battle.events.filter(e=>e.seq>hiddenSeq&&e.type==='hurt').map(e=>e.amount),[0]);
 assert.equal(hidden.battle.hp,1000);assert.equal(hidden.battle.talents.ultimate.hidden,true);
});

test('server healing reports actual recovery once, including a clamp at full health',()=>{
 const {battle,context}=recoveryContext();battle.hp=950;battle.skillJob={index:0,remaining:0};
 Engine.step(battle,context);
 assert.equal(battle.hp,1000);
 const heals=battle.events.filter(e=>e.type==='heal');
 assert.equal(heals.length,1);assert.equal(heals[0].amount,50);
 assert.equal(heals[0].continuous,false);
 const seq=battle.seq;
 battle.skillJob={index:0,remaining:0};Engine.step(battle,{...context,now:1100});
 assert.equal(battle.hp,1000);assert.equal(battle.seq,seq,'zero recovered HP emits no number');
});

test('server regeneration groups substeps without changing recovered HP or energy',()=>{
 const {battle,context,stats}=recoveryContext();battle.hp=500;battle.energy=100;
 stats.healthRegen=10;stats.energyRegen=20;
 Engine.step(battle,{...context,now:2000,dt:1});
 assert.ok(Math.abs(battle.hp-510)<1e-8);assert.ok(Math.abs(battle.energy-120)<1e-8);
 const heals=battle.events.filter(e=>e.type==='heal'),energy=battle.events.filter(e=>e.type==='energy');
 assert.equal(heals.length,1);assert.equal(energy.length,1);
 assert.ok(Math.abs(heals[0].amount-10)<1e-8);assert.ok(Math.abs(energy[0].amount-20)<1e-8);
 assert.equal(heals[0].continuous,true);assert.equal(energy[0].continuous,true);
});

test('50ms regeneration preserves the impact ring and survives JSON restart deterministically',()=>{
 const original=recoveryContext();original.battle.hp=500;original.battle.energy=100;
 original.stats.healthRegen=10;original.stats.energyRegen=20;
 original.battle.events=Array.from({length:20},(_,i)=>({seq:i+1,type:'damage',id:'enemy',amount:1,at:1000}));original.battle.seq=20;
 const run=restart=>{
   let battle=structuredClone(original.battle);
   for(let i=1;i<=20;i++){
     Engine.step(battle,{...original.context,now:1000+i*50});
     if(restart)battle=JSON.parse(JSON.stringify(battle));
   }
   return battle;
 };
 const direct=run(false),reloaded=run(true);assert.deepEqual(reloaded,direct);
 const heals=direct.events.filter(e=>e.type==='heal'),energy=direct.events.filter(e=>e.type==='energy');
 assert.equal(heals.length,2);assert.equal(energy.length,2);
 assert.equal(direct.events.filter(e=>e.type==='damage').length,20,'continuous recovery must not evict prior impacts in one second');
 assert.equal(heals.reduce((n,e)=>n+e.amount,0),10);assert.equal(energy.reduce((n,e)=>n+e.amount,0),20);
 assert.equal(direct.hp,510);assert.equal(direct.energy,120);
 assert.equal(direct.resourceVisuals,undefined,'an empty visual accumulator is removed');
});

test('recovery flushes at resource cap, KO and end exactly once',()=>{
 const f=recoveryContext();f.stats.healthRegen=1;f.battle.hp=999.95;
 Engine.step(f.battle,f.context);
 assert.equal(f.battle.hp,1000);assert.equal(f.battle.events.filter(e=>e.type==='heal').length,1);
 assert.equal(f.battle.resourceVisuals,undefined);
 const ending=recoveryContext();ending.battle.hp=500;ending.stats.healthRegen=1;
 Engine.step(ending.battle,ending.context);assert.equal(ending.battle.events.length,0);
 assert.ok(ending.battle.resourceVisuals.heal.amount>0);
 Engine.flushRecovery(ending.battle,1050,{force:true});const seq=ending.battle.seq;
 Engine.flushRecovery(ending.battle,1050,{force:true});assert.equal(ending.battle.seq,seq);
 const dying=recoveryContext();dying.battle.hp=500;dying.stats.healthRegen=1;
 Engine.step(dying.battle,dying.context);dying.battle.hp=0;dying.battle.respawn=10;
 Engine.step(dying.battle,{...dying.context,dt:0,now:1060});
 assert.equal(dying.battle.events.filter(e=>e.type==='heal').length,1);assert.equal(dying.battle.resourceVisuals,undefined);
 const deadSeq=dying.battle.seq;Engine.step(dying.battle,{...dying.context,dt:0,now:1060});assert.equal(dying.battle.seq,deadSeq);
});

test('the real duel end flushes a partial recovery window and repeated finalization is idempotent',()=>{
 const Duel=require('../duel-combat.cjs'),f=recoveryContext();
 f.stats.healthRegen=10;f.stats.energyRegen=20;
 const input={classId:'healer',factionId:'pirate',level:40,stats:f.stats,baseStats:f.stats,build:Talents.empty(),
  preferences:{autoHealthPotion:false,autoManaPotion:false},potions:0,manaPotions:0};
 const match=Duel.create('a','b',1000,{a:input,b:input},{allowAkuma:true,allowPotions:false});
 match.phase='active';match.startsAt=1000;match.endsAt=1250;
 for(const actor of Object.values(match.actors)){actor.battle.hp=500;actor.battle.energy=100;}
 Duel.step(match,1250,()=>Infinity,()=>.5);
 for(const actor of Object.values(match.actors)){
  const heals=actor.battle.events.filter(e=>e.type==='heal'),energy=actor.battle.events.filter(e=>e.type==='energy');
  assert.equal(heals.length,1);assert.equal(energy.length,1);
  assert.ok(Math.abs(heals[0].amount-(actor.battle.hp-500))<1e-8);
  assert.ok(Math.abs(energy[0].amount-(actor.battle.energy-100))<1e-8);
  assert.equal(actor.battle.resourceVisuals,undefined);
 }
 const replay=JSON.stringify(match);Duel.step(match,1250,()=>Infinity,()=>.5);assert.equal(JSON.stringify(match),replay);
});

test('manual and automatic potions emit one confirmed number and keep their cooldown',()=>{
 const manual=recoveryContext();manual.battle.hp=900;
 assert.equal(Engine.applyBattlePotion(manual.battle,'health',1000,1000).restored,100);
 assert.equal(manual.battle.potionReadyAt,10000);
 assert.equal(manual.battle.events.filter(e=>e.type==='potion').length,1);
 assert.equal(manual.battle.events.find(e=>e.type==='potion').amount,100);
 assert.equal(manual.battle.events.some(e=>e.type==='heal'),false);
 const before=manual.battle.seq;assert.equal(Engine.applyBattlePotion(manual.battle,'health',1000,1000).error,'potion_not_needed');assert.equal(manual.battle.seq,before);
 const auto=recoveryContext();auto.battle.hp=100;
 const result=Engine.step(auto.battle,{...auto.context,potions:1,preferences:{autoHealthPotion:true,healthPotionPercent:40}});
 assert.equal(result.potionsUsed,1);assert.equal(auto.battle.hp,350);
 assert.equal(auto.battle.events.filter(e=>e.type==='potion').length,1);
 assert.equal(auto.battle.events.some(e=>e.type==='heal'),false);
});

test('ally recovery attaches to the recipient and does not invent self healing',()=>{
 const {battle,context,stats}=recoveryContext(),ally=Engine.create(null,stats,1000,()=>.5);ally.hp=950;
 battle.skillJob={index:0,remaining:0};
 Engine.step(battle,{...context,allies:[{id:'ally',b:ally,stats,hero:{x:1010,y:1000}}]});
 assert.equal(ally.hp,1000);assert.equal(battle.hp,1000);
 assert.equal(battle.events.some(e=>e.type==='heal'),false);
 assert.equal(ally.events.filter(e=>e.type==='heal').length,1);
 assert.equal(ally.events.find(e=>e.type==='heal').amount,50);
});

test('temporary ally views remain valid and visual receipts are recorded only on a real battle',()=>{
 const {battle,context,stats}=recoveryContext(),view={hp:950};battle.skillJob={index:0,remaining:0};
 Engine.step(battle,{...context,allies:[{id:'ally',b:view,stats,hero:{x:1010,y:1000}}]});
 assert.equal(view.hp,1000);assert.deepEqual(Object.keys(view),['hp']);
 const recipient=Engine.create(null,stats,1000,()=>.5);recipient.hp=1000;
 const hp=recipient.hp;Engine.recordRecovery(recipient,'heal',50,1050);
 assert.equal(recipient.hp,hp,'a visual receipt cannot change health');
 assert.equal(recipient.events.filter(e=>e.type==='heal').length,1);
 assert.equal(recipient.events[0].amount,50);
 for(const amount of [0,-1,NaN,Infinity])Engine.recordRecovery(recipient,'heal',amount,1050);
 assert.equal(recipient.events.length,1);
});

test('Phoenix reports its actual capped passive HP and energy restoration',()=>{
 const {battle,context}=recoveryContext(),Fruit=require('../fruit-runtime.cjs');
 context.fruitId='akuma_tori_phoenix';const current=Engine.combatStats(battle,context);
 battle.hp=current.maxHP-5;battle.energy=current.maxEnergy-7;
 Fruit.state(battle,context).effects.phoenixElapsed=9.99;
 Engine.step(battle,context);
 assert.equal(battle.hp,current.maxHP);assert.equal(battle.energy,current.maxEnergy);
 const heals=battle.events.filter(e=>e.type==='heal'),energy=battle.events.filter(e=>e.type==='energy');
 assert.equal(heals.length,1);assert.equal(heals[0].amount,5);
 assert.equal(energy.length,1);assert.equal(energy[0].amount,7);
});

test('the previous live rules hash upgrades without resetting resources, actions or receipts',()=>{
 const {battle}=recoveryContext();
 battle.hp=317;battle.energy=121;battle.cooldowns=[2.4,8];battle.pending={targetId:'old',remaining:.2};battle.rewardReceipts=['kept'];
 battle.rulesHash='60bd96741fe72740d18a420a3a6beaa7331270f4bc6c31675dc40258a6a6605b';
 const expected=structuredClone(battle);expected.rulesHash=Engine.rulesHash;
 Engine.upgradeBalance(battle);assert.deepEqual(battle,expected);
 Engine.upgradeBalance(battle);assert.deepEqual(battle,expected);
});
