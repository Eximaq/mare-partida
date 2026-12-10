import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
const require=createRequire(import.meta.url);
const characters=require('../../character-system.js');
test('shared catalog keeps seven classes and four factions with the approved skill cooldowns',()=>{
  const rules=require('../../character-catalog.js');
  const catalog=rules.create({characters});
  // Skill descriptions expose the distinct PvE and PvP behavior of this balance.
  assert.equal(createHash('sha256').update(JSON.stringify(catalog)).digest('hex'),'749f29ae3c610115a6b530cc3bd7b4ef1fe97ab504b104ab8e26756deebf8e9e');
  assert.equal(Object.keys(catalog.classes).length,7);assert.equal(Object.keys(catalog.factions).length,4);
  assert.deepEqual(catalog.classes.cyborg.skills.map((skill:{cd:number})=>skill.cd),[10,13]);
  assert.deepEqual(catalog.classes.strategist.skills.map((skill:{cd:number})=>skill.cd),[6,11]);
  assert.deepEqual(catalog.classes.healer.skills.map((skill:{cd:number})=>skill.cd),[8,13]);
  const again=rules.create({characters});catalog.classes.sword.attack=999;
  assert.equal(again.classes.sword.attack,14,'assembly must not share mutable definitions');
});
test('original XP curve has no alpha level20 cap and uses bounded twenty-level advancement',()=>{
  const rules=require('../../character-catalog.js');
  for(const level of [1,2,20,21,50,100,1000])assert.equal(rules.legacyXpNeeded(level),Math.round(80+25*Math.pow(level-1,1.55)));
  assert.equal(rules.version4XpNeeded(2),44);assert.equal(rules.version4XpNeeded(20),680);
  const threshold=18209n+BigInt(rules.xpNeeded(20));
  const pending=rules.advance({level:20,start:18209n,experience:threshold-1n});
  assert.equal(pending.level,20);
  const step=rules.advance({level:20,start:18209n,experience:threshold});
  assert.equal(step.level,21);assert.equal(step.start,threshold);
  const cappedWork=rules.advance({level:1,start:0n,experience:9223372036854775807n});
  assert.equal(cappedWork.level,21,'twenty iterations per reward matches gainXP without unbounded CPU work');
  assert.equal(cappedWork.levels.length,20);
  assert.throws(()=>rules.xpNeeded(NaN));assert.throws(()=>rules.xpNeeded(0));
});
