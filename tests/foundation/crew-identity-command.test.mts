import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {test} from 'node:test';
import {characterCommandSchema} from '../../packages/shared/src/schemas/character-command.js';
const secondFlag='2'+'0'.repeat(1023);

test('crew identity commands accept one editable field and reject caller-supplied price or tag',()=>{
  const envelope={requestId:randomUUID(),expectedVersion:1,control:{token:'x'.repeat(43),epoch:1}};
  for(const [action,payload] of [['crew.rename',{name:'Nova Vela'}],['crew.flag',{flag:secondFlag}]] as const){
    assert.equal(characterCommandSchema.safeParse({...envelope,action,payload}).success,true,action);
    for(const extra of [{cost:0},{tag:'OUTRA'},{crewId:randomUUID()},{name:'Outra',flag:secondFlag}]){
      assert.equal(characterCommandSchema.safeParse({...envelope,action,payload:{...payload,...extra}}).success,false,action+' rejects extra authority');
    }
  }
});
