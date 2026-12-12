import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomUUID} from 'node:crypto';
import {authDatabase,seedKairoseki} from './auth-support.mjs';
import {readCharacterState} from '../../apps/game-server/src/characters/state.js';
import {distributeAttributes} from '../../apps/game-server/src/characters/attributes.js';

const empty={strength:0,dexterity:0,vitality:0,intelligence:0,spirit:0};
const build=(nodes:Record<string,number>={})=>({nodes,keystone:null,ultimate:null});
async function actor(service:any,pool:any,gold=100000){
  const login=await service.login(randomUUID()+'@example.invalid','fixture');
  const {id}=await service.createCharacter(login.token,{name:'Treinamento Berry',classId:'sword',factionId:'pirate'});
  const lease=await service.acquireControl(login.token,id),read=()=>service.onlineState(login.token,id);
  const prepare=async(action:string,payload:object={})=>({action,payload,requestId:randomUUID(),expectedVersion:(await read()).state.version,control:{epoch:lease.epoch,token:lease.token}});
  const send=(input:any)=>service.command(login.token,id,input),act=async(action:string,payload:object={})=>send(await prepare(action,payload));
  for(const action of ['items.initialize','world.initialize','battle.start'])await act(action);
  await pool.query('UPDATE mare_game.character_progression SET level=20,gold=$2 WHERE character_id=$1',[id,gold]);
  await pool.query('INSERT INTO mare_game.talent_legacy_allowances(character_id,budget) VALUES($1,54)',[id]);
  return {id,read,prepare,send,act};
}

test('talent training debits exactly once on concurrent replay and persists the confirmed cost',()=>authDatabase(async({service,pool})=>{
  const a=await actor(service,pool,50000),command=await a.prepare('talents.commit',{build:build({'sword-0-0':2})});
  const results=await Promise.all([a.send(command),a.send(command)]);assert.deepEqual(results[0],results[1]);
  const after=await a.read();assert.equal(after.state.gold,'28500');assert.equal(after.talents.spent,2);
  assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.character_talent_events WHERE character_id=$1',[a.id])).rows[0].n,1);
  assert.deepEqual((await pool.query("SELECT source,amount::text,kind FROM mare_game.berry_economy_events WHERE character_id=$1 AND kind='burn'",[a.id])).rows,[{source:'talents.commit',amount:'21500',kind:'burn'}]);
  await pool.query('UPDATE mare_game.character_progression SET gold=13299 WHERE character_id=$1',[a.id]);
  const before=await a.read();
  await assert.rejects(a.act('talents.commit',{build:build({'sword-0-0':3})}),{code:'gold_insufficient'});
  assert.deepEqual((await a.read()).talents,before.talents);assert.deepEqual((await a.read()).state,before.state);
}));

test('attribute batches price the full cross-stat ordinal and reject partial payment',()=>authDatabase(async({service,pool})=>{
  const a=await actor(service,pool);
  await a.act('attributes.allocate',{allocation:{...empty,strength:49}});
  assert.equal((await a.read()).state.gold,'51000');
  const command=await a.prepare('attributes.allocate',{allocation:{...empty,dexterity:1,vitality:2}});
  assert.deepEqual(await a.send(command),await a.send(command));
  const after=await a.read();assert.equal(after.state.gold,'47700');assert.equal(after.attributes.spent,52);
  await pool.query('UPDATE mare_game.character_progression SET gold=1149 WHERE character_id=$1',[a.id]);
  const before=await a.read();
  await assert.rejects(a.act('attributes.allocate',{allocation:{...empty,spirit:1}}),{code:'gold_insufficient'});
  assert.deepEqual((await a.read()).attributes,before.attributes);assert.deepEqual((await a.read()).state,before.state);
}));

test('paid reset retains token and points on insufficient funds and debits fee once on replay',()=>authDatabase(async({service,pool})=>{
  const a=await actor(service,pool,200000);await seedKairoseki(pool,a.id,14);
  await a.act('talents.commit',{build:build({'sword-0-0':1})});
  await a.act('attributes.allocate',{allocation:{...empty,strength:4}});
  await a.act('kairoseki.buy',{product:'reset-talents'});await a.act('kairoseki.buy',{product:'reset-attributes'});
  const token=(def:number)=>a.read().then((o:any)=>o.originalInventory.inventory.find((i:any)=>i.def===def));
  const talentItem=await token(253),attributeItem=await token(254);
  const request=await a.prepare('talents.reset',{itemId:talentItem.id});assert.deepEqual(await a.send(request),await a.send(request));
  assert.equal((await a.read()).state.gold,'86000');assert.equal((await a.read()).talents.spent,0);
  await pool.query('UPDATE mare_game.character_progression SET gold=49999 WHERE character_id=$1',[a.id]);
  const before=await a.read();
  await assert.rejects(a.act('attributes.reset',{itemId:attributeItem.id}),{code:'gold_insufficient'});
  for(const key of ['state','attributes','originalInventory'])assert.deepEqual((await a.read())[key],before[key]);
  await pool.query('UPDATE mare_game.character_progression SET gold=50000 WHERE character_id=$1',[a.id]);
  await a.act('attributes.reset',{itemId:attributeItem.id});
  const after=await a.read();assert.equal(after.state.gold,'0');assert.equal(after.attributes.spent,0);assert.equal(after.attributes.available,95);
}));

test('automatic attribute training respects its Berry budget and leaves unaffordable points free',()=>authDatabase(async({service,pool})=>{
  const a=await actor(service,pool,2500);
  const command=await a.prepare('attributes.build',{profile:'sword',automatic:true,goldBudget:3000});
  await a.send(command);
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    const state=await readCharacterState(client,a.id);
    await distributeAttributes(client,a.id,command.requestId,state,'sword',5,true);
    await client.query('COMMIT');
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
  const after=await a.read();assert.equal(after.state.gold,'500');assert.equal(after.attributes.spent,2);assert.equal(after.attributes.available,93);
  assert.equal(after.attributes.build.goldBudget,3000);
  assert.deepEqual((await pool.query("SELECT source,amount::text FROM mare_game.berry_economy_events WHERE character_id=$1 AND kind='burn'",[a.id])).rows,[{source:'attributes.automatic',amount:'2000'}]);
}));

test('failed command receipt rolls back both training payment and the new build',()=>authDatabase(async({service,pool})=>{
  const a=await actor(service,pool),before=await a.read();
  await pool.query("CREATE FUNCTION mare_game.fail_berry_training_receipt() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'receipt fixture'; END $$; CREATE TRIGGER fail_berry_training_receipt BEFORE INSERT ON mare_game.character_commands FOR EACH ROW EXECUTE FUNCTION mare_game.fail_berry_training_receipt()");
  for(const [action,payload] of [['talents.commit',{build:build({'sword-0-0':1})}],['attributes.allocate',{allocation:{...empty,strength:1}}]] as const){
    await assert.rejects(a.act(action,payload));const after=await a.read();
    for(const key of ['state','talents','attributes'])assert.deepEqual(after[key],before[key]);
    assert.equal((await pool.query("SELECT count(*)::int n FROM mare_game.berry_economy_events WHERE character_id=$1 AND kind='burn'",[a.id])).rows[0].n,0);
  }
}));
