import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {originalInventorySchema} from '@mare/shared';
import {deriveOriginalFighter} from '../../apps/game-server/src/gameplay/character.js';

const require=createRequire(import.meta.url);
const balance=require('../../tools/pets-balance.cjs');
const pets=require('../../pet-rules.cjs');
const bounty=require('../../bounty-system.js');
const talents=require('../../talent-system.js');
function equivalent(actual:unknown,expected:unknown,label:string):void{
  if(typeof actual==='number'&&typeof expected==='number'){
    assert.ok(Math.abs(actual-expected)<=1e-9,`${label}: ${actual} != ${expected}`);return;
  }
  if(actual&&expected&&typeof actual==='object'&&typeof expected==='object'){
    assert.deepEqual(Object.keys(actual).sort(),Object.keys(expected).sort(),label);
    for(const key of Object.keys(actual))equivalent((actual as any)[key],(expected as any)[key],label+'.'+key);
    return;
  }
  assert.deepEqual(actual,expected,label);
}

test('pet balance fixtures match authoritative permanent stats for all classes, factions and legal gear profiles',()=>{
  const cases=balance.scenarios();
  assert.equal(cases.length,7*4*3*2);
  for(const scenario of cases){
    const f=balance.buildFixture(scenario);
    const inventory=originalInventorySchema.parse({catalogId:'original-game-v1',equipment:f.equipment,inventory:[],
      potions:0,materials:0,forgeVersion:5,forgeSeq:0,forgeHistory:[]});
    const state={characterId:'11111111-1111-4111-8111-111111111111',version:1,level:f.level,experience:'0',gold:String(f.history.walletBerry)};
    const authoritative=deriveOriginalFighter(f.classId,f.factionId,state,f.allocated,inventory,f.build,
      undefined,undefined,{registered:[]},undefined,false,0,{},f.metadata.hierarchyTier);
    assert.equal(authoritative.rulesetId,'original-character-v1');
    if(authoritative.rulesetId!=='original-character-v1')assert.fail('Original fighter required');
    // Zod's equipment-key order differs from the legacy fixture: summing the
    // same gear produces ~1e-14 floating differences, but power stays exact.
    equivalent(authoritative.stats,f.stats,JSON.stringify(scenario));
    assert.equal(authoritative.stats.power,f.stats.power,JSON.stringify(scenario));
    assert.equal(authoritative.equippedPetId,undefined);
    assert.equal(talents.validate(f.classId,f.build,f.talent.earned,f.build),'');
    assert.equal(f.talent.legacyBudget,0,'levels never create new talent points');
    for(const item of Object.values(f.equipment).filter(Boolean) as any[]){
      assert.ok(item.level<=f.level);
      assert.equal(item.potential,50);
      assert.ok(item.plus===0||item.plus===3);
      assert.ok(item.sockets.every((socket:unknown)=>!socket));
    }
  }
});

test('bounty is calculated from explicit solo history and canonical primary attributes, without inventing a Haki source',()=>{
  const f=balance.buildFixture({classId:'healer',factionId:'government',level:70,plus:3});
  const value=balance.evaluateFixture(f,'hattori');
  assert.equal(value.primary.value,pets.primaryAttribute('healer',f.stats.attributes).value);
  assert.deepEqual(value.primary.keys,['intelligence','spirit']);
  assert.equal(value.bounty.inputs.crew,0);
  assert.equal(value.bounty.inputs.haki,0);
  assert.equal(value.bounty.inputs.berry,f.history.walletBerry);
  assert.equal(value.bounty.value,bounty.calculate(value.bounty.inputs).berry);
  assert.equal(value.goalsOriginal.requirements.complementary.objectives.find((goal:any)=>goal.id==='bounty').current,value.bounty.value);
  assert.equal(value.goalsOriginal.requirements.complementary.objectives.find((goal:any)=>goal.id==='crew').current,0);
  assert.equal(value.goalsOriginal.requirements.complementary.objectives.find((goal:any)=>goal.id==='bounty').met,
    value.bounty.value>=value.originalRequirements.bounty,'wallet is not compared with the cartaz goal');
  assert.equal(value.sourceCeiling.assumedPrisonFloors,100);
  assert.equal(value.sourceCeiling.isObserved,false);
});

test('balance tool rejects forbidden equipment assumptions rather than silently improving a failing build',()=>{
  const scenario={classId:'sword',factionId:'pirate',level:35,plus:3};
  assert.throws(()=>balance.buildFixture({...scenario,plus:4}),/refinement/i);
  assert.throws(()=>balance.buildFixture({...scenario,potential:100}),/potential/i);
  assert.throws(()=>balance.buildFixture({...scenario,equipmentLevel:36}),/equipment/i);
});

test('the prison evidence advances real sequential encounters with finite potion stock',()=>{
  const fighter=balance.buildFixture({classId:'gunner',factionId:'government',level:35,plus:3});
  const options={potions:2,manaPotions:1};
  const first=balance.runPrisonCourse(fighter,5,1,options);
  assert.deepEqual(balance.runPrisonCourse(fighter,5,1,options),first,'the diagnostic is reproducible');
  assert.equal(first.outcome,'won');
  assert.deepEqual(first.floors.map((floor:any)=>floor.floor),[1,2,3,4,5]);
  assert.equal(first.lastCleared,5);
  assert.ok(first.healthPotionsUsed<=2&&first.manaPotionsUsed<=1);
  assert.deepEqual(options,{potions:2,manaPotions:1},'stock assumptions are never mutated or refilled');
});
