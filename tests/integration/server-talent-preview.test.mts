import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {characterCommandSchema} from '@mare/shared';
import {AuthService} from '../../apps/game-server/src/auth/service.js';
import {authDatabase} from './auth-support.mjs';

// Deliberately unordered: one confirmation must validate the entire prerequisite graph.
const fullPreview={nodes:{'sword-0-4':5,'sword-0-3':5,'sword-0-2':10,'sword-0-1':10,'sword-0-0':10,'sword-1-0':10},keystone:'wear',ultimate:'asura'};

async function actor(f:any){
 const login=await f.service.login(randomUUID()+'@example.invalid','fixture');
 const c=await f.service.createCharacter(login.token,{name:'Prévia Confirmada',classId:'sword',factionId:'pirate'});
 const lease=await f.service.acquireControl(login.token,c.id);
 const read=()=>f.service.onlineState(login.token,c.id);
 const input=async(action:string,payload:object={})=>characterCommandSchema.parse({action,payload,requestId:randomUUID(),expectedVersion:(await read()).state.version,control:{epoch:lease.epoch,token:lease.token}});
 const send=(request:any)=>f.service.command(login.token,c.id,request);
 const act=async(action:string,payload:object={})=>send(await input(action,payload));
 for(const action of ['items.initialize','world.initialize','battle.start'])await act(action);
 await f.pool.query('INSERT INTO mare_game.talent_legacy_allowances(character_id,budget) VALUES($1,60)',[c.id]);
 await f.pool.query('UPDATE mare_game.character_progression SET gold=10000000 WHERE character_id=$1',[c.id]);
 return {login,c,read,input,send,act};
}

test('a confirmed multi-tier preview is one persistent investment and cannot be partially replayed',()=>authDatabase(async f=>{
 const a=await actor(f),before=await a.read(),request=await a.input('talents.commit',{build:fullPreview});
 const result=await a.send(request),after=await a.read();
 assert.deepEqual(after.talents,{rulesetId:'original-talents-v1',revision:1,earned:60,spent:54,available:6,build:fullPreview,pvp:{nodes:{},keystone:null,ultimate:null},refundable:2175662});
 assert.equal(after.state.version,before.state.version+1);
 // 5.5 percentage points from the two nodes, with the existing 1% tier-one hierarchy bonus.
 assert(Math.abs(after.combatPreview.stats.crit-before.combatPreview.stats.crit-.05555)<1e-9);
 assert.equal(BigInt(before.state.gold)-BigInt(after.state.gold),2175662n);
 assert.equal(after.state.experience,before.state.experience);
 assert.deepEqual(after.originalInventory,before.originalInventory);
 assert.deepEqual(after.attributes,before.attributes);
 assert.deepEqual(await a.send(request),result,'a lost confirmation response replays the single receipt');
 const larger={...fullPreview,nodes:{...fullPreview.nodes,'sword-0-3':6}};
 await assert.rejects(a.send({...request,payload:{build:larger}}),{code:'idempotency_conflict'});
 await assert.rejects(a.send({...request,requestId:randomUUID(),payload:{build:larger}}),{code:'state_version_conflict'});
 const fresh=new AuthService({pool:f.pool,provider:f.provider,vault:f.vault,policy:{absoluteMs:3600000,idleMs:300000,recheckMs:60000},origin:'https://localhost:9443'});
 assert.deepEqual((await fresh.onlineState(a.login.token,a.c.id)).talents,after.talents);
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.character_talent_events WHERE character_id=$1',[a.c.id])).rows[0].n,1);
 assert.equal((await f.pool.query("SELECT count(*)::int n FROM mare_game.character_commands WHERE character_id=$1 AND result->>'action'='talents.commit'",[a.c.id])).rows[0].n,1);
}));

test('a larger preview cannot remove confirmed ranks or exchange confirmed exclusive and final talents',()=>authDatabase(async f=>{
 const a=await actor(f);await a.act('talents.commit',{build:fullPreview});
 const before=await a.read();
 const invalid=[
  {...fullPreview,nodes:{...fullPreview.nodes,'sword-0-0':9,'sword-0-3':7}},
  {...fullPreview,nodes:{...fullPreview.nodes,'sword-0-3':6},keystone:'parry'},
  {...fullPreview,nodes:{...fullPreview.nodes,'sword-0-3':6},ultimate:'execution'},
 ];
 for(const build of invalid){
  await assert.rejects(a.act('talents.commit',{build}),{code:'talent_build_invalid'});
  const after=await a.read();
  assert.deepEqual(after.talents,before.talents);
  assert.deepEqual(after.state,before.state);
  assert.deepEqual(after.combatPreview,before.combatPreview);
 }
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.character_talent_events WHERE character_id=$1',[a.c.id])).rows[0].n,1);
}));

test('a failed preview receipt rolls back the whole build and a retry can confirm the same batch once',()=>authDatabase(async f=>{
 const a=await actor(f),before=await a.read(),request=await a.input('talents.commit',{build:fullPreview});
 await f.pool.query("CREATE FUNCTION mare_game.fail_preview_receipt() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'fixture preview receipt failure'; END $$; CREATE TRIGGER fail_preview_receipt BEFORE INSERT ON mare_game.character_commands FOR EACH ROW EXECUTE FUNCTION mare_game.fail_preview_receipt()");
 await assert.rejects(a.send(request));
 const failed=await a.read();
 assert.deepEqual(failed.talents,before.talents);
 assert.deepEqual(failed.state,before.state);
 assert.deepEqual(failed.combatPreview,before.combatPreview);
 assert.deepEqual(failed.originalInventory,before.originalInventory);
 assert.deepEqual(failed.attributes,before.attributes);
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.character_talent_events WHERE character_id=$1',[a.c.id])).rows[0].n,0);
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.character_commands WHERE request_id=$1',[request.requestId])).rows[0].n,0);
 await f.pool.query('DROP TRIGGER fail_preview_receipt ON mare_game.character_commands');
 const confirmed=await a.send(request);
 assert.deepEqual(await a.send(request),confirmed);
 assert.equal((await a.read()).talents.spent,54);
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.character_talent_events WHERE character_id=$1',[a.c.id])).rows[0].n,1);
}));
