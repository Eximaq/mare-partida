import test from 'node:test';
import assert from 'node:assert/strict';
import {staffBroadcast,readBroadcasts} from '../../apps/game-server/src/characters/staff-broadcast.js';
const id='00111111-1111-4111-8111-111111111111',requestId='00222222-2222-4222-8222-222222222222';
test('ordinary messages stay in chat and empty or crew announcements cannot leak',async()=>{
 const c:any={query(){throw Error('unexpected write')}};
 assert.equal(await staffBroadcast(c,id,{requestId,body:'bom dia'}),false);
 for(const item of [{body:'/aviso'},{body:'/patch   '},{body:'/aviso oi',channel:'crew' as const}])
  await assert.rejects(staffBroadcast(c,id,{requestId,...item}),{code:'invalid_request'});
});
test('notice roles are checked on the server, with no fallback to posting in chat',async()=>{
 const c:any={query:async()=>({rows:[{result:'denied'}]})};
 await assert.rejects(staffBroadcast(c,id,{requestId,body:'/aviso oi'}),{code:'staff_forbidden'});
});
test('patch and alert are distinct and user text stays a parameter',async()=>{
 for (const [body,kind] of [['/patch novo','patch'],['/AVISO novo','alert']] as const){
  const c:any={query:async(q:string,args:string[])=>{assert(!q.includes('novo'));assert.deepEqual(args,[id,requestId,kind,'novo']);return {rows:[{result:'ok'}]}}};
  assert.equal(await staffBroadcast(c,id,{requestId,body}),true);
 }
 assert.deepEqual(await readBroadcasts({query:async()=>({rows:[]})} as any,id),[]);
});
