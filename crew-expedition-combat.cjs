'use strict';
const {randomInt}=require('node:crypto');
const E=require('./world-battle.cjs'),M=require('./crew-expedition-map.js');
const A=require('./akuma-system.js'),HP=require('./haki-progression.js');
const seaKing=require('./assets/monsters/sea-king/encounter.cjs');
const layout=M.layout,durationMs=layout.durationMs,waveEvery=7000,waveWarning=1200;
const rng=()=>randomInt(0,4294967296)/4294967296;
function context(s,now,dt=0){return {...s.fighter,hero:s.hero,nav:M.navigation(),now,dt,rng,
 manualPath:s.manualPath,manualStart:s.manualStart||0,
 potions:Math.max(0,(s.fighter.potions||0)-s.usedPotions),manaPotions:Math.max(0,(s.fighter.manaPotions||0)-s.usedManaPotions)};}
function create(fighter,now){
 if(!Number.isFinite(now)||!fighter?.stats||!E.catalog.classes[fighter.classId]||!(fighter.stats.maxHP>0))throw new TypeError('crew_expedition_fighter_invalid');
 const f=structuredClone(fighter),b=E.create(null,f.stats,now,rng);
 b.area=layout.id;b.auto=true;b.autoSkills=true;b.crewExpeditionVersion=1;b.haki=structuredClone(f.haki||{unlocked:false});
 const boss={id:'sea-king',type:'crew-sea-king',name:'Rei dos Mares',source:'crew-expedition',area:layout.id,
  x:layout.hitPoint.x,y:layout.hitPoint.y,anchorX:layout.hitPoint.x,anchorY:layout.hitPoint.y,
  level:50,hp:1000000,maxHP:1000000,attack:120,defense:30,magicDefense:30,evasion:0,accuracy:1,
  speed:0,reach:1000,aggro:2000,attackSec:7,attackClock:7,attackCount:0,alive:true,engaged:true,returning:false,
  moving:0,slow:0,bob:0,attackAnim:0,emberElapsed:0,emberFacing:'east',telegraph:null};
 b.mobs=[boss];b.targetId=boss.id;
 return {version:1,status:'active',startedAt:now,endsAt:now+durationMs,tick:now,damage:0,
  usedPotions:0,usedManaPotions:0,fighter:f,hero:{...layout.spawn,direction:'left',moving:0},battle:b,manualPath:[],wave:0,attack:null};
}
function command(s,input){
 if(!input||s.status!=='active')return;
 const b=s.battle,c=context(s,s.tick),before={x:s.hero.x,y:s.hero.y};
 if(input.type==='auto'){b.auto=input.enabled===true;if(b.auto){b.targetId='sea-king';s.manualPath=[];}else {b.pending=null;b.skillJob=null;}}
 else if(input.type==='target'){b.targetId='sea-king';b.auto=true;s.manualPath=[];}
 else if(input.type==='move'){
  if(!Number.isFinite(input.x)||!Number.isFinite(input.y))throw new TypeError('crew_expedition_point_invalid');
  b.auto=false;s.manualPath=M.navigation().path(s.hero,input);s.manualStart=s.tick;
 }else if(input.type==='skill'){if(input.index===0||input.index===1)E.skill(b,input.index,c);}
 else if(input.type==='fruit'){if(['1','2','3'].includes(input.key))E.fruitCast(b,input.key,{...c,point:layout.hitPoint});}
 else if(input.type==='haki'){E.hakiCast(b,c);}
 else if(input.type==='haki-toggle'){if(['armament','observation'].includes(input.branch))E.hakiToggle(b,input.branch);}
 else if(input.type==='transform'){E.fruitTransform(b,input.enabled===true,c);}
 else if(input.type==='potion'){
  const health=input.kind==='health',stock=health?c.potions:c.manaPotions;
  if(stock>0){const stats=E.combatStats(b,c),result=E.applyBattlePotion(b,health?'health':'mana',health?stats.maxHP:stats.maxEnergy,s.tick,health?stats.healingReceivedPercent||0:0,s.fighter.potionHealingBonus||0);
   if(!result.error){if(health)s.usedPotions++;else s.usedManaPotions++;}}
 }
 Object.assign(s.hero,M.nearest(s.hero));
 if(before.x!==s.hero.x||before.y!==s.hero.y)s.hero.moving=1;
}
function step(s,{now,dt,command:input}={}){
 if(!Number.isFinite(now)||!Number.isFinite(dt)||dt<0||now<s.tick)throw new RangeError('crew_expedition_clock_invalid');
 if(s.status!=='active')return s;
 E.upgradeBalance(s.battle);
 const stop=Math.min(now,s.endsAt),b=s.battle;
 while(s.tick<stop&&s.status==='active'){
  const milliseconds=Math.min(50,stop-s.tick),next=s.tick+milliseconds;
  const wave=Math.floor((next-s.startedAt)/waveEvery),impact=wave>s.wave;
  const elapsed=next-s.startedAt,until=waveEvery-elapsed%waveEvery;
  if(until<=waveWarning&&!s.attack){
   const dx=s.hero.x-layout.bossAnchor.x,dy=s.hero.y-layout.bossAnchor.y,scale=Math.min(1,5.8*layout.tile/Math.hypot(dx,dy));
   const point={x:layout.bossAnchor.x+dx*scale,y:layout.bossAnchor.y+dy*scale},plan=seaKing.plan(layout.bossAnchor,point);
   s.attack={id:wave+1,startedAt:next,impactAt:s.startedAt+(wave+1)*waveEvery,endAt:s.startedAt+(wave+1)*waveEvery+650,plan,point};
  }
  if(s.attack&&next>s.attack.endAt)s.attack=null;
  const result=E.step(b,{...context(s,next,milliseconds/1000),...(impact?{expeditionImpact:{id:wave}}:{})});
  s.usedPotions+=result.potionsUsed||0;s.usedManaPotions+=result.manaPotionsUsed||0;s.wave=wave;s.tick=next;
  const m=b.mobs[0];Object.assign(m,{x:layout.hitPoint.x,y:layout.hitPoint.y,hp:m.maxHP,alive:true,returning:false,speed:0,moving:0});
  Object.assign(s.hero,M.nearest(s.hero));s.damage=Math.max(0,Math.floor(b.metrics?.damage||0));
  if(b.hp<=0){s.status='defeated';b.auto=false;s.manualPath=[];}
 }
 if(s.status==='active'&&s.tick>=s.endsAt){s.status='completed';b.auto=false;s.hero.moving=0;s.manualPath=[];}
 command(s,input);return s;
}
function snapshot(s,now=s.tick){
 const b=s.battle,stats=E.combatStats(b,context(s,s.tick)),f=s.fighter;
 const e=b.events.findLast(e=>['attack','skill','fruitPose'].includes(e.type)&&e.startedAt<=s.tick&&s.tick<e.startedAt+e.duration*1000);
 const pose=e?{startedAt:e.startedAt,duration:e.duration,direction:e.direction,progress:Math.min(1,(s.tick-e.startedAt)/(e.duration*1000)),weaponless:e.type==='fruitPose',...(e.index==null?{}:{skillIndex:e.index})}:null;
 const identity=f.identity||{};
 return {status:s.status,startedAt:s.startedAt,endsAt:s.endsAt,serverNow:now,elapsedMs:Math.min(durationMs,s.tick-s.startedAt),remainingMs:s.status==='active'?Math.max(0,s.endsAt-now):0,durationMs,damage:s.damage,
  player:{...identity,id:f.id,name:f.name||identity.name||'Desafiante',classId:f.classId,factionId:f.factionId,level:f.level,hero:{...s.hero},hp:Math.max(0,b.hp),maxHP:stats.maxHP,energy:b.energy,maxEnergy:stats.maxEnergy,pose,
   auto:!!b.auto,cooldowns:b.cooldowns.slice(),skills:E.catalog.classes[f.classId].skills.map(({name,cost})=>({name,cost})),
   canTransform:A.isZoan(A.byId(f.fruitId)),hakiUnlocked:!!b.haki?.unlocked,
   hakiBranches:['armament','observation','conqueror'].filter(branch=>HP.learned(E.hakiGame(b),branch)),hakiActive:b.hakiRuntime.active,
   fruitSkills:A.activeSkills(f.fruitId).map(({name},index)=>({key:String(index+1),name})),
   fruitId:f.fruitId||null,transformed:!!b.fruit?.transformed,potionReadyAt:b.potionReadyAt||0,potions:Math.max(0,(f.potions||0)-s.usedPotions),manaPotions:Math.max(0,(f.manaPotions||0)-s.usedManaPotions)},
  boss:{id:'sea-king',name:'Rei dos Mares',immortal:true,anchor:layout.bossAnchor,hitPoint:layout.hitPoint,attack:s.attack},
  events:b.events.filter(e=>['damage','attack','skill','projectile','hurt','miss','dodge','fruit','fruitPose','potion'].includes(e.type)).map(e=>{const v={seq:e.seq,type:e.type};for(const k of ['id','at','amount','duration','startedAt','direction','source','critical','kind','index','x','y','key','fruitId'])if(['number','string','boolean'].includes(typeof e[k]))v[k]=e[k];return v;})};
}
module.exports={create,step,snapshot,layout,navigation:M.navigation,durationMs};
