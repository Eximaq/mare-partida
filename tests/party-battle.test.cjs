const {test}=require('node:test'),assert=require('node:assert/strict'),E=require('../world-battle.cjs'),C=require('../character-system.js'),maps=require('../world-catalog.cjs').load();let P;try{P=require('../party-battle.cjs');}catch{}
function actors(n=2){const stats={...C.derive({classId:'sword',level:10,attributes:C.empty()},E.catalog.classes.sword,E.catalog.factions.pirate,{attack:0,defense:0,hp:0}),maxHP:10000,maxEnergy:100,accuracy:1,crit:0,evasion:0};return Array.from({length:n},(_,i)=>({id:'actor'+i,b:E.create('beach',stats,1000,()=>.5),hero:{x:500,y:500,direction:'front'},stats,baseStats:stats,classId:'sword',factionId:'pirate',level:10,connected:true,lastSeen:1000}));}
test('one shared enemy death can only emit one kill across simultaneous impacts',()=>{assert.equal(typeof P?.step,'function');const a=actors(4),m=a[0].b.mobs[0],nav=maps.navigation('dawn');Object.assign(m,{hp:1,defense:0,attackClock:999});const room={id:'room',area:'beach',mobs:[m],hunts:a[0].b.hunts,kind:'hunt'};for(const p of a){Object.assign(p.hero,{x:m.x-20,y:m.y});p.b.auto=false;p.b.autoSkills=false;p.b.pending={targetId:m.id,remaining:0};}const results=P.step(room,a,{nav,now:1050,dt:.05,rng:()=>.5,populate:false});assert.equal(results.reduce((s,r)=>s+r.kills.length,0),1);assert(a.every(p=>p.b.mobs[0].id===m.id&&!p.b.mobs[0].alive));});
test('four party members do not advance enemy clocks four times',()=>{assert.equal(typeof P?.step,'function');const a=actors(4),m=a[0].b.mobs[0];Object.assign(m,{attackClock:2,engaged:true,partyTargetId:a[0].id});for(const p of a){p.hero={x:m.x-20,y:m.y};p.b.auto=false;}const room={id:'room',area:'beach',mobs:[m],hunts:a[0].b.hunts,kind:'hunt'};P.step(room,a,{nav:maps.navigation('dawn'),now:1100,dt:.1,rng:()=>.5,populate:false});assert(Math.abs(m.attackClock-1.9)<.001);});
test('a party member respawn does not reset a wounded shared boss',()=>{assert.equal(typeof P?.step,'function');const a=actors(),p=a[0],record={runId:'run',encounterId:'encounter',spawnId:'boss',phase:'running'};E.enterDungeon(p.b,'alvida',record,p.stats,p.hero);const m=p.b.mobs[0];m.hp=100;m.attackClock=999;p.b.hp=0;p.b.respawn=.01;p.b.auto=false;a[1].hero={x:400,y:1400};a[1].b.auto=false;P.step({id:'room',area:'quest-dungeons',kind:'dungeon',mobs:[m],hunts:p.b.hunts},a,{nav:maps.navigation('quest-dungeons'),now:1050,dt:.05,rng:()=>.5,populate:false});assert.equal(m.hp,100);assert(p.b.hp>0);assert.equal(p.b.mobs[0],m);});
test('density adds valid separated positions and converges without deleting engaged enemies',()=>{assert.equal(typeof P?.reconcile,'function');const a=actors(4),nav=maps.navigation('dawn');for(const p of a)p.hero={...nav.map.spawn};const room={id:'room',area:'beach',kind:'hunt',mobs:a[0].b.mobs,hunts:a[0].b.hunts};for(let i=0;i<10;i++)P.reconcile(room,a,{nav,now:2000,rng:()=>.5});assert.equal(room.mobs.length,26);assert(room.mobs.every(m=>nav.walkable(m.x,m.y)&&a.every(p=>Math.hypot(m.x-p.hero.x,m.y-p.hero.y)>=64)));const extras=room.mobs.filter(m=>m.partyExtra);extras[0].engaged=true;P.reconcile(room,[],{nav,now:2100,rng:()=>.5});assert(room.mobs.includes(extras[0]));});

test('regional boss stays on its original respawn clock after a shared kill',()=>{
 const a=actors(),nav=maps.navigation('dawn'),room={id:'room',kind:'hunt',area:'beach',mobs:a[0].b.mobs,hunts:a[0].b.hunts};room.hunts.areas.beach.kills=12;
 const sector=E.hunt.sectors('beach').at(-1);for(const p of a)p.hero={x:sector.x-100,y:sector.y};
 P.reconcile(room,a,{nav,now:2000,rng:()=>.5});const boss=room.mobs.find(m=>m.type==='boss');assert(boss);
 boss.hp=1;boss.defense=0;boss.attackClock=999;for(const p of a){p.b.auto=false;p.b.autoSkills=false;p.b.pending={targetId:boss.id,remaining:0};p.hero={x:boss.x-20,y:boss.y};}
 assert.equal(P.step(room,a,{nav,now:2050,dt:.05,rng:()=>.5,populate:false}).flatMap(r=>r.kills).length,1);
 P.reconcile(room,a,{nav,now:2100,rng:()=>.5});assert.equal(room.mobs.filter(m=>m.type==='boss'&&m.alive).length,0);assert(room.hunts.areas.beach.respawns[boss.spawnId]>2100);
});

test('a neutral monster moves once on shared terrain for four party members',()=>{
 const a=actors(4),m=a[0].b.mobs[0],nav=maps.navigation('dawn'),start={x:m.x,y:m.y};
 m.patrolTarget=[[40,0],[-40,0],[0,40],[0,-40]].map(([x,y])=>({x:m.x+x,y:m.y+y})).find(p=>nav.clear(m,p));
 assert(m.patrolTarget);
 const room={id:'room',area:'beach',kind:'hunt',mobs:[m],hunts:a[0].b.hunts};
 P.step(room,a,{nav,now:1100,dt:.1,rng:()=>.5,populate:false});
 assert(Math.abs(Math.hypot(m.x-start.x,m.y-start.y)-m.speed*.42*.1)<.01);
 assert.equal(m.moving,1);
 assert.equal(m.engaged,false);
 assert.equal(m.attackCount,0);
});

test('a shared encounter correlates each confirmed hit to the attacker swing',()=>{
 const a=actors(),nav=maps.navigation('dawn'),m=a[0].b.mobs[0];
 const room={id:'room',area:'beach',kind:'hunt',mobs:[m],hunts:a[0].b.hunts};
 Object.assign(m,{hp:2000,maxHP:2000,attack:0,attackClock:50,evasion:0,defense:0,speed:0});
 for(const p of a){
  Object.assign(p.hero,{x:m.x-20,y:m.y});
  p.b.auto=true;p.b.autoSkills=false;p.b.attackClock=0;p.b.targetId=m.id;
 }
 for(let i=0;i<16;i++)P.step(room,a,{nav,now:1050+i*50,dt:.05,rng:()=>.5,populate:false});
 let hp=2000;
 for(const p of a){
  const swing=p.b.events.find(e=>e.type==='attack');
  const impact=p.b.events.find(e=>e.type==='damage');
  assert(swing&&impact);
  assert.equal(impact.attackSeq,swing.seq);
  assert.equal(impact.id,swing.id);
  assert(impact.at>swing.startedAt);
  assert.equal(impact.hpBefore,hp);
  assert.equal(impact.hpBefore-impact.hpAfter,impact.amount);
  hp=impact.hpAfter;
 }
 assert.equal(m.hp,hp);
});
