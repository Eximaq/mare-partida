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
