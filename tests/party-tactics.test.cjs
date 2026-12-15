const {test}=require('node:test');
const assert=require('node:assert/strict');
const E=require('../world-battle.cjs'),Party=require('../party-battle.cjs'),C=require('../character-system.js');

// An unobstructed arena isolates decisions; movement still runs through the
// same path/follow contract used by the authoritative navigation adapter.
const nav={map:{width:3000,height:3000,spawn:{x:0,y:0}},walkable:()=>true,clear:()=>true,projectileClear:()=>true,
 path:(_from,to)=>[{x:to.x,y:to.y}],
 follow(actor,path,speed,dt){let left=speed*dt;while(path.length&&left>0){const p=path[0],d=Math.hypot(p.x-actor.x,p.y-actor.y),n=Math.min(d,left);if(d){actor.x+=(p.x-actor.x)*n/d;actor.y+=(p.y-actor.y)*n/d;}left-=n;if(n===d)path.shift();else break;}}};
function fixture(roles=['dps','dps'],classes=roles.map(()=> 'sword')){
 const actors=roles.map((role,i)=>{
  const classId=classes[i],stats={...C.derive({classId,level:20,attributes:C.empty()},E.catalog.classes[classId],E.catalog.factions.pirate,{attack:0,defense:0,hp:0}),maxHP:2000,maxEnergy:500,healthRegen:0,vitalityHealthRegen:0,vitalityRegenRate:0,accuracy:1,crit:0,evasion:0};
  const b=E.create('beach',stats,1000,()=>.5);Object.assign(b,{auto:true,autoSkills:false,attackClock:100});
  return {id:'actor-'+i,role,b,hero:{x:0,y:0,direction:'right'},stats,baseStats:stats,classId,factionId:'pirate',level:20,connected:true,lastSeen:1000};
 });
 const template=actors[0].b.mobs[0];
 const mobs=[120,160].map((x,i)=>({...structuredClone(template),id:'enemy-'+i,spawnId:'slot-'+i,x,y:0,anchorX:x,anchorY:0,hp:5000,maxHP:5000,attack:0,defense:0,magicDefense:0,evasion:0,speed:0,attackClock:100,patrolClock:100}));
 const room={id:'room',kind:'hunt',area:'beach',mobs,hunts:actors[0].b.hunts,leaderId:actors[0].id,targetPolicy:'varied'};
 for(const actor of actors){actor.b.mobs=mobs;actor.b.targetId=mobs[0].id;}
 let now=1000;
 const step=(dt=.05)=>Party.step(room,actors,{nav,now:now+=dt*1000,dt,rng:()=>.5,populate:false});
 return {actors,mobs,room,step};
}

test('varied targets distributes automatic members instead of converging on the nearest enemy',()=>{
 const f=fixture();f.step();
 assert.deepEqual(f.actors.map(a=>a.b.targetId),['enemy-0','enemy-1']);
});
test('same target follows the captain selection without taking manual control from the captain',()=>{
 const f=fixture();f.room.targetPolicy='same';f.actors[0].b.auto=false;f.actors[0].b.targetId='enemy-1';f.step();
 assert.deepEqual(f.actors.map(a=>a.b.targetId),['enemy-1','enemy-1']);
 assert.equal(f.actors[0].b.auto,false);assert.deepEqual(f.actors[0].hero,{x:0,y:0,direction:'right'});
});
test('lowest health targets remaining HP rather than proximity or missing health percentage',()=>{
 const f=fixture();f.room.targetPolicy='lowest_hp';Object.assign(f.mobs[0],{hp:50,maxHP:1000});Object.assign(f.mobs[1],{hp:20,maxHP:30});f.step();
 assert.deepEqual(f.actors.map(a=>a.b.targetId),['enemy-1','enemy-1']);
});
test('a coordinated retarget preserves an attack already in flight and excludes dead or returning enemies',()=>{
 const f=fixture();f.room.targetPolicy='lowest_hp';f.mobs[1].hp=1;
 const actor=f.actors[0];actor.b.pending={targetId:'enemy-0',remaining:.6};actor.b.actionLockUntil=1600;
 f.step();assert.equal(actor.b.pending.targetId,'enemy-0');assert.equal(actor.b.targetId,'enemy-0');
 f.mobs[1].returning=true;f.actors[1].b.targetId=null;f.step();assert.equal(f.actors[1].b.targetId,'enemy-0');
});
test('tank advances into the front line while the same class in DPS keeps its normal attack distance',()=>{
 const tank=fixture(['tank'],['cyborg']),dps=fixture(['dps'],['cyborg']);
 for(const f of [tank,dps]){f.room.mobs.splice(1);f.mobs[0].x=55;f.mobs[0].reach=40;f.step();}
 assert(tank.actors[0].hero.x>0,'tank must approach at normal navigation speed');
 assert.equal(dps.actors[0].hero.x,0,'DPS may already attack from its real range');
 assert.equal(tank.actors[0].stats.range,dps.actors[0].stats.range,'a role must not grant range');
});
test('mage keeps distance earlier than DPS while remaining inside the class range',()=>{
 const mage=fixture(['mage'],['strategist']),dps=fixture(['dps'],['strategist']);
 for(const f of [mage,dps]){f.room.mobs.splice(1);f.mobs[0].x=110;f.step();}
 assert(mage.actors[0].hero.x<0);assert.equal(dps.actors[0].hero.x,0);
 assert(Math.hypot(mage.actors[0].hero.x-110,mage.actors[0].hero.y)<mage.actors[0].stats.range);
});
test('mage prioritizes an available area spell for a cluster and pays the original skill cost',()=>{
 const f=fixture(['mage'],['strategist']),a=f.actors[0];a.b.autoSkills=true;
 const energy=a.b.energy;f.step();
 assert.equal(a.b.skillJob?.index,1);assert(a.b.cooldowns[1]>0);assert.equal(a.b.cooldowns[0],0);
 assert(a.b.energy>=energy-28&&a.b.energy<energy-27,'the area spell must consume its canonical mana');
});
test('tank uses its owned protection proactively when it is already taking enemy focus',()=>{
 const f=fixture(['tank'],['cyborg']),a=f.actors[0];f.room.mobs.splice(1);Object.assign(f.mobs[0],{x:55,engaged:true,partyTargetId:a.id});a.b.autoSkills=true;f.step();
 assert.equal(a.b.skillJob?.index,1);assert(a.b.cooldowns[1]>0);assert.equal(a.b.cooldowns[0],0);
});
test('support approaches a wounded ally outside healing range and heals with its existing ability',()=>{
 const f=fixture(['support','dps'],['healer','sword']),support=f.actors[0],ally=f.actors[1];
 support.b.autoSkills=true;ally.b.auto=false;ally.b.hp=300;ally.hero.x=350;f.mobs.forEach((m,i)=>m.x=-100-i*30);
 f.step();assert(support.hero.x>0,'support must move toward the wounded member');assert(!support.b.skillJob,'do not spend the approach window on an unrelated buff');
 for(let i=0;i<65;i++)f.step();
 assert(ally.b.hp>300,'the native healing ability must reach the ally');
 assert(support.b.cooldowns[0]>0);assert(support.b.energy<500);
});
test('manual and disconnected actors keep their own intent and never receive role movement',()=>{
 const f=fixture(['tank','support'],['cyborg','healer']);f.actors[0].b.auto=false;f.actors[1].connected=false;
 f.room.targetPolicy='lowest_hp';f.mobs[1].hp=1;f.step();
 assert(f.actors.every(a=>a.b.targetId==='enemy-0'));assert(f.actors.every(a=>a.hero.x===0&&a.hero.y===0));
});
test('a support assignment also reaches and heals its Party ally inside a Chronicles encounter',()=>{
 const R=require('../chronicles-rules.cjs'),S=require('../chronicles-battle.cjs');
 const f=fixture(['support','dps'],['healer','sword']),room=R.createRoom('benn-beckman','chronicles-party',2,1000),boss=room.mobs[0];
 room.targetPolicy='same';room.leaderId=f.actors[0].id;
 boss.speed=0;boss.chronicles.nextBasic=100000;for(const key of Object.keys(boss.chronicles.cooldowns))boss.chronicles.cooldowns[key]=100000;
 const [support,ally]=f.actors;support.hero={x:boss.x-300,y:boss.y+100,direction:'right'};ally.hero={x:boss.x+100,y:boss.y+100,direction:'right'};
 for(const a of f.actors)Object.assign(a.b,{area:'santuario-poneglyphs',chroniclesInstanceId:room.id,mobs:room.mobs,targetId:boss.id});
 ally.b.auto=false;ally.b.hp=300;support.b.autoSkills=true;
 S.step(room,f.actors,{nav,now:1050,dt:.05,rng:()=>.5});assert(support.hero.x>boss.x-300,'the Chronicles adapter must carry the assigned role');
 for(let i=1;i<=80;i++)S.step(room,f.actors,{nav,now:1050+i*50,dt:.05,rng:()=>.5});
 assert(ally.b.hp>300);assert(room.contributions[support.id].healing>0);
 assert.equal(room.contributions[ally.id].healing,0,'role changes must not create passive reward credit');
});
test('the preceding live combat signature promotes without changing wounds, cooldowns or an active impact',()=>{
 const f=fixture(['dps']),b=E.create('beach',f.actors[0].stats,1000,()=>.5);b.rulesHash='f714d6ebd9c37b9767839c0c98268559a611824e888501282342bd7ca9ac3518';
 b.hp=310;b.cooldowns=[3.2,8.7];b.pending={targetId:b.mobs[0].id,remaining:.3};b.partyInstanceId='room';b.mobs[0].hp=Math.floor(b.mobs[0].maxHP/2);
 const expected=structuredClone({...b,rulesHash:E.rulesHash});E.upgradeBalance(b);assert.deepEqual(b,expected);
});

test('one real Party cast heals the whole group and the next protects it without touching absent members',()=>{
 const f=fixture(['support','dps','tank','dps'],['healer','sword','cyborg','gunner']);
 const [healer,sword,tank,absent]=f.actors;
 for(const a of f.actors){a.b.auto=false;a.b.partyInstanceId=f.room.id;a.b.hp=300;}
 absent.connected=false;
 const cast=index=>{
  assert.equal(E.skill(healer.b,index,{...healer,nav,now:1000+index*1500}),true);
  f.step(1);f.step(.5);
 };
 cast(0);
 for(const actor of [healer,sword,tank])assert.ok(actor.b.hp>390,actor.id+' should be healed');
 assert.equal(absent.b.hp,300);
 cast(1);
 for(const actor of [healer,sword,tank])assert.ok(actor.b.guard>6&&actor.b.blessing>6,actor.id+' should be blessed');
 assert.equal(absent.b.blessing,0);
 assert.equal(healer.b.events.filter(e=>e.type==='skill').length,2);
});
