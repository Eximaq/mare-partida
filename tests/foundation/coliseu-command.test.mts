import {test} from 'node:test';
import assert from 'node:assert/strict';
import {characterCommandSchema} from '@mare/shared';
const envelope={requestId:'11111111-1111-4111-8111-111111111111',expectedVersion:0,control:{epoch:1,token:'x'.repeat(43)}};
test('Coliseu protocol requires a server hall and selected opponent and rejects rewards or combat controls',()=>{
 const challenge={op:'challenge',hallId:'22222222-2222-4222-8222-222222222222',opponentId:'33333333-3333-4333-8333-333333333333'};
 assert.equal(characterCommandSchema.safeParse({...envelope,action:'coliseu.execute',payload:challenge}).success,true);
 assert.equal(characterCommandSchema.safeParse({...envelope,action:'coliseu.execute',payload:{op:'claim',seasonId:'coliseu-1'}}).success,true);
 for(const injected of [{targetId:'22222222-2222-4222-8222-222222222222'},{result:'win'},{points:10},{damage:100},{now:1},{auto:false},{potions:1}])
  assert.equal(characterCommandSchema.safeParse({...envelope,action:'coliseu.execute',payload:{...challenge,...injected}}).success,false);
 for(const payload of [{op:'challenge'},{op:'challenge',opponentId:challenge.opponentId},{op:'challenge',hallId:challenge.hallId},{...challenge,hallId:'forged'}, {op:'claim'},{op:'claim',seasonId:'other'},{...challenge,seasonId:'coliseu-1'},{op:'potion'}])
  assert.equal(characterCommandSchema.safeParse({...envelope,action:'coliseu.execute',payload}).success,false);
});
