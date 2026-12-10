'use strict';
// God Valley presentation only. Retain paired releases/results independently
// of the 24-event combat ring; never retain damage jobs, RNG or equipment.
const maxShots=32,maxPoses=4,historyMs=3500,maxBytes=24576,maxFlightMs=2500;
const finite=n=>Number.isFinite(n)&&Math.abs(n)<1e15;
const sequence=n=>Number.isSafeInteger(n)&&n>0;
const identifier=s=>typeof s==='string'&&/^[A-Za-z0-9_.:-]{1,128}$/.test(s);
const matches=(b,h)=>b?.area==='good-valley'&&identifier(b.godValleyInstanceId)&&h?.area===b.area&&h.instanceId===b.godValleyInstanceId;
function event(raw,launch=false){
 if(!raw||!sequence(raw.seq)||!sequence(raw.attackSeq)||!identifier(raw.id)||!finite(raw.at)||
  !['basic','class'].includes(raw.source))return null;
 if(launch?raw.type!=='projectile':!['damage','miss'].includes(raw.type))return null;
 const out={seq:raw.seq,type:raw.type,id:raw.id,at:raw.at,attackSeq:raw.attackSeq,source:raw.source};
 const index=raw.skillIndex??raw.index;if(Number.isInteger(index)&&index>=0&&index<2)out.skillIndex=index;
 if(launch){
  if(!['gunner','mage','cyborg','healer'].includes(raw.kind)||!finite(raw.x)||!finite(raw.y)||Math.abs(raw.x)>1e7||Math.abs(raw.y)>1e7)return null;
  Object.assign(out,{kind:raw.kind,x:raw.x,y:raw.y});
 }else if(raw.type==='damage'){
  if(!finite(raw.amount)||raw.amount<0)return null;
  Object.assign(out,{amount:raw.amount,critical:raw.critical===true});
 }
 return out;
}
function pose(raw){
 if(!raw||!sequence(raw.seq)||!['attack','skill'].includes(raw.type)||!finite(raw.startedAt)||
  !finite(raw.duration)||raw.duration<=0||raw.duration>10||!['front','back','left','right'].includes(raw.direction))return null;
 if(raw.type==='skill'&&(!Number.isInteger(raw.index)||raw.index<0||raw.index>=2))return null;
 return {seq:raw.seq,type:raw.type,startedAt:raw.startedAt,duration:raw.duration,direction:raw.direction,
  ...(identifier(raw.id)?{id:raw.id}:{}),...(raw.type==='skill'?{index:raw.index}:{})};
}
const same=(launch,hit)=>hit&&hit.id===launch.id&&hit.attackSeq===launch.attackSeq&&hit.source===launch.source&&
 hit.skillIndex===launch.skillIndex&&hit.seq>launch.seq&&hit.at>=launch.at&&hit.at<=launch.at+maxFlightMs;
function bounded(b,now){
 const raw=b?.projectileVisuals;if(!matches(b,raw)||!finite(now)||!Array.isArray(raw.shots))return null;
 const floor=b.peerPoseFloor??0,shots=[];
 for(const record of raw.shots.slice(-maxShots)){
  const launch=event(record?.launch,true);
  if(!launch||launch.seq<=floor||launch.at<=now-historyMs||launch.at>now)continue;
  const hit=event(record.outcome),outcome=same(launch,hit)&&hit.at<=now?hit:null;
  shots.push({launch,...(outcome?{outcome}:{})});
 }
 if(!shots.length)return null;
 const retained=new Set(shots.map(s=>s.launch.attackSeq));
 const poses=(Array.isArray(raw.poses)?raw.poses:[]).slice(-maxPoses).map(pose).filter(p=>p&&p.seq>floor&&retained.has(p.seq)&&p.startedAt<=now);
 const result={instanceId:b.godValleyInstanceId,area:b.area,shots,poses};
 while(shots.length&&Buffer.byteLength(JSON.stringify(result),'utf8')>maxBytes){
  shots.shift();const ids=new Set(shots.map(s=>s.launch.attackSeq));result.poses=result.poses.filter(p=>ids.has(p.seq));
 }
 return shots.length?result:null;
}
function clear(b){delete b.projectileVisuals;}
function prune(b,now){
 if(!b.projectileVisuals)return;
 const next=bounded(b,now);if(next)b.projectileVisuals=next;else clear(b);
}
function record(b,raw){
 if(b.area!=='good-valley'||!identifier(b.godValleyInstanceId))return;
 if(raw.type==='death'){clear(b);return;}
 const launch=raw.type==='projectile',value=event(raw,launch);if(!value)return;
 if(!matches(b,b.projectileVisuals))b.projectileVisuals={instanceId:b.godValleyInstanceId,area:b.area,shots:[],poses:[]};
 const h=b.projectileVisuals;
 if(launch){
  h.shots.push({launch:value});if(h.shots.length>maxShots)h.shots.shift();
  const action=pose(b.events.findLast(e=>e.seq===value.attackSeq));
  if(action&&!h.poses.some(p=>p.seq===action.seq)){h.poses.push(action);if(h.poses.length>maxPoses)h.poses.shift();}
 }else{
  const shot=h.shots.findLast(s=>!s.outcome&&same(s.launch,value));if(shot)shot.outcome=value;
 }
}
function view(b,now){
 const history=bounded(b,now);
 return history?{events:history.shots.flatMap(s=>s.outcome?[s.launch,s.outcome]:[s.launch]).sort((a,b)=>a.seq-b.seq),poses:history.poses}:{events:[],poses:[]};
}
module.exports={record,prune,clear,view,matches,maxShots,maxPoses,historyMs,maxBytes};
