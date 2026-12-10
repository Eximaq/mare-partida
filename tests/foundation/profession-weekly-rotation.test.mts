import assert from 'node:assert/strict';
import {test} from 'node:test';
import {eligibleProfessionAreas,professionalTargets,selectProfessionalTarget} from '../../apps/game-server/src/characters/crew-profession-rules.js';

const stats={attack:500,physical:500,elemental:200,speed:1,huntSpeed:160};
const key=(target:ReturnType<typeof selectProfessionalTarget>)=>target&&target.area+':'+target.monster;

test('consecutive professional contracts rotate eligible targets instead of repeating a random draw',()=>{
  const areas=eligibleProfessionAreas(25);
  assert.ok(professionalTargets.filter(target=>areas.includes(target.area)&&Math.abs(target.level-25)<=3).length>1);
  const first=selectProfessionalTarget('profession-rotation-1','2026-12-07',25,stats);
  const next=selectProfessionalTarget('profession-rotation-1','2026-12-14',25,stats);
  assert.ok(first);assert.ok(next);
  assert.notEqual(key(first),key(next));
  assert.deepEqual(selectProfessionalTarget('profession-rotation-1','2026-12-07',25,stats),first);
});

test('weekly rotation preserves level access and repeats only when there is one suitable target',()=>{
  const permitted=eligibleProfessionAreas(20);
  for(const week of ['2026-12-07','2026-12-14','2026-12-21','2026-12-28']){
    const target=selectProfessionalTarget('profession-rotation-0',week,20,stats);
    assert.ok(target);assert.ok(permitted.includes(target.area));
    assert.ok(target.entry<=20&&Math.abs(target.level-20)<=3);
    assert.ok(target.count>=2&&target.rate>=1);
  }
  const first=selectProfessionalTarget('profession-rotation-0','2026-12-07',200,stats);
  const next=selectProfessionalTarget('profession-rotation-0','2026-12-14',200,stats);
  assert.ok(first);assert.ok(next);
  assert.equal(key(first),'marineford-06:jozu');
  assert.equal(key(next),'marineford-06:jozu');
});
