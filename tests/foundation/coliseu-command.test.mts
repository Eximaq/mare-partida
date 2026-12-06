import {test} from 'node:test';
import assert from 'node:assert/strict';
import {characterCommandSchema} from '@mare/shared';
const envelope={requestId:'11111111-1111-4111-8111-111111111111',expectedVersion:0,control:{epoch:1,token:'x'.repeat(43)}};
test('Coliseu protocol accepts matchmaking intent and rejects caller-selected opponents, rewards or combat controls',()=>{
 assert.equal(characterCommandSchema.safeParse({...envelope,action:'coliseu.execute',payload:{op:'challenge'}}).success,true);
 assert.equal(characterCommandSchema.safeParse({...envelope,action:'coliseu.execute',payload:{op:'claim',seasonId:'coliseu-1'}}).success,true);
 for(const injected of [{targetId:'22222222-2222-4222-8222-222222222222'},{result:'win'},{points:10},{damage:100},{now:1},{auto:false},{potions:1}])
  assert.equal(characterCommandSchema.safeParse({...envelope,action:'coliseu.execute',payload:{op:'challenge',...injected}}).success,false);
 for(const payload of [{op:'claim'},{op:'claim',seasonId:'other'},{op:'challenge',seasonId:'coliseu-1'},{op:'potion'}])
  assert.equal(characterCommandSchema.safeParse({...envelope,action:'coliseu.execute',payload}).success,false);
});
