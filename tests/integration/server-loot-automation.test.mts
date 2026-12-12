import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import pg from 'pg';
import {characterCommandSchema} from '@mare/shared';
import {authDatabase} from './auth-support.mjs';
import {AuthService} from '../../apps/game-server/src/auth/service.js';
import {awardWorldLoot} from '../../apps/game-server/src/gameplay/inventory.js';

async function actor(service:any){
 const login=await service.login(randomUUID()+'@example.invalid','fixture');
 const c=await service.createCharacter(login.token,{name:'Loot '+randomUUID().slice(0,8),classId:'sword',factionId:'pirate'});
 const lease=await service.acquireControl(login.token,c.id),read=()=>service.onlineState(login.token,c.id);
 const input=async(action:string,payload:any={})=>characterCommandSchema.parse({requestId:randomUUID(),action,payload,expectedVersion:(await read()).state.version,control:{epoch:lease.epoch,token:lease.token}});
 const send=(command:any)=>service.command(login.token,c.id,command);
 await send(await input('items.initialize'));
 return {login,c,read,input,send};
}
const common=(action='dismantle',minPotential=80,rarities=['common'])=>({action,minPotential,rarities});
const kill=()=>({id:randomUUID(),area:'beach',monster:{type:'bandit',source:'world',level:1},reward:{xp:0,gold:0,potionChance:0,potions:0}});

// A zero roll now awards a Dawn Poneglyph in addition to a Rank E fragment.
const poneglyphCount=(inventory:any[])=>inventory.reduce((sum,item)=>sum+(item.def===262?item.qty:0),0);
const withoutMapMaterials=(inventory:any[])=>inventory.filter(item=>item.materialId!=='akuma_fragment_e'&&item.def!==262);
const rankEQuantity=(inventory:any[])=>inventory.filter(item=>item.materialId==='akuma_fragment_e').reduce((sum,item)=>sum+item.quantity,0);

// These tests call the real reward transition inside a real database transaction.
// Deterministic RNG produces a common level-one item with zero potential and a Rank E map fragment.
async function trial(f:any,a:any,settings:any,check:(v:any)=>Promise<void>|void,options:{full?:boolean;materials?:number;gold?:string;first?:boolean;kills?:ReturnType<typeof kill>[]}={}){
 const before=await a.read(),client=await f.pool.connect(),requestId=randomUUID();
 try{
  await client.query('BEGIN');
  await client.query("UPDATE mare_game.character_profile SET preferences=jsonb_set(preferences,'{huntLoot}',$2::jsonb) WHERE character_id=$1",[a.c.id,JSON.stringify(settings)]);
  if(options.full)await client.query('UPDATE mare_game.game_inventory SET inventory=$2::jsonb WHERE character_id=$1',[a.c.id,JSON.stringify(Array.from({length:250},(_,i)=>({...before.originalInventory.inventory[0],id:'held-'+i})))]);
  if(options.materials!==undefined)await client.query('UPDATE mare_game.game_inventory SET materials=$2 WHERE character_id=$1',[a.c.id,options.materials]);
  if(options.gold!==undefined)await client.query('UPDATE mare_game.character_progression SET gold=$2 WHERE character_id=$1',[a.c.id,options.gold]);
  const state={...before.state,...(options.gold===undefined?{}:{gold:options.gold})};
  const result=await awardWorldLoot(client,a.c.id,requestId,state,options.first?[]:options.kills??[kill()],options.first?{area:'beach',rarity:'common',gold:0,level:1,classId:'sword'}:undefined,0,{rng:()=>0});
  const inventory=(await client.query('SELECT inventory,materials FROM mare_game.game_inventory WHERE character_id=$1',[a.c.id])).rows[0];
  const event=(await client.query('SELECT outcome,gold_delta::text FROM mare_game.game_inventory_events WHERE character_id=$1 AND request_id=$2',[a.c.id,requestId])).rows[0];
  if(!options.first){
   const expected=options.kills?.length??1;
   if(options.full){
    const letters=(await client.query("SELECT attachments FROM mare_game.social_mail WHERE character_id=$1 AND reward_id='map-akuma-fragment'",[a.c.id])).rows;
    assert.equal(letters.length,expected);
    for(const letter of letters)assert.equal(rankEQuantity(letter.attachments),1);
    const glyphs=await client.query("SELECT attachments FROM mare_game.social_mail WHERE character_id=$1 AND reward_id='chronicles-poneglyph'",[a.c.id]);
    assert.equal(glyphs.rowCount,expected);
    for(const letter of glyphs.rows)assert.equal(poneglyphCount(letter.attachments),1);
   }else{
    assert.equal(poneglyphCount(inventory.inventory),poneglyphCount(before.originalInventory.inventory)+expected);
    assert.equal(rankEQuantity(inventory.inventory),rankEQuantity(before.originalInventory.inventory)+expected);
    const fragment=inventory.inventory.find((item:any)=>item.materialId==='akuma_fragment_e');
    assert.equal(fragment.boundToCharacter,undefined);assert.equal(fragment.rank,'E');
   }
  }
  await check({client,before,result,inventory,event,requestId});
 }finally{await client.query('ROLLBACK');client.release();}
}

test('hunt loot preferences persist per character and replay without touching existing equipment',async()=>authDatabase(async f=>{
 const a=await actor(f.service),b=await actor(f.service),before=await a.read();
 const huntLoot=common('sell'),command=await a.input('profile.preferences',{huntLoot});
 const receipt=await a.send(command);assert.deepEqual(await a.send(command),receipt);
 const after=await a.read();
 assert.deepEqual(after.profile.preferences.huntLoot,huntLoot);
 assert.deepEqual(after.originalInventory,before.originalInventory);
 assert.equal(after.state.gold,before.state.gold);
 assert.equal((await b.read()).profile.preferences.huntLoot,undefined);
 await assert.rejects(f.service.command(b.login.token,a.c.id,command),{code:'character_not_found'});
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.profile_events WHERE character_id=$1',[a.c.id])).rows[0].n,1);
 const all={hideItems:true,hideHeadgear:true,healThreshold:.9,autoHealthPotion:true,autoManaPotion:true,healthPotionPercent:100,manaPotionPercent:100,huntLoot:common('dismantle',100,['common','uncommon','rare','epic','legendary','supreme'])};
 await a.send(await a.input('profile.preferences',all));
 assert((await f.pool.query('SELECT octet_length(preferences::text) n FROM mare_game.character_profile WHERE character_id=$1',[a.c.id])).rows[0].n<=512);
 assert.deepEqual((await a.read()).profile.preferences,all);
}));

test('new hunt equipment is dismantled or sold once while rank E fragments are kept',async()=>authDatabase(async f=>{
 const a=await actor(f.service);
 for(const [action,gold,materials] of [['dismantle',0n,2],['sell',21n,0]] as const){
  await trial(f,a,common(action),async({client,before,result,inventory,event,requestId})=>{
   assert.deepEqual(withoutMapMaterials(inventory.inventory),withoutMapMaterials(before.originalInventory.inventory));
   assert.equal(inventory.materials,before.originalInventory.materials+materials);
   assert.equal(result.gold,gold);assert.equal(event.gold_delta,gold.toString());
   assert.equal(event.outcome.lootAutomation.length,1);
   const row=event.outcome.lootAutomation[0];
   assert.equal(row.action,action);assert.equal(row.gold,Number(gold));assert.equal(row.materials,materials);
   assert.equal(row.rarity,'common');assert.equal(row.potential,0);assert.equal(row.def,0);
   const activities=await client.query("SELECT count(*)::int n FROM mare_game.contract_activity_receipts WHERE character_id=$1 AND kind='dismantle' AND source_id=$2",[a.c.id,requestId]);
   assert.equal(activities.rows[0].n,action==='dismantle'?1:0);
  });
 }
}));

test('off, empty rules, potential boundary, other rarities and first victory preserve equipment',async()=>authDatabase(async f=>{
 const a=await actor(f.service);
 for(const settings of [common('off'),common('sell',0),common('dismantle',80,[]),common('dismantle',80,['rare'])]){
  await trial(f,a,settings,({before,result,inventory,event})=>{
   assert.equal(withoutMapMaterials(inventory.inventory).length,withoutMapMaterials(before.originalInventory.inventory).length+1);
   assert.equal(withoutMapMaterials(inventory.inventory)[0].potential,0);
   assert.equal(inventory.materials,before.originalInventory.materials);assert.equal(result.gold,0n);
   assert.equal(event.outcome.lootAutomation?.length??0,0);
  });
 }
 await trial(f,a,common(),({before,inventory})=>{
  assert.equal(withoutMapMaterials(inventory.inventory).length,withoutMapMaterials(before.originalInventory.inventory).length+1);
  assert.match(inventory.inventory[0].origin,/Primeira vitória/);
 },{first:true});
}));

test('automation works with a full bag and keeps the drop when a resource balance cannot accept its return',async()=>authDatabase(async f=>{
 const a=await actor(f.service);
 for(const action of ['dismantle','sell'])await trial(f,a,common(action),({before,result,inventory})=>{
  assert.equal(inventory.inventory.length,250);
  assert.equal(inventory.materials,before.originalInventory.materials+(action==='dismantle'?2:0));
  assert.equal(result.gold,action==='sell'?21n:0n);
 },{full:true});
 await trial(f,a,common(),({before,inventory})=>{
  assert.equal(inventory.materials,1_000_000_000);
  assert.equal(withoutMapMaterials(inventory.inventory).length,withoutMapMaterials(before.originalInventory.inventory).length+1);
 },{materials:1_000_000_000});
 await trial(f,a,common('sell'),({before,result,inventory})=>{
  assert.equal(result.gold,0n);assert.equal(withoutMapMaterials(inventory.inventory).length,withoutMapMaterials(before.originalInventory.inventory).length+1);
 },{gold:'9007199254740984'});
}));

test('late reward audit failure rolls back automated proceeds and leaves the same request retryable',async()=>authDatabase(async f=>{
 const a=await actor(f.service);
 await a.send(await a.input('profile.preferences',{huntLoot:common()}));
 const before=await a.read(),requestId=randomUUID(),spawn=kill(),client=await f.pool.connect();
 const award=async()=>awardWorldLoot(client,a.c.id,requestId,before.state,[spawn],undefined,0,{rng:()=>0});
 try{
  await f.pool.query("ALTER TABLE mare_game.game_inventory_events ADD CONSTRAINT reject_auto_loot_test CHECK(action<>'battle.reward') NOT VALID");
  await client.query('BEGIN');await assert.rejects(award());await client.query('ROLLBACK');
  const failed=await a.read();assert.deepEqual(failed.originalInventory,before.originalInventory);assert.deepEqual(failed.state,before.state);
  assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.contract_activity_receipts WHERE character_id=$1',[a.c.id])).rows[0].n,0);
  await f.pool.query('ALTER TABLE mare_game.game_inventory_events DROP CONSTRAINT reject_auto_loot_test');
  await client.query('BEGIN');await award();
  await client.query('INSERT INTO mare_game.character_commands(character_id,request_id,request_hash,result) VALUES($1,$2,$3,$4)',[a.c.id,requestId,'0'.repeat(64),JSON.stringify({action:'battle.reward'})]);
  await client.query('UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=$1',[a.c.id]);
  await client.query('COMMIT');
  const after=await a.read();assert.equal(after.originalInventory.materials,before.originalInventory.materials+2);
  assert.deepEqual(withoutMapMaterials(after.originalInventory.inventory),withoutMapMaterials(before.originalInventory.inventory));
  assert.equal(rankEQuantity(after.originalInventory.inventory),1);
  assert.equal(poneglyphCount(after.originalInventory.inventory),1);
  await client.query('BEGIN');await assert.rejects(award());await client.query('ROLLBACK');
  assert.equal((await a.read()).originalInventory.materials,after.originalInventory.materials);
  assert.equal((await f.pool.query("SELECT count(*)::int n FROM mare_game.game_inventory_events WHERE character_id=$1 AND action='battle.reward'",[a.c.id])).rows[0].n,1);
 }finally{await client.query('ROLLBACK');client.release();}
}));

test('automatic sales reserve Berry for every kill in the reward batch before selling a drop',async()=>authDatabase(async f=>{
 const a=await actor(f.service),kills=Array.from({length:2},()=>{const k=kill();k.reward.gold=10;return k;});
 await trial(f,a,common('sell'),({before,result,inventory,event})=>{
  // Each 10-Berry reward rounds to 11 with the Pirata faction's 8% bonus.
  assert.equal(result.gold,22n);
  assert.equal(withoutMapMaterials(inventory.inventory).length,withoutMapMaterials(before.originalInventory.inventory).length+2);
  assert.equal(event.outcome.lootAutomation?.length??0,0);
 },{gold:'9007199254740951',kills});
}));

test('new runtime roles can auto-sell with market reservations without receiving wallet mutation privileges',async()=>authDatabase(async f=>{
 const role='loot_test_'+randomUUID().replaceAll('-',''),password=randomUUID();let pool:pg.Pool|undefined;
 try{
  await f.pool.query(`CREATE ROLE "${role}" LOGIN PASSWORD '${password}'`);
  await f.pool.query((await readFile(new URL('../../infra/postgres/grant-auth.sql',import.meta.url),'utf8')).replaceAll('mare_runtime',`"${role}"`));
  const url=new URL(f.pool.options.connectionString!);url.username=role;url.password=password;
  pool=new pg.Pool({connectionString:url.toString(),max:4});
  const service=new AuthService({pool,provider:f.provider,vault:f.vault,policy:{absoluteMs:3600000,idleMs:300000,recheckMs:60000},origin:'https://localhost:9443'});
  const a=await actor(service);
  await a.send(await a.input('profile.preferences',{huntLoot:common('sell')}));
  const award=async()=>{
   const before=await a.read(),requestId=randomUUID(),client=await pool!.connect();
   try{
    await client.query('BEGIN');
    await client.query('SELECT id FROM mare_game.characters WHERE id=$1 FOR UPDATE',[a.c.id]);
    const result=await awardWorldLoot(client,a.c.id,requestId,before.state,[kill()],undefined,0,{rng:()=>0});
    await client.query('INSERT INTO mare_game.character_commands(character_id,request_id,request_hash,result) VALUES($1,$2,$3,$4)',[a.c.id,requestId,'0'.repeat(64),JSON.stringify({action:'battle.reward'})]);
    await client.query('UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=$1',[a.c.id]);
    await client.query('COMMIT');return {before,after:await a.read(),result};
   }finally{await client.query('ROLLBACK');client.release();}
  };
  const sold=await award();
  assert.equal(sold.result.gold,21n);
  assert.equal(BigInt(sold.after.state.gold),BigInt(sold.before.state.gold)+21n);
  assert.deepEqual(withoutMapMaterials(sold.after.originalInventory.inventory),withoutMapMaterials(sold.before.originalInventory.inventory));
  assert.equal(rankEQuantity(sold.after.originalInventory.inventory),1);
  assert.equal(poneglyphCount(sold.after.originalInventory.inventory),1);

  // Trusted fixture: 30 Berry reserved in an active exchange leaves only 10 of
  // the 40 wallet spaces free, so a 21-Berry sale must keep the equipment.
  await f.pool.query('UPDATE mare_game.character_progression SET gold=9007199254740951 WHERE character_id=$1',[a.c.id]);
  await f.pool.query("INSERT INTO mare_game.market_exchange_offers(seller_character_id,seller_account_id,offered,berry_per_lot,kairoseki_per_lot,lots_remaining) SELECT id,account_id,'berry',30,1,1 FROM mare_game.characters WHERE id=$1",[a.c.id]);
  const kept=await award();
  assert.equal(kept.result.gold,0n);
  assert.equal(kept.after.state.gold,kept.before.state.gold);
  assert.equal(withoutMapMaterials(kept.after.originalInventory.inventory).length,withoutMapMaterials(kept.before.originalInventory.inventory).length+1);
  assert.equal(rankEQuantity(kept.after.originalInventory.inventory),2);
  assert.equal(poneglyphCount(kept.after.originalInventory.inventory),2);

  await assert.rejects(pool.query("UPDATE mare_game.market_exchange_offers SET status='cancelled',lots_remaining=0 WHERE seller_character_id=$1",[a.c.id]),{code:'42501'});
  await assert.rejects(pool.query("SELECT mare_game.exchange_wallet($1,(SELECT account_id FROM mare_game.characters WHERE id=$1),'berry',1)",[a.c.id]),{code:'42501'});
  await assert.rejects(pool.query("SELECT mare_game.market_move_listing_currency($1,'berry',1)",[a.c.id]),{code:'42501'});
 }finally{
  await pool?.end();
  await f.pool.query(`DROP OWNED BY "${role}"; DROP ROLE "${role}"`);
 }
}));
