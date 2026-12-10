import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {characterCommandSchema} from '../../packages/shared/src/schemas/character-command.js';

const envelope=()=>({requestId:randomUUID(),expectedVersion:0,control:{epoch:1,token:'a'.repeat(43)},action:'duel.execute'});
test('duel intents accept only server-owned rules and explicit manual actions',()=>{
 for(const allowPotions of [false,true])for(const allowAkuma of [false,true]){
  const input={...envelope(),payload:{op:'invite',targetId:randomUUID(),rules:{allowPotions,allowAkuma}}};
  assert.equal(characterCommandSchema.safeParse(input).success,true);
 }
 for(const payload of [{op:'respond',inviteId:randomUUID(),accept:true},{op:'cancel',inviteId:randomUUID()},{op:'leave'},{op:'attack',targetId:randomUUID()}])
  assert.equal(characterCommandSchema.safeParse({...envelope(),payload}).success,true);
});
test('duel cannot accept injected clocks, damage, rewards, rules or automatic combat',()=>{
 const valid={op:'invite',targetId:randomUUID(),rules:{allowPotions:true,allowAkuma:false}};
 for(const payload of [{...valid,damage:100},{...valid,now:100},{...valid,rules:{...valid.rules,auto:true}},
  {...valid,rules:{allowPotions:true}},{op:'attack',targetId:randomUUID(),damage:999},
  {op:'respond',inviteId:randomUUID(),accept:true,rules:{allowPotions:true,allowAkuma:true}},{op:'auto',enabled:true}])
  assert.equal(characterCommandSchema.safeParse({...envelope(),payload}).success,false);
});
