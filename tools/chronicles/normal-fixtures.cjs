'use strict';
// Ordinary obtained builds, derived by the same public functions as the server.
// The screenshot is a comparison point, never a replacement for derived stats.
const assert=require('node:assert/strict'),path=require('node:path');
const Base=require('../class-balance/fixtures.cjs'),req=name=>require(path.join(Base.SOURCE_ROOT,name));
const C=req('character-system.js'),A=req('attribute-rules.js'),Forge=req('forge-system.js');
const Fruit=req('akuma-system.js'),Passives=req('akuma-passives.js'),H=req('haki-system.js'),P=req('haki-progression.js');
const T=req('talent-system.js'),Achievements=req('achievement-system.js');
const items=req('item-catalog.js').create({forge:Forge,prison:req('prison-system.js'),haki:H,akuma:Fruit,hakiProgression:P}).items;
const catalog=req('character-catalog.js').create({characters:C});
const observedReference=Object.freeze({classId:'brawler',factionId:'revolutionary',level:66,power:24774,maxHP:12169,defense:891,physical:1931,elemental:1287,speed:1.95,healthRegen:115.91});
// +7 was selected only against the reported level-66 HP/defense/attack/power,
// before selecting encounter outcomes: 12,102 HP, 868 defense, 1,926 attack.
const defaults=Object.freeze({plus:7,potential:50,factionId:'revolutionary',gearSeed:'chronicles-normal-v1',hierarchyTier:1});
const selections=Object.freeze({
  sword:{fruit:'akuma_gura_gura',branches:[0,2],keystone:'wear'},
  brawler:{fruit:'akuma_gura_gura',branches:[0,1],keystone:'fury'},
  gunner:{fruit:'akuma_hie_hie',branches:[0,2],keystone:'longshot'},
  rogue:{fruit:'akuma_doku_doku',branches:[0,1],keystone:'poison'},
  cyborg:{fruit:'akuma_bari_bari',branches:[0,2],keystone:'adaptive'},
  strategist:{fruit:'akuma_mera_mera',branches:[0,1],keystone:'echo'},
  healer:{fruit:'akuma_tori_phoenix',branches:[0,1],keystone:'chain'}
});

function hakiFor(level,classId){
  let game=H.migrate({level,inventory:[]});
  if(level<H.rules.level)return {game,branch:null,fragments:0};
  game.inventory.push({id:'normal-haki-book',def:items.findIndex(d=>d.kind==='haki-book'),level:1,plus:0,qty:1,locked:false});
  const unlocked=H.unlock(game,'normal-haki-book',items);assert.equal(unlocked.ok,true,unlocked.message);game=unlocked.state;
  // Exactly one completed branch permits the real active Haki. There is no
  // Conqueror, no legacy migration grant, and no completion of all three trees.
  const branch=['healer','strategist'].includes(classId)?'observation':'armament';
  const fragments=P.branches[branch].reduce((sum,node)=>sum+node.costs.reduce((a,b)=>a+b,0),0);
  game.inventory.push({id:'normal-haki-fragments',def:items.findIndex(d=>d.kind==='haki-fragment'&&d.branch===branch),level:1,plus:0,qty:fragments,locked:false});
  for(const node of P.branches[branch])for(let rank=0;rank<node.max;rank++){
    const result=P.invest(game,node.id,game.haki.mastery.seq,items,()=>true);
    assert.equal(result.ok,true,result.message);game=result.state;
  }
  game=H.configure(game,branch,true);assert.ok(game);
  return {game,branch,fragments};
}

function talentFor(game,classId,power){
  // Modest, explicitly recorded progression: 2,000 kills, 100k Berry earned,
  // and up to floor 30. Points are claimed through real achievement checks.
  game={...game,classId,talentVersion:T.VERSION,talentLegacyBudget:0,gold:100000,
    stats:{kills:2000,goldEarned:100000},impelDown:{cleared:Math.min(30,Math.floor(game.level/2))}};
  for(const branch of P.ids)if(P.complete(game,branch))game=Achievements.record(game,'hakiUnlocked',branch);
  const claimed=Achievements.claimAll(game,{power:Math.floor(power)});assert.equal(claimed.ok,true,claimed.message);game=claimed.state;
  let build=T.empty();game.talentBuilds={[classId]:build};
  const budget=T.totalEarned(game),choice=selections[classId],tree=T.getTree(classId);
  const invest=id=>{const result=T.invest(game,build,id);if(!result.ok)return false;build=result.build;game.talentBuilds[classId]=build;return true;};
  for(const branch of choice.branches)for(const node of tree.branches[branch].nodes)for(let rank=0;rank<5;rank++){
    if(!build.keystone&&T.commonSpent(build)>=T.KEYSTONE_GATE)invest(choice.keystone);
    invest(node.id);
  }
  // Spend any remaining earned points in the same two branches, respecting all gates.
  for(const branch of choice.branches)for(const node of tree.branches[branch].nodes)
    while((build.nodes[node.id]||0)<node.maxRank&&invest(node.id)){}
  assert.equal(T.validate(classId,build,budget,build),'');
  return {build,budget,spent:T.spent(build),claims:game.achievements.claimed};
}

function fighter(classId,id=classId,options={}){
  assert.ok(Base.classIds.includes(classId));const opt={...defaults,level:70,...options};
  const equipmentLevel=Math.min(opt.level,180),fruitId=opt.fruitId||selections[classId].fruit;
  const ordinary=Base.fighter(classId,id,{...opt,equipmentLevel,build:T.empty()});
  const equipment=ordinary.equipment,def=items.findIndex(d=>d.type==='akuma_no_mi'&&d.fruitId===fruitId);
  assert.ok(def>=0,'Fruit must exist in the real catalog');
  equipment.akuma_no_mi={id:'normal-fruit',def,fruitId,type:'akuma_no_mi',level:1,plus:0,rarity:Fruit.rarityFor(Fruit.byId(fruitId)),locked:false,obtainedAt:0};
  const gear=Fruit.applyGear(Forge.aggregate(equipment,items),equipment.akuma_no_mi,items);gear.akumaRegistered=1;
  const baseStats=C.derive({classId,level:opt.level,attributes:ordinary.allocated},catalog.classes[classId],catalog.factions[opt.factionId],gear,{legacyCadence:false,crewVitality:0});
  const haki=hakiFor(opt.level,classId),talent=talentFor(haki.game,classId,baseStats.power);
  const withTalents=T.applyStats(baseStats,{classId,talentBuilds:{[classId]:talent.build}});
  const withHaki=H.stats(withTalents,haki.game,H.start());
  const stats=A.finalize(Passives.apply(withHaki,fruitId,{magic:!!C.roles[classId].magic,healer:classId==='healer'}),opt.hierarchyTier);
  return {...ordinary,id,level:opt.level,factionId:opt.factionId,equipment,gear,fruitId,stats,baseStats:{...baseStats,hierarchyTier:opt.hierarchyTier},
    maxHp:stats.maxHP,build:talent.build,haki:haki.game.haki,
    preferences:{healThreshold:.7,autoHealthPotion:true,autoManaPotion:true,healthPotionPercent:40,manaPotionPercent:30},
    metadata:{profile:'normal',equipmentLevel,plus:opt.plus,potential:opt.potential,gearSeed:opt.gearSeed,
      equipmentRarities:Object.values(equipment).filter(i=>Forge.hasDurability(i,items)).map(i=>i.rarity),
      pearls:0,hierarchyTier:opt.hierarchyTier,talentLegacyBudget:0,talentBudget:talent.budget,talentSpent:talent.spent,achievementClaims:talent.claims,
      hakiUnlocked:haki.game.haki.unlocked,hakiBranch:haki.branch,hakiFragments:haki.fragments,conqueror:false,fruitId,
      progression:{kills:2000,berryEarned:100000,impelDownCleared:Math.min(30,Math.floor(opt.level/2))},
      acquisitionConditioned:true,notes:`Real rare +${opt.plus} equipment, potential ${opt.potential}, no pearls; one trained Haki branch; achievement-only talents. Not a copy of the reported account.`}};
}

module.exports={fighter,items,selections,defaults,observedReference,classIds:Base.classIds,hakiFor,talentFor};
