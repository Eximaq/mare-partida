
'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const V=require('../combat-vfx.js'), UI=require('../apps/account-client/game-ui.js');

test('online projectile remains visible when launch and damage arrive in the same snapshot',()=>{
 const source=fs.readFileSync(require.resolve('../game.js'),'utf8');
 const game={classId:'gunner',equipment:{},zoanTransformed:false};
 const world={hero:{x:0,y:27},time:1};
 const session={combatProjectiles:[]};
 const target={id:'target',x:34,y:27,alive:false};
 const root={game,world,session,classes:{gunner:{skills:['disparoPreciso']}},classSkillEffect:s=>s,
  combatChest:t=>({x:t.x,y:t.y-27}),spawnVisual(){},fmt:String,emitCombatVfx(){},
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
