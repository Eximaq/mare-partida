import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {characterCommandSchema,characterCommandResultSchema} from '../../packages/shared/src/schemas/character-command.js';

const envelope=()=>({requestId:randomUUID(),expectedVersion:0,control:{epoch:1,token:'a'.repeat(43)},action:'duel.execute'});
test('movement may carry only an optional player selection, never combat values',()=>{
 for(const action of ['world.move','world.stop']){
  const point=action==='world.move'?{x:500,y:700}:{};
  for(const targetId of [randomUUID(),null])assert.equal(characterCommandSchema.safeParse({...envelope(),action,payload:{...point,targetId}}).success,true);
  for(const injected of [{targetId:42},{targetId:'outsider'},{targetId:randomUUID(),damage:999},{targetId:randomUUID(),auto:true}])
   assert.equal(characterCommandSchema.safeParse({...envelope(),action,payload:{...point,...injected}}).success,false);
 }
});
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
test('realtime receipts accept strict arena markers while immutable older receipts remain valid',()=>{
 const old={requestId:randomUUID(),action:'world.stop',state:{characterId:randomUUID(),version:1,level:1,experience:'0',gold:'0'}};
 assert.deepEqual(characterCommandResultSchema.parse(old),old);
 for(const mode of ['duel','god-valley']){
  const current={...old,realtime:{mode,roomId:randomUUID()}};assert.deepEqual(characterCommandResultSchema.parse(current),current);
 }
 for(const realtime of [{mode:'pve',roomId:randomUUID()},{mode:'duel',roomId:''},{mode:'duel',roomId:'x'.repeat(41)},
  {mode:'duel',roomId:randomUUID(),inventorySafe:true},{roomId:randomUUID()},{mode:'god-valley'}])
  assert.equal(characterCommandResultSchema.safeParse({...old,realtime}).success,false);
 assert.equal(characterCommandSchema.safeParse({...envelope(),payload:{op:'attack',targetId:randomUUID()},realtime:{mode:'duel',roomId:randomUUID()}}).success,false,
  'the acknowledgement cannot be supplied by a client command');
});
