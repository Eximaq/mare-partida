import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import pg from 'pg';
import {characterCommandSchema} from '@mare/shared';
import {AuthService} from '../../apps/game-server/src/auth/service.js';
import {applyMigrations} from '../../apps/game-server/src/db/migrations.js';
import {authDatabase,seedKairoseki} from './auth-support.mjs';

const empty={strength:0,dexterity:0,vitality:0,intelligence:0,spirit:0};
const build=(nodes:Record<string,number>={})=>({nodes,keystone:null,ultimate:null});
async function actor(service:any,pool:pg.Pool){
  const login=await service.login(randomUUID()+'@example.invalid','fixture');
  const {id}=await service.createCharacter(login.token,{name:'Redefinição '+randomUUID().slice(0,8),classId:'sword',factionId:'pirate'});
  const lease=await service.acquireControl(login.token,id),read=()=>service.onlineState(login.token,id);
  const prepare=async(action:string,payload:object={})=>characterCommandSchema.parse({action,payload,requestId:randomUUID(),expectedVersion:(await read()).state.version,control:{epoch:lease.epoch,token:lease.token}});
  const send=(input:Awaited<ReturnType<typeof prepare>>)=>service.command(login.token,id,input);
  const act=async(action:string,payload:object={})=>send(await prepare(action,payload));
  for(const action of ['items.initialize','world.initialize','battle.start'])await act(action);
  await pool.query('UPDATE mare_game.character_progression SET level=3,gold=500000 WHERE character_id=$1',[id]);
  await pool.query('INSERT INTO mare_game.talent_legacy_allowances(character_id,budget) VALUES($1,2)',[id]);
  const token=async(def:number)=>(await read()).originalInventory.inventory.find((item:any)=>item.def===def);
  return {id,login,read,prepare,send,act,token};
}

test('new accounts receive no reset items; each purchase debits seven Kairoseki once without resetting points',()=>authDatabase(async({service,pool})=>{
  const a=await actor(service,pool),initial=await a.read();
  assert.equal(initial.originalInventory.inventory.some((item:any)=>[253,254].includes(item.def)),false);
  await a.act('talents.commit',{build:build({'sword-0-0':1})});
  await a.act('attributes.allocate',{allocation:{...empty,strength:4}});
  await seedKairoseki(pool,a.id,21);
  const before=await a.read(),purchase=await a.prepare('kairoseki.buy',{product:'reset-talents'});
  const replies=await Promise.all([a.send(purchase),a.send(purchase)]);
  assert.deepEqual(replies[0],replies[1]);
  await a.act('kairoseki.buy',{product:'reset-attributes'});
  const after=await a.read();
  assert.equal(after.kairoseki,'7');
  assert.deepEqual(after.talents,before.talents);
  assert.deepEqual(after.attributes,before.attributes);
  for(const def of [253,254]){
    const item=await a.token(def);assert.equal(item.boundToCharacter,a.id);assert.equal(item.binding,'character');
    await assert.rejects(a.act('items.sell',{itemId:item.id}),{code:'item_protected'});
  }
  await a.act('kairoseki.buy',{product:'reset-talents'});
  assert.equal((await a.token(253)).qty,2);
  assert.equal((await a.read()).kairoseki,'0');
  await assert.rejects(a.act('kairoseki.buy',{product:'reset-attributes'}),{code:'kairoseki_insufficient'});
}));

test('talent reset consumes one selected item, preserves cooldowns and refunds every spent point once',()=>authDatabase(async({service,pool})=>{
  const a=await actor(service,pool);await seedKairoseki(pool,a.id,14);
  for(let n=0;n<2;n++)await a.act('kairoseki.buy',{product:'reset-talents'});
  await a.act('talents.commit',{build:build({'sword-0-0':2})});
  await a.act('attributes.allocate',{allocation:{...empty,vitality:5}});
  await pool.query("UPDATE mare_game.character_battles SET simulation=jsonb_set(jsonb_set(simulation,'{hp}','7'),'{talentCooldowns}','{\"immortalUntil\":9999999999999}') WHERE character_id=$1",[a.id]);
  const token=await a.token(253),before=await a.read(),command=await a.prepare('talents.reset',{itemId:token.id});
  assert.deepEqual(await a.send(command),await a.send(command));
  const after=await a.read();
  assert.equal(after.talents.earned,2);assert.equal(after.talents.spent,0);assert.equal(after.talents.available,2);
  assert.deepEqual(after.talents.build,build());assert.equal((await a.token(253)).qty,1);
  assert.equal(after.battle.hp,7);assert.equal(after.battle.talentCooldowns.immortalUntil,9999999999999);
  assert.deepEqual(after.attributes,before.attributes);assert.equal(BigInt(after.state.gold),BigInt(before.state.gold)-100000n);
  assert.deepEqual(after.originalInventory.equipment,before.originalInventory.equipment);
  await assert.rejects(a.act('talents.reset',{itemId:token.id}),{code:'talent_build_unchanged'});
  assert.equal((await a.token(253)).qty,1);
  await a.act('talents.commit',{build:build({'sword-1-0':1})});
  await a.act('talents.reset',{itemId:token.id});
  assert.equal(await a.token(253),undefined);assert.equal((await a.read()).talents.available,2);
  assert.equal((await pool.query("SELECT count(*)::int n FROM mare_game.character_talent_events WHERE character_id=$1 AND action='talents.reset'",[a.id])).rows[0].n,2);
}));

test('attribute reset preserves the immutable ledger, returns the full budget and disables automatic redistribution',()=>authDatabase(async({service,pool})=>{
  const a=await actor(service,pool);await seedKairoseki(pool,a.id,14);
  for(let n=0;n<2;n++)await a.act('kairoseki.buy',{product:'reset-attributes'});
  await a.act('talents.commit',{build:build({'sword-0-0':1})});
  await a.act('attributes.build',{profile:'sword',automatic:true});
  await a.act('attributes.distribute',{profile:'sword',count:7});
  await a.act('attributes.allocate',{allocation:{...empty,vitality:2}});
  const before=await a.read(),token=await a.token(254),request=await a.prepare('attributes.reset',{itemId:token.id});
  const ledger=(await pool.query('SELECT * FROM mare_game.character_attribute_ledger WHERE character_id=$1 ORDER BY version_before',[a.id])).rows;
  const replies=await Promise.all([a.send(request),a.send(request)]);assert.deepEqual(replies[0],replies[1]);
  const after=await a.read();
  assert.deepEqual(after.attributes.allocated,empty);assert.equal(after.attributes.available,10);assert.equal(after.attributes.spent,0);assert.equal(after.attributes.earned,10);
  assert.equal(after.attributes.lastRequestId,request.requestId);
  assert.deepEqual(after.attributes.build,{profile:'sword',automatic:false,goldBudget:0,credits:empty});
  assert.equal((await a.token(254)).qty,1);assert.deepEqual(after.talents,before.talents);
  assert.equal(after.state.experience,before.state.experience);assert.equal(BigInt(after.state.gold),BigInt(before.state.gold)-50000n);assert.equal(after.state.level,before.state.level);
  assert.deepEqual((await pool.query('SELECT * FROM mare_game.character_attribute_ledger WHERE character_id=$1 ORDER BY version_before',[a.id])).rows,ledger);
  await assert.rejects(a.act('attributes.reset',{itemId:token.id}),{code:'attribute_build_unchanged'});
  assert.equal((await a.token(254)).qty,1);
  await a.act('attributes.allocate',{allocation:{...empty,intelligence:10}});
  const reinvested=await a.read();assert.equal(reinvested.attributes.available,0);assert.equal(reinvested.attributes.allocated.intelligence,10);
  await assert.rejects(a.act('attributes.allocate',{allocation:{...empty,strength:1}}),{code:'attribute_points_insufficient'});
  await a.act('attributes.reset',{itemId:token.id});
  assert.equal((await a.read()).attributes.available,10);assert.equal(await a.token(254),undefined);
  assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.character_attribute_resets WHERE character_id=$1',[a.id])).rows[0].n,2);
}));

test('resets reject missing, wrong, locked or foreign items and cannot be used away from the port',()=>authDatabase(async({service,pool})=>{
  const a=await actor(service,pool);await seedKairoseki(pool,a.id,14);
  await a.act('kairoseki.buy',{product:'reset-talents'});await a.act('kairoseki.buy',{product:'reset-attributes'});
  await a.act('talents.commit',{build:build({'sword-0-0':1})});
  await a.act('attributes.allocate',{allocation:{...empty,strength:4}});
  for(const [action,def,wrong,portError] of [['talents.reset',253,254,'talent_reset_port_only'],['attributes.reset',254,253,'attribute_reset_port_only']] as const){
    const token=await a.token(def),before=await a.read();
    for(const itemId of ['missing-reset-item',(await a.token(wrong)).id])await assert.rejects(a.act(action,{itemId}),{code:'item_protected'});
    await a.act('items.lock',{itemId:token.id,locked:true});
    await assert.rejects(a.act(action,{itemId:token.id}),{code:'item_protected'});
    await a.act('items.lock',{itemId:token.id,locked:false});
    await a.act('world.travel',{islandId:'dawn'});
    await assert.rejects(a.act(action,{itemId:token.id}),{code:portError});
    await a.act('world.return');
    assert.equal((await a.token(def)).qty??1,1);
    assert.deepEqual((await a.read()).attributes.allocated,before.attributes.allocated);
    assert.deepEqual((await a.read()).talents.build,before.talents.build);
  }
  const b=await actor(service,pool);await seedKairoseki(pool,b.id,7);await b.act('kairoseki.buy',{product:'reset-attributes'});
  await assert.rejects(a.act('attributes.reset',{itemId:(await b.token(254)).id}),{code:'item_protected'});
  assert.equal((await b.token(254)).boundToCharacter,b.id);
}));

test('reset receipt failure rolls back the consumed item, ledger marker, talent tree and character version',()=>authDatabase(async({service,pool})=>{
  const a=await actor(service,pool);await seedKairoseki(pool,a.id,14);
  await a.act('kairoseki.buy',{product:'reset-talents'});await a.act('kairoseki.buy',{product:'reset-attributes'});
  await a.act('talents.commit',{build:build({'sword-0-0':1})});await a.act('attributes.allocate',{allocation:{...empty,strength:3}});
  await pool.query("CREATE FUNCTION mare_game.fail_reset_receipt() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'fixture receipt failure'; END $$; CREATE TRIGGER fail_reset_receipt BEFORE INSERT ON mare_game.character_commands FOR EACH ROW EXECUTE FUNCTION mare_game.fail_reset_receipt()");
  for(const [action,def] of [['talents.reset',253],['attributes.reset',254]] as const){
    const before=await a.read(),request=await a.prepare(action,{itemId:(await a.token(def)).id});
    await assert.rejects(a.send(request));const after=await a.read();
    for(const key of ['state','attributes','talents','originalInventory'])assert.deepEqual(after[key],before[key]);
    assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.character_commands WHERE character_id=$1 AND request_id=$2',[a.id,request.requestId])).rows[0].n,0);
  }
  assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.character_attribute_resets WHERE character_id=$1',[a.id])).rows[0].n,0);
}));

test('runtime grants permit item resets without allowing history rewrites, and applying migrations again changes nothing',()=>authDatabase(async(f)=>{
  const role='point_resets_'+randomUUID().replaceAll('-',''),password=randomUUID().replaceAll('-','');let runtime:pg.Pool|undefined;
  await f.pool.query(`CREATE ROLE "${role}" LOGIN PASSWORD '${password}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS`);
  try{
    await f.pool.query((await readFile(new URL('../../infra/postgres/grant-auth.sql',import.meta.url),'utf8')).replaceAll('mare_runtime',`"${role}"`));
    const url=new URL(f.pool.options.connectionString!);url.username=role;url.password=password;runtime=new pg.Pool({connectionString:url.toString(),max:2});
    const service=new AuthService({pool:runtime,provider:f.provider,vault:f.vault,policy:{absoluteMs:3600000,idleMs:300000,recheckMs:60000},origin:'https://localhost:9443'});
    // Bootstrap with the fixture administrator: unrelated legacy migration grants
    // for referral initialization are not re-applied to this newly-created role.
    const a=await actor(f.service,f.pool);await seedKairoseki(f.pool,a.id,14);
    await a.act('kairoseki.buy',{product:'reset-talents'});await a.act('kairoseki.buy',{product:'reset-attributes'});
    await a.act('talents.commit',{build:build({'sword-0-0':1})});await a.act('attributes.allocate',{allocation:{...empty,dexterity:5}});
    for(const [action,def] of [['talents.reset',253],['attributes.reset',254]] as const)
      await service.command(a.login.token,a.id,await a.prepare(action,{itemId:(await a.token(def)).id}));
    for(const sql of ['DELETE FROM mare_game.character_attribute_resets','UPDATE mare_game.character_attribute_resets SET allocated_before=\'{}\'','DELETE FROM mare_game.character_attribute_ledger','UPDATE mare_game.character_attribute_ledger SET strength=0','DELETE FROM mare_game.character_talent_events'])
      await assert.rejects(runtime.query(sql),{code:'42501'});
    const before=await a.read();assert.deepEqual(await applyMigrations(f.pool),[]);
    const after=await a.read();for(const key of ['state','attributes','talents','originalInventory'])assert.deepEqual(after[key],before[key]);
  }finally{await runtime?.end();await f.pool.query(`DROP OWNED BY "${role}"; DROP ROLE "${role}"`);}
}));
