'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const P=fs.existsSync(require('node:path').join(__dirname,'../pet-rules.js'))?require('../pet-rules.js'):null;
const Characters=require('../character-system.js'),Catalog=require('../character-catalog.js'),Rules=require('../attribute-rules.js');
const catalog=Catalog.create({characters:Characters});
const gear={attack:0,defense:0,hp:0,energy:0,attributes:{},pearlPercent:{}};
const state={classId:'sword',level:70,attributes:{strength:200,dexterity:100,vitality:30,intelligence:5,spirit:10}};
const derive=(id,pvp=false)=>Characters.derive(state,catalog.classes.sword,catalog.factions.pirate,gear,{petId:id,pvp});
test('a pet is selectable by a stable species id, without collection/rank stat growth',()=>{
 assert.ok(P,'pet rules are implemented');assert.equal(P.catalog.length,10);assert.equal(new Set(P.catalog.map(p=>p.id)).size,10);
 assert.equal(P.byId('den_den_mushi').name,'Den Den Mushi');assert.equal(P.byId('gonbe').name,'Gonbe');
 assert.equal(P.catalog.filter(p=>p.unlock.kind==='fragments').length,6);assert.equal(P.byId('onimaru').form,'fox');
 assert.equal(P.byId('hattori').fragmentId,undefined);assert.equal(P.byId('chouchou').fragmentId,undefined);
});
test('objectives require level and permanent power plus any two complementary goals',()=>{
 assert.ok(P);const full={level:35,power:10000,attribute:150,bounty:500000,crewLevel:2};
 for(const [patch,want] of [[{level:34},false],[{power:9999},false],[{attribute:149,bounty:499999,crewLevel:1},false],[{bounty:499999,crewLevel:1},false],[{crewLevel:0},true],[{attribute:0},true],[{},true]]){
  const r=P.evaluateObjectives('den_den_mushi',{...full,...patch});assert.equal(r.eligible,want,JSON.stringify(patch));assert.ok(r.requirements.complementary.completed<=2);
 }
 assert.equal(P.evaluateObjectives('hattori',{level:70,power:30000,attribute:275,bounty:1250000,crewLevel:0}).eligible,true);
 assert.equal(P.evaluateObjectives('suu',{level:100,power:15000,attribute:400,bounty:2500000,crewLevel:0}).eligible,true);
});
test('solo objective pets unlock at the poster threshold only when level, power and attribute qualify',()=>{
 for(const [id,level,power,attribute,bounty,crewLevel] of [
  ['den_den_mushi',35,10000,150,500000,2],['hattori',70,30000,275,1250000,4],['suu',100,15000,400,2500000,6]
 ]){
  const solo={level,power,attribute,bounty,crewLevel:0};
  assert.equal(P.evaluateObjectives(id,{...solo,bounty:bounty-1}).eligible,false,id);
  assert.equal(P.evaluateObjectives(id,solo).eligible,true,id);
  assert.equal(P.evaluateObjectives(id,{...solo,bounty:0,crewLevel:crewLevel-1}).eligible,false,id);
  assert.equal(P.evaluateObjectives(id,{...solo,bounty:0,crewLevel}).eligible,true,id);
  for(const key of ['level','power','attribute'])assert.equal(P.evaluateObjectives(id,{...solo,[key]:solo[key]-1}).eligible,false,id+' '+key);
 }
});
test('class objectives select the better allowed attribute or the healer sum from the canonical class role',()=>{
 assert.ok(P);const a={strength:150,dexterity:275,vitality:400,intelligence:200,spirit:100};
 for(const [classId,want] of [['sword',275],['brawler',275],['gunner',275],['rogue',275],['cyborg',400],['strategist',200],['healer',300]])assert.equal(P.primaryAttribute(classId,a).value,want,classId);
 assert.equal(P.primaryAttribute('unknown',a).value,0);
});
test('only the equipped passive is derived, with Onimaru as the sole PvP exception',()=>{
 assert.ok(P);for(const pet of P.catalog.filter(p=>p.id!=='onimaru'))assert.deepEqual(P.deriveEffects(pet.id,{pvp:true}),P.deriveEffects(null));
 assert.equal(P.deriveEffects('onimaru',{pvp:true}).incomingReduction,.10);
 assert.equal(P.deriveEffects('suu').strengthPercent,.08);assert.equal(P.deriveEffects('suu').critChance,0);
 assert.deepEqual(P.deriveEffects('bad-id'),P.deriveEffects(null));
});
test('Suu changes raw permanent strength and intelligence once, without changing the base object',()=>{
 const base=derive(null),pet=derive('suu'),again=derive('suu');
 assert.equal(pet.attributes.strength,base.attributes.strength*1.08);assert.equal(pet.attributes.intelligence,base.attributes.intelligence*1.08);
 assert.equal(pet.attributes.dexterity,base.attributes.dexterity);assert.deepEqual(pet,again);assert.deepEqual(derive('suu',true),base);
});
test('critical/evasion additions respect current global caps and Salome changes only the multiplier',()=>{
 assert.ok(P);const base={crit:.2,evasion:.2,critMultiplier:1.65,maxHP:100,maxEnergy:50,defense:100,moveSpeed:100,huntSpeed:80};
 assert.equal(P.applyStats(base,'hattori').crit,.23);assert.equal(P.applyStats({...base,crit:.64},'hattori').crit,.65);
 assert.equal(P.applyStats(base,'karoo').evasion,.23);assert.equal(P.applyStats({...base,evasion:.74},'karoo').evasion,.75);
 assert.equal(P.applyStats(base,'salome').critMultiplier,1.75);assert.equal(P.applyStats(base,'salome').crit,.2);
 assert.equal(P.applyStats(base,'komachiyo').maxHP,116);assert.equal(P.applyStats(base,'kung_fu_dugong').defense,110);
 assert.equal(P.applyStats(base,'gonbe').moveSpeed,105);assert.equal(P.applyStats(base,'gonbe').huntSpeed,84);assert.equal(base.maxHP,100);
});
test('changing maxima never restores spent HP or energy',()=>{
 assert.ok(P);assert.deepEqual(P.clampResources({hp:55,energy:20},{maxHP:116,maxEnergy:100}),{hp:55,energy:20});
 assert.deepEqual(P.clampResources({hp:110,energy:60},{maxHP:100,maxEnergy:50}),{hp:100,energy:50});
});
test('Onimaru mitigates eligible damage once and preserves immunity and voluntary health costs',()=>{
 assert.ok(P);assert.equal(P.incomingDamage(100,'onimaru',{pve:true}),85);assert.equal(P.incomingDamage(100,'onimaru',{pvp:true}),90);
 assert.equal(P.incomingDamage(0,'onimaru',{pve:true}),0);assert.equal(P.incomingDamage(100,'onimaru',{pve:true,voluntary:true}),100);
});
test('hunt bonuses add only their base share, retain subunit fractions and discard capped Berry',()=>{
 assert.ok(P);assert.deepEqual(P.rewardBonus('chouchou','xp',{base:100,amount:200,remainder:0,eligible:true}),{amount:205,bonus:5,remainder:0});
 let remainder=0,total=0;for(let i=0;i<20;i++){const r=P.rewardBonus('chouchou','xp',{base:1,amount:1,remainder,eligible:true});total+=r.amount;remainder=r.remainder;}assert.equal(total,21);assert.equal(remainder,0);
 assert.deepEqual(P.rewardBonus('den_den_mushi','berry',{base:999,amount:999,remainder:.9,eligible:true}),{amount:1000,bonus:1,remainder:0});
 assert.equal(P.rewardBonus('chouchou','xp',{base:100,amount:200,remainder:0,eligible:false}).amount,200);
 assert.equal(P.rewardBonus('den_den_mushi','xp',{base:100,amount:200,remainder:0,eligible:true}).amount,200);
});
