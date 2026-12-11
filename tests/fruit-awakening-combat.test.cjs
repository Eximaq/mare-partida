'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const A=require('../akuma-system.js'),P=require('../akuma-passives.js'),F=require('../fruit-runtime.cjs');
const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,`${actual} != ${expected}`);
function base(){return {attack:100,physical:100,elemental:0,defense:100,magicDefense:100,maxHP:1000,maxEnergy:1000,speed:1,moveSpeed:100,huntSpeed:100,crit:0,critMultiplier:1.65,evasion:0,penetration:0,magicPen:0,lifesteal:0,mitigation:0};}
function fixture(id,tier=1){
 const b={area:'beach',hp:500,energy:1000,respawn:0,seq:0,mobs:[{id:'target',x:150,y:100,alive:true,hp:100000,maxHP:100000,defense:100,magicDefense:100,reach:40}],targetId:'target'};
 const c={fruitId:id,classId:'sword',now:Date.now(),hero:{x:100,y:100,direction:'right'},stats:base(),baseStats:{...base(),fruitTier:tier},nav:{map:{width:3000,height:3000},walkable:()=>true,projectileClear:()=>true,path:(_,p)=>[{...p}]}};
 const hits=[],heals=[],hooks={hit(m,n){hits.push(n);m.hp-=n;return n;},heal(n,ignore){heals.push({amount:n,ignore});b.hp=Math.min(c.stats.maxHP,b.hp+n);}};
 const step=(dt=.05)=>{c.now+=dt*1000;F.tick(b,c,dt,hooks);};
 return {b,c,hits,heals,step,cast(key){return F.cast(b,key,c);}};
}

test('Tier scales only equipped passive contributions and leaves cooldown reduction and caps intact',()=>{
 const input=base(),doru=P.apply(input,'akuma_doru_doru',{tier:5});
 close(doru.elemental,16.8);close(doru.defense,112);close(doru.maxHP,1120);
 assert.equal(doru.cooldownReduction,.05);assert.equal(P.cooldown(20,'akuma_doru_doru'),19);
 const wolf=P.apply({...input,lifesteal:.27},'akuma_inu_wolf',{tier:5});
 close(wolf.physical,114.4);close(wolf.fruitLifesteal,.03);close(wolf.lifesteal,.3);
 const neko=P.apply({...input,crit:.6},'akuma_neko_leopard',{tier:5});
 assert.equal(neko.crit,.65);close(neko.critMultiplier,1.83);
 assert.deepEqual(input,base());assert.equal(P.apply(input,'akuma_mera_mera',{tier:5}),input);
 close(P.apply(input,'akuma_doru_doru').elemental,14);
});

test('rank E gear scales the fruit bonus rather than unrelated equipment',()=>{
 const item={type:'akuma_no_mi',fruitId:'akuma_beri_beri'},gear={impactResistancePercent:.1,attributes:{strength:5}};
 close(A.applyGear(gear,item,[],undefined,5).impactResistancePercent,.28);
 assert.equal(A.applyGear(gear,item,[]).impactResistancePercent,.25);
 assert.deepEqual(gear,{impactResistancePercent:.1,attributes:{strength:5}});
 const kuku=A.applyGear({}, {...item,fruitId:'akuma_kuku_kuku'},[],undefined,5);
 close(kuku.maxHpPercent,.036);close(kuku.healingReceivedPercent,.06);
});

test('Supa Tier coefficient is applied once before armor with unchanged cost and cooldown',()=>{
 const normal=fixture('akuma_supa_supa'),awakened=fixture('akuma_supa_supa',5);
 for(const f of [normal,awakened]){assert.ok(f.cast('1'));f.step(.3);}
 assert.deepEqual(normal.hits,[113]);assert.deepEqual(awakened.hits,[170]);
 assert.equal(awakened.b.energy,normal.b.energy);
 close(awakened.b.fruit.cooldowns['akuma_supa_supa:1']-awakened.c.now,normal.b.fruit.cooldowns['akuma_supa_supa:1']-normal.c.now);
 assert.equal(awakened.c.stats.physical,100,'the skill must not amplify subsequent basic attacks');
 const persisted=JSON.parse(JSON.stringify(awakened.b));
 assert.equal(persisted.fruit.tier,5);
 F.stats(persisted,awakened.c,base());assert.equal(persisted.hp,awakened.b.hp);
 assert.deepEqual(persisted.fruit.cooldowns,awakened.b.fruit.cooldowns);
});

test('Hoya scales emitted damage once while preserving 150% inheritance and Majin Saidan 2x',()=>{
 const f=fixture('akuma_hoya_hoya',5);assert.ok(f.cast('1'));f.step(.3);
 const g=f.b.fruit.effects.genie;
 close(g.baseStats.attack,165);close(g.baseStats.maxHP,1500);close(g.baseStats.speed,1.5);
 g.pending={targetId:'target',remaining:.01};g.attackRemaining=10;f.step(.02);
 assert.deepEqual(f.hits,[189]);
 f.c.now+=1000;assert.ok(f.cast('2'));f.step(.3);
 close(g.factor,2);close(g.hp,3000);close(g.baseStats.attack,165);
 g.pending={targetId:'target',remaining:.01};g.attackRemaining=10;f.step(.02);
 assert.deepEqual(f.hits,[189,420]);
});

test('four Hana hits keep their count while each damage budget gains the Tier',()=>{
 const f=fixture('akuma_hana_hana',5);assert.ok(f.cast('1'));
 for(let i=0;i<60;i++)f.step(.05);
 assert.deepEqual(f.hits,[93,93,93,93]);
});

test('Kuku and Horu heal larger fractions without extra ticks or altered expiry',()=>{
 const kuku=fixture('akuma_kuku_kuku',5);Object.assign(kuku.b.mobs[0],{alive:false,hp:0,corpseUntil:kuku.c.now+10000,x:100});
 assert.ok(kuku.cast('1'));kuku.step(.3);kuku.step(.8);
 assert.deepEqual(kuku.heals,[{amount:180,ignore:true}]);
 const horu=fixture('akuma_horu_horu',5);assert.ok(horu.cast('2'));horu.step(.3);
 assert.deepEqual(horu.heals,[{amount:240,ignore:true}]);
 close(horu.b.fruit.effects.horuSpeedUntil-horu.c.now/1000,6);
 const boosted=F.stats(horu.b,horu.c,base());close(boosted.moveSpeed,130);
});

test('Supa protection and passive reflection scale without increasing their durations',()=>{
 const f=fixture('akuma_supa_supa',5);assert.ok(f.cast('2'));f.step(.3);
 close(f.b.fruit.effects.supaUntil-f.c.now/1000,5);
 const reaction=F.incoming(f.b,f.c,f.b.mobs[0],100,200,true);
 close(reaction.damage,52);close(reaction.reflected,72);
 close(P.reflection(100,'akuma_supa_supa',{tier:5}),6);
 assert.equal(P.reflection(100,'akuma_supa_supa',{tier:5,reflected:true}),0);
});

test('Kobu debuff strength persists on its target with a fixed 15 second expiry',()=>{
 const f=fixture('akuma_kobu_kobu',5);assert.ok(f.cast('2'));f.step(.3);
 const m=JSON.parse(JSON.stringify(f.b.mobs[0]));
 close(m.kobuDebuffUntil-f.c.now,15000);close(F.armor(m,false,f.c.now/1000),76);
 close(F.armor(m,false,m.kobuDebuffUntil/1000),100);
});

test('Bison shell preserves HP ratio and restores the same HP when it ends',()=>{
 const f=fixture('akuma_ushi_bison',5);assert.ok(f.cast('2'));f.step(.05);
 close(f.b.hp,620);close(f.b.fruit.hpScale,1.24);
 const boosted=F.stats(f.b,f.c,base());close(boosted.maxHP,1597.12);close(boosted.defense,172.672);
 f.step(30);close(f.b.hp,500);assert.equal(f.b.fruit.hpScale,undefined);
});

test('Dachshund improves defense reduction while control time and Zoan basic remain fixed',()=>{
 const f=fixture('akuma_inu_dachshund',5);assert.ok(F.transform(f.b,true,f.c));assert.ok(f.cast('3'));f.step(.05);
 const m=f.b.mobs[0];close(m.zoanSlowUntil-f.c.now/1000,3);close(F.armor(m,false,f.c.now/1000),94);
 assert.equal(F.basicMultiplier(f.b),1.2);
});

test('Beta mitigation and Beri invulnerability remain fixed at Tier 5',()=>{
 const beta=fixture('akuma_beta_beta',5);close(F.incoming(beta.b,beta.c,beta.b.mobs[0],100,100,true).damage,70);
 const beri=fixture('akuma_beri_beri',5);assert.ok(beri.cast('2'));beri.step(.3);
 close(beri.b.fruit.effects.invulnerableUntil-beri.c.now/1000,1.5);
 assert.equal(F.incoming(beri.b,beri.c,beri.b.mobs[0],100,100,true).damage,0);
 beri.step(1.5);assert.equal(F.incoming(beri.b,beri.c,beri.b.mobs[0],100,100,true).damage,100);
 assert.deepEqual(beri.hits,[]);
});

test('Girafa Tier improves only its own penetration and protection',()=>{
 const f=fixture('akuma_ushi_giraffe',5);assert.ok(f.cast('1'));f.step(.05);f.step(.5);
 assert.deepEqual(f.hits,[258]);
 const U=require('../ushi-system.js');close(U.receive(100,true,1.2),52);assert.equal(U.receive(100,false,1.2),100);
 assert.equal(U.damage(154,100,.5,1.2),265,'combined penetration still respects the existing 60% cap');
});

test('Horu party recipients use the caster utility Tier and keep the original six seconds',()=>{
 const self={id:'self',partyId:'p',instance:'beach',hp:1,maxHP:1000,x:100,y:100},ally={...self,id:'ally',status:{}},other={...self,id:'other',partyId:'q'};
 require('../rank-c-system.js').healParty(self,[ally,other],{x:0,y:0,width:500,height:500},1000,1.2);
 assert.equal(self.hp,241);assert.equal(ally.hp,241);assert.equal(other.hp,1);
 assert.equal(ally.status.horuSpeedUntil,7000);close(ally.status.horuSpeedUtility,1.2);
});
