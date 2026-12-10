import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import type pg from 'pg';
import type {AuthService} from '../../apps/game-server/src/auth/service.js';
import {readCrew} from '../../apps/game-server/src/characters/crew.js';
import {readOriginalInventory} from '../../apps/game-server/src/gameplay/inventory.js';
import {itemTradeRestriction} from '../../apps/game-server/src/characters/item-negotiability.js';
import {characterCommandSchema} from '../../packages/shared/src/schemas/character-command.js';
import {authDatabase,seedKairoseki} from './auth-support.mjs';

type Command=Parameters<AuthService['command']>[2];
async function transaction<T>(pool:pg.Pool,run:(client:pg.PoolClient)=>Promise<T>){
  const client=await pool.connect();
  try{await client.query('BEGIN');const result=await run(client);await client.query('COMMIT');return result;}
  catch(error){await client.query('ROLLBACK');throw error;}
  finally{client.release();}
}
async function actor(service:AuthService,pool:pg.Pool,name:string){
  const {token}=await service.login(randomUUID()+'@example.invalid','fixture');
  const {id}=await service.createCharacter(token,{name,classId:'sword',factionId:'pirate'});
  const lease=await service.acquireControl(token,id);
  const state=()=>service.characterState(token,id);
  const input=async(action:string,payload:object={}):Promise<Command>=>({action,payload,requestId:randomUUID(),expectedVersion:(await state()).version,control:{epoch:lease.epoch,token:lease.token}} as Command);
  const send=(command:Command)=>service.command(token,id,command);
  const act=async(action:string,payload:object={})=>send(await input(action,payload));
  await act('items.initialize');
  return {id,state,input,send,act,crew:()=>transaction(pool,c=>readCrew(c,id)),inventory:()=>transaction(pool,c=>readOriginalInventory(c,id))};
}
async function crewFixture(service:AuthService,pool:pg.Pool){
  const captain=await actor(service,pool,'Capitão do Convés'),member=await actor(service,pool,'Marujo do Convés');
  await seedKairoseki(pool,captain.id,10,true);
  await captain.act('crew.create',{name:'Navio do Horizonte',tag:'NH',flag:'1'+'0'.repeat(1023),policy:'open',minLevel:1});
  const crewId=(await captain.crew()).group!.id;
  await member.act('crew.join',{crewId});
  return {captain,member,crewId};
}

test('Rank C unlocks only at warehouse 3 without spending on rejection, changing prices or duplicating a purchase',()=>authDatabase(async({service,pool})=>{
  const {captain,member,crewId}=await crewFixture(service,pool);
  await pool.query("INSERT INTO mare_game.crew_contribution_coins(character_id,reference_id,amount,cycle,mission_kind) VALUES($1,$2,200,0,'kills')",[member.id,randomUUID()]);
  await pool.query('UPDATE mare_game.crews SET xp=3000,treasury=1000000 WHERE id=$1',[crewId]);
  await pool.query("INSERT INTO mare_game.crew_ship_materials(crew_id,profession,amount) SELECT $1,unnest(ARRAY['doctor','command','cook','carpenter','navigator']),70",[crewId]);
  for(const warehouseLevel of [1,2]){
    const before={state:await member.state(),inventory:await member.inventory(),coins:(await member.crew()).coins};
    await assert.rejects(member.act('crew.buy-fragment'),{code:'crew_shop_level_required'});
    assert.deepEqual({state:await member.state(),inventory:await member.inventory(),coins:(await member.crew()).coins},before);
    const group=(await member.crew()).group!;
    assert.deepEqual(group.shop.rankC,{requiredWarehouseLevel:3,warehouseLevel,unlocked:false});
    assert.deepEqual(group.projects.find(project=>project.facility==='warehouse')?.nextBenefit,
      {kind:'shop',id:'rankC',current:false,next:warehouseLevel===2,requiredLevel:3});
    await captain.act('crew.upgrade',{facility:'warehouse',expectedLevel:warehouseLevel});
  }
  const ready=(await member.crew()).group!;
  assert.deepEqual(ready.shop.rankC,{requiredWarehouseLevel:3,warehouseLevel:3,unlocked:true});
  assert.equal(ready.treasury,889000,'existing warehouse costs remain 36,000 + 75,000 Berry');
  const input=await member.input('crew.buy-fragment'),receipt=await member.send(input);
  assert.deepEqual(await member.send(input),receipt);
  const after=await member.crew();
  assert.equal(after.coins.price,100);
  assert.equal(after.coins.balance,100);
  assert.equal(after.coins.bought,1);
  const fragment=(await member.inventory())!.inventory.filter(item=>item.materialId==='akuma_fragment_c');
  assert.equal(fragment.length,1);
  assert.equal(fragment[0]!.quantity,1);
  assert.equal(itemTradeRestriction(fragment[0]!),null);
  await member.act('crew.leave');
  const departed={state:await member.state(),inventory:await member.inventory(),coins:(await member.crew()).coins};
  await assert.rejects(member.act('crew.buy-fragment'),{code:'crew_not_joined'});
  assert.deepEqual({state:await member.state(),inventory:await member.inventory(),coins:(await member.crew()).coins},departed);
}));

test('only the captain can persist a cosmetic ship appearance and it survives reload without changing crew benefits',()=>authDatabase(async({service,pool})=>{
  const {captain,member,crewId}=await crewFixture(service,pool);
  const before=(await captain.crew()).group!;
  assert.equal(before.shipAppearance,'classic');
  const captainState=await captain.state();
  const snapshot=(group:typeof before)=>({treasury:group.treasury,xp:group.xp,facilities:group.facilities,benefits:group.benefits,capacity:group.capacity,shipStage:group.shipStage,flag:group.flag});
  await assert.rejects(member.act('crew.appearance',{appearance:'corsair'}),{code:'crew_captain_required'});
  await captain.act('crew.role',{memberId:member.id,role:'officer'});
  await assert.rejects(member.act('crew.appearance',{appearance:'naval'}),{code:'crew_captain_required'});
  const input=await captain.input('crew.appearance',{appearance:'corsair'}),receipt=await captain.send(input);
  assert.deepEqual(await captain.send(input),receipt);
  assert.equal((await member.crew()).group!.shipAppearance,'corsair');
  assert.equal((await pool.query('SELECT ship_appearance FROM mare_game.crews WHERE id=$1',[crewId])).rows[0].ship_appearance,'corsair');
  await captain.act('crew.appearance',{appearance:'naval'});
  const after=(await captain.crew()).group!;
  assert.equal(after.shipAppearance,'naval');
  assert.deepEqual(snapshot(after),snapshot(before));
  const {version:oldVersion,...oldState}=captainState,{version:newVersion,...newState}=await captain.state();
  assert(newVersion>oldVersion);
  assert.deepEqual(newState,oldState);
  for(const payload of [{appearance:'unknown'},{appearance:'classic',attack:999},{}, {appearance:3}]){
    assert.equal(characterCommandSchema.safeParse({...input,requestId:randomUUID(),payload}).success,false);
  }
  for(const appearance of ['classic','corsair','naval'])assert.equal(characterCommandSchema.safeParse({...input,payload:{appearance}}).success,true);
  await assert.rejects(pool.query("UPDATE mare_game.crews SET ship_appearance='invalid' WHERE id=$1",[crewId]),{code:'23514'});
}));

test('ship migration defaults legacy crews to classic and a replay preserves their chosen appearance and progression',()=>authDatabase(async({service,pool})=>{
  const {captain,crewId}=await crewFixture(service,pool);
  await pool.query('ALTER TABLE mare_game.crews DROP COLUMN ship_appearance');
  const before=(await pool.query('SELECT * FROM mare_game.crews WHERE id=$1',[crewId])).rows[0];
  const migration=await readFile(new URL('../../apps/game-server/migrations/0103_crew_ship_appearance.sql',import.meta.url),'utf8');
  await pool.query(migration);
  const {ship_appearance,...after}=(await pool.query('SELECT * FROM mare_game.crews WHERE id=$1',[crewId])).rows[0];
  assert.equal(ship_appearance,'classic');assert.deepEqual(after,before);
  await captain.act('crew.appearance',{appearance:'corsair'});
  await pool.query(migration);
  assert.equal((await captain.crew()).group!.shipAppearance,'corsair');
}));
