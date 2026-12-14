import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import pg from 'pg';
import {authDatabase} from './auth-support.mjs';
import {awardWorldLoot} from '../../apps/game-server/src/gameplay/inventory.js';
import {readCharacterState} from '../../apps/game-server/src/characters/state.js';
import {getGameCatalog} from '../../apps/game-server/src/gameplay/catalog.js';
import {issueBerry,recordBerrySpend} from '../../apps/game-server/src/characters/berry-economy.js';
import {characterCommandSchema} from '@mare/shared';
const require=createRequire(import.meta.url);

async function actor(service:any,initialize=true){
 const login=await service.login(randomUUID()+'@example.invalid','fixture');
 const character=await service.createCharacter(login.token,{name:'Berry'+randomUUID().slice(0,6),classId:'sword',factionId:'pirate'});
 const lease=await service.acquireControl(login.token,character.id);
 const read=()=>service.onlineState(login.token,character.id);
 const command=async(action:string,payload:any={})=>characterCommandSchema.parse({requestId:randomUUID(),action,payload,
  expectedVersion:(await read()).state.version,control:{epoch:lease.epoch,token:lease.token}});
 const send=(input:any)=>service.command(login.token,character.id,input);
 if(initialize)await send(await command('items.initialize'));
 return {character,login,read,command,send};
}
async function refreshSnapshot(pool:any){
 // The pre-change implementation has no snapshot; this lets the regression reach its payout assertion.
 if((await pool.query("SELECT to_regclass('mare_game.berry_economy_snapshots') present")).rows[0].present)
  await pool.query('DELETE FROM mare_game.berry_economy_snapshots');
}
function kill(gold:number){return {id:randomUUID(),area:'beach',monster:{type:'bandit',source:'world',level:1},reward:{xp:0,gold,potionChance:0,potions:0}};}
async function grant(pool:any,id:string,spawns:any[],requestId=randomUUID()){
 const c=await pool.connect();
 try{
  await c.query('BEGIN');await c.query('SELECT id FROM mare_game.characters WHERE id=$1 FOR UPDATE',[id]);
  const state=await readCharacterState(c,id);
  const result=await awardWorldLoot(c,id,requestId,state,spawns,undefined,0,{rng:()=>.999999});
  await c.query('UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=$1',[id]);
  await c.query('INSERT INTO mare_game.character_commands(character_id,request_id,request_hash,result) VALUES($1,$2,$3,$4)',
   [id,requestId,'0'.repeat(64),JSON.stringify({action:'battle.reward'})]);
  await c.query('COMMIT');return result;
 }catch(error){await c.query('ROLLBACK');throw error;}finally{c.release();}
}

test('new characters receive bound starter gear and no mint, while legacy balances survive initialization',async()=>authDatabase(async f=>{
 const a=await actor(f.service,false),input=await a.command('items.initialize');
 const first=await a.send(input);assert.deepEqual(await a.send(input),first);
 const view=await a.read();assert.equal(view.state.gold,'0');assert.equal(view.originalInventory.potions,4);
 const gear=[...view.originalInventory.inventory,...Object.values(view.originalInventory.equipment).filter(Boolean)] as any[];
 assert.equal(gear.length,3);for(const item of gear){assert.equal(item.binding,'character');assert.equal(item.boundToCharacter,a.character.id);}
 await assert.rejects(a.send(await a.command('items.sell',{itemId:view.originalInventory.inventory[0].id})),{code:'item_protected'});
 const legacy=await actor(f.service,false);await f.pool.query('UPDATE mare_game.character_progression SET gold=777 WHERE character_id=$1',[legacy.character.id]);
 await legacy.send(await legacy.command('items.initialize'));assert.equal((await legacy.read()).state.gold,'777');
 const delayed=await actor(f.service,false);await delayed.send(await delayed.command('journey.begin'));
 await delayed.send(await delayed.command('items.initialize'));
 const late=(await delayed.read()).originalInventory;
 assert.equal(late.inventory[0].binding,'character','a preliminary command must not turn starter gear into tradable currency');
}));

test('stock conserves marketplace escrow, refunds and receivables while counting only the tax as destruction',async()=>authDatabase(async f=>{
 const seller=await actor(f.service),buyer=await actor(f.service);
 await f.pool.query('UPDATE mare_game.character_progression SET gold=10000 WHERE character_id=$1',[buyer.character.id]);
 const item=require('../../forge-system.js').generateItem({id:randomUUID(),def:0,level:10,plus:0,locked:false,rarity:'common',obtainedAt:1},getGameCatalog().items,()=>0);
 await f.pool.query('UPDATE mare_game.game_inventory SET inventory=$2 WHERE character_id=$1',[seller.character.id,JSON.stringify([item])]);
 const market=async(id:string,input:object)=>(await f.pool.query('SELECT mare_game.market_command($1,$2::jsonb,1000,20,0) receipt',[id,JSON.stringify(input)])).rows[0].receipt;
 const exchange=async(id:string,input:object)=>(await f.pool.query('SELECT mare_game.market_exchange($1,$2::jsonb) receipt',[id,JSON.stringify(input)])).rows[0].receipt;
 const stock=async()=>{await refreshSnapshot(f.pool);return (await f.pool.query('SELECT stock::text,wallets::text,reserved::text,receivable::text FROM mare_game.capture_berry_economy_snapshot()')).rows[0];};
 assert.deepEqual(await stock(),{stock:'10000',wallets:'10000',reserved:'0',receivable:'0'});
 const listing=await market(seller.character.id,{kind:'market_publish',itemId:item.id,item,details:{name:'Sabre de teste',searchName:'sabre de teste',category:'weapons',slot:'weapon'},quantity:1,hours:24,mode:'auction',minOffer:100});
 const offer=await market(buyer.character.id,{kind:'market_offer',listingId:listing.listingId,version:listing.version,amount:4000});
 assert.deepEqual(await stock(),{stock:'10000',wallets:'6000',reserved:'4000',receivable:'0'});
 await market(seller.character.id,{kind:'market_accept',listingId:listing.listingId,version:listing.version,proposalId:offer.proposalId,proposalVersion:offer.proposalVersion,amount:4000});
 assert.deepEqual(await stock(),{stock:'9600',wallets:'6000',reserved:'0',receivable:'3600'});
 await market(seller.character.id,{kind:'market_collect_all'});
 assert.deepEqual(await stock(),{stock:'9600',wallets:'9600',reserved:'0',receivable:'0'});
 const exchanged=await exchange(buyer.character.id,{kind:'exchange_publish',offered:'berry',berry:1000,kairoseki:10});
 assert.deepEqual(await stock(),{stock:'9600',wallets:'8600',reserved:'1000',receivable:'0'});
 await exchange(buyer.character.id,{kind:'exchange_cancel',listingId:exchanged.listingId,version:exchanged.version});
 assert.deepEqual(await stock(),{stock:'9600',wallets:'9600',reserved:'0',receivable:'0'});
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.berry_economy_events')).rows[0].n,0);
 assert.equal((await f.pool.query('SELECT sum(fee)::text fee FROM mare_game.market_commissions')).rows[0].fee,'400');
}));

test('hourly factor is stable, averages only real samples from 24 hours and uses configured reference population',async()=>authDatabase(async f=>{
 const a=await actor(f.service);await f.pool.query('UPDATE mare_game.character_progression SET gold=500000000 WHERE character_id=$1',[a.character.id]);await refreshSnapshot(f.pool);
 const capture=async()=>(await f.pool.query('SELECT * FROM mare_game.capture_berry_economy_snapshot()')).rows[0];
 const first=await capture();assert.equal(Number(first.factor),.5);assert.equal(Number(first.smoothed_stock),500000000);
 await f.pool.query('UPDATE mare_game.character_progression SET gold=0 WHERE character_id=$1',[a.character.id]);
 assert.deepEqual(await capture(),first);
 await f.pool.query("UPDATE mare_game.berry_economy_snapshots SET bucket=bucket-interval '1 hour'");
 const second=await capture();assert.equal(second.stock,'0');assert.equal(Number(second.smoothed_stock),250000000);
 assert.ok(Math.abs(Number(second.factor)-(.1+.9/1.3125))<1e-12);
 await f.pool.query("UPDATE mare_game.berry_economy_snapshots SET bucket=bucket-interval '25 hours'");
 const restarted=await capture();assert.equal(Number(restarted.smoothed_stock),0);assert.equal(Number(restarted.factor),1);
 await f.pool.query('UPDATE mare_game.berry_economy_policy SET reference_players=1000');
 await f.pool.query('UPDATE mare_game.character_progression SET gold=500000000 WHERE character_id=$1',[a.character.id]);await refreshSnapshot(f.pool);
 const configured=await capture();assert.equal(Number(configured.factor),.25);assert.equal(configured.reference_players,1000);
}));

test('a newly created runtime role can issue and audit Berry but cannot rewrite policy, snapshots or receipts',async()=>authDatabase(async f=>{
 const role='berry_test_'+randomUUID().replaceAll('-',''),password=randomUUID();let runtime:pg.Pool|undefined;
 try{
  await f.pool.query(`CREATE ROLE "${role}" LOGIN PASSWORD '${password}'`);
  await f.pool.query((await readFile(new URL('../../infra/postgres/grant-auth.sql',import.meta.url),'utf8')).replaceAll('mare_runtime',`"${role}"`));
  const url=new URL(f.pool.options.connectionString!);url.username=role;url.password=password;runtime=new pg.Pool({connectionString:url.toString(),max:2});
  const a=await actor(f.service);
  await f.pool.query('UPDATE mare_game.character_progression SET gold=500000000 WHERE character_id=$1',[a.character.id]);await refreshSnapshot(f.pool);
  const paid=await grant(runtime,a.character.id,[kill(300)]);assert.equal(paid.gold,75n);
  await assert.rejects(runtime.query('UPDATE mare_game.berry_economy_policy SET reference_players=1'),{code:'42501'});
  await assert.rejects(runtime.query('DELETE FROM mare_game.berry_economy_snapshots'),{code:'42501'});
  await assert.rejects(runtime.query('UPDATE mare_game.berry_economy_events SET amount=0'),{code:'42501'});
 }finally{
  await runtime?.end();await f.pool.query(`DROP OWNED BY "${role}"`);await f.pool.query(`DROP ROLE "${role}"`);
 }
}));

test('reapplying the Berry migration preserves existing wealth, receipts and fractional carry',async()=>authDatabase(async f=>{
 const a=await actor(f.service);await f.pool.query('UPDATE mare_game.character_progression SET gold=500000000 WHERE character_id=$1',[a.character.id]);await refreshSnapshot(f.pool);
 await grant(f.pool,a.character.id,[kill(1)]);
 const receipt=(await f.pool.query('SELECT * FROM mare_game.berry_economy_events WHERE character_id=$1',[a.character.id])).rows;
 const migration=await readFile(new URL('../../apps/game-server/migrations/0137_berry_economy.sql',import.meta.url),'utf8');
 await f.pool.query(migration);
 assert.deepEqual((await f.pool.query('SELECT * FROM mare_game.berry_economy_events WHERE character_id=$1',[a.character.id])).rows,receipt);
 assert.equal((await a.read()).state.gold,'500000000');
 assert.equal((await grant(f.pool,a.character.id,[kill(1)])).gold,1n);
}));

test('one monster shares its 300 eligible Berry cap between a thief and the party loot recipient',async()=>authDatabase(async f=>{
 const thief=await actor(f.service),recipient=await actor(f.service),spawn=randomUUID(),requestId=randomUUID(),c=await f.pool.connect();
 await f.pool.query('UPDATE mare_game.character_progression SET gold=500000000 WHERE character_id=$1',[thief.character.id]);
 await refreshSnapshot(f.pool);
 try{
  await c.query('BEGIN');
  const stolen=await issueBerry(c,thief.character.id,requestId,'world.steal',6,{kill:true,eventKey:spawn,capKey:spawn});
  const loot=await issueBerry(c,recipient.character.id,requestId,'world.kill',1000000,{kill:true,eventKey:spawn,capKey:spawn});
  assert.equal(stolen.amount,3n);assert.equal(loot.amount,147n);
  for(const [id,amount] of [[thief.character.id,stolen.amount],[recipient.character.id,loot.amount]]){
   await c.query('UPDATE mare_game.character_progression SET gold=gold+$2 WHERE character_id=$1',[id,String(amount)]);
   await c.query('INSERT INTO mare_game.character_commands(character_id,request_id,request_hash,result) VALUES($1,$2,$3,$4)',[id,requestId,'0'.repeat(64),JSON.stringify({action:'battle.reward'})]);
  }
  await c.query('COMMIT');
  assert.equal((await c.query('SELECT sum(eligible)::text n FROM mare_game.berry_economy_events WHERE cap_key=$1',[spawn])).rows[0].n,'300');
 }catch(error){await c.query('ROLLBACK');throw error;}finally{c.release();}
}));

test('a veteran cannot avoid the farm reduction by assigning a Dawn kill to a novice',async()=>authDatabase(async f=>{
 const novice=await actor(f.service),veteran=await actor(f.service);
 await f.pool.query('UPDATE mare_game.character_progression SET level=180 WHERE character_id=$1',[veteran.character.id]);
 await refreshSnapshot(f.pool);
 const dawn=()=>({...kill(35),monster:{type:'cesar',source:'world',level:5}});
 assert.equal((await grant(f.pool,novice.character.id,[dawn()])).gold,38n);
 assert.equal((await grant(f.pool,novice.character.id,[{...dawn(),killerLevel:180}])).gold,2n);
 assert.equal((await grant(f.pool,veteran.character.id,[dawn()])).gold,2n);
 assert.equal((await veteran.read()).state.gold,'2');
 assert.equal((await novice.read()).state.gold,'40');
}));

test('a low roll is final even across new commands and party recipients',async()=>authDatabase(async f=>{
 const thief=await actor(f.service),recipient=await actor(f.service),spawn=randomUUID(),c=await f.pool.connect();
 const reward={kill:true,level:5,eventKey:spawn,capKey:spawn};
 try{
  await c.query('BEGIN');
  assert.equal((await issueBerry(c,thief.character.id,randomUUID(),'world.steal',6,reward)).eligible,6);
  assert.equal((await issueBerry(c,recipient.character.id,randomUUID(),'world.kill',25,reward)).eligible,25);
  assert.equal((await issueBerry(c,thief.character.id,randomUUID(),'world.kill',1000,reward)).eligible,0);
  assert.equal((await c.query('SELECT sum(eligible)::text n FROM mare_game.berry_economy_events WHERE cap_key=$1',[spawn])).rows[0].n,'31');
 }finally{await c.query('ROLLBACK');c.release();}
}));

test('introductory hunt, legacy combat and contracts apply scarcity and store the amount actually credited',async()=>authDatabase(async f=>{
 const a=await actor(f.service,false);
 await f.pool.query('UPDATE mare_game.character_progression SET gold=500000000 WHERE character_id=$1',[a.character.id]);await refreshSnapshot(f.pool);
 await a.send(await a.command('journey.begin'));await a.send(await a.command('hunt.begin'));
 await f.pool.query("UPDATE mare_game.character_hunts SET begun_at=clock_timestamp()-interval '31 seconds' WHERE character_id=$1",[a.character.id]);
 await a.send(await a.command('hunt.claim'));
 assert.equal((await a.read()).state.gold,'500000004');
 assert.equal((await f.pool.query('SELECT gold_after-gold_before AS paid FROM mare_game.character_hunt_rewards WHERE character_id=$1',[a.character.id])).rows[0].paid,'4');
 await a.send(await a.command('combat.begin'));
 await f.pool.query("UPDATE mare_game.combat_encounters SET enemy_hp=1,next_attack_at=clock_timestamp()-interval '1 second' WHERE character_id=$1",[a.character.id]);
 await a.send(await a.command('combat.attack'));
 await a.send(await a.command('combat.claim'));
 assert.equal((await a.read()).state.gold,'500000010');
 assert.equal((await f.pool.query('SELECT gold_after-gold_before AS paid FROM mare_game.combat_rewards WHERE character_id=$1',[a.character.id])).rows[0].paid,'6');
 await f.pool.query('INSERT INTO mare_game.contract_progress(character_id,contract_id,progress) VALUES($1,$2,$3)',[a.character.id,'crab',6]);
 await a.send(await a.command('contract.claim',{contractId:'crab'}));
 assert.equal((await a.read()).state.gold,'500000052');
 assert.equal((await f.pool.query('SELECT gold_delta::text FROM mare_game.contract_claims WHERE character_id=$1',[a.character.id])).rows[0].gold_delta,'42');
}));

test('world rewards cap all kill bonuses before the global factor and count active crew treasury',async()=>authDatabase(async f=>{
 const a=await actor(f.service);
 await f.pool.query('UPDATE mare_game.character_progression SET gold=0 WHERE character_id=$1',[a.character.id]);
 await f.pool.query("INSERT INTO mare_game.crews(id,name,name_key,tag,flag,captain_id,treasury,policy,min_level) VALUES($2,'Berry Treasury','berry treasury','BRT',repeat('1',1024),$1,500000000,'open',1)",[a.character.id,randomUUID()]);
 await refreshSnapshot(f.pool);
 const result=await grant(f.pool,a.character.id,[kill(1000000)]);
 assert.equal(result.gold,75n);assert.equal((await a.read()).state.gold,'75');
 const economy=(await a.read()).berryEconomy;
 assert.equal(economy.stock,'500000000');assert.equal(economy.factor,.5);
 const row=(await f.pool.query("SELECT raw::text,eligible::text,amount::text FROM mare_game.berry_economy_events WHERE character_id=$1 AND source='world.kill'",[a.character.id])).rows[0];
 assert.equal(row.eligible,'150');assert.equal(row.amount,'75');assert.ok(BigInt(row.raw)>300n);
}));

test('Berry expenditure is audited once in the debit transaction and failed commands leave no burn',async()=>authDatabase(async f=>{
 const a=await actor(f.service),requestId=randomUUID(),client=await f.pool.connect();
 try{
  await client.query('BEGIN');
  await client.query('INSERT INTO mare_game.berry_economy_balances(character_id,remainder) VALUES($1,0.5)',[a.character.id]);
  await client.query('UPDATE mare_game.character_progression SET gold=20000 WHERE character_id=$1',[a.character.id]);
  await client.query('UPDATE mare_game.character_progression SET gold=gold-10000 WHERE character_id=$1',[a.character.id]);
  await recordBerrySpend(client,a.character.id,requestId,'fixture.talent',10000);
  await recordBerrySpend(client,a.character.id,requestId,'fixture.talent',10000);
  await client.query('INSERT INTO mare_game.character_commands(character_id,request_id,request_hash,result) VALUES($1,$2,$3,$4)',[a.character.id,requestId,'0'.repeat(64),JSON.stringify({action:'fixture.talent'})]);
  await client.query('COMMIT');
  const present=(await client.query("SELECT to_regclass('mare_game.berry_economy_events') present")).rows[0].present;
  const events=present?(await client.query('SELECT kind,amount::text,remainder_before::text,remainder_after::text FROM mare_game.berry_economy_events WHERE request_id=$1',[requestId])).rows:[];
  assert.deepEqual(events,[{kind:'burn',amount:'10000',remainder_before:'0.5',remainder_after:'0.5'}]);
  const rejected=randomUUID();await client.query('BEGIN');
  await client.query('UPDATE mare_game.character_progression SET gold=gold-10000 WHERE character_id=$1',[a.character.id]);
  await recordBerrySpend(client,a.character.id,rejected,'fixture.talent',10000);
  await client.query('ROLLBACK');
  assert.equal((await client.query('SELECT gold::text FROM mare_game.character_progression WHERE character_id=$1',[a.character.id])).rows[0].gold,'10000');
  assert.equal((await client.query('SELECT count(*)::int n FROM mare_game.berry_economy_events WHERE request_id=$1',[rejected])).rows[0].n,0);
 }finally{client.release();}
}));

test('issuance records the effective multiplier used for payout and its durable remainder',async()=>authDatabase(async f=>{
 const a=await actor(f.service);await f.pool.query('UPDATE mare_game.character_progression SET gold=250000000 WHERE character_id=$1',[a.character.id]);await refreshSnapshot(f.pool);
 const policy=(await a.read()).berryEconomy,requestId=randomUUID();
 await grant(f.pool,a.character.id,[kill(300)],requestId);
 const row=(await f.pool.query('SELECT factor::text,eligible::text,amount::text,remainder_after::text FROM mare_game.berry_economy_events WHERE request_id=$1',[requestId])).rows[0];
 assert.equal(row.factor,String(policy.factor));
 assert.ok(Math.abs(Number(row.eligible)*policy.factor-Number(row.amount)-Number(row.remainder_after))<1e-9);
}));

test('command receipts separate minted rewards from automatic attribute spending and replay the gross amounts',async()=>authDatabase(async f=>{
 const a=await actor(f.service);
 await f.pool.query('UPDATE mare_game.character_progression SET gold=10000 WHERE character_id=$1',[a.character.id]);
 await a.send(await a.command('attributes.build',{profile:'sword',automatic:true,goldBudget:5000}));
 await f.pool.query('INSERT INTO mare_game.contract_progress(character_id,contract_id,progress) VALUES($1,$2,$3)',[a.character.id,'rare-patrol',20]);
 const input=await a.command('contract.claim',{contractId:'rare-patrol'}),result=await a.send(input);
 assert.equal(result.state.gold,'11008');
 assert.deepEqual(result.berryReceipt,{minted:'1200',burned:'192'});
 assert.deepEqual(await a.send(input),result);
 assert.deepEqual((await f.pool.query("SELECT result->'berryReceipt' receipt FROM mare_game.character_commands WHERE character_id=$1 AND request_id=$2",[a.character.id,input.requestId])).rows[0].receipt,result.berryReceipt);
}));

test('fractional rewards survive committed reloads without a one-Berry minimum, and failed receipts roll back',async()=>authDatabase(async f=>{
 const a=await actor(f.service);
 await f.pool.query('UPDATE mare_game.character_progression SET gold=500000000 WHERE character_id=$1',[a.character.id]);
 await refreshSnapshot(f.pool);
 assert.equal((await grant(f.pool,a.character.id,[kill(1)])).gold,0n);
 assert.equal((await grant(f.pool,a.character.id,[kill(1)])).gold,1n);
 assert.equal((await a.read()).state.gold,'500000001');
 const before=(await f.pool.query('SELECT remainder::text FROM mare_game.berry_economy_balances WHERE character_id=$1',[a.character.id])).rows[0].remainder;
 await f.pool.query("ALTER TABLE mare_game.game_inventory_events ADD CONSTRAINT berry_fail_receipt CHECK(action<>'battle.reward') NOT VALID");
 const requestId=randomUUID(),spawn=kill(300);
 await assert.rejects(grant(f.pool,a.character.id,[spawn],requestId));
 assert.equal((await a.read()).state.gold,'500000001');
 assert.equal((await f.pool.query('SELECT remainder::text FROM mare_game.berry_economy_balances WHERE character_id=$1',[a.character.id])).rows[0].remainder,before);
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.berry_economy_events WHERE request_id=$1',[requestId])).rows[0].n,0);
 await f.pool.query('ALTER TABLE mare_game.game_inventory_events DROP CONSTRAINT berry_fail_receipt');
 assert.equal((await grant(f.pool,a.character.id,[spawn],requestId)).gold,75n);
 await assert.rejects(grant(f.pool,a.character.id,[spawn],requestId));
 assert.equal((await a.read()).state.gold,'500000076');
}));

test('NPC sales apply the same factor without the monster cap and replay credits only once',async()=>authDatabase(async f=>{
 const a=await actor(f.service);
 const forge=require('../../forge-system.js'),items=getGameCatalog().items;
 const item=forge.generateItem({id:randomUUID(),def:0,level:100,plus:0,locked:false,rarity:'common',obtainedAt:1},items,()=>0);
 await f.pool.query('UPDATE mare_game.game_inventory SET inventory=$2::jsonb WHERE character_id=$1',[a.character.id,JSON.stringify([item])]);
 await f.pool.query('UPDATE mare_game.character_progression SET gold=500000000 WHERE character_id=$1',[a.character.id]);
 await refreshSnapshot(f.pool);
 const input=await a.command('items.sell',{itemId:item.id}),result=await a.send(input);
 assert.deepEqual(await a.send(input),result);
 assert.equal((await a.read()).state.gold,'500000357');
 const receipt=(await f.pool.query("SELECT raw::text,eligible::text,amount::text FROM mare_game.berry_economy_events WHERE character_id=$1 AND source='items.sell'",[a.character.id])).rows[0];
 assert.deepEqual(receipt,{raw:'714',eligible:'714',amount:'357'});
}));
