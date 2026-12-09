import {createRequire} from 'node:module';
import {publicAttackPose} from './peer-appearance.js';

const require=createRequire(import.meta.url);
const N=require('../../../../neko-system.js'),U=require('../../../../ushi-system.js'),W=require('../../../../wolf-system.js'),Y=require('../../../../ryu-system.js');
const directions=['front','back','left','right'];
const shortZoans=['akuma_tori_albatroz','akuma_uma_uma','akuma_inu_dachshund'];
const clipFruit:Record<string,string>={'neko-dash':N.rules.id,'neko-combo':N.rules.id,ushi:U.rules.id,wolf:W.rules.id,bison:'akuma_ushi_bison',ryu:Y.rules.id};
const vectorFacing=(value:any,fallback:string)=>Array.isArray(value)&&value.length===2&&value.every(Number.isFinite)&&Math.hypot(...value)>0
 ?Math.abs(value[0])>Math.abs(value[1])?value[0]<0?'left':'right':value[1]<0?'back':'front':fallback;
const clamp=(value:number)=>Math.min(1,Math.max(0,value));
function livePose(startedAt:number,duration:number,direction:string,at:number){
 return Number.isFinite(startedAt)&&Number.isFinite(duration)&&duration>0&&duration<=10&&
  directions.includes(direction)&&at>=startedAt&&at<startedAt+duration*1000;
}
type ReplayPose={startedAt:number,duration:number,direction:string,weaponless:boolean,special?:boolean,
 skillIndex?:number,self?:boolean,hitRatio?:number};
type PreviousFrame={pose?:ReplayPose|null,poseFloor:number};

function classJobPose(battle:any,at:number,start:number,previous?:PreviousFrame):ReplayPose|null{
 const lock=battle.actionLockUntil;
 const fruitlessLockCleared=lock===0&&battle.fruit?.id===null;
 if(!fruitlessLockCleared&&(!Number.isFinite(lock)||lock===battle.weeklyFrozenUntil))return null;
 const matches=(startedAt:number,duration:number,direction:string)=>
  livePose(startedAt,duration,direction,at)&&(fruitlessLockCleared||Math.abs(startedAt+duration*1000-lock)<1);
 const action=battle.pending?.pose??battle.skillJob?.pose;
 if(action&&matches(action.startedAt,action.duration,action.direction)){
  const {startedAt,duration,direction,index,impactRatio}=action;
  return {startedAt:startedAt-start,duration,direction,weaponless:false,
   ...(index===undefined?{}:{skillIndex:index,self:false}),
   ...(Number.isFinite(impactRatio)?{hitRatio:impactRatio}:{})};
 }
 // PvP can remove the pending job without emitting a start event. The fruit
 // tick also clears the lock on fruitless actors, so honor the cancellation
 // floor as well as the authored end when carrying that swing past contact.
 const pose=previous?.pose;
 if(pose&&!pose.weaponless&&!pose.special&&previous.poseFloor===(battle.peerPoseFloor??0)&&
    matches(start+pose.startedAt,pose.duration,pose.direction))return pose;
 return null;
}

function zoanPose(actor:any,at:number,start:number){
 const b=actor.battle,f=b.fruit,now=at/1000,a=f?.effects?.action;
 if(!f?.transformed)return null;
 const active=a&&clipFruit[a.kind]===f.id?a:f.id==='akuma_tori_phoenix'?f.advanced?.rankS?.jobs?.findLast((j:any)=>j.kind==='phoenixDash'&&j.until>now):null;
 if(!active||!Number.isFinite(active.started))return null;
 // A visual state is valid only while its confirmed cast remains above the
 // cancellation floor; effect tokens, costs and combat jobs stay private.
 const confirmed=b.events?.findLast((e:any)=>e.type==='fruit'&&e.fruitId===f.id&&e.seq>(b.peerPoseFloor??0)&&Math.abs(e.at-active.started*1000)<1);
 if(!confirmed)return null;
 const age=now-active.started;let action='',duration=0,direction=actor.hero.direction,hitRatio=.5,progress:number|undefined;
 if(active.kind==='ryu'){const timing=Y.timing(active.key,active.direction);action=Y.action(active.key);duration=timing.duration;direction=active.direction;hitRatio=timing.impact/timing.duration;}
 else if(active.kind==='ushi'){action='headbutt';duration=U.rules.headbuttDuration;direction=vectorFacing(active.direction,direction);hitRatio=U.rules.impactAt/duration;}
 else if(active.kind==='wolf'){action='charge';duration=W.rules.chargeTimeout;direction=vectorFacing([active.dx,active.dy],direction);
  progress=Number.isFinite(active.finished)?.5+.5*(now-active.finished)/(4/12):Math.min(.49,(active.travel??0)/W.rules.range*.5);}
 else if(active.kind==='bison'){action='dash';duration=.67;direction=vectorFacing([active.dx,active.dy],direction);
  progress=Number.isFinite(active.finished)?.5+.5*(now-active.finished)/(4/12):Math.min(.49,age/duration*.5);}
 else if(active.kind==='phoenixDash'){action='dash';duration=active.duration;direction=vectorFacing(active.direction,direction);hitRatio=.7;}
 else {action=active.kind==='neko-dash'?'dash':'attack';duration=active.kind==='neko-dash'?.75:N.rules.comboDuration/1000;
  direction=vectorFacing([active.dx,active.dy],direction);if(active.kind==='neko-combo')progress=(age%.5)/.5;}
 if(!livePose(active.started*1000,duration,direction,at))return null;
 return {startedAt:active.started*1000-start,duration,direction,weaponless:false,fruitId:f.id,special:true,action,hitRatio,
  ...(progress===undefined?{}:{progress:clamp(progress)})};
}
function attackPose(actor:any,at:number,start:number,previous?:PreviousFrame):any{
 const b=actor.battle;
 if(!b||b.hp<=0||b.area!=='dressrosa-colosseum')return null;
 const special=zoanPose(actor,at,start);if(special)return special;
 const action=b.events?.findLast((e:any)=>['attack','skill','fruitPose','fruit'].includes(e.type));
 const locked=classJobPose(b,at,start,previous),lockedStart=locked?start+locked.startedAt:-Infinity;
 const cast=b.fruit?.castVisual;
 if(cast&&cast.started>=lockedStart&&cast.id===b.fruit?.id&&cast.area===b.area&&livePose(cast.started,(cast.until-cast.started)/1000,cast.direction,at)&&
    (!action||action.seq>(b.peerPoseFloor??0)&&((action.startedAt??action.at)<=cast.started||
     action.type==='fruit'&&action.fruitId===cast.id&&action.key===cast.key&&action.at<cast.until)))
  return {startedAt:cast.started-start,duration:(cast.until-cast.started)/1000,direction:cast.direction,weaponless:true};
 if(!action||action.seq<=(b.peerPoseFloor??0)||!livePose(action.startedAt,action.duration,action.direction,at))return locked;
 if(locked&&action.startedAt<=lockedStart)return locked;
 if(action.type==='fruit')return action.fruitId===b.fruit?.id&&b.fruit.transformed&&shortZoans.includes(action.fruitId)
  ?{startedAt:action.startedAt-start,duration:action.duration,direction:action.direction,weaponless:false,fruitId:action.fruitId,special:true,action:action.fruitId==='akuma_uma_uma'?'special':'attack'}:null;
 if(action.type==='fruitPose')return {startedAt:action.startedAt-start,duration:action.duration,direction:action.direction,weaponless:true};
 // The impact can clear its action lock before its authored swing ends.
 const pose=publicAttackPose({...b,fruit:b.fruit?{...b.fruit,castVisual:null}:null,actionLockUntil:action.startedAt+action.duration*1000},
  {area:b.area,direction:action.direction,serverNow:new Date(at).toISOString()} as any,actor.classId);
 return pose?{...pose,startedAt:pose.startedAt-start}:null;
}

const jobKinds=new Set(['mellow','kiss','rain','tact','gamma','bariPush','bariCharge','hydra','gasBomb','redPoison','tamaito','parasite','overheat',
 'vortex','blackHole','liberation','fireFist','fireRain','pillar','guraCrack','guraSkull','guraBuff','hieSpears','hieBird','hieFreeze','phoenixDash','phoenixTotem','phoenixEnergy']);
const list=(value:any,limit:number)=>Array.isArray(value)?value.slice(-limit):[];
const point=(value:any)=>Number.isFinite(value?.x)&&Number.isFinite(value?.y)?{x:value.x,y:value.y}:null;
const publicId=(value:any)=>typeof value==='string'&&value.length<=128||Number.isSafeInteger(value);
/** Whitelist only fields read by MareRankA/RankS.draw. The client draws these
 * snapshots; it never receives a simulation state or executes fruit steps. */
function advancedVisual(actor:any,at:number,start:number){
 const f=actor.battle?.fruit,s=f?.advanced;
 if(!s||f.id!==actor.fruitId||actor.battle.hp<=0)return null;
 const zero=start/1000,now=at/1000;
 const clock=(target:any,source:any,keys:string[])=>{for(const key of keys)if(Number.isFinite(source?.[key]))target[key]=source[key]-zero;return target;};
 function job(source:any){
  if(!jobKinds.has(source?.kind)||!Number.isFinite(source.started)||source.started>now||!point(source.origin)||
     !Array.isArray(source.direction)||source.direction.length!==2||!source.direction.every(Number.isFinite))return null;
  const out:any={kind:source.kind,origin:point(source.origin),direction:[...source.direction],hit:source.hit===true};
  for(const key of ['id','targetId'])if(publicId(source[key]))out[key]=source[key];
  for(const key of ['x','y','duration','next'])if(Number.isFinite(source[key]))out[key]=source[key];
  if(point(source.point))out.point=point(source.point);
  clock(out,source,['started','until','last','impact']);
  if(Array.isArray(source.shots))out.shots=list(source.shots,64).filter(shot=>Number.isFinite(shot?.released)).map(shot=>({
   ...clock({},shot,['released']),hit:shot.hit===true,...(point(shot.point)?{point:point(shot.point)}:{}),...(Number.isFinite(shot.top)?{top:shot.top}:{})}));
  return out;
 }
 const jobs=(value:any)=>list(value,32).map(job).filter(Boolean);
 const window=(value:any)=>value&&Number.isFinite(value.started)&&Number.isFinite(value.until)&&value.started<=now&&now<value.until
  ?clock({},value,['started','until']):null;
 const room=window(s.room),advanced:any={room:room&&point(s.room)?{...room,...point(s.room)}:null,jobs:jobs(s.jobs),
  trails:list(s.trails,32).filter(v=>point(v)&&point(v.to)&&Number.isFinite(v.started)&&v.started<=now&&now-v.started<.25)
   .map(v=>({...point(v),to:point(v.to),started:v.started-zero}))};
 if(s.expansion){const e=s.expansion;advanced.expansion={dome:window(e.dome),jobs:jobs(e.jobs),
  fields:list(e.fields,16).filter(v=>window(v)).map(v=>({started:v.started-zero,tiles:list(v.tiles,64).map(point).filter(Boolean)})),
  dots:list(e.dots,128).filter(v=>['severe','corrosion','bleed'].includes(v?.kind)&&publicId(v.targetId)&&(!Number.isFinite(v.until)||v.until>now))
   .map(v=>({kind:v.kind,targetId:v.targetId}))};}
 if(s.rankS){const r=s.rankS;advanced.rankS={time:Number.isFinite(r.time)?r.time-zero:null,jobs:jobs(r.jobs),
  burns:list(r.burns,128).filter(v=>publicId(v?.targetId)&&window(v)).map(v=>({targetId:v.targetId,...clock({},v,['started','until'])}))};}
 if(!advanced.room&&!advanced.jobs.length&&!advanced.trails.length&&!advanced.expansion?.dome&&!advanced.expansion?.jobs.length&&
    !advanced.expansion?.fields.length&&!advanced.expansion?.dots.length&&!advanced.rankS?.jobs.length&&!advanced.rankS?.burns.length)return null;
 return {advanced};
}
function lowerProjectiles(actor:any,at:number,start:number){
 const fruit=actor.battle?.fruit;
 if(!fruit?.id||fruit.id!==actor.fruitId||actor.battle.hp<=0)return null;
 const effects=fruit.effects;
 if(!effects?.shots?.length&&!effects?.jikiShots?.length)return null;
 const {collect}=require('../../../../fruit-lower-visuals.cjs');
 const records=collect(fruit).filter((r:any)=>r.lane==='shots'||r.lane==='jikiShots').slice(-16);
 if(!records.length)return null;
 const zero=start/1000;
 const shots:any[]=[],jikiShots:any[]=[];
 for(const {lane,effect}of records){
  if(effect.started>at/1000||effect.until<=at/1000)continue;
  const shot={...effect};
  for(const key of ['started','until','launch','launched','rootUntil'])if(Number.isFinite(shot[key]))shot[key]-=zero;
  (lane==='shots'?shots:jikiShots).push(shot);
 }
 return {shots,jikiShots};
}
export function projectColiseuActor(actor:any,at:number,start:number,previous?:PreviousFrame){
 const advanced=advancedVisual(actor,at,start),effects=lowerProjectiles(actor,at,start);
 const fruitVisual=effects?{...advanced,effects}:advanced;
 // Hie's cosmetic job outlives a freeze broken by damage. Preserve explicit
 // zero: the legacy renderer treats an absent target deadline as still frozen.
 const freeze=actor.control?.rankSFreezeUntil,rankSFreezeUntil=Number.isFinite(freeze)?Math.max(0,freeze-start/1000):0;
 return {pose:attackPose(actor,at,start,previous),rankSFreezeUntil,...(fruitVisual?{fruitVisual}:{})};
}
