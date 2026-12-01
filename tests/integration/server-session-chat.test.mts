import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {test} from 'node:test';
import {authDatabase} from './auth-support.mjs';

test('port chat delivers in order only from game entry, without storing player text',()=>authDatabase(async({service,pool})=>{
 const email=randomUUID()+'@example.invalid';
 const a=await service.login(email,'fixture');
 const {id}=await service.createCharacter(a.token,{name:'Coral',classId:'sword',factionId:'pirate'});
 await service.acquireControl(a.token,id);
 const send=(body:string)=>service.sendPortChat(a.token,id,{requestId:randomUUID(),body});
 await send('antes de entrar');
 const entry=(await service.me(a.token)).chatEntry;
 await send('primeira');await send('segunda');
 const bodies=async(token:string,entry?:string)=>(await service.portChat(token,id,entry)).messages.map(m=>m.body);
 assert.deepEqual(await bodies(a.token,entry),['primeira','segunda']);
 const later=await service.login(email,'fixture');
 assert.deepEqual(await bodies(later.token),[]);
 assert.equal((await pool.query("SELECT count(*)::int n FROM mare_game.port_chat_messages WHERE body IN ('antes de entrar','primeira','segunda')")).rows[0].n,0);
}));
