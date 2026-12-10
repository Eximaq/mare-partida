'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const UI=require('../apps/account-client/game-ui.js');
function snapshot(){const id='god-valley:2026-12-03:1',peers=Array.from({length:20},(_,i)=>({id:'player-'+i,name:'Player '+i,factionId:i<5?'pirate':i<10?'marine':i<15?'revolutionary':'government',classId:'sword',connected:true,instanceId:id,hp:100,maxHp:120,equipment:{weapon:{def:0}},appearance:{hairStyle:'sample'},world:{mapId:'good-valley',position:{x:600+i,y:700}}}));return {battle:{godValleyInstanceId:id},godValley:{policy:{maxParticipants:20},arena:{id},peers}};}
test('God Valley presents the other 19 room members and targets only its 15 enemies',()=>{
 assert.equal(typeof UI.godValleyPresentation,'function');
 const online=snapshot(),view=UI.godValleyPresentation(online,'player-0','pirate');
 assert.equal(view.peers.length,19);assert.equal(view.targets.length,15);
 assert.deepEqual(view.peers[0].equipment,{weapon:{def:0}});
 assert(view.targets.every(p=>p.source==='god-valley'&&p.factionId!=='pirate'&&p.maxHP===120));
 assert.equal(view.targets[0].x,605);
});
test('God Valley never displays disconnected players, other matches or enemy corpses as attack targets',()=>{
 assert.equal(typeof UI.godValleyPresentation,'function');
 const online=snapshot();online.godValley.serverNow='2026-12-03T21:00:00Z';online.godValley.peers[9].protectedUntil=Date.parse(online.godValley.serverNow)+5000;online.godValley.peers[5].hp=0;online.godValley.peers[6].connected=false;online.godValley.peers[7].instanceId='god-valley:2026-12-03:2';online.godValley.peers[8].world.mapId='lobby';
 const view=UI.godValleyPresentation(online,'player-0','pirate');
 assert.equal(view.peers.length,16);assert.equal(view.targets.length,10);
 online.battle.godValleyInstanceId='old';assert.equal(UI.godValleyPresentation(online,'player-0','pirate'),null);
});
test('parallel rooms on the same map never share visible players or targets',()=>{
 const online=snapshot(),other=snapshot().godValley.peers.map(p=>({...p,id:'other-'+p.id,instanceId:'god-valley:2026-12-03:2'}));
 online.godValley.peers=[...other,...online.godValley.peers];
 const view=UI.godValleyPresentation(online,'player-0','pirate');
 assert.equal(view.peers.length,19);assert.equal(view.targets.length,15);
 assert(view.peers.every(p=>!p.id.startsWith('other-')));
});

function arenaStats({fruitId=null,classId='gunner',haki=false}={}){
 const E=require('../world-battle.cjs'),characters=require('../character-system.js'),T=require('../talent-system.js');
 const stats=characters.derive({classId,level:60},E.catalog.classes[classId],E.catalog.factions.pirate,{attack:0,defense:0,hp:0});
 const battle=E.create(null,stats,1000,()=>.5);battle.area='good-valley';battle.godValleyInstanceId='room';
 const context={classId,level:60,factionId:'pirate',fruitId,stats,baseStats:structuredClone(stats),build:T.empty(),now:1000,combatMode:'pvp',hero:{x:1000,y:1000},nav:{projectileClear:()=>true}};
 if(fruitId)E.fruitTransform(battle,false,context);
 if(haki){battle.haki.unlocked=true;battle.haki.current=100;battle.haki.mastery={version:1,seq:0,ranks:{},completedVersions:{armament:1,conqueror:1},migration:null};}
 const preview={rulesetId:'original-character-v1',classId,level:60,stats:structuredClone(E.combatStats(battle,context))};
 const data={character:{id:'self'},online:{state:{version:8},battle,combatPreview:preview,godValley:{arena:{id:'room'}}}};
 const frame=()=>{const stats=structuredClone(E.combatStats(battle,context));data.online.godValley.self={id:'self',stats};data.online.haki={state:structuredClone(battle.haki),runtime:structuredClone(battle.hakiRuntime)};return stats;};
 frame();return {E,battle,context,data,frame,preview};
}

test('God Valley uses current transformed range from the arena frame while the complete preview stays unchanged',()=>{
 const f=arenaStats({fruitId:'akuma_ushi_giraffe'}),before=f.preview.stats.range;
 assert.equal(f.E.fruitTransform(f.battle,true,f.context),true);const confirmed=f.frame();
 assert.notEqual(confirmed.range,before);assert.equal(f.battle.fruit.transformed,true);
 assert.equal(UI.derived({},f.data).range,confirmed.range);
 assert.strictEqual(f.data.online.combatPreview,f.preview);assert.equal(f.preview.stats.range,before);
});

test('God Valley frames update active Haki defense and remove it when King Haki exhausts the resource',()=>{
 const f=arenaStats({haki:true}),before=f.preview.stats.defense;
 assert.equal(f.E.hakiToggle(f.battle,'armament').ok,true);let confirmed=f.frame();
 assert(confirmed.defense>before);assert.equal(UI.derived({},f.data).defense,confirmed.defense);
 f.battle.haki.current=50;assert.equal(f.E.hakiCast(f.battle,f.context).ok,true);confirmed=f.frame();
 assert.equal(f.data.online.haki.state.current,0);assert.equal(f.data.online.haki.runtime.active,null);
 assert.equal(UI.derived({},f.data).defense,confirmed.defense);assert.equal(confirmed.defense,before);
 assert.strictEqual(f.data.online.combatPreview,f.preview);
});

test('God Valley removes expired movement buffs on the next frame without a full character refresh',()=>{
 const f=arenaStats({fruitId:'akuma_horu_horu'}),before=f.preview.stats.moveSpeed;
 f.battle.fruit.effects.horuSpeedUntil=2;let confirmed=f.frame();
 assert(confirmed.moveSpeed>before);assert.equal(UI.derived({},f.data).moveSpeed,confirmed.moveSpeed);
 f.context.now=3000;confirmed=f.frame();
 assert.equal(UI.derived({},f.data).moveSpeed,before);assert.equal(confirmed.moveSpeed,before);
 assert.strictEqual(f.data.online.combatPreview,f.preview);
});

test('God Valley uses contextual PvP stats once and refuses a self projection from another actor or arena',()=>{
 const canonical={maxHP:1200,maxEnergy:200,defense:80,healthRegen:0,vitalityHealthRegen:0,vitalityRegenRate:0,protection:.4};
 const confirmed={...canonical,maxHP:1080,defense:108,protection:.2}; // Cyborg PvP with an active Bison buff.
 const data={character:{id:'self'},online:{battle:{godValleyInstanceId:'room'},
  combatPreview:{rulesetId:'original-character-v1',classId:'cyborg',level:60,stats:canonical},
  godValley:{arena:{id:'room'},self:{id:'self',stats:confirmed}}}};
 assert.equal(UI.derived({},data).maxHP,confirmed.maxHP,'the frame already includes the PvP HP scale');
 const fallback=()=>{const state=structuredClone(data);delete state.online.godValley.self;return UI.derived({},state);};
 data.online.godValley.self.id='other';assert.deepEqual(UI.derived({},data),fallback());
 data.online.godValley.self.id='self';data.online.godValley.arena.id='other-room';assert.deepEqual(UI.derived({},data),fallback());
 data.online.godValley.arena.id='room';delete data.online.battle.godValleyInstanceId;assert.deepEqual(UI.derived({},data),fallback());
});
