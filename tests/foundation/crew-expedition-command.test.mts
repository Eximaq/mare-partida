import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {test} from 'node:test';
import {characterCommandSchema} from '../../packages/shared/src/schemas/character-command.js';

const envelope={requestId:randomUUID(),expectedVersion:2,control:{epoch:1,token:'a'.repeat(43)}};
const parse=(payload:unknown)=>characterCommandSchema.safeParse({...envelope,action:'crew.expedition',payload});

test('crew expedition accepts only server-timed intent commands and a private encounter id',()=>{
  assert.equal(parse({op:'begin'}).success,true);
  const encounterId=randomUUID();
  for(const command of [undefined,{type:'move',x:500,y:300},{type:'auto',enabled:true},{type:'target'},
    {type:'skill',index:1},{type:'fruit',key:'2'},{type:'haki'},{type:'haki-toggle',branch:'observation'},
    {type:'transform',enabled:false},{type:'potion',kind:'health'}]){
    assert.equal(parse({op:'advance',encounterId,...(command?{command}:{})}).success,true,JSON.stringify(command));
  }
  assert.equal(parse({op:'leave',encounterId}).success,true);
  for(const payload of [{op:'begin',damage:1000000},{op:'begin',crewId:randomUUID()},
    {op:'advance',encounterId,now:999999},{op:'advance',encounterId,damage:100},
    {op:'advance',encounterId,command:{type:'move',x:Infinity,y:300}},
    {op:'advance',encounterId,command:{type:'skill',index:3}},
    {op:'advance',encounterId,command:{type:'potion',kind:'health',amount:999}},
    {op:'advance'},{op:'leave',encounterId,coins:8}])assert.equal(parse(payload).success,false,JSON.stringify(payload));
});

test('supply purchases accept only known items and never client prices or quantities',()=>{
  const parseSupply=(payload:unknown)=>characterCommandSchema.safeParse({...envelope,action:'crew.buy-supply',payload});
  for(const itemId of ['laugh-tale-star','kairoseki-anchor'])assert.equal(parseSupply({itemId}).success,true);
  for(const payload of [{itemId:'laugh-tale-star',price:0},{itemId:'kairoseki-anchor',quantity:10},{itemId:'unknown'}])
    assert.equal(parseSupply(payload).success,false);
});
