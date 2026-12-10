import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {test} from 'node:test';

// This pure rule module can also be checked before the workspace build.
const rules=createRequire(import.meta.url)('../../apps/game-server/src/characters/crew-config.ts');

test('expedition rewards grow sublinearly and reject non-finite or negative damage',()=>{
  assert.equal(typeof rules.crewExpeditionCoins,'function');
  const coins=rules.crewExpeditionCoins;
  for(const damage of [0,-1,NaN,Infinity,-Infinity])assert.equal(coins(damage),0);
  const low=coins(1000),middle=coins(10000),high=coins(1000000);
  assert.ok(low>0&&middle>low&&high>=middle);
  assert.ok(middle<10*low,'ten times more damage must not yield ten times more currency');
  assert.ok(coins(Number.MAX_SAFE_INTEGER)<=8);
  for(let damage=1;damage<=1e7;damage*=2)assert.ok(coins(damage)>=coins(damage/2));
});

test('ship projects consume supplies from the associated permanent professions',()=>{
  assert.equal(typeof rules.crewMaterialRequirements,'function');
  assert.deepEqual(rules.crewMaterialRequirements('infirmary',1).map((r:any)=>r.profession),['doctor']);
  assert.deepEqual(rules.crewMaterialRequirements('galley',1).map((r:any)=>r.profession),['cook']);
  assert.deepEqual(rules.crewMaterialRequirements('hull',1).map((r:any)=>r.profession).sort(),['carpenter','command','cook','doctor','navigator']);
  for(const facility of rules.crewFacilities){
    let previous=0;
    for(let level=1;level<5;level++){
      const rows=rules.crewMaterialRequirements(facility,level);
      assert.ok(rows.length>0);
      const total=rows.reduce((sum:number,row:any)=>sum+row.required,0);
      assert.ok(total>previous);previous=total;
      assert.ok(rows.every((row:any)=>Number.isSafeInteger(row.required)&&row.required>0));
    }
    assert.deepEqual(rules.crewMaterialRequirements(facility,5),[]);
  }
});
