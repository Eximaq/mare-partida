'use strict';
// Bounded presentation history only. Damage, cooldowns and active field jobs
// stay in their original controllers; projections never step or mutate them.
const maxEvents=16,maxFields=16,historyMs=2000,maxBytes=8192;
const triggers=new Set(['meteor','lightning','ice','emp','guardianAngel','immortal','energyShield']);
const durations={gravity:2000,burnLine:4000};
const time=n=>Number.isFinite(n)&&n>=0&&n<=8640000000000000;
const sequence=n=>Number.isSafeInteger(n)&&n>0;
const point=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.y>=0&&p.x<=100000&&p.y<=100000?{x:p.x,y:p.y}:null;
function scope(b){
 if(typeof b?.area!=='string'||!b.area.length||b.area.length>40)return null;
 const keys=['partyInstanceId','weeklyBossInstanceId','chroniclesInstanceId','godValleyInstanceId','duelInstanceId'];
 const parts=[];for(const key of keys)if(b[key]!=null){if(typeof b[key]!=='string'||b[key].length>128)return null;parts.push(key+':'+b[key]);}
 return parts.join('|');
}
function matches(b,h){const id=scope(b);return id!==null&&h?.area===b.area&&h.instance===id;}
function trigger(raw,now,floor,ceiling){
 const p=point(raw);
 if(!p||!triggers.has(raw.kind)||!sequence(raw.seq)||raw.seq<=floor||raw.seq>ceiling||!time(raw.at)||raw.at>now||raw.at<=now-historyMs)return null;
 return {seq:raw.seq,kind:raw.kind,...p,at:raw.at,durationMs:500};
}
function field(raw,now,floor,ceiling){
 const duration=Object.hasOwn(durations,raw?.kind)?durations[raw.kind]:0;
 if(!duration||!sequence(raw.seq)||raw.seq<=floor||raw.seq>ceiling||!time(raw.startedAt)||!time(raw.until)||
  raw.startedAt>now||raw.until<=raw.startedAt||raw.until>raw.startedAt+duration||raw.until<=now-historyMs)return null;
 const geometry=raw.kind==='gravity'?point(raw):point(raw.from)&&point(raw.to)?{from:point(raw.from),to:point(raw.to)}:null;
 return geometry?{seq:raw.seq,id:raw.kind+':'+raw.seq,kind:raw.kind,...geometry,startedAt:raw.startedAt,until:raw.until}:null;
}
function bounded(b,now,recording=false){
 const raw=b?.talentVisuals;
 if(!time(now)||!matches(b,raw)||!Number.isFinite(b.hp)||b.hp<=0||!Number.isSafeInteger(b.seq)||b.seq<0)return null;
 const floor=Number.isSafeInteger(b.peerPoseFloor)?b.peerPoseFloor:0,events=new Map(),fields=new Map();
 for(const e of (Array.isArray(raw.events)?raw.events:[]).slice(-maxEvents*2)){const value=trigger(e,now,floor,b.seq);if(value)events.set(value.seq,value);}
 // Confirmed fields keep running when the attack pose is cancelled. A reset
 // of the talent runtime ends them; capture may precede that runtime's save.
 for(const f of ((recording||b.talents?.ultimate)&&Array.isArray(raw.fields)?raw.fields:[]).slice(-maxFields*2)){const value=field(f,now,0,b.seq);if(value)fields.set(value.id,value);}
 const out={area:b.area,instance:raw.instance,events:[...events.values()].sort((a,b)=>a.seq-b.seq).slice(-maxEvents),fields:[...fields.values()].sort((a,b)=>a.seq-b.seq).slice(-maxFields)};
 while(Buffer.byteLength(JSON.stringify(out),'utf8')>maxBytes){if(out.events.length)out.events.shift();else if(out.fields.length)out.fields.shift();else break;}
 return out.events.length||out.fields.length?out:null;
}
function clear(b){delete b.talentVisuals;}
function cancel(b){
 const h=b.talentVisuals;
 if(matches(b,h)&&b.hp>0&&b.talents?.ultimate&&Array.isArray(h.fields)&&h.fields.length)h.events=[];
 else clear(b);
}
function prune(b,now){if(!b.talentVisuals)return;const h=bounded(b,now);if(h)b.talentVisuals=h;else clear(b);}
function writable(b,now){
 const id=scope(b);if(id===null||!time(now)||!(b.hp>0))return null;
 return b.talentVisuals=bounded(b,now,true)??{area:b.area,instance:id,events:[],fields:[]};
}
function record(b,raw){
 if(raw.type==='death'){clear(b);return;}
 if(raw.type!=='talent')return;
 const value=trigger(raw,raw.at,b.peerPoseFloor??0,b.seq);if(!value)return;
 const h=writable(b,raw.at);if(!h)return;h.events.push(value);if(h.events.length>maxEvents)h.events.shift();
}
function recordFields(b,values,at){
 if(!Array.isArray(values)||!time(at))return;
 for(const source of values.slice(-maxFields)){
  const duration=Object.hasOwn(durations,source?.kind)?durations[source.kind]:0;
  if(!duration||!Number.isFinite(source.remaining)||source.remaining<=0||source.remaining*1000>duration)continue;
  const value=field({...source,seq:b.seq,startedAt:at,until:at+source.remaining*1000},at,b.peerPoseFloor??0,b.seq);
  if(!value)continue;const h=writable(b,at);if(!h)continue;h.fields.push(value);if(h.fields.length>maxFields)h.fields.shift();
 }
}
function view(b,now,{offset=0}={}){
 if(!time(offset)||offset>now)return null;
 const h=bounded(b,now);if(!h)return null;
 return {version:1,at:now-offset,events:h.events.filter(e=>e.at>=offset).map(e=>({...e,at:e.at-offset})),
  fields:h.fields.filter(f=>f.startedAt>=offset).map(({seq,...f})=>({...f,startedAt:f.startedAt-offset,until:f.until-offset}))};
}
module.exports={record,recordFields,prune,clear,cancel,view,maxEvents,maxFields,historyMs,maxBytes};
