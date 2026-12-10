import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {test} from 'node:test';
import {characterCommandSchema} from '@mare/shared';
import {authDatabase,seedKairoseki} from './auth-support.mjs';
import {awardWorldLoot} from '../../apps/game-server/src/gameplay/inventory.js';
import {readCharacterState} from '../../apps/game-server/src/characters/state.js';

async function actor(f:any){
 const session=await f.service.login(randomUUID()+'@example.invalid','fixture');
 const {id}=await f.service.createCharacter(session.token,{name:'Pet loot',classId:'sword',factionId:'pirate'});
 const lease=await f.service.acquireControl(session.token,id),read=()=>f.service.onlineState(session.token,id);
 const act=async(action:string,payload:object={})=>f.service.command(session.token,id,characterCommandSchema.parse({action,payload,requestId:randomUUID(),expectedVersion:(await read()).state.version,control:{epoch:lease.epoch,token:lease.token}}));
 await act('items.initialize');return {id,read,act};
}
const kill=(xp=100,gold=100,source='world')=>({id:randomUUID(),area:'beach',monster:{source,type:'bandit',level:1},reward:{xp,gold,potionChance:0,potions:0}});
type Passives=NonNullable<Parameters<typeof awardWorldLoot>[7]>;

// Execute the production reward transition with its normal character lock,
// progression version and immutable command receipt in the same transaction.
async function award(f:any,a:any,kills:ReturnType<typeof kill>[],passives:Passives,options:{requestId?:string;rollback?:boolean;first?:Parameters<typeof awardWorldLoot>[5]}={}){
 const client=await f.pool.connect(),requestId=options.requestId??randomUUID();
 try{
  await client.query('BEGIN');await client.query('SELECT id FROM mare_game.characters WHERE id=$1 FOR UPDATE',[a.id]);
  const state=await readCharacterState(client,a.id);
  const result=await awardWorldLoot(client,a.id,requestId,state,kills,options.first,0,{rng:()=>.999,...passives});
  const evidence=(await client.query('SELECT outcome,gold_delta::text FROM mare_game.game_inventory_events WHERE character_id=$1 AND request_id=$2',[a.id,requestId])).rows[0];
  await client.query('INSERT INTO mare_game.character_commands(character_id,request_id,request_hash,result) VALUES($1,$2,$3,$4)',[a.id,requestId,'0'.repeat(64),JSON.stringify({action:'battle.reward'})]);
  await client.query('UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=$1',[a.id]);
  await client.query(options.rollback?'ROLLBACK':'COMMIT');return {result,evidence,requestId};
 }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
}

test('full hunt reward adds Chouchou on the individual base once without multiplying VIP and XP boosts',()=>authDatabase(async f=>{
 const a=await actor(f);await seedKairoseki(f.pool,a.id,10);await a.act('kairoseki.buy',{product:'vip-7d'});await a.act('pet.equip',{petId:'chouchou'});
 await f.pool.query("UPDATE mare_game.character_progression SET xp_boost_percent=50,xp_boost_until=clock_timestamp()+interval '1 hour' WHERE character_id=$1",[a.id]);
 const before=await a.read(),k=kill(),{result,evidence}=await award(f,a,[k],{petId:before.pets.equippedId,petNormalHunt:true});
 assert.equal(result.xp,185n,'100 base × 1.5 XP boost × 1.2 VIP, plus 5 base XP');
 assert.equal(result.xpBySpawn.get(k.id),185n);assert.equal(result.gold,108n,'Chouchou does not add Berry');
 assert.equal(evidence.outcome.petRewards.xpBonus,5);assert.equal(evidence.outcome.petRewards.berryBonus,0);
 const after=await a.read();assert.equal(BigInt(after.state.experience)-BigInt(before.state.experience),185n);
 assert.equal(BigInt(after.state.gold)-BigInt(before.state.gold),108n);
 const crewKill={...kill(110,100),petBaseXp:100};
 const crewAward=await award(f,a,[crewKill],{petId:'chouchou',petNormalHunt:true,monsterBerryBonus:.1});
 assert.equal(crewAward.result.xp,203n,'100 base × 1.1 crew × 1.5 boost × 1.2 VIP, plus exactly 5 base XP');
 assert.equal(crewAward.evidence.outcome.petRewards.xpBonus,5);
 assert.equal(crewAward.result.gold,119n,'existing 8% faction and 10% crew Berry remain independent of Chouchou');
}));

test('full hunt Berry adds Den Den Mushi on base, respects faction and crew, and discards cap overflow per kill',()=>authDatabase(async f=>{
 const a=await actor(f),kills=[kill(100,100),kill(0,999),kill(0,1)];
 const {result,evidence}=await award(f,a,kills,{petId:'den_den_mushi',petNormalHunt:true,monsterBerryBonus:.1});
 assert.deepEqual(kills.map(k=>result.berryBySpawn.get(k.id)),[124,1000,1]);
 assert.equal(result.gold,1125n,'119 existing faction/crew reward + 5 pet, then 1000 cap and 1');
 assert.equal(result.xp,100n,'Den Den Mushi does not add XP');assert.equal(evidence.outcome.petRewards.berryBonus,5);
 const row=(await f.pool.query('SELECT berry_remainder FROM mare_game.character_pet_rewards WHERE character_id=$1',[a.id])).rows[0];
 assert.equal(Number(row.berry_remainder),.05,'only the uncapped one-Berry kill contributes future fractional credit');
}));

test('non-hunt modes, non-world monsters, first victories and precomputed party XP cannot receive another pet bonus',()=>authDatabase(async f=>{
 const a=await actor(f);
 for(const config of [
  {petNormalHunt:false,source:'world'},
  {petNormalHunt:true,source:'dungeon'},
  {petNormalHunt:true,source:'weekly'},
  {petNormalHunt:true,source:'world',action:'dungeon.battle' as const},
  {petNormalHunt:true,source:'world',action:'prison.reward' as const},
 ]){
  const {source,...passives}=config;
  for(const petId of ['chouchou','den_den_mushi']){
   const {result,evidence}=await award(f,a,[kill(100,100,source)],{...passives,petId},{rollback:true});
   assert.equal(result.xp,100n);assert.equal(result.gold,108n);
   assert.equal(evidence.outcome.petRewards.xpBonus,0);assert.equal(evidence.outcome.petRewards.berryBonus,0);
  }
 }
 const first=await award(f,a,[],{petId:'den_den_mushi',petNormalHunt:true},{rollback:true,first:{area:'beach',rarity:'common',gold:500,level:1,classId:'sword'}});
 assert.equal(first.result.gold,500n);assert.equal(first.evidence.outcome.petRewards.berryBonus,0);
 const shared=await award(f,a,[{...kill(0,100),petBaseXp:100} as ReturnType<typeof kill>],{petId:'chouchou',petNormalHunt:true,xpGrant:185n});
 assert.equal(shared.result.xp,185n,'party worker already included the pet on this recipient’s share');
 assert.equal(shared.evidence.outcome.petRewards.xpBonus,0);
}));

test('late full-reward receipt failure and duplicate requests roll back XP, Berry and fractional pet credit together',()=>authDatabase(async f=>{
 const a=await actor(f),before=await a.read(),requestId=randomUUID(),k=kill(7,100),passives={petId:'chouchou',petNormalHunt:true};
 await f.pool.query("ALTER TABLE mare_game.game_inventory_events ADD CONSTRAINT reject_pet_reward_test CHECK(action<>'battle.reward') NOT VALID");
 await assert.rejects(award(f,a,[k],passives,{requestId}));
 assert.deepEqual((await a.read()).state,before.state);
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.character_pet_rewards WHERE character_id=$1',[a.id])).rows[0].n,0);
 await f.pool.query('ALTER TABLE mare_game.game_inventory_events DROP CONSTRAINT reject_pet_reward_test');
 const committed=await award(f,a,[k],passives,{requestId});assert.equal(committed.result.xp,7n);
 const after=await a.read(),ledger=(await f.pool.query('SELECT * FROM mare_game.character_pet_rewards WHERE character_id=$1',[a.id])).rows[0];
 assert.equal(Number(ledger.xp_remainder),.35);
 await assert.rejects(award(f,a,[k],passives,{requestId}),{code:'23505'});
 assert.deepEqual((await a.read()).state,after.state);
 assert.deepEqual((await f.pool.query('SELECT * FROM mare_game.character_pet_rewards WHERE character_id=$1',[a.id])).rows[0],ledger);
 assert.equal((await f.pool.query("SELECT count(*)::int n FROM mare_game.game_inventory_events WHERE character_id=$1 AND action='battle.reward'",[a.id])).rows[0].n,1);
}));
