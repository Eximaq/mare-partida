'use strict';
// Server-only simulation. The original catalogues remain the source of balance.
const {randomUUID,createHash}=require('node:crypto'),fs=require('node:fs'),path=require('node:path');
const cp9=require('./cp9-monsters.js'),sabaody=require('./sabaody-monsters.js'),late=require('./late-archipelago-world.js');
const hunt=require('./hunt-system.js'),behavior=require('./monster-behavior.js'),characters=require('./character-system.js'),attributes=require('./attribute-rules.js');
const dungeons=require('./boss-dungeon-system.js'),dungeonCombat=require('./boss-dungeon-combat.js'),dungeonTiming=require('./dungeon-timing.cjs');
const mapExports=require('./world-map-exports.js'),dungeonMap=mapExports.get('quest-dungeons');
const prison=require('./prison-system.js'),prisonMap=require('./impel-down-world.js');
const worldMonsterCatalog=require('./monster-game-catalog.js').create({monsters:require('./monster-catalog.js'),city:require('./alubarna-world.js'),dungeons:require('./boss-dungeon-system.js')});
const prisonCatalog=Object.fromEntries(Object.entries(worldMonsterCatalog).filter(([,monster])=>!monster.worldOnly));
const H=require('./haki-system.js'),fruits=require('./fruit-runtime.cjs'),zoan=require('./zoan-art.js');
const talents=require('./talent-runtime.cjs'),{T,U,TC}=talents;
const talentVisuals=require('./talent-visuals.cjs');
const catalog=require('./character-catalog.js').create({characters});
require('./combat-vfx-data.js');const vfx=require('./combat-vfx.js');
const projectileVisuals=require('./projectile-visuals.cjs');
const Policy=require('./combat-action-policy.js');
const {potionCooldownMs,potionRecovery,automaticPotion}=require('./item-catalog.js');
// Every PvP adapter uses this outgoing boundary; PvE retains monsterDamage.
const pvpDamageScale=.25;
const classBalance=require('./combat-balance.js');
const classSkill=(classId,index,c)=>classBalance.classSkill(catalog.classes[classId]?.skills[index],c);
const sources=['combat-balance.js','sword-compendium.js','daily-sword-battle.cjs','daily-sword-boss-combat.js','daily-sword-boss-specials.json','attribute-rules.js','equipment-sets.js','forge-system.js','item-catalog.js','inventory-batch.js','combat-action-policy.js','zoan-art.js','awakening-catalog.js','awakening-system.js','akuma-system.js','akuma-passives.js','neko-system.js','ushi-system.js','ushi-rules.js','ushi-art-data.js','wolf-system.js','wolf-data.js','doru-system.js','doru-data.js','rank-c-system.js','rank-c-data.js','rank-c-expansion.js','rank-c-expansion-data.js','rank-b-system.js','rank-b-data.js','hoya-system.js','hoya-data.js','jiki-system.js','jiki-data.js','ryu-system.js','ryu-data.js','fruit-summon-runtime.cjs','fruit-lower-runtime.cjs','fruit-runtime.cjs','fruit-visuals.cjs','fruit-lower-visuals.cjs','rank-a-system.js','rank-a-data.js','rank-a-expansion.js','rank-s-system.js','rank-s-data.js','haki-system.js','haki-progression.js','dungeon-timing.cjs','dungeon-boss-art-data.js','cp9-monsters.js','thriller-monsters.js','cp9-sprites.js','thriller-sprites.js','enies-dungeon-art.js','sabaody-monsters.js','sabaody-sprites.js','sabaody-dungeon-art.js','marineford-monsters.js','prepared-dungeon-bosses.js','prepared-dungeon-boss-art-data.js','late-archipelago-map-data.js','late-archipelago-world.js','boss-dungeon-combat.js','prison-system.js','monster-game-catalog.js','boss-dungeon-system.js','hunt-system.js','archipelago.js','monster-behavior.js','monster-catalog.js','character-system.js','character-catalog.js','combat-vfx.js','combat-vfx-data.js','projectile-visuals.cjs','world-map-exports-data.js','loguetown-map-data.js','arlong-map-data.js','baratie-map-data.js','syrup-map-data.js','rare-animals-map-data.js','dawn-village-map-data.js','conchas-marine-map-data.js','orange-town-map-data.js','prototypes/maps/dawn/map-data.js','prototypes/maps/conchas/map-data.js','prototypes/maps/orange/map-data.js','prototypes/maps/rare/map-data.js','east-blue-modular-map-data.js','alabasta-desert-map-data.js','alubarna-city-map-data.js','boss-arena-map-data.js','marineford-map-data.js','skypiea-map-data.js','skypiea-world.js','world-battle.cjs','akainu-combat.js','weekly-admirals.js','weekly-boss-rules.cjs','weekly-boss-battle.cjs','chronicles-rules.cjs','chronicles-rules.js','chronicles-battle.cjs','party-battle.cjs','party-rules.cjs','talent-system.js','talent-combat.js','ultimate-system.js','talent-runtime.cjs'];
const rulesHash=createHash('sha256').update(sources.map(f=>f+fs.readFileSync(path.join(__dirname,f),'utf8').replaceAll('\r\n','\n')).join('\0')).digest('hex');
const balanceVersion=characters.monsterBalance.version;
const previousCombatBalanceHash='79757120bb8b9c5c757f42e41634892bc295a9f141924d6617135aded0a13f53';
const previousBalanceHash='c6129a2128183184726fcaa7375746ba192117780add77a91867d78a0fc15a1b';
const priorBalanceHashes=new Set([previousBalanceHash,'3c3abd53210f73539fe46107f4d91449212ffa6a9ec47f077aba96823e1c1743','8a7832817164137faed714a2ead01559c6c5801e6989c2a1a3aed55d3f2b383a','c9880d32ec0c0e161200b4f17a08b6a2b762360ae35ebdc40c414ce36c43d240','af7565fe0be56f7430216ed4d617953ccc25eea962245cb09f93dd21796c8b34','6ec1642796a685e114cdc27e528bc2f9ff82cc18123f6dce68e639ee6bc890a8','79cf407896a79045951d84214601438b80b1b121dea598f6a66619f76935a82f','c2892b86769d34771992370021a9a7edc76a89fb18e62d3f44d02900308b5f46','33f5c37bd55b0dc9a052d31c9e7d68f760bb31122337fb1da73058050083fa6a','063ad6d7e40b3146f8542e122e64cff8078b7eb61c49b0722d7e32044be2b461']);
// A new terrain projection invalidates old coordinates, not combat rewards,
// enemy HP or stable slot IDs. Party rooms use this same projection.
const previousSkypieaHash='0c6dbd3c8a12bb2e1958e830b6bdf3149be9cb911f976f7722ff11d99867b8c0';
const previousSkypieaSceneHash='28c090f587fc5f11aa1f007f8008b509cfdd31e630fba12d83a8acfbb8391adf';
const previousSkypieaArrivalHash='c66c9af7ffaae0d2d98c47196f5edee82ff4fa0875da9f0d08c1cf37b1e7c401';
const previousLoguetownHash='cd060e983a8453a1ef8414cc2f9efea2f19f7c5b64021b98a3318540422f610b';
const previousArlongHash='315259efc3b292e009398c8951e188f43f791abf03fff5a21ad6dc14bad9f4cc';
const previousBaratieHash='b35bd06e55109403600915cb0e386f9928d3f4166b24d527f9912e1bd9b01d61';
const previousSyrupHash='77987989a99918858134db83b9767b30bc1fb83ab432ffbe04861b9b502b1c7d';
const previousRareHash='c69b729bc7c2dcf29503e803e0d6c1e09ffb5293b42bf8bd9eb400377deece91';
const previousDawnHash='0dfdc472b3ec8f7213d274bff111ed2c152d27e76dcbed3e587255713cec8bbd';
const previousConchasHash='b936a87dc26fa164f795e1b77931888790932a37a27acdeb36c3b62152546c07';
const previousOrangeHash='65190d0d471d444bab81b8c46ded2948934fddb0dce0ea72820c91462f949e80';
const previousAlabastaHash='c91ad59190d5a25a2214bf4c79f3f50e4e76b84dc8050f5044ee43dbf4132518';
const previousAlubarnaHash='6a3e08adcb2eec3da5122e2eaba5ef0f5898bdf180fdd49b34f30298d86adc65';
const previousBossArenaHash='c9607a8978503a6a30677f041a6c8f24a932be20932e322da0f80366b0e35d32';
const previousMarinefordHash='df87a9e7018eff5bcbee1d33a2d8ba3347ff3fc019133d6c0bdf86f8145e51cc';
const previousHuntProgressionHash='cd060e983a8453a1ef8414cc2f9efea2f19f7c5b64021b98a3318540422f610b';
const previousWorldXpHash='25e85126fbe82f0bb9367589fc80c5a183fd64bc8ee2530d83d6bd14d8e3a142';
const previousProgressionReleaseHash='6d92bfa8026e119f3fcb25a55a605cf4b4b89f4d1e34887deaaede7981e7bdea';
const previousHdMapsHash='132be50d66d77d11a46dff57be1d0a7c7c5a51125da40fe279c468032d3ff67e';
const isSkypieaArea=area=>/^skypiea-0[1-4]$/.test(area);
const isAlubarnaArea=area=>/^alubarna-0[1-5]$/.test(area);
const isMarinefordArea=area=>/^marineford-0[1-6]$/.test(area);
function reanchorAuthoredMobs(area,mobs,nav){
 if(!Array.isArray(mobs))return false;
 const slots=new Map(behavior.slots(area).map(s=>[s.id,s])),moves=[];
 for(const m of mobs){
  const p=m.source==='world'&&slots.get(m.spawnId);
  if(!p||(m.anchorX===p.x&&m.anchorY===p.y&&m.district===p.sector))continue;
  moves.push({x:m.anchorX,y:m.anchorY,slot:p});
  Object.assign(m,{x:p.x,y:p.y,anchorX:p.x,anchorY:p.y,district:p.sector});
  behavior.disengage(m);
 }
 if(nav&&moves.length)for(const m of mobs){
  if(m.source!=='world'||!m.partyExtra||slots.has(m.spawnId))continue;
  const closest=moves.reduce((a,p)=>!a||Math.hypot(m.anchorX-p.x,m.anchorY-p.y)<Math.hypot(m.anchorX-a.x,m.anchorY-a.y)?p:a,null);
  const goal={x:closest.slot.x+(m.anchorX-closest.x),y:closest.slot.y+(m.anchorY-closest.y)};
  const p=nav.walkable(goal.x,goal.y)&&nav.path(closest.slot,goal).length?goal:nav.nearest(goal);
  const anchor=p&&nav.path(closest.slot,p).length?p:closest.slot;
  Object.assign(m,{x:anchor.x,y:anchor.y,anchorX:anchor.x,anchorY:anchor.y,district:closest.slot.sector});
  behavior.disengage(m);
 }
 return moves.length>0;
}
function reanchorSkypieaMobs(area,mobs,nav){
 return isSkypieaArea(area)&&reanchorAuthoredMobs(area,mobs,nav);
}
function reanchorLoguetownMobs(area,mobs,nav){
 if(area!=='loguetown')return false;
 // Old party snapshots can be projected before the worker has persisted the
 // canonical room. Extras need the same navigable destination as base slots.
 if(!nav&&Array.isArray(mobs)&&mobs.some(m=>m.partyExtra))nav=require('./world-catalog.cjs').load().navigation(area);
 return reanchorAuthoredMobs(area,mobs,nav);
}
function reanchorArlongMobs(area,mobs,nav){
 if(area!=='arlong')return false;
 if(!nav&&Array.isArray(mobs)&&mobs.some(m=>m.partyExtra))nav=require('./world-catalog.cjs').load().navigation(area);
 return reanchorAuthoredMobs(area,mobs,nav);
}
function reanchorBaratieMobs(area,mobs,nav){
 if(area!=='baratie')return false;
 if(!nav&&Array.isArray(mobs)&&mobs.some(m=>m.partyExtra))nav=require('./world-catalog.cjs').load().navigation(area);
 return reanchorAuthoredMobs(area,mobs,nav);
}
function reanchorSyrupMobs(area,mobs,nav){
 if(area!=='syrup')return false;
 if(!nav&&Array.isArray(mobs)&&mobs.some(m=>m.partyExtra))nav=require('./world-catalog.cjs').load().navigation(area);
 return reanchorAuthoredMobs(area,mobs,nav);
}
function reanchorRareMobs(area,mobs,nav){
 if(area!=='rare')return false;
 if(!nav&&Array.isArray(mobs)&&mobs.some(m=>m.partyExtra))nav=require('./world-catalog.cjs').load().navigation(area);
 return reanchorAuthoredMobs(area,mobs,nav);
}
function reanchorDawnMobs(area,mobs,nav){
 if(area!=='beach')return false;
 if(!nav&&Array.isArray(mobs)&&mobs.some(m=>m.partyExtra))nav=require('./world-catalog.cjs').load().navigation('dawn');
 return reanchorAuthoredMobs(area,mobs,nav);
}
function reanchorConchasMobs(area,mobs,nav){
 if(area!=='swamp')return false;
 if(!nav&&Array.isArray(mobs)&&mobs.some(m=>m.partyExtra))nav=require('./world-catalog.cjs').load().navigation('conchas');
 return reanchorAuthoredMobs(area,mobs,nav);
}
function reanchorOrangeMobs(area,mobs,nav){
 if(area!=='orange')return false;
 if(!nav&&Array.isArray(mobs)&&mobs.some(m=>m.partyExtra))nav=require('./world-catalog.cjs').load().navigation(area);
 return reanchorAuthoredMobs(area,mobs,nav);
}
function reanchorAlabastaMobs(area,mobs,nav){
 if(area!=='alabasta')return false;
 if(!nav&&Array.isArray(mobs)&&mobs.some(m=>m.partyExtra))nav=require('./world-catalog.cjs').load().navigation(area);
 return reanchorAuthoredMobs(area,mobs,nav);
}
function reanchorAlubarnaMobs(area,mobs,nav){
 if(!isAlubarnaArea(area))return false;
 if(!nav&&Array.isArray(mobs)&&mobs.some(m=>m.partyExtra))nav=require('./world-catalog.cjs').load().navigation(area);
 return reanchorAuthoredMobs(area,mobs,nav);
}
function reanchorMarinefordMobs(area,mobs,nav){
 if(!isMarinefordArea(area))return false;
 if(!nav&&Array.isArray(mobs)&&mobs.some(m=>m.partyExtra))nav=require('./world-catalog.cjs').load().navigation(area);
 return reanchorAuthoredMobs(area,mobs,nav);
}
function upgradeMarinefordGeometry(b){
 if(isMarinefordArea(b.area))reanchorMarinefordMobs(b.area,b.mobs);
 else if(b.area==='marineford'&&b.weeklyBossInstanceId&&!b.weeklyBossTest){
  const point=mapExports.get('marineford').weeklyBossSpawn;
  for(const m of b.mobs||[]){
   if(!point||m.source!=='weekly-boss'||m.weeklyBossId!=='akainu'||m.anchorX===point.x&&m.anchorY===point.y)continue;
   Object.assign(m,{x:point.x,y:point.y,anchorX:point.x,anchorY:point.y});behavior.disengage(m);m.action=null;
  }
 }else return;
 cancel(b);resetHaki(b);
}
function upgradeAlubarnaGeometry(b){
 if(!isAlubarnaArea(b.area))return;
 reanchorAlubarnaMobs(b.area,b.mobs);
 cancel(b);resetHaki(b);
}
function upgradeAlabastaGeometry(b){
 if(b.area!=='alabasta')return;
 reanchorAlabastaMobs(b.area,b.mobs);
 cancel(b);resetHaki(b);
}
function upgradeOrangeGeometry(b){
 if(b.area!=='orange')return;
 reanchorOrangeMobs(b.area,b.mobs);
 cancel(b);resetHaki(b);
}
function upgradeConchasGeometry(b){
 if(b.area!=='swamp')return;
 reanchorConchasMobs(b.area,b.mobs);
 cancel(b);resetHaki(b);
}
function upgradeDawnGeometry(b){
 if(b.area!=='beach')return;
 reanchorDawnMobs(b.area,b.mobs);
 cancel(b);resetHaki(b);
}
function upgradeRareGeometry(b){
 if(b.area!=='rare')return;
 reanchorRareMobs(b.area,b.mobs);
 cancel(b);resetHaki(b);
}
function upgradeSyrupGeometry(b){
 if(b.area!=='syrup')return;
 reanchorSyrupMobs(b.area,b.mobs);
 cancel(b);resetHaki(b);
}
function upgradeBaratieGeometry(b){
 if(b.area!=='baratie')return;
 reanchorBaratieMobs(b.area,b.mobs);
 cancel(b);resetHaki(b);
}
function upgradeArlongGeometry(b){
 if(b.area!=='arlong')return;
 reanchorArlongMobs(b.area,b.mobs);
 cancel(b);resetHaki(b);
}
function upgradeLoguetownGeometry(b){
 if(b.area!=='loguetown')return;
 reanchorLoguetownMobs(b.area,b.mobs);
 cancel(b);resetHaki(b);
}
function addHuntLedgers(b){
 const areas=b?.hunts?.areas;if(!areas)return;
 const codes=['skypiea-02','skypiea-03','skypiea-04','enies-lobby-01','enies-lobby-02','enies-lobby-03','enies-lobby-04','enies-lobby-05',...late.specs.map(s=>s.id)].filter(id=>hunt.get(id)&&!Object.hasOwn(areas,id));
 if(!codes.length)return;
 const defaults=hunt.migrate({}).hunts.areas;
 for(const id of codes)areas[id]=defaults[id];
}
function upgradeBossArenaGeometry(b){
 if(b.area!=='quest-dungeons')return;
 let rehearsal;
 for(const m of b.mobs||[]){
  let point;
  if(b.dungeon&&m.source==='boss-dungeon')point=dungeonMap.enemySpawn;
  else if(b.weeklyBossTest&&b.weeklyBossInstanceId&&m.source==='weekly-boss'){
   rehearsal??=require('./world-catalog.cjs').load().navigation('quest-dungeons').nearest({x:dungeonMap.spawn.x,y:dungeonMap.spawn.y-180});
   point=rehearsal;
  }
  if(!point)continue;
  if(m.anchorX!==point.x||m.anchorY!==point.y)Object.assign(m,{x:point.x,y:point.y,anchorX:point.x,anchorY:point.y});
  behavior.disengage(m);
  if(m.source==='boss-dungeon')dungeonCombat.cancel(m);
  else m.action=null;
 }
 cancel(b);resetHaki(b);
}
function upgradeHuntProfiles(b){
 applyCurrentEncounterBalance(b);
 for(const m of b.mobs||[]){
  if(m.source!=='world'||m.type==='boss'||m.huntVersion===hunt.profileVersion)continue;
  const area=m.area||b.area,sector=hunt.get(area)?.sectors.find(s=>s.id===m.district);
  if(!sector||!sector.roles.includes(m.type))continue;
  const profile=hunt.profile(area,sector.id,m.type),oldAttackSec=m.attackSec;
  const hp=m.alive?Math.min(profile.maxHP,Math.ceil(profile.maxHP*m.hp/Math.max(1,m.maxHP))):0;
  Object.assign(m,profile,{hp,huntVersion:hunt.profileVersion,balanceVersion});
  if(!m.telegraph&&oldAttackSec>0&&m.attackClock>0)m.attackClock*=m.attackSec/oldAttackSec;
 }
}
function applyCurrentEncounterBalance(b){
 const prisonSpec=b.prison?.spec?.impelCurveRevision!==prison.CURVE_REVISION&&b.prison&&prison.resolveEncounter(b.prison.spec,prisonCatalog);
 if(prisonSpec)b.prison.spec=prisonSpec;
 for(const m of b?.mobs||[]){
  const interval=m.source==='impel-down'?(b.prison?.spec?.attackSec??characters.monsterAttackInterval):characters.monsterAttackInterval;
  if(Number.isFinite(m.attackSec)&&m.attackSec!==interval){
   if(!m.telegraph&&m.attackSec>0&&m.attackClock>0)m.attackClock*=interval/m.attackSec;
   m.attackSec=interval;
  }
  if(prisonSpec&&m.source==='impel-down'){
   if(m.maxHP!==prisonSpec.hp)m.hp=m.alive?Math.min(prisonSpec.hp,Math.ceil(prisonSpec.hp*m.hp/Math.max(1,m.maxHP))):0;
   const {hp,atk,def,magicDefense,speed,accuracy,attributePoints,impelCurveRevision}=prisonSpec;
   Object.assign(m,{maxHP:hp,attack:atk,defense:def,magicDefense,speed,accuracy,attributePoints,impelCurveRevision});
  }
  const area=m.area??b.area;
  if(m.source==='world'&&area==='beach'&&['cesar','boss'].includes(m.type)){
   const sector=hunt.sectors(area).find(s=>s.id===m.district)||hunt.sectors(area)[0];
   const profile=hunt.profile(area,sector.id,m.type);
   if(m.maxHP!==profile.maxHP)m.hp=m.alive?Math.min(profile.maxHP,Math.ceil(profile.maxHP*m.hp/Math.max(1,m.maxHP))):0;
   m.maxHP=profile.maxHP;m.attack=profile.attack;
  }
 }
}
const previousModularMapsHash='0c6eed19d6c5218066779d482f7027c8a39a5b2be664faeca1c369c044969f5d';
function upgradeBalance(b){
 // This release only adds confirmed resource-feedback events. Preserve live
 // encounters, actions, rewards and cooldowns from the exact deployed baseline.
 if(b?.rulesHash==='60bd96741fe72740d18a420a3a6beaa7331270f4bc6c31675dc40258a6a6605b'){b.rulesHash=rulesHash;return;}
 if(!b)return;
 // Secondary class targeting and confirmed talent visuals preserve the exact
 // predecessors, including live resources, cooldowns, jobs and reward state.
 if(['60bd96741fe72740d18a420a3a6beaa7331270f4bc6c31675dc40258a6a6605b','f5da8bd27b283725bcdb3bf1a4f7fe7df6af459ee05bdb70a60914ed85a1479e','65dc4cc0d736f39f0fcb3ff555535fb78883f3ea52ff012ab71b19938e5252ca'].includes(b.rulesHash)){b.rulesHash=rulesHash;return;}
 // Persistent PvP selection preserves the already published live simulation.
 if(b.rulesHash==='0e82b0547b4581f8b582a3b708b724643bca8ed544f927877df19a14f377e3ce'){b.rulesHash=rulesHash;return;}
 // Exact current main and the published manual-duel branch keep their live
 // resources and pending actions when receiving the realtime PvP adapters.
 if(['147a3dc36320981b0faebda8d1e98e2839ec3a80c6f30c091a0ad63aea20766d'].includes(b.rulesHash)){b.rulesHash=rulesHash;return;}
 // Reconcile the exact main and Akuma release snapshots without clearing
 // in-flight Focus metadata, fruit recasts or daily prison encounter state.
 if(['b7a0ce17bf68a888e4aef65b5bedde4b14d2c37ccc4a6c6085d4f8945ff6205b','d5a7673dee8f2c3db821e78741df2779dabee6dc5b5fb6a7bf77ac85601084b6'].includes(b.rulesHash)){b.rulesHash=rulesHash;return;}
 // Daily prison progress, gunner talents and Akuma fixes preserve every live
 // encounter, resource, cooldown and receipt from the verified predecessor.
 if(b.rulesHash==='53803e0fdfffe17cc64522ff6765fb8ceac5593dc341bc91e3f4e56d6a6511f4'){b.rulesHash=rulesHash;return;}
 // Party tactics and loot configuration keep the live encounter, equipment,
 // health and pending impacts from this exact predecessor intact.
 if(b.rulesHash==='f714d6ebd9c37b9767839c0c98268559a611824e888501282342bd7ca9ac3518'){b.rulesHash=rulesHash;return;}
 // Inventory limits and level-gated gear are derived from current owned items.
 // Resume main #507 without resetting live health, hunts or pending actions.
 if(b.rulesHash==='018214cd6b065b8c5f1a03111b3ed7ee18821c441ea8a53e6734d7affc1795aa'){b.rulesHash=rulesHash;return;}
 // The approved regional event appends catalog entries and a separate arena.
 // Existing encounters retain HP, timers, identities and reward receipts.
 if(b.rulesHash==='778bb6aea40d37b9cd3740786fa3f64701ee1a757f676adbb04683486c1362eb'){b.rulesHash=rulesHash;return;}
 // Class balance updates keep the live encounter, resources and cooldowns.
 if(b.rulesHash==='e07bc3273bfb4b36015bf76d40a3b96bfaee8ead67fa4f29ae8aa2ea06d0a808'){b.rulesHash=rulesHash;return;}
 // The bounded God Valley visual history does not change this live ruleset.
 if(b.rulesHash==='8c1a00f0d5e307447845cd83ea6c2ff9c0a80826fe69426b6b9c49b54dc1e8d4'){b.rulesHash=rulesHash;return;}
 // The dungeon damage rule is applied at impact. Keep current encounters,
 // pending hits and already-started potion deadlines from the deployed release.
 if(b.rulesHash==='b18149ae6ce1f96e23d80342e6d80cb995e0405bb03e154d2a644ef059c2279e'){b.rulesHash=rulesHash;return;}
 // Forge transfer and XP trading restrictions keep the deployed 4ee12b77
 // encounter intact, including pending attacks, timers and reward receipts.
 if(b.rulesHash==='93adc3f46d2b5e0909b78a3bddf082e22e5be537a98270e024721cff9d9eae4a'){b.rulesHash=rulesHash;return;}
 // Manual duels reuse the deployed attack pipeline and confirmed visual events.
 // Preserve the exact equipment-set/profession main state, including receipts.
 if(b.rulesHash==='c1995229603f9d71f6dbb157d8533b99213562f212caf4af14b7dcd57c6c5345'){b.rulesHash=rulesHash;return;}
 // Utilities only expands storage. Resume the exact deployed predecessor,
 // preserving targets, pending attacks, cooldowns, health and reward progress.
 if(b.rulesHash==='bb95eb82d119e7e836007932c8aee691a0d26f1fb46faee590dd1013be5cfedd'){b.rulesHash=rulesHash;return;}
 // Equipment sets derive from current owned gear. Resume only the audited
 // main #480 predecessor; never refill resources or restart existing actions.
 if(b.rulesHash==='528ad64b7ed71f975ecd4805ccece680f1b828dbe3eedaf5e37045ba397ef95e'){b.rulesHash=rulesHash;return;}
 // Forge support items and bound Impel rewards preserve all combat state from
 // main #477: no attack, cooldown, reward receipt or encounter is restarted.
 if(b.rulesHash==='e381bc33173cd106bc6543b1d0ef6ae68043d30ba5cd84c7896c7ccd88ab2b94'){b.rulesHash=rulesHash;return;}
 // This release adds presentation metadata without changing combat rules.
 // Preserve the exact deployed #470 state, including in-flight attacks/receipts.
 if(b.rulesHash==='fe6754cb5f62e47b4942337244639b0c552de4036aad31824054df211f67464c'){b.rulesHash=rulesHash;return;}
 // Presentation updates preserve the previous live encounter and its timers.
 if(b.rulesHash==='7c488c5157959ffdfa0aec67e9c3ed8bc8512f947c123b15033fde6f17092d24'){b.rulesHash=rulesHash;return;}
 // Point-reset consumables append to the catalog without changing combat rules.
 // Recognize only the exact live predecessor; preserve its entire battle state.
 if(b.rulesHash==='f152466e34364c8d16398e22fe56c45d2afd2109313ccda7eb404d436da97bbb'){b.rulesHash=rulesHash;return;}
 if(b.rulesHash==='542963b7bc8bdd8f26070ff2dab115e53d206ee4d894c5c66c674f1e4ea9fa34')b.rulesHash=rulesHash;
 const previous=b.rulesHash;
 if(previous===previousModularMapsHash){applyCurrentEncounterBalance(b);b.rulesHash=rulesHash;}
 else upgradePreModularBalance(b);
 // A recognized predecessor may return early from the historic balance chain.
 // Every such save still needs the new spatial projection, without changing HP,
 // dead state, respawn deadlines, rewards, cooldowns or stable encounter IDs.
 if(previous!==rulesHash&&b.rulesHash===rulesHash){
  upgradeDawnGeometry(b);upgradeConchasGeometry(b);upgradeOrangeGeometry(b);upgradeRareGeometry(b);
 }
}
function upgradePreModularBalance(b){
 if(!b)return;
 applyCurrentEncounterBalance(b);
 // The prior live release only needs the revised Impel attributes; keep every
 // encounter identity, health fraction, cooldown and reward ledger in place.
 if(b.rulesHash==='549bb1903c69d694b218e44f963cdb8cb0e3b830db9efde8b93e3ef45eb24f19'){b.rulesHash=rulesHash;return;}
 if(['343aa156aaefa501811062a36ed756ed84ff26bb00e580265965c5ed9fe5eb16','48356465e459716586317eade359179013312d1e10064108b84e6d1ec92f29a9'].includes(b.rulesHash)){b.rulesHash=rulesHash;return;}
 const previous=b.rulesHash;
 // Existing timers keep their remaining duration; the new balance applies on the next cast.
 if(previous==='32369c4e9fa8c20614816be05d8f9f95a7f17d896b565691a82699389b85b318'){b.rulesHash=rulesHash;return;}
 // The prior live release keeps all encounter state except the updated floor stats.
 if(previous==='3298aee04b7eb328cc649ab0e2c59ecc8b9b06934ea0e771606f64a0119466cc'){b.rulesHash=rulesHash;return;}
 // The Coby catalog addition is cosmetic. Keep encounters started on main intact.
 if(previous==='6a43895f0ebf42980045ef3cc721dfacc3268d735a4f22670330c0c3f53d12c8'){b.rulesHash=rulesHash;return;}
 if(previous==='4e82332a2478e97c338dce899d03a903b88094411ca7b85fcfc82ecbdfe0c5de'){upgradeHuntProfiles(b);b.rulesHash=rulesHash;return;}
 if(previous==='1face7c0e920e13bce9aa40efd91033b7e12a2e52c97c91536cdf382cb6d8dac'){b.rulesHash=rulesHash;return;}
 if(previous==='9c64db609df47f8e2e907f2fe9637d98a5860c4f09941ab17e8622a001077ff7'){b.rulesHash=rulesHash;return;}
 if(previous===previousCombatBalanceHash){
  upgradeHuntProfiles(b);
  if(b.prison){
   const spec=prison.resolveEncounter(b.prison.spec,prisonCatalog);
   if(spec){
    b.prison.spec=spec;
    for(const m of b.mobs.filter(m=>m.source==='impel-down')){
     const hp=m.alive?Math.min(spec.hp,Math.ceil(spec.hp*m.hp/Math.max(1,m.maxHP))):0;
     const attackClock=m.attackClock>0&&m.attackSec>0?m.attackClock*spec.attackSec/m.attackSec:m.attackClock;
     Object.assign(m,{hp,maxHP:spec.hp,attack:spec.atk,defense:spec.def,magicDefense:spec.magicDefense,
      attackSec:spec.attackSec,attackClock,balanceVersion});
    }
   }
  }
  b.rulesHash=rulesHash;return;
 }
 // Weekly-only additions do not change positions, equipment or progression for this exact predecessor.
 if(['66b265a4555b30e71c6b6974e6e2de3475ead6403b1bb4f960b3f9a38bf3d47e','c2e241f755ef52e3a9329e6ca4e13b6c6bf30acf0d752f6bf556d2e11f3defaf'].includes(previous)){b.rulesHash=rulesHash;return;}
 // The HUD and roaming revisions share geometry and persisted combat state.
 if(['a31777150699ae84ce1df0543b2fae5494c705e55b48fa7cb7af4bf21b280c2e','eb6ffa130c71fa8bd20dc6e7251b65f27ffeb00466074b291315c1362bd33daa','e950b44c1ff96ed4ccb16311842b4fb113a8bd63edf1c064159d8c90741bc7b0','c42dab71e7bf6f7b99c8ef2ec83e55542c05a6ff75afd4df112b9fd95bfd1679','0e92a02be9e30a5ce884f8c5d50679cdd726f8f6a5fdcfe560a826aac6de08ef'].includes(previous)){b.rulesHash=rulesHash;return;}
 // The map branch already has every HD arena. Apply only the progression
 // branch's hunt profiles; active attacks and positions remain valid.
 if(previous===previousHdMapsHash){upgradeHuntProfiles(b);addHuntLedgers(b);b.rulesHash=rulesHash;return;}
 // This predecessor already has the HD dungeon arena. Leave its active fights
 // and private rehearsals untouched while moving only Marineford geometry.
 if(previous===previousMarinefordHash){upgradeMarinefordGeometry(b);upgradeHuntProfiles(b);addHuntLedgers(b);b.rulesHash=rulesHash;return;}
 if(previous===previousBossArenaHash){addHuntLedgers(b);b.rulesHash=rulesHash;}
 else upgradeHistoricalBalance(b);
 // Historical branches return early. Apply this scene change only after a
 // recognized upgrade, so every predecessor keeps its existing compatibility.
 if(previous!==rulesHash&&b.rulesHash===rulesHash){upgradeBossArenaGeometry(b);upgradeMarinefordGeometry(b);upgradeHuntProfiles(b);addHuntLedgers(b);}
}
function upgradeHistoricalBalance(b){
 if(!b)return;
 if(b.rulesHash===rulesHash){addHuntLedgers(b);return;}
 if(b.rulesHash===previousAlubarnaHash){
  upgradeAlubarnaGeometry(b);addHuntLedgers(b);b.rulesHash=rulesHash;return;
 }
 if(b.rulesHash===previousAlabastaHash){
  upgradeAlabastaGeometry(b);upgradeAlubarnaGeometry(b);addHuntLedgers(b);b.rulesHash=rulesHash;return;
 }
 if(b.rulesHash===previousOrangeHash){
  upgradeOrangeGeometry(b);upgradeAlabastaGeometry(b);upgradeAlubarnaGeometry(b);addHuntLedgers(b);b.rulesHash=rulesHash;return;
 }
 if(b.rulesHash===previousConchasHash){
  upgradeConchasGeometry(b);upgradeOrangeGeometry(b);upgradeAlabastaGeometry(b);upgradeAlubarnaGeometry(b);addHuntLedgers(b);b.rulesHash=rulesHash;return;
 }
 if(b.rulesHash===previousDawnHash){
  upgradeDawnGeometry(b);upgradeConchasGeometry(b);upgradeOrangeGeometry(b);upgradeAlabastaGeometry(b);upgradeAlubarnaGeometry(b);addHuntLedgers(b);b.rulesHash=rulesHash;return;
 }
 if(b.rulesHash===previousRareHash){
  upgradeRareGeometry(b);upgradeDawnGeometry(b);upgradeConchasGeometry(b);upgradeOrangeGeometry(b);upgradeAlabastaGeometry(b);upgradeAlubarnaGeometry(b);addHuntLedgers(b);b.rulesHash=rulesHash;return;
 }
 if(b.rulesHash===previousSyrupHash){
  upgradeSyrupGeometry(b);upgradeRareGeometry(b);upgradeDawnGeometry(b);upgradeConchasGeometry(b);upgradeOrangeGeometry(b);upgradeAlabastaGeometry(b);upgradeAlubarnaGeometry(b);addHuntLedgers(b);b.rulesHash=rulesHash;return;
 }
 if(b.rulesHash===previousBaratieHash){
  upgradeBaratieGeometry(b);upgradeSyrupGeometry(b);upgradeRareGeometry(b);upgradeDawnGeometry(b);upgradeConchasGeometry(b);upgradeOrangeGeometry(b);upgradeAlabastaGeometry(b);upgradeAlubarnaGeometry(b);addHuntLedgers(b);b.rulesHash=rulesHash;return;
 }
 if(b.rulesHash===previousArlongHash){
  upgradeArlongGeometry(b);upgradeBaratieGeometry(b);upgradeSyrupGeometry(b);upgradeRareGeometry(b);upgradeDawnGeometry(b);upgradeConchasGeometry(b);upgradeOrangeGeometry(b);upgradeAlabastaGeometry(b);upgradeAlubarnaGeometry(b);addHuntLedgers(b);b.rulesHash=rulesHash;return;
 }
 // Progression releases branched before the HD map series. They need the
 // same geometry projection even though their hunt profiles are already new.
 if([previousLoguetownHash,previousWorldXpHash,previousProgressionReleaseHash].includes(b.rulesHash)){
  upgradeLoguetownGeometry(b);upgradeArlongGeometry(b);upgradeBaratieGeometry(b);upgradeSyrupGeometry(b);upgradeRareGeometry(b);upgradeDawnGeometry(b);upgradeConchasGeometry(b);upgradeOrangeGeometry(b);upgradeAlabastaGeometry(b);upgradeAlubarnaGeometry(b);addHuntLedgers(b);b.rulesHash=rulesHash;return;
 }
 // Higher-resolution artwork and the new entry point preserve the terrain and
 // encounters. Existing fights keep their exact positions, attacks and clocks.
 if(b.rulesHash===previousSkypieaArrivalHash){upgradeLoguetownGeometry(b);upgradeArlongGeometry(b);upgradeBaratieGeometry(b);upgradeSyrupGeometry(b);upgradeRareGeometry(b);upgradeDawnGeometry(b);upgradeConchasGeometry(b);upgradeOrangeGeometry(b);upgradeAlabastaGeometry(b);upgradeAlubarnaGeometry(b);b.rulesHash=rulesHash;return;}
 // These audited releases precede the new four-island geometry. Keep every
 // enemy identity, HP and respawn; cancel spatial attacks only in Skypiea.
 if([previousSkypieaSceneHash,'9db64cec25862f433bf8c9a16526a7ef183a52f04419dbe618071f40c83c4c23','0d55e5e1f278e9b0ab184c2a4916d25a6f081cabcf9d7b2e0be662889bc2c04f','fde69ce5850f0028b5b45ac47805635b3fe798c56aad13c3ade9578297031259','5fa0fe9ceb9c07af9b4b3510e97b31edcb816034683ee0eb8f2af4da7b3f1810','0ae58ec04a2cc20713bf441306de7b193f34da0505f6568f596060d27f5dcee7'].includes(b.rulesHash)){
  if(isSkypieaArea(b.area)){if(!b.partyInstanceId)reanchorSkypieaMobs(b.area,b.mobs);cancel(b);resetHaki(b);}
  upgradeLoguetownGeometry(b);upgradeArlongGeometry(b);upgradeBaratieGeometry(b);upgradeSyrupGeometry(b);upgradeRareGeometry(b);upgradeDawnGeometry(b);upgradeConchasGeometry(b);upgradeOrangeGeometry(b);upgradeAlabastaGeometry(b);upgradeAlubarnaGeometry(b);addHuntLedgers(b);b.rulesHash=rulesHash;return;
 }
 if([previousSkypieaHash,'a2e4d9333c0770e539dee6262fb900e1747e94b44c1226a0baacb513b6c07a57','f48377155e997f7d41c76e0d6264e321603376094b73132ef8ebbd13be5cf0f7','8a7832817164137faed714a2ead01559c6c5801e6989c2a1a3aed55d3f2b383a'].includes(b.rulesHash)){
  if(isSkypieaArea(b.area)){if(!b.partyInstanceId)reanchorSkypieaMobs(b.area,b.mobs);cancel(b);resetHaki(b);}
  upgradeLoguetownGeometry(b);upgradeArlongGeometry(b);upgradeBaratieGeometry(b);upgradeSyrupGeometry(b);upgradeRareGeometry(b);upgradeDawnGeometry(b);upgradeConchasGeometry(b);upgradeOrangeGeometry(b);upgradeAlabastaGeometry(b);upgradeAlubarnaGeometry(b);addHuntLedgers(b);b.rulesHash=rulesHash;return;
 }
 if(!priorBalanceHashes.has(b.rulesHash))return;
 upgradeLoguetownGeometry(b);upgradeArlongGeometry(b);upgradeBaratieGeometry(b);upgradeSyrupGeometry(b);upgradeRareGeometry(b);upgradeDawnGeometry(b);upgradeConchasGeometry(b);upgradeOrangeGeometry(b);upgradeAlabastaGeometry(b);upgradeAlubarnaGeometry(b);
 const prisonSpec=b.prison&&prison.resolveEncounter(b.prison.spec,prisonCatalog);
 if(prisonSpec)b.prison.spec=prisonSpec;
 const replaced=mapExports.get(b.dungeon?'quest-dungeons':b.area);
 const anchors=replaced&&!b.dungeon?new Map(behavior.slots(b.area).map(slot=>[slot.id,slot])):null;
 if(replaced)cancel(b);
 for(const m of b.mobs){
  const point=m.source==='boss-dungeon'&&b.dungeon?dungeonMap.enemySpawn:anchors?.get(m.spawnId);
  if(point&&(m.anchorX!==point.x||m.anchorY!==point.y)){
   Object.assign(m,{x:point.x,y:point.y,anchorX:point.x,anchorY:point.y});
   behavior.disengage(m);
  }
  if(m.balanceVersion===balanceVersion)continue;
  const oldAttackSec=m.attackSec;
  if(m.source==='world'){
   const area=m.area||b.area,sector=hunt.get(area)?.sectors.find(s=>s.id===m.district);
   if(!sector)continue;
   if(['crab','bandit','spirit'].includes(m.type))m.type=sector.roles[0];
   const profile=hunt.profile(area,sector.id,m.type);
   m.hp=m.alive?Math.min(profile.maxHP,Math.ceil(profile.maxHP*m.hp/Math.max(1,m.maxHP))):0;
   Object.assign(m,profile,{huntVersion:hunt.profileVersion});
  }else{
   const spec=m.source==='boss-dungeon'?worldMonsterCatalog[m.type]:prisonSpec;
   if(!spec)continue;
   m.hp=m.alive?Math.min(spec.hp,Math.ceil(spec.hp*m.hp/Math.max(1,m.maxHP))):0;
   Object.assign(m,{type:spec.type??m.type,maxHP:spec.hp,attack:spec.atk,defense:spec.def,magicDefense:spec.magicDefense,speed:spec.speed,attackSec:spec.attackSec,accuracy:spec.accuracy,attributePoints:spec.attributePoints});
  }
  if(!m.telegraph&&oldAttackSec>0&&m.attackClock>0)m.attackClock*=m.attackSec/oldAttackSec;
  m.balanceVersion=balanceVersion;
 }
 if(isSkypieaArea(b.area)&&b.hunts&&(b.partyInstanceId||reanchorSkypieaMobs(b.area,b.mobs))){cancel(b);resetHaki(b);}
 upgradeHuntProfiles(b);addHuntLedgers(b);b.rulesHash=rulesHash;
}
function hakiGame(b){
 b.haki??=H.migrate({}).haki;b.hakiRuntime??=H.start();
 return {has_haki_unlocked:b.haki.unlocked,haki:b.haki};
}
function resetHaki(b){hakiGame(b);b.hakiRuntime=H.start();fruits.reset(b);}
function combatStats(b,c,rt){const canonical=require('./attribute-rules.js').finalize(fruits.stats(b,c,H.stats(talents.stats(b,c,rt),hakiGame(b),b.hakiRuntime)),c.baseStats?.hierarchyTier);return classBalance.combatStats(canonical,c,b);}
function hakiCast(b,c){return H.cast(hakiGame(b),b.hakiRuntime,c.hero,b.mobs,{alive:b.hp>0,inHunt:!!b.area,now:c.now,clear:(a,z)=>c.nav.projectileClear(a,z)});}
function hakiToggle(b,id){return H.toggle(hakiGame(b),b.hakiRuntime,id,{alive:b.hp>0,inHunt:!!b.area});}
function populate(b,now,rng,hero){
 if(!b.area||b.prison||b.dungeon)return;
 const ledger=b.hunts.areas[b.area];
 b.mobs=b.mobs.filter(m=>m.alive||m.corpseUntil>now);
 const slots=behavior.ready(b.area,b.mobs,ledger.respawns,now);
 if(hero&&hunt.bossReady(b,b.area,hero,now))slots.push(...behavior.ready(b.area,b.mobs,ledger.respawns,now,true));
 for(const s of slots){const p=hunt.profile(b.area,s.sector,s.type,.5);b.mobs=b.mobs.filter(m=>m.spawnId!==s.id||!m.alive&&!m.fruitConsumed&&m.corpseUntil>now);
  b.mobs.push({...p,source:'world',balanceVersion,huntVersion:hunt.profileVersion,id:randomUUID(),spawnId:s.id,area:b.area,district:s.sector,type:s.type,x:s.x,y:s.y,anchorX:s.x,anchorY:s.y,hp:p.maxHP,alive:true,engaged:false,returning:false,attackClock:1,attackCount:0,bob:rng()*Math.PI*2,telegraph:null,moving:0,attackAnim:0,emberElapsed:0,emberFacing:'south',slow:0});}
}
function create(area,stats,now,rng=Math.random){
 const b={version:1,rulesHash,area,hp:stats.maxHP,energy:stats.maxEnergy,auto:false,autoSkills:true,targetId:null,pending:null,projectiles:[],attackClock:0,cooldowns:[0,0],guard:0,blessing:0,respawn:0,mobs:[],hunts:hunt.migrate({}).hunts,talents:null,talentCooldowns:{},events:[],seq:0};
 hakiGame(b);populate(b,now,rng);return b;
}
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const live=m=>m?.alive&&m.hp>0&&!m.returning;
function event(b,type,data={}){const next={seq:++b.seq,type,...data};b.events.push(next);projectileVisuals.record(b,next);talentVisuals.record(b,next);b.events=b.events.slice(-24);return b.seq;}
// Adapters call this only after committing recovery to a real battle. Temporary
// ally projections deliberately have no receipt queue and are left untouched.
function recordRecovery(b,type,amount,at,continuous=false,elapsedMs=0){
 if(!['heal','energy'].includes(type)||!Number.isFinite(amount)||amount<=0||!Number.isFinite(at)||!Array.isArray(b?.events)||!Number.isSafeInteger(b.seq))return null;
 if(!continuous)return event(b,type,{amount,continuous:false,at});
 // Presentation-only JSON state: at most two {amount,startedAt} records.
 // The worker rehydrates battles every 50ms, so a local Map cannot preserve
 // this half-second envelope. No combat rule reads these pending amounts.
 const pending=(b.resourceVisuals??={})[type]??={amount:0,startedAt:at-Math.max(0,Math.min(1000,Number.isFinite(elapsedMs)?elapsedMs:0))};
 pending.amount+=amount;
 return null;
}
function flushRecovery(b,at,{force=false,maxHP=Infinity,maxEnergy=Infinity}={}){
 if(!b?.resourceVisuals||!Number.isFinite(at)||!Array.isArray(b.events)||!Number.isSafeInteger(b.seq))return;
 for(const type of ['heal','energy']){
  const pending=b.resourceVisuals[type];if(!pending)continue;
  const capped=type==='heal'?b.hp>=maxHP:b.energy>=maxEnergy;
  if(force||b.hp<=0||b.respawn>0||capped||at-pending.startedAt>=500){
   delete b.resourceVisuals[type];
   if(Number.isFinite(pending.amount)&&pending.amount>0)event(b,type,{amount:pending.amount,continuous:true,at});
  }
 }
 if(!Object.keys(b.resourceVisuals).length)delete b.resourceVisuals;
}
function face(a,p){const dx=p.x-a.x,dy=p.y-a.y;a.direction=Math.abs(dx)>Math.abs(dy)?dx<0?'left':'right':dy<0?'back':'front';a.emberFacing={left:'west',right:'east',front:'south',back:'north'}[a.direction];}
function move(a,goal,speed,dt,nav){const old={x:a.x,y:a.y},route=nav.path(a,goal);nav.follow(a,route,speed,dt);a.moving=distance(old,a)>.01?1:0;if(a.moving)face(a,{x:a.x+(a.x-old.x),y:a.y+(a.y-old.y)});}
function target(b){return b.mobs.find(m=>m.id===b.targetId&&live(m));}
function resetBasicCadence(b){delete b.pvpBasicCadence;}
function retainBasicCadence(b,c,stats,now){
 const phase=b.pvpBasicCadence;if(!phase)return;
 const m=target(b),f=b.fruit,e=f?.effects;
 if(!classBalance.isPvp(c)||!b.auto||!b.area||b.hp<=0||b.skillJob||f?.job||e?.action||e?.dash||e?.jikiCharge||e?.genie||
  c.manualPath?.length||c.hero.talentControl?.remaining>0||b.weeklyFrozenUntil>now||!m||m.id!==phase.targetId||
  f?.id!==phase.fruitId||!!f?.transformed!==phase.transformed||distance(c.hero,m)>stats.range||!c.nav.projectileClear(c.hero,m))resetBasicCadence(b);
}
function cancel(b){resetBasicCadence(b);b.peerPoseFloor=b.seq;projectileVisuals.clear(b);talentVisuals.cancel(b);b.actionLockUntil=0;fruits.reset(b);b.auto=false;b.targetId=null;b.unreachableUntil={};b.autoRoute=null;b.pending=null;b.skillJob=null;b.projectiles=[];}
function changeArea(b,area,now,rng){flushRecovery(b,now,{force:true});cancel(b);resetHaki(b);delete b.prison;delete b.dungeon;b.talents=null;b.area=area;b.mobs=[];populate(b,now,rng);}
function enterPrison(b,spec,stats,hero,{id=randomUUID(),stolen=0,missionRunId=b.prison?.missionRunId}={}){
 if(!prison.validFloor(spec.floor)||!Number.isFinite(spec.hp)||spec.hp<=0)throw Error('Invalid prison enemy');
 cancel(b);resetHaki(b);delete b.dungeon;b.talents=null;b.prison={floor:spec.floor,token:spec.token,...(missionRunId?{missionRunId}:{}),spec:structuredClone(spec)};b.area='impel-down';b.auto=true;b.autoSkills=true;b.hp=stats.maxHP;b.respawn=0;b.attackClock=0;
 const p=prisonMap.enemySpawn;
 b.mobs=[{...spec,id,source:'impel-down',balanceVersion,prisonToken:spec.token,area:'impel-down',level:spec.floor,...p,anchorX:p.x,anchorY:p.y,maxHP:spec.hp,hp:spec.hp,attack:spec.atk,defense:spec.def,magicDefense:spec.magicDefense??spec.def,aggro:prisonMap.map.width,alive:true,engaged:false,returning:false,attackClock:1,attackCount:0,bob:0,slow:0,telegraph:null,emberElapsed:0,emberFacing:'west',attackAnim:0,moving:0,patrolClock:0,talentStolen:stolen}];
 Object.assign(hero,prisonMap.map.spawn);
}
function enterDungeon(b,id,record,stats,hero,{stolen=0}={}){
 const d=dungeons.byId[id];if(!d||!record?.spawnId)throw Error('Invalid dungeon encounter');
 cancel(b);resetHaki(b);delete b.prison;b.talents=null;b.dungeon={id,record:structuredClone(record)};b.area='quest-dungeons';b.auto=record.phase==='running';b.autoSkills=true;b.respawn=0;b.attackClock=0;b.mobs=[];
 Object.assign(hero,dungeonMap.spawn);
 if(record.phase!=='running')return;
 const spec=worldMonsterCatalog[d.monster],p=dungeonMap.enemySpawn;
 b.mobs=[{...spec,id:record.spawnId,type:d.monster,source:'boss-dungeon',balanceVersion,dungeonId:id,dungeonRunId:record.runId,dungeonEncounterId:record.encounterId,area:'quest-dungeons',level:d.level,...p,anchorX:p.x,anchorY:p.y,maxHP:spec.hp,hp:spec.hp,attack:spec.atk,defense:spec.def,magicDefense:spec.magicDefense,aggro:dungeonMap.width,alive:true,engaged:false,returning:false,attackClock:1,attackCount:0,bob:0,slow:0,telegraph:null,emberElapsed:0,emberFacing:'south',attackAnim:0,moving:0,patrolClock:0,talentStolen:stolen}];
}
function startWear(c){
 const action=c.wear?.begin();
 if(!action?.ids.length)return null;
 return {...action,id:randomUUID(),owner:c.wear.owner};
}
function resolveWear(b,c,action){
 if(!c.wear||!action||action.owner!==c.wear.owner)return;
 b.wearConfirmed??=[];
 if(b.wearConfirmed.includes(action.id))return;
 b.wearConfirmed.push(action.id);
 c.wear.confirm(action);
}
function activeWearActions(b){
 const effects=b.fruit?.effects,advanced=b.fruit?.advanced;
 return [
  b.pending?.wear,b.skillJob?.wear,b.fruit?.job?.wear,
  ...b.projectiles.map(projectile=>projectile.contact?.wear),
  ...[effects?.action,effects?.jikiCharge,effects?.genie,effects?.dash,...(effects?.shots||[]),...(effects?.jobs||[]),...(effects?.jikiShots||[]),
   ...(advanced?.jobs||[]),...(advanced?.expansion?.jobs||[]),...(advanced?.expansion?.fields||[]),...(advanced?.expansion?.dots||[]),
   ...(advanced?.rankS?.jobs||[]),...(advanced?.rankS?.burns||[]),...b.mobs.map(m=>m.wolfBleed)].map(effect=>effect?.wear),
 ].filter(Boolean);
}
function pendingWearIds(b){
 const confirmed=new Set(b.wearConfirmed||[]);
 return new Set(activeWearActions(b).filter(action=>!confirmed.has(action.id)).flatMap(action=>action.ids));
}
function beginBasicAttack(b,c,m,stats){
 const now=c.now,hero=c.hero,duration=attributes.basicAttackInterval(stats.speed);
 b.nextBasicAt=now+1000/attributes.maxBasicAttacks;face(hero,m);
 const clip=b.fruit?.transformed?zoan.attackTiming(b.fruit.id,hero.direction):null;
 const ratio=clip?(clip.hitFrameRatio??(clip.impact_frame??Math.floor(clip.frames*.45))/clip.frames):.5;
 b.pending={targetId:m.id,remaining:duration*ratio,wear:startWear(c)};
 b.actionLockUntil=now+duration*1000;hero.moving=0;b.attackClock=duration;
 b.pending.attackSeq=event(b,'attack',{id:m.id,duration,startedAt:now,direction:hero.direction,impactRatio:ratio});
 return true;
}
// An explicit attack uses the same wind-up, pose and impact as automatic PvE,
// but never enables target acquisition, movement or a repeating attack loop.
function attack(b,c){
 const now=c.now,stats=combatStats(b,c),m=target(b),effects=b.fruit?.effects;
 if(!Number.isFinite(now)||!m||!b.area||b.hp<=0||b.respawn>0||b.pending||b.skillJob||b.fruit?.job||
  effects?.action||effects?.dash||effects?.jikiCharge||effects?.genie||c.hero.talentControl?.remaining>0||
  b.weeklyFrozenUntil>now||(b.actionLockUntil||0)>now||b.attackClock>0||now<(b.nextBasicAt??0)||
  distance(c.hero,m)>stats.range||!c.nav.projectileClear(c.hero,m))return false;
 return beginBasicAttack(b,c,m,stats);
}
function skill(b,index,c){
 const g=talents.game(b,c),stats=combatStats(b,c,c.runtime),s=classSkill(c.classId,index,c),cost=U.selected(g)==='archmage'?0:(s?.cost||0)*(1-(stats.energyEfficiency||0)),m=target(b),self=['guard','heal','blessing'].includes(s?.type);
 if(b.pending||(b.actionLockUntil||0)>(c.now??0)||b.fruit?.effects.genie||b.fruit?.effects.jikiCharge||b.fruit?.transformed||!s||!b.area||b.hp<=0||c.hero.talentControl?.remaining>0||b.skillJob||b.cooldowns[index]>0||b.energy<cost)return false;
 const ally=(c.allies||[]).filter(a=>a.b.hp>0&&a.b.hp<a.stats.maxHP&&distance(c.hero,a.hero)<=180&&c.nav.projectileClear(c.hero,a.hero)).sort((a,z)=>a.b.hp/a.stats.maxHP-z.b.hp/z.stats.maxHP)[0];
 if(s.type==='heal'&&!ally&&b.hp>=stats.maxHP&&!(U.selected(g)==='eternalBlessing'&&(b.talents?.combatRemaining>0||m))||s.type==='blessing'&&b.blessing>0)return false;
 const freeArea=!c.automatic&&index===1&&s.type==='area'&&!m;
 if(freeArea&&(!Number.isFinite(c.hero.x)||!Number.isFinite(c.hero.y)))return false;
 if(!self&&!freeArea&&(!m||distance(c.hero,m)>Policy.classSkillRange(s,index,stats.range)||!c.nav.projectileClear(c.hero,m)))return false;
 const areaOrigin=freeArea?{x:c.hero.x,y:c.hero.y}:null;
 resetBasicCadence(b);b.energy-=cost;b.cooldowns[index]=attributes.classCooldown(s,stats,c.factionId);
 const duration=Math.max(.2,1/stats.speed);if(m&&!self)face(c.hero,m);c.hero.moving=0;
 b.actionLockUntil=(c.now??0)+duration*1000;b.skillJob={index,targetId:m?.id??null,...(areaOrigin?{areaOrigin}:{}),remaining:duration*.5,wear:self&&!(c.classId==='healer'&&!classBalance.isPvp(c)&&s.type==='heal'&&m)?null:startWear(c)};b.skillJob.attackSeq=event(b,'skill',{index,duration,id:m?.id,...(areaOrigin?areaOrigin:{}),startedAt:c.now??0,direction:c.hero.direction});return true;
}
function autoSkill(b,c,g,m){
 const f=fruits.state(b,c),e=f.effects,rt=fruits.decode(f.advanced),time=c.now/1000,jobs=[...(rt?.jobs||[]),...(rt?.expansion?.jobs||[]),...(rt?.rankS?.jobs||[])],active={};
 for(const name of ['supa','horu','horuSpeed','ushi','wolf','bison'])active[name]=e[name+'Until']>time;
 active.genie=globalThis.MareHoya.active(e.genie,time);active.genieBuff=e.genie?.buffUntil>time;active.jikiCharge=!!e.jikiCharge;
 active.room=fruits.R.roomActive(rt,time);active.dome=fruits.R.domeActive(rt,time);
 for(const kind of ['redPoison','blackHole','pillar','guraBuff','phoenixTotem'])active[kind]=jobs.some(j=>j.kind===kind);
 for(const [key,name]of [['1','revolution'],['2','deposition']])active[name]=e.flags?.some(v=>v.key===key&&v.until>c.now);
 const allies=(c.allies||[]).filter(a=>a.b.hp>0).map(a=>({x:a.hero.x,y:a.hero.y,hp:a.b.hp,maxHP:a.stats.maxHP,alive:true}));
 active.holyShield=(b.talents?.ultimate?.holyHP||0)>0;
 const state={hp:b.hp,maxHP:c.stats.maxHP,hero:c.hero,target:m,enemies:b.mobs,allies,active,controlled:c.hero.talentControl?.remaining>0,healThreshold:c.preferences?.healThreshold,foodAvailable:b.mobs.some(v=>!v.alive&&!v.fruitConsumed&&v.corpseUntil>c.now),clear:(a,z)=>c.nav.projectileClear(a,z)};
 const candidates=catalog.classes[c.classId].skills.map((_,index)=>classSkill(c.classId,index,c)).map((s,index)=>({source:'class',index,meta:Policy.classMeta(s,index,c.stats.range,{pvp:classBalance.isPvp(c),hybrid:s.type==='heal'&&U.selected(g)==='eternalBlessing'}),ready:b.cooldowns[index]<=0&&b.energy>=(U.selected(g)==='archmage'?0:(s.cost||0)*(1-(c.stats.energyEfficiency||0)))}));
 state.active.classProtection=b.guard>0||b.blessing>0;
 for(const s of fruits.A.activeSkills(f.id)){const cd=fruits.R.has(f.id)?fruits.R.cooldownKey(f.id,s.key,rt,time):fruits.A.cooldownKey(f.id,s.key),meta=Policy.fruitMeta(f.id,s.key);if(f.id==='akuma_ope_ope'&&s.key==='1'&&active.room)Object.assign(meta,{kind:'damage',active:null});const current=fruits.R.has(f.id)?fruits.R.skill(f.id,s.key,rt,time):s,free=f.id===globalThis.MareRankC.rules.mato.id&&s.key==='1'&&globalThis.MareRankC.marked(m,c.now)&&m?.matoCharges>0;candidates.push({source:'fruit',key:s.key,meta,ready:(free||(f.cooldowns[cd]||0)<=c.now)&&b.energy>=(free?0:current?.cost||0)});}
 const choices=Policy.choose(candidates,state);
 for(const item of c.partyTactics?.skills?c.partyTactics.skills(choices,candidates,state):choices){
  if(item.source==='class'){if(skill(b,item.index,{...c,automatic:true,beginActionWear:()=>startWear(c)}))return true;}
  else if(fruits.cast(b,item.key,{...c,automatic:true,recordPose:pose=>event(b,'fruitPose',pose)})){resetBasicCadence(b);return true;}
 }
 return false;
}
function applyBattlePotion(b,kind,max,now,healing=0,bonus=0){
 const resource=kind==='mana'?'energy':'hp';
 if(b.hp<=0||b.respawn>0||!(max>0)||b[resource]>=max)return {error:'potion_not_needed'};
 if(now<(b.potionReadyAt||0))return {error:'potion_cooldown'};
 const before=b[resource];
 b[resource]=Math.min(max,before+potionRecovery(max)*(1+healing)*(1+bonus));
 b.potionReadyAt=Math.ceil(now)+(b.chroniclesInstanceId?require('./chronicles-rules.cjs').policy.potionCooldownMs:potionCooldownMs(b.dungeon?'boss-dungeon':null));
 if(b[resource]>before&&Array.isArray(b.events)&&Number.isSafeInteger(b.seq))event(b,'potion',{kind,amount:b[resource]-before,at:now});
 return {restored:b[resource]-before};
}
function step(b,c){
 if(!Number.isFinite(c.dt)||c.dt<0||c.dt>1)throw new RangeError('Invalid battle step');
 if(b.rulesHash!==rulesHash)throw new Error('battle_rules_changed');
 projectileVisuals.prune(b,c.now);
 talentVisuals.prune(b,c.now);
 const {hero,nav,classId}=c,kills=[],talentSteals=[];let potionsUsed=0,manaPotionsUsed=0,rt=talents.load(b),stats=combatStats(b,c,rt),g=talents.game(b,c);
 const chroniclesActorId=b.chroniclesInstanceId?c.shared?.actorId:undefined;
 b.metrics??={seconds:0,damage:0};b.metrics.seconds=Math.min(Number.MAX_SAFE_INTEGER,b.metrics.seconds+c.dt);
 const enemies=()=>b.mobs.filter(live);
 // Collapse substeps first; continuous totals then enter the bounded visual
 // envelope below. Active skill/potion receipts keep their original timing.
 const recovery=new Map();
 function recovered(recipient,type,amount,continuous=false){
  if(!Array.isArray(recipient?.events)||!Number.isSafeInteger(recipient.seq)||!Number.isFinite(amount)||amount<=0)return;
  let pending=recovery.get(recipient);if(!pending){pending={};recovery.set(recipient,pending);}
  const value=pending[type]??={amount:0,continuous:true};value.amount+=amount;value.continuous&&=continuous;
 }
 function heal(amount,ignoreEfficiency=false,reason='skill',options={}){
  if(b.hp<=0)return;
  const {nominalAmount=amount,...recoveryOptions}=options;
  // Received-healing efficiency changes recovered HP, not the nominal budget
  // consumed by overheal talents. Both amounts still obey the mode limits.
  const nominal=classBalance.healingAmount(nominalAmount,c,stats,{kind:reason,...recoveryOptions,ignoreEfficiency:true});
  const received=classBalance.healingAmount(amount,c,stats,{kind:reason,ignoreEfficiency,...recoveryOptions});
  const before=b.hp;b.hp=Math.min(stats.maxHP,b.hp+received);if(b.hp>before){recovered(b,'heal',b.hp-before,reason==='regen');c.pvp?.healed?.(b.hp-before,{reason});}
  if(b.area&&(rt.combatRemaining>0||target(b)))actions(U.heal(g,rt.ultimate,{amount:nominal,effective:b.hp-before,stats,hero,enemies:enemies(),clear}));
 }
 const rng=()=>{const n=c.rng();if(!Number.isFinite(n)||n<0||n>=1)throw new RangeError('Invalid RNG');return n;};
 const clear=(a,z)=>nav.projectileClear(a,z);
 const kill=(m,now)=>{
  if(!m.alive)return;m.alive=false;m.hp=0;m.telegraph=null;
  if(b.chroniclesInstanceId&&m.source==='chronicles'){m.action=null;m.telegraph=null;m.chroniclesAction=null;kills.push({id:m.id,area:b.area,monster:structuredClone(m),reward:null,chroniclesInstanceId:b.chroniclesInstanceId});event(b,'kill',{id:m.id});return;}
  if(b.weeklyBossInstanceId&&m.source==='weekly-boss'){m.action=null;m.telegraph=null;kills.push({id:m.id,area:b.area,monster:structuredClone(m),reward:null,weeklyBossId:b.weeklyBossInstanceId});event(b,'kill',{id:m.id});return;}
  if(b.dungeon){kills.push({id:m.id,area:b.area,monster:structuredClone(m),reward:null,dungeonId:b.dungeon.id,runId:m.dungeonRunId,encounterId:m.dungeonEncounterId});cancel(b);event(b,'kill',{id:m.id});return;}
  if(b.prison){kills.push({id:m.id,area:b.area,monster:structuredClone(m),reward:null,prisonFloor:b.prison.floor,prisonToken:b.prison.token});event(b,'kill',{id:m.id});return;}
  m.corpseUntil=now+12000;
  b.hunts=hunt.recordKill(b,b.area,m.type,now).state.hunts;
  b.hunts.areas[b.area].respawns[m.spawnId]=now+behavior.RESPAWN_MS;
  const energyBefore=b.energy;b.energy=Math.min(stats.maxEnergy,b.energy+TC.onKill(g,rt,stats));recovered(b,'energy',b.energy-energyBefore);
  kills.push({id:m.id,area:b.area,monster:structuredClone(m),reward:hunt.rewards(b.area,m,c.level||1,rng())});event(b,'kill',{id:m.id});
 };
 function land(m,raw,now,slow=0,wear=null,physical,visual,ownerId){
  if(classBalance.isPvp(c))slow=Math.min(slow,classBalance.rules.pvpSlowSeconds);
  if(!live(m)||m.hp<=0||m.isUntargetable||m.isInvulnerable||b.hp<=0||!Number.isFinite(raw)||raw<=0)return 0;H.touch(hakiGame(b),b.hakiRuntime);
  const reflectedDamage=c.pvp&&visual?.source==='reflection'?raw:0;
  if(m.rankSFreezeUntil>now/1000){raw+=m.rankSFreezePower||0;m.rankSFreezeUntil=0;m.rankAStunUntil=0;m.rankSIceSlowUntil=now/1000+3;m.rankSIceHeavyAttackUntil=now/1000+3;}
  const impact={id:m.id,at:now,...visual};
  if(c.pvp){
   // Reflections are percentages of an impact already reduced here. Scaling
   // them again would quarter the reflect ratio; independent counters still
   // enter as normal attacks. Incoming queues must never apply another scale.
   const scaled=Math.floor((raw-reflectedDamage)*pvpDamageScale);
   raw=reflectedDamage?reflectedDamage+Math.max(0,scaled):Math.max(1,scaled);
   if(c.pvp.received){
    c.pvp.hit(m,raw,slow,physical,{lifesteal:(stats.fruitLifesteal||0)+fruits.wolfLifesteal(b,now/1000)});
   }else{
    c.pvp.hit(m,raw,slow,physical);
    if(stats.fruitLifesteal){const before=b.hp;b.hp=Math.min(stats.maxHP,b.hp+raw*stats.fruitLifesteal);recovered(b,'heal',b.hp-before);}
   }
   event(b,'damage',{...impact,amount:raw});return raw;
  }
  // Shared DoTs run once per encounter. Their recorded author, rather than the
  // participant advancing that clock, owns damage, lifesteal and contribution.
  const damageOwnerId=ownerId===undefined?c.shared?.actorId:ownerId;
  const owner=b.chroniclesInstanceId&&damageOwnerId!==chroniclesActorId?c.shared?.chroniclesActor?.(damageOwnerId):{b,stats};
  const ownerBattle=owner?.b,ownerStats=owner?.stats?(ownerBattle===b?stats:combatStats(ownerBattle,owner)):null;
  const hpBefore=m.hp,amount=Math.min(hpBefore,characters.monsterDamage(raw));behavior.hurt(m);if(c.shared&&!m.partyTargetId)m.partyTargetId=damageOwnerId??c.shared.actorId;m.hp-=amount;if(amount>0){cp9.recordHit(m,now/1000);sabaody.recordHit(m,amount,now/1000);resolveWear(b,c,wear);}if(slow)m.slow=slow;
  if(ownerBattle?.hp>0&&ownerStats&&(ownerStats.fruitLifesteal||ownerBattle.fruit?.effects.wolfUntil>now/1000)){const before=ownerBattle.hp;ownerBattle.hp=Math.min(ownerStats.maxHP,ownerBattle.hp+amount*((ownerStats.fruitLifesteal||0)+fruits.wolfLifesteal(ownerBattle,now/1000)));recovered(ownerBattle,'heal',ownerBattle.hp-before);}
  if(ownerBattle){ownerBattle.metrics??={seconds:0,damage:0};ownerBattle.metrics.damage=Math.min(Number.MAX_SAFE_INTEGER,ownerBattle.metrics.damage+amount);event(ownerBattle,'damage',{...impact,amount,hpBefore,hpAfter:m.hp});}
  if(b.chroniclesInstanceId)c.shared?.recordChroniclesDamage?.(damageOwnerId,amount);
  if(m.hp<=0)kill(m,now);return amount;
 }
 function contact(passive,m){if(passive.heal>0)heal(passive.heal,false,'lifesteal');if(passive.gold>0)talentSteals.push({spawnId:m.id,amount:passive.gold});}
 function secondaryProjectile(from,m,amount){
  const attackSeq=b.seq+1,visual={attackSeq,source:'talent'};
  b.projectiles.push(vfx.projectile('gunner',from,m.id,{damage:amount,secondary:true,origin:{x:from.x,y:from.y},visual}));
  event(b,'projectile',{id:m.id,kind:'gunner',x:from.x,y:from.y,at:now,...visual});
 }
 function actions(list){
  for(const action of list){
   if(action.delay>0){rt.ultimate.delayed.push(action);continue;}
   if(action.selfBurn){b.hp=Math.max(0,b.hp-action.selfBurn);if(!b.hp)die();continue;}
   if(action.visualOnly){event(b,'talent',{id:action.target.id,kind:action.kind,at:now,x:action.target.x,y:action.target.y});continue;}
   if(!live(action.target)||b.hp<=0)continue;
   if(!clear(action.from||hero,action.target))continue;
   const amount=['artillery','empathy'].includes(action.kind)?characters.damage({...stats,elemental:action.amount},action.target.empRemaining>0?0:(action.target.magicDefense??action.target.defense),{type:'elemental'}):action.amount;
   if(action.from){secondaryProjectile(action.from,action.target,amount);continue;}
   const actual=land(action.target,amount,now,0,null,undefined,undefined,action.ownerId);
   if(action.kind==='clone')contact(TC.afterHit(g,rt,{target:action.target,...action.contact,damage:actual,contactScale:.5,fromClone:true,random:rng,actorId:chroniclesActorId}),action.target);
  }
 }
 function landed(m,amount,slow,meta){
  if(meta?.focusDamage!=null&&TC.focusReady(g,rt,m,stats)){
   amount=meta.focusDamage;meta={...meta,critical:true,visual:{...meta.visual,critical:true}};
  }
  const offensiveDamage=m?(c.pvp?amount:Math.min(amount,m.hp/characters.monsterBalance.playerDamage)):0;
  const actual=land(m,amount,now,slow,meta?.wear,meta? !meta.magic:undefined,meta?.visual);if(!actual||!meta)return;
  const hitStats=meta.stats,passive=TC.afterHit(g,rt,{target:m,...meta,damage:actual,offensiveDamage,random:rng,actorId:chroniclesActorId});contact(passive,m);
  const fieldCount=rt.ultimate.fields.length;
  const ultimateActions=U.after(g,rt.ultimate,{target:m,hero,...meta,damage:offensiveDamage,enemies:enemies(),clear,random:rng,actorId:chroniclesActorId});
  talentVisuals.recordFields(b,rt.ultimate.fields.slice(fieldCount),now);
  actions(ultimateActions);
  if(passive.pierce)for(const other of TC.piercingTargets(hero,m,enemies(),hitStats.range+125))if(clear(m,other))secondaryProjectile(m,other,offensiveDamage*.5);
 }
 function hit(m,multiplier,damageType,at,area=false,slow=0,basic=false,wear=null,attackSeq,skillIndex){
  const range=basic?stats.range:Policy.classSkillRange(classSkill(classId,skillIndex,c),skillIndex,stats.range);
  if(!live(m)||b.hp<=0||distance(hero,m)>range+(area?125:1+classBalance.impactTolerance(c))||!clear(hero,m))return;
  H.touch(hakiGame(b),b.hakiRuntime);stats=combatStats(b,c,rt);if(b.hakiRuntime.active==='observation')b.hakiRuntime.eyeFX=.25;
  const visual={attackSeq,skillIndex,source:basic?'basic':'class'},attackStats=classBalance.classAttackStats(stats,c,b);
  if((damageType==='physical'||classBalance.isPvp(c))&&!globalThis.MareRankC.marked(m,now)&&rng()>=characters.hitChance(stats.accuracy,m.evasion)){event(b,'miss',{id:m.id,at:now,...visual});return;}
  const magic=damageType==='elemental',prepared=TC.beforeHit(g,rt,{target:m,hero,stats:attackStats,basic,magic,area:area||(basic&&U.selected(g)==='titan'),critical:rng()<stats.crit,deferFocus:true});
  const normalArmor=(magic?(m.magicDefense??m.defense):m.defense)*(m.hakiDebuff>0?.85:1);if(normalArmor>0)prepared.armor*=fruits.armor(m,magic,now/1000)/normalArmor;const basicMultiplier=basic?fruits.basicMultiplier(b):1;
  const damageStats=prepared.critMultiplier?{...attackStats,critMultiplier:prepared.critMultiplier}:attackStats;
  const damageOptions={type:damageType,multiplier:multiplier*prepared.multiplier*basicMultiplier,variance:prepared.trueAmount==null?.9+rng()*.22:1,critical:prepared.critical,armorCoefficient:classBalance.isPvp(c)?classBalance.rules.pvpArmorCoefficient:undefined};
  const amount=prepared.trueAmount==null?characters.damage(damageStats,prepared.armor,damageOptions):prepared.trueAmount*basicMultiplier;
  const classAmount=value=>classBalance.classDamage(basic?value:value*(1+(c.skillBonus||0)),c,visual.source,b),finalAmount=classAmount(amount);
  // Keep both outcomes with the projectile: eligibility is checked at contact,
  // so walls, immunity, concurrent shots and a worker reload cannot spend Focus early.
  const focusDamage=T.keystone(g)==='focus'&&!prepared.critical&&prepared.trueAmount==null?classAmount(characters.damage(damageStats,prepared.armor,{...damageOptions,critical:true})):null;
  const projectile=!b.fruit?.transformed&&['gunner','cyborg','strategist','healer'].includes(classId),meta={stats,basic,magic,wear,critical:prepared.critical,visual:{...visual,critical:prepared.critical},projectile:projectile||U.selected(g)==='spatial',...(focusDamage!=null?{focusDamage}:{})};
  if(projectile){const kind=classId==='strategist'?'mage':classId;b.projectiles.push(vfx.projectile(kind,hero,m.id,{damage:finalAmount,slow,contact:meta}));event(b,'projectile',{id:m.id,kind,x:hero.x,y:hero.y,at:now,...visual});}
  else landed(m,finalAmount,slow,meta);
 }
 function die(){resetBasicCadence(b);b.peerPoseFloor=b.seq;b.autoRoute=null;resetHaki(b);b.hp=0;b.respawn=c.pvp?.respawnSeconds??4.1;b.actionLockUntil=0;fruits.reset(b);b.pending=null;b.projectiles=[];b.skillJob=null;rt=TC.create();if(c.manualPath)c.manualPath.length=0;if(!c.shared)for(const other of enemies())behavior.disengage(other);event(b,'death');}
 function damage(m,multiplier=1,warning,pvpAmount){
  if(warning?.groundTrap&&b.fruit?.id==='akuma_tori_albatroz'&&b.fruit.transformed&&b.fruit.effects.altitudeUntil>now/1000||b.fruit?.id==='akuma_bomu_bomu'&&warning?.damageType==='explosion')return;const physical=warning?.physical??(m.type!=='spirit'&&warning?.damageType!=='magma'&&warning?.elemental!==true);
  if(b.hp<=0)return;
  const relative=warning?.weeklyRelative===true;
  if(relative)stats=combatStats(b,c,rt);
  const attack=pvpAmount??(m.source==='chronicles'?(physical?m.attack:m.magicAttack??m.attack)*multiplier:characters.monsterAttackPower(relative?require('./weekly-admirals.js').attackAmount(stats.maxHP):m.attack*multiplier,m.source,m.level));
  if(relative&&!(attack>0))return;
  const genie=b.fruit?.effects.genie;if(genie){fruits.genieDamage(genie,now/1000,attack,physical);if(genie.hp<=0)delete b.fruit.effects.genie;return;}H.touch(hakiGame(b),b.hakiRuntime);stats=combatStats(b,c,rt);
  if(!warning&&['world','impel-down'].includes(m.source)&&rng()>=characters.hitChance(m.accuracy,stats.evasion)){event(b,'dodge',{id:m.id});return;}
  const defenseStats={...stats,defense:(physical?stats.defense:stats.magicDefense??stats.defense)*(1-Math.max(0,Math.min(.8,warning?.penetration||0)))};
  let raw=pvpAmount===undefined?characters.incoming(defenseStats,attack*(m.kobuDebuffUntil>now?1-(m.kobuDebuffStrength??.2):1)*(m.hakiDebuff>0?.85:1)*(physical?1-(stats.impactResistancePercent||0):1),b.guard>0,.85+rng()*.25,{monster:m}):Math.max(0,pvpAmount*(1-(stats.mitigation||0))*(b.guard>0?1-(stats.protection||0):1)*(physical?1-(stats.impactResistancePercent||0):1));
  if(m.source==='chronicles')raw=Math.min(raw,Math.floor(warning?.chroniclesDamageLimit??m.profile.damageLimit));
  const fruitReaction=fruits.incoming(b,{...c,stats,now},m,raw,attack,physical);if(fruitReaction.damage<=0){event(b,'hurt',{amount:0});return;}
  const r=TC.receive(g,rt,{stats,amount:fruitReaction.damage,physical,melee:m.reach<=60,source:m,random:rng,now});
  if(r.untargetable||r.invulnerable){event(b,'hurt',{amount:0});return;}
  b.energy=Math.max(0,b.energy-(r.energyUsed||0));
  if(r.parry){event(b,'block',{at:now});if(live(m)&&distance(hero,m)<=stats.range&&clear(hero,m))land(m,characters.damage(stats,m.defense*(1-stats.penetration)),now);return;}
  const before=b.hp;b.hp=r.shieldTriggered||r.trigger==='immortal'?1:Math.max(0,b.hp-globalThis.MareUshi.receive(r.damage,fruitReaction.ushi,fruitReaction.utilityMultiplier));event(b,'hurt',{amount:before-b.hp});
   if(pvpAmount!==undefined&&before>b.hp){
    if(c.pvp?.received)c.pvp.received(m,before-b.hp,{now,physical});
    else c.pvp?.onDamage?.(m.id,before-b.hp);
   }
  if(r.shieldTriggered)b.talentCooldowns.energyShieldUntil=now+U.internalCooldown(g,90000);
  const reflectedFruit=before>b.hp?fruitReaction.reflected+fruits.P.reflection(before-b.hp,b.fruit?.id,{physical,tier:b.fruit?.tier})+(fruitReaction.bariMelee?(before-b.hp)*.2:0):0;
  if((r.reflect||reflectedFruit)&&live(m)&&clear(hero,m))land(m,(r.reflect||0)+reflectedFruit,now,0,null,undefined,{source:'reflection'});
  if(r.trigger==='immortal')b.talentCooldowns.immortalUntil=now+600000;
  if(r.trigger==='guardianAngel'){b.talentCooldowns.guardianUntil=now+600000;const restored=Math.max(0,stats.maxHP-b.hp),energyBefore=b.energy;b.hp=stats.maxHP;b.energy=stats.maxEnergy;recovered(b,'heal',restored);recovered(b,'energy',b.energy-energyBefore);if(restored)c.pvp?.healed?.(restored,{reason:'regen'});for(const m of enemies().filter(m=>talents.visible(hero,nav.map,m)))m.talentControl={type:'stun',remaining:2};}
  if(r.trigger==='emp'){b.talentCooldowns.empUntil=now+45000;for(const m of enemies().filter(m=>talents.visible(hero,nav.map,m)))m.empRemaining=10;}
  if(r.trigger||r.shieldTriggered)event(b,'talent',{kind:r.trigger||'energyShield',at:now,x:hero.x,y:hero.y});
  if(r.explode&&b.hp>0)for(const other of enemies())if(distance(hero,other)<=120&&clear(hero,other))land(other,characters.damage({...stats,elemental:stats.attack},(other.empRemaining>0?0:(other.magicDefense??other.defense))*(1-stats.magicPen),{type:'elemental',multiplier:.6}),now);
  if(b.hp<=0)die();
 }
 const type=characters.roles[classId].magic?'elemental':'physical';
 let left=c.dt,now=c.now-c.dt*1000;
 for(const impact of c.pvp?.impacts||[])if(Number.isFinite(impact.amount)&&impact.amount>0)damage(impact.source,1,{physical:impact.physical},impact.amount);
 while(left>1e-9){const dt=Math.min(.05,left);left-=dt;now+=dt*1000;H.tick(hakiGame(b),b.hakiRuntime,dt,{alive:b.hp>0,inHunt:!!b.area});stats=combatStats(b,{...c,now},rt);b.hp=Math.min(b.hp,stats.maxHP);b.energy=Math.min(b.energy,stats.maxEnergy);
  retainBasicCadence(b,c,stats,now);
  // Manual duels separate locomotion from attack recovery. Authored dashes,
  // summons and teleports still own their entire tick, including its last frame.
  const freeMovement=c.manualMovementDuringActions===true,
   priorMotion=freeMovement?{x:hero.x,y:hero.y,owned:!!(b.fruit?.effects.genie||b.fruit?.effects.action||b.fruit?.effects.dash)}:null;
  fruits.tick(b,{...c,stats,now},dt,{hit:(m,amount,wear)=>land(m,amount*(1+(c.skillBonus||0)),now,0,wear,undefined,{source:'fruit',fruitId:b.fruit?.id}),heal:(amount)=>heal(amount,true,'fruit'),passiveHeal:amount=>{recovered(b,'heal',amount,true);c.pvp?.healed?.(amount,{reason:'regen'});},recovery:recovered,effect:data=>event(b,'fruit',{at:now,...data})});
  actions(TC.tick(rt,dt,c.pvp?.talentTargets?c.pvp.talentTargets(enemies()):c.shared?enemies().filter(c.shared.owns):enemies()));
  if(b.hp>0)actions(U.tick(g,rt.ultimate,dt,{hero,stats,inCombat:!!b.area&&(rt.combatRemaining>0||!!target(b)),inHunt:!!b.area,enemies:enemies(),statusTargets:b.chroniclesInstanceId&&c.shared?enemies().filter(c.shared.owns):enemies(),clear,move:(m,dx,dy)=>{const p={x:m.x+dx,y:m.y+dy},n=Math.max(1,Math.ceil(Math.hypot(dx,dy)/4));for(let i=1;i<=n;i++)if(!nav.walkable(m.x+dx*i/n,m.y+dy*i/n))return;if(clear(m,p))Object.assign(m,p);}}));
  b.cooldowns=b.cooldowns.map(n=>Math.max(0,n-dt));b.guard=Math.max(0,b.guard-dt);b.blessing=Math.max(0,b.blessing-dt);b.attackClock=Math.max(0,b.attackClock-dt);
  if(b.hp<=0&&b.chroniclesInstanceId){b.respawn=0;}
  else if(b.hp<=0){b.respawn=Math.max(0,b.respawn-dt);if(b.respawn<=1e-8){b.respawn=0;b.hp=stats.maxHP;b.energy=stats.maxEnergy;if(c.shared){Object.assign(hero,nav.map.spawn);}else if(b.prison){const m=b.mobs[0],auto=b.auto;enterPrison(b,b.prison.spec,stats,hero,{id:m.id,stolen:m.talentStolen||0});b.auto=auto;rt=talents.load(b);}else if(b.dungeon){const m=b.mobs[0],auto=b.auto;enterDungeon(b,b.dungeon.id,b.dungeon.record,stats,hero,{stolen:m?.talentStolen||0});b.auto=auto;rt=talents.load(b);}else Object.assign(hero,nav.map.spawn);b.targetId=null;event(b,'respawn');}}
  else{const flat=(stats.healthRegen||0)-(stats.vitalityHealthRegen||0)+(b.area?0:1.9)+(b.blessing>0?stats.regenBuff:0);const regeneration=dt*(flat*(1+(stats.healingReceivedPercent||0))+(stats.vitalityHealthRegen||0)),nominalAmount=dt*(flat+(stats.vitalityHealthRegen||0));heal(regeneration,true,'regen',{dt,nominalAmount});const before=b.energy;b.energy=Math.min(stats.maxEnergy,b.energy+dt*stats.energyRegen);recovered(b,'energy',b.energy-before,true);}
  if(!c.shared)populate(b,now,rng,hero);
  const actionAllowsMovement=freeMovement||!b.pending&&!b.skillJob&&(b.actionLockUntil||0)<=now&&!b.fruit?.job,
   movementOwned=b.fruit?.effects.genie||b.fruit?.effects.action||b.fruit?.effects.dash||
    freeMovement&&(priorMotion.owned||hero.x!==priorMotion.x||hero.y!==priorMotion.y);
  if(!(b.weeklyFrozenUntil>now)&&actionAllowsMovement&&!movementOwned&&c.manualPath?.length&&b.hp>0&&now>=(c.manualStart||0))nav.follow(hero,c.manualPath,stats.moveSpeed,Math.min(dt,(now-(c.manualStart||0))/1000));
  const fruitBusy=!!(b.fruit?.job||b.fruit?.effects.action||b.fruit?.effects.dash||b.fruit?.effects.jikiCharge||b.fruit?.effects.genie);if(fruitBusy){b.pending=null;b.skillJob=null;}
  let m=target(b);
  if(b.auto&&b.hp>0&&b.area&&!b.fruit?.effects.action&&!b.fruit?.effects.dash&&!b.fruit?.effects.jikiCharge&&b.autoSkills&&!b.pending&&!b.skillJob&&(b.actionLockUntil||0)<=now&&now>=(b.nextSkillDecision||0)){
    b.nextSkillDecision=now+250;autoSkill(b,{...c,now,hero,nav,stats,runtime:rt},g,m);
   }
  const potion=automaticPotion(b,stats,{potions:(c.potions||0)-potionsUsed,manaPotions:(c.manaPotions||0)-manaPotionsUsed},c.preferences,now);
  if(potion){
   const health=potion==='health';
   const potionResult=applyBattlePotion(b,potion,health?stats.maxHP:stats.maxEnergy,now,health?stats.healingReceivedPercent||0:0,health?c.potionHealingBonus||0:0);
   if(!potionResult.error){
    if(health){
     potionsUsed++;
     c.pvp?.healed?.(potionResult.restored,{reason:'potion'});
     if(b.area&&(rt.combatRemaining>0||target(b)))actions(U.heal(g,rt.ultimate,{amount:potionRecovery(stats.maxHP)*(1+(c.potionHealingBonus||0)),effective:potionResult.restored,stats,hero,enemies:enemies(),clear}));
    }else manaPotionsUsed++;
   }
  }
  if(b.auto&&b.hp>0&&b.area&&!fruitBusy){
   if(!m&&!c.pvp?.lockTarget&&!c.partyTactics?.managedTargets){m=b.mobs.filter(m=>live(m)&&!(b.unreachableUntil?.[m.id]>now)).sort((a,z)=>distance(hero,a)-distance(hero,z))[0];b.targetId=m?.id??null;}
   const actionLocked=!!(b.pending||b.skillJob||b.fruit?.job||(b.actionLockUntil||0)>now);
   const positioned=!!m&&c.pvp?.position?.({battle:b,hero,target:m,stats,nav,now,dt,actionLocked})===true;
   const warningDanger=(w,p)=>Array.isArray(w.shapes)?w.shapes.some(shape=>require('./chronicles-battle.cjs').contains(shape,p)):hunt.danger(w,p);
   const warnings=b.mobs.filter(live).map(m=>m.telegraph).filter(Boolean),danger=warnings.some(w=>warningDanger(w,hero));
   if(!positioned&&!actionLocked&&danger){let goal;for(const r of [90,170,240]){for(let i=0;i<16;i++){const a=i*Math.PI/8,p={x:hero.x+Math.cos(a)*r,y:hero.y+Math.sin(a)*r};if(nav.walkable(p.x,p.y)&&!warnings.some(w=>warningDanger(w,p))){goal=p;break;}}if(goal)break;}if(goal)move(hero,goal,stats.huntSpeed,dt,nav);}
   else if(!positioned&&!actionLocked&&c.partyTactics?.supportGoal&&!(b.weeklyFrozenUntil>now))move(hero,c.partyTactics.supportGoal,stats.huntSpeed,dt,nav);
   else if(!positioned&&m&&!actionLocked&&(!c.pvp?.lockTarget||!(b.unreachableUntil?.[m.id]>now))&&(distance(hero,m)>(c.partyTactics?.approachDistance?.(stats,m)??stats.range-8)||!clear(hero,m))){
    if(b.autoRoute?.target!==m.id||distance(b.autoRoute.goal,m)>20||!b.autoRoute.path.length)b.autoRoute={target:m.id,goal:{x:m.x,y:m.y},path:nav.path(hero,m)};
    const {path}=b.autoRoute,previous={x:hero.x,y:hero.y};
    if(path.length&&!(b.weeklyFrozenUntil>now))nav.follow(hero,path,stats.huntSpeed,dt);
    hero.moving=distance(previous,hero)>.01?1:0;
    if(hero.moving)face(hero,{x:hero.x*2-previous.x,y:hero.y*2-previous.y});
    else{b.autoRoute=null;b.unreachableUntil??={};for(const id of Object.keys(b.unreachableUntil))if(b.unreachableUntil[id]<=now)delete b.unreachableUntil[id];b.unreachableUntil[m.id]=now+5000;if(!c.pvp?.lockTarget)b.targetId=null;m=null;}
   }
   else if(!positioned&&m&&!actionLocked&&!b.fruit?.transformed&&['gunner','strategist','healer'].includes(classId)&&distance(hero,m)>0&&distance(hero,m)<(c.partyTactics?.kiteDistance?.(stats,m,classBalance.kiteDistance(stats,m,c))??classBalance.kiteDistance(stats,m,c))){const d=distance(hero,m),goal={x:hero.x+(hero.x-m.x)/d*stats.huntSpeed*dt,y:hero.y+(hero.y-m.y)/d*stats.huntSpeed*dt};if(nav.walkable(goal.x,goal.y)&&clear(goal,m))move(hero,goal,stats.huntSpeed,dt,nav);}
   if(m&&!actionLocked&&!c.partyTactics?.holdDamage&&b.attackClock<=0&&now>=(b.nextBasicAt??0)&&distance(hero,m)<=stats.range&&clear(hero,m)){
    const duration=attributes.basicAttackInterval(stats.speed),pvp=classBalance.isPvp(c),readyAt=b.pvpBasicCadence?.readyAt;
    // Preserve at most the last substep's remainder for uninterrupted PvP
    // basics. nextBasicAt still enforces 500 ms between actual starts.
    const carry=pvp&&Number.isFinite(readyAt)?Math.min(dt*1000,Math.max(0,now-readyAt)):0,startedAt=now-carry;
    if(pvp)b.pvpBasicCadence={readyAt:startedAt+duration*1000,targetId:m.id,fruitId:b.fruit?.id,transformed:!!b.fruit?.transformed};
    b.nextBasicAt=now+1000/attributes.maxBasicAttacks;face(hero,m);const clip=b.fruit?.transformed?zoan.attackTiming(b.fruit.id,hero.direction):null,ratio=clip?(clip.hitFrameRatio??(clip.impact_frame??Math.floor(clip.frames*.45))/clip.frames):.5;b.pending={targetId:m.id,remaining:duration*ratio-carry/1000,wear:startWear(c)};b.actionLockUntil=startedAt+duration*1000;hero.moving=0;b.attackClock=duration-carry/1000;b.pending.attackSeq=event(b,'attack',{id:m.id,duration,startedAt,direction:hero.direction,impactRatio:ratio});
   }
  }
  if(b.pending){b.pending.remaining-=dt;if(b.pending.remaining<=0){const p=b.pending;b.pending=null;const t=b.mobs.find(m=>m.id===p.targetId);
   if(live(t)&&b.hp>0&&distance(hero,t)<=stats.range+1+classBalance.impactTolerance(c)&&clear(hero,t)){
    hit(t,1,type,now,false,0,true,p.wear,p.attackSeq);
   }
  }}
  if(b.skillJob)b.skillJob.remaining=(b.skillJob.remaining||0)-dt;
  if(b.skillJob&&b.skillJob.remaining<=0&&b.hp>0){const job=b.skillJob;b.skillJob=null;const s=classSkill(classId,job.index,c),t=b.mobs.find(m=>m.id===job.targetId);let selfEffect=false;
   if(s.type==='guard'){b.guard=7;heal(Math.round(stats.maxHP*(classId==='cyborg'?.12:.18)+stats.healing*.25),false,'skill',{kind:'guard'});selfEffect=true;}
   if(s.type==='heal'){
    const ally=(c.allies||[]).filter(a=>a.b.hp>0&&a.b.hp<a.stats.maxHP&&distance(hero,a.hero)<=180&&clear(hero,a.hero)).sort((a,z)=>a.b.hp/a.stats.maxHP-z.b.hp/z.stats.maxHP)[0];
    const amount=classBalance.restoration(stats,c);
    if(ally&&ally.b.hp/ally.stats.maxHP<b.hp/stats.maxHP){const before=ally.b.hp;ally.b.hp=Math.min(ally.stats.maxHP,ally.b.hp+classBalance.healingAmount(amount,c,ally.stats,{kind:'class-heal'}));if(ally.b.hp>before){recovered(ally.b,'heal',ally.b.hp-before);c.pvp?.healed?.(ally.b.hp-before,{reason:'skill',targetId:ally.id});}}
    else {const before=b.hp;heal(amount,false,'skill',{kind:'class-heal'});selfEffect=b.hp>before;}
    if(classId==='healer'&&!classBalance.isPvp(c)&&live(t))hit(t,classBalance.rules.healerPveStrike,'elemental',now,false,0,false,job.wear,job.attackSeq,job.index);
   }
   if(s.type==='blessing'){b.guard=8;b.blessing=8;selfEffect=true;}
   // Remote presentation follows confirmed resolution, never the accepted
   // wind-up: interrupted healing/shielding must not display a false effect.
   if(selfEffect&&typeof c.shared?.actorId==='string')event(b,'skillEffect',{at:now,id:c.shared.actorId,attackSeq:job.attackSeq,skillIndex:job.index,source:'class'});
   if(s.type==='strike')hit(t,s.multiplier,s.damageType||type,now,false,0,false,job.wear,job.attackSeq,job.index);
   const areaCenter=live(t)?t:job.areaOrigin;
   if(s.type==='area'&&job.index===1&&job.areaOrigin&&Number.isFinite(job.areaOrigin.x)&&Number.isFinite(job.areaOrigin.y))
    event(b,'skillEffect',{at:now,id:c.shared?.actorId||'hero',attackSeq:job.attackSeq,skillIndex:job.index,source:'class',x:job.areaOrigin.x,y:job.areaOrigin.y});
   if(s.type==='area'&&areaCenter)for(const other of b.mobs.filter(live))if(distance(areaCenter,other)<125)hit(other,s.multiplier||1.55,s.damageType||type,now,true,s.element==='lightning'?4.5:0,false,job.wear,job.attackSeq,job.index);
   if(s.type==='taunt'){b.guard=Math.max(b.guard,4);for(const other of b.mobs.filter(live))if(distance(hero,other)<=stats.range+125&&clear(hero,other)){
    if(c.shared){
     other.partyTaunt={targetId:c.shared.actorId,priorId:other.partyTaunt?.priorId??other.partyTargetId,until:now+5000};
     if(other.partyTargetId!==c.shared.actorId&&other.source!=='chronicles'){other.telegraph=null;if(other.dungeonAttack)dungeonCombat.cancel(other);}
    }
    hit(other,s.multiplier,type,now,true,0,false,job.wear,job.attackSeq,job.index);
   }}
  }
  for(const p of b.projectiles){const t=b.mobs.find(m=>m.id===p.targetId);vfx.step(p,dt,{target:t,origin:p.origin||hero,clear,valid:()=>b.hp>0&&live(t),onHit:()=>p.secondary?land(t,p.damage,now,p.slow,null,undefined,p.visual):landed(t,p.damage,p.slow,p.contact)});}
  b.projectiles=b.projectiles.filter(p=>p.phase!=='done');if(b.projectiles.length>1024)throw Error('battle_projectile_limit');
  for(const enemy of b.mobs.filter(m=>m.alive)){
   if(b.weeklyBossInstanceId&&enemy.source==='weekly-boss'||b.chroniclesInstanceId&&enemy.source==='chronicles')continue;
   if(c.shared&&!c.shared.owns(enemy)&&!c.shared.patrol?.(enemy))continue;
   const focus=b.fruit?.effects.genie||hero;
   enemy.hakiDebuff=Math.max(0,(enemy.hakiDebuff||0)-dt);enemy.slow=Math.max(0,enemy.slow-dt);enemy.emberElapsed+=dt;enemy.attackAnim=Math.max(0,enemy.attackAnim-dt);enemy.moving=0;
   const rooted=enemy.doruRootUntil>now/1000||enemy.betaRootUntil>now/1000;
   const intent=behavior.intent(enemy,focus,b.hp>0,!!(b.prison||b.dungeon)),speed=(rooted?0:enemy.speed)*fruits.R.slowFactor(enemy,now/1000)*(enemy.zoanSlowUntil>now/1000?.7:1)*(enemy.slow>0?.55:1)*(enemy.talentSlow?.remaining>0?1-enemy.talentSlow.percent:1);
   if(enemy.bisonStunUntil>now/1000||enemy.ryuStunUntil>now/1000||globalThis.MareRankB.stunned(enemy,now/1000)||fruits.R.stunned(enemy,now/1000)||fruits.R.attackBlocked(enemy,now/1000)||fruits.R.dragged(enemy,now/1000)||enemy.empRemaining>0||enemy.talentControl?.remaining>0||(enemy.source==='boss-dungeon'&&(b.hp<=0||rt.ultimate.hidden))){enemy.telegraph=null;if(enemy.dungeonAttack)dungeonCombat.cancel(enemy);continue;}
   if(intent==='idle'){
    enemy.telegraph=null;
    behavior.stepPatrol(enemy,nav,speed,dt);
    continue;
   }
   if(rt.ultimate.hidden){enemy.telegraph=null;continue;}
   if(enemy.source==='boss-dungeon'){
    enemy.attackClock-=dt*(enemy.rankSIceHeavyAttackUntil>now/1000?.5:enemy.rankSIceAttackUntil>now/1000?.6:1);
    if(enemy.dungeonAttack){dungeonCombat.step(enemy,dt,{valid:t=>t==='hero'&&b.hp>0&&distance(enemy,focus)<=enemy.reach+10&&clear(enemy,focus),hit:()=>damage(enemy)});if(enemy.dungeonAttack)continue;}
    if(enemy.attackClock<=0&&distance(enemy,focus)<=enemy.reach+10&&clear(enemy,focus)){face(enemy,focus);const clip=dungeonTiming[enemy.type]?.[enemy.emberFacing];if(dungeonCombat.begin(enemy,'hero',clip)){enemy.attackCount++;enemy.attackClock=enemy.attackSec+Math.max(-dt,enemy.attackClock);continue;}}
    if(distance(enemy,focus)>enemy.reach*.75)move(enemy,focus,speed*.65,dt,nav);
    continue;
   }
   if(enemy.telegraph){const result=hunt.stepWarning(enemy,dt,focus,{clear:clear(enemy,focus)});if(result?.hit)damage(enemy,result.multiplier,result.warning);continue;}
   enemy.attackClock-=dt*(enemy.rankSIceHeavyAttackUntil>now/1000?.5:enemy.rankSIceAttackUntil>now/1000?.6:1);
   if(enemy.attackClock<=0){if(distance(enemy,focus)<=enemy.reach+10&&clear(enemy,focus)){face(enemy,focus);enemy.attackAnim=characters.monsterAttackVisualDuration(enemy.type);enemy.telegraph=hunt.beginWarning(enemy,focus);enemy.attackCount++;if(!enemy.telegraph)damage(enemy);enemy.attackClock=enemy.attackSec+Math.max(-dt,enemy.attackClock);}else enemy.attackClock=.3;}
   if(distance(enemy,focus)>enemy.reach*.75||!clear(enemy,focus))move(enemy,focus,speed*.65,dt,nav);
  }
 }
 // A pulse must have been committed by the authoritative guardian scheduler.
 // Its skill definition supplies damage; payload values cannot amplify it.
 if(b.chroniclesInstanceId&&c.shared&&Array.isArray(c.chroniclesDamage))for(const impact of c.chroniclesDamage){
  const source=b.mobs.find(m=>m.id===impact.sourceId&&m.source==='chronicles'),action=source?.action;
  const pulse=action?.pulses?.find(p=>p.id===impact.pulseId);
  if(!live(source)||b.hp<=0||action?.id!==impact.attackId||action.kind!==impact.kind||impact.targetId!==c.shared.actorId||!pulse?.impacted||pulse.hitIds?.[c.shared.actorId]!==true||now<pulse.at||now>action.endAt)continue;
  b.chroniclesLastImpacts??=[];if(b.chroniclesLastImpacts.includes(pulse.id))continue;
  const guardian=require('./chronicles-rules.cjs').getGuardian(source.guardianId);
  const skill=guardian&&[guardian.basicAttack,...guardian.skills].find(s=>s.id===action.skillId);if(!skill)continue;
  b.chroniclesLastImpacts.push(pulse.id);b.chroniclesLastImpacts=b.chroniclesLastImpacts.slice(-32);
  if(action.kind==='basic'&&rng()>=characters.hitChance(source.accuracy,stats.evasion)){event(b,'dodge',{id:source.id});continue;}
  const before=b.hp;
  // One fixed budget per recipient and complete action, shared by its pulses.
  const budget=action.kind==='basic'?source.profile.basicDamageLimit:source.profile.damageLimit;
  damage(source,pulse.multiplier??skill.multiplier,{physical:skill.damageType==='physical',elemental:skill.damageType==='elemental',penetration:skill.penetration||0,groundTrap:['circle','circles','ring'].includes(skill.shape),chroniclesDamageLimit:budget/(skill.pulses||1)});
  source.chronicles.damageBySkill??={};source.chronicles.damageBySkill[skill.id]=(source.chronicles.damageBySkill[skill.id]||0)+Math.max(0,before-b.hp);
 }
 // Internal worker-only impacts. Strict HTTP schemas never accept this context.
 if(b.weeklyBossInstanceId&&c.shared&&Array.isArray(c.weeklyDamage))for(const impact of c.weeklyDamage){
  const source=b.mobs.find(m=>m.id===impact.sourceId&&m.source==='weekly-boss'),action=source?.action;
  if(!live(source)||b.hp<=0||!action?.impacted||action.id!==impact.attackId||action.kind!==impact.kind||impact.targetId!==c.shared.actorId||b.weeklyLastImpact===impact.attackId||now<action.impactAt||now>action.endAt)continue;
  if(source.dailySwordBossId&&action.kind==='sword-special'){
   if(action.cast?.hitIds?.[c.shared.actorId]!==true)continue;
   b.weeklyLastImpact=impact.attackId;
   damage(source,source.profile.aoeMultiplier);
   continue;
  }
  if(source.weeklyAdmiralVersion===1){
   if(!Object.hasOwn(action.hitIds||{},c.shared.actorId)||action.hitIds[c.shared.actorId]!==true)continue;
   const admiral=require('./weekly-admirals.js').roster[source.weeklyBossId];if(!admiral)continue;
   const before=b.hp,aoe=action.kind==='aoe',special=action.kind!=='punch';
   b.weeklyLastImpact=impact.attackId;
   damage(source,1,{weeklyRelative:true,elemental:special,damageType:special?admiral.element:undefined,groundTrap:aoe});
   if(aoe&&admiral.element==='ice'&&b.hp>0&&b.hp<before){
    b.weeklyFrozenUntil=now+1250;b.actionLockUntil=Math.max(b.actionLockUntil||0,b.weeklyFrozenUntil);b.autoRoute=null;
    if(c.manualPath)c.manualPath.length=0;
   }
   continue;
  }
  const aoe=action.kind==='aoe',origin=aoe?action.center:source;
  if(!origin||distance(hero,origin)>(aoe?action.radius:source.reach+10)||!clear(origin,hero))continue;
  b.weeklyLastImpact=impact.attackId;
  damage(source,aoe?source.profile.aoeMultiplier:1,source.dailySwordBossId?{}:{damageType:'magma',groundTrap:aoe});
 }
 stats=combatStats(b,{...c,now},rt);b.hp=Math.min(b.hp,stats.maxHP);b.energy=Math.min(b.energy,stats.maxEnergy);
 if(b.wearConfirmed?.length){
  const active=new Set(activeWearActions(b).map(action=>action.id));
  b.wearConfirmed=b.wearConfirmed.filter(id=>active.has(id));
 }
 for(const [recipient,pending] of recovery)for(const [type,value] of Object.entries(pending))recordRecovery(recipient,type,value.amount,now,value.continuous,c.dt*1000);
 flushRecovery(b,now,{maxHP:stats.maxHP,maxEnergy:stats.maxEnergy});
 talents.save(b,rt);return {kills,hero,potionsUsed,manaPotionsUsed,talentSteals};
}
function fruitCast(b,key,c){const accepted=fruits.cast(b,key,{...c,stats:combatStats(b,c),beginActionWear:()=>startWear(c),recordPose:pose=>event(b,'fruitPose',pose)});if(accepted)resetBasicCadence(b);return accepted;}
module.exports={attack,applyBattlePotion,recordRecovery,flushRecovery,pendingWearIds,balanceVersion,previousBalanceHash,previousHuntProgressionHash,populate,fruitCast,fruitTransform:fruits.transform,resetFruit:fruits.reset,hakiGame,resetHaki,hakiCast,hakiToggle,combatStats,enterDungeon,enterPrison,prisonCatalog,worldMonsterCatalog,create,step,skill,cancel,changeArea,upgradeBalance,upgradeHuntProfiles,reanchorSkypieaMobs,reanchorLoguetownMobs,reanchorArlongMobs,reanchorBaratieMobs,reanchorSyrupMobs,reanchorRareMobs,reanchorDawnMobs,reanchorConchasMobs,reanchorOrangeMobs,reanchorAlabastaMobs,reanchorAlubarnaMobs,reanchorMarinefordMobs,disengage:behavior.disengage,rulesHash,catalog,hunt,talentStats:talents.stats};
