import {createRequire} from 'node:module';
import type {WorldSnapshot} from '@mare/shared';
import {equippedCosmetics} from './cosmetics.js';

const require=createRequire(import.meta.url);
const classes=require('../../../../character-catalog.js').create({characters:require('../../../../character-system.js')}).classes;
const visibleSlots=['weapon','head','coat','cloak','gloves','legs','boots','visual_completo'] as const;

export function publicOutfit(appearance:unknown,preferences:{hideHeadgear?:boolean;hideItems?:boolean}|null,items:Record<string,{def:number}|null>|null,cosmetics:unknown){
 const equipment:Record<string,{def:number}>={};
 if(!preferences?.hideItems)for(const slot of visibleSlots){
  const item=items?.[slot];if(item&&Number.isInteger(item.def))equipment[slot]={def:item.def};
 }
 return {appearance96:appearance,hideHeadgear:!!preferences?.hideHeadgear,equipment,...(cosmetics!=null?{cosmetics:equippedCosmetics(cosmetics,!!preferences?.hideItems)}:{})};
}

/** Presentation only. The end of a swing is independent of its impact job. */
export function publicAttackPose(battle:any,world:WorldSnapshot|null,classId:string){
 if(!world||!battle||battle.hp<=0)return null;
 const now=Date.parse(world.serverNow),cast=battle.fruit?.castVisual;
 if(cast?.area===world.area&&cast.until>now&&cast.until>cast.started){
  return {startedAt:cast.started,duration:(cast.until-cast.started)/1000,direction:cast.direction,weaponless:true};
 }
 const until=battle.actionLockUntil;
 if(!Number.isFinite(until)||now>=until||battle.weeklyFrozenUntil===until)return null;
 const action=battle.events?.findLast((e:{type:string})=>e.type==='attack'||e.type==='skill');
 if(!action||!Number.isFinite(action.duration)||action.duration<=0||action.duration>10)return null;
 const skill=action.type==='skill'?classes[classId]?.skills[action.index]:null;
 const self=!!skill&&['heal','guard','blessing'].includes(skill.type);
 if(action.type==='skill'&&(!skill||!self&&!action.id))return null;
 const startedAt=until-action.duration*1000;
 if(now<startedAt)return null;
 return {startedAt,duration:action.duration,direction:world.direction,weaponless:false,...(skill?{skillIndex:action.index,self}:{})};
}
