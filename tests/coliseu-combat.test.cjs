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
