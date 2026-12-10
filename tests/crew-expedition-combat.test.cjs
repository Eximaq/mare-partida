'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const present=fs.existsSync(require('node:path').join(__dirname,'../crew-expedition-combat.cjs'));
const C=present?require('../crew-expedition-combat.cjs'):{};
function fighter(classId='sword',overrides={}){
 const E=require('../world-battle.cjs'),S=require('../character-system.js');
 const g={level:50,classId,factionId:'pirate',attributes:{strength:100,dexterity:50,vitality:50,intelligence:25,spirit:20}};
 const stats=S.derive(g,E.catalog.classes[classId],E.catalog.factions.pirate,{attack:500,defense:100,hp:2000,energy:500});
 return {id:'challenger',name:'Desafiante',classId,factionId:'pirate',level:50,stats,baseStats:stats,build:require('../talent-system.js').empty(),haki:{unlocked:false},preferences:{autoHealthPotion:false,autoManaPotion:false},...overrides};
}
function api(){assert.equal(typeof C.create,'function','A expedição deve oferecer uma tentativa autoritativa individual');return C;}
test('a tentativa dura exatamente 90 segundos e pontua sem matar o chefe',()=>{
 const c=api(),s=c.create(fighter('sword'),1000000);
 assert.equal(s.endsAt-s.startedAt,90000);
 s.battle.hp=s.fighter.stats.maxHP=1e8;s.fighter.baseStats.maxHP=1e8;
 c.step(s,{now:s.endsAt+5000,dt:95});
 assert.equal(s.status,'completed');assert.equal(s.tick,s.endsAt);
 assert.ok(s.damage>0);assert.equal(s.battle.mobs[0].alive,true);assert.ok(s.battle.mobs[0].hp>0);
 assert.equal(s.battle.events.some(e=>e.type==='kill'),false);
 const damage=s.damage;c.step(s,{now:s.endsAt+100000,dt:100});assert.equal(s.damage,damage);
});
test('o corpo e o ponto atacável permanecem fixos sob combate',()=>{
 const c=api(),s=c.create(fighter(),1000),m=s.battle.mobs[0],p={x:m.x,y:m.y};
 c.step(s,{now:11000,dt:10});assert.deepEqual({x:m.x,y:m.y},p);
 assert.equal(s.battle.metrics.damage,s.damage);assert.ok(s.damage>0);
});
test('um personagem corpo a corpo alcança o chefe sem entrar na água',()=>{
 const c=api(),s=c.create(fighter(),1000);c.step(s,{now:6000,dt:5});
 assert.ok(s.damage>0);assert.equal(c.navigation().walkable(s.hero.x,s.hero.y),true);
 assert.equal(c.navigation().walkable(180,390),false);
 c.step(s,{now:6000,dt:0,command:{type:'move',x:20,y:20}});
 c.step(s,{now:6500,dt:.5});assert.equal(c.navigation().walkable(s.hero.x,s.hero.y),true);
});
test('a ressaca alcança os quatro cantos da área jogável',()=>{
 const c=api(),r=c.layout.deck;
 for(const point of [{x:r.x,y:r.y},{x:r.x+r.width,y:r.y},{x:r.x,y:r.y+r.height},{x:r.x+r.width,y:r.y+r.height}]){
  const s=c.create(fighter(),1000);s.battle.auto=false;Object.assign(s.hero,point);
  c.step(s,{now:11000,dt:10});assert.ok(s.battle.events.some(e=>e.type==='hurt'),'o canto precisa receber dano');
 }
});
test('as sete classes acumulam dano com o combate original',()=>{
 const c=api();for(const id of ['sword','brawler','gunner','rogue','cyborg','strategist','healer']){
 const s=c.create(fighter(id),1000);c.step(s,{now:11000,dt:10});assert.ok(s.damage>0,id);assert.ok(Number.isFinite(s.damage),id);
 }
});
test('um comando novo não é aplicado retroativamente no intervalo transcorrido',()=>{
 const c=api(),s=c.create(fighter(),1000);s.battle.auto=false;
 c.step(s,{now:6000,dt:5,command:{type:'auto',enabled:true}});assert.equal(s.damage,0);
 c.step(s,{now:7000,dt:1});assert.ok(s.damage>0);
});
test('derrota encerra a pontuação; a projeção não expõe o estado de simulação',()=>{
 const c=api(),s=c.create(fighter(),1000);s.battle.auto=false;s.battle.hp=1;s.battle.mobs[0].attack=1e8;
 c.step(s,{now:11000,dt:10});assert.equal(s.status,'defeated');
 const p=c.snapshot(s,s.tick);assert.equal(p.boss.immortal,true);assert.equal(p.player.hp,0);
 assert.equal('battle' in p,false);assert.equal('fighter' in p,false);
});
