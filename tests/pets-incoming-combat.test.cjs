'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const E=require('../world-battle.cjs'),chars=require('../character-system.js'),T=require('../talent-system.js');
function fixture(petId,pvp,{classId='sword',build=T.empty(),hp=2000,energy=2000}={}){
 const stats=chars.derive({classId,level:70},E.catalog.classes[classId],E.catalog.factions.pirate,{attack:0,defense:0,hp:0});
 Object.assign(stats,{maxHP:2000,maxEnergy:2000,physical:400,elemental:400,attack:400,defense:0,magicDefense:0,crit:0,accuracy:1,evasion:0,healthRegen:0,vitalityHealthRegen:0,vitalityRegenRate:0,mitigation:0,impactResistancePercent:0});
 const baseStats={...stats,equippedPetId:petId,petPassiveEnabled:!pvp||petId==='onimaru'};
 const b=E.create(null,stats,1000,()=>.5);b.area='beach';b.autoSkills=false;b.hp=hp;b.energy=energy;
 const target={id:'enemy',x:1030,y:1000,alive:true,hp:10000,maxHP:10000,defense:0,magicDefense:0,evasion:0,accuracy:1,source:pvp?'kingdom-war':'world',type:'fighter',reach:40,attack:400,returning:false,engaged:true,speed:0,attackClock:0};
 b.mobs=[target];b.targetId=target.id;
 const hero={x:1000,y:1000,direction:'right'},nav={map:{spawn:hero,width:3072,height:2304},walkable:()=>true,clear:()=>true,projectileClear:()=>true};
 const context={id:'me',hero,nav,stats,baseStats,classId,factionId:'pirate',level:70,build,rng:()=>.5,shared:{actorId:'me',owns:()=>!pvp},...(pvp?{pvp:{hit:()=>{},impacts:[{source:target,amount:100,physical:true}]}}:{})};
 E.step(b,{...context,now:1050,dt:pvp?0:.05});return b;
}
test('the authoritative incoming PvP pipeline applies Onimaru ten percent once, after the attacker scale',()=>{
 assert.equal(fixture(null,true).hp,1900);assert.equal(fixture('onimaru',true).hp,1910);
 for(const petId of ['komachiyo','karoo','kung_fu_dugong','suu'])assert.equal(fixture(petId,true).hp,1900,petId+' is inactive');
});
function fullBuild(classId,keystone,ultimate=null,branch=0){
 const build={nodes:Object.fromEntries(Array.from({length:5},(_,tier)=>[`${classId}-${branch}-${tier}`,10])),keystone,ultimate};
 assert.equal(T.validate(classId,build,54,build),'');return build;
}
test('Onimaru prevents lethal talent triggers when the mitigated impact leaves HP',()=>{
 for(const [classId,keystone,ultimate,branch,cooldown] of [
  ['brawler','concussion','immortal',0,'immortalUntil'],
  ['cyborg','energyShield',null,1,'energyShieldUntil'],
  ['healer','chain','guardianAngel',0,'guardianUntil']
 ]){
  const options={classId,build:fullBuild(classId,keystone,ultimate,branch),hp:95};
  assert.ok(fixture(null,true,options).talentCooldowns[cooldown]>1000,`${cooldown} is exercised without the pet`);
  const pet=fixture('onimaru',true,options);
  assert.equal(pet.hp,5,classId);assert.equal(pet.talentCooldowns[cooldown]||0,0,classId);
  assert.equal(pet.events.some(e=>e.type==='talent'&&['immortal','energyShield','guardianAngel'].includes(e.kind)),false);
 }
});
test('Onimaru reduces eligible incoming damage before Archmage absorbs it, with no resource refill',()=>{
 const options={classId:'strategist',build:fullBuild('strategist','echo','archmage'),hp:95,energy:200};
 const plain=fixture(null,true,options),pet=fixture('onimaru',true,options);
 assert.equal(plain.energy,100);assert.equal(pet.energy,110);assert.equal(pet.hp,95);
});
test('the authoritative monster impact applies Onimaru fifteen percent once and reports actual damage',()=>{
 const base=fixture(null,false),pet=fixture('onimaru',false),damage=2000-base.hp;
 assert.ok(damage>0,'the enemy really lands a hit');
 assert.equal(2000-pet.hp,Math.floor(damage*.85));
 assert.equal(pet.events.find(e=>e.type==='hurt').amount,2000-pet.hp);
});

test('pets preserve in-flight encounters from both sides of the daily prison integration',()=>{
 for(const rulesHash of [
  '3dc557cce5f8f5f995a4c49c0d7f6c015416ff1e00b5020321c2d5374dce8082',
  'b7a0ce17bf68a888e4aef65b5bedde4b14d2c37ccc4a6c6085d4f8945ff6205b',
 ]){
  const state={rulesHash,hp:91,mobs:[{id:'active',hp:13}],cooldowns:[2,0],projectiles:[{targetId:'active'}]};
  const expected={...structuredClone(state),rulesHash:E.rulesHash};
  E.upgradeBalance(state);
  assert.deepEqual(state,expected);
 }
});
