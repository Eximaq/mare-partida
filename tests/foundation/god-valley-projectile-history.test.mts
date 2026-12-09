import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {publicRecentImpacts,publicRecentAttackPoses} from '../../apps/game-server/src/characters/peer-appearance.js';
const require=createRequire(import.meta.url),E=require('../../world-battle.cjs'),C=require('../../character-system.js');
const Visuals=require('../../projectile-visuals.cjs');
require('../../combat-vfx.js');const UI=require('../../apps/account-client/game-ui.js');
const sampled=Date.parse('2026-12-03T21:00:01Z');
const world:any={mapId:'good-valley',area:'good-valley',direction:'right',serverNow:new Date(sampled).toISOString()};

test('God Valley public impacts retain a class projectile followed by damage in one frame without private combat data',()=>{
 const battle={hp:100,peerPoseFloor:0,events:[
  {seq:1,type:'projectile',id:'enemy',kind:'mage',x:600,y:700,source:'class',index:0,attackSeq:8,at:sampled-200,token:'private',power:900},
  {seq:2,type:'damage',id:'enemy',source:'class',index:0,attackSeq:8,at:sampled-100,amount:90,critical:false,inventory:{private:true}},
  {seq:3,type:'projectile',id:'enemy',kind:'admin',x:600,y:700,at:sampled-50},
  {seq:4,type:'projectile',id:'enemy',kind:'gunner',x:NaN,y:700,at:sampled-50},
  {seq:5,type:'projectile',id:'enemy',kind:'gunner',x:600,y:700,at:sampled+1}
 ]};
 assert.deepEqual(publicRecentImpacts(battle,world),[
  {seq:1,type:'projectile',id:'enemy',amount:undefined,critical:false,at:sampled-200,attackSeq:8,source:'class',skillIndex:0,kind:'mage',x:600,y:700},
  {seq:2,type:'damage',id:'enemy',amount:90,critical:false,at:sampled-100,attackSeq:8,source:'class',skillIndex:0}
 ]);
 battle.peerPoseFloor=2;
 assert.deepEqual(publicRecentImpacts(battle,world),[],'cancelled, future or malformed releases cannot be replayed');
});

function barrage(retain=true){
 const stats=C.derive({classId:'gunner',level:30,attributes:C.empty()},E.catalog.classes.gunner,E.catalog.factions.pirate,{attack:0,defense:0,hp:0});
 const battle=E.create(null,stats,sampled-1000),hero={x:600,y:800,direction:'right'},hits:any[]=[];
 Object.assign(battle,{godValleyInstanceId:'god-valley:fixture:1',area:'good-valley',energy:1000,auto:false,autoSkills:false,targetId:'enemy-0',
  mobs:Array.from({length:15},(_,i)=>({id:'enemy-'+i,alive:true,hp:10000,maxHP:10000,x:630+i,y:800,defense:0,magicDefense:0,evasion:0}))});
 if(!retain)delete battle.godValleyInstanceId;
 const context={stats,baseStats:stats,classId:'gunner',factionId:'pirate',level:30,hero,now:sampled-1000,dt:.05,rng:()=>.5,
  shared:{actorId:'gunner',owns:()=>false},pvp:{hit:(target:any,amount:number)=>hits.push([target.id,amount])},
  nav:{map:{width:3840,height:3072,spawn:hero},walkable:()=>true,projectileClear:()=>true}};
 assert.ok(E.skill(battle,1,context),'the real Rajada de Estilhaços must start');
 for(let i=1;i<=20;i++)E.step(battle,{...context,now:sampled-1000+i*50});
 return {battle,hero,hits,context};
}

test('a real fifteen-target Rajada keeps every launch, result and skill pose after the ordinary event ring wraps',()=>{
 const {battle,hero,hits}=barrage(),before=structuredClone(battle),events=publicRecentImpacts(battle,world);
 assert.equal(hits.length,15);assert.equal(new Set(hits.map(hit=>hit[0])).size,15);
 assert.equal(battle.events.length,24,'the ordinary combat event ring keeps its original limit');
 assert.equal(events.filter(e=>e.type==='projectile').length,15);
 assert.equal(events.filter(e=>e.type==='damage').length,15);
 assert.equal(publicRecentAttackPoses(battle,world,'gunner').filter((p:any)=>p.skillIndex===1).length,1);
 const actors=new Map([['gunner',{id:'gunner',classId:'gunner',...hero}],...battle.mobs.map((m:any)=>[m.id,m])]);
 const release=events.find(e=>e.type==='projectile')!;
 const shots=UI.recordedProjectiles(events,actors,release.at+60,{sourceId:'gunner'});
 assert.equal(shots.length,15,'the real presentation renderer receives all fifteen trajectories');
 assert.ok(shots.every((shot:any)=>shot.phase==='flight'));
 const owner=UI.battlePresentationEvents(battle,sampled);
 assert.equal(owner.filter((e:any)=>e.type==='projectile').length,15,'the owner also receives releases lost from the ordinary ring');
 assert.equal(owner.filter((e:any)=>e.type==='damage').length,15,'merging history cannot duplicate confirmed outcomes');
 assert.equal(owner.filter((e:any)=>e.type==='skill'&&e.index===1).length,1);
 const readyAt=UI.createOnlineImpactClock(events,actors,{sourceId:'gunner'}),timeline=UI.createPeerAttackPresentation(0);
 timeline.update([],new Date(sampled-1000).toISOString(),sampled-1000);
 timeline.update([],world.serverNow,sampled,events);
 assert.equal(timeline.takeImpacts(release.at+60,readyAt).filter((e:any)=>['damage','miss'].includes(e.type)).length,0,'none of the fifteen numbers can precede its visible flight');
 assert.equal(timeline.takeImpacts(sampled,readyAt).length,15);
 assert.equal(timeline.takeImpacts(sampled,readyAt).length,0,'a repeated frame cannot emit the barrage numbers twice');
 assert.deepEqual(battle,before,'projection and drawing must not calculate damage or mutate the battle');
 const restored=JSON.parse(JSON.stringify(battle));
 assert.deepEqual(publicRecentImpacts(restored,world),events,'the visual history survives persistence/reload');
 restored.rulesHash='8c1a00f0d5e307447845cd83ea6c2ff9c0a80826fe69426b6b9c49b54dc1e8d4';
 E.upgradeBalance(restored);assert.deepEqual(restored,JSON.parse(JSON.stringify(before)));
 E.step(restored,{...barrage().context,now:sampled,dt:0,rng:()=>{throw Error('reading a saved result must not reroll damage');},
  pvp:{hit:()=>{throw Error('reading a saved result must not deal damage again');}}});
 assert.deepEqual(publicRecentImpacts(restored,world),events);
});

test('retaining the real barrage changes no combat result, energy, cooldown, target state or ordinary event',()=>{
 const retained=barrage(),control=barrage(false);
 delete retained.battle.projectileVisuals;delete retained.battle.godValleyInstanceId;
 assert.deepEqual(retained.hits,control.hits);
 assert.deepEqual(retained.battle,control.battle);
});

test('even an oversized persisted history is bounded and stripped of private data before publication and storage',()=>{
 const {battle,context}=barrage(),template=battle.projectileVisuals.shots[0];
 battle.seq=4000;
 battle.projectileVisuals.shots=Array.from({length:1000},(_,i)=>({
  launch:{...template.launch,seq:100+i*2,id:'x'.repeat(128),token:'private',power:123,job:{secret:'private'}},
  outcome:{...template.outcome,seq:101+i*2,id:'x'.repeat(128),inventory:{secret:'private'}}
 }));
 const published=Visuals.view(battle,sampled);
 assert.equal(published.events.filter((e:any)=>e.type==='projectile').length,Visuals.maxShots);
 assert.equal(published.events.filter((e:any)=>e.type==='damage').length,Visuals.maxShots);
 assert.ok(!/private|token|inventory|power/.test(JSON.stringify(published)));
 E.step(battle,{...context,now:sampled,dt:0});
 assert.equal(battle.projectileVisuals.shots.length,Visuals.maxShots);
 assert.ok(Buffer.byteLength(JSON.stringify(battle.projectileVisuals),'utf8')<=Visuals.maxBytes);
 assert.ok(battle.projectileVisuals.poses.length<=Visuals.maxPoses);
 assert.ok(!/private|token|inventory|power/.test(JSON.stringify(battle.projectileVisuals)));
});

test('the barrage history expires, cancels, and cannot project into a different arena',()=>{
 const {battle,context}=barrage();
 assert.equal(publicRecentImpacts(battle,world).filter(e=>e.type==='projectile').length,15);
 const later={...world,serverNow:new Date(sampled+4000).toISOString()};
 assert.deepEqual(publicRecentImpacts(battle,later),[]);
 E.step(battle,{...context,now:sampled+4000});
 assert.ok(!battle.projectileVisuals,'expired history is removed from persisted battle state too');
 const cancelled=barrage().battle;E.cancel(cancelled);assert.deepEqual(publicRecentImpacts(cancelled,world),[]);
 const foreign=barrage().battle;foreign.godValleyInstanceId='god-valley:fixture:2';
 assert.deepEqual(publicRecentImpacts(foreign,world),[],'an old room history cannot follow a changed instance identity');
 assert.equal(UI.battlePresentationEvents(foreign,sampled),foreign.events,'owner history also requires the same arena identity');
});
