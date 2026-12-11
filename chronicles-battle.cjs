'use strict';
// Authoritative shared PvE simulation. The caller owns database transactions,
// membership, item consumption and rewards. No client payload can issue hits.
const E=require('./world-battle.cjs'),R=require('./chronicles-rules.cjs');
const Party=require('./party-battle.cjs');
const Fruit=require('./fruit-runtime.cjs');
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const point=p=>({x:p.x,y:p.y});
const direction=angle=>Math.abs(Math.cos(angle))>Math.abs(Math.sin(angle))?(Math.cos(angle)>0?'right':'left'):(Math.sin(angle)>0?'front':'back');
function moveSafely(entity,destination,nav){
  const from=point(entity),dx=destination.x-from.x,dy=destination.y-from.y,n=Math.max(1,Math.ceil(Math.hypot(dx,dy)/4));
  for(let i=1;i<=n;i++){
    const x=from.x+dx*i/n,y=from.y+dy*i/n;if(!nav.walkable(x,y))break;
    entity.x=x;entity.y=y;
  }
  return distance(from,entity);
}
function contains(shape,p){
  const origin=shape.center||shape.origin,dx=p.x-origin.x,dy=p.y-origin.y,d=Math.hypot(dx,dy);
  if(shape.shape==='circle')return d<=shape.radius;
  if(shape.shape==='ring')return d<=shape.radius&&d>=shape.innerRadius;
  const along=dx*Math.cos(shape.angle)+dy*Math.sin(shape.angle),across=-dx*Math.sin(shape.angle)+dy*Math.cos(shape.angle);
  if(shape.shape==='line')return along>=0&&along<=shape.range&&Math.abs(across)<=shape.width/2;
  if(shape.shape==='cone')return d<=shape.range&&Math.abs(Math.atan2(across,along))<=shape.spread/2;
  return false;
}
function shapesFor(skill,boss,target,actors,pulseIndex=0){
  const origin=point(boss),center=skill.center==='self'?origin:point(target.hero),angle=Math.atan2(target.hero.y-boss.y,target.hero.x-boss.x);
  if(skill.shape==='circle'||skill.shape==='ring')return [{shape:skill.shape,center,radius:skill.radius,innerRadius:skill.innerRadius||0}];
  if(skill.shape==='circles')return Array.from({length:skill.zones},(_,i)=>({shape:'circle',center:actors[i]?point(actors[i].hero):{x:boss.x+Math.cos(i*2*Math.PI/skill.zones)*160,y:boss.y+Math.sin(i*2*Math.PI/skill.zones)*160},radius:skill.radius}));
  if(skill.shape==='cone')return [{shape:'cone',origin,angle,range:skill.range,spread:skill.angle}];
  if(skill.shape==='fan')return [-1,0,1].map(n=>({shape:'line',origin,angle:angle+n*skill.spread,range:skill.range,width:skill.width}));
  return [{shape:'line',origin,angle,range:skill.range,width:skill.width}];
}
function eligibleActors(actors,boss){
  return actors.filter(a=>a.connected&&a.b.hp>0&&!a.b.talents?.ultimate?.hidden&&distance(a.hero,{x:boss.anchorX,y:boss.anchorY})<=boss.profile.leash);
}
function beginAction(boss,actors,skill,now,nav){
  if(!boss.alive||boss.hp<=0||boss.action&&now<=boss.action.endAt)return false;
  const active=eligibleActors(actors,boss);if(!active.length)return false;
  const state=boss.chronicles;
  if(skill.maxUses&&(state.uses[skill.id]||0)>=skill.maxUses||skill.belowHp&&boss.hp/boss.maxHP>skill.belowHp)return false;
  const focus=active.find(a=>a.id===(boss.partyTaunt?.until>now?boss.partyTaunt.targetId:boss.partyTargetId))||active[0];
  const ordered=[focus,...active.filter(a=>a!==focus)],id=boss.id+':'+(++state.seq),angle=Math.atan2(focus.hero.y-boss.y,focus.hero.x-boss.x);
  const basic=skill.id===R.getGuardian(boss.guardianId).basicAttack.id;
  const pulses=Array.from({length:skill.pulses||1},(_,i)=>{
    const target=skill.retarget?ordered[i%ordered.length]:focus;
    return {id:id+':'+i,at:now+skill.windupMs+(skill.delayedMs||0)+i*(skill.pulseMs||0),
      targetId:skill.retarget||basic&&skill.tracking?target.id:null,shapes:shapesFor(skill,boss,target,ordered,i),hitIds:{},impacted:false};
  });
  boss.action={id,kind:basic?'basic':'special',skillId:skill.id,startedAt:now,impactAt:pulses[0].at,
    endAt:pulses.at(-1).at+skill.recoveryMs,origin:point(boss),angle,pulses,
    dashAt:skill.dash?now+skill.windupMs:null,dashEnd:skill.dash?{x:boss.x+Math.cos(angle)*Math.min(skill.range,distance(boss,focus.hero)+45),y:boss.y+Math.sin(angle)*Math.min(skill.range,distance(boss,focus.hero)+45)}:null,
    skill:{...skill},impacted:false,hitIds:{}};
  boss.telegraph={...pulses[0].shapes[0],shapes:pulses.flatMap(p=>p.shapes),skillId:skill.id,startedAt:now,impactAt:pulses[0].at,endAt:pulses.at(-1).at};
  boss.emberFacing=direction(angle);
  boss.chroniclesAction={id,kind:boss.action.kind,skillId:skill.id,phase:'windup',startedAt:now,endsAt:boss.action.endAt,direction:boss.emberFacing,x:boss.x,y:boss.y};
  boss.attackAnim=(boss.action.endAt-now)/1000;boss.attackCount++;
  state.counts??={};state.counts[skill.id]=(state.counts[skill.id]||0)+1;
  if(basic)state.nextBasic=now+skill.cooldownMs;else state.cooldowns[skill.id]=now+skill.cooldownMs;
  if(skill.evadeMs){state.evadeUntil=now+skill.evadeMs;boss.isUntargetable=true;}
  return true;
}
function controlled(boss,now){
  const sec=now/1000;
  return boss.bisonStunUntil>sec||boss.ryuStunUntil>sec||globalThis.MareRankB?.stunned(boss,sec)||Fruit.R.stunned(boss,sec)||Fruit.R.attackBlocked(boss,sec)||Fruit.R.dragged(boss,sec)||boss.empRemaining>0||boss.talentControl?.remaining>0;
}
function upgradeGuardianProfile(boss){
  if(boss.profile.balanceVersion===2)return;
  const profile=R.combatProfile(boss.guardianId,boss.profile.partySize);
  // Preserve HP, identity, positions, casts, timers and contribution receipts.
  // Saved encounters receive the same damage rules as newly created rooms.
  for(const key of ['balanceVersion','attack','magicAttack','damageLimit','basicDamageLimit','pressureAfterMs','pressureWarningMs','pressureMultiplier']){
    boss[key]=profile[key];boss.profile[key]=profile[key];
  }
  boss.tuning={...profile.tuning};boss.profile.tuning={...profile.tuning};
  if(boss.chroniclesPressure)boss.chroniclesPressure.multiplier=profile.pressureMultiplier;
}
function advanceGuardian(boss,actors,{nav,now,dt}){
  const hits=[];if(!boss.alive||boss.hp<=0)return hits;
  upgradeGuardianProfile(boss);
  const state=boss.chronicles,active=eligibleActors(actors,boss);
  // A fixed encounter phase rewards finishing together. Its clock advances
  // only during active simulation; no character level or equipped HP enters it.
  state.pressureElapsedMs=(state.pressureElapsedMs||0)+dt*1000;
  const pressure=boss.profile,after=pressure.pressureAfterMs;
  if(pressure.pressureMultiplier>1&&Number.isFinite(after)&&after>0&&state.pressureElapsedMs>=after-(pressure.pressureWarningMs||0)){
    boss.chroniclesPressure={phase:state.pressureElapsedMs>=after?'active':'warning',
      startsAt:Math.ceil(now+after-state.pressureElapsedMs),multiplier:pressure.pressureMultiplier};
  }
  boss.emberElapsed=(boss.emberElapsed||0)+dt;boss.attackAnim=Math.max(0,(boss.attackAnim||0)-dt);boss.moving=0;
  boss.slow=Math.max(0,(boss.slow||0)-dt);boss.hakiDebuff=Math.max(0,(boss.hakiDebuff||0)-dt);
  if(state.evadeUntil<=now||!state.evadeUntil){if(state.evadeUntil)boss.isUntargetable=false;state.evadeUntil=0;}
  if(controlled(boss,now)){
    boss.action=null;boss.telegraph=null;boss.chroniclesAction=null;boss.isUntargetable=false;state.evadeUntil=0;
    state.nextBasic=Math.max(state.nextBasic,now+200);return hits;
  }
  const action=boss.action;
  if(action){
    const skill=action.skill;
    // A rifle's basic aim can follow the same locked target during preparation.
    // The visible line updates with it; special zones remain fixed at announcement.
    if(action.kind==='basic'&&skill.tracking&&!action.impacted){
      const target=active.find(a=>a.id===action.pulses[0].targetId);
      if(!target){boss.action=null;boss.telegraph=null;boss.chroniclesAction=null;return hits;}
      action.angle=Math.atan2(target.hero.y-boss.y,target.hero.x-boss.x);
      for(const pulse of action.pulses)pulse.shapes=shapesFor(skill,boss,target,active);
      if(boss.telegraph){Object.assign(boss.telegraph,action.pulses[0].shapes[0]);boss.telegraph.shapes=action.pulses.flatMap(p=>p.shapes);}
      boss.emberFacing=direction(action.angle);boss.chroniclesAction.direction=boss.emberFacing;
    }
    if(action.dashAt!==null&&now>=action.dashAt&&!action.dashed){moveSafely(boss,action.dashEnd,nav);action.dashed=true;}
    for(const pulse of action.pulses){
      if(pulse.impacted||now<pulse.at)continue;
      pulse.impacted=true;action.impacted=true;
      boss.chroniclesAction.phase='impact';boss.chroniclesAction.impactAt=pulse.at;
      const phase=(state.phaseUntil>now?state.phaseAttack:1)*(boss.chroniclesPressure?.phase==='active'?pressure.pressureMultiplier:1);
      pulse.multiplier=skill.multiplier*phase;
      for(const actor of active){
        if(pulse.targetId&&pulse.targetId!==actor.id)continue;
        const shape=pulse.shapes.find(s=>contains(s,actor.hero)&&nav.projectileClear(s.origin||s.center,actor.hero));
        if(!shape)continue;
        pulse.hitIds[actor.id]=true;action.hitIds[actor.id]=true;
        hits.push({sourceId:boss.id,targetId:actor.id,attackId:action.id,pulseId:pulse.id,kind:action.kind,
          multiplier:skill.multiplier*phase,damageType:skill.damageType,penetration:skill.penetration||0});
        if(skill.displace){
          const origin=shape.center||shape.origin,angle=Math.atan2(actor.hero.y-origin.y,actor.hero.x-origin.x);
          const amount=skill.displace<0?-Math.min(Math.abs(skill.displace),distance(actor.hero,origin)):skill.displace;
          moveSafely(actor.hero,{x:actor.hero.x+Math.cos(angle)*amount,y:actor.hero.y+Math.sin(angle)*amount},nav);
          actor.b.autoRoute=null;if(actor.manualPath)actor.manualPath.length=0;
        }
      }
      if(pulse===action.pulses[0]){
        if(skill.phaseMs){state.phaseUntil=now+skill.phaseMs;state.phaseAttack=skill.phaseAttack;}
        if(skill.healFraction&&(state.uses[skill.id]||0)<skill.maxUses){
          state.uses[skill.id]=(state.uses[skill.id]||0)+1;
          const before=boss.hp;boss.hp=Math.min(boss.maxHP,boss.hp+Math.floor(boss.maxHP*skill.healFraction));
          state.healed=(state.healed||0)+boss.hp-before;
        }
      }
    }
    if(now>action.endAt){boss.action=null;boss.telegraph=null;boss.chroniclesAction=null;}
    else if(action.pulses.every(p=>p.impacted))boss.telegraph=null;
    else if(boss.telegraph){
      const pending=action.pulses.filter(p=>!p.impacted);
      boss.telegraph.shapes=pending.flatMap(p=>p.shapes);boss.telegraph.impactAt=pending[0].at;
    }
    return hits;
  }
  if(!active.length)return hits;
  const g=R.getGuardian(boss.guardianId),focus=active.find(a=>a.id===(boss.partyTaunt?.until>now?boss.partyTaunt.targetId:boss.partyTargetId))||active.slice().sort((a,b)=>distance(a.hero,boss)-distance(b.hero,boss)||a.id.localeCompare(b.id))[0];
  boss.partyTargetId=focus.id;
  const next=g.skills.find(s=>now>=(state.cooldowns[s.id]||0)&&(!s.maxUses||(state.uses[s.id]||0)<s.maxUses)&&(!s.belowHp||boss.hp/boss.maxHP<=s.belowHp));
  if(next&&beginAction(boss,active,next,now,nav))return hits;
  if(now>=state.nextBasic&&distance(boss,focus.hero)<=boss.reach+10&&nav.projectileClear(boss,focus.hero)){
    beginAction(boss,active,g.basicAttack,now,nav);return hits;
  }
  const rooted=boss.doruRootUntil>now/1000||boss.betaRootUntil>now/1000;
  if(!rooted&&distance(boss,focus.hero)>boss.reach*.7){
    const angle=Math.atan2(focus.hero.y-boss.y,focus.hero.x-boss.x),speed=boss.speed*Fruit.R.slowFactor(boss,now/1000)*(boss.slow>0?.55:1)*(boss.talentSlow?.remaining>0?1-boss.talentSlow.percent:1);
    const moved=moveSafely(boss,{x:boss.x+Math.cos(angle)*speed*dt,y:boss.y+Math.sin(angle)*speed*dt},nav);
    boss.moving=moved;boss.emberFacing=direction(angle);
  }
  return hits;
}
function pause(room,now){
  const elapsed=Math.max(0,now-(room.lastStepAt??now)),boss=room.mobs[0],s=boss.chronicles;
  boss.action=null;boss.telegraph=null;boss.chroniclesAction=null;boss.isUntargetable=false;s.evadeUntil=0;
  s.nextBasic=Math.max(now+500,s.nextBasic+elapsed);
  for(const id of Object.keys(s.cooldowns))s.cooldowns[id]+=elapsed;
  if(s.phaseUntil>0)s.phaseUntil+=elapsed;
  if(boss.chroniclesPressure)boss.chroniclesPressure.startsAt+=elapsed;
  room.lastStepAt=now;
}
const supportSnapshot=(boss,allies=[],actorId)=>[boss.partyTaunt?.targetId===actorId?boss.partyTaunt.until:0,
  boss.talentControl?.remaining,boss.hakiDebuff,boss.empRemaining,boss.kobuDebuffUntil,
  boss.doruRootUntil,boss.betaRootUntil,boss.bisonStunUntil,boss.ryuStunUntil,boss.rankAStunUntil,
  ...allies.flatMap(a=>[a.b.guard,a.b.blessing])].map(n=>Number.isFinite(n)?n:0);
const supportIncreased=(before,after)=>after.some((v,i)=>v>(before[i]||0));
function step(room,actors,{nav,now,dt,rng}){
  if(!room?.id||!Array.isArray(room.mobs)||room.mobs.length!==1||room.mobs[0].source!=='chronicles')throw Error('chronicles_room_invalid');
  if(!Number.isFinite(now)||!Number.isFinite(dt)||dt<0||dt>1||typeof rng!=='function')throw RangeError('chronicles_step_invalid');
  const active=actors.filter(a=>a.connected===true&&a.b?.chroniclesInstanceId===room.id);
  if(active.length>R.policy.maxPlayers||new Set(active.map(a=>a.id)).size!==active.length)throw Error('chronicles_roster_invalid');
  const boss=room.mobs[0],results=new Map(active.map(a=>[a.id,{id:a.id,kills:[],hero:a.hero,potionsUsed:0,manaPotionsUsed:0,talentSteals:[]} ]));
  upgradeGuardianProfile(boss);
  room.contributions??={};
  for(const actor of active){
    actor.b.mobs=room.mobs;
    if(!Object.hasOwn(room.contributions,actor.id))Object.defineProperty(room.contributions,actor.id,{value:{damage:0,healing:0,support:0,combatMs:0,lastSeen:now},writable:true,enumerable:true,configurable:true});
  }
  if(!active.length){pause(room,now);return [];}
  if(room.lastStepAt!==undefined&&now-room.lastStepAt>2000){pause(room,now);return [...results.values()];}
  const merge=(a,r)=>{const out=results.get(a.id);out.kills.push(...r.kills);out.potionsUsed+=r.potionsUsed;out.manaPotionsUsed+=r.manaPotionsUsed;out.talentSteals.push(...(r.talentSteals||[]));};
  const partyMode=!!room.leaderId&&['varied','same','lowest_hp'].includes(room.targetPolicy);
  let statusOwner=null;
  const context=(a,clock,slice,incoming=[])=>({...a,nav,now:clock,dt:slice,rng,
    ...(partyMode?{partyTactics:Party.tactics(a,active,{nav,now:clock})}:{}),
    potions:Math.max(0,(a.potions||0)-results.get(a.id).potionsUsed),manaPotions:Math.max(0,(a.manaPotions||0)-results.get(a.id).manaPotionsUsed),
    allies:active.filter(o=>o.id!==a.id&&o.b.hp>0).map(o=>({...o,stats:E.combatStats(o.b,o)})),
    shared:{actorId:a.id,owns:()=>a.id===statusOwner,
      chroniclesActor:id=>active.find(v=>v.id===id),
      recordChroniclesDamage:(id,amount)=>{if(typeof id==='string'&&Object.hasOwn(room.contributions,id)&&Number.isFinite(amount)&&amount>0)room.contributions[id].damage+=amount;}},chroniclesDamage:incoming});
  let left=dt,clock=now-dt*1000;
  while(left>1e-9&&boss.alive&&boss.hp>0){
    const slice=Math.min(.05,left);left-=slice;clock+=slice*1000;
    if(partyMode)Party.coordinateTargets(room,active,clock);
    statusOwner=active.find(v=>v.b.hp>0)?.id??null;
    for(const a of active){
      if(a.b.hp<=0)continue;
      const record=room.contributions[a.id],allies=active.filter(o=>o.id!==a.id&&o.b.hp>0);
      const alliedHP=new Map(allies.map(o=>[o.id,o.b.hp])),supportBefore=supportSnapshot(boss,allies,a.id),wasAlive=boss.alive;
      merge(a,E.step(a.b,context(a,clock,slice)));
      if(wasAlive){
        record.lastSeen=clock;record.combatMs+=slice*1000;
        for(const other of allies)record.healing+=Math.max(0,other.b.hp-alliedHP.get(other.id));
        // Count a real protective/debuff change while allies are fighting;
        // time online and passive self regeneration alone are never eligible.
        if(allies.length&&supportIncreased(supportBefore,supportSnapshot(boss,allies,a.id))&&boss.alive)record.support++;
      }
    }
    const hits=advanceGuardian(boss,active,{nav,now:clock,dt:slice});
    for(const a of active){
      const incoming=hits.filter(h=>h.targetId===a.id);if(!incoming.length||a.b.hp<=0)continue;
      const allies=active.filter(o=>o.id!==a.id&&o.b.hp>0),supportBefore=supportSnapshot(boss,allies,a.id);
      merge(a,E.step(a.b,context(a,clock,0,incoming)));
      if(allies.length&&supportIncreased(supportBefore,supportSnapshot(boss,allies,a.id))&&boss.alive)room.contributions[a.id].support++;
    }
  }
  room.lastStepAt=now;return [...results.values()];
}
module.exports={step,pause,beginAction,advanceGuardian,contains,moveSafely,supportSnapshot,supportIncreased};
