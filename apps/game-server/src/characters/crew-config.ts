import {createRequire} from 'node:module';
const berryCosts=createRequire(import.meta.url)('../../../../berry-costs.js');
export const crewFacilities = ['hull','infirmary','galley','command','workshop','navigation','warehouse'] as const;
export type CrewFacility = typeof crewFacilities[number];
export type CrewFacilities = Record<CrewFacility,number>;
export type CrewShipAppearance='classic'|'corsair'|'naval';
export const rankCFragmentWarehouseLevel=3;
export const crewCapacities = [12,16,20,25,30] as const;
export const crewProfessionMaxBenefits = {doctor:.15,command:.10,cook:.10,carpenter:.25,navigator:.25} as const;
export const crewDonationPolicy = {dailyLimit:1000, periodSeconds:86400} as const;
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
  const legacyCost=(facility==='hull'?crewPolicy.hullCosts:crewPolicy.facilityCosts)[level]!;
  const baseCost=berryCosts.serviceCost('crewUpgrade',legacyCost);
  const cost=berryCosts.serviceCost('crewUpgrade',Math.ceil(legacyCost*(1-Math.max(0,Math.min(carpenter,crewProfessionMaxBenefits.carpenter)))));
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
