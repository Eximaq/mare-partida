import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {characterCommandSchema,talentBuildSchema} from '@mare/shared';
import {AuthService} from '../../apps/game-server/src/auth/service.js';
import {authDatabase} from './auth-support.mjs';

test('gunner life steal persists once through the authoritative talent command and survives a new service',()=>authDatabase(async f=>{
 const login=await f.service.login(randomUUID()+'@example.invalid','fixture');
 const character=await f.service.createCharacter(login.token,{name:'Atirador Teste',classId:'gunner',factionId:'pirate'});
 const lease=await f.service.acquireControl(login.token,character.id),read=()=>f.service.onlineState(login.token,character.id);
 const input=async(action:string,payload:object={})=>characterCommandSchema.parse({action,payload,requestId:randomUUID(),expectedVersion:(await read()).state.version,control:{epoch:lease.epoch,token:lease.token}});
 const send=(value:any)=>f.service.command(login.token,character.id,value);
 for(const action of ['items.initialize','world.initialize','battle.start'])await send(await input(action));
 await f.pool.query('INSERT INTO mare_game.talent_legacy_allowances(character_id,budget) VALUES($1,20)',[character.id]);
 await f.pool.query('UPDATE mare_game.character_progression SET gold=30000 WHERE character_id=$1',[character.id]);
 const before=await read(),build={nodes:{'gunner-2-5':10},keystone:null,ultimate:null},request=await input('talents.commit',{build});
 const result=await send(request),after=await read();
 assert.equal(after.talents?.spent,10);assert.equal(after.talents?.available,10);assert.deepEqual(after.talents?.build,build);
 // The existing tier-one hierarchy bonus increases the 5% talent to 5.05%.
 assert.ok(Math.abs((after.combatPreview as any).stats.lifesteal-.0505)<1e-9);
 assert.equal(BigInt(before.state.gold)-BigInt(after.state.gold),21314n);assert.deepEqual(after.originalInventory,before.originalInventory);
 assert.deepEqual(await send(request),result);
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.character_talent_events WHERE character_id=$1',[character.id])).rows[0].n,1);
 const fresh=new AuthService({pool:f.pool,provider:f.provider,vault:f.vault,policy:{absoluteMs:3600000,idleMs:300000,recheckMs:60000},origin:'https://localhost:9443'});
 assert.deepEqual((await fresh.onlineState(login.token,character.id)).talents,after.talents);
 await assert.rejects(send(await input('talents.commit',{build:{...build,nodes:{'gunner-2-5':9,'gunner-0-0':2}}})),{code:'talent_build_invalid'});
 const mixed={...build,nodes:{...build.nodes,'gunner-0-0':1,'gunner-1-1':1}};
 await send(await input('talents.commit',{build:mixed}));
 assert.deepEqual((await read()).talents?.build,mixed);
 await assert.rejects(send(await input('talents.commit',{build:{...mixed,nodes:{...mixed.nodes,'gunner-1-2':1}}})),{code:'talent_build_invalid'});
 assert.equal(talentBuildSchema.safeParse({...build,nodes:{'sword-2-5':1}}).success,false);
 assert.equal(talentBuildSchema.safeParse({...build,nodes:{'gunner-0-5':1}}).success,false);
 assert.equal(talentBuildSchema.safeParse({...build,nodes:{'gunner-2-5':11}}).success,false);
}));
