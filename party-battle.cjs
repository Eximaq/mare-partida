'use strict';
const {randomUUID}=require('node:crypto'),E=require('./world-battle.cjs'),P=require('./party-rules.cjs'),behavior=require('./monster-behavior.js');
const Policy=require('./combat-action-policy.js'),fruits=require('./fruit-runtime.cjs'),talents=require('./talent-runtime.cjs');
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const live=m=>m?.alive&&m.hp>0&&!m.returning&&!m.isUntargetable;
const role=a=>['tank','mage','support','dps'].includes(a.role)?a.role:'dps';
const available=(a,m,now)=>live(m)&&!(a.b.unreachableUntil?.[m.id]>now);
const mayRetarget=(a,now)=>a.b.auto&&a.b.hp>0&&!a.manualPath?.length&&!a.b.pending&&!a.b.skillJob&&
 !(a.b.actionLockUntil>now)&&!a.b.fruit?.job&&!a.b.fruit?.effects.action&&!a.b.fruit?.effects.dash&&
 !a.b.fruit?.effects.jikiCharge&&!a.b.fruit?.effects.genie&&!(a.hero.talentControl?.remaining>0);

function coordinateTargets(room,actors,now){
 const living=actors.filter(a=>a.b.hp>0),mobs=room.mobs.filter(live),leader=living.find(a=>a.id===room.leaderId)||living[0];
 if(!leader)return;
 const policy=room.targetPolicy||'varied',nearest=(a,b)=>distance(leader.hero,a)-distance(leader.hero,b)||a.id.localeCompare(b.id);
 const selected=mobs.find(m=>m.id===leader.b.targetId&&available(leader,m,now));
 const common=policy==='lowest_hp'?mobs.slice().sort((a,b)=>a.hp-b.hp||nearest(a,b))[0]:selected||mobs.slice().sort(nearest)[0];
 const assigned=new Map(),clusters=new Map();
 const cluster=m=>{if(!clusters.has(m.id))clusters.set(m.id,mobs.filter(other=>(m.x-other.x)**2+(m.y-other.y)**2<=125**2).length);return clusters.get(m.id);};
 for(const a of living)if(!mayRetarget(a,now)&&live(mobs.find(m=>m.id===a.b.targetId)))assigned.set(a.b.targetId,(assigned.get(a.b.targetId)||0)+1);
 // Tanks choose first among free targets, so a threatened teammate has a
 // front-line interceptor; the captain's explicit focus still wins in "same".
 const automatic=living.filter(a=>mayRetarget(a,now)).sort((a,b)=>(role(a)==='tank'?0:1)-(role(b)==='tank'?0:1)||
  (a.id===room.leaderId?0:1)-(b.id===room.leaderId?0:1)||a.id.localeCompare(b.id));
 for(const a of automatic){
  let next;
  if(policy==='same'||policy==='lowest_hp')next=available(a,common,now)?common:null;
  else{
   const threatensAlly=m=>m.partyTargetId&&m.partyTargetId!==a.id&&living.some(other=>other.id===m.partyTargetId)?1:0;
   next=mobs.filter(m=>available(a,m,now)).sort((m,n)=>(assigned.get(m.id)||0)-(assigned.get(n.id)||0)||
    (role(a)==='tank'?threatensAlly(n)-threatensAlly(m):role(a)==='mage'?cluster(n)-cluster(m):0)||
    (m.id===a.b.targetId?0:1)-(n.id===a.b.targetId?0:1)||distance(a.hero,m)-distance(a.hero,n)||m.id.localeCompare(n.id))[0];
  }
  const id=next?.id??null;if(id!==a.b.targetId){a.b.targetId=id;a.b.autoRoute=null;}
  if(id)assigned.set(id,(assigned.get(id)||0)+1);
 }
}

function supportPlan(actor,actors,{nav,now}){
 if(role(actor)!=='support'||!actor.b.auto||actor.b.hp<=0||!actor.b.autoSkills)return null;
 const stats=E.combatStats(actor.b,actor),f=fruits.state(actor.b,actor),heals=[];
 if(!f.transformed)for(const [index,s]of E.catalog.classes[actor.classId].skills.entries())if(s.type==='heal'){
  const free=talents.U.selected(talents.game(actor.b,actor))==='archmage';
  heals.push({range:180,ready:actor.b.cooldowns[index]<=0&&actor.b.energy>=(free?0:s.cost*(1-(stats.energyEfficiency||0)))});
 }
 const advanced=fruits.decode(f.advanced),time=now/1000;
 for(const s of fruits.A.activeSkills(f.id)){
  const meta=Policy.fruitMeta(f.id,s.key);if(!['heal','healCleanse'].includes(meta.kind)||meta.selfOnly)continue;
  const skill=fruits.R.has(f.id)?fruits.R.skill(f.id,s.key,advanced,time):s;
  const cd=fruits.R.has(f.id)?fruits.R.cooldownKey(f.id,s.key,advanced,time):fruits.A.cooldownKey(f.id,s.key);
  heals.push({range:meta.healRange||180,ready:(f.cooldowns[cd]||0)<=now&&actor.b.energy>=(skill?.cost||0)});
 }
 const injured=actors.filter(a=>a.id!==actor.id&&a.b.hp>0).map(a=>({actor:a,maxHP:E.combatStats(a.b,a).maxHP}))
  .filter(a=>a.actor.b.hp<a.maxHP*.85).sort((a,b)=>a.actor.b.hp/a.maxHP-b.actor.b.hp/b.maxHP||a.actor.id.localeCompare(b.actor.id));
 const ally=injured[0]?.actor;if(!ally)return null;
 const ready=heals.filter(h=>h.ready),range=Math.max(...(ready.length?ready:heals).map(h=>h.range),180);
 if(distance(actor.hero,ally.hero)<=range-20&&nav.projectileClear(actor.hero,ally.hero))return null;
 if(!nav.path(actor.hero,ally.hero).length)return null;
 return {goal:ally.hero,ready:ready.length>0};
}

function tactics(actor,actors,context){
 const assignedRole=role(actor),aid=supportPlan(actor,actors,context);
 return {
  managedTargets:true,supportGoal:aid?.goal,holdDamage:aid?.ready===true,
  approachDistance:(stats,m)=>assignedRole==='tank'?Math.min(stats.range-8,Math.max(18,(m.reach||40)*.6)):stats.range-8,
  kiteDistance:(stats,m,normal)=>assignedRole==='tank'?0:assignedRole==='mage'&&stats.range>96?stats.range*.75:
   assignedRole==='support'&&stats.range>96?stats.range*.65:normal,
  skills(choices,candidates,state){
   if(aid?.ready&&state.hp>=state.maxHP*.35)return choices.filter(s=>['heal','healCleanse','protection'].includes(s.meta.kind));
   if(assignedRole==='tank'){
    const ownThreat=state.enemies.some(m=>live(m)&&m.partyTargetId===actor.id&&distance(actor.hero,m)<=384&&state.clear(actor.hero,m));
    const range=E.combatStats(actor.b,actor).range;
    const allyThreat=state.enemies.some(m=>live(m)&&m.partyTargetId&&m.partyTargetId!==actor.id&&distance(actor.hero,m)<=range+125&&state.clear(actor.hero,m));
    if(ownThreat&&!state.controlled)for(const s of candidates)if(s.ready&&s.meta.kind==='protection'&&!state.active?.[s.meta.active]&&!choices.some(old=>old.source===s.source&&old.index===s.index&&old.key===s.key))choices.push(s);
    const priority=s=>s.meta.kind==='heal'||s.meta.kind==='healCleanse'?0:
     allyThreat&&s.source==='class'&&E.catalog.classes[actor.classId].skills[s.index].type==='taunt'?1:
     ownThreat&&s.meta.kind==='protection'?2:3;
    return choices.sort((a,b)=>priority(a)-priority(b));
   }
   if(assignedRole==='mage'){
    const priority=s=>['heal','healCleanse','protection','food'].includes(s.meta.kind)?0:
     s.meta.kind==='damage'&&s.meta.shape?1:s.meta.kind==='damage'?2:3;
    return choices.sort((a,b)=>priority(a)-priority(b));
   }
   return choices;
  }
 };
}
function reconcile(room,actors,{nav,now,rng}){
 if(room.kind!=='hunt')return;
 const base=E.create(room.area,{maxHP:1,maxEnergy:1},now,rng).mobs,desired=P.population(base.length,actors.length);
 room.respawns??={};room.nextSlot??=0;
 // Retire only idle extras; combatants and pending impacts are never erased.
 for(const m of room.mobs.slice().reverse())if(room.mobs.filter(m=>m.alive||room.respawns[m.spawnId]>now).length>desired&&m.partyExtra&&!m.engaged&&!m.returning&&!m.dungeonAttack&&!m.telegraph&&!actors.some(a=>a.b.targetId===m.id||a.b.pending?.targetId===m.id))room.mobs.splice(room.mobs.indexOf(m),1);
 let budget=2;
 const safe=p=>nav.walkable(p.x,p.y)&&actors.every(a=>distance(p,a.hero)>=64)&&room.mobs.filter(m=>m.alive).every(m=>distance(p,m)>=44);
 for(const template of base){if(!budget)break;const old=room.mobs.find(m=>m.spawnId===template.spawnId);if(old?.alive||room.respawns[template.spawnId]>now||!safe(template))continue;if(old)room.mobs.splice(room.mobs.indexOf(old),1);room.mobs.push(template);budget--;}
 for(const old of room.mobs.filter(m=>!m.alive&&m.partyExtra&&room.respawns[m.spawnId]<=now)){if(!budget)break;const p={x:old.anchorX,y:old.anchorY};if(!safe(p))continue;Object.assign(old,{...structuredClone(base[room.nextSlot++%base.length]),...p,anchorX:p.x,anchorY:p.y,id:randomUUID(),spawnId:old.spawnId,partyExtra:true});budget--;}
 while(budget>0&&room.mobs.length<desired&&base.length){let added=false;for(let n=0;n<base.length*12&&!added;n++){const template=base[(room.nextSlot+n)%base.length],angle=(n%12)*Math.PI/6,goal={x:template.anchorX+Math.cos(angle)*96,y:template.anchorY+Math.sin(angle)*96};if(!safe(goal)||!nav.projectileClear(template,goal))continue;room.mobs.push({...structuredClone(template),...goal,anchorX:goal.x,anchorY:goal.y,id:randomUUID(),spawnId:'party:'+room.id+':'+room.nextSlot++,partyExtra:true});added=true;budget--;}if(!added)break;}
 if(actors.length&&room.hunts){
  const generated={area:room.area,hunts:room.hunts,mobs:room.mobs.slice()};
  for(const a of actors)E.populate(generated,now,rng,a.hero);
  for(const m of generated.mobs)if(m.type==='boss'&&m.alive&&!room.mobs.some(old=>old.spawnId===m.spawnId&&old.alive)&&!(room.respawns[m.spawnId]>now)&&safe(m)){room.mobs=room.mobs.filter(old=>old.spawnId!==m.spawnId);room.mobs.push(m);}
 }
 room.density=1+actors.length*.2;
}
function step(room,actors,{nav,now,dt,rng,populate=true}){
 if(!Number.isFinite(dt)||dt<0||dt>1)throw new RangeError('Invalid party step');
 const active=actors.filter(a=>a.connected),results=active.map(a=>({id:a.id,kills:[],potionsUsed:0,manaPotionsUsed:0,talentSteals:[]}));
 if(populate)reconcile(room,active,{nav,now,rng});
 let left=dt,clock=now-dt*1000;
 while(left>1e-9){const slice=Math.min(.05,left);left-=slice;clock+=slice*1000;
  coordinateTargets(room,active,clock);
  const owners=new Map();
  for(const m of room.mobs.filter(m=>m.alive)){
   const eligible=id=>active.find(a=>a.id===id&&a.b.hp>0);
   const taunter=m.partyTaunt?.until>clock&&eligible(m.partyTaunt.targetId);
   if(taunter){owners.set(m.id,taunter.id);continue;}
   if(m.partyTaunt){m.partyTargetId=m.partyTaunt.priorId??m.partyTargetId;delete m.partyTaunt;}
   const focus=eligible(m.partyTargetId);
   if(focus){owners.set(m.id,focus.id);continue;}
   if(m.engaged)behavior.disengage(m);
   if(room.kind==='dungeon'){
    const next=active.filter(a=>a.b.hp>0).sort((a,b)=>distance(a.hero,m)-distance(b.hero,m)||a.id.localeCompare(b.id))[0];
    if(next){m.partyTargetId=next.id;owners.set(m.id,next.id);}
   }
  }
  const patrolOwner=room.kind==='hunt'?active[0]:null;
  for(const [i,a] of active.entries()){
   a.b.mobs=room.mobs;const result=E.step(a.b,{...a,nav,hero:a.hero,now:clock,dt:slice,rng,partyTactics:tactics(a,active,{nav,now:clock}),potions:Math.max(0,(a.potions||0)-results[i].potionsUsed+(a.supply?.health||0)),manaPotions:Math.max(0,(a.manaPotions||0)-results[i].manaPotionsUsed+(a.supply?.mana||0)),allies:active.filter(other=>other.id!==a.id&&other.b.hp>0).map(other=>({...other,stats:E.combatStats(other.b,other)})),shared:{actorId:a.id,owns:m=>owners.get(m.id)===a.id,patrol:m=>a===patrolOwner&&!m.engaged&&!owners.has(m.id)}});
   results[i].kills.push(...result.kills);results[i].potionsUsed+=result.potionsUsed;results[i].manaPotionsUsed+=result.manaPotionsUsed;results[i].talentSteals.push(...result.talentSteals);
   for(const k of result.kills){k.killerId=a.id;if(room.kind==='hunt'){room.respawns??={};room.respawns[k.monster.spawnId]=clock+behavior.RESPAWN_MS;room.hunts=E.hunt.recordKill({hunts:room.hunts},room.area,k.monster.type,clock).state.hunts;room.hunts.areas[room.area].respawns[k.monster.spawnId]=clock+behavior.RESPAWN_MS;}}
  }
 }
 return results;
}
module.exports={step,reconcile,coordinateTargets,tactics};
