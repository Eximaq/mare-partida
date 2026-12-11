
'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const V=require('../combat-vfx.js'), UI=require('../apps/account-client/game-ui.js');
const installGamePvp=require('./helpers/game-pvp-context.cjs');

test('online projectile remains visible when launch and damage arrive in the same snapshot',()=>{
 const source=fs.readFileSync(require.resolve('../game.js'),'utf8');
 const game={classId:'gunner',equipment:{},zoanTransformed:false};
 const world={hero:{x:0,y:27},time:1};
 const session={combatProjectiles:[]};
 const target={id:'target',x:34,y:27,alive:false};
 const root={game,world,session,classes:{gunner:{skills:['disparoPreciso']}},classSkillEffect:s=>s,
  combatChest:t=>({x:t.x,y:t.y-27}),spawnVisual(){},spawnCombatFeedback(){},fmt:String,emitCombatVfx(){},
  launchCombatProjectile(kind,origin,target){
   const shot=V.projectile(kind,origin,target.id,{target});session.combatProjectiles.push(shot);return shot;
  },
  MareCombatVfx:V,MareOnlineGameUI:UI};
 const start=source.indexOf('  function presentOnlineImpact('),end=source.indexOf('  function presentOnlineFruitEffect(',start);
 const context=vm.createContext(root);
 vm.runInContext(source.slice(start,end),context);
 context.presentOnlineImpact({type:'projectile',attackSeq:7,kind:'gunner',x:0,y:27,skillIndex:0,id:target.id},target);
 context.presentOnlineImpact({type:'damage',attackSeq:7,amount:100,id:target.id},target);
 assert.equal(session.combatProjectiles[0]?.phase,'flight','the impact must not overwrite an undrawn shot');
 assert.equal(session.combatProjectiles[0]?.kind,'disparoPreciso');
});


test('a confirmed projectile advances and shows its impact after the minimum visible flight',()=>{
 const target={x:38,y:0,alive:false,hp:0};
 const shot=V.projectile('gunner',{x:0,y:0},'target',{onlineOutcome:'damage'});
 UI.stepOnlineProjectile(shot,.06,target);
 assert.equal(shot.phase,'flight');
 assert.ok(shot.x>0&&shot.x<target.x);
 UI.stepOnlineProjectile(shot,.07,target);
 assert.equal(shot.phase,'impact');
 assert.equal(shot.x,target.x);
 assert.equal(target.hp,0,'drawing never changes health');
 const miss=V.projectile('gunner',{x:0,y:0},'target',{onlineOutcome:'miss'});
 UI.stepOnlineProjectile(miss,.13,target);
 assert.equal(miss.phase,'done');
});

test('shared and replay clocks play the same skill without matching another actor’s damage',()=>{
 const target={x:70,y:30,id:'target'};
 const shooter={hero:{x:0,y:29},classId:'strategist',id:'caster'};
 const actors=new Map([[target.id,target],[shooter.id,shooter]]);
 const launch={type:'projectile',actorId:shooter.id,targetId:target.id,seq:15,attackSeq:14,kind:'mage',skillIndex:0,x:0,y:29,atMs:300};
 const other={type:'damage',actorId:'peer',targetId:target.id,attackSeq:14,atMs:300};
 const hit={...other,actorId:shooter.id};
 const frame=(events,time)=>UI.recordedProjectiles(events,actors,time,{timeKey:'atMs'});
 assert.equal(frame([launch,hit],299).length,0);
 assert.equal(frame([launch,other,hit],350)[0].kind,'chamaConcentrada');
 assert.equal(frame([launch,hit],350)[0].phase,'flight');
 assert.equal(frame([launch,hit],500).length,0,'the flight-only effect ends on confirmed damage');
 const basic={...launch,kind:undefined,skillIndex:undefined};
 assert.equal(frame([basic,other],500)[0].phase,'waiting');
 assert.equal(frame([basic,hit],426)[0].phase,'impact');
 const peer=UI.recordedProjectiles([{...launch,actorId:undefined,id:target.id,at:300}],actors,350,{sourceId:shooter.id});
 assert.equal(peer[0].kind,'chamaConcentrada');
});


test('the deployed server’s launch without a swing ID still pairs with its authoritative hit',()=>{
 const source={id:'a',classId:'gunner',x:0,y:27},target={id:'b',x:65,y:27};
 const actors=new Map([['a',source],['b',target]]);
 const launch={type:'projectile',kind:'gunner',actorId:'a',targetId:'b',seq:3,source:'class',skillIndex:0,atMs:2200};
 const hit={type:'damage',actorId:'a',targetId:'b',seq:4,source:'class',skillIndex:0,atMs:2300};
 const sample=(events,time)=>UI.recordedProjectiles(events,actors,time,{timeKey:'atMs'});
 assert.equal(sample([hit,launch],2260)[0].phase,'flight');
 assert.equal(sample([hit,launch],2400).length,0);
 const regular={...launch,source:'basic',skillIndex:undefined};
 assert.equal(sample([regular,hit],2400)[0].phase,'waiting','a skill hit cannot complete a basic attack');
});

function liveProjectile(outcome){
 const source=fs.readFileSync(require.resolve('../game.js'),'utf8'),start=source.indexOf('  function stepCombatVfx('),end=source.indexOf('\n  function combatStatus(',start);
 const target={id:'enemy',x:80,y:27,alive:true,hp:100},game={area:'good-valley',hp:100,equipment:{}},session={combatProjectiles:[],respawn:0},battle={peerPoseFloor:0,godValleyInstanceId:'fixture-gv'};
 const world={time:2,mobs:[target]},shown=[];
 const shot=V.projectile('gunner',{x:0,y:0},target.id,{target,session,area:game.area,identity:'weapon',equippedFruitId:null,born:1,serverImpact:true,attackSeq:7,launchSeq:8,
  ...(outcome?{onlineOutcome:outcome,outcomeEvent:{type:outcome,amount:40}}:{})});
 session.combatProjectiles.push(shot);
 const scope={game,world,session,scene:'battlefield',ONLINE_GAME:{data:{online:{battle}}},MareCombatVfx:V,MareOnlineGameUI:UI,
  mapKey:()=>game.area,basicAttackIdentity:()=> 'weapon',combatChest:t=>({x:t.x,y:t.y-27}),showOnlineDamage:e=>shown.push(e.type)};
 installGamePvp(scope);vm.runInContext(installGamePvp.declaration('confirmedDamageAmount'),scope);vm.runInContext(source.slice(start,end)+';globalThis.step=stepCombatVfx;',scope);
 return {game,session,battle,shot,shown,scope,step:dt=>scope.step(dt)};
}

test('an unconfirmed projectile is discarded immediately when its owner dies or starts respawning',()=>{
 for(const change of [f=>{f.game.hp=0;},f=>{f.session.respawn=15;}]){
  const f=liveProjectile();f.step(.03);assert.equal(f.shot.phase,'flight');change(f);f.step(.03);
  assert.equal(f.shot.phase,'done','a server-cancelled attack must not fly until its timeout');
  assert.equal(f.session.combatProjectiles.length,0);assert.deepEqual(f.shown,[]);
 }
});

test('the authoritative cancellation floor discards an unconfirmed shot, including launches without an attack ID',()=>{
 for(const legacy of [false,true]){
  const f=liveProjectile();if(legacy)delete f.shot.attackSeq;
  f.battle.peerPoseFloor=8;f.step(.03);
  assert.equal(f.shot.phase,'done');assert.equal(f.session.combatProjectiles.length,0);assert.deepEqual(f.shown,[]);
 }
 const left=liveProjectile();left.scope.scene='lobby';left.step(.03);
 assert.equal(left.session.combatProjectiles.length,0,'leaving combat must discard an unconfirmed release');
});

test('owner death or cancellation preserves the short flight and outcome of an already confirmed hit or miss',()=>{
 for(const outcome of ['damage','miss']){
  const f=liveProjectile(outcome);f.game.hp=0;f.session.respawn=15;f.battle.peerPoseFloor=9;
  f.step(.03);assert.equal(f.shot.phase,'flight');assert.deepEqual(f.shown,[]);
  f.step(.2);assert.equal(f.shot.phase,outcome==='damage'?'impact':'done');assert.deepEqual(f.shown,[outcome]);
  assert.equal(f.game.hp,0,'presentation never revives or damages the actor');
 }
});

test('a confirmed result queued behind the swing clock survives owner death until its presentation is due',()=>{
 const f=liveProjectile();f.game.hp=0;f.battle.peerPoseFloor=10;
 f.battle.events=[{seq:9,type:'damage',id:'enemy',attackSeq:7,amount:40}];
 f.step(.03);assert.equal(f.shot.phase,'flight');assert.deepEqual(f.shown,[]);
 f.shot.onlineOutcome='damage';f.shot.outcomeEvent=f.battle.events[0];f.step(.2);
 assert.equal(f.shot.phase,'impact');assert.deepEqual(f.shown,['damage']);
});

test('remote damage numbers wait for the projectile flight and survive another impact becoming ready first',()=>{
 const source=fs.readFileSync(require.resolve('../game.js'),'utf8'),start=source.indexOf('  function tickOnlineBattle('),end=source.indexOf('\n  let onlineProjectionSnapshot=',start);
 const target={id:'enemy',source:'god-valley',x:70,y:30,alive:true,hp:100};let at=1010;
 const timeline=UI.createPeerAttackPresentation(0);timeline.update([],new Date(0).toISOString(),0);
 const launch={seq:1,type:'projectile',id:target.id,kind:'gunner',x:0,y:30,at:1000,attackSeq:7,source:'basic'};
 const hit={seq:2,type:'damage',id:target.id,at:1010,attackSeq:7,source:'basic',amount:40};
 const peer={id:'shooter',classId:'gunner',x:0,y:30,impacts:[launch,hit],attackTimeline:timeline};
 timeline.update([],new Date(at).toISOString(),at,peer.impacts);
 const shown=[],scope={world:{time:0,hero:{x:0,y:30},mobs:[target],target},game:{classId:'gunner',hp:100},session:{},lastTime:at,
  ONLINE_GAME:{data:{character:{id:'self'},online:{battle:{godValleyInstanceId:'fixture-gv'}}}},scene:'battlefield',mapKey:()=> 'good-valley',MareOnlineGameUI:UI,performance:{now:()=>at},presentOnlineFruitPose(){},stepBasicAttack(){},stepCombatVfx(){},
  sharedLobbyPlayers:()=>[peer],updateTargetHealth(){},spawnCombatFeedback:(_target,_type,amount)=>shown.push('-'+amount),fmt:String};
 installGamePvp(scope);vm.runInContext(installGamePvp.declaration('confirmedDamageAmount'),scope);vm.runInContext(source.slice(start,end)+';globalThis.step=tickOnlineBattle;',scope);
 scope.step(.01);assert.equal(UI.recordedProjectiles(peer.impacts,new Map([[peer.id,peer],[target.id,target]]),at,{sourceId:peer.id})[0].phase,'flight');
 assert.deepEqual(shown,[],'the number cannot precede the still-flying projectile');
 at=1060;scope.lastTime=at;peer.impacts.push({seq:3,type:'damage',id:target.id,at:1050,attackSeq:8,source:'basic',amount:5});
 timeline.update([],new Date(at).toISOString(),at,peer.impacts);scope.step(.05);
 assert.deepEqual(shown,['-5'],'an unrelated ready impact must not block or swallow the delayed one');
 at=1140;scope.lastTime=at;scope.step(.08);assert.deepEqual(shown,['-5','-40']);
 scope.step(.01);assert.deepEqual(shown,['-5','-40'],'the delayed number appears only once');
 assert.equal(target.hp,100,'remote presentation never applies damage');
});
