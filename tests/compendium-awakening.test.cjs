'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const A=require('../akuma-system.js'),C=require('../character-system.js'),W=require('../awakening-system.js');
const {classes,factions}=require('../character-catalog.js').create({characters:C});
const fruit='akuma_kuku_kuku',another='akuma_supa_supa';
const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,`${actual} != ${expected}`);
function progress(tier,extra={}){return {akumaCompendium:[fruit],fruitAwakening:{version:1,tiers:{[fruit]:tier}},...extra};}

test('registered awakening tiers accept only reached integer milestones for eligible base records',()=>{
 const registered=A.catalog.map(f=>f.id),tiers=Object.fromEntries(registered.map(id=>[id,5]));
 const game={akumaCompendium:registered,akumaCompendiumTiers:{...tiers,unknown:5}},before=structuredClone(game),normalized=A.registeredTiers(game);
 assert.equal(Object.keys(normalized).length,20);
 for(const f of A.catalog)assert.equal(A.registeredTier(game,f.id),W.supported(f.id)?5:1);
 assert.equal(A.registeredTier(game,'unknown'),1);assert.deepEqual(game,before);
 normalized[fruit]=2;assert.equal(game.akumaCompendiumTiers[fruit],5,'returned maps cannot mutate persistence');
 for(const invalid of [null,[],true,'5',1,1.5,0,-1,6,NaN,Infinity]){
  assert.deepEqual(A.registeredTiers({akumaCompendium:[fruit],akumaCompendiumTiers:{[fruit]:invalid}}),{});
 }
 assert.deepEqual(A.registeredTiers({akumaCompendium:[],akumaCompendiumTiers:{[fruit]:5}}),{});
 assert.deepEqual(A.registeredTiers(null),{});
});

test('registration captures the current attained tier permanently without consuming or duplicating the base record',()=>{
 const game=progress(3,{akumaCompendium:[],inventory:[{id:'owned-fruit',fruitId:fruit}],gold:25000}),before=structuredClone(game);
 const first=A.register(game,fruit);assert.equal(first.ok,true);assert.deepEqual(first.state.akumaCompendium,[fruit]);
 assert.equal(A.registeredTier(first.state,fruit),3);assert.equal(A.compendiumAwakeningBonus(first.state),.003);
 assert.deepEqual(first.state.inventory,game.inventory);assert.equal(first.state.gold,game.gold);assert.deepEqual(game,before);
 assert.deepEqual(A.register(first.state,fruit).state,first.state,'same milestone is idempotent');
 const upgraded=A.register({...first.state,fruitAwakening:{version:1,tiers:{[fruit]:5}}},fruit).state;
 assert.equal(A.registeredTier(upgraded,fruit),5);assert.equal(A.passiveCount(upgraded),1);
 const unequipped={...upgraded,equipment:{},inventory:[],fruitAwakening:{version:1,tiers:{}}};
 assert.equal(A.registeredTier(A.register(unequipped,fruit).state,fruit),5,'permanent record never downgrades with ownership changes');
});

test('awakening alone does not grant compendium HP and rank A/S never gain additional milestones',()=>{
 assert.equal(A.compendiumAwakeningBonus(progress(5)),0,'a separate registration is required');
 for(const f of A.catalog.filter(f=>['A','S'].includes(f.rank))){
  const result=A.register({akumaCompendium:[],fruitAwakening:{version:1,tiers:{[f.id]:5}},akumaCompendiumTiers:{[f.id]:5}},f.id);
  assert.equal(result.ok,true);assert.equal(A.registeredTier(result.state,f.id),1);assert.equal(A.compendiumAwakeningBonus(result.state),0);assert.equal(A.passiveCount(result.state),1);
 }
 const unknown={akumaCompendium:[],gold:1};assert.deepEqual(A.register(unknown,'not-a-fruit'),{ok:false,state:unknown});
});

test('HP milestones are cumulative per fruit and cap at the twenty eligible catalog entries',()=>{
 for(const [tier,expected] of [[1,0],[2,.001],[3,.003],[4,.006],[5,.01]]){
  const game={akumaCompendium:[fruit],akumaCompendiumTiers:{[fruit]:tier}};
  assert.equal(A.compendiumAwakeningBonus(game),expected);
 }
 const mixed={akumaCompendium:[fruit,another,fruit],akumaCompendiumTiers:{[fruit]:4,[another]:3}};
 assert.equal(A.compendiumAwakeningBonus(mixed),.009);
 const complete={akumaCompendium:A.catalog.map(f=>f.id),akumaCompendiumTiers:Object.fromEntries(A.catalog.map(f=>[f.id,5]))};
 assert.equal(A.compendiumAwakeningBonus(complete),.2);assert.equal(A.passiveCount(complete),30);
 close(C.compendiumMultiplier(A.passiveCount(complete))+A.compendiumAwakeningBonus(complete),1.23);
});

test('migration validates permanent tier records without inventing a registration from current awakening',()=>{
 const game=progress(5,{akumaCompendium:[fruit,fruit,another],akumaCompendiumTiers:{[fruit]:3,[another]:'5',akuma_mera_mera:5,missing:5}}),before=structuredClone(game);
 const migrated=A.migrate(game);assert.deepEqual(migrated.akumaCompendium,[fruit,another]);assert.deepEqual(migrated.akumaCompendiumTiers,{[fruit]:3});
 assert.deepEqual(A.migrate(JSON.parse(JSON.stringify(migrated))),migrated);assert.deepEqual(game,before);
 const legacy=A.migrate({akumaCompendium:[fruit]});assert.equal(A.registeredTier(legacy,fruit),1);assert.equal(A.compendiumAwakeningBonus(legacy),0);
 const oldRegistered=A.register(legacy,fruit).state;assert.deepEqual(oldRegistered,legacy,'historical Tier 1 registration keeps its shape');
});

test('character derives additional compendium HP only from base life with strength and gear contribution unchanged',()=>{
 const player={classId:'sword',level:20,attributes:{strength:10,vitality:15}},gear={attack:12,defense:8,hp:500,attributes:{strength:7,vitality:4},akumaRegistered:1};
 const base=C.derive(player,classes.sword,factions.marine,gear),awakened=C.derive(player,classes.sword,factions.marine,{...gear,akumaAwakeningHp:.01});
 const noFlatHP=C.derive(player,classes.sword,factions.marine,{...gear,hp:0});
 close(awakened.maxHP-base.maxHP,noFlatHP.maxHP/C.compendiumMultiplier(1)*.01);
 // Power and vitality regeneration already derive from maxHP; their existing
 // formulas follow the new life total without granting an additional attribute.
 const {maxHP:baseHP,power:basePower,healthRegen:baseRegen,vitalityHealthRegen:baseVitalityRegen,...baseOthers}=base;
 const {maxHP:awakenedHP,power:awakenedPower,healthRegen:awakenedRegen,vitalityHealthRegen:awakenedVitalityRegen,...awakenedOthers}=awakened;
 assert.deepEqual(awakenedOthers,baseOthers,'attributes, attack, defense, cadence and potency do not gain the HP milestone');
 close(awakenedRegen-baseRegen,(awakenedHP-baseHP)*base.vitalityRegenRate);
 close(awakenedVitalityRegen-baseVitalityRegen,(awakenedHP-baseHP)*base.vitalityRegenRate);assert.ok(awakenedPower>=basePower);
 const unregistered=C.derive(player,classes.sword,factions.marine,{...gear,akumaRegistered:0});
 close(base.preAttributes.strength-unregistered.preAttributes.strength,(C.birth.sword.strength+10)*.001);
 for(const invalid of [undefined,null,NaN,Infinity,-1,'0.1'])assert.equal(C.derive(player,classes.sword,factions.marine,{...gear,akumaAwakeningHp:invalid}).maxHP,base.maxHP);
 assert.equal(C.derive(player,classes.sword,factions.marine,{...gear,akumaAwakeningHp:.9}).maxHP,C.derive(player,classes.sword,factions.marine,{...gear,akumaAwakeningHp:.2}).maxHP);
});
