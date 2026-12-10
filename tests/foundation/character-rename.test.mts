import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {characterCommandSchema} from '@mare/shared';

const {validIntent}=createRequire(import.meta.url)('../../apps/account-client/game-session.js');
const envelope={requestId:randomUUID(),expectedVersion:0,control:{epoch:1,token:'x'.repeat(43)}};

test('a nickname change reaches the authoritative command with the same name limits as creation',()=>{
 for(const name of ['Novo Pirata','Águia Azul','  Joa\u0303o  ']){
  const payload={name};
  const parsed=characterCommandSchema.safeParse({...envelope,action:'profile.rename',payload});
  assert.equal(parsed.success,true,'valid nickname '+name);
  if(parsed.success)assert.equal((parsed.data.payload as {name:string}).name,name.normalize('NFC').trim());
  assert.equal(validIntent('profile.rename',payload),true);
 }
 for(const payload of [{name:''},{name:'   '},{name:'1234567890123'},{name:'<script>'},{name:'Novo',price:0},{name:'Novo',characterId:randomUUID()},{name:4}]){
  assert.equal(characterCommandSchema.safeParse({...envelope,action:'profile.rename',payload}).success,false);
  assert.equal(validIntent('profile.rename',payload),false);
 }
 assert.equal(characterCommandSchema.safeParse({...envelope,action:'kairoseki.buy',payload:{product:'change-name'}}).success,false,'the rename service cannot be bought without choosing a name');
});
