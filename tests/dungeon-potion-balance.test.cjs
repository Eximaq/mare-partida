'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const E=require('../world-battle.cjs'),C=require('../character-system.js'),I=require('../item-catalog.js');
const D=require('../boss-dungeon-system.js'),maps=require('../world-catalog.cjs').load();
function setup(id='alvida'){
 const stats={...C.derive({classId:'sword',level:10,attributes:C.empty()},E.catalog.classes.sword,E.catalog.factions.pirate,{attack:0,defense:0,hp:0}),maxHP:10000,maxEnergy:1000,healthRegen:0,vitalityHealthRegen:0,vitalityRegenRate:0,energyRegen:0,evasion:0};
 const b=E.create(null,stats,1000,()=>.5),hero={...maps.maps['quest-dungeons'].spawn};
 E.enterDungeon(b,id,{runId:'potion-run',encounterId:'potion-enemy',spawnId:'potion-spawn',phase:'running'},stats,hero);b.auto=false;b.autoSkills=false;b.hp=100;b.energy=1;
 const step=now=>E.step(b,{hero,nav:maps.navigation('quest-dungeons'),stats,classId:'sword',factionId:'pirate',level:10,now,dt:.05,rng:()=>.5,potions:10,manaPotions:10,preferences:{autoHealthPotion:true,healthPotionPercent:5,autoManaPotion:true,manaPotionPercent:40}});
 return {b,hero,stats,step};
}
test('dungeon manual and automatic life/energy have independent fifteen-second timers, preserved across leaving and reload',()=>{
 const f=setup();assert.equal(f.step(1000).potionsUsed,1);assert.equal(f.b.potionReadyAt,16000);
 assert.equal(f.step(1050).manaPotionsUsed,1);
 assert.equal(f.b.manaPotionReadyAt,16050);
 assert.equal(f.b.potionReadyAt,16000);
 E.changeArea(f.b,null,15998,()=>.5);const restored=JSON.parse(JSON.stringify(f.b));
 assert.equal(E.applyBattlePotion(restored,'health',10000,15999).error,'potion_cooldown');
 assert.equal(E.applyBattlePotion(restored,'health',10000,16000).restored,2500);
 assert.equal(E.applyBattlePotion(restored,'mana',1000,16049).error,'potion_cooldown');
 assert.equal(restored.potionReadyAt,25000);
});
test('only regular world attacks drop by 13% without changing impact cadence',()=>{
 for(const [level,power] of [[10,252.8],[20,291.2],[50,560],[90,1276.8],[120,2083.2],[180,4387.2]]){
  assert(Math.abs(C.monsterAttackPower(100,'boss-dungeon',level)-power)<1e-9);
  assert.equal(C.monsterAttackPower(100,'world',level),160*.87);
  assert.equal(C.monsterAttackPower(100,'impel-down',level),160);
  assert.equal(C.monsterAttackPower(100,'weekly-boss',level),80);
 }
 const f=setup('krieg'),m=f.b.mobs[0],before=f.b.hp=10000;f.b.energy=1000;m.attackClock=0;f.hero.x=m.x;f.hero.y=m.y+40;
 let lastSeq=f.b.seq;const hits=[];
 for(let now=1050;now<=1900;now+=50){f.step(now);hits.push(...f.b.events.filter(e=>e.seq>lastSeq&&e.type==='hurt'));lastSeq=f.b.seq;}
 assert.equal(hits.length,1);assert.equal(hits[0].amount,C.incoming(f.stats,m.attack*5.6,false,.975,{monster:m}));assert(f.b.hp<before);
});
test('boss level caps avoid one-shotting a complete common set while still threatening a prepared epic set',()=>{
 const {referenceProfile}=require('./fixtures/prison-reference.cjs');
 for(const id of ['alvida','morgan','krieg','crocodile','kuma','akainu']){
  const boss=D.byId[id],profile=D.combatProfile(id),monster={source:'boss-dungeon',level:boss.level};
  const common=referenceProfile('sword',boss.level,{rarity:'common',potential:40,plus:3}).stats;
  const epic=referenceProfile('sword',boss.level,{rarity:'epic',potential:70,plus:7}).stats;
  const power=C.monsterAttackPower(profile.attack,monster.source,monster.level);
  const commonHit=C.incoming(common,power,false,1.1,{monster});
  assert(commonHit<common.maxHP*.37,id+' must leave a same-level fully equipped common build alive after a single hit');
  const epicHit=C.incoming(epic,power,false,1,{monster});
  assert(epicHit>epic.maxHP*.02&&epicHit<epic.maxHP*.06,id+' should threaten a prepared epic build without a lethal burst');
  assert(epicHit/profile.attackSec>epic.healthRegen+epic.maxHP*.25/15,id+' passive healing and fifteen-second potions cannot sustain idle tanking forever');
 }
 const unarmored={defense:0,mitigation:0,protection:0};
 assert.equal(C.incoming(unarmored,20000,false,1,{monster:{source:'weekly-boss',level:180}}),20000);
});
test('the deployed battle upgrade preserves ongoing attacks, damaged bosses and already-started potion deadlines',()=>{
 for(const rulesHash of ['b18149ae6ce1f96e23d80342e6d80cb995e0405bb03e154d2a644ef059c2279e','a1ffc1ca88be037bfd41e039dd1e4536e032afb8149d3548acf2beb509a8de8b']){
 const f=setup('morgan');Object.assign(f.b,{rulesHash,potionReadyAt:27000,pending:{targetId:f.b.mobs[0].id,remaining:.27}});f.b.mobs[0].hp-=7;
 const expected=structuredClone(f.b);expected.rulesHash=E.rulesHash;
 E.upgradeBalance(f.b);assert.deepEqual(f.b,expected);E.upgradeBalance(f.b);assert.deepEqual(f.b,expected);
 }
});
function hud(clockOffset=0,dungeon=false){
 const source=fs.readFileSync(require.resolve('../game.js'),'utf8');
 // Execute the actual HUD function, with only DOM nodes and clocks replaced.
 const begin=source.indexOf('  function currentPotionCooldownMs(')>=0?source.indexOf('  function currentPotionCooldownMs('):source.indexOf('  function syncPotionHUD(){');
 const script=source.slice(begin,source.indexOf('  function autoUsePotion(',begin));
 const server=1700000000000,frames={now:500},nodes={};
 for(const kind of ['health','mana'])nodes[kind]={key:{classList:{toggle(){}},title:''},caption:{textContent:'',hidden:false}};
 const context={...I,game:{potionReadyAt:server+(dungeon?15000:9000),preferences:{}},potionSettings:{classList:{toggle(){}}},potionHUD:nodes,ONLINE_GAME:{},onlineWorldFrame:{snapshot:{serverNow:new Date(server).toISOString()},received:500},performance:{now:()=>frames.now},Date:class extends Date{static now(){return server+clockOffset;}},dungeonRun:dungeon?{id:'alvida'}:null};
 vm.createContext(context);vm.runInContext(script+';globalThis.render=syncPotionHUD;',context);
 return {context,nodes,frames};
}
test('potion HUD counts the authoritative clock with a computer clock ahead or behind',()=>{
 for(const skew of [-60000,60000]){
  const {context,nodes,frames}=hud(skew);context.render();assert.equal(nodes.health.caption.textContent,'9s');assert.equal(nodes.mana.caption.textContent,'');
  frames.now=4501;context.render();assert.equal(nodes.health.caption.textContent,'5s');
  frames.now=9500;context.render();assert.equal(nodes.health.caption.hidden,true);assert.match(nodes.health.key.title,/9s/);
 }
 const {context,nodes,frames}=hud(60000,true);context.render();assert.equal(nodes.health.caption.textContent,'15s');
 frames.now=15500;context.render();assert.equal(nodes.health.caption.hidden,true);assert.match(nodes.health.key.title,/15s/);
});
test('a prepared same-level fighter can win but cannot idle through late bosses on passive healing and potions',()=>{
 const {fightDungeon}=require('./fixtures/dungeon-reference.cjs');
 for(const id of ['krieg','crocodile','kuma','akainu']){
  const active=fightDungeon(id),idle=fightDungeon(id,{attack:false});
  assert.equal(active.result,'win',id+' prepared combat remains viable');
  assert(active.potionsUsed>0,id+' requires potion support in the reference battle');
  assert(active.minimumHPPercent<80,id+' presents real health pressure');
  assert.equal(idle.result,'loss',id+' cannot be tanked indefinitely without fighting');
  for(const kind of ['health','mana']){
   const uses=active.potionUses.filter(p=>p.kind===kind);
   for(let i=1;i<uses.length;i++)assert(uses[i].at-uses[i-1].at>=15000);
  }
 }
});
test('new characters and existing battles can load the split potion timers',()=>{
 assert.doesNotThrow(()=>E.upgradeBalance(null));
 const b={rulesHash:'65dc4cc0d736f39f0fcb3ff555535fb78883f3ea52ff012ab71b19938e5252ca',hp:100,potionReadyAt:3000};
 E.upgradeBalance(b);
 assert.equal(b.rulesHash,E.rulesHash);
 assert.equal(b.potionReadyAt,3000);
});
