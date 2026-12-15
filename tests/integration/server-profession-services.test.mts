import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import pg from 'pg';
import {AuthService} from '../../apps/game-server/src/auth/service.js';
import {randomUUID} from 'node:crypto';
import {authDatabase,seedKairoseki} from './auth-support.mjs';
import {readProfession} from '../../apps/game-server/src/characters/crew-professions.js';

test('shop receipts charge once across retries, guard a stale quote and preserve meal potency',()=>authDatabase(async({service,pool})=>{
 const {token}=await service.login(randomUUID()+'@example.invalid','fixture');
 const {id}=await service.createCharacter(token,{name:'Doutor Teste',classId:'sword',factionId:'pirate'});
 const {epoch,token:key}=await service.acquireControl(token,id);
 const state=()=>service.characterState(token,id);
 const request=async(action:string,payload:object={})=>({action,payload,requestId:randomUUID(),expectedVersion:(await state()).version,control:{epoch,token:key}});
 const submit=(r:any)=>service.command(token,id,r);
 await submit(await request('items.initialize'));
 await submit(await request('crew.profession',{profession:'doctor'}));
 await seedKairoseki(pool,id,10,true);
 await submit(await request('crew.create',{name:'Testes do Mar',tag:'TEST',flag:'1'+'0'.repeat(1023),policy:'open',minLevel:1}));
 await pool.query('UPDATE mare_game.character_progression SET gold=99999 WHERE character_id=$1',[id]);
 const client=await pool.connect();
 const view=async()=> (await readProfession(client,id) as any).services;
 try{
  assert.equal((await view())?.doctor,1);
  const old=await request('profession.service',{op:'buyPotion',kind:'health',tier:1,quantity:1,total:95});
  await pool.query('UPDATE mare_game.character_professions SET experience=10800 WHERE character_id=$1',[id]);
  await assert.rejects(submit(old),{code:'service_quote_changed'});
  const buy=await request('profession.service',{op:'buyPotion',kind:'health',tier:3,quantity:3,total:480});
  await assert.rejects(submit(buy),{code:'service_stock_changed'});
  const brew=await request('profession.service',{op:'brew',kind:'health',tier:3,quantity:1});
  await assert.rejects(submit(brew),{code:'service_herb_required'});
  await pool.query("UPDATE mare_game.game_inventory SET services=jsonb_build_object('herb',30) WHERE character_id=$1",[id]);
  await Promise.all([submit(brew),submit(brew)]);
  assert.equal((await view()).stock.herb,0);
  assert.equal((await view()).pharmacy[0].quantity,100);
  buy.expectedVersion=(await state()).version;
  const [first,retry]=await Promise.all([submit(buy),submit(buy)]);
  assert.deepEqual(first,retry);
  assert.equal((await state()).gold,'99519');
  assert.equal((await view()).stock.life3,3);
  assert.equal((await view()).pharmacy[0].quantity,97);
  await pool.query("UPDATE mare_game.character_professions SET profession='cook' WHERE character_id=$1",[id]);
  const act=async(payload:object)=>submit(await request('profession.service',payload));
  await assert.rejects(act({op:'prepare',attribute:'strength',quantity:2}),{code:'service_seasoning_required'});
  await pool.query("UPDATE mare_game.game_inventory SET services=services||jsonb_build_object('seasoning',60) WHERE character_id=$1",[id]);
  const prepare=await request('profession.service',{op:'prepare',attribute:'strength',quantity:2});
  await Promise.all([submit(prepare),submit(prepare)]);
  assert.equal((await view()).stock.seasoning,0);
  const {bossMaterial}=await import('../../apps/game-server/src/characters/boss-material.js');
  const event=randomUUID();
  await bossMaterial(client,id,event,()=>0);
  await bossMaterial(client,id,event,()=>0);
  assert.equal((await view()).stock.seasoning,1);
  assert.equal((await view()).pantry[0].quantity,2);
  await act({op:'buyMeal',attribute:'strength',power:8,quantity:1,total:10000});
  assert.equal((await state()).gold,'89519');
  assert.equal(Number((await pool.query('SELECT treasury FROM mare_game.crews')).rows[0].treasury),10000);
  await act({op:'eat',attribute:'strength',power:8,replace:null});
  assert.equal((await view()).food.power,8);
  assert.equal((await view()).meals.length,0);
  await submit(await request('world.initialize'));
  await submit(await request('battle.start'));
  await act({op:'priority',kind:'health',order:[3,1]});
  await pool.query("UPDATE mare_game.character_battles SET simulation=jsonb_set(simulation,'{hp}','1') WHERE character_id=$1",[id]);
  const use=await request('potions.use');
  await Promise.all([submit(use),submit(use)]);
  assert.equal((await view()).stock.life3,2);
  await act({op:'priority',kind:'health',order:[1]});
  await assert.rejects(submit(await request('potions.use')),{code:'potion_cooldown'});
  await pool.query("UPDATE mare_game.game_inventory SET services=jsonb_set(jsonb_set(services,'{food,end}','1'),'{due}','1') WHERE character_id=$1",[id]);
  await pool.query("UPDATE mare_game.character_battles SET simulation=jsonb_set(simulation,'{hp}','9999999') WHERE character_id=$1",[id]);
  const sim=async()=> (await pool.query('SELECT simulation FROM mare_game.character_battles WHERE character_id=$1',[id])).rows[0].simulation;
  const before=await sim();
  const {sweepServices}=await import('../../apps/game-server/src/characters/profession-services.js');
  await sweepServices(pool);
  const after=await sim();
  assert.ok(after.hp<before.hp);
  assert.equal(after.potionReadyAt,before.potionReadyAt);
  assert.equal((await view()).food,null);
 }finally{client.release();}
}));

test('workshop consent, single reservation and a full bag on expiry preserve the bound unit exactly once',()=>authDatabase(async({service,pool})=>{
 const {getGameCatalog}=await import('../../apps/game-server/src/gameplay/catalog.js');
 const {sweepServices}=await import('../../apps/game-server/src/characters/profession-services.js');
 const defs=getGameCatalog().items;
 async function actor(name:string){
  const {token}=await service.login(randomUUID()+'@example.invalid','fixture');
  const {id}=await service.createCharacter(token,{name,classId:'sword',factionId:'pirate'});
  const {epoch,token:key}=await service.acquireControl(token,id);
  const act=async(payload:object,action='profession.service',requestId=randomUUID())=>service.command(token,id,{action,payload,requestId,expectedVersion:(await service.characterState(token,id)).version,control:{epoch,token:key}} as any);
  await act({},'items.initialize');
  return {id,act};
 }
 const a=await actor('Oficina Teste'),b=await actor('Proprietário Teste');
 await a.act({profession:'carpenter'},'crew.profession');
 await pool.query('UPDATE mare_game.character_professions SET experience=10800');
 await seedKairoseki(pool,a.id,10,true);
 await a.act({name:'Tripulação Naval',tag:'TEST',flag:'1'+'0'.repeat(1023),policy:'open',minLevel:1},'crew.create');
 const order=randomUUID(),owner=b.id;
 await assert.rejects(a.act({op:'request',owner}),{code:'service_unavailable'});
 await b.act({crewId:(await pool.query('SELECT id FROM mare_game.crews')).rows[0].id},'crew.join');
 const item={id:randomUUID(),def:0,level:1,plus:0,locked:false,obtainedAt:1};
 const pearl={...item,id:randomUUID(),def:defs.findIndex(d=>d.pearlId==='pearl_for_1'),pearlId:'pearl_for_1',binding:'character',boundToCharacter:owner,origin:'Teste'};
 const weapon=item.id;
 await pool.query('UPDATE mare_game.game_inventory SET inventory=$2 WHERE character_id=$1',[owner,JSON.stringify([item,pearl])]);
 await a.act({op:'request',owner},'profession.service',order);
 await assert.rejects(a.act({op:'authorize',order,weapon}),{code:'service_unavailable'});
 await b.act({op:'authorize',order,weapon});
 await a.act({op:'offer',order,kind:'slot'});
 await assert.rejects(a.act({op:'accept',order}),{code:'service_unavailable'});
 await assert.rejects(b.act({op:'accept',order}),{code:'service_timber_required'});
 await pool.query("UPDATE mare_game.game_inventory SET services=jsonb_build_object('timber',30) WHERE character_id=$1",[a.id]);
 await b.act({op:'accept',order});
 assert.equal((await pool.query('SELECT services FROM mare_game.game_inventory WHERE character_id=$1',[a.id])).rows[0].services.timber,0);
 await b.act({op:'insert',weapon,pearl:pearl.id});
 await assert.rejects(b.act({op:'insert',weapon,pearl:pearl.id}),{code:'service_unavailable'});
 await assert.rejects(b.act({itemId:weapon},'items.sell'),{code:'service_close_first'});
 await b.act({itemId:weapon},'items.store');
 await b.act({itemId:weapon},'items.withdraw');
 const full=[item,...Array.from({length:getGameCatalog().capacity-1},()=>({...item,id:randomUUID()}))];
 await pool.query("UPDATE mare_game.game_inventory SET inventory=$2,services=jsonb_set(jsonb_set(services,'{due}','1'),ARRAY['adjustments',$3,'end'],'1') WHERE character_id=$1",[owner,JSON.stringify(full),weapon]);
 await Promise.all([sweepServices(pool),sweepServices(pool)]);
 const delivered=(await pool.query("SELECT attachments FROM mare_game.social_mail WHERE character_id=$1 AND reward_id='workshop-return'",[owner])).rows;
 assert.deepEqual(delivered.map(r=>r.attachments),[[pearl]]);
 const mine={...item,id:randomUUID()},selfOrder=randomUUID();
 await pool.query("UPDATE mare_game.game_inventory SET inventory=$2,services=jsonb_build_object('timber',30) WHERE character_id=$1",[a.id,JSON.stringify([mine])]);
 await a.act({op:'request',owner:a.id},'profession.service',selfOrder);
 await a.act({op:'authorize',order:selfOrder,weapon:mine.id});
 await a.act({op:'offer',order:selfOrder,kind:'attack'});
 await a.act({op:'accept',order:selfOrder});
 const stock=(await pool.query('SELECT services FROM mare_game.game_inventory WHERE character_id=$1',[a.id])).rows[0].services;
 assert.equal(stock.timber,0);
 assert.equal(stock.adjustments[mine.id].power,6);
}));

test('Kairoseki profession change consumes one bound scroll and settles 75% once at weekly rollover',()=>authDatabase(async({service,pool})=>{
 const {token}=await service.login(randomUUID()+'@example.invalid','fixture');
 const {id}=await service.createCharacter(token,{name:'Marujo da Semana',classId:'sword',factionId:'pirate'});
 const {epoch,token:key}=await service.acquireControl(token,id);
 const request=async(action:string,payload:object={})=>({action,payload,requestId:randomUUID(),expectedVersion:(await service.characterState(token,id)).version,control:{epoch,token:key}});
 const submit=(r:any)=>service.command(token,id,r);
 const act=async(action:string,payload:object={})=>submit(await request(action,payload));
 for(const action of ['items.initialize','world.initialize','battle.start'])await act(action);
 await act('crew.profession',{profession:'cook'});
 await seedKairoseki(pool,id,10);
 const buy=await request('kairoseki.buy',{product:'change-profession'});
 await Promise.all([submit(buy),submit(buy)]);
 const online=await service.onlineState(token,id);
 assert.equal(online.kairoseki,'5');
 assert.equal(online.kairosekiShop!.prices['change-profession'],online.kairosekiShop!.prices['change-faction']);
 const item=online.originalInventory!.inventory.find(i=>i.def===276)!;
 assert.equal(item.boundToCharacter,id);
 const change={op:'change',itemId:item.id,profession:'doctor'};
 await assert.rejects(act('profession.service',{...change,profession:'cook'}),{code:'profession_unchanged'});
 await pool.query("UPDATE mare_game.character_professions SET experience=1000 WHERE character_id=$1",[id]);
 const daily=await act('profession.daily.start');
 assert.ok(daily.professionDaily?.attempt);
 const order=await request('profession.service',change);
 await Promise.all([submit(order),submit(order)]);
 const snapshot=async()=>(await pool.query('SELECT profession,experience,inventory,services FROM mare_game.character_professions JOIN mare_game.game_inventory USING(character_id) WHERE character_id=$1',[id])).rows[0];
 const before=await snapshot();
 assert.equal(before.profession,'cook');
 assert.equal(before.inventory.some((i:any)=>i.id===item.id),false);
 assert.equal(new Date(before.services.change.end).getUTCDay(),1);
 assert.equal(new Date(before.services.change.end).getUTCHours(),0);
 await assert.rejects(act('profession.service',change),{code:'profession_change_pending'});
 await pool.query("UPDATE mare_game.character_professions SET experience=1103 WHERE character_id=$1",[id]);
 await pool.query("UPDATE mare_game.game_inventory SET services=jsonb_set(services,'{change,end}','1')||jsonb_build_object('due',1,'seasoning',11,'herb',2) WHERE character_id=$1",[id]);
 const {sweepServices}=await import('../../apps/game-server/src/characters/profession-services.js');
 await Promise.all([sweepServices(pool),sweepServices(pool)]);
 const after=await snapshot();
 assert.equal(after.profession,'doctor');
 assert.equal(after.experience,827);
 assert.equal(after.services.herb,10);
 assert.equal(after.services.seasoning,0);
 assert.equal(after.services.change,undefined);
 const claims=await pool.query('SELECT profession FROM mare_game.profession_daily_claims WHERE character_id=$1',[id]);
 assert.deepEqual(claims.rows,[{profession:'cook'}]);
 const client=await pool.connect();
 try{
  const changed=await readProfession(client,id);
  assert.equal(changed?.daily.completed,true);
  assert.equal(changed?.profession,'doctor');
 }finally{client.release()}
}));

test('FIFO commissions use paid Berry, pay departed producers once, exclude own stock and preserve rolls on rollback',()=>authDatabase(async({pool,provider,vault})=>{
 const role='professions_'+randomUUID().replaceAll('-',''),password=randomUUID().replaceAll('-','');
 await pool.query(`CREATE ROLE "${role}" LOGIN PASSWORD '${password}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS`);
 const url=new URL(pool.options.connectionString!);url.username=role;url.password=password;
 const runtime=new pg.Pool({connectionString:url.toString(),max:4});
 try{
 await pool.query((await readFile(new URL('../../infra/postgres/grant-auth.sql',import.meta.url),'utf8')).replaceAll('mare_runtime',`"${role}"`));
 const service=new AuthService({pool:runtime,provider,vault,policy:{absoluteMs:3600000,idleMs:300000,recheckMs:60000},origin:'https://localhost:9443'});
 async function actor(name:string,profession:string){
  const {token}=await service.login(randomUUID()+'@example.invalid','fixture');
  const {id}=await service.createCharacter(token,{name,classId:'sword',factionId:'pirate'});
  const {epoch,token:key}=await service.acquireControl(token,id);
  const request=async(payload:object,action='profession.service')=>({action,payload,requestId:randomUUID(),expectedVersion:(await service.characterState(token,id)).version,control:{epoch,token:key}});
  const send=(r:any)=>service.command(token,id,r);
  const act=async(payload:object,action?:string)=>send(await request(payload,action));
  await act({},'items.initialize');
  await act({profession},'crew.profession');
  const gold=async()=>Number((await service.characterState(token,id)).gold);
  return {id,act,request,send,gold};
 }
 const a=await actor('Cozinha Velha','cook'),b=await actor('Cozinha Nova','cook'),d=await actor('Medicina Naval','doctor');
 await seedKairoseki(pool,a.id,10,true);
 await a.act({name:'Comissão dos Mares',tag:'COM',flag:'1'+'0'.repeat(1023),policy:'open',minLevel:1},'crew.create');
 const crewId=(await pool.query('SELECT id FROM mare_game.crews')).rows[0].id;
 for(const p of [b,d])await p.act({crewId},'crew.join');
 await pool.query('UPDATE mare_game.character_professions SET experience=10800');
 await pool.query('UPDATE mare_game.character_progression SET gold=100000');
 await pool.query("UPDATE mare_game.game_inventory SET services=jsonb_build_object('seasoning',60,'herb',20)");
 for(const p of [b,a])await p.act({op:'prepare',attribute:'spirit',quantity:2});
 await b.act({},'crew.leave');
 const payload={op:'buyMeal',attribute:'spirit',power:8,quantity:3,total:30000};
 await assert.rejects(d.act({...payload,total:1}),{code:'service_quote_changed'});
 assert.equal(await b.gold(),100000);
 const order=await d.request(payload);
 const lock=await pool.connect();
 try{
  await lock.query('BEGIN');
  await lock.query('SELECT id FROM mare_game.characters WHERE id=$1 FOR UPDATE',[b.id]);
  await assert.rejects(d.send(order),{code:'service_provider_busy'});
 }finally{await lock.query('ROLLBACK');lock.release();}
 assert.deepEqual((await pool.query('SELECT remaining FROM mare_game.profession_lots ORDER BY id')).rows.map(r=>r.remaining),[2,2]);
 assert.equal((await pool.query('SELECT * FROM mare_game.profession_commissions')).rowCount,0);
 assert.equal(await d.gold(),100000);
 await Promise.all([d.send(order),d.send(order)]);
 assert.deepEqual(await Promise.all([b.gold(),a.gold(),d.gold()]),[110000,105000,70000]);
 await a.act({...payload,quantity:1,total:10000});
 assert.equal(await a.gold(),95000);
 assert.equal(Number((await pool.query('SELECT treasury FROM mare_game.crews')).rows[0].treasury),25000);
 await d.act({op:'brew',kind:'mana',tier:2,quantity:1});
 await a.act({op:'buyPotion',kind:'mana',tier:2,quantity:3,total:360});
 assert.equal(await d.gold(),70180);
 await a.act({op:'buyPotion',kind:'mana',tier:1,quantity:1,total:80});
 assert.equal(await d.gold(),70180);
 const reader=await runtime.connect();
 try{
  for(const [actor,product,amount] of [[b,'meal:spirit:8','10000'],[a,'meal:spirit:8','5000'],[d,'potion:mana:2','180']] as const){
   const receipts=(await readProfession(reader,actor.id))?.services?.payouts;
   assert.equal(receipts?.length,1);
   assert.equal(receipts?.[0].product,product);
   assert.equal(receipts?.[0].amount,amount);
  }
 }finally{reader.release();}
 await assert.rejects(runtime.query('DELETE FROM mare_game.profession_commissions'),{code:'42501'});
 await assert.rejects(runtime.query('UPDATE mare_game.profession_lots SET producer=NULL'),{code:'42501'});
 }finally{
  await runtime.end();
  await pool.query(`DROP OWNED BY "${role}"`);
  await pool.query(`DROP ROLE "${role}"`);
 }
}));
