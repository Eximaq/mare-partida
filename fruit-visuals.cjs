'use strict';
// Bounded, presentation-only history. Never pass this state to a combat step.
const historySeconds=1.8,maxSamples=40,maxEffects=48,maxBytes=24576;
const kinds={
 akuma_ope_ope:['room','tact','gamma','shambles'],akuma_mero_mero:['mellow','kiss','rain'],
 akuma_bari_bari:['bariPush','bariCharge','dome'],akuma_doku_doku:['hydra','gasBomb','redPoison','gas','severe','corrosion'],
 akuma_ito_ito:['tamaito','parasite','overheat','bleed'],akuma_yami_yami:['vortex','blackHole','liberation'],
 akuma_mera_mera:['fireFist','fireRain','pillar','burn'],akuma_gura_gura:['guraCrack','guraSkull','guraBuff'],
 akuma_hie_hie:['hieSpears','hieBird','hieFreeze'],akuma_tori_phoenix:['phoenixDash','phoenixTotem','phoenixEnergy'],
};
const laneKinds={room:['room'],jobs:['tact','gamma','mellow','kiss','rain'],trails:['shambles'],dome:['dome'],
 expansionJobs:['bariPush','bariCharge','hydra','gasBomb','redPoison','tamaito','parasite','overheat'],
 fields:['gas'],dots:['severe','corrosion','bleed'],burns:['burn'],
 rankSJobs:['vortex','blackHole','liberation','fireFist','fireRain','pillar','guraCrack','guraSkull','guraBuff','hieSpears','hieBird','hieFreeze','phoenixDash','phoenixTotem','phoenixEnergy']};
const list=v=>Array.isArray(v)?v:[];
const visualTail={phoenixDash:.97,phoenixEnergy:1.4,phoenixTotem:7.5};
const expires=e=>e.visualUntil??e.until;
const finite=n=>Number.isFinite(n)&&Math.abs(n)<1e12;
const point=p=>p&&finite(p.x)&&finite(p.y)?{x:p.x,y:p.y}:null;
const targetId=id=>typeof id==='string'&&/^[A-Za-z0-9_.:-]{1,128}$/.test(id)||Number.isSafeInteger(id)?id:null;
const direction=d=>Array.isArray(d)&&d.length===2&&d.every(finite)?[d[0],d[1]]:[0,1];
function collect(s){
 if(!s)return [];
 const out=[],add=(lane,values,kind)=>{for(const raw of list(values).slice(-maxEffects))if(raw&&typeof raw==='object')out.push({lane,raw,kind:kind??raw.kind});};
 add('room',s.room?[s.room]:[],'room');add('jobs',s.jobs);add('trails',s.trails,'shambles');
 add('dome',s.expansion?.dome?[s.expansion.dome]:[],'dome');add('expansionJobs',s.expansion?.jobs);
 add('fields',s.expansion?.fields);add('dots',s.expansion?.dots);add('rankSJobs',s.rankS?.jobs);add('burns',s.rankS?.burns,'burn');
 return out;
}
function identity(fruit,{lane,kind,raw}){
 const stamp=lane==='dots'?raw.cast:raw.started;
 return [fruit,lane,kind,finite(stamp)?stamp:'',finite(raw.id)?raw.id:'',targetId(raw.targetId)??''].join(':');
}
function shot(s){
 if(!s||!finite(s.released))return null;
 const p=point(s.point);
 return {released:s.released,hit:s.hit===true,...(Number.isInteger(s.index)?{index:s.index}:{}),
  ...(finite(s.top)?{top:s.top}:{}),...(p?{point:p}:{}),...(targetId(s.targetId)!=null?{targetId:s.targetId}:{})};
}
function sample(raw,at){
 return {at,x:finite(raw.x)?raw.x:null,y:finite(raw.y)?raw.y:null,hit:raw.hit===true,
  impact:finite(raw.impact)?raw.impact:null,next:finite(raw.next)?raw.next:0,
  point:point(raw.point),direction:direction(raw.direction),shots:list(raw.shots).slice(0,8).map(shot).filter(Boolean)};
}
function lifetime(raw,kind,started){
 if(finite(raw.until))return finite(raw.visualEndedAt)?Math.min(raw.until,raw.visualEndedAt):raw.until;
 if(kind==='shambles')return started+.25;
 if(kind==='kiss')return raw.hit&&finite(raw.impact)?raw.impact+.8:started+1.6;
 if(kind==='gasBomb')return raw.hit&&finite(raw.impact)?raw.impact+.8:started+(raw.duration||0)+.8;
 const duration={hydra:1.427,redPoison:3.6,parasite:5.332,tamaito:.7,overheat:1.8}[kind]??raw.duration;
 return finite(duration)?started+duration:null;
}
function project(fruit,entry,now,previous){
 const {raw,kind,lane}=entry;
 if(!Object.hasOwn(kinds,fruit)||!kinds[fruit].includes(kind)||!Object.hasOwn(laneKinds,lane)||!laneKinds[lane].includes(kind))return null;
 const started=finite(raw.started)?raw.started:previous?.started??now,until=lifetime(raw,kind,started);
 if(!finite(until)||until<=started||until-started>31||started>now+.001||until<=now-historySeconds)return null;
 const out={visualId:identity(fruit,entry),kind,started,until};
 // These are the existing rank-s-rework art endings. The authoritative job
 // still ends at `until`; only its confirmed final contact/pulse remains visible.
 if(Object.hasOwn(visualTail,kind)){
  const authoredEnd=started+visualTail[kind];
  // A persisted early cancellation may shorten the art ending. Re-sanitizing
  // that history must not recreate the original tail or extend its art budget.
  out.visualUntil=finite(raw.visualUntil)&&raw.visualUntil>=started?Math.min(authoredEnd,raw.visualUntil):authoredEnd;
 }
 for(const k of ['id','cast','x','y','duration','last','impact','next'])if(finite(raw[k]))out[k]=raw[k];
 const origin=point(raw.origin),p=point(raw.point),to=point(raw.to);
 if(origin)out.origin=origin;if(p)out.point=p;if(to)out.to=to;
 if(targetId(raw.targetId)!=null)out.targetId=raw.targetId;
 if(['jobs','expansionJobs','rankSJobs'].includes(lane)){
  if(!origin)return null;
  out.direction=direction(raw.direction);out.hit=raw.hit===true;out.shots=list(raw.shots).slice(0,8).map(shot).filter(Boolean);
 }
 if(lane==='fields')out.tiles=list(raw.tiles).slice(0,32).map(point).filter(Boolean);
 return out;
}
function bounded(records,now){
 records=records.filter(r=>expires(r.effect)>now-historySeconds).slice(-maxEffects);
 for(const r of records){
  const samples=r.effect.samples||[];let first=samples.findIndex(s=>s.at>=now-historySeconds);
  if(first<0)first=samples.length-1;
  r.effect.samples=samples.slice(Math.max(0,first-1)).slice(-maxSamples);
 }
 // Reserve space for the public envelope. Count each record once and subtract
 // removed bytes, so trimming a crowded history cannot repeatedly serialize it.
 const sizes=new Map(records.map(r=>[r,Buffer.byteLength(JSON.stringify(r),'utf8')]));
 let bytes=2+Math.max(0,records.length-1)+[...sizes.values()].reduce((a,b)=>a+b,0);
 const remove=index=>{bytes-=sizes.get(records[index])+(records.length>1?1:0);records.splice(index,1);};
 while(records.length&&bytes>maxBytes-512){
  const ended=records.findIndex(r=>expires(r.effect)<=now);
  if(ended>=0){remove(ended);continue;}
  const many=records.find(r=>(r.effect.samples?.length??0)>2);
  if(many){const removed=Buffer.byteLength(JSON.stringify(many.effect.samples.shift()),'utf8')+1;bytes-=removed;sizes.set(many,sizes.get(many)-removed);continue;}
  remove(0);
 }
 return records;
}
function endRemoved(effect,now){
 if(effect.until<=now)return; // A natural completion keeps its approved tail.
 effect.until=now;
 if(finite(effect.visualUntil))effect.visualUntil=Math.min(effect.visualUntil,now);
}
function observe(f,before,after,now,targets=[]){
 if(!Object.hasOwn(kinds,f.id))return;
 const old=new Map((f.visualHistory||[]).map(r=>[r.effect.visualId,r])),current=collect(after);
 const live=new Set(current.map(e=>identity(f.id,e))),entries=new Map();
 for(const e of [...before,...current])entries.set(identity(f.id,e),e);
 for(const [id,entry]of entries){
  if(entry.kind==='hieFreeze'&&entry.raw.hit){
   const target=targets.find(t=>t.id===entry.raw.targetId);
   if(target&&(target.hp<=0||finite(target.rankSFreezeUntil)&&target.rankSFreezeUntil<=now))
    entry.raw.visualEndedAt=Math.min(entry.raw.visualEndedAt??now,now);
  }
  const previous=old.get(id),effect=project(f.id,entry,now,previous?.effect);if(!effect)continue;
  if(!live.has(id))endRemoved(effect,now);
  const next=sample(entry.raw,now),samples=previous?.effect.samples??[];
  const last=samples.at(-1),same=last&&JSON.stringify({...last,at:0})===JSON.stringify({...next,at:0});
  if(!same){if(last?.at===now)samples[samples.length-1]=next;else samples.push(next);}
  effect.samples=samples;old.set(id,{lane:entry.lane,effect});
 }
 // Early removal (target lost, interrupted or collision) ends only that clip.
 for(const [id,r]of old)if(!live.has(id))endRemoved(r.effect,now);
 f.visualHistory=bounded([...old.values()],now);
}
function view(f,now){
 if(!f||!Object.hasOwn(kinds,f.id)||!finite(now))return null;
 const records=new Map();
 // Sanitize again after persistence; a presentation reader never trusts a raw
 // combat object or returns arbitrary nested keys from old saved state.
 for(const r of list(f.visualHistory).slice(-maxEffects)){
  if(!r||typeof r!=='object')continue;
  const entry={lane:r.lane,kind:r.effect?.kind,raw:r.effect};if(!entry.raw)continue;
  const effect=project(f.id,entry,now,r.effect);if(!effect)continue;
  effect.samples=list(r.effect.samples).filter(s=>s&&finite(s.at)&&s.at<=now+.001).slice(-maxSamples).map(s=>sample(s,s.at));
  records.set(effect.visualId,{lane:r.lane,effect});
 }
 // Compatibility for battles persisted before presentation history existed.
 for(const entry of collect(f.advanced)){
  const id=identity(f.id,entry);if(records.has(id))continue;
  const effect=project(f.id,entry,now);if(!effect)continue;
  effect.samples=[sample(entry.raw,finite(f.time)?f.time/1000:now)];records.set(id,{lane:entry.lane,effect});
 }
 const kept=bounded([...records.values()],now);if(!kept.length)return null;
 const advanced={room:null,jobs:[],trails:[],expansion:{jobs:[],fields:[],dots:[],dome:null},rankS:{time:now,jobs:[],burns:[]}};
 for(const {lane,effect}of kept){
  if(lane==='room')advanced.room=effect;else if(lane==='dome')advanced.expansion.dome=effect;
  else if(lane==='expansionJobs')advanced.expansion.jobs.push(effect);
  else if(lane==='rankSJobs')advanced.rankS.jobs.push(effect);else if(lane==='burns')advanced.rankS.burns.push(effect);
  else if(lane==='fields'||lane==='dots')advanced.expansion[lane].push(effect);
  else if(lane==='jobs'||lane==='trails')advanced[lane].push(effect);
 }
 return {fruitId:f.id,advanced};
}
module.exports={collect,observe,view,historySeconds};
