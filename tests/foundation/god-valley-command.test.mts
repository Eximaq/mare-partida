import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {characterCommandSchema} from '@mare/shared';
const require=createRequire(import.meta.url);
const {validIntent}=require('../../apps/account-client/game-session.js');
const envelope={requestId:'11111111-1111-4111-8111-111111111111',expectedVersion:0,control:{epoch:1,token:'x'.repeat(43)},action:'godValley.execute'};
test('God Valley registration and shop intent survive client persistence and server validation',()=>{
 for(const payload of [{op:'register'},{op:'unregister'},{op:'leave'},{op:'buy',branch:'armament'},{op:'buy',branch:'observation'}]){
  assert(validIntent(envelope.action,payload));
  assert(characterCommandSchema.safeParse({...envelope,payload}).success);
 }
});
test('God Valley clients cannot set roster ownership, currency prices or rewards',()=>{
 for(const payload of [{op:'register',faction:'pirate'},{op:'register',level:185},{op:'buy',branch:'armament',price:0},{op:'buy',branch:'observation',quantity:99},{op:'reward',coins:10},{op:'buy',branch:'conqueror'}]){
  assert.equal(validIntent(envelope.action,payload),false);
  assert.equal(characterCommandSchema.safeParse({...envelope,payload}).success,false);
 }
});
