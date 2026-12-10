'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const F=require('../fruit-runtime.cjs');

function fixture(t,fruitId){
 const b={hp:100,energy:1000,area:'beach',mobs:[],seq:0};
 const c={now:1000000,hero:{x:100,y:100,direction:'right'},stats:{physical:100,elemental:100,maxHP:100,maxEnergy:1000,speed:1,moveSpeed:100},fruitId,classId:'sword',
  nav:{map:{width:1000,height:1000},walkable:()=>true,projectileClear:()=>true,path:()=>[]}};
 t.mock.method(Date,'now',()=>c.now);
 const effects=[],hooks={hit:()=>0,heal:()=>0,effect:e=>effects.push(e)};
 const tick=(offset,dt=.1)=>{c.now=1000000+offset;F.tick(b,c,dt,hooks);};
 const cast=(key,offset)=>{c.now=1000000+offset;return F.cast(b,key,c);};
 return {b,c,effects,tick,cast};
}

test('a Jiki release queued near automatic release cannot start another charge during cooldown',t=>{
 const f=fixture(t,'akuma_jiki_jiki');
 assert.equal(f.cast('1',0),true);
 f.tick(250);
 assert.equal(f.b.energy,955);
 assert.equal(f.b.fruit.cooldowns['akuma_jiki_jiki:1'],1022000);
 assert.equal(f.cast('1',6150),true);
 Object.assign(f.b,JSON.parse(JSON.stringify(f.b)));
 f.tick(6250); // The six second auto release wins before the manual punch impact.
 assert.equal(f.b.fruit.effects.jikiCharge,undefined);
 assert(f.b.fruit.job);
 f.tick(6400,.15);
 assert.equal(f.b.fruit.effects.jikiCharge,undefined,'the old release intent must never become a new cast');
 assert.equal(f.b.energy,955);
 assert.equal(f.b.fruit.cooldowns['akuma_jiki_jiki:1'],1022000);
 assert.equal(f.cast('1',21999),false);
 assert.equal(f.cast('1',22000),true);
 assert.equal(f.b.energy,910);
});

test('a queued Hoya dismissal cannot summon a replacement after the genie dies',t=>{
 const f=fixture(t,'akuma_hoya_hoya');
 assert.equal(f.cast('1',0),true);
 f.tick(250);
 assert(f.b.fruit.effects.genie);
 assert.equal(f.b.energy,940);
 assert.equal(f.cast('1',1000),true);
 Object.assign(f.b,JSON.parse(JSON.stringify(f.b)));
 f.b.fruit.effects.genie.hp=0;
 f.tick(1100);
 assert.equal(f.b.fruit.effects.genie,undefined);
 f.tick(1250,.15);
 assert.equal(f.b.fruit.effects.genie,undefined,'a cancel intent must not turn into a free summon');
 assert.equal(f.b.energy,940);
 assert.equal(f.b.fruit.cooldowns['akuma_hoya_hoya:1'],1090000);
 assert.equal(f.cast('1',89999),false);
 assert.equal(f.cast('1',90000),true);
 assert.equal(f.b.energy,880);
});

test('ordinary Jiki release and Hoya dismissal preserve their original cooldown and cost',t=>{
 for(const [fruitId,effectName,cost,readyAt] of [
  ['akuma_jiki_jiki','jikiCharge',45,1022000],
  ['akuma_hoya_hoya','genie',60,1090000],
 ]){
  const f=fixture(t,fruitId);
  assert.equal(f.cast('1',0),true);
  f.tick(250);
  assert(f.b.fruit.effects[effectName]);
  assert.equal(f.cast('1',1000),true);
  f.tick(1250);
  assert.equal(f.b.fruit.effects[effectName],undefined);
  assert.equal(f.b.energy,1000-cost);
  assert.equal(f.b.fruit.cooldowns[fruitId+':1'],readyAt);
  assert.equal(f.cast('1',2000),false);
 }
});

test('fruit cooldown survives cancellation, fruit swaps and serialized reload',t=>{
 const f=fixture(t,'akuma_supa_supa');
 assert.equal(f.cast('1',0),true);
 assert.equal(f.b.fruit.cooldowns['akuma_supa_supa:1'],1010000);
 F.reset(f.b);
 f.c.fruitId='akuma_horu_horu';F.state(f.b,f.c);
 f.c.fruitId='akuma_supa_supa';F.state(f.b,f.c);
 const loaded=JSON.parse(JSON.stringify(f.b));
 assert.equal(F.cast(loaded,'1',{...f.c,now:1009999}),false);
 assert.equal(F.cast(loaded,'1',{...f.c,now:1010000}),true);
 assert.equal(loaded.energy,960);
});
