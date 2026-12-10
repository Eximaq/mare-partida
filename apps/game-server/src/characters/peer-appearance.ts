import {createRequire} from 'node:module';
import type {WorldSnapshot} from '@mare/shared';
import {equippedCosmetics} from './cosmetics.js';

const require=createRequire(import.meta.url);
const projectileVisuals=require('../../../../projectile-visuals.cjs');
const petRules=require('../../../../pet-rules.js');
const classes=require('../../../../character-catalog.js').create({characters:require('../../../../character-system.js')}).classes;
const visibleSlots=['weapon','head','coat','cloak','gloves','legs','boots','visual_completo'] as const;
type ProjectilePresentation={events:any[];poses:any[]};

export function publicOutfit(appearance:unknown,preferences:{hideHeadgear?:boolean;hideItems?:boolean}|null,items:Record<string,{def?:number}|null>|null,cosmetics:unknown,equippedPetId?:string|null){
 const equipment:Record<string,{def:number}>={};
 if(!preferences?.hideItems)for(const slot of visibleSlots){
  const item=items?.[slot];if(typeof item?.def==='number'&&Number.isInteger(item.def))equipment[slot]={def:item.def};
 }
 return {appearance96:appearance,hideHeadgear:!!preferences?.hideHeadgear,equipment,...(cosmetics!=null?{cosmetics:equippedCosmetics(cosmetics,!!preferences?.hideItems)}:{}),
  ...(equippedPetId===undefined?{}:{equippedPetId:petRules.byId(equippedPetId)?equippedPetId:null})};
}

/** A follower never advertises the location of an owner concealed by combat. */
export function publicPetVisibility(battle:any){return battle?.talents?.ultimate?.hidden===true?{petHidden:true}:{};}

/** Presentation only. The end of a swing is independent of its impact job. */
export function publicAttackPose(battle:any,world:WorldSnapshot|null,classId:string,projectiles?:ProjectilePresentation){
 if(!world||!battle||battle.hp<=0)return null;
 const now=Date.parse(world.serverNow),cast=battle.fruit?.castVisual;
 if(cast?.area===world.area&&cast.until>now&&cast.until>cast.started){
  return {startedAt:cast.started,duration:(cast.until-cast.started)/1000,direction:cast.direction,weaponless:true};
 }
 const until=battle.actionLockUntil;
 if(!Number.isFinite(until)||now>=until||battle.weeklyFrozenUntil===until)return null;
 const action=[...(battle.events??[]),...(projectiles??projectileVisuals.view(battle,now)).poses].sort((a:any,b:any)=>a.seq-b.seq).findLast((e:{type:string})=>e.type==='attack'||e.type==='skill');
 if(!action||!Number.isFinite(action.duration)||action.duration<=0||action.duration>10)return null;
 const skill=action.type==='skill'?classes[classId]?.skills[action.index]:null;
 const self=!!skill&&['heal','guard','blessing'].includes(skill.type);
 if(action.type==='skill'&&(!skill||!self&&!action.id))return null;
 const startedAt=until-action.duration*1000;
 if(now<startedAt)return null;
 return {startedAt,duration:action.duration,direction:world.direction,weaponless:false,...(skill?{skillIndex:action.index,self}:{})};
}

/** Short presentation history for shared combat polling. Combat owns the hit and cooldown. */
export function publicPartyAttackPoses(battle:any,world:WorldSnapshot|null,classId:string,projectiles?:ProjectilePresentation){
 if(!battle?.partyInstanceId&&!battle?.godValleyInstanceId)return [];
 return publicRecentAttackPoses(battle,world,classId,projectiles);
}

/** Reusable by isolated arenas and weekly rooms, including already persisted battles. */
export function publicRecentAttackPoses(battle:any,world:WorldSnapshot|null,classId:string,projectiles?:ProjectilePresentation){
 if(!world||!battle||battle.hp<=0)return [];
 const now=Date.parse(world.serverNow);
 const poses=[];
 const events=new Map([...(battle.events??[]),...(projectiles??projectileVisuals.view(battle,now)).poses].map((e:any)=>[e.seq,e]));
 for(const event of ([...events.values()] as any[]).sort((a,b)=>a.seq-b.seq)){
  if(!['attack','skill','fruitPose','fruit'].includes(event.type)||event.seq<=(battle.peerPoseFloor??0)||
     !Number.isFinite(event.startedAt)||!Number.isFinite(event.duration)||event.duration<=0||event.duration>10||
     event.startedAt+event.duration*1000<=now-1800||event.startedAt>now)continue;
  const skill=event.type==='skill'?classes[classId]?.skills[event.index]:null;
  const self=!!skill&&['heal','guard','blessing'].includes(skill.type);
  if((event.type==='skill'&&(!skill||!self&&!event.id))||!['front','back','left','right'].includes(event.direction))continue;
  const zoanSkill=event.type==='fruit';
  if(zoanSkill&&event.fruitId!==battle.fruit?.id)continue;
  const special=zoanSkill?{fruitId:event.fruitId,special:true,
   ...(['1','2','3'].includes(event.key)?{fruitKey:event.key}:{}),
   ...(['attack','special','dash','bite','tail','headbutt','charge'].includes(event.action)?{action:event.action}:{})}:{};
  poses.push({...special,startedAt:event.startedAt,duration:event.duration,direction:event.direction,weaponless:event.type==='fruitPose',...(skill?{skillIndex:event.index,self}:{})});
 }
 if(!poses.length&&(battle.events?.at(-1)?.seq??0)>(battle.peerPoseFloor??0)){
  const live=publicAttackPose(battle,world,classId,projectiles);
  if(live)poses.push(live);
 }
 return poses.slice(-6);
}

/** Recent confirmed outcomes from the same clock as the shared attack poses. */
export function publicPartyImpacts(battle:any,world:WorldSnapshot|null){
 if(!battle?.partyInstanceId)return [];
 return publicRecentImpacts(battle,world);
}

export function publicRecentImpacts(battle:any,world:WorldSnapshot|null,projectiles?:ProjectilePresentation){
 if(!world||!battle)return [];
 const now=Date.parse(world.serverNow);
 if(battle.godValleyInstanceId&&(world.area!==battle.area||battle.projectileVisuals&&!projectileVisuals.matches(battle,battle.projectileVisuals)))return [];
 const legacy=(battle.events??[]).filter((e:any)=>
  (e.type==='damage'||e.type==='miss'||
   e.type==='projectile'&&['gunner','mage','cyborg','healer'].includes(e.kind)&&Number.isFinite(e.x)&&Number.isFinite(e.y))&&typeof e.id==='string'&&
  Number.isFinite(e.at)&&e.at>now-2000&&e.at<=now&&e.seq>(battle.peerPoseFloor??0)
 ).slice(-8);
 const events=new Map([...legacy,...(projectiles??projectileVisuals.view(battle,now)).events].map((e:any)=>[e.seq,e]));
 return ([...events.values()] as any[]).sort((a,b)=>a.seq-b.seq).map((e:any)=>({
  seq:e.seq,type:e.type,id:e.id,amount:e.amount,critical:e.critical===true,at:e.at,attackSeq:e.attackSeq,
  ...(['basic','class'].includes(e.source)?{source:e.source}:{}),
  ...(Number.isInteger(e.skillIndex??e.index)?{skillIndex:e.skillIndex??e.index}:{}),
  ...(e.type==='projectile'?{kind:e.kind,x:e.x,y:e.y}:{})
 }));
}

/** Presentation-only projection. No hit, cost, inventory or effect token is exposed. */
export function publicBariBarriers(battle:any,world:WorldSnapshot|null){
 if(!world||!battle||battle.area!==world.area||battle.hp<=0||battle.fruit?.id!=='akuma_bari_bari'||
   (!battle.partyInstanceId&&!battle.weeklyBossInstanceId))return [];
 const now=Date.parse(world.serverNow)/1000;
 return (battle.fruit.advanced?.expansion?.jobs??[]).filter((job:any)=>
  (job.kind==='bariPush'||job.kind==='bariCharge')&&
  (typeof job.targetId==='string'||Number.isFinite(job.targetId))&&
  [job.x,job.y,job.started,job.until,job.last].every(Number.isFinite)&&
  job.started<=now&&now<job.until&&Array.isArray(job.direction)&&
  job.direction.length===2&&job.direction.every(Number.isFinite)
 ).slice(-2).map(({kind,x,y,started,until,last,hit,direction,targetId}:any)=>({kind,x,y,started,until,last,hit:hit===true,direction,targetId}));
}

/** Public fruit art only. Private combat jobs never leave this projection. */
export function publicFruitVisual(battle:any,world:WorldSnapshot|null){
 if(!world||!battle||battle.hp<=0||battle.area!==world.area)return null;
 const now=Date.parse(world.serverNow)/1000,advanced=require('../../../../fruit-visuals.cjs').view(battle.fruit,now);
 const effects=require('../../../../fruit-lower-visuals.cjs').view(battle.fruit,now);
 return advanced||effects?{fruitId:battle.fruit.id,...advanced,...(effects?{effects}:{})}:null;
}
