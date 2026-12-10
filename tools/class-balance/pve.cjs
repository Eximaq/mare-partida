'use strict';
// Measurements around the real authoritative battle and terrain modules.
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const E=require(path.join(root,'world-battle.cjs'));
const W=require(path.join(root,'world-catalog.cjs')).load();
const fixture=require('./fixtures.cjs');
function mulberry32(seed){return function(){let t=seed+=0x6D2B79F5;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};}
function run(classId,{seed=1,seconds=600,area='loguetown',potions=true,profile='default',fixtureOptions={},dt=.25}={}){
 if(!Number.isFinite(seconds)||seconds<=0||!Number.isFinite(dt)||dt<=0||dt>.25)throw new RangeError('Positive seconds and a step of at most 0.25 seconds are required');
 const rng=mulberry32(seed),patrol=mulberry32(seed^0xA87C31F9),oldRandom=Math.random;
 const fighter=fixture.fighter(classId,`pve-${classId}`,fixtureOptions);
 const nav=W.navigation(W.mapId(area)),hero={...nav.map.spawn,direction:'front'};
 let b;
 Math.random=patrol;
 try {b=E.create(area,fighter.stats,1000000,rng);} catch(error) {Math.random=oldRandom;throw error;}
 const start=1000000;
 if(fighter.haki)b.haki=structuredClone(fighter.haki);
 b.auto=true;b.autoSkills=true;
 const preferences={...fighter.preferences,autoHealthPotion:potions,autoManaPotion:potions,healthPotionPercent:40,manaPotionPercent:30};
 const initialStock=100000,stock={potions:initialStock,manaPotions:initialStock};
 let kills=0,xp=0,deaths=0,damageReceived=0,skills=[0,0],misses=0,basicAttempts=0,travelDistance=0,hpIntegrated=0,manaIntegrated=0,deadSeconds=0;
 let seq=0,seen=0,now=start,last={...hero};const firstAttack=new Map(),damageTimes=new Map(),killTimes=[],ttks=[],types={},spawnKills={},damageBySource={};
 try{
  for(let elapsed=0;elapsed<seconds-1e-8;){
   const step=Math.min(dt,seconds-elapsed);elapsed+=step;
   now=start+elapsed*1000;
   const result=E.step(b,{...fighter,hero,nav,now,dt:step,rng,preferences,...stock,manualPath:[],manualSpeed:fighter.stats.moveSpeed,manualStart:start});
   stock.potions-=result.potionsUsed;stock.manaPotions-=result.manaPotionsUsed;
   travelDistance+=Math.hypot(hero.x-last.x,hero.y-last.y);last={...hero};
   hpIntegrated+=b.hp/fighter.stats.maxHP*step;manaIntegrated+=b.energy/fighter.stats.maxEnergy*step;
   if(b.hp<=0)deadSeconds+=step;
   const events=b.events.filter(e=>e.seq>seq);
   if(events.length&&events[0].seq>seq+1)throw Error(`Dropped ${events[0].seq-seq-1} events; lower dt`);
   for(const ev of events){
    if(ev.type==='death')deaths++;
    if(ev.type==='hurt')damageReceived+=ev.amount||0;
    if(ev.type==='miss')misses++;
    if(ev.type==='attack')basicAttempts++;
    if(ev.type==='skill')skills[ev.index]++;
    if(ev.type==='damage'){
     damageBySource[ev.source||'other']=(damageBySource[ev.source||'other']||0)+ev.amount;
     damageTimes.set(ev.id,ev.at);
    }
    const skillOffense=ev.type==='skill'&&!['guard','heal','blessing'].includes(E.catalog.classes[classId].skills[ev.index]?.type);
    if(ev.id&&(ev.type==='attack'||skillOffense||ev.type==='damage')&&!firstAttack.has(ev.id))firstAttack.set(ev.id,ev.startedAt??ev.at??now);
    seq=ev.seq;seen++;
   }
   for(const k of result.kills){
    kills++;xp+=k.reward?.xp||0;types[k.monster.type]=(types[k.monster.type]||0)+1;spawnKills[k.monster.spawnId]=(spawnKills[k.monster.spawnId]||0)+1;
    const at=damageTimes.get(k.id);
    if(!Number.isFinite(at))throw Error('Kill is missing a timestamped damage event');
    killTimes.push((at-start)/1000);
    if(firstAttack.has(k.id))ttks.push((at-firstAttack.get(k.id))/1000);
    firstAttack.delete(k.id);damageTimes.delete(k.id);
   }
   for(const id of firstAttack.keys())if(!b.mobs.some(m=>m.id===id))firstAttack.delete(id);
  }
 }finally{Math.random=oldRandom;}
 const sum=a=>a.reduce((s,v)=>s+v,0),mean=a=>a.length?sum(a)/a.length:null;
 return {classId,name:E.catalog.classes[classId].name,level:fighter.level,equipmentLevel:fighter.equipment.weapon.level,gearSeed:fighter.metadata.gearSeed,seed,seconds,area,potions,profile,kills,xp,deaths,
  killsPerMinute:kills*60/seconds,xpPerMinute:xp*60/seconds,damage:b.metrics?.damage||0,dps:(b.metrics?.damage||0)/seconds,damageReceived,
  healthPotions:initialStock-stock.potions,manaPotions:initialStock-stock.manaPotions,meanHpPercent:hpIntegrated*100/seconds,meanManaPercent:manaIntegrated*100/seconds,
  endHpPercent:b.hp/fighter.stats.maxHP*100,endManaPercent:b.energy/fighter.stats.maxEnergy*100,deadSeconds,
  skills,basicAttempts,misses,travelDistance,combatTtk:mean(ttks),firstKill:killTimes[0]??null,killTypes:types,spawnKills,damageBySource,
  eventsCount:seen,final:{x:hero.x,y:hero.y,auto:b.auto,aliveMobs:b.mobs.filter(m=>m.alive).length},ttkCount:ttks.length};
}
module.exports={run,mulberry32};
