import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {test} from 'node:test';
import {authDatabase} from './auth-support.mjs';
import {readJournalUpdates} from '../../apps/game-server/src/characters/journal.js';

test('staff announcements require a role, publish once and track the latest patch per character',async()=>authDatabase(async({pool,service})=>{
 async function actor(name:string){
  const {token}=await service.login(randomUUID()+'@example.invalid','fixture');
  const {id}=await service.createCharacter(token,{name,classId:'sword',factionId:'pirate'});
  await service.acquireControl(token,id);
  return {id,send:(body:string,requestId=randomUUID())=>service.sendPortChat(token,id,{body,requestId}),
   read:(mid:string)=>service.readPortChatAttention(token,id,'journal',mid),
   polls:async()=> (await service.portChat(token,id)).broadcasts??[]};
 }
 const admin=await actor('Marujo Sol'),player=await actor('Marujo Lua');
 await assert.rejects(admin.send('/aviso teste'),{code:'staff_forbidden'});
 await pool.query('CREATE TABLE mare_game.account_staff_roles(account_id uuid PRIMARY KEY, rank text NOT NULL)');
 await pool.query("INSERT INTO mare_game.account_staff_roles SELECT account_id,'ADM' FROM mare_game.characters WHERE id=$1",[admin.id]);
 await assert.rejects(player.send('/patch teste'),{code:'staff_forbidden'});
 const id=randomUUID(),body='/patch Atualize a página';
 await admin.send(body,id);
 await admin.send(body,id);
 await assert.rejects(admin.send('/patch outro',id),{code:'request_conflict'});
 await assert.rejects(admin.send('/patch outro'),{code:'rate_limited'});
 await admin.send('/aviso Evento em 5 minutos');
 assert.deepEqual((await player.polls()).map(r=>r.kind).sort(),['alert','patch']);
 await player.read(id);await player.read(id);
 assert.deepEqual((await player.polls()).map(r=>r.kind),['alert']);
 assert.equal((await admin.polls()).find(r=>r.kind==='patch')?.id,id);
 const client=await pool.connect();
 try{
  for(const a of [player,admin]){
   const items=(await readJournalUpdates(client,a.id)).updates.filter(r=>r.id==='patch-'+id);
   assert.equal(items.length,1);assert.equal(items[0]?.summary,'Atualize a página');
   assert.equal(items[0]?.isNew,a===admin);
  }
 }finally{client.release();}
}));
