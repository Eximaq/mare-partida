export const crewEloTiers=[
  {id:'bronze',name:'Bronze',minPoints:0},
  {id:'prata',name:'Prata',minPoints:1000},
  {id:'ouro',name:'Ouro',minPoints:3000},
  {id:'platina',name:'Platina',minPoints:6000},
  {id:'diamante',name:'Diamante',minPoints:10000},
  {id:'mestre',name:'Mestre dos Mares',minPoints:15000},
  {id:'lenda',name:'Lenda dos Mares',minPoints:22000},
] as const;

export function crewElo(points=0){
  if(!Number.isSafeInteger(points)||points<0)throw new RangeError('invalid_crew_elo_points');
  let index=0;
  while(index+1<crewEloTiers.length&&points>=crewEloTiers[index+1]!.minPoints)index++;
  const tier=crewEloTiers[index]!,next=crewEloTiers[index+1]??null;
  const currentPoints=points-tier.minPoints;
  return {...tier,points,next,currentPoints,pointsToNext:next?next.minPoints-points:0,
    progress:next?Math.min(100,currentPoints/(next.minPoints-tier.minPoints)*100):100};
}
export type CrewElo=ReturnType<typeof crewElo>;

const weekClock=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',
  year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'});

// A local calendar key, not a fixed UTC offset: Saturday 14:00 in Sao Paulo.
// Mission generation retains its existing independent weekly cycle.
export function crewEloWeek(date:Date){
  const parts=Object.fromEntries(weekClock.formatToParts(date).map(part=>[part.type,part.value]));
  const day=new Date(Date.UTC(Number(parts.year),Number(parts.month)-1,Number(parts.day)));
  const daysSinceSaturday=(day.getUTCDay()+1)%7;
  day.setUTCDate(day.getUTCDate()-daysSinceSaturday-(daysSinceSaturday===0&&Number(parts.hour)<14?7:0));
  return day.toISOString().slice(0,10);
}
