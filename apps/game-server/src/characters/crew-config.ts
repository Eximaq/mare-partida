export const crewFacilities = ['hull','infirmary','galley','command','workshop','navigation','warehouse'] as const;
export type CrewFacility = typeof crewFacilities[number];
export type CrewFacilities = Record<CrewFacility,number>;
export type CrewShipAppearance='classic'|'corsair'|'naval';
export const rankCFragmentWarehouseLevel=3;
export const crewCapacities = [12,16,20,25,30] as const;
export const crewProfessionMaxBenefits = {doctor:.15,command:.10,cook:.10,carpenter:.25,navigator:.25} as const;
export const crewDonationPolicy = {dailyLimit:2000, periodSeconds:86400} as const;
export const crewIdentityCosts = {rename:5,flag:5} as const;

const day = crewDonationPolicy.periodSeconds*1000;
const week = 7*day;
const mondayEpoch = Date.UTC(1970,0,5);
export const crewPolicy = {
  departureHours:12,
  dissolutionHours:24,
  requestHours:168,
  listLimit:24,
  inboxLimit:32,
  rankLimit:10,
  nameMin:3,
  nameMax:32,
  facilityCosts:[0,36000,75000,150000,255000],
  hullCosts:[0,72000,150000,300000,510000],
  requiredLevels:[1,2,4,6,8],
  levels:[0,500,1500,3000,5000,7500,10500,14000,18000,22500],
} as const;

export const crewMissionRules = {
  kills:{title:'Caçada dos Mares',description:'(abates em caçadas solo ou Party; cada monstro conta uma vez por tripulação)',perMember:1000*10,xp:800,coins:40},
  bosses:{title:'Bandeiras Conquistadas',description:'(chefes de caçadas e vitórias na Masmorra de Chefes; cada chefe conta uma vez por tripulação)',perMember:2,xp:700,coins:35},
  donations:{title:'Riqueza do Convés',description:'(Berry doado pelos membros à tesouraria)',perMember:3500,xp:450,coins:25},
  'kingdom-war':{title:'Guerra dos Reinos',description:'(cause dano, apoie aliados ou defenda/dispute território; cada edição conta uma vez por tripulação)',target:1,xp:200,coins:10},
} as const;
export const seaWar = {
  id:'sea-war', title:'Guerra dos Mares', active:false,
  xp:Math.ceil(Math.max(...Object.values(crewMissionRules).map(rule=>rule.xp))*1.5),
} as const;
export type CrewMissionKind=keyof typeof crewMissionRules;

export function crewWeek(date:Date) {
  const cycle=Math.floor((date.getTime()-mondayEpoch)/week);
  return {cycle,startsAt:new Date(mondayEpoch+cycle*week),endsAt:new Date(mondayEpoch+(cycle+1)*week)};
}

export function crewCapacity(facilities:CrewFacilities) {
  return crewCapacities[facilities.hull-1]!;
}

export function crewLevel(xp:number) {
  const index=crewPolicy.levels.findLastIndex(threshold=>xp>=threshold);
  const level=index+1;
  return {level,levelStartXp:crewPolicy.levels[index]!,nextLevelXp:crewPolicy.levels[level]??null};
}

export function crewProject(facility:CrewFacility, level:number, carpenter:number) {
  if(level>=crewCapacities.length) return {facility,level,nextLevel:null,cost:null,baseCost:null,requiredCrewLevel:null};
  const baseCost=(facility==='hull'?crewPolicy.hullCosts:crewPolicy.facilityCosts)[level]!;
  const cost=Math.ceil(baseCost*(1-Math.max(0,Math.min(carpenter,crewProfessionMaxBenefits.carpenter))));
  return {facility,level,nextLevel:level+1,cost,baseCost,requiredCrewLevel:crewPolicy.requiredLevels[level]!};
}

export function crewCombatXp(base:number,bonus:number) {
  return Math.round(base*(1+bonus));
}

export function crewMonsterBerry(base:number,factionMultiplier:number,bonus=0) {
  return Math.round(base*factionMultiplier*(1+bonus));
}

// Additional mission rewards must not silently increase the existing shop price.
export const rankCFragmentPrice=100;

export const crewMaterialProfessions=['doctor','command','cook','carpenter','navigator'] as const;
export type CrewMaterialProfession=typeof crewMaterialProfessions[number];
export const crewShipMaterials={
  doctor:{name:'Suprimentos médicos',facility:'infirmary'},
  command:{name:'Planos de combate',facility:'command'},
  cook:{name:'Provisões',facility:'galley'},
  carpenter:{name:'Madeira naval',facility:'workshop'},
  navigator:{name:'Cartas náuticas',facility:'navigation'},
} as const;
export const crewExpeditionPolicy={durationMs:90000,maxCoins:8,materialBase:10,materialDailyLimit:12,crewXp:40} as const;

/** Concave score curve: 1k / 10k / 100k damage earns 2 / 4 / 7 coins. */
export function crewExpeditionCoins(damage:number){
  if(!Number.isFinite(damage)||damage<=0)return 0;
  return Math.min(crewExpeditionPolicy.maxCoins,Math.max(2,Math.floor(2.5*Math.log10(1+damage/150))));
}
export type CrewMaterialRequirement={profession:CrewMaterialProfession;name:string;required:number};
// A profession supplies its facility, the hull and the warehouse: 750 units
// for every level, or 75 daily base contributions before Berry/crew XP gates.
const materialCosts=[20,50,80,100] as const;
export function crewMaterialRequirements(facility:CrewFacility,level:number):CrewMaterialRequirement[]{
  const required=materialCosts[level-1];
  if(!required)return [];
  return crewMaterialProfessions.filter(profession=>facility==='hull'||facility==='warehouse'||crewShipMaterials[profession].facility===facility)
    .map(profession=>({profession,name:crewShipMaterials[profession].name,required}));
}

export const crewSupplyIds=['laugh-tale-star','kairoseki-anchor'] as const;
export type CrewSupplyId=typeof crewSupplyIds[number];
export const crewSupplies={
  'laugh-tale-star':{name:'Estrela de Laugh Tale',price:50,weeklyLimit:1},
  'kairoseki-anchor':{name:'Âncora de Kairoseki',price:50,weeklyLimit:1},
} as const;
