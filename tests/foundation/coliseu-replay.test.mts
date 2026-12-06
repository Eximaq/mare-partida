import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {projectColiseuActor} from '../../apps/game-server/src/characters/coliseu.js';

const require=createRequire(import.meta.url);
const C=require('../../coliseu-combat.cjs'),E=require('../../world-battle.cjs');
const characters=require('../../character-system.js'),forge=require('../../forge-system.js');
const talents=require('../../talent-system.js');
function fighters(){
 return Object.fromEntries(['challenger','defender'].map((id,index)=>{
  const classId=index?'brawler':'sword',factionId=index?'marine':'pirate',level=60;
  const stats=characters.derive({classId,level},E.catalog.classes[classId],E.catalog.factions[factionId],forge.aggregate({},[]));
  return [id,{id,name:id,classId,factionId,level,stats,baseStats:structuredClone(stats),build:talents.empty(),haki:{unlocked:false}}];
 }));
}
const startedAt=Date.parse('2026-12-06T12:00:00Z');
function rng(){let seed=104729;return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);}

test('a real fruitless replay keeps each authoritative attack pose across frames until its recorded end or replacement',()=>{
 const observations:any[]=[];
 C.simulate('challenger','defender',fighters(),{startedAt,rng:rng(),project:(actor:any,at:number,start:number)=>{
  const projected=projectColiseuActor(actor,at,start);
  const action=actor.battle.events.findLast((e:any)=>e.type==='attack'||e.type==='skill');
  if(action&&actor.hp>0&&action.seq>(actor.battle.peerPoseFloor??0)&&at>=action.startedAt&&at<action.startedAt+action.duration*1000)
   observations.push({id:actor.id,at,event:structuredClone(action),pose:projected.pose});
  return projected;
 }});
 assert.ok(observations.some(o=>o.event.type==='attack'));
 assert.ok(observations.some(o=>o.event.type==='skill'));
 const frameCounts=new Map<string,number>();
 for(const observation of observations){
  const {id,at,event,pose}=observation,key=id+':'+event.seq;
  assert.ok(pose,`${id} ${event.type} seq ${event.seq} must still be visible at ${at-startedAt}ms`);
  assert.equal(pose.startedAt,event.startedAt-startedAt);
  assert.equal(pose.duration,event.duration);
  assert.equal(pose.direction,event.direction);
  assert.equal(pose.skillIndex,event.type==='skill'?event.index:undefined);
  frameCounts.set(key,(frameCounts.get(key)??0)+1);
 }
 assert.ok([...frameCounts.values()].some(count=>count>=3),'one swing remains visible across at least three 100ms replay frames');
});

test('replay poses expire and never survive authoritative cancellation, death, or a newer action',()=>{
 let snapshot:any;
 C.simulate('challenger','defender',fighters(),{startedAt,rng:rng(),project:(actor:any)=>{
  if(!snapshot&&actor.hp>0&&actor.battle.events.some((e:any)=>e.type==='skill'))snapshot=structuredClone(actor);
  return {};
 }});
 assert.ok(snapshot);
 const action=snapshot.battle.events.findLast((e:any)=>e.type==='attack'||e.type==='skill');
 const end=action.startedAt+action.duration*1000;
 // The live engine clears its action lock for fruitless actors, independently
 // of the authoritative animation event. Playback still has that full event.
 snapshot.battle.actionLockUntil=0;
 assert.ok(projectColiseuActor(snapshot,end-1,startedAt).pose);
 assert.equal(projectColiseuActor(snapshot,end,startedAt).pose,null);
 assert.equal(projectColiseuActor(snapshot,action.startedAt-1,startedAt).pose,null);
 const cancelled=structuredClone(snapshot);cancelled.battle.peerPoseFloor=action.seq;
 assert.equal(projectColiseuActor(cancelled,end-1,startedAt).pose,null);
 const dead=structuredClone(snapshot);dead.battle.hp=0;
 assert.equal(projectColiseuActor(dead,end-1,startedAt).pose,null);
 const replaced=structuredClone(snapshot),next={...action,type:'attack',seq:action.seq+1,startedAt:action.startedAt+100,direction:'left'};
 replaced.battle.events.push(next);
 const pose=projectColiseuActor(replaced,next.startedAt+50,startedAt).pose;
 assert.ok(pose);assert.equal(pose.startedAt,next.startedAt-startedAt);assert.equal(pose.direction,'left');
 assert.equal('skillIndex' in pose,false);
});

test('real Zoan and advanced fruit replays expose authored clips and render-only timelines without changing combat',()=>{
 for(const [fruitId,expectedClips] of [['akuma_neko_leopard',['dash','attack']],['akuma_ryu_ryu',['bite','tail']],['akuma_tori_phoenix',['dash']]] as const){
  const inputs=fighters() as any;
  for(const [id,input] of Object.entries(inputs) as [string,any][]){
   input.fruitId=id==='challenger'?fruitId:'akuma_mera_mera';
   Object.assign(input.stats,{maxHP:7000,maxEnergy:2000});input.baseStats=structuredClone(input.stats);
  }
  const original=structuredClone(inputs);
  const replay=C.simulate('challenger','defender',inputs,{startedAt,rng:rng(),project:projectColiseuActor});
  assert.deepEqual(inputs,original);
  const views=replay.frames.flatMap((frame:any)=>frame.actors),clips=new Set(views.filter((a:any)=>a.id==='challenger').map((a:any)=>a.pose?.action));
  for(const clip of expectedClips)assert.ok(clips.has(clip),`${fruitId} must retain ${clip}`);
  const jobs=views.flatMap((a:any)=>a.fruitVisual?.advanced?.rankS?.jobs??[]),kinds=new Set(jobs.map((j:any)=>j.kind));
  for(const kind of ['fireFist','fireRain','pillar'])assert.ok(kinds.has(kind),`Mera ${kind} must survive projection`);
  if(fruitId==='akuma_tori_phoenix'){
   for(const kind of ['phoenixDash','phoenixTotem','phoenixEnergy'])assert.ok(kinds.has(kind),kind);
   const bare=C.simulate('challenger','defender',inputs,{startedAt,rng:rng()});
   assert.deepEqual({...replay,frames:replay.frames.map((frame:any)=>({...frame,actors:frame.actors.map(({pose:_pose,fruitVisual:_visual,rankSFreezeUntil:_freeze,...actor}:any)=>actor)}))},bare,
    'adding visual snapshots cannot change authoritative positions, hits, energy, winner, or timing');
  }
  assert.ok(jobs.length>10);
  for(const frame of replay.frames)for(const a of frame.actors){
   for(const job of a.fruitVisual?.advanced?.rankS?.jobs??[])assert.ok(job.started<=frame.atMs/1000+1e-6&&job.started>=0);
  }
 }
});

test('a real Hie replay stops showing ice when the freeze breaks even while its visual job survives',()=>{
 const inputs=fighters() as any;
 for(const [id,input] of Object.entries(inputs) as [string,any][]){
  input.fruitId=id==='challenger'?'akuma_hie_hie':'akuma_mera_mera';
  Object.assign(input.stats,{maxHP:7000,maxEnergy:2000});input.baseStats=structuredClone(input.stats);
 }
 const states=new Map<number,number>();
 const replay=C.simulate('challenger','defender',inputs,{startedAt,rng:rng(),project:(actor:any,at:number,start:number)=>{
  if(actor.id==='defender')states.set(at-start,actor.control.rankSFreezeUntil??0);
  return projectColiseuActor(actor,at,start);
 }});
 const iceFrames=replay.frames.filter((frame:any)=>frame.actors.find((a:any)=>a.id==='challenger').fruitVisual?.advanced?.rankS?.jobs.some((job:any)=>job.kind==='hieFreeze'));
 const frozen=iceFrames.filter((frame:any)=>states.get(frame.atMs)!>(startedAt+frame.atMs)/1000);
 const broken=iceFrames.filter((frame:any)=>states.get(frame.atMs)===0);
 assert.ok(frozen.length,'the real skill first freezes the opponent');
 assert.ok(broken.length,'a subsequent real hit breaks the freeze before the five-second job ends');
 for(const frame of [...frozen,...broken]){
  const defender=frame.actors.find((a:any)=>a.id==='defender');
  assert.equal(defender.rankSFreezeUntil,Math.max(0,states.get(frame.atMs)!-startedAt/1000),`freeze visual at ${frame.atMs}ms must follow authoritative target state`);
 }
});
