import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {attributeBuildSchema,characterCommandSchema} from '@mare/shared';
const require=createRequire(import.meta.url),session=require('../../apps/account-client/game-session.js');
const envelope={requestId:randomUUID(),expectedVersion:0,control:{epoch:1,token:'x'.repeat(43)}};
const credits={strength:0,dexterity:0,vitality:0,intelligence:0,spirit:0};

test('attribute automation accepts only a bounded explicit budget and defaults legacy builds to zero',()=>{
  for(const goldBudget of [0,2500,Number.MAX_SAFE_INTEGER]){
    const payload={profile:'sword',automatic:true,goldBudget};
    assert.equal(session.validIntent('attributes.build',payload),true);
    assert.equal(characterCommandSchema.safeParse({...envelope,action:'attributes.build',payload}).success,true);
  }
  const old={profile:'sword',automatic:true};
  assert.equal(session.validIntent('attributes.build',old),true);
  assert.equal(attributeBuildSchema.parse({...old,credits}).goldBudget,0);
  const command=characterCommandSchema.parse({...envelope,action:'attributes.build',payload:old});
  assert.equal(command.action,'attributes.build');
  if(command.action==='attributes.build')assert.equal(command.payload.goldBudget,0);
  for(const payload of [
    {...old,goldBudget:-1},{...old,goldBudget:.5},{...old,goldBudget:'2500'},
    {...old,goldBudget:Number.MAX_SAFE_INTEGER+1},{...old,goldBudget:2500,price:0},
    {...old,goldBudget:2500,points:999},
  ]){
    assert.equal(session.validIntent('attributes.build',payload),false);
    assert.equal(characterCommandSchema.safeParse({...envelope,action:'attributes.build',payload}).success,false);
  }
});
