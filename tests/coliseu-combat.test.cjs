const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const C=fs.existsSync(path.join(__dirname,'../coliseu-combat.cjs'))?require('../coliseu-combat.cjs'):{};
const E=require('../world-battle.cjs'),characters=require('../character-system.js'),forge=require('../forge-system.js');
function inputs(){
 return Object.fromEntries(['challenger','defender'].map((id,i)=>{
  const classId=i?'gunner':'sword',level=60,factionId=i?'marine':'pirate';
  const stats=characters.derive({classId,level},E.catalog.classes[classId],E.catalog.factions[factionId],forge.aggregate({},[]));
  return [id,{id,name:id,classId,level,factionId,stats,baseStats:structuredClone(stats),build:require('../talent-system.js').empty(),haki:{unlocked:false},
   preferences:{autoHealthPotion:true,autoManaPotion:true},potions:999,manaPotions:999}];
 }));
}
function rng(){let seed=104729;return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);}
test('Coliseu runs real two-sided automatic combat on Dressrosa and leaves source loadouts unchanged',()=>{
 assert.equal(typeof C.simulate,'function');
 const source=inputs(),before=JSON.stringify(source),fight=C.simulate('challenger','defender',source,{startedAt:100000,rng:rng()});
 assert.equal(fight.mapId,'dressrosa-colosseum');assert.equal(JSON.stringify(source),before);
 assert.ok(fight.durationMs>0&&fight.durationMs<=90000);assert.ok(fight.frames.length<=901);
 assert.ok(fight.frames.some(f=>f.actors.some(a=>a.hp<a.maxHP)),'actual damage is present in the saved playback');
 for(const frame of fight.frames)for(const actor of frame.actors){
  assert.ok(C.navigation().walkable(actor.hero.x,actor.hero.y));
  assert.ok(actor.hp>=0&&actor.hp<=actor.maxHP);assert.ok(actor.energy>=0);
 }
 assert.ok(fight.frames.some(f=>f.events.some(e=>['attack','skill'].includes(e.type))));
 assert.ok(fight.frames.every(f=>f.events.every(e=>!/potion/i.test(e.type))));
});
test('seeded replays are deterministic and caller potion stock or manual-auto preference cannot change combat',()=>{
 assert.equal(typeof C.simulate,'function');
 const source=inputs(),a=C.simulate('challenger','defender',source,{startedAt:100000,rng:rng()});
 for(const actor of Object.values(source)){actor.potions=0;actor.manaPotions=0;actor.preferences={autoHealthPotion:false,autoManaPotion:false};actor.auto=false;}
 const b=C.simulate('challenger','defender',source,{startedAt:100000,rng:rng()});
 assert.deepEqual(a,b);
});
test('the final replay frame includes pending confirmed recovery on KO and timeout',()=>{
 for(const timeout of [false,true]){
  const source=inputs(),pending={};
  if(timeout)for(const actor of Object.values(source))actor.stats.maxHP=actor.baseStats.maxHP=1000000;
  const fight=C.simulate('challenger','defender',source,{startedAt:100000,rng:rng(),project:actor=>{
   pending[actor.id]=structuredClone(actor.battle.resourceVisuals||{});
  }});
  assert.equal(fight.result==='draw',timeout,'fixture reaches the intended end condition');
  assert.deepEqual(pending,{challenger:{},defender:{}},'no earned recovery remains outside the last frame');
  const final=fight.frames.at(-1);
  assert(final.events.some(event=>['heal','energy'].includes(event.type)&&event.amount>0&&event.atMs===final.atMs),'final recovery is visible at the recorded boundary');
 }
});
test('the replay preserves the kind of a confirmed defensive talent',()=>{
 const source=inputs(),defender=source.defender;
 defender.classId='cyborg';defender.stats=characters.derive({classId:'cyborg',level:defender.level},E.catalog.classes.cyborg,E.catalog.factions.marine,forge.aggregate({},[]));
 defender.stats.maxHP=60;defender.baseStats=structuredClone(defender.stats);defender.build.keystone='energyShield';
 const fight=C.simulate('challenger','defender',source,{startedAt:100000,rng:rng()});
 const notices=fight.frames.flatMap(frame=>frame.events).filter(event=>event.type==='talent');
 assert(notices.some(event=>event.actorId==='defender'&&event.kind==='energyShield'),'the actual shield receipt keeps its visual identity');
});
test('immortal protection records zero-loss receipts for subsequent source hits',()=>{
 const source=inputs(),defender=source.defender,protectedFrames=new Set();
 defender.classId='brawler';defender.stats=characters.derive({classId:'brawler',level:defender.level},E.catalog.classes.brawler,E.catalog.factions.marine,forge.aggregate({},[]));
 defender.stats.maxHP=60;defender.baseStats=structuredClone(defender.stats);defender.build.ultimate='immortal';
 const fight=C.simulate('challenger','defender',source,{startedAt:100000,rng:rng(),project:(actor,at)=>{
  if(actor.id==='defender'&&actor.battle.talents?.ultimate?.immortal>0)protectedFrames.add(at-100000);
 }});
 const trigger=fight.frames.find(frame=>frame.events.some(event=>event.type==='talent'&&event.kind==='immortal'));
 assert(trigger,'the real combat activates Immortal');
 const protectedHits=fight.frames.filter(frame=>frame.atMs>trigger.atMs&&protectedFrames.has(frame.atMs)&&frame.events.some(event=>event.type==='damage'&&event.targetId==='defender'));
 assert(protectedHits.length>=2,'the regression exercises repeated attacks during confirmed immunity');
 for(const frame of protectedHits)assert(frame.events.some(event=>event.type==='hurt'&&event.actorId==='defender'&&event.amount===0),'source damage receives a confirmed zero-loss counterpart at '+frame.atMs);
});
