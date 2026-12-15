'use strict';
// Shared mode policy. Canonical character attributes and equipment are never
// rewritten when entering an arena; the engine derives a contextual view.
(function(root){
 const version='class-balance-v1';
 const melee=classId=>['sword','brawler','rogue','cyborg'].includes(classId);
 const meleeDamage=1.07;
 const pveDamage=Object.freeze({sword:meleeDamage,brawler:1.34*meleeDamage,gunner:1.27,rogue:.93*meleeDamage,
  cyborg:1.8*meleeDamage,strategist:.86,healer:1.38*1.12});
 // Cadence caps and class HP growth reach their limits at different levels.
 // Interpolate the measured progression; never normalize a player's build or
 // change a matchup based on the opponent. Outside this domain use its edge.
 const pvpAttackLevels=Object.freeze([
  {level:20,factors:{sword:1,brawler:.9415,gunner:1.0912,rogue:.7593,cyborg:1.5495,strategist:.9025,healer:1.3144}},
  {level:40,factors:{sword:1,brawler:.939,gunner:1.08,rogue:.828,cyborg:1.522,strategist:.826,healer:1.215}},
  {level:80,factors:{sword:1,brawler:.8697,gunner:1.0362,rogue:.8909,cyborg:1.3819,strategist:.7553,healer:1.0669}},
  {level:120,factors:{sword:1,brawler:.8194,gunner:1.0124,rogue:.9226,cyborg:1.2821,strategist:.7347,healer:1.0416}}
 ].map(row=>Object.freeze({...row,factors:Object.freeze(row.factors)})));
 const pvpAttack=pvpAttackLevels[1].factors;
 const rules=Object.freeze({pveDamage,pvpAttack,pvpAttackLevels,pvpCyborgHp:.75,pvpCyborgProtection:.20,pvpProtection:.35,pvpRecovery:.25,
  pvpRegenRate:.003,pvpArmorCoefficient:.25,pvpImpactTolerance:32,pvpKiteMargin:12,pvpSlowSeconds:1.5,
  cyborgPveCadence:1.18,cyborgPveRegenRate:.01,cyborgPveTaunt:2.2,healerPveHp:.015,
  meleeDamage,healerPvePotency:2.8,healerPveStrike:1.7,healerPveBlessing:1.12,bossMoveSpeed:1.35});
 const nonnegative=n=>Number.isFinite(n)?Math.max(0,n):0;
 function isPvp(context){return context?.combatMode==='pvp'||context?.combatMode!=='pve'&&!!context?.pvp;}
 function pvpAttackFactor(classId,level=40){
  const value=Number.isFinite(level)?level:40;
  if(value<=pvpAttackLevels[0].level)return pvpAttackLevels[0].factors[classId]??1;
  for(let i=1;i<pvpAttackLevels.length;i++){
   const right=pvpAttackLevels[i],left=pvpAttackLevels[i-1];
   if(value<=right.level){const t=(value-left.level)/(right.level-left.level);return (left.factors[classId]??1)*(1-t)+(right.factors[classId]??1)*t;}
  }
  return pvpAttackLevels[pvpAttackLevels.length-1].factors[classId]??1;
 }
 function combatStats(original,context,battle){
  const pvp=isPvp(context),cyborg=context?.classId==='cyborg',s={...original};
  if(pvp){
   if(cyborg)s.maxHP=original.maxHP*rules.pvpCyborgHp;
   s.protection=Math.min(nonnegative(original.protection),cyborg?rules.pvpCyborgProtection:rules.pvpProtection);
  }else if(cyborg){
   s.speed=Math.min(2,original.speed*rules.cyborgPveCadence);
   s.vitalityRegenRate=Math.min(nonnegative(original.vitalityRegenRate),rules.cyborgPveRegenRate);
  }
  s.vitalityHealthRegen=s.maxHP*nonnegative(s.vitalityRegenRate);
  s.healthRegen=nonnegative(original.healthRegen-nonnegative(original.vitalityHealthRegen))+s.vitalityHealthRegen;
  return s;
 }
 function classAttackStats(stats,context,battle){
  if(battle?.fruit?.transformed)return stats;
  const factor=isPvp(context)?pvpAttackFactor(context?.classId,context?.level):
   battle?.blessing>0?rules.healerPveBlessing:1;
  return factor===1?stats:{...stats,physical:stats.physical*factor,elemental:stats.elemental*factor,attack:stats.attack*factor};
 }
 function classDamage(amount,context,source,battle){
  if(battle?.fruit?.transformed||!['basic','class'].includes(source))return amount;
  const id=context?.classId;
  if(isPvp(context))return melee(id)?amount*meleeDamage:amount;
  return amount*(pveDamage[id]??1);
 }
 // Apply on each movement step. A reloaded enemy keeps its original base speed.
 function monsterMoveSpeed(enemy){
  const boss=enemy.boss||enemy.type==='boss'||enemy.source==='boss-dungeon'||enemy.source==='weekly-boss'||enemy.source==='chronicles';
  return boss?enemy.speed*rules.bossMoveSpeed:enemy.speed;
 }
 function classSkill(skill,context){
  return !isPvp(context)&&context?.classId==='cyborg'&&skill?.type==='taunt'?{...skill,multiplier:rules.cyborgPveTaunt}:skill;
 }
 function restoration(stats,context){
  return !isPvp(context)&&context?.classId==='healer'?stats.maxHP*rules.healerPveHp+stats.healing*rules.healerPvePotency:stats.healing;
 }
 function healingAmount(amount,context,recipientStats,{kind='skill',ignoreEfficiency=false,dt}={}){
  let value=nonnegative(amount)*(ignoreEfficiency?1:1+nonnegative(recipientStats?.healingReceivedPercent));
  if(!isPvp(context))return value;
  if(!['potion','lifesteal'].includes(kind)&&!(kind==='class-heal'&&context?.classId==='healer'))value*=rules.pvpRecovery;
  if(kind==='regen'&&Number.isFinite(dt))value=Math.min(value,nonnegative(recipientStats?.maxHP)*rules.pvpRegenRate*nonnegative(dt));
  return value;
 }
 function impactTolerance(context){return isPvp(context)&&melee(context?.classId)?rules.pvpImpactTolerance:0;}
 function kiteDistance(stats,target,context){return isPvp(context)?Math.min(stats.range*.45,nonnegative(target?.reach??stats.range)+rules.pvpKiteMargin):stats.range*.45;}
 const api={version,rules,isPvp,pvpAttackFactor,combatStats,classAttackStats,classDamage,classSkill,restoration,healingAmount,impactTolerance,kiteDistance,monsterMoveSpeed};
 root.MareCombatBalance=api;if(typeof module!=='undefined')module.exports=api;
})(typeof globalThis==='undefined'?window:globalThis);
