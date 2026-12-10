'use strict';
// Server-only positioning for ranked 1v1. Damage, reach, skills and recovery
// clocks continue to belong to world-battle. No replay-side position offsets.
const R=require('./fruit-runtime.cjs').R;
const minimumGap=36;
const rootEffects=new Set(['doruRootUntil','betaRootUntil','isRooted']);
const controlEffect=key=>rootEffects.has(key);
const profiles=Object.freeze({
 sword:{shift:12,period:3200},
 brawler:{shift:0,period:4000},
 rogue:{shift:24,period:2300},
 cyborg:{shift:6,period:4300},
 gunner:{shift:10,retreat:28,period:3800,retreatPeriod:2200},
 strategist:{shift:16,retreat:22,period:4200,retreatPeriod:2600},
 healer:{shift:10,retreat:20,period:4400,retreatPeriod:2800},
});
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function immobilized(actor,now){
 const h={...actor.hero,...actor.control},seconds=now/1000;
 return h.talentControl?.remaining>0||h.stunRemaining>0||h.rankAStunUntil>seconds||h.petrifiedUntil>seconds||
  h.rankSFreezeUntil>seconds||h.bisonStunUntil>seconds||h.ryuStunUntil>seconds||
  h.hanaStunFrom<=seconds&&h.hanaStunUntil>seconds||h.stunUntil>now||h.frozenUntil>now||h.rootUntil>now||
  h.isStunned||h.isFrozen||h.isRooted||h.isImmobilized||h.doruRootUntil>seconds||h.betaRootUntil>seconds||R.dragged(h,seconds);
}
function walk(hero,goal,speed,dt,nav){
 const before={x:hero.x,y:hero.y},route=nav.path(hero,goal);
 if(route.length)nav.follow(hero,route,speed,dt);
 const moved=distance(before,hero);
 if(moved>.001)hero.moving=1;
 return moved;
}
function position({actor,battle,hero,target,stats,nav,now,dt}){
 if(battle.hp<=0||immobilized(actor,now)||battle.weeklyFrozenUntil>now||battle.pending||battle.skillJob||battle.fruit?.job||
  battle.fruit?.effects.action||battle.fruit?.effects.dash||battle.fruit?.effects.jikiCharge||battle.fruit?.effects.genie)return true;
 const profile=battle.fruit?.transformed?profiles.brawler:profiles[actor.classId]||profiles.sword;
 const state=actor.coliseuTactics??={nextShift:0,nextRetreat:0,until:0,budget:0,turn:actor.side==='attack'?1:-1};
 const d=distance(hero,target),speed=Math.max(0,stats.huntSpeed||0);
 if(!Number.isFinite(d)||!speed)return false;
 const nx=d?(hero.x-target.x)/d:actor.side==='attack'?-1:1,ny=d?(hero.y-target.y)/d:0;
 // Preserve the shared pursuit and kiting policy whenever the next action can
 // start. Extra tactical movement uses only the recovery after an actual hit.
 if(!(battle.attackClock>0||battle.actionLockUntil>now)||d>stats.range||!nav.projectileClear(hero,target))return false;
 // Brief recovery windows flank or retreat after a committed hit. They do
 // not extend attack reach or cooldowns and cannot sustain endless kiting.
 if(!(battle.nextBasicAt>0))return false;
 const pressure=Math.min(stats.range*.45,Math.max(0,target.reach||0)+12);
 if(profile.retreat&&d<pressure&&now>=state.nextRetreat){
  state.mode='retreat';state.budget=profile.retreat;
  if(actor.classId==='healer'&&battle.hp<stats.maxHP*.5)state.budget+=8;
  state.until=now+650;state.nextRetreat=now+profile.retreatPeriod;
 }else if(now>=state.nextShift&&now>=state.until){
  state.mode='orbit';state.budget=profile.shift;
  state.until=now+650;state.nextShift=now+profile.period;
 }
 if(state.budget<=.001||now>=state.until)return false;
 const amount=Math.min(state.budget,speed*dt);
 let goal;
 if(state.mode==='retreat'){
  if(d>=pressure+10){state.budget=0;return false;}
  const length=Math.hypot(1,.45),radial=amount/length,tangent=radial*.45*state.turn;
  goal={x:hero.x+nx*radial-ny*tangent,y:hero.y+ny*radial+nx*tangent};
 }else{
  const angle=Math.atan2(ny,nx)+state.turn*amount/Math.max(minimumGap,d);
  goal={x:target.x+Math.cos(angle)*Math.max(minimumGap,d),y:target.y+Math.sin(angle)*Math.max(minimumGap,d)};
 }
 if(!nav.walkable(goal.x,goal.y)||!nav.clear(hero,goal)){state.budget=0;state.turn*=-1;return false;}
 const moved=walk(hero,goal,speed,dt,nav);state.budget=Math.max(0,state.budget-moved);
 return moved>.001;
}
function canPlace(nav,from,to){return nav.walkable(to.x,to.y)&&nav.clear(from,to);}
function separate({actors,previous,nav,now=0}){
 const alive=actors.filter(a=>a.battle.hp>0).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 if(alive.length!==2)return;
 const [a,b]=alive,p=a.hero,q=b.hero;
 const fixedA=immobilized(a,now)||a.battle.weeklyFrozenUntil>now,fixedB=immobilized(b,now)||b.battle.weeklyFrozenUntil>now;
 // Contact cannot slide a controlled fighter. If an ability left both bodies
 // overlapping, preserve its authoritative placement until either can move.
 if(fixedA&&fixedB)return;
 const oldA=fixedA?{x:p.x,y:p.y}:previous.get(a.id),oldB=fixedB?{x:q.x,y:q.y}:previous.get(b.id);
 // Stop a swept crossing at first body contact. Fast dashes cannot swap sides
 // through one another or create intersecting interpolated replay paths.
 if(oldA&&oldB){
  const rx=oldA.x-oldB.x,ry=oldA.y-oldB.y,dx=p.x-q.x-rx,dy=p.y-q.y-ry;
  const length=dx*dx+dy*dy,prior=rx*rx+ry*ry,dot=rx*dx+ry*dy;
  if(length>1e-9&&prior>=minimumGap*minimumGap-1e-6){
   const t=Math.max(0,Math.min(1,-dot/length)),closest=Math.hypot(rx+dx*t,ry+dy*t);
   if(closest<minimumGap-1e-6&&rx*(p.x-q.x)+ry*(p.y-q.y)<0){
    const discriminant=dot*dot-length*(prior-minimumGap*minimumGap);
    const contact=Math.max(0,Math.min(1,(-dot-Math.sqrt(Math.max(0,discriminant)))/length));
    const pa={x:oldA.x+(p.x-oldA.x)*contact,y:oldA.y+(p.y-oldA.y)*contact};
    const pb={x:oldB.x+(q.x-oldB.x)*contact,y:oldB.y+(q.y-oldB.y)*contact};
    if(canPlace(nav,oldA,pa)&&canPlace(nav,oldB,pb)){Object.assign(p,pa);Object.assign(q,pb);}
   }
  }
 }
 const d=distance(p,q);if(d>=minimumGap-1e-6)return;
 let nx=d?(p.x-q.x)/d:-1,ny=d?(p.y-q.y)/d:0;
 if(!d&&oldA&&oldB){const old=distance(oldA,oldB);if(old){nx=(oldA.x-oldB.x)/old;ny=(oldA.y-oldB.y)/old;}}
 const missing=minimumGap-d+.00001;
 const pa={x:p.x+nx*missing/2,y:p.y+ny*missing/2},pb={x:q.x-nx*missing/2,y:q.y-ny*missing/2};
 if(!fixedA&&!fixedB&&canPlace(nav,p,pa)&&canPlace(nav,q,pb)){Object.assign(p,pa);Object.assign(q,pb);}
 else{
  const fullA={x:p.x+nx*missing,y:p.y+ny*missing},fullB={x:q.x-nx*missing,y:q.y-ny*missing};
  if(!fixedA&&canPlace(nav,p,fullA))Object.assign(p,fullA);else if(!fixedB&&canPlace(nav,q,fullB))Object.assign(q,fullB);
 }
 a.battle.autoRoute=null;b.battle.autoRoute=null;
}
module.exports={position,separate,controlEffect};
