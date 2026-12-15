'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {randomInt}=require('node:crypto');
const layout=require('./dressrosa-colosseum-map-data.js');
const {indexedNavigation}=require('./server-navigation.cjs');
const engine=require('./kingdom-war-combat.cjs');
const battleFeedback=require('./world-battle.cjs');
const tactics=require('./coliseu-ai.cjs');
const {policy}=require('./coliseu-rules.js');
let arena;
function navigation(){
 if(arena)return arena;
 const context=vm.createContext({Math});
 vm.runInContext(fs.readFileSync(path.join(__dirname,'world-system.js'),'utf8'),context,{filename:'world-system.js',timeout:3000});
 arena=indexedNavigation(context.MareWorld.Navigation,layout.toNavigationMap(),layout.step,layout.actorRadius);
 return arena;
}
function spawn(nav,side){
 const center=layout.combatCenter;
 return {x:center.x+(side==='attack'?-280:280),y:center.y,direction:side==='attack'?'right':'left',moving:0};
}
function cleanInput(input){
 // Only authored combat inputs enter the simulation. Neither inventory potion
 // stocks nor client auto preferences can enable consumables or manual control.
 return structuredClone({id:input.id,name:input.name,classId:input.classId,factionId:input.factionId,level:input.level,
  stats:input.stats,baseStats:input.baseStats,fruitId:input.fruitId,build:input.build,haki:input.haki,
  preferences:{healThreshold:input.preferences?.healThreshold??.6,autoHealthPotion:false,autoManaPotion:false}});
}
function eventView(event,actorId,startedAt){
 const view={type:event.type,actorId,seq:event.seq};
 for(const key of ['amount','index','critical','continuous','kind','text','x','y','fruitId','key','duration','direction','source','category','damageType','skillKey','name','weaponStyle'])
  if(['number','string','boolean'].includes(typeof event[key]))view[key]=event[key];
 if(typeof event.id==='string')view.targetId=event.id;
 if(Number.isFinite(event.origin?.x)&&Number.isFinite(event.origin?.y))view.origin={x:event.origin.x,y:event.origin.y};
 if(Number.isFinite(event.at))view.atMs=event.at-startedAt;
 return view;
}
function simulate(challengerId,defenderId,inputs,options={}){
 if(challengerId===defenderId||!inputs[challengerId]||!inputs[defenderId])throw new TypeError('coliseu_invalid_fighters');
 const startedAt=options.startedAt??Date.now(),roll=options.rng??(()=>randomInt(0,4294967296)/4294967296),nav=navigation();
 if(!Number.isFinite(startedAt))throw new TypeError('coliseu_invalid_clock');
 const frozen=Object.fromEntries([challengerId,defenderId].map(id=>[id,cleanInput(inputs[id])]));
 const actors=engine.create([challengerId],[defenderId],startedAt,layout.id,frozen,{navigation:nav,spawn});
 const match={arena:layout.id,tick:startedAt,actors},frames=[],lastSeq={};
 const previous=new Map();
 function capture(){
  const events=[];
  const views=Object.values(actors).map(actor=>{
   const stats=engine.combatStats(actor,match.tick);
   for(const event of actor.battle.events??[])if(event.seq>(lastSeq[actor.id]??0))events.push(eventView(event,actor.id,startedAt));
   lastSeq[actor.id]=actor.battle.seq??0;
   const projected=options.project?.(actor,match.tick,startedAt,previous.get(actor.id));
   if(projected?.pose)previous.set(actor.id,{pose:projected.pose,poseFloor:actor.battle.peerPoseFloor??0});
   else previous.delete(actor.id);
   return {id:actor.id,hp:Math.max(0,actor.hp),maxHP:stats.maxHP,energy:Math.max(0,actor.energy),maxEnergy:stats.maxEnergy,
    hero:{x:actor.hero.x,y:actor.hero.y,direction:actor.hero.direction,moving:actor.hero.moving},
    fruitId:actor.fruitId??null,transformed:!!actor.battle.fruit?.transformed,...projected};
  });
  frames.push({atMs:match.tick-startedAt,actors:views,events});
 }
 capture();
 while(match.tick-startedAt<policy.durationMs&&actors[challengerId].hp>0&&actors[defenderId].hp>0){
  engine.step(match,Math.min(startedAt+policy.durationMs,match.tick+policy.frameMs),()=>Infinity,roll,
   {navigation:nav,position:tactics.position,afterStep:tactics.separate,controlEffect:tactics.controlEffect});
  if(match.tick>=startedAt+policy.durationMs||Object.values(actors).some(actor=>actor.hp<=0))
   for(const actor of Object.values(actors))battleFeedback.flushRecovery(actor.battle,match.tick,{force:true});
  capture();
 }
 const alive=Object.values(actors).filter(a=>a.hp>0),winnerId=alive.length===1?alive[0].id:null;
 return {mapId:layout.id,durationMs:match.tick-startedAt,challengerId,winnerId,
  result:winnerId===null?'draw':winnerId===challengerId?'win':'loss',frames};
}
module.exports={navigation,simulate};
