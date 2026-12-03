import {createRequire} from 'node:module';
import type {WorldSnapshot} from '@mare/shared';
import {equippedCosmetics} from './cosmetics.js';

const require=createRequire(import.meta.url);
const Ryu=require('../../../../ryu-system.js'),Ushi=require('../../../../ushi-system.js'),Neko=require('../../../../neko-system.js'),Wolf=require('../../../../wolf-system.js');
const classes=require('../../../../character-catalog.js').create({characters:require('../../../../character-system.js')}).classes;
const visibleSlots=['weapon','head','coat','cloak','gloves','legs','boots','visual_completo'] as const;

export function publicOutfit(appearance:unknown,preferences:{hideHeadgear?:boolean;hideItems?:boolean}|null,items:Record<string,{def?:number}|null>|null,cosmetics:unknown){
 const equipment:Record<string,{def:number}>={};
 if(!preferences?.hideItems)for(const slot of visibleSlots){
  const item=items?.[slot];if(typeof item?.def==='number'&&Number.isInteger(item.def))equipment[slot]={def:item.def};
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

/** Only the visual clock leaves the server; targets, damage and jobs stay private. */
export function publicZoanPose(battle:any,world:WorldSnapshot|null){
 const fruit=battle?.fruit;if(!world||!fruit?.transformed||battle.hp<=0)return null;
 const now=Date.parse(world.serverNow),jobs=fruit.advanced?.rankS?.jobs,active=fruit.effects?.action;
 const cast=jobs?.findLast((job:any)=>job.kind==='phoenixDash'||job.kind==='phoenixTotem'||job.kind==='phoenixEnergy');
 const pose=(action:string,startedAt:number,duration:number,direction=world.direction,hitRatio=.5,loop?:number)=>
  Number.isFinite(startedAt)&&startedAt<=now&&now<startedAt+duration*1000?{action,startedAt,duration,direction,hitRatio,loop}:null;
 if(cast){
  const dash=cast.kind==='phoenixDash';
  const current=pose(dash?'dash':'attack',cast.started*1000,dash?cast.duration:.75,world.direction,dash?.7:.5);
  if(current)return current;
 }
 if(active){
  if(active.kind==='ryu'){
   const timing=Ryu.timing(active.key,active.direction);
   return pose(Ryu.action(active.key),active.started*1000,timing.duration,active.direction,timing.impact/timing.duration);
  }
  const animations:Record<string,{action:string;duration:number;loop?:number;hitRatio?:number}>={
   'neko-dash':{action:'dash',duration:.75},
   'neko-combo':{action:'attack',duration:Neko.rules.comboDuration/1000,loop:.5},
   ushi:{action:'headbutt',duration:Ushi.rules.headbuttDuration,hitRatio:Ushi.rules.impactAt/Ushi.rules.headbuttDuration},
   wolf:{action:'charge',duration:Wolf.rules.chargeTimeout+4/12},
   bison:{action:'dash',duration:.67},
  };
  const animation=animations[active.kind];
  if(animation){
   const duration=active.kind==='wolf'&&Number.isFinite(active.finished)?active.finished-active.started+4/12:animation.duration;
   const hitAt=active.visualHitAt??active.finished;
   const hitRatio=Number.isFinite(hitAt)?Math.min(1,Math.max(0,(hitAt-active.started)/duration)):animation.hitRatio;
   return pose(animation.action,active.started*1000,duration,world.direction,hitRatio,animation.loop);
  }
 }
 const simple:Record<string,string>={akuma_tori_albatroz:'attack',akuma_uma_uma:'special',akuma_inu_dachshund:'attack'};
 const name=simple[fruit.id],events=battle.events??[];
 if(name){
  const event=events.findLast((e:any)=>e.type==='fruit'&&e.key&&e.fruitId===fruit.id&&e.seq>(battle.peerPoseFloor??0));
  if(event){const current=pose(name,event.startedAt,.75,event.direction);if(current)return current;}
 }
 if(battle.actionLockUntil>now)return null;
 const hit=events.findLast((e:any)=>e.type==='hurt'&&e.amount>0&&e.seq>(battle.peerPoseFloor??0));
 return hit?pose('hurt',hit.startedAt,.18,hit.direction):null;
}

/** Short presentation history for party polling. Combat still owns the actual hit and cooldown. */
export function publicPartyAttackPoses(battle:any,world:WorldSnapshot|null,classId:string){
 if(!world||!battle||battle.hp<=0||!battle.partyInstanceId)return [];
 const now=Date.parse(world.serverNow);
 const poses=[];
 for(const event of battle.events??[]){
  if(!['attack','skill','fruitPose'].includes(event.type)||event.seq<=(battle.peerPoseFloor??0)||
     !Number.isFinite(event.startedAt)||!Number.isFinite(event.duration)||event.duration<=0||event.duration>10||
     event.startedAt+event.duration*1000<=now-1800||event.startedAt>now)continue;
  const skill=event.type==='skill'?classes[classId]?.skills[event.index]:null;
  const self=!!skill&&['heal','guard','blessing'].includes(skill.type);
  if((event.type==='skill'&&(!skill||!self&&!event.id))||!['front','back','left','right'].includes(event.direction))continue;
  poses.push({startedAt:event.startedAt,duration:event.duration,direction:event.direction,weaponless:event.type==='fruitPose',...(skill?{skillIndex:event.index,self}:{})});
 }
 if(!poses.length&&(battle.events?.at(-1)?.seq??0)>(battle.peerPoseFloor??0)){
  const live=publicAttackPose(battle,world,classId);
  if(live)poses.push(live);
 }
 return poses.slice(-6);
}
