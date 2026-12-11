'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {create}=require('../duel-peer-combat.js');
const target={id:'self',x:100,y:100,hp:900,alive:true};
const lookup=id=>id==='self'?target:null;
const peer=(events=[],at=1400)=>({id:'peer',instanceId:'duel-1',classId:'gunner',x:100,y:260,hp:1000,
 world:{mapId:'dressrosa-colosseum',serverNow:new Date(at).toISOString()},combatEvents:events});
const shot=(seq=1,at=1200,attackSeq=11)=>({seq,type:'projectile',at,attackSeq,id:'self',kind:'gunner',x:100,y:260,source:'basic'});
const impact=(seq=2,at=1300,attackSeq=11)=>({seq,type:'damage',at,attackSeq,id:'self',source:'basic',amount:101});
test('a launch and impact between snapshots play on the buffered clock exactly once',()=>{
 const p=create(),who=peer([shot(),impact()]);p.update(who,500);
 assert.deepEqual(p.sample(who,1199,lookup),[]);assert.equal(p.sample(who,1200,lookup)[0].phase,'flight');
 assert.equal(p.sample(who,1250,lookup)[0].phase,'flight');assert.equal(p.sample(who,1300,lookup)[0].phase,'impact');
 assert.deepEqual(p.sample(who,5000,lookup),[]);p.update(who,600);assert.deepEqual(p.sample(who,5100,lookup),[]);
});
test('north shots use weapon origins, chest destinations and the correct class projectile',()=>{
 const p=create(),who=peer([{...shot(),source:'class',skillIndex:0}],1250);p.update(who,100);
 const options={origin:()=>({x:112,y:220}),targetPoint:()=>({x:100,y:70}),weaponStyle:()=> 'weapon-4'};
 const [shown]=p.sample(who,1200,lookup,options);
 assert.deepEqual(shown.origin,{x:112,y:220});assert.equal(shown.kind,'disparoPreciso');assert.ok(shown.angle<0);
 assert.equal(shown.weaponStyle,null,'authored class palette must not be recolored as a basic');
 assert.deepEqual(p.sample(who,1200,lookup,options)[0].origin,{x:112,y:220});
});
test('a late confirmed short shot recovers once without inventing or repeating a hit',()=>{
 const p=create(),who=peer([shot(),impact()]);p.update(who,500);
 assert.equal(p.sample(who,1500,lookup)[0].phase,'flight');assert.equal(p.sample(who,1600,lookup)[0].phase,'impact');
 assert.deepEqual(p.sample(who,5000,lookup),[]);p.update(who,600);assert.deepEqual(p.sample(who,5100,lookup),[]);
 const unconfirmed=create(),other=peer([shot()],1500);unconfirmed.update(other,100);
 assert.notEqual(unconfirmed.sample(other,3000,lookup)[0]?.phase,'impact');
});
test('confirmed misses close visuals and changing duel instances removes previous projectiles',()=>{
 const p=create(),who=peer([shot(),{...impact(),type:'miss'}]);p.update(who,100);
 assert.equal(p.sample(who,1200,lookup).length,1);assert.deepEqual(p.sample(who,1300,lookup),[]);
 const old=peer([shot(3,1500,12)],1550);p.update(old,200);assert.equal(p.sample(old,1500,lookup).length,1);
 const next={...peer([],1550),instanceId:'duel-2'};p.update(next,300);
 assert.deepEqual(p.sample(old,1600,lookup),[]);assert.deepEqual(p.sample(next,1600,lookup),[]);
});
test('presentation bounds memory and refuses stale snapshots and unconfirmed target hits',()=>{
 const p=create(),who=peer(Array.from({length:90},(_,i)=>shot(i+1,1200,i+1)),1300);p.update(who,200);
 assert.equal(p.sample(who,1200,lookup).length,32);
 p.update(peer([shot(1000,1200,1000)],1300),100);assert.equal(p.sample(who,1210,lookup).some(s=>s.attackSeq===1000),false);
 assert.deepEqual(p.sample(who,10000,lookup),[]);p.clear();assert.deepEqual(p.sample(who,10001,lookup),[]);
});
test('draw forwards confirmed shots to the weapon renderer without changing gameplay state',()=>{
 const p=create(),who=peer([shot()],1300),before=JSON.stringify({who,target}),calls=[],old=globalThis.MareClassWeaponVfx;
 globalThis.MareClassWeaponVfx={projectile(ctx,visual,options){calls.push({ctx,visual,options});return true;}};
 try{p.update(who,100);const ctx={};assert.equal(p.draw(ctx,who,1200,lookup),1);assert.equal(calls[0].ctx,ctx);
  assert.deepEqual(calls[0].visual.origin,calls[0].options.origin);assert.equal(JSON.stringify({who,target}),before);
 }finally{globalThis.MareClassWeaponVfx=old;}
});
test('an unavailable target is skipped before asking for its chest anchor',()=>{
 const p=create(),who=peer([shot()]);p.update(who,100);
 assert.deepEqual(p.sample(who,1200,()=>null,{targetPoint(){throw Error('no target');}}),[]);
});
test('secondary shots keep the confirmed previous-hit origin instead of the shooter muzzle',()=>{
 const p=create(),who=peer([{...shot(),source:'talent',x:145,y:180}]);p.update(who,100);
 const [shown]=p.sample(who,1200,lookup,{origin(){throw Error('talent is not fired from the weapon');}});
 assert.deepEqual(shown.origin,{x:145,y:153});
});
test('a live projectile recovered on rejoin receives its later correlated impact once',()=>{
 const p=create(),who=peer([],4000);who.projectiles=[{attackSeq:33,kind:'gunner',targetId:'self',phase:'flight',age:2.2,elapsed:2200,origin:{x:100,y:260}}];
 p.update(who,100);assert.equal(p.sample(who,4000,lookup).length,1);
 const next={...peer([impact(50,4200,33)],4250),projectiles:[]};p.update(next,200);
 assert.equal(p.sample(next,4200,lookup).length,1);assert.equal(p.sample(next,4200,lookup)[0].phase,'impact');
 assert.deepEqual(p.sample(next,6000,lookup),[]);p.update(next,300);assert.deepEqual(p.sample(next,6100,lookup),[]);
});
test('confirmed melee class and basic hits show the authored effect once on the victim',()=>{
 for(const [source,skillIndex,kind] of [['class',0,'corteMare'],['basic',undefined,'sword']]){
  const p=create(),who={...peer([{...impact(),source,skillIndex}],1400),classId:'sword'};p.update(who,100);
  assert.deepEqual(p.sampleEffects(who,1299,lookup),[]);const shown=p.sampleEffects(who,1300,lookup);
  assert.equal(shown.length,1);assert.equal(shown[0].kind,kind);assert.equal(shown[0].actor,target);
  assert.deepEqual(p.sampleEffects(who,6000,lookup),[]);p.update(who,200);assert.deepEqual(p.sampleEffects(who,6100,lookup),[]);
 }
});
test('self class effects require confirmed resolution and retain duration while following the caster',()=>{
 const p=create(),who={...peer([],1000),classId:'cyborg',attackPoses:[{startedAt:1000,duration:.5,skillIndex:1,self:true}]};p.update(who,100);
 assert.deepEqual(p.sampleEffects(who,1100,lookup),[]);
 const next={...who,...peer([{seq:5,type:'skillEffect',at:1500,attackSeq:4,id:'peer',source:'class',skillIndex:1}],1600),classId:'cyborg'};
 p.update(next,200);assert.deepEqual(p.sampleEffects(next,1499,lookup),[]);
 const [effect]=p.sampleEffects(next,1600,lookup,{actorHeight:()=>90});assert.equal(effect.kind,'blindagemAtiva');assert.ok(Math.abs(effect.width-207)<1e-8);
 next.x+=30;assert.equal(p.sampleEffects(next,7000,lookup)[0].x,next.x);assert.deepEqual(p.sampleEffects(next,10000,lookup),[]);
});
test('projectile impact never produces a duplicate melee class effect',()=>{
 const p=create(),who=peer([{...shot(),source:'class',skillIndex:0},{...impact(),source:'class',skillIndex:0}]);p.update(who,100);
 assert.equal(p.sample(who,1200,lookup).length,1);assert.deepEqual(p.sampleEffects(who,1300,lookup),[]);
});
test('caster-centered class art respects the authored layer and existing skill renderer',()=>{
 const p=create(),who={...peer([{...impact(),source:'class',skillIndex:0}]),classId:'cyborg'};p.update(who,100);
 const calls=[],ctx={save(){},restore(){},beginPath(){},arc(){},clip(){}};
 const opts={layer:'back',drawClassSkillArt(c,kind,x,y,elapsed,rate,options){calls.push({c,kind,x,y,elapsed,rate,options});return true;}};
 assert.equal(p.drawEffects(ctx,who,1300,lookup,opts),1);assert.equal(calls[0].kind,'protocoloProvocacao');
 assert.equal(calls[0].x,who.x);assert.equal(calls[0].y,who.y);assert.equal(calls[0].options.width,390);
 assert.equal(p.drawEffects(ctx,who,1300,lookup,{...opts,layer:'front'}),0);
});

test('free secondary areas render once at the confirmed fixed origin, without an enemy',()=>{
 for(const [classId,kind] of [['sword','arcoHorizonte'],['rogue','dancaAdagas'],['gunner','rajadaEstilhacos'],['strategist','tempestadeCorrentes']]){
  const p=create(),effect={seq:4,type:'skillEffect',at:1300,attackSeq:3,id:'peer',source:'class',skillIndex:1,x:40,y:70};
  const who={...peer([effect,{...impact(5),source:'class',skillIndex:1,attackSeq:3},{...impact(6),source:'class',skillIndex:1,attackSeq:3,id:'other'}]),classId};
  p.update(who,100);assert.deepEqual(p.sampleEffects(who,1299,lookup),[]);
  const shown=p.sampleEffects(who,1300,lookup,{targetPoint:a=>({x:a.x,y:a.y})});assert.equal(shown.length,1,classId);
  assert.equal(shown[0].kind,kind);assert.equal(shown[0].x,40);assert.equal(shown[0].y,70);
  who.x+=50;who.y+=50;assert.equal(p.sampleEffects(who,1310,lookup,{targetPoint:a=>a})[0].x,40);
  assert.deepEqual(p.sampleEffects(who,10000,lookup),[]);p.update(who,200);assert.deepEqual(p.sampleEffects(who,10001,lookup),[]);
  const empty=create(),alone={...peer([effect]),classId};empty.update(alone,100);
  assert.equal(empty.sampleEffects(alone,1300,()=>null).length,1,'free area has no target dependency');
 }
});

test('free area effect projection rejects invalid origins, classes and skill indices',()=>{
 for(const patch of [{x:NaN},{y:Infinity},{skillIndex:0},{id:'other'},{source:'basic'}]){
  const p=create(),who={...peer([{seq:4,type:'skillEffect',at:1300,attackSeq:3,id:'peer',source:'class',skillIndex:1,x:40,y:70,...patch}]),classId:'sword'};
  p.update(who,100);assert.deepEqual(p.sampleEffects(who,1300,lookup),[]);
 }
});
