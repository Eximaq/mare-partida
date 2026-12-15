import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {characterCommandSchema} from '@mare/shared';

const envelope=()=>({requestId:randomUUID(),expectedVersion:1,control:{epoch:1,token:'p'.repeat(43)}});
test('party management accepts bounded intents and keeps self preferences separate from captain assignments',()=>{
 for(const [action,payload] of [
  ['party.configure',{targetPolicy:'lowest_hp',lootMemberId:randomUUID()}],
  ['party.configure',{lootMemberId:'random'}],
  ['party.configure',{lootMemberId:null}],
  ['party.member',{memberId:randomUUID(),role:'support'}],
  ['party.preferences',{autoFollow:true}],
  ['party.rejoin',{}],
 ] as const)assert.equal(characterCommandSchema.safeParse({...envelope(),action,payload}).success,true,action);
 for(const [action,payload] of [
  ['party.configure',{}],['party.configure',{targetPolicy:'unknown'}],
  ['party.configure',{lootMemberId:'someone'}],
  ['party.member',{memberId:randomUUID(),role:'administrator'}],
  ['party.preferences',{autoFollow:true,memberId:randomUUID()}],
  ['party.preferences',{autoFollow:'yes'}],['party.rejoin',{memberId:randomUUID()}],
 ] as const)assert.equal(characterCommandSchema.safeParse({...envelope(),action,payload}).success,false,action);
});
