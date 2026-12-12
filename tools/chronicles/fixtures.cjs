'use strict';
// Obtained-build fixtures. Every stat comes from the same public rules as the
// server. Acquisition time/luck is conditioned on success, never simulated.
const assert=require('node:assert/strict');
const base=require('../class-balance/fixtures.cjs');
const path=require('node:path');
const req=name=>require(path.join(base.SOURCE_ROOT,name));
const C=req('character-system.js'),A=req('attribute-rules.js'),F=req('forge-system.js');
const Fruit=req('akuma-system.js'),Passives=req('akuma-passives.js');
const H=req('haki-system.js'),P=req('haki-progression.js'),T=req('talent-system.js'),Achievements=req('achievement-system.js');
const items=req('item-catalog.js').create({forge:F,prison:req('prison-system.js'),haki:H,akuma:Fruit,hakiProgression:P}).items;
const characters=req('character-catalog.js').create({characters:C});
const maximumDropLevel=Math.max(...Object.values(req('hunt-system.js').regions).map(region=>region.max));
const profiles=Object.freeze({
  equipped:{plus:10,potential:90,pearlLevel:3},
  strong:{plus:20,potential:100,pearlLevel:5},
});
const selections={
  sword:{branches:[0,2],keystone:'wear',ultimate:'execution',fruit:'akuma_gura_gura'},
  brawler:{branches:[0,1],keystone:'fury',ultimate:'immortal',fruit:'akuma_bari_bari'},
  gunner:{branches:[0,2],keystone:'longshot',ultimate:'artillery',fruit:'akuma_hie_hie'},
  rogue:{branches:[0,1],keystone:'poison',ultimate:'assassinMark',fruit:'akuma_doku_doku'},
  cyborg:{branches:[0,1],keystone:'adaptive',ultimate:'overclock',fruit:'akuma_gura_gura'},
  strategist:{branches:[0,1],keystone:'echo',ultimate:'archmage',fruit:'akuma_mera_mera'},
  healer:{branches:[0,1],keystone:'rejuvenation',ultimate:'eternalBlessing',fruit:'akuma_tori_phoenix'},
};
const templates=new Map();
const score=definition=>(definition.attack||0)+(definition.defense||0)+(definition.hp||0);

function refine(item,plus){
  const costs=Array.from({length:plus},(_,step)=>F.upgradeCost({...item,plus:step}));
  const budget=costs.reduce((sum,cost)=>({gold:sum.gold+cost.gold,materials:sum.materials+cost.materials}),{gold:0,materials:0});
  let state={...budget,inventory:[item],equipment:{},forgeSeq:0};
  for(let step=0;step<plus;step++){
    const result=F.execute(state,{type:'upgrade',itemId:item.id,expectedSeq:state.forgeSeq},items,()=>0,0);
    assert.equal(result.ok,true,result.message);assert.equal(result.result.success,true);
    state=result.state;
  }
  assert.equal(state.inventory[0].plus,plus);assert.equal(state.gold,0);assert.equal(state.materials,0);
  return {item:state.inventory[0],cost:budget};
}

function imbue(item,classId,pearlLevel){
  const primary=['strategist','healer'].includes(classId)?'intelligence':'strength';
  const attribute=['weapon','gloves','ring','charm'].includes(items[item.def].slot)?primary:'vitality';
  const pearl=F.pearls.find(p=>p.attribute===attribute&&p.level===pearlLevel);
  const pearlDef=items.findIndex(d=>d.pearlId===pearl.id);
  assert.ok(pearlDef>=0);
  let state={gold:0,materials:0,inventory:[item],equipment:{},forgeSeq:0};
  for(let socket=0;socket<item.sockets.length;socket++){
    const id='pearl-'+socket;
    state.inventory.push({id,def:pearlDef,pearlId:pearl.id,level:1,plus:0,locked:false,obtainedAt:0});
    const result=F.execute(state,{type:'imbue',itemId:item.id,pearlItemId:id,socket,expectedSeq:state.forgeSeq},items,()=>0,0);
    assert.equal(result.ok,true,result.message);state=result.state;
  }
  return state.inventory.find(current=>current.id===item.id);
}

function fusedDefinition(classId,slot,level){
  const index=items.findIndex(d=>d.slot===slot&&!d.kind&&d.rarity==='common'&&!d.fixedRarity&&(slot!=='weapon'||d.type===classId));
  if(index<0)return null;
  const inventory=Array.from({length:F.equipmentFusionCount},(_,i)=>({id:'fusion-'+i,def:index,rarity:'epic',level,plus:0,locked:false,sockets:[]}));
  const plan=F.equipmentFusion({classId,inventory},inventory.map(item=>item.id),slot,items);
  assert.equal(plan.error,undefined);assert.equal(plan.target,'legendary');
  return plan.def;
}

function equipmentFor(classId,level,profile,gearSeed,fruitId){
  const options=profiles[profile],equipmentLevel=Math.min(level,maximumDropLevel),equipment={akuma_no_mi:null,visual_completo:null};
  const setStart=profile==='strong'&&level>=100?171:classId==='healer'?164:classId==='strategist'?157:150;
  const setSlots=['head','coat','gloves','belt','legs','boots','cloak'];
  let totalGold=0,totalMaterials=0;
  for(const slot of ['weapon',...setSlots,'necklace','ring','charm']){
    let def,rarity,family='native',source='map:obtained-fixture';
    if(slot==='weapon'){
      const candidates=items.map((d,i)=>({...d,i})).filter(d=>d.slot==='weapon'&&d.type===classId&&d.rarity==='legendary'&&!d.kind&&!d.unavailable);
      def=candidates.sort((a,b)=>score(b)-score(a)||a.i-b.i)[0].i;
      source=level<100?'synthesis':'map:obtained-fixture';
    }else if(setSlots.includes(slot)){
      def=setStart+setSlots.indexOf(slot);
      if(profile==='strong'&&level<100){
        const promoted=fusedDefinition(classId,slot,equipmentLevel);
        if(promoted!==null){def=promoted;rarity='legendary';family='basic';source='fusion';}
      }
    }else{
      def=items.map((d,i)=>({...d,i})).filter(d=>d.slot===slot&&!d.kind).sort((a,b)=>Object.keys(F.rarity).indexOf(b.rarity)-Object.keys(F.rarity).indexOf(a.rarity)||score(b)-score(a)||a.i-b.i)[0].i;
    }
    rarity??=items[def].rarity;
    let item=F.generateItem({id:`chronicles-${slot}`,def,level:equipmentLevel,rarity,plus:0,locked:false,obtainedAt:0,extras:[]},items,base.rng(`${gearSeed}:${classId}:${slot}`),{potential:options.potential,family,nativeRarity:family==='basic'?'common':items[def].rarity,source});
    const refinement=refine(item,options.plus);totalGold+=refinement.cost.gold;totalMaterials+=refinement.cost.materials;
    equipment[slot]=imbue(refinement.item,classId,options.pearlLevel);
  }
  const fruitDef=items.findIndex(d=>d.type==='akuma_no_mi'&&d.fruitId===fruitId);
  assert.ok(fruitDef>=0);
  equipment.akuma_no_mi={id:'chronicles-fruit',def:fruitDef,fruitId,type:'akuma_no_mi',level:1,plus:0,rarity:Fruit.rarityFor(Fruit.byId(fruitId)),locked:false,obtainedAt:0};
  return {equipment,equipmentLevel,fruitId,refinementCost:{gold:totalGold,materials:totalMaterials}};
}

function hakiFor(level,classId){
  let g=H.migrate({level,inventory:[]});
  if(level<H.rules.level)return g;
  const book=items.findIndex(d=>d.kind==='haki-book');
  g.inventory.push({id:'haki-book',def:book,level:1,plus:0,locked:false,qty:1});
  const unlock=H.unlock(g,'haki-book',items);assert.equal(unlock.ok,true,unlock.message);g=unlock.state;
  for(const branch of P.ids)g.inventory.push({id:'haki-'+branch,def:items.findIndex(d=>d.kind==='haki-fragment'&&d.branch===branch),level:1,plus:0,locked:false,qty:1000});
  for(const node of P.nodes)for(let rank=0;rank<node.max;rank++){
    // Acquisition is conditioned on obtaining the quoted currency, as with
    // refinements above. Older SOURCE_ROOT comparisons have no Berry fee.
    const goldCost=typeof P.goldCost==='function'?P.goldCost(g,node):0;g.gold=goldCost;
    const result=P.invest(g,node.id,g.haki.mastery.seq,items,()=>true);
    assert.equal(result.ok,true,result.message);g=result.state;assert.equal(g.gold,0);
  }
  return H.configure(g,['healer','strategist'].includes(classId)?'observation':'armament',true);
}

function talentBuild(game,classId){
  const chosen=selections[classId],tree=T.getTree(classId),budget=T.totalEarned(game);
  game={...game,classId,talentBuilds:{[classId]:T.empty()}};
  let build=T.empty();
  const invest=id=>{const result=T.invest(game,build,id);if(!result.ok)return false;build=result.build;game.talentBuilds[classId]=build;return true;};
  for(const branch of chosen.branches)for(const node of tree.branches[branch].nodes)for(let i=0;i<5;i++){
    if(!build.keystone&&T.commonSpent(build)>=T.KEYSTONE_GATE)invest(chosen.keystone);
    invest(node.id);
  }
  invest(chosen.ultimate);
  for(const branch of chosen.branches)for(const node of tree.branches[branch].nodes)while((build.nodes[node.id]||0)<node.maxRank&&invest(node.id)){}
  assert.equal(T.validate(classId,build,budget,build),'');
  return {build,budget,spent:T.spent(build),claims:game.achievements.claimed};
}

function fighter(classId,id=classId,{level=40,profile='strong',gearSeed='chronicles-obtained-v1',fruitId=selections[classId]?.fruit}={}){
  assert.ok(base.classIds.includes(classId));assert.ok(profiles[profile]);assert.ok(Number.isSafeInteger(level)&&level>0);
  assert.ok(Fruit.byId(fruitId),'Fruit variant must exist in the real catalog');
  const key=JSON.stringify([classId,level,profile,gearSeed,fruitId]);
  if(!templates.has(key)){
    const {equipment,equipmentLevel,refinementCost}=equipmentFor(classId,level,profile,gearSeed,fruitId);
    const allocated=A.distribute(C.earned(level),classId).allocation;
    const gear=Fruit.applyGear(F.aggregate(equipment,items),equipment.akuma_no_mi,items);gear.akumaRegistered=1;
    const baseStats=C.derive({classId,level,attributes:allocated},characters.classes[classId],characters.factions.pirate,gear,{legacyCadence:false,crewVitality:0});
    const hakiGame=hakiFor(level,classId);
    // A veteran's preserved pre-migration PT allowance is legal but not newly
    // granted by levels. Current claims are validated from recorded milestones.
    let game={...hakiGame,classId,talentVersion:T.VERSION,talentLegacyBudget:Math.min(level,100),gold:1000000,stats:{goldEarned:refinementCost.gold+1000000,kills:0}};
    if(hakiGame.haki.unlocked)for(const branch of P.ids)game=Achievements.record(game,'hakiMaximized',branch);
    const claimed=Achievements.claimAll(game,{power:Math.floor(baseStats.power)});assert.equal(claimed.ok,true);game=claimed.state;
    const talent=talentBuild(game,classId);
    const withTalents=T.applyStats(baseStats,{classId,talentBuilds:{[classId]:talent.build}});
    const withHaki=H.stats(withTalents,hakiGame,H.start());
    const stats=A.finalize(Passives.apply(withHaki,fruitId,{magic:!!C.roles[classId].magic,healer:classId==='healer'}),1);
    templates.set(key,{classId,name:characters.classes[classId].name,factionId:'pirate',level,
      rulesetId:'original-character-v1',stats,baseStats:{...baseStats,hierarchyTier:1},fruitId,build:talent.build,haki:hakiGame.haki,
      allocated,equipment,gear,maxHp:stats.maxHP,damageType:C.roles[classId].magic?'elemental':'physical',
      preferences:{healThreshold:.7,autoHealthPotion:true,autoManaPotion:true,healthPotionPercent:40,manaPotionPercent:30},
      metadata:{profile,equipmentLevel,maximumDropLevel,gearSeed,refinementCost,allocatedPoints:C.spent(allocated),
        talentLegacyBudget:game.talentLegacyBudget,talentBudget:talent.budget,talentSpent:talent.spent,achievementClaims:talent.claims,
        hakiUnlocked:hakiGame.haki.unlocked,hakiMastered:hakiGame.haki.unlocked?P.ids:[],fruitId,hierarchyTier:1,
        acquisitionConditioned:true,supremeExcluded:true,wearMode:'fully-repaired-at-start'}});
  }
  return {...structuredClone(templates.get(key)),id};
}

module.exports={classIds:base.classIds,profiles,fighter,items,maximumDropLevel,selections};
