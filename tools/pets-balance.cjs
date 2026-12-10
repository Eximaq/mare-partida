'use strict';
// Read-only, reproducible balance evidence. It never grants items or changes saves.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const root=path.resolve(__dirname,'..');
const F=require('./class-balance/fixtures.cjs');
const presets=require('./chronicles/fixtures.cjs').selections;
const Pets=require('../pet-rules.cjs');
const Bounty=require('../bounty-system.js');
const Hierarchy=require('../hierarchy-system.js');
const Achievements=require('../achievement-system.js');
const Talents=require('../talent-system.js');
const Forge=require('../forge-system.js');
const Prison=require('../prison-system.js');
const flags=Object.freeze({prison:true,haki:true,fruit:true,fastTravel:false,bounty:false});
const gearSeed='pets-progression-v1';
// Exact owner-specified values retained for integrity checks. Production
// requirements are always read from pet-rules, never from this archive.
const originalRequirements=Object.freeze({
  den_den_mushi:{level:35,power:10000,attribute:150,bounty:900000,crewLevel:2},
  hattori:{level:70,power:30000,attribute:275,bounty:1750000,crewLevel:4},
  suu:{level:100,power:15000,attribute:400,bounty:3500000,crewLevel:6},
});
const historyByLevel=Object.freeze({
  35:{kills:2000,lifetimeBerry:100000,walletBerry:25000,islandsVisited:5,prisonFloors:5},
  70:{kills:10000,lifetimeBerry:1000000,walletBerry:100000,islandsVisited:5,prisonFloors:10},
  100:{kills:10000,lifetimeBerry:1000000,walletBerry:100000,islandsVisited:5,prisonFloors:15},
});
const factionIds=Object.keys(Hierarchy.titles);

function scenarios(){
  return Object.entries(originalRequirements).flatMap(([petId,{level}])=>[0,3].flatMap(plus=>
    F.classIds.flatMap(classId=>factionIds.map(factionId=>({petId,level,plus,classId,factionId})))));
}
function historyFor(level){
  const anchor=Object.keys(historyByLevel).map(Number).filter(value=>value<=level).at(-1)??35;
  return {...historyByLevel[anchor],hakiLearned:0,crewPower:0,crewLevel:0,fruitsRegistered:0};
}
function refinementCost(equipment){
  const cost={gold:0,materials:0};
  for(const item of Object.values(equipment).filter(Boolean))for(let plus=0;plus<item.plus;plus++){
    const step=Forge.upgradeCost({...item,plus});cost.gold+=step.gold;cost.materials+=step.materials;
  }
  return cost;
}
function achievementGame(level,power,history){
  return {level,gold:history.walletBerry,talentVersion:Talents.VERSION,talentLegacyBudget:0,
    stats:{kills:history.kills,goldEarned:history.lifetimeBerry},impelDown:{cleared:history.prisonFloors},
    achievements:{version:Achievements.VERSION,claimed:[],records:{coins:history.lifetimeBerry,
      observedGoldEarned:history.lifetimeBerry,peakPower:power,islands:Achievements.travelIds.slice(0,history.islandsVisited),
      fruits:[],awakenings:[],haki:[],hakiMaxed:[],fastTravel:[],bounties:[]}}};
}
function talentBuild(classId,game){
  const chosen=presets[classId],tree=Talents.getTree(classId),budget=Talents.totalEarned(game);
  let build=Talents.empty();
  const context={...game,classId,talentBuilds:{[classId]:build}};
  const invest=id=>{
    const result=Talents.invest(context,build,id);if(!result.ok)return false;
    build=result.build;context.talentBuilds[classId]=build;return true;
  };
  // Reuse the established class-balance branch choices, without its premium
  // equipment, fruit, Haki fragments or historical level-point allowance.
  for(const branch of chosen.branches)for(const node of tree.branches[branch].nodes)for(let rank=0;rank<5;rank++){
    if(!build.keystone&&Talents.commonSpent(build)>=Talents.KEYSTONE_GATE)invest(chosen.keystone);
    invest(node.id);
  }
  for(const branch of chosen.branches)for(const node of tree.branches[branch].nodes){
    while((build.nodes[node.id]||0)<node.maxRank&&invest(node.id)){}
  }
  assert.equal(Talents.validate(classId,build,budget,build),'');
  return {build,earned:budget,spent:Talents.spent(build),legacyBudget:0,claims:[...game.achievements.claimed]};
}
function buildFixture(scenario){
  const {classId,factionId,level,plus}=scenario;
  assert.ok(plus===0||plus===3,'Refinement must be 0 or the moderate +3 profile');
  assert.ok(scenario.potential===undefined||scenario.potential===50,'Potential must be 50');
  assert.ok(scenario.equipmentLevel===undefined||scenario.equipmentLevel<=level,'Equipment cannot exceed character level');
  assert.ok(factionIds.includes(factionId),'Unknown faction');
  const hierarchyTier=Hierarchy.levels.filter(required=>required<=level).length;
  assert.ok(hierarchyTier<=5,'This benchmark must not assume collective hierarchy currencies');
  const options={level,equipmentLevel:scenario.equipmentLevel??level,potential:50,plus,factionId,hierarchyTier,
    gearSeed:scenario.gearSeed??gearSeed};
  const bare=F.fighter(classId,classId,options),cost=refinementCost(bare.equipment);
  const history={...historyFor(level),...scenario.history};
  assert.equal(history.hakiLearned,0,'Unreleased Haki-fragment sources must not be assumed');
  assert.equal(history.crewPower,0);assert.equal(history.crewLevel,0);assert.equal(history.fruitsRegistered,0);
  // Acquisition is conditioned on success, as in the original fixture. Keep
  // accumulated Berry at least consistent with the real +3 cost and wallet.
  history.lifetimeBerry=Math.max(history.lifetimeBerry,cost.gold+history.walletBerry);
  const claims=Achievements.claimAll(achievementGame(level,Math.floor(bare.stats.power),history),{power:Math.floor(bare.stats.power)},flags);
  assert.equal(claims.ok,true);
  const talent=talentBuild(classId,claims.state);
  const fighter=F.fighter(classId,classId,{...options,build:talent.build});
  return {...fighter,talent,history,refinementCost:cost,untalentedPower:Math.floor(bare.stats.power)};
}
function bountyFor(fighter,history=fighter.history){
  const power=Math.min(1e9,Math.max(0,Math.floor(fighter.stats.power)));
  const game=achievementGame(fighter.level,power,history),entries=Achievements.list(game,flags);
  const inputs={power,level:fighter.level,hierarchy:fighter.metadata.hierarchyTier,
    hierarchyMax:Hierarchy.titles[fighter.factionId].length,impel:history.prisonFloors,impelMax:Prison.FLOOR_COUNT,
    haki:history.hakiLearned,achievements:Bounty.countAchievements(entries),berry:history.walletBerry,crew:history.crewPower,
    gvg:0,duels:0};
  const value=Bounty.calculate(inputs);
  return {value:value.berry,score:value.score,inputs,contributions:value.entries,
    achievements:{completed:entries.filter(entry=>entry.enabled&&(entry.claimed||entry.progress>=entry.target)).map(entry=>entry.id),
      enabled:entries.filter(entry=>entry.enabled).length}};
}
function checkSolo(requirements,{level,power,attribute,bounty}){
  const entry=(current,required)=>({current,required,met:current>=required});
  const mandatory={level:entry(level,requirements.level),power:entry(power,requirements.power)};
  const objectives=[{id:'attribute',...entry(attribute,requirements.attribute)},
    {id:'bounty',...entry(bounty,requirements.bounty)},{id:'crew',...entry(0,requirements.crewLevel)}];
  const metCount=objectives.filter(goal=>goal.met).length;
  return {eligible:mandatory.level.met&&mandatory.power.met&&metCount>=2,
    requirements:{...mandatory,complementary:{completed:Math.min(2,metCount),required:2,metCount,objectives}}};
}
function evaluateFixture(fighter,petId){
  const power=Math.min(1e9,Math.max(0,Math.floor(fighter.stats.power)));
  const primary=Pets.primaryAttribute(fighter.classId,fighter.stats.attributes),bounty=bountyFor(fighter);
  const original=originalRequirements[petId],configured=Pets.byId(petId).requirements;
  const context={level:fighter.level,power,attribute:primary.value,attributeLabel:primary.label,bounty:bounty.value,crewLevel:0};
  let requiredFloorsAtMeasuredPower=null,configuredFloorsAtMeasuredPower=null;
  for(let floor=0;floor<=Prison.FLOOR_COUNT;floor++){
    const value=bountyFor(fighter,{...fighter.history,prisonFloors:floor}).value;
    if(requiredFloorsAtMeasuredPower===null&&value>=original.bounty)requiredFloorsAtMeasuredPower=floor;
    if(configuredFloorsAtMeasuredPower===null&&value>=configured.bounty)configuredFloorsAtMeasuredPower=floor;
    if(requiredFloorsAtMeasuredPower!==null&&configuredFloorsAtMeasuredPower!==null)break;
  }
  const upperHistory={...fighter.history,kills:10000,lifetimeBerry:10000000,walletBerry:10000000,islandsVisited:5,prisonFloors:Prison.FLOOR_COUNT};
  const sourceCeiling=bountyFor(fighter,upperHistory);
  return {petId,classId:fighter.classId,className:fighter.name,factionId:fighter.factionId,level:fighter.level,
    refinement:fighter.equipment.weapon.plus,potential:50,equipmentLevel:fighter.equipment.weapon.level,
    power,untalentedPower:fighter.untalentedPower,primary,attributes:fighter.stats.attributes,
    hierarchyTier:fighter.metadata.hierarchyTier,history:fighter.history,talent:fighter.talent,refinementCost:fighter.refinementCost,
    bounty,originalRequirements:original,configuredRequirements:configured,
    goalsOriginal:checkSolo(original,context),goalsConfigured:Pets.evaluateObjectives(petId,context),
    requiredFloorsAtMeasuredPower,configuredFloorsAtMeasuredPower,
    sourceCeiling:{value:sourceCeiling.value,assumedPrisonFloors:Prison.FLOOR_COUNT,isObserved:false,
      inputs:sourceCeiling.inputs,achievements:sourceCeiling.achievements,
      limitation:'Mathematical ceiling at measured power; clearing floor 100 at this level was not demonstrated.'}};
}
function runPrisonCourse(fighter,targetFloor,seed,{potions=20,manaPotions=10,secondsPerFloor=300}={}){
  assert.ok(Prison.validFloor(targetFloor));
  const engine=require('../world-battle.cjs'),maps=require('../world-catalog.cjs').load();
  const itemCatalog=require('../item-catalog.js'),nav=maps.navigation('impel-down');
  const rng=F.rng('pets-prison-'+seed),hero={...nav.map.spawn,direction:'front'},start=1000000;
  const battle=engine.create(null,fighter.stats,start,rng),stock={potions,manaPotions};
  const floors=[];let now=start,lastCleared=0;
  for(let floor=1;floor<=targetFloor;floor++){
    const enemy=Prison.rollEncounter(floor,engine.prisonCatalog,rng);
    engine.enterPrison(battle,enemy,fighter.stats,hero,{id:'pet-balance-floor-'+floor});
    let outcome='timeout',elapsed=0;
    const before={...stock};
    for(;elapsed<secondsPerFloor;){
      elapsed+=.25;now+=250;
      const result=engine.step(battle,{...fighter,hero,nav,now,dt:.25,rng,preferences:fighter.preferences,
        ...stock,manualPath:[],manualSpeed:fighter.stats.moveSpeed,manualStart:start});
      stock.potions-=result.potionsUsed;stock.manaPotions-=result.manaPotionsUsed;
      assert.ok(stock.potions>=0&&stock.manaPotions>=0,'No simulated supply refill or negative inventory');
      if(result.kills.length){outcome='won';lastCleared=floor;break;}
      if(battle.hp<=0){outcome='lost';break;}
    }
    floors.push({floor,monster:enemy.type,outcome,seconds:elapsed,hp:Math.round(battle.hp),enemyHp:Math.round(battle.mobs[0].hp),
      healthPotions:before.potions-stock.potions,manaPotions:before.manaPotions-stock.manaPotions});
    if(outcome!=='won')break;
    // The server advances successful floors after 850 ms. Keep energy, stock
    // and potion cooldown; enterPrison itself defines the normal HP transition.
    now+=850;
  }
  const healthPotionsUsed=potions-stock.potions,manaPotionsUsed=manaPotions-stock.manaPotions;
  return {classId:fighter.classId,factionId:fighter.factionId,level:fighter.level,refinement:fighter.equipment.weapon.plus,
    seed,targetFloor,lastCleared,outcome:lastCleared===targetFloor?'won':floors.at(-1).outcome,
    healthPotionsUsed,manaPotionsUsed,potionCost:healthPotionsUsed*itemCatalog.potions.health.price+manaPotionsUsed*itemCatalog.potions.mana.price,
    seconds:Math.round((now-start)/100)/10,floors};
}
function prisonEvidence(rows){
  return rows.filter(row=>row.refinement===3).flatMap(row=>{
    const fighter=buildFixture({classId:row.classId,factionId:row.factionId,level:row.level,plus:3});
    return [1,2,3].map(seed=>({petId:row.petId,assumedHistoryFloor:row.history.prisonFloors,
      ...runPrisonCourse(fighter,Math.max(row.history.prisonFloors,row.requiredFloorsAtMeasuredPower||Prison.FLOOR_COUNT),seed)}));
  });
}
function summarize(rows){
  return Object.keys(originalRequirements).flatMap(petId=>[0,3].map(refinement=>{
    const group=rows.filter(row=>row.petId===petId&&row.refinement===refinement),range=fn=>({min:Math.min(...group.map(fn)),max:Math.max(...group.map(fn))});
    return {petId,level:group[0].level,refinement,cases:group.length,power:range(row=>row.power),attribute:range(row=>row.primary.value),
      bounty:range(row=>row.bounty.value),requiredFloorsAtMeasuredPower:range(row=>row.requiredFloorsAtMeasuredPower??Infinity),
      sourceCeiling:range(row=>row.sourceCeiling.value),
      powerPassOriginal:group.filter(row=>row.goalsOriginal.requirements.power.met).length,
      attributePassOriginal:group.filter(row=>row.goalsOriginal.requirements.complementary.objectives[0].met).length,
      bountyPassOriginal:group.filter(row=>row.goalsOriginal.requirements.complementary.objectives[1].met).length,
      soloPassOriginal:group.filter(row=>row.goalsOriginal.eligible).length,soloPassConfigured:group.filter(row=>row.goalsConfigured.eligible).length};
  }));
}
function runMatrix(){
  const rows=scenarios().map(scenario=>evaluateFixture(buildFixture(scenario),scenario.petId));
  const sourceFiles=['tools/class-balance/fixtures.cjs','tools/chronicles/fixtures.cjs','character-system.js','attribute-rules.js',
    'talent-system.js','achievement-system.js','bounty-system.js','hierarchy-system.js','pet-rules.js',
    'apps/game-server/src/characters/power.ts','apps/game-server/src/gameplay/character.ts','apps/game-server/src/characters/bounty.ts'];
  return {metadata:{schemaVersion:1,kind:'deterministic_simulation',observedPlayers:0,classes:F.classIds,factions:factionIds,
    gearSeed,profiles:[{plus:0,potential:50},{plus:3,potential:50}],originalRequirements,
    configuredRequirements:Object.fromEntries(Object.keys(originalRequirements).map(id=>[id, Pets.byId(id).requirements])),
    historyByLevel,achievementFlags:flags,
    invariants:{gearAtMostCharacterLevel:true,noFruit:true,noPearls:true,noVip:true,noCrew:true,noTerritory:true,
      noPet:true,noTemporaryBuff:true,noHaki:true,noLegacyTalentPoints:true},
    interpretation:'Obtained equipment and explicit history are assumptions, not live player observations or an acquisition-time simulation.',
    sourceHashes:Object.fromEntries(sourceFiles.map(file=>[file,crypto.createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex')]))},
    summary:summarize(rows),rows};
}
function csv(rows){
  const headers=['pet','class','faction','level','refinement','potential','hierarchy','power','power_without_talents','original_power',
    'configured_power','primary_attribute','attribute_keys','original_attribute','bounty','original_bounty','configured_bounty',
    'wallet_berry','lifetime_berry_assumed','kills_assumed','islands_assumed','prison_floors_assumed','talent_points_claimed',
    'original_solo_eligible','configured_solo_eligible','original_prison_floors_needed_at_measured_power',
    'configured_prison_floors_needed_at_measured_power','bounty_source_ceiling'];
  const escape=value=>`"${String(value??'').replaceAll('"','""')}"`;
  return [headers,...rows.map(row=>[row.petId,row.classId,row.factionId,row.level,row.refinement,row.potential,row.hierarchyTier,
    row.power,row.untalentedPower,row.originalRequirements.power,row.configuredRequirements.power,row.primary.value.toFixed(3),row.primary.keys.join('+'),
    row.originalRequirements.attribute,row.bounty.value,row.originalRequirements.bounty,row.configuredRequirements.bounty,
    row.history.walletBerry,row.history.lifetimeBerry,row.history.kills,row.history.islandsVisited,row.history.prisonFloors,row.talent.earned,
    row.goalsOriginal.eligible,row.goalsConfigured.eligible,row.requiredFloorsAtMeasuredPower,row.configuredFloorsAtMeasuredPower,row.sourceCeiling.value])]
    .map(values=>values.map(escape).join(',')).join('\n')+'\n';
}
module.exports={scenarios,historyFor,buildFixture,bountyFor,evaluateFixture,runPrisonCourse,prisonEvidence,runMatrix,csv,originalRequirements};
if(require.main===module){
  const outputIndex=process.argv.indexOf('--out-dir');
  const output=path.resolve(outputIndex>=0?process.argv[outputIndex+1]:path.join(root,'docs/pets/balance-results'));
  const result=runMatrix();fs.mkdirSync(output,{recursive:true});
  fs.writeFileSync(path.join(output,'pets-balance.json'),JSON.stringify(result)+'\n');
  fs.writeFileSync(path.join(output,'pets-balance.csv'),csv(result.rows));
  if(process.argv.includes('--prison')){
    const runs=prisonEvidence(result.rows);
    const summary=Object.keys(originalRequirements).map(petId=>{
      const group=runs.filter(run=>run.petId===petId);
      return {petId,runs:group.length,complete:group.filter(run=>run.outcome==='won').length,
        assumedHistoryReached:group.filter(run=>run.lastCleared>=run.assumedHistoryFloor).length,
        lowestFloorCleared:Math.min(...group.map(run=>run.lastCleared)),highestFloorCleared:Math.max(...group.map(run=>run.lastCleared))};
    });
    fs.writeFileSync(path.join(output,'pets-prison.json'),JSON.stringify({kind:'authoritative_engine_simulation',
      engineRulesHash:require('../world-battle.cjs').rulesHash,
      assumptions:{seeds:[1,2,3],potions:20,manaPotions:10,secondsPerFloor:300,stepSeconds:.25,sequential:true,
        refills:false,noFruit:true,noHaki:true,noPet:true,noCrew:true,gearRefinement:3},summary,runs})+'\n');
    process.stdout.write(JSON.stringify({prison:summary})+'\n');
  }
  process.stdout.write(JSON.stringify({cases:result.rows.length,summary:result.summary,output},null,2)+'\n');
}
