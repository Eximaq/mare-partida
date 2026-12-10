import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import type {PoolClient} from 'pg';
import {executeDuel} from '../../apps/game-server/src/characters/duel.js';
import {assertChroniclesAllowed,executeChronicles} from '../../apps/game-server/src/characters/chronicles.js';

const require=createRequire(import.meta.url),world=require('../../world-catalog.cjs').load(),battle=require('../../world-battle.cjs');
const rules={allowPotions:true,allowAkuma:true};

// Read fixtures drive the real admission handlers. Mutation receipts are recorded
// so rejection must precede invitations, readiness changes or transfers.
function fixture(options:{chronicle?:'preparing'|'active';chronicleIdOnly?:boolean;reservedPlayer?:'sender'|'target';duel?:'preparing'|'active';chroniclesAvailable?:boolean}={}){
 const sender=randomUUID(),target=randomUUID(),encounter=randomUUID(),match=randomUUID(),invite=randomUUID(),nonce=randomUUID(),now=new Date();
 const state=(id:string)=>({characterId:id,version:1,level:60,experience:'0',gold:'120'});
 const members=[sender,target].map(character_id=>({character_id,account_id:randomUUID(),session_id:randomUUID(),authorized:true,connected:true,epoch:1}));
 const reserved=options.reservedPlayer==='sender'?sender:target,writes:string[]=[];
 const chronicleMember=(id:string)=>id===reserved&&options.chronicle&&!options.chronicleIdOnly;
 const client={async query(sql:string,args:any[]=[]){
  const rows=(values:any[]=[])=>({rows:values,rowCount:values.length});
  if(sql.includes('to_regclass(')){
   const table=/to_regclass\('mare_game\.([^']+)'\)/.exec(sql)?.[1];
   return rows([{present:['duel_matches','duel_members','character_battles'].includes(table??'')||table==='chronicles_encounters'&&options.chroniclesAvailable!==false?table:null}]);
  }
  if(sql==='SELECT clock_timestamp() now')return rows([{now}]);
  if(sql.includes('FROM mare_game.duel_members m JOIN mare_game.duel_matches'))return rows(options.duel&&args[0]===target?[{id:match,state:{phase:options.duel,rules},tick_at:now}]:[]);
  if(sql.includes('FROM mare_game.duel_members WHERE'))return rows(options.duel&&args[0]===target?[{character_id:target,match_id:match}]:[]);
  if(sql.includes('FROM mare_game.chronicles_members WHERE'))return rows(chronicleMember(args[0])?[{encounter_id:encounter,character_id:args[0]}]:[]);
  if(sql.includes('FROM mare_game.chronicles_encounters WHERE'))return rows([{id:encounter,guardian_id:'benn-beckman',leader_id:target,status:options.chronicle??'preparing',nonce,expires_at:new Date(+now+60000),simulation:{mobs:[]}}]);
  if(sql.includes('FROM mare_game.chronicles_members m JOIN'))return rows([members[1]]);
  if(sql.includes('FROM mare_game.characters ch JOIN mare_game.accounts'))return rows(members);
  if(sql.includes('pg_try_advisory_xact_lock'))return rows([{locked:true}]);
  if(sql.startsWith('SELECT id FROM mare_game.characters WHERE id=ANY'))return rows(args[0].map((id:string)=>({id})));
  if(sql.includes('FROM mare_game.character_progression p JOIN'))return rows([state(args[0])]);
  if(sql.startsWith('SELECT simulation FROM mare_game.character_battles'))return rows([{simulation:{rulesHash:battle.rulesHash,hp:100,mobs:[],
   ...(options.chronicle==='active'&&args[0]===reserved?{chroniclesInstanceId:encounter}:{}),...(options.duel==='active'&&args[0]===target?{duelInstanceId:match}:{})}}]);
  if(sql.includes('FROM mare_game.character_world w'))return rows(args[0].map((character_id:string)=>({character_id,rules_hash:world.rulesHash,map_id:'lobby',area:null,
   ...world.navigation('lobby').map.spawn,path:[],speed:0,direction:'front',started_at:now,sampled_at:now,motion_until:now})));
  if(sql.startsWith('SELECT * FROM mare_game.duel_invites'))return rows([{id:invite,sender_id:sender,target_id:target,status:'pending',expires_at:new Date(+now+60000),rules}]);
  if(sql.startsWith('SELECT count(*) n FROM mare_game.duel_invites'))return rows([{n:0}]);
  if(sql.startsWith('SELECT 1 FROM mare_game.')||sql.startsWith('SELECT i.inventory'))return rows();
  if(/^(INSERT|UPDATE|DELETE) /.test(sql)){writes.push(sql);return {rows:[],rowCount:sql.startsWith('UPDATE mare_game.characters')?args[0].length:1};}
  throw new Error('Unexpected admission fixture query: '+sql);
 }} as unknown as PoolClient;
 return {sender,target,nonce,invite,writes,client,state};
}

test('a preparing Chronicle rejects duel entry while preserving movement and social actions',()=>{
 const room={status:'preparing'};
 assert.throws(()=>assertChroniclesAllowed(room,'duel.execute'),{code:'chronicles_leave_required'});
 for(const action of ['chronicles.execute','world.move','world.stop','message.send','state.sync'])assert.doesNotThrow(()=>assertChroniclesAllowed(room,action));
});

for(const phase of ['preparing','active'] as const)for(const reservedPlayer of ['sender','target'] as const){
 test(`duel invitations cannot reserve a ${reservedPlayer} in a ${phase} Chronicle`,async()=>{
  const f=fixture({chronicle:phase,reservedPlayer});
  await assert.rejects(executeDuel(f.client,f.sender,{action:'duel.execute',requestId:randomUUID(),payload:{op:'invite',targetId:f.target,rules}},f.state(f.sender)),{code:'duel_player_unavailable'});
  assert.deepEqual(f.writes,[]);
 });
}

test('accepting an outstanding duel invitation rechecks the sender Chronicle reservation',async()=>{
 const f=fixture({chronicle:'preparing',reservedPlayer:'sender'});
 await assert.rejects(executeDuel(f.client,f.target,{action:'duel.execute',requestId:randomUUID(),payload:{op:'respond',inviteId:f.invite,accept:true}},f.state(f.target)),{code:'duel_player_unavailable'});
 assert.deepEqual(f.writes,[]);
});

test('a Chronicle battle projection remains unavailable even if its membership is absent',async()=>{
 const f=fixture({chronicle:'active',chronicleIdOnly:true});
 await assert.rejects(executeDuel(f.client,f.sender,{action:'duel.execute',requestId:randomUUID(),payload:{op:'invite',targetId:f.target,rules}},f.state(f.sender)),{code:'duel_player_unavailable'});
 assert.deepEqual(f.writes,[]);
});

for(const phase of ['preparing','active'] as const)test(`Chronicles cannot ready a participant already in a ${phase} duel`,async()=>{
 const f=fixture({chronicle:'preparing',duel:phase});
 await assert.rejects(executeChronicles(f.client,f.target,{action:'chronicles.execute',requestId:randomUUID(),expectedVersion:1,control:{epoch:1,token:'a'.repeat(43)},payload:{op:'ready',nonce:f.nonce,ready:true}},f.state(f.target)),{code:'chronicles_member_unavailable'});
 assert.deepEqual(f.writes,[]);
});

test('duel admission remains compatible with schemas predating Chronicles',async()=>{
 const f=fixture({chroniclesAvailable:false});
 const receipt=await executeDuel(f.client,f.sender,{action:'duel.execute',requestId:randomUUID(),payload:{op:'invite',targetId:f.target,rules}},f.state(f.sender));
 assert.ok(receipt.inviteId);assert.ok(f.writes.some(sql=>sql.startsWith('INSERT INTO mare_game.duel_invites')));
});
