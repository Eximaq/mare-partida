import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {projectColiseuActor,projectColiseuRanking} from '../../apps/game-server/src/characters/coliseu.js';

const require=createRequire(import.meta.url),appearance=require('../../character-appearance.js');
const start=Date.parse('2026-12-06T12:00:00Z'),seconds=start/1000;
function actor(fruitId='akuma_uma_uma'){
 return {id:'challenger',hp:100,classId:'sword',fruitId,hero:{x:256,y:256,direction:'right'},battle:{hp:100,area:'dressrosa-colosseum',
  events:[] as any[],peerPoseFloor:0,fruit:{id:fruitId,transformed:true,effects:{} as any,advanced:null as any}}};
}
function fruitEvent(fruitId:string,extra:any={}){return {seq:1,type:'fruit',fruitId,key:'1',at:start+1000,...extra};}

test('ranking exposes the saved public portrait without saves, inventory instances or cosmetic ownership',()=>{
 const stored={power:4503,appearance96:{...appearance.defaults,hairColor:'pink',privateSave:{gold:99999}},hideHeadgear:true,
  equipment:{head:{def:12,instanceId:'secret',durability:42},coat:{def:151},akuma_no_mi:{def:30,fruitId:'secret'},bag:{def:45}},
  cosmetics:{head:'straw-hat-v3',owned:['secret'],accountId:'private'},inventory:{gold:9999},accountId:'private'};
 const row={character_id:'player',position:1,name:'Punisher',class_id:'gunner',faction_id:'government',level:27,hierarchy_tier:2,
  rating:10,wins:1,losses:0,draws:0,public_profile:stored};
 const before=structuredClone(row),view=projectColiseuRanking(row) as any;
 assert.deepEqual(view.appearance96,{...appearance.defaults,hairColor:'pink'});
 assert.equal(view.hideHeadgear,true);
 assert.deepEqual(view.equipment,{head:{def:12},coat:{def:151}});
 assert.deepEqual(view.cosmetics,{head:'straw-hat-v3'});
 assert.equal(JSON.stringify(view).includes('private'),false);
 assert.equal(JSON.stringify(view).includes('secret'),false);
 assert.deepEqual(row,before);
 const legacy=projectColiseuRanking({...row,public_profile:{power:10}}) as any;
 assert.deepEqual(legacy.equipment,{});
 assert.equal(legacy.appearance96,undefined,'legacy entries use the consumer fallback rather than an invented appearance');
});

test('confirmed short Zoan skills retain their clip, clock and facing until replaced or cancelled',()=>{
 const a=actor();a.battle.events.push(fruitEvent(a.fruitId,{startedAt:start+1000,duration:.75,direction:'left'}));
 const pose=projectColiseuActor(a,start+1200,start).pose as any;
 assert.deepEqual(pose,{startedAt:1000,duration:.75,direction:'left',weaponless:false,fruitId:a.fruitId,special:true,action:'special'});
 assert.equal(projectColiseuActor(a,start+1750,start).pose,null);
 const cancelled=structuredClone(a);cancelled.battle.peerPoseFloor=1;
 assert.equal(projectColiseuActor(cancelled,start+1200,start).pose,null);
 const dead=structuredClone(a);dead.battle.hp=0;
 assert.equal(projectColiseuActor(dead,start+1200,start).pose,null);
 const replaced=structuredClone(a);replaced.battle.events.push({type:'attack',seq:2,id:'defender',startedAt:start+1100,duration:.5,direction:'right'});
 assert.equal((projectColiseuActor(replaced,start+1200,start).pose as any)?.special,undefined);
});

test('active authored lower Zoan actions and Phoenix dash project their real clip and duration',()=>{
 const rows=[
  ['akuma_neko_leopard',{kind:'neko-dash',started:seconds+1,dx:-1,dy:0},'dash',.75],
  ['akuma_neko_leopard',{kind:'neko-combo',started:seconds+1,dx:-1,dy:0},'attack',.897],
  ['akuma_ushi_giraffe',{kind:'ushi',started:seconds+1,direction:[-1,0]},'headbutt',5/12],
  ['akuma_inu_wolf',{kind:'wolf',started:seconds+1,dx:-1,dy:0},'charge',1.5],
  ['akuma_ushi_bison',{kind:'bison',started:seconds+1,dx:-1,dy:0},'dash',.67],
  ['akuma_ryu_ryu',{kind:'ryu',key:'2',started:seconds+1,direction:'left'},'tail',require('../../ryu-system.js').timing('2','left').duration],
 ] as const;
 for(const [fruitId,state,action,duration] of rows){
  const a=actor(fruitId);a.battle.fruit.effects.action=state;a.battle.events.push(fruitEvent(fruitId));
  const pose=projectColiseuActor(a,start+1100,start).pose as any;
  assert.ok(pose,fruitId);assert.equal(pose.action,action);assert.equal(pose.duration,duration);assert.equal(pose.startedAt,1000);assert.equal(pose.direction,'left');
  const cancelled=structuredClone(a);cancelled.battle.peerPoseFloor=1;
  assert.equal(projectColiseuActor(cancelled,start+1100,start).pose,null);
 }
 const phoenix=actor('akuma_tori_phoenix');phoenix.battle.events.push(fruitEvent(phoenix.fruitId));
 phoenix.battle.fruit.advanced={rankS:{jobs:[{kind:'phoenixDash',started:seconds+1,duration:.7,until:seconds+1.7,direction:[-1,0],origin:{x:256,y:256}}]}};
 const pose=projectColiseuActor(phoenix,start+1100,start).pose as any;
 assert.equal(pose?.action,'dash');assert.equal(pose.duration,.7);assert.equal(pose.direction,'left');
});

test('a human fruit impact does not erase the remaining unarmed wind-down',()=>{
 const a=actor('akuma_mera_mera');a.battle.fruit.transformed=false;
 Object.assign(a.battle.fruit,{castVisual:{id:a.fruitId,key:'1',area:a.battle.area,started:start+1000,until:start+1800,direction:'left'}});
 a.battle.events.push(fruitEvent(a.fruitId,{type:'fruitPose',startedAt:start+1000,duration:.8,direction:'left'}),fruitEvent(a.fruitId,{seq:2,at:start+1400}));
 assert.deepEqual(projectColiseuActor(a,start+1500,start).pose,{startedAt:1000,duration:.8,direction:'left',weaponless:true});
 assert.equal(projectColiseuActor(a,start+1800,start).pose,null);
 a.battle.events.push({type:'attack',seq:3,id:'defender',startedAt:start+1500,duration:.5,direction:'right'});
 assert.deepEqual(projectColiseuActor(a,start+1600,start).pose,{startedAt:1500,duration:.5,direction:'right',weaponless:false},'a newer authored attack replaces a lingering cast visual');
});

test('class actions without start events animate from wind-up through impact and stop at the lock boundary',()=>{
 const a=actor('akuma_mera_mera'),b=a.battle as any;
 b.fruit.transformed=false;
 b.actionLockUntil=start+800;
 b.pending={targetId:'defender',pose:{startedAt:start+300,duration:.5,direction:'left',impactRatio:.5}};
 const windup=projectColiseuActor(a,start+400,start).pose;
 assert.deepEqual(windup,{startedAt:300,duration:.5,direction:'left',weaponless:false,hitRatio:.5});
 delete b.pending;
 b.events.push({type:'damage',seq:1,at:start+550,id:'defender',amount:12,source:'basic'});
 assert.deepEqual(projectColiseuActor(a,start+600,start,{pose:windup,poseFloor:0}).pose,windup);
 assert.equal(projectColiseuActor(a,start+800,start,{pose:windup,poseFloor:0}).pose,null);

 b.actionLockUntil=start+1550;
 b.skillJob={targetId:'defender',pose:{index:1,startedAt:start+900,duration:.65,direction:'right'}};
 const skill=projectColiseuActor(a,start+1000,start,{pose:windup,poseFloor:0}).pose;
 assert.deepEqual(skill,{startedAt:900,duration:.65,direction:'right',weaponless:false,skillIndex:1,self:false});
 delete b.skillJob;
 b.events.push({type:'miss',seq:2,at:start+1250,id:'defender',source:'class'});
 assert.deepEqual(projectColiseuActor(a,start+1350,start,{pose:skill,poseFloor:0}).pose,skill);
 b.actionLockUntil=0;
 assert.equal(projectColiseuActor(a,start+1400,start,{pose:skill,poseFloor:0}).pose,null);
});

test('fruitless duel swings remain visible when the fruit tick clears the lock',()=>{
 const a=actor(),b=a.battle as any;
 b.fruit={id:null,transformed:false};
 b.actionLockUntil=0;
 b.pending={targetId:'defender',pose:{startedAt:start+300,duration:.5,direction:'right'}};
 const pose=projectColiseuActor(a,start+400,start).pose;
 assert.deepEqual(pose,{startedAt:300,duration:.5,direction:'right',weaponless:false});
 delete b.pending;
 b.events.push({type:'damage',seq:1,at:start+550,id:'defender',amount:12,source:'basic'});
 assert.deepEqual(projectColiseuActor(a,start+600,start,{pose,poseFloor:0}).pose,pose);
 b.peerPoseFloor=1;
 assert.equal(projectColiseuActor(a,start+700,start,{pose,poseFloor:0}).pose,null);
});

test('advanced fruit visuals contain only bounded render fields and use replay-relative seconds',()=>{
 const a=actor('akuma_mera_mera');a.battle.fruit.advanced={room:{x:64,y:64,started:seconds,until:seconds+30,realUntil:start+30000},
  jobs:[{kind:'gamma',started:seconds+1,duration:1.8,direction:[1,0],origin:{x:64,y:64},point:{x:80,y:64},targetId:'defender',power:9999,token:'secret',hitIds:new Set(['private'])}],
  trails:[{x:64,y:64,to:{x:80,y:64},started:seconds+1}],
  expansion:{dome:{started:seconds,until:seconds+10,realUntil:start+10000},jobs:[{kind:'tamaito',started:seconds+1,direction:[1,0],origin:{x:64,y:64},targetId:'defender',shots:[{released:seconds+1.05,hit:false,attack:999}]}],
   fields:[{kind:'gas',started:seconds,until:seconds+4,tiles:[{x:64,y:64,power:99}],token:'secret'}],dots:[{kind:'severe',targetId:'defender',until:seconds+4,power:99}]},
  rankS:{time:seconds,jobs:[{id:3,kind:'fireRain',started:seconds+1,duration:1.1,until:seconds+2.1,origin:{x:64,y:64},direction:[1,0],shots:[{released:seconds+1.1,top:0,point:{x:80,y:64},hit:false,power:99}],elemental:999,ticks:new Map([['private',1]])}],burns:[{targetId:'defender',started:seconds,until:seconds+4,power:999}],regenAt:seconds+1}};
 const before=structuredClone(a),visual=(projectColiseuActor(a,start+1200,start) as any).fruitVisual;
 assert.ok(visual?.advanced);const s=visual.advanced;
 assert.equal(s.jobs[0].started,1);assert.equal(s.room.until,30);assert.equal(s.rankS.time,0);
 assert.ok(Math.abs(s.rankS.jobs[0].shots[0].released-1.1)<1e-6);
 assert.equal(s.expansion.jobs[0].shots[0].hit,false);assert.deepEqual(s.expansion.fields[0].tiles,[{x:64,y:64}]);
 assert.deepEqual(s.expansion.dots,[{kind:'severe',targetId:'defender'}]);
 for(const forbidden of ['secret','private','power','elemental','token','wear','hitIds','ticks','regenAt','realUntil'])assert.equal(JSON.stringify(visual).includes(forbidden),false,forbidden);
 assert.deepEqual(a,before,'projection does not step or rewrite authoritative fruit state');
});
