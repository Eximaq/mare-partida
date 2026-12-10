'use strict';
// Manual two-player adapter. World-battle owns the authored damage, poses and
// projectile timing, including the same PvP damage scale as ranked Coliseu.
const E=require('./world-battle.cjs');
const C=require('./coliseu-combat.cjs');
const effects=require('./god-valley-war-combat.cjs');
const H=require('./haki-system.js');
const Policy=require('./combat-action-policy.js');
const R=require('./fruit-runtime.cjs').R;
const layout=require('./dressrosa-colosseum-map-data.js');
const {randomInt}=require('node:crypto');
const stepMs=50,random=()=>randomInt(0,0x100000000)/0x100000000;
const positive=n=>Number.isFinite(n)?Math.max(0,n):0;
const targetTimers=new Set(['talentWear','talentControl','talentSlow']);
const effectNames=/^(?:rank[A-Z]|mato|hasMatoMark$|hakiDebuff$|kobuDebuff|partyTaunt$|talent(?:Control|Poison|Slow|Wear)$|clonePoison$|ultimateBurn$|assassinMarks$|empRemaining$|slow$|stunRemaining$|doro|awa|choki|noro|doru|betaRoot|bisonStun|ryuStun|zoan|wolfBleed$|hanaStun|petrifiedUntil$|(?:stun|frozen|root)Until$|is(?:Rooted|Stunned|Frozen|Immobilized)$|debuffs$|(?:poison|bleed|bleeding|stun|freeze|frozen|root)$)/;

function create(challengerId,opponentId,now,inputs,rules){
 if(!challengerId||!opponentId||challengerId===opponentId||!Number.isFinite(now)||
  typeof rules?.allowPotions!=='boolean'||typeof rules?.allowAkuma!=='boolean')throw new TypeError('duel_invalid_fighters');
 const match={arena:layout.id,tick:now,rules:{allowPotions:rules.allowPotions,allowAkuma:rules.allowAkuma},actors:{}};
 for(const [index,id] of [challengerId,opponentId].entries()){
  const input=inputs[id];
  if(!input?.stats||!E.catalog.classes[input.classId]||!Number.isFinite(input.stats.maxHP)||input.stats.maxHP<=0||
   !Number.isFinite(input.stats.maxEnergy)||input.stats.maxEnergy<0)throw new TypeError('duel_invalid_fighters');
  const battle=E.create(null,input.stats,now);
  battle.area=layout.id;battle.auto=false;battle.autoSkills=false;
  if(input.haki)battle.haki=structuredClone(input.haki);
  const hero={x:layout.combatCenter.x+(index?280:-280),y:layout.combatCenter.y,direction:index?'left':'right',moving:0};
  if(!C.navigation().walkable(hero.x,hero.y))throw new Error('duel_spawn_blocked');
  const actor={...structuredClone(input),id,hero,battle,control:{},manualPath:[],consumedPotions:{health:0,energy:0}};
  if(!rules.allowAkuma)actor.fruitId=null;
  // Initialization applies owned passives, but transformation remains an intent.
  E.combatStats(battle,{...actor,now});battle.fruit.transformed=false;
  const stats=E.combatStats(battle,{...actor,now});
  battle.hp=actor.hp=stats.maxHP;battle.energy=actor.energy=stats.maxEnergy;
  match.actors[id]=actor;
 }
 return match;
}

function synchronizeControl(actor){
 for(const key of Object.keys(actor.hero))if(effectNames.test(key)&&!Object.hasOwn(actor.control,key))delete actor.hero[key];
 for(const [key,value] of Object.entries(actor.control))if(effectNames.test(key))actor.hero[key]=structuredClone(value);
}
function controlled(actor,now){
 const h=actor.hero,t=now/1000;
 return h.talentControl?.remaining>0||h.stunRemaining>0||h.rankAStunUntil>t||h.petrifiedUntil>t||h.rankSFreezeUntil>t||
  h.bisonStunUntil>t||h.ryuStunUntil>t||(h.hanaStunFrom<=t&&h.hanaStunUntil>t)||
  h.stunUntil>now||h.frozenUntil>now||h.isStunned||h.isFrozen;
}
function immobilized(actor,now){
 const h=actor.hero;
 return controlled(actor,now)||R.dragged(h,now/1000)||h.doruRootUntil>now/1000||h.betaRootUntil>now/1000||h.rootUntil>now||h.isRooted||h.isImmobilized;
}
const attackBlocked=(actor,now)=>R.attackBlocked(actor.hero,now/1000)||R.dragged(actor.hero,now/1000);
function enforceRules(match,actor){
 const b=actor.battle;b.auto=false;b.autoSkills=false;b.autoRoute=null;
 if(!match.rules.allowAkuma&&actor.fruitId){actor.fruitId=null;E.resetFruit(b);}
}
function view(actor,now){
 const stats=E.combatStats(actor.battle,{...actor,now});
 return {...actor.hero,...actor.control,id:actor.id,alive:actor.battle.hp>0,hp:actor.battle.hp,maxHP:stats.maxHP,
  defense:stats.defense,magicDefense:stats.magicDefense,evasion:stats.evasion,accuracy:stats.accuracy,
  source:'duel',hasHaki:actor.battle.hakiRuntime?.active==='armament',akumaFruitId:actor.fruitId??null,
  type:['gunner','strategist','healer','cyborg'].includes(actor.classId)?'spirit':'fighter',reach:stats.range};
}
function targets(match,id,now){
 if(!match.actors?.[id])return [];
 return Object.values(match.actors).filter(a=>a.id!==id&&a.battle.hp>0).map(a=>view(a,now));
}
function context(match,id,now){
 const actor=match.actors?.[id];if(!actor)return null;
 enforceRules(match,actor);synchronizeControl(actor);
 const stats=E.combatStats(actor.battle,{...actor,now}),used=actor.consumedPotions;
 actor.battle.mobs=targets(match,id,now);
 return {...actor,stats,nav:C.navigation(),now,allies:[],rng:random,
  manualPath:immobilized(actor,now)?[]:actor.manualPath,
  preferences:match.rules.allowPotions?actor.preferences:{...actor.preferences,autoHealthPotion:false,autoManaPotion:false},
  potions:match.rules.allowPotions?Math.max(0,positive(actor.potions)-used.health):0,
  manaPotions:match.rules.allowPotions?Math.max(0,positive(actor.manaPotions)-used.energy):0,
  shared:{actorId:id,owns:()=>false}};
}

function act(match,id,command,now){
 const actor=match.actors?.[id];
 if(!actor||actor.battle.hp<=0||(match.phase&&match.phase!=='active')||now<match.startsAt||now>=match.endsAt)return {error:'duel_not_active'};
 const action=command.action,payload=command.payload||{},b=actor.battle;
 if(action==='battle.auto'&&payload.enabled)return {error:'duel_auto_forbidden'};
 if(action.startsWith('fruit.')&&!match.rules.allowAkuma)return {error:'duel_akuma_forbidden'};
 const c=context(match,id,now),before=structuredClone(b.mobs),priorHero=structuredClone(actor.hero);
 let error;
 const isAttack=action==='duel.attack'||action==='duel.execute'&&payload.op==='attack';
 const cleanse=action==='fruit.cast'&&Policy.cleansesControl(actor.fruitId,String(payload.key));
 if(controlled(actor,now)&&!cleanse&&!['battle.target','battle.auto','world.stop'].includes(action))error='battle_controlled';
 else if((isAttack||['battle.skill','fruit.cast','haki.cast'].includes(action))&&attackBlocked(actor,now)&&!cleanse)error='battle_controlled';
 else if(isAttack){
  const targetId=payload.targetId??b.targetId;
  if(!b.mobs.some(m=>m.id===targetId&&m.alive))error='battle_target_missing';
  else {b.targetId=targetId;if(!E.attack(b,c))error='battle_attack_unavailable';else actor.manualPath=[];}
 }else if(action==='battle.target'){
  if(payload.targetId&&!b.mobs.some(m=>m.id===payload.targetId&&m.alive))error='battle_target_missing';
  else b.targetId=payload.targetId??null;
 }else if(action==='battle.auto')b.auto=false;
 else if(action==='battle.skill'){if(!E.skill(b,payload.index,c))error='battle_skill_unavailable';}
 else if(action==='fruit.cast'){if(!E.fruitCast(b,payload.key,{...c,point:payload.point}))error='fruit_cast_unavailable';}
 else if(action==='fruit.transform'){
  if(b.pending||b.skillJob||(b.actionLockUntil||0)>now||!E.fruitTransform(b,payload.enabled,c))error='fruit_transform_unavailable';
 }else if(action==='fruit.move'){
  const genie=b.fruit?.effects?.genie;
  if(!genie||genie.hp<=0||genie.until<=now/1000||actor.fruitId!=='akuma_hoya_hoya'||!c.nav.walkable(payload.x,payload.y))error='fruit_move_unavailable';
  else {const route=c.nav.path(genie,payload);if(!route.length&&Math.hypot(genie.x-payload.x,genie.y-payload.y)>1)error='fruit_move_unavailable';else genie.path=route;}
 }else if(action==='haki.toggle'){if(!E.hakiToggle(b,payload.branch).ok)error='haki_toggle_unavailable';}
 else if(action==='haki.cast'){
  if(!E.hakiCast(b,c).ok)error='haki_cast_unavailable';
  else b.hakiRuntime.kingOrigin={x:actor.hero.x,y:actor.hero.y,radius:H.progression.effects(E.hakiGame(b),'conqueror').radius};
 }else if(action==='world.move'){
  if(immobilized(actor,now)||!c.nav.walkable(payload.x,payload.y))error='world_destination_blocked';
  else {const route=c.nav.path(actor.hero,payload);if(!route.length&&Math.hypot(actor.hero.x-payload.x,actor.hero.y-payload.y)>1)error='world_destination_blocked';
   else {actor.manualPath=route;actor.manualStart=now;}}
 }else if(action==='world.stop'){actor.manualPath=[];actor.hero.moving=0;}
 else error='duel_action_unavailable';
 effects.persistTargetEffects(match,b.mobs,before,now,id);
 effects.persistTargetEffects(match,[{...actor.hero,id}],[{...priorHero,id}],now,id);
 b.mobs=[];actor.hp=b.hp;actor.energy=b.energy;enforceRules(match,actor);
 return error?{error}:{ok:true};
}

function step(match,end,disconnectAt=()=>Infinity,roll=random){
 if(!Number.isFinite(end)||!Number.isFinite(match.tick)||end<match.tick)throw new RangeError('duel_invalid_clock');
 if(end-match.tick>5000)throw new Error('duel_simulation_delayed');
 const nav=C.navigation(),actors=Object.values(match.actors),until=Math.min(end,match.endsAt??Infinity);
 for(const a of actors){enforceRules(match,a);if(a.battle.rulesHash!==E.rulesHash)E.upgradeBalance(a.battle);}
 while(match.tick<until){
  // Commands catch the shared room up before applying their intent. Consume
  // the final partial tick too, so its time cannot shorten a new wind-up.
  const elapsed=Math.min(stepMs,until-match.tick),dt=elapsed/1000,now=match.tick+=elapsed;
  if(now<(match.startsAt??0))continue;
  for(const a of actors){
   if(disconnectAt(a.id)<=now){a.hp=0;a.battle.hp=0;a.manualPath=[];}
   a.hero.moving=0;
   for(const key of ['slow','hakiDebuff','empRemaining','stunRemaining'])if(a.control[key]>0)a.control[key]=Math.max(0,a.control[key]-dt);
   for(const key of targetTimers)if(a.control[key]?.remaining>0)a.control[key].remaining=Math.max(0,a.control[key].remaining-dt);
   synchronizeControl(a);
  }
  if(actors.some(a=>a.battle.hp<=0))break;
  const views=new Map(actors.map(a=>[a.id,view(a,now)])),impacts=new Map(),pushes=new Map();
  const hooks=(a,queue)=>({
   respawnSeconds:86400,
   talentTargets:enemies=>enemies.map(m=>new Proxy(m,{get(target,key){return targetTimers.has(key)?undefined:Reflect.get(target,key);}})),
   received(){},
   hit(target,amount,slow,physical,meta){
    if(!match.actors[target?.id]||target.id===a.id||match.actors[target.id].battle.hp<=0||!Number.isFinite(amount)||amount<=0)return 0;
    if(slow>0)target.slow=Math.max(positive(target.slow),slow);
    if(!queue.has(target.id))queue.set(target.id,[]);
    queue.get(target.id).push({amount,source:structuredClone(views.get(a.id)),physical:physical??views.get(a.id).type!=='spirit',lifesteal:positive(meta?.lifesteal)});
    return Math.min(amount,match.actors[target.id].battle.hp);
   }
  });
  for(const a of actors){
   const b=a.battle,c=context(match,a.id,now),priorHero=structuredClone(a.hero);
   b.mobs=actors.filter(other=>other.id!==a.id).map(other=>structuredClone(views.get(other.id)));
   const before=structuredClone(b.mobs);
   if(controlled(a,now)||attackBlocked(a,now)){
    const fruitJob=b.fruit?.job&&!Policy.cleansesControl(a.fruitId,String(b.fruit.job.key));
    if(b.pending||b.skillJob||fruitJob)b.peerPoseFloor=b.seq;
    b.pending=null;b.skillJob=null;
    if(fruitJob){b.fruit.job=null;b.fruit.castVisual=null;}
   }
   const h=a.hero,moveFactor=R.slowFactor(h,now/1000)*(h.zoanSlowUntil>now/1000?.7:1)*
    (h.slow>0?.55:1)*(h.talentSlow?.remaining>0?Math.max(0,1-h.talentSlow.percent):1);
   if(moveFactor<1){
    c.stats={...c.stats,moveSpeed:c.stats.moveSpeed*moveFactor};
    if(c.baseStats)c.baseStats={...c.baseStats,moveSpeed:c.baseStats.moveSpeed*moveFactor};
   }
   const result=E.step(b,{...c,dt,rng:roll,pvp:hooks(a,impacts)});
   a.consumedPotions.health+=result.potionsUsed||0;a.consumedPotions.energy+=result.manaPotionsUsed||0;
   effects.persistTargetEffects(match,[{...a.hero,id:a.id}],[{...priorHero,id:a.id}],now,a.id);
   for(const m of b.mobs){
    const prior=views.get(m.id);
    if(m.x!==prior.x||m.y!==prior.y)pushes.set(m.id,{x:m.x-prior.x,y:m.y-prior.y});
   }
   effects.persistTargetEffects(match,b.mobs,before,now,a.id);
   const dx=a.hero.x-priorHero.x,dy=a.hero.y-priorHero.y;
   if(Math.hypot(dx,dy)>.01){
    a.hero.moving=1;
    if(!b.pending&&!b.skillJob&&!b.fruit?.job&&!b.fruit?.effects.action&&!b.fruit?.effects.dash)
     a.hero.direction=Math.abs(dx)>Math.abs(dy)?dx<0?'left':'right':dy<0?'back':'front';
   }
  }
  // Defenses and reflections reuse the same bounded incoming path as Coliseu.
  let queue=impacts;
  for(let pass=0;pass<2&&queue.size;pass++){
   const counters=new Map();
   for(const a of actors)for(const impact of queue.get(a.id)||[]){
    if(a.battle.hp<=0)break;
    const pvp=hooks(a,counters);
    pvp.received=(source,amount)=>{
     const attacker=match.actors[source?.id];
     if(attacker?.battle.hp>0&&impact.lifesteal>0)attacker.battle.hp=Math.min(views.get(attacker.id).maxHP,attacker.battle.hp+positive(amount)*impact.lifesteal);
    };
    if(pass)pvp.hit=()=>0;
    pvp.impacts=[impact];
    const before=structuredClone(a.battle.mobs),sourceBefore=structuredClone(impact.source);
    E.step(a.battle,{...a,dt:0,now,nav,rng:roll,shared:{actorId:a.id,owns:()=>false},pvp});
    effects.persistTargetEffects(match,a.battle.mobs,before,now,a.id);
    // Reflections can break freeze or consume marks on the incoming attacker.
    // That source proxy is distinct from b.mobs and must also reach its owner.
    effects.persistTargetEffects(match,[impact.source],[sourceBefore],now,a.id);
   }
   queue=counters;
  }
  for(const a of actors){
   const p=pushes.get(a.id);
   if(p&&a.battle.hp>0){const next={x:a.hero.x+p.x,y:a.hero.y+p.y};if(nav.walkable(next.x,next.y)&&nav.projectileClear(a.hero,next))Object.assign(a.hero,next);}
   a.hp=a.battle.hp;a.energy=a.battle.energy;a.battle.mobs=[];enforceRules(match,a);
  }
  if(actors.some(a=>a.battle.hp<=0))break;
 }
 return match;
}
module.exports={create,step,act,context,targets,navigation:C.navigation};
