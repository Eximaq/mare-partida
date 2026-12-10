'use strict';
// Confirmed artwork for the existing E/D/C/B controllers. This state is never
// passed to a combat step: it contains no damage, equipment or private stats.
const historySeconds=1.8,maxSamples=40,maxEffects=48,maxBytes=24576;
const allowed={
 akuma_doru_doru:['doru'],akuma_mato_mato:['mato','mato-mark'],akuma_horu_horu:['horu','horuSpeed','horu-heal'],
 akuma_supa_supa:['supa','supa-slash'],akuma_beri_beri:['beri-separation'],akuma_neko_leopard:['neko-dash','neko-combo','neko-slash'],
 akuma_ushi_giraffe:['ushi'],akuma_inu_wolf:['wolf'],akuma_ushi_bison:['bison'],akuma_ryu_ryu:['ryu'],
 akuma_bomu_bomu:['bomu','bomu-impact'],akuma_kobu_kobu:['revolution','deposition','kobu'],
 akuma_hana_hana:['punch','choke'],akuma_beta_beta:['root','beta-burst'],
 akuma_jiki_jiki:['jiki-charge','mass','rocket','jiki-impact'],akuma_hoya_hoya:['genie'],
 akuma_uma_uma:['zoan-vfx'],akuma_tori_albatroz:['zoan-vfx','altitude'],akuma_inu_dachshund:['zoan-vfx'],akuma_kuku_kuku:['food'],
};
const lanes={shots:['doru','mato','bomu'],jobs:['root','punch','choke'],flags:['revolution','deposition'],
 buffs:['supa','horu','horuSpeed','ushi','wolf','bison','kobu','altitude','beri-separation'],actions:['neko-dash','neko-combo','ushi','wolf','bison','ryu'],
 jikiShots:['mass','rocket'],bursts:['supa-slash','horu-heal','beta-burst','bomu-impact','jiki-impact','zoan-vfx','neko-slash'],
 food:['food'],marks:['mato-mark'],jikiCharge:['jiki-charge'],genie:['genie']};
// Internal controllers mix epoch milliseconds and seconds. Public lifetimes
// below are normalized to seconds; both source units must pass validation.
const finite=n=>Number.isFinite(n)&&Math.abs(n)<1e15;
const point=p=>p&&finite(p.x)&&finite(p.y)&&Math.abs(p.x)<1e7&&Math.abs(p.y)<1e7?{x:p.x,y:p.y}:null;
const id=v=>typeof v==='string'&&/^[A-Za-z0-9_.:-]{1,128}$/.test(v)||Number.isSafeInteger(v)?v:null;
const sequence=n=>Number.isSafeInteger(n)&&n>0?n:null;
const empty=()=>({shots:[],jobs:[],flags:[],buffs:[],actions:[],jikiShots:[],bursts:[],food:[],marks:[],jikiCharge:null,genie:null});
const round=n=>Math.round(n*1000)/1000;
function fields(raw){
 const out={};
 for(const key of ['x','y','dx','dy','elapsed','angle','scale','lift','travel','initialDistance','launch','ready','finished','buffUntil','attackRemaining','attackDuration','walking','charges'])
  if(finite(raw?.[key]))out[key]=raw[key];
 if(['1','2','3'].includes(String(raw?.key)))out.key=String(raw.key);
 if(['flight','burst','root','release'].includes(raw?.phase))out.phase=raw.phase;
 if(['mass','rocket'].includes(raw?.projectile))out.projectile=raw.projectile;
 if(['front','back','left','right','north','south','east','west'].includes(raw?.direction))out.direction=raw.direction;
 else if(Array.isArray(raw?.direction)&&raw.direction.length===2&&raw.direction.every(finite))out.direction=raw.direction.slice();
 const p=point(raw?.point);if(p)out.point=p;
 if(id(raw?.targetId)!=null)out.targetId=raw.targetId;
 return out;
}
function effect(fruit,lane,kind,raw,started,until,ordinal=null){
 if(!Object.hasOwn(allowed,fruit)||!allowed[fruit].includes(kind)||!Object.hasOwn(lanes,lane)||!lanes[lane].includes(kind)||!finite(started)||!finite(until)||until<=started||until-started>65)return null;
 const safe=fields(raw),seq=sequence(ordinal)??sequence(raw?.sequence);
 // Reconstruct identifiers from the public whitelist, including after reload.
 // An arbitrary identifier in persisted metadata must never reach the wire.
 const identity=seq??(['jobs','marks'].includes(lane)?safe.targetId??'':
  ['flags','food'].includes(lane)?[safe.key??'',safe.x??'',safe.y??'',safe.ready??''].join(':'):safe.key??'');
 // Food can remain uneaten beyond a minute; its visible time window advances,
 // while the identity stays anchored to the original ready time and position.
 const stamp=lane==='food'&&finite(safe.ready)?safe.ready:started;
 return {lane,effect:{visualId:[fruit,lane,kind,round(stamp),identity].join(':'),kind,started,until,...(seq?{sequence:seq}:{}),...safe}};
}
function collect(f,capture=false){
 if(!Object.hasOwn(allowed,f?.id)||!finite(f.time))return [];
 const e=f.effects||{},now=f.time/1000,out=[];
 const add=(...args)=>{const v=effect(f.id,...args);if(v)out.push(v);};
 const shots=Array.isArray(e.shots)?e.shots:[],jikiShots=Array.isArray(e.jikiShots)?e.jikiShots:[];
 let next=Math.max(sequence(f.lowerNextSequence)??0,...[...shots,...jikiShots].map(p=>sequence(p?.visualSequence)??0));
 const projectile=(p,started)=>{
  if(capture){
   if(!sequence(p.visualSequence)){p.visualSequence=++next;f.lowerNextSequence=next;}
   if(!finite(p.visualStarted))p.visualStarted=started;
  }
  return {started:finite(p.visualStarted)?p.visualStarted:started,sequence:sequence(p.visualSequence)};
 };
 for(const p of shots){
  if(!p||p.done||!point(p)||!lanes.shots.includes(p.kind))continue;
  const elapsed=finite(p.elapsed)?p.elapsed:0,meta=projectile(p,finite(p.launch)?p.launch:round(now-elapsed/(p.kind==='doru'?1000:1))),started=meta.started;
  const until=p.kind==='doru'&&p.phase==='root'&&finite(p.rootUntil)?p.rootUntil:started+(p.kind==='mato'?60:8);
  add('shots',p.kind,p,started,until,meta.sequence);
 }
 for(const p of (Array.isArray(e.jobs)?e.jobs:[])){
  const duration={root:4,punch:1.411,choke:6.328}[p?.kind];if(!duration)continue;
  add('jobs',p.kind,p,p.started,p.started+duration,p.targetId??'');
 }
 for(const p of (Array.isArray(e.flags)?e.flags:[])){
  if(!point(p)||!['1','2'].includes(p?.key)||!finite(p.until))continue;
  const duration=p.key==='1'?20:15;
  add('flags',p.key==='1'?'revolution':'deposition',p,p.until/1000-duration,p.until/1000,p.key);
 }
 for(const [key,kind,duration]of [['supaUntil','supa',5],['horuUntil','horu',30],['horuSpeedUntil','horuSpeed',6],
  ['ushiUntil','ushi',5],['wolfUntil','wolf',6],['bisonUntil','bison',30],['kobuUntil','kobu',20],['altitudeUntil','altitude',5],['invulnerableUntil','beri-separation',1.5]]){
  if(finite(e[key])&&e[key]>now)add('buffs',kind,{},e[key]-duration,e[key],key);
 }
 const a=e.action;
 if(a&&finite(a.started)){
  let duration={'neko-dash':.75,'neko-combo':.897,ushi:5/12,wolf:1.5,bison:1,ryu:2}[a.kind];
  if(a.kind==='ryu')duration=require('./ryu-system.js').timing(a.key,a.direction).duration;
  const until=finite(a.finished)?Math.min(a.started+duration,a.finished+4/12):a.started+duration;
  add('actions',a.kind,a,a.started,until,a.targetId??'');
 }
 for(const p of jikiShots){
  if(!p||p.done||!point(p))continue;
  const meta=projectile(p,finite(p.launched)?p.launched:round(now-(p.elapsed||0)));
  add('jikiShots',p.kind,p,meta.started,meta.started+2,meta.sequence);
 }
 if(e.jikiCharge)add('jikiCharge','jiki-charge',e.jikiCharge,e.jikiCharge.started,e.jikiCharge.started+6);
 if(e.genie?.hp>0)add('genie','genie',e.genie,e.genie.started,Math.min(e.genie.until,e.genie.realUntil/1000||Infinity));
 for(const food of (Array.isArray(e.food)?e.food:[]))if(point(food)&&finite(food.ready))
  add('food','food',food,Math.max(food.ready,now-60),Math.max(food.ready+.1,now+2),[food.x,food.y,food.ready].join(':'));
 return out;
}
function burstDuration(kind,event){
 if(kind==='neko-slash')return .15; // Existing leopard rework contact, not the body action.
 if(kind==='supa-slash')return require('./supa-art.js').animations.slash.duration/1000;
 if(kind==='horu-heal'){const r=require('./rank-c-system.js');return r.effects.heal.duration/r.rules.horu.healPlaybackRate/1000;}
 if(kind==='beta-burst')return require('./rank-b-system.js').effects.burst.duration/1000;
 if(kind==='bomu-impact'){
  const breath=event.key==='1',fx=require('./rank-c-expansion.js').effects[breath?'breath':'bomb'];
  return fx.frames.slice(breath?7:15).reduce((n,v)=>n+v.duration,0)/1000;
 }
 if(kind==='jiki-impact'){
  const r=require('./jiki-system.js'),mass=event.projectile==='mass',fx=r.effects[mass?'blast':'rocket'];
  return fx.frames.slice(mass?0:r.rules.flightFrames).reduce((n,v)=>n+v.duration,0)/1000;
 }
 return event.fruitId==='akuma_tori_albatroz'?5:.75;
}
function eventKind(e){
 if(['horu-heal','bomu-impact','jiki-impact','neko-slash'].includes(e.kind))return e.kind;
 if(e.fruitId==='akuma_supa_supa'&&e.key==='1')return 'supa-slash';
 if(e.fruitId==='akuma_beta_beta'&&e.key==='1')return 'beta-burst';
 if(['akuma_uma_uma','akuma_tori_albatroz','akuma_inu_dachshund'].includes(e.fruitId))return 'zoan-vfx';
 return null;
}
function sample(raw,at){return {at,...fields(raw)};}
function sanitized(f,record,now){
 const raw=record?.effect,lane=record?.lane;
 if(!raw||!finite(raw.started)||raw.started>now+.2||raw.until<=now-historySeconds)return null;
 const fresh=effect(f.id,lane,raw.kind,raw,raw.started,raw.until);if(!fresh)return null;
 fresh.effect.samples=(Array.isArray(raw.samples)?raw.samples:[]).filter(s=>finite(s?.at)&&s.at<=now+.001).slice(-maxSamples).map(s=>sample(s,s.at));
 return fresh;
}
function bounded(records,now){
 records=records.filter(r=>r.effect.until>now-historySeconds).slice(-maxEffects);
 for(const r of records){
  const s=r.effect.samples||[];let first=s.findIndex(v=>v.at>=now-historySeconds);if(first<0)first=s.length-1;
  r.effect.samples=s.slice(Math.max(0,first-1)).slice(-maxSamples);
 }
 // Leave room for the public envelope while bounding the persisted history too.
 // Account for removed JSON bytes incrementally; repeated serialization of a
 // full 48-clip history would turn a defensive bound into a slow frame reader.
 const sizes=new Map(records.map(r=>[r,Buffer.byteLength(JSON.stringify(r),'utf8')]));
 let bytes=2+Math.max(0,records.length-1)+[...sizes.values()].reduce((a,b)=>a+b,0);
 const remove=index=>{bytes-=sizes.get(records[index])+(records.length>1?1:0);records.splice(index,1);};
 while(records.length&&bytes>maxBytes-512){
  const ended=records.findIndex(r=>r.effect.until<=now);
  if(ended>=0){remove(ended);continue;}
  const long=records.find(r=>r.effect.samples.length>2);
  if(long){const removed=Buffer.byteLength(JSON.stringify(long.effect.samples.shift()),'utf8')+1;bytes-=removed;sizes.set(long,sizes.get(long)-removed);continue;}
  remove(0);
 }
 return records;
}
function observe(f,before,ctx,now,battle){
 if(!Object.hasOwn(allowed,f?.id)||!finite(now))return;
 const old=new Map((Array.isArray(f.lowerHistory)?f.lowerHistory:[]).slice(-maxEffects).map(r=>sanitized(f,r,now)).filter(Boolean).map(r=>[r.effect.visualId,r]));
 const current=collect(f,true),live=new Set(current.map(r=>r.effect.visualId));
 if(f.id==='akuma_mato_mato')for(const m of ctx.enemies||[]){
  if(!m.hasMatoMark||!finite(m.matoMarkUntil)||m.matoMarkUntil<=now*1000||!point(m))continue;
  const r=effect(f.id,'marks','mato-mark',{targetId:m.id,point:m,charges:m.matoCharges},m.matoMarkedAt/1000,m.matoMarkUntil/1000,m.id);
  if(r){current.push(r);live.add(r.effect.visualId);}
 }
 const fresh=new Map([...(before||[]),...current].map(r=>[r.effect.visualId,r]));
 for(const [key,r]of fresh){
  const v=r.effect,previous=old.get(key)?.effect,target=(ctx.enemies||[]).find(m=>m.id===v.targetId);
  if(target&&point(target)&&['jobs','marks'].includes(r.lane))v.point=point(target);
  if(!live.has(key))v.until=Math.min(v.until,now);
  const samples=previous?.samples??[],next=sample(v,now),last=samples.at(-1);
  if(!last||JSON.stringify({...last,at:0})!==JSON.stringify({...next,at:0})){
   if(last?.at===now)samples[samples.length-1]=next;else samples.push(next);
  }
  v.samples=samples;old.set(key,r);
 }
 for(const event of battle?.events||[]){
  let e=event;
  // Neko's body pose can finish between polls. Its already-confirmed damage
  // event is the contact signal; never infer extra claw hits from a cast.
  if(f.id==='akuma_neko_leopard'&&e.type==='damage'&&e.source==='fruit'&&e.fruitId===f.id&&e.amount>0){
   const target=(ctx.enemies||[]).find(m=>m.id===e.id),where=point(target);if(!where)continue;
   e={type:'fruit',fruitId:f.id,kind:'neko-slash',seq:e.seq,at:e.at,targetId:e.id,...where,point:where};
  }
  if(e.type!=='fruit'||e.fruitId!==f.id||e.seq<=(f.lowerVisualSeq??battle.peerPoseFloor??0)||!point(e))continue;
  const started=(e.at??e.startedAt)/1000,kind=eventKind(e);if(!kind||!finite(started)||started>now||started<now-historySeconds)continue;
  const r=effect(f.id,'bursts',kind,e,started,started+burstDuration(kind,e),e.seq);if(!r)continue;
  r.effect.samples=[sample(r.effect,started)];old.set(r.effect.visualId,r);
 }
 if(Number.isSafeInteger(battle?.seq))f.lowerVisualSeq=battle.seq;
 for(const [key,r]of old)if(r.lane!=='bursts'&&!live.has(key)&&r.effect.until>now)r.effect.until=now;
 f.lowerHistory=bounded([...old.values()],now);
}
function view(f,now){
 if(!Object.hasOwn(allowed,f?.id)||!finite(now))return null;
 const records=new Map();
 for(const r of (Array.isArray(f.lowerHistory)?f.lowerHistory:[]).slice(-maxEffects)){
  const clean=sanitized(f,r,now);if(clean)records.set(clean.effect.visualId,clean);
 }
 // Live effects from old saves remain visible without writing a history in a reader.
 for(const r of collect(f))if(!records.has(r.effect.visualId)&&r.effect.until>now-historySeconds){
  r.effect.samples=[sample(r.effect,f.time/1000)];records.set(r.effect.visualId,r);
 }
 const kept=bounded([...records.values()],now);if(!kept.length)return null;
 const out=empty();
 for(const {lane,effect}of kept)if(lane==='jikiCharge'||lane==='genie')out[lane]=effect;else out[lane].push(effect);
 return out;
}
function clear(f,seq=0){delete f.lowerHistory;delete f.lowerNextSequence;f.lowerVisualSeq=Number.isSafeInteger(seq)?seq:0;}
module.exports={collect,observe,view,clear,historySeconds};
