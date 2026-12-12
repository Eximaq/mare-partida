'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const E=require('../world-battle.cjs'),C=require('../character-system.js'),T=require('../talent-system.js');
const UI=require('../talent-ui.js'),Session=require('../apps/account-client/game-session.js');

function fighter({focus=true,lifesteal=0,distance=170}={}){
 const stats={...C.derive({classId:'gunner',level:40,attributes:C.empty()},E.catalog.classes.gunner,E.catalog.factions.pirate,{attack:0,defense:0,hp:0}),physical:100,elemental:100,attack:100,maxHP:1000,maxEnergy:1000,healthRegen:0,vitalityHealthRegen:0,vitalityRegenRate:0,energyRegen:0,accuracy:1,crit:0,evasion:0,defense:0,speed:1,range:180};
 let battle=E.create('beach',stats,1000,()=>.5),now=1000;
 const mob=battle.mobs[0];Object.assign(mob,{type:'cesar',level:6,maxHP:10000,hp:10000,defense:0,magicDefense:0,attack:0,attackClock:999,patrolClock:999});
 battle.mobs=[mob];battle.auto=false;battle.autoSkills=false;
 const hero={x:mob.x-distance,y:mob.y,direction:'right'},nav={map:{width:4000,height:4000,spawn:{...hero}},walkable:()=>true,clear:()=>true,move:()=>{},projectileClear:()=>true,path:()=>[],follow:()=>{}};
 const context={hero,nav,stats,baseStats:stats,classId:'gunner',factionId:'pirate',level:40,build:{nodes:lifesteal?{'gunner-2-5':lifesteal}:{},keystone:focus?'focus':null,ultimate:null},rng:()=>0};
 const step=()=>E.step(battle,{...context,now:now+=50,dt:.05});
 const fire=()=>{battle.pending={targetId:battle.mobs[0].id,remaining:0};step();};
 const drain=()=>{for(let i=0;i<50&&battle.projectiles.length;i++)step();assert.equal(battle.projectiles.length,0);};
 return {get b(){return battle;},stats,hero,nav,context,step,fire,drain,hit(){fire();drain();},reload(){battle=JSON.parse(JSON.stringify(battle));},hits(){return battle.events.filter(e=>e.type==='damage');}};
}

test('gunner can invest in optional life steal without changing legacy nodes, gates or confirmed points',()=>{
 let game=T.migrate({classId:'gunner',level:40,gold:10000,talentVersion:3,talentLegacyBudget:30,talentBuilds:{gunner:{nodes:{'gunner-0-0':5},keystone:null,ultimate:null}}});
 const saved=T.buildFor(game),next=T.invest(game,saved,'gunner-2-5');
 assert.equal(next.ok,true);assert.deepEqual(saved.nodes,{'gunner-0-0':5});
 assert.equal(T.bonuses({...game,talentBuilds:{gunner:next.build}}).lifesteal,.005);
 const committed=T.commit(game,{classId:'gunner',expectedSeq:game.talentSeq,build:next.build});assert.equal(committed.ok,true);
 game=T.migrate(JSON.parse(JSON.stringify(committed.state)));
 assert.equal(game.gold,0);
 assert.deepEqual(T.buildFor(game).nodes,{'gunner-0-0':5,'gunner-2-5':1});
 assert.equal(T.available(game),24);assert.equal(T.bonuses(game).critDamage,.075);
 assert.equal(T.validate('gunner',{nodes:{'gunner-2-5':11},keystone:null,ultimate:null},30),'Investimento inválido.');
 assert.equal(T.validate('gunner',{nodes:{'gunner-0-0':1,'gunner-1-0':1,'gunner-2-5':1},keystone:null,ultimate:null},30),'Você pode investir em apenas duas ramificações.');
});

test('life steal is selectable, linked to the trunk and stays in the existing talent viewport',()=>{
 const game=T.migrate({classId:'gunner',level:10,talentVersion:3,talentLegacyBudget:10}),draft=T.buildFor(game),config=UI.configFor(game,draft),node=config.nodes.find(n=>n.id==='gunner-2-5');
 assert.ok(node);assert.equal(node.canInvest,true);assert.ok(config.edges.some(e=>e.to===node.id&&e.from==='root'));
 assert.ok(node.x>=48&&node.x<=UI.WIDTH-48&&node.y>=48&&node.y<=UI.HEIGHT-100);
 assert.ok(config.nodes.every(n=>n===node||Math.hypot(n.x-node.x,n.y-node.y)>=130),'the new icon must not overlap any existing icon or its label');
 const details=UI.detailsFor(game,draft,node.id);assert.match(details.nextBonus,/0[.,]5%/);
 const payload={build:{nodes:{'gunner-2-5':1},keystone:null,ultimate:null}};
 assert.equal(Session.validIntent('talents.commit',payload),true);
 assert.equal(Session.validIntent('talents.commit',{build:{...payload.build,nodes:{'sword-2-5':1}}}),false);
});

test('gunner life steal heals 0.5% per point of actual PvE damage and never exceeds maximum HP',()=>{
 for(const [rank,rate] of [[1,.005],[10,.05]]){
  const f=fighter({focus:false,lifesteal:rank});f.b.hp=500;f.hit();const dealt=10000-f.b.mobs[0].hp;
  assert.equal(dealt,57);assert.ok(Math.abs(f.b.hp-(500+dealt*rate))<1e-9);
  f.reload();f.b.hp=999.99;f.hit();assert.equal(f.b.hp,1000);
 }
});

test('life steal grants no health on an evaded, blocked or invulnerable target',()=>{
 for(const mode of ['evade','block','invulnerable']){
  const f=fighter({focus:false,lifesteal:10});f.b.hp=500;
  if(mode==='evade'){f.stats.accuracy=.05;f.context.rng=()=>.9;}
  f.fire();if(mode==='block')f.nav.projectileClear=()=>false;if(mode==='invulnerable')f.b.mobs[0].isInvulnerable=true;f.drain();
  assert.equal(f.b.hp,500);assert.equal(f.b.mobs[0].hp,10000);
 }
});

test('Extreme Focus applies actual critical damage once per enemy and survives a reload',()=>{
 const f=fighter();f.hit();assert.equal(f.hits()[0].critical,true);assert.equal(f.hits()[0].amount,93);
 f.reload();f.hit();assert.equal(f.hits()[1].critical,false);assert.equal(f.hits()[1].amount,57);
 f.b.mobs[0].id='new-enemy';f.hit();assert.equal(f.hits()[2].critical,true);assert.equal(f.hits()[2].amount,93);
});

test('a projectile lost behind a wall does not consume the first actual Focus hit across reload',()=>{
 const f=fighter();f.fire();assert.equal(f.b.mobs[0].hp,10000);f.reload();f.nav.projectileClear=()=>false;f.drain();
 assert.equal(f.b.mobs[0].hp,10000);f.nav.projectileClear=()=>true;f.hit();
 assert.equal(f.hits().length,1);assert.equal(f.hits()[0].critical,true);assert.equal(f.hits()[0].amount,93);
});

test('two Focus projectiles already in flight produce just one guaranteed critical',()=>{
 const f=fighter();f.fire();f.fire();assert.equal(f.b.projectiles.length,2);f.reload();f.drain();
 assert.deepEqual(f.hits().map(e=>[e.critical,e.amount]),[[true,93],[false,57]]);
});

test('Focus checks full health at the actual hit and does not rearm after healing against the same enemy',()=>{
 const f=fighter();f.fire();f.b.hp=999;f.drain();assert.equal(f.hits()[0].critical,false);assert.equal(f.hits()[0].amount,57);
 f.b.hp=1000;f.hit();assert.equal(f.hits()[1].critical,false);
 const second=fighter();second.stats.accuracy=.05;second.context.rng=()=>.9;second.hit();assert.equal(second.hits().length,0);
 second.context.rng=()=>0;second.hit();assert.equal(second.hits()[0].critical,true);
});

test('the previous live rules hash upgrades without changing health, cooldowns, targets or pending projectiles',()=>{
 const f=fighter();f.fire();f.b.hp=432;f.b.energy=321;f.b.cooldowns=[3,7];f.b.talentCooldowns={immortalUntil:123456789};
 f.b.rulesHash='53803e0fdfffe17cc64522ff6765fb8ceac5593dc341bc91e3f4e56d6a6511f4';
 const saved=structuredClone(f.b);E.upgradeBalance(f.b);
 assert.deepEqual(f.b,{...saved,rulesHash:E.rulesHash});
});
