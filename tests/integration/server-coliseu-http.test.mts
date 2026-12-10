import assert from 'node:assert/strict';
import {test} from 'node:test';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import type {AddressInfo} from 'node:net';
import {authDatabase} from './auth-support.mjs';
import {createHttpServer} from '../../apps/game-server/src/http.js';
import {createAuthHandler} from '../../apps/game-server/src/auth/routes.js';

const require=createRequire(import.meta.url);
const {createSession}=require('../../apps/account-client/game-session.js');
const {createController}=require('../../coliseu-ui.js');

test('the shipped HUD and session recover a committed Coliseu response through authenticated HTTP without spending twice', {timeout:120000},()=>authDatabase(async({service,pool,vault})=>{
 const login=await service.login(randomUUID()+'@example.invalid','fixture');
 const visitor=await service.login(randomUUID()+'@example.invalid','fixture');
 const other=await service.createCharacter(visitor.token,{name:'Oponente offline',classId:'gunner',factionId:'marine'});
 const control=await service.acquireControl(visitor.token,other.id);
 for(const action of ['items.initialize','world.initialize','battle.start'])await service.command(visitor.token,other.id,{
  action,payload:{},requestId:randomUUID(),expectedVersion:(await service.characterState(visitor.token,other.id)).version,control
 } as any);
 await pool.query('DELETE FROM mare_game.character_control WHERE character_id=$1',[other.id]);
 await pool.query("UPDATE mare_game.coliseu_settings SET season_anchor=clock_timestamp()-interval '1 day'");
 const server=createHttpServer({isReady:async()=>true,handle:createAuthHandler({service,vault,origin:'https://localhost:9443',cookieSeconds:3600})});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const base='http://127.0.0.1:'+(server.address() as AddressInfo).port;
 const storage=new Map<string,string>();let loseCommittedResponse=false,lost=false,posts=0;
 const client=createSession({
  storage:{getItem:(key:string)=>storage.get(key),setItem:(key:string,value:string)=>storage.set(key,value),removeItem:(key:string)=>storage.delete(key)},
  fetch:async(path:string,options:any={})=>{
   const response=await fetch(base+path,{...options,headers:{...options.headers,origin:'https://localhost:9443',cookie:'__Host-mare_session='+login.token}});
   if(path.endsWith('/commands')&&JSON.parse(options.body||'{}').action==='coliseu.execute'){
    posts++;
    if(loseCommittedResponse&&response.ok){loseCommittedResponse=false;lost=true;await response.text();throw Error('Committed reply lost');}
   }
   return response;
  }
 });
 try{
  await client.load();
  await client.api('/v1/characters',{name:'Corsario',classId:'sword',factionId:'pirate'});
  await client.load();await client.acquire();
  for(const action of ['items.initialize','world.initialize','battle.start'])await client.command(action,{});
  const id=client.data.character.id,controller=createController({session:()=>client});
  await controller.read();
  assert.equal(controller.data.daily.remaining,10);
  loseCommittedResponse=true;
  const matchId=await controller.challenge(controller.data.opponents[0].id);
  assert.ok(matchId,controller.error||'HUD must receive a usable match ID from the real command receipt');
  assert.equal(lost,true);assert.equal(posts,2,'recovery resubmits the same intent once');
  assert.equal(client.pending,null);
  const replay=await controller.replay(matchId);
  assert.equal(replay.id,matchId);assert.equal(replay.mapId,'dressrosa-colosseum');
  assert.equal(replay.automatic,true);assert.equal(replay.potionsAllowed,false);
  assert.equal(replay.actors.find((a:any)=>a.id!==id).id,other.id);
  // The confirmed replay is available before the independent panel and owned
  // state refreshes finish. Assert quota after those authoritative reads settle.
  await controller.read();
  const settledBy=Date.now()+5000;
  while(client.busy&&Date.now()<settledBy)await new Promise(resolve=>setTimeout(resolve,10));
  assert.equal(client.busy,false,'state reconciliation releases the command lane');
  assert.equal(controller.data.daily.used,1);assert.equal(controller.data.daily.remaining,9);
  const ranked=controller.data.ranking.find((a:any)=>a.id===id),portrait=replay.actors.find((a:any)=>a.id===id);
  assert.ok(ranked.appearance96,'the actual ranking response supplies the character portrait');
  for(const key of ['appearance96','equipment','cosmetics','hideHeadgear'])assert.deepEqual(ranked[key],portrait[key],key);
  const historical=controller.data.history[0].opponent,opponent=replay.actors.find((a:any)=>a.id===other.id);
  for(const key of ['appearance96','equipment','cosmetics','hideHeadgear'])assert.deepEqual(historical[key],opponent[key],'history '+key);
  for(const publicView of [ranked,historical])for(const key of ['inventory','accountId','owned','stats','baseStats'])assert.equal(Object.hasOwn(publicView,key),false,key);
  assert.ok(replay.frames.length>1);
  assert.equal(controller.combatLocked,true);
  await assert.rejects(client.command('potions.use',{}),{code:'coliseu_combat_locked'});
  assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.coliseu_matches WHERE challenger_id=$1',[id])).rows[0].n,1);

  const get=(path:string,token=login.token)=>fetch(base+path,{headers:token?{cookie:'__Host-mare_session='+token}:{}});
  assert.equal((await get('/v1/characters/'+id+'/coliseu?faction=marine')).status,200);
  const opponentView=await get('/v1/characters/'+other.id+'/coliseu',visitor.token);
  assert.equal(opponentView.status,200,'the second authenticated client reads its own Coliseu projection');
  assert((await opponentView.json()).ranking.some((entry:any)=>entry.id===id),'both clients observe the committed ranking');
  console.log('Authenticated HTTP clients',JSON.stringify({mode:'coliseu',clients:2,sharedRanking:true,rendered:false,asynchronousOpponent:true}));
  assert.equal((await get('/v1/characters/'+id+'/coliseu?faction=marine&faction=pirate')).status,400);
  assert.equal((await get('/v1/characters/'+id+'/coliseu?opponent='+other.id)).status,400);
  assert.equal((await get('/v1/characters/'+id+'/coliseu','')).status,401);
  assert.equal((await get('/v1/characters/'+id+'/coliseu',visitor.token)).status,404);
  assert.equal((await get('/v1/characters/'+other.id+'/coliseu/matches/'+matchId,visitor.token)).status,404);
  assert.equal((await get('/v1/characters/'+id+'/coliseu/matches/'+matchId+'?points=999')).status,400);
 }finally{
  await client.logout().catch(()=>{});
  server.closeAllConnections();await new Promise<void>(resolve=>server.close(()=>resolve()));
 }
}));
