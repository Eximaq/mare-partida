'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const U=require('../ultimate-system.js');require('../talent-system.js');
const TC=require('../talent-combat.js');
const hero={x:0,y:0},stats={physical:200,elemental:300,attack:200,maxHP:1000,lifesteal:0,fruitLifesteal:0};
const game=(classId,keystone=null,ultimate=null)=>({classId,hp:1000,energy:100,talentBuilds:{[classId]:{nodes:{},keystone,ultimate}}});
const target=(source='chronicles',extra={})=>({id:'guardian',source,type:'benn-beckman',boss:true,hp:800,maxHP:1000,alive:true,x:50,y:0,...extra});
const contact=(m,extra={})=>({target:m,hero,stats,damage:100,basic:true,magic:false,critical:false,projectile:false,enemies:[m],random:()=>0,...extra});
const tickContext=(m,extra={})=>({hero,stats,inCombat:true,enemies:[m],...extra});

test('Execution recognizes a Chronicles guardian as a boss and preserves the legacy classification elsewhere',()=>{
 const g=game('sword',null,'execution');
 for(const [m,expected] of [
  [target(),100],[target('world',{type:'boss'}),100],
  [target('world'),800],[target('boss-dungeon'),800],[target('chronicles',{boss:false}),800],
 ]){
  const actions=U.after(g,U.start(),contact(m));assert.equal(actions.length,1);assert.equal(actions[0].amount,expected,m.source+':'+m.type+':'+m.boss);
 }
 assert.equal(U.after(g,U.start(),contact(target(),{random:()=>.05})).length,0,'the existing proc chance remains 5%');
});

test('Chronicles poison and clone poison preserve the applying actor across serialization and ticks',()=>{
 const g=game('rogue','poison'),rt=TC.create(),m=target();
 TC.afterHit(g,rt,contact(m,{actorId:'first'}));m.talentPoison.clock=.75;
 TC.afterHit(g,rt,contact(m,{actorId:'second'}));
 TC.afterHit(g,rt,contact(m,{actorId:'clone-owner',fromClone:true,contactScale:.5}));m.clonePoison.clock=.75;
 const restored=JSON.parse(JSON.stringify(m)),actions=TC.tick(TC.create(),.25,[restored]);
 assert.equal(restored.talentPoison.ownerId,'second');assert.equal(restored.clonePoison.ownerId,'clone-owner');
 assert.deepEqual(actions.map(a=>({kind:a.kind,amount:a.amount,ownerId:a.ownerId})),[
  {kind:'poison',amount:40,ownerId:'second'},{kind:'poison',amount:20,ownerId:'clone-owner'}
 ]);
 assert.equal(restored.talentPoison.clock,0,'reapplication preserves the shared poison clock');
});

test('Chronicles cataclysm burn preserves the applying actor and emits owned periodic damage',()=>{
 const g=game('strategist',null,'cataclysm'),rt=U.start(),m=target();
 U.after(g,rt,contact(m,{magic:true,actorId:'first'}));
 U.after(g,rt,contact(m,{magic:true,actorId:'second'}));
 const restored=JSON.parse(JSON.stringify(m)),actions=U.tick(g,rt,1,tickContext(restored));
 assert.deepEqual(restored.ultimateBurn,{remaining:3,clock:0,power:90,ownerId:'second'});
 assert.deepEqual(actions.map(a=>({kind:a.kind,amount:a.amount,ownerId:a.ownerId})),[{kind:'burn',amount:90,ownerId:'second'}]);
});

test('A Chronicles DoT without a known owner emits explicit null instead of borrowing the ticking actor',()=>{
 const m=target(),g=game('rogue','poison');TC.afterHit(g,TC.create(),contact(m));
 assert.equal(m.talentPoison.ownerId,null);assert.equal(Object.hasOwn(m.talentPoison,'ownerId'),true);
 m.clonePoison={power:20,remaining:2,clock:0};m.ultimateBurn={power:90,remaining:2,clock:0};
 const actions=[...TC.tick(TC.create(),1,[m]),...U.tick(game('sword'),U.start(),1,tickContext(m))];
 assert.equal(actions.length,3);
 for(const a of actions){assert.equal(Object.hasOwn(a,'ownerId'),true);assert.equal(a.ownerId,null);}
});

test('A single selected status clock advances EMP and shared burn without pausing personal fields or ricochets',()=>{
 const m=target();m.empRemaining=10;m.ultimateBurn={remaining:4,clock:0,power:90,ownerId:'caster'};
 const runtimes=Array.from({length:4},()=>U.start()),g=game('sword'),actions=[];
 runtimes[1].fields.push({kind:'burnLine',from:{x:0,y:0},to:{x:100,y:0},remaining:4,clock:0,power:25});
 runtimes[2].ricochets.push({from:hero,lastId:'another-mob',amount:30,clock:0});
 for(let i=0;i<4;i++)actions.push(...U.tick(g,runtimes[i],1,tickContext(m,{statusTargets:i===0?[m]:[]})));
 assert.equal(m.empRemaining,9);assert.equal(m.ultimateBurn.remaining,3);
 assert.equal(actions.filter(a=>a.ownerId==='caster').length,1);
 assert(actions.some(a=>a.kind==='burn'&&a.amount===25&&!Object.hasOwn(a,'ownerId')),'the second actor still advances its own fire field');
 assert(actions.some(a=>a.kind==='ricochet'&&a.amount===30),'the third actor still resolves its own ricochet');
});

test('Non-Chronicles effects retain their original payloads and default status clocks',()=>{
 const m=target('world'),g=game('rogue','poison');TC.afterHit(g,TC.create(),contact(m,{actorId:'ignored'}));
 assert.deepEqual(m.talentPoison,{power:40,remaining:4,clock:0});
 const poisoned=TC.tick(TC.create(),1,[m]);assert.equal(Object.hasOwn(poisoned[0],'ownerId'),false);
 U.after(game('strategist',null,'cataclysm'),U.start(),contact(m,{actorId:'ignored',magic:true}));
 assert.deepEqual(m.ultimateBurn,{remaining:4,clock:0,power:90});m.empRemaining=10;
 const burned=U.tick(game('sword'),U.start(),1,tickContext(m));
 assert.equal(m.empRemaining,9);assert.equal(m.ultimateBurn.remaining,3);assert.equal(Object.hasOwn(burned[0],'ownerId'),false);
});
