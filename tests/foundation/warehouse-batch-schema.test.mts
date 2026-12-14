import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {characterCommandSchema} from '../../packages/shared/src/schemas/character-command.js';

test('batch storage accepts only a nonempty unique selection within inventory capacity',()=>{
  const envelope={requestId:randomUUID(),expectedVersion:0,control:{epoch:1,token:'a'.repeat(43)},action:'items.store'};
  const ids=Array.from({length:250},()=>randomUUID());
  for(const payload of [{itemId:ids[0]},{itemIds:ids.slice(0,2)},{itemIds:ids}])
    assert.equal(characterCommandSchema.safeParse({...envelope,payload}).success,true);
  for(const payload of [{itemIds:[]},{itemIds:[ids[0],ids[0]]},{itemIds:['']},{itemIds:[...ids,randomUUID()]},
    {itemId:ids[0],itemIds:[ids[0]]},{itemIds:[ids[0]],quantity:2},{itemIds:[ids[0]],capacity:999}])
    assert.equal(characterCommandSchema.safeParse({...envelope,payload}).success,false);
});

test('batch withdrawal accepts the warehouse selection limit without accepting quantities or duplicate IDs',()=>{
  const envelope={requestId:randomUUID(),expectedVersion:0,control:{epoch:1,token:'a'.repeat(43)},action:'items.withdraw'};
  const ids=Array.from({length:300},()=>randomUUID());
  for(const payload of [{itemId:ids[0]},{itemIds:ids.slice(0,2)},{itemIds:ids}])
    assert.equal(characterCommandSchema.safeParse({...envelope,payload}).success,true);
  for(const payload of [{itemIds:[]},{itemIds:[ids[0],ids[0]]},{itemIds:['']},{itemIds:[...ids,randomUUID()]},
    {itemId:ids[0],itemIds:[ids[0]]},{itemIds:[ids[0]],quantity:2},{itemIds:[ids[0]],capacity:999}])
    assert.equal(characterCommandSchema.safeParse({...envelope,payload}).success,false);
});
