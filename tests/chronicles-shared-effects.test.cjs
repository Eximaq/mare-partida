'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const E=require('../world-battle.cjs'),R=require('../chronicles-rules.cjs'),S=require('../chronicles-battle.cjs');
const F=require('../tools/class-balance/fixtures.cjs');
const nav=require('../world-catalog.cjs').load().navigation('santuario-poneglyphs');
function actor(room,id,classId='sword',build={nodes:{},keystone:null,ultimate:null},auto=false,level=60){
  const f=F.fighter(classId,id,{level,build}),b=E.create(null,f.stats,1000,()=>.5);
  Object.assign(b,{area:'santuario-poneglyphs',chroniclesInstanceId:room.id,mobs:room.mobs,auto,autoSkills:false,targetId:room.mobs[0].id});
  return {...f,b,connected:true,hero:{x:748,y:480},preferences:{autoHealthPotion:false,autoManaPotion:false}};
}
test('poison belongs to its attacker, never to the inactive participant driving the shared clock',()=>{
  const room=R.createRoom('benn-beckman','poison-owner',2,1000),idle=actor(room,'idle'),rogue=actor(room,'rogue','rogue',{nodes:{},keystone:'poison',ultimate:null},true);
  for(let i=1;i<=3;i++)S.step(room,[idle,rogue],{nav,now:1000+i*1000,dt:1,rng:()=>.5});
  assert.equal(room.contributions.idle.damage,0);
  assert.ok(room.contributions.rogue.damage>0);
  assert.equal(room.mobs[0].talentPoison.ownerId,'rogue');
});
test('EMP and burn share one real clock in solo and Party, with damage credited to the effect owner',()=>{
  for(const count of [1,4]){
    const room=R.createRoom('benn-beckman','effect-clock-'+count,count,1000),m=room.mobs[0];
    const actors=Array.from({length:count},(_,i)=>actor(room,'a'+i)),owner=actors.at(-1);
    m.empRemaining=10;m.ultimateBurn={remaining:4,clock:0,power:1000,ownerId:owner.id};
    S.step(room,actors,{nav,now:2000,dt:1,rng:()=>.5});
    assert.ok(Math.abs(m.empRemaining-9)<1e-8);
    assert.ok(Math.abs(m.ultimateBurn.remaining-3)<1e-8);
    assert.equal(room.contributions[owner.id].damage,500);
    for(const a of actors.filter(a=>a!==owner))assert.equal(room.contributions[a.id].damage,0);
  }
});
test('an effect without a recorded owner cannot create reward participation for another player',()=>{
  const room=R.createRoom('benn-beckman','unowned-effect',1,1000),a=actor(room,'idle');
  room.mobs[0].ultimateBurn={remaining:4,clock:0,power:1000};
  S.step(room,[a],{nav,now:2000,dt:1,rng:()=>.5});
  assert.equal(room.contributions.idle.damage,0);
});
test('reactive EMP protecting a living ally counts as support through the incoming damage pipeline',()=>{
  const room=R.createRoom('bon-clay','emp-support',2,1000);
  const tank=actor(room,'tank','cyborg',{nodes:{},keystone:null,ultimate:'emp'},false,180),other=actor(room,'other','sword',{nodes:{},keystone:null,ultimate:null},false,180);
  tank.b.hp=tank.stats.maxHP*.5+1;
  S.beginAction(room.mobs[0],[tank,other],R.getGuardian('bon-clay').basicAttack,1000,nav);
  S.step(room,[tank,other],{nav,now:1250,dt:.25,rng:()=>0});
  assert.ok(room.mobs[0].empRemaining>0);
  assert.ok(room.contributions.tank.support>0);
  assert.equal(room.contributions.other.support,0);
});
test('taunt preserves the fixed area of an already announced guardian attack',()=>{
  const room=R.createRoom('benn-beckman','taunt-warning',2,1000),m=room.mobs[0],target=actor(room,'target'),tank=actor(room,'tank','cyborg');
  tank.hero.x=790;m.partyTargetId=target.id;
  S.beginAction(m,[target,tank],R.getGuardian('benn-beckman').skills[0],1000,nav);
  const announced=structuredClone(m.telegraph.shapes);
  assert.equal(E.skill(tank.b,0,{...tank,nav,now:1000,rng:()=>.5,shared:{actorId:tank.id,owns:()=>false}}),true);
  S.step(room,[target,tank],{nav,now:1600,dt:.6,rng:()=>.5});
  assert.equal(m.action.skillId,'haki-shot');assert.equal(m.chroniclesAction.phase,'windup');
  assert.deepEqual(m.telegraph?.shapes,announced);
});
