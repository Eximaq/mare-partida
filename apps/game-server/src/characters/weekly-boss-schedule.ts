export const weeklyBossTimezone='America/Sao_Paulo';
export type WeeklyBossId='akainu'|'aokiji'|'kizaru';
const calendar=Object.freeze([
 {bossId:'akainu',weekday:0},
 {bossId:'aokiji',weekday:2},
 {bossId:'kizaru',weekday:4},
] as const);
const DAY=86400000,HOUR=3600000;
const formatter=new Intl.DateTimeFormat('en-CA',{
 timeZone:weeklyBossTimezone,year:'numeric',month:'2-digit',day:'2-digit',
 hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23',
});
function localWall(at:number){
 const parts=Object.fromEntries(formatter.formatToParts(at).filter(part=>part.type!=='literal').map(part=>[part.type,Number(part.value)]));
 return Date.UTC(parts.year!,parts.month!-1,parts.day!,parts.hour!,parts.minute!,parts.second!);
}
function fromWall(wall:number){
 let at=wall;
 for(let i=0;i<3;i++)at+=wall-localWall(at);
 return at;
}
/** Last and next scheduled starts in the game timezone, never the host timezone. */
export function weeklyBossSchedule(now:number){
 if(!Number.isFinite(now)||!Number.isFinite(new Date(now).getTime()))throw new TypeError('weekly_boss_clock_invalid');
 const local=new Date(localWall(now));
 const today=Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),local.getUTCDate());
 return calendar.map(({bossId,weekday})=>{
  let day=today-((local.getUTCDay()-weekday+7)%7)*DAY;
  if(fromWall(day+21*HOUR)>now)day-=7*DAY;
  return {bossId,weekday,hour:21 as const,startsAt:fromWall(day+21*HOUR),
   nextStartsAt:fromWall(day+7*DAY+21*HOUR),
   occurrenceKey:`weekly:${bossId}:${new Date(day).toISOString().slice(0,10)}`};
 });
}
export function publicWeeklyBossSchedule(now:number,profiles:Record<string,any>){
 return {timezone:weeklyBossTimezone,entries:weeklyBossSchedule(now).map(entry=>{
  const config=profiles[entry.bossId];
  const duration=Number.isInteger(config?.durationMinutes)&&config.durationMinutes>=1&&config.durationMinutes<=180?config.durationMinutes:null;
  return {bossId:entry.bossId,weekday:entry.weekday,hour:entry.hour,
   configured:config?.balanceApproved===true&&duration!==null,durationMinutes:duration,
   nextStartsAt:new Date(entry.nextStartsAt).toISOString()};
 })};
}
