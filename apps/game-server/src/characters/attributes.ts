import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),rules=require('../../../../attribute-rules.js'),costs=require('../../../../berry-costs.js');
import type {PoolClient} from "pg";
import {attributeAllocationSchema,attributeSnapshotSchema,attributeKeys,type AttributeValues,type CharacterState} from "@mare/shared";
import {AuthFault} from "../auth/errors.js";
import {readWorld} from './world.js';
import {readBattle,storeBattle} from './battle.js';
import {readFighter} from './fighter.js';
import {assertPointResetIdle,consumePointReset} from './point-resets.js';
import {recordBerrySpend} from './berry-economy.js';

const resetSchemaClients=new WeakSet<PoolClient>();
export async function hasAttributeResets(client:PoolClient){
  if(resetSchemaClients.has(client))return true;
  const present=!!(await client.query("SELECT to_regclass('mare_game.character_attribute_resets') present")).rows[0].present;
  if(present)resetSchemaClients.add(client);
  return present;
}

export async function readAttributes(client:PoolClient,id:string,state:CharacterState) {
  const hasResets=await hasAttributeResets(client);
  // Historical-schema rehearsal still reads the original positive-only ledger.
  const reset=hasResets?'SELECT request_id,version_before FROM mare_game.character_attribute_resets WHERE character_id=$1 ORDER BY version_before DESC LIMIT 1':'SELECT NULL::uuid request_id,-1::bigint version_before';
  const row=(await client.query<AttributeValues&{last_request_id:string|null}>(`WITH latest_reset AS (${reset}),
    active_allocations AS (SELECT * FROM mare_game.character_attribute_ledger WHERE character_id=$1
      AND version_before>COALESCE((SELECT version_before FROM latest_reset),-1)),
    recent_requests AS (SELECT request_id,version_before FROM active_allocations UNION ALL SELECT request_id,version_before FROM latest_reset)
    SELECT coalesce(sum(strength),0)::int strength,
    coalesce(sum(dexterity),0)::int dexterity,coalesce(sum(vitality),0)::int vitality,
    coalesce(sum(intelligence),0)::int intelligence,coalesce(sum(spirit),0)::int spirit,
    (SELECT request_id FROM recent_requests ORDER BY version_before DESC LIMIT 1) last_request_id
    FROM active_allocations`,[id])).rows[0]!;
  const {last_request_id,...allocated}=row;return {...attributeView(allocated,last_request_id,state),build:await readAttributeBuild(client,id)};
}
export function attributeView(row:AttributeValues,lastRequestId:string|null,state:CharacterState){
  const spent=attributeKeys.reduce((n,k)=>n+row[k],0),earned=(state.level-1)*5;
  const result=attributeSnapshotSchema.safeParse({catalogId:"online-attributes-v1",allocated:row,earned,spent,available:earned-spent,lastRequestId});
  if(!result.success) throw new AuthFault(503,"character_state_unavailable");
  return result.data;
}
// Account/character and current-controller checks are held by the command transaction.
export async function allocateAttributes(client:PoolClient,id:string,requestId:string,state:CharacterState,input:AttributeValues) {
  const allocation=attributeAllocationSchema.parse(input);
  const current=await readAttributes(client,id,state),cost=attributeKeys.reduce((n,k)=>n+allocation[k],0);
  if(cost>current.available) throw new AuthFault(409,"attribute_points_insufficient");
  if(state.version>=Number.MAX_SAFE_INTEGER) throw new AuthFault(503,"state_version_exhausted");
  await payAttributeTraining(client,id,requestId,'attributes.allocate',costs.attributeRange(current.spent,cost));
  const changed=await client.query("UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=$1 AND state_version=$2 RETURNING id",[id,state.version]);
  if(!changed.rowCount) throw new AuthFault(409,"state_version_conflict");
  await client.query(`INSERT INTO mare_game.character_attribute_ledger
    (character_id,request_id,version_before,strength,dexterity,vitality,intelligence,spirit) VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,
    [id,requestId,state.version,...attributeKeys.map(k=>allocation[k])]);
  return readAttributes(client,id,state);
}

export async function resetAttributes(client:PoolClient,id:string,requestId:string,state:CharacterState,itemId:string){
  if(state.version>=Number.MAX_SAFE_INTEGER)throw new AuthFault(503,'state_version_exhausted');
  if(!await hasAttributeResets(client))
    throw new AuthFault(503,'attribute_reset_unavailable');
  const world=await readWorld(client,id);
  if(!world||world.mapId!=='lobby'||world.area!==null)throw new AuthFault(409,'attribute_reset_port_only');
  const battle=await readBattle(client,id);if(!battle)throw new AuthFault(409,'battle_not_started');
  assertPointResetIdle(battle);
  const before=await readAttributes(client,id,state);
  if(!before.spent)throw new AuthFault(409,'attribute_build_unchanged');
  await consumePointReset(client,id,state,requestId,itemId,'reset-attributes',before.spent);
  await client.query(`INSERT INTO mare_game.character_attribute_resets
    (character_id,request_id,version_before,item_id,allocated_before,refunded) VALUES($1,$2,$3,$4,$5,$6)`,
    [id,requestId,state.version,itemId,JSON.stringify(before.allocated),before.spent]);
  await client.query('UPDATE mare_game.character_attribute_builds SET automatic=false,credits=$2 WHERE character_id=$1',[id,JSON.stringify(rules.empty())]);
  // Resetting a build is not a heal and must not erase absolute cooldowns.
  battle.talents=null;await storeBattle(client,id,battle);
  const fighter=await readFighter(client,id,state);
  battle.hp=Math.min(battle.hp,fighter.maxHp);
  if(fighter.rulesetId==='original-character-v1')battle.energy=Math.min(battle.energy,fighter.stats.maxEnergy);
  await storeBattle(client,id,battle);
  const changed=await client.query('UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=$1 AND state_version=$2 RETURNING id',[id,state.version]);
  if(!changed.rowCount)throw new AuthFault(409,'state_version_conflict');
  return readAttributes(client,id,state);
}

export async function readAttributeBuild(client:PoolClient,id:string){
 const exists=(await client.query("SELECT to_regclass('mare_game.character_attribute_builds') present")).rows[0].present;if(!exists)return null;
 const row=(await client.query("SELECT profile,automatic,credits,COALESCE(to_jsonb(b)->>'gold_budget','0') gold_budget FROM mare_game.character_attribute_builds b WHERE character_id=$1",[id])).rows[0];
 return row?{profile:row.profile,automatic:row.automatic,credits:row.credits,goldBudget:Number(row.gold_budget)}:null;
}
export async function configureAttributeBuild(client:PoolClient,id:string,profile:string,automatic:boolean,goldBudget=0){
 if(!rules.profiles[profile])throw new AuthFault(409,'attribute_build_class_mismatch');
 if(!Number.isSafeInteger(goldBudget)||goldBudget<0)throw new AuthFault(400,'invalid_request');
 const previous=await readAttributeBuild(client,id),credits=previous?.profile===profile?previous.credits:rules.empty();
 await client.query('INSERT INTO mare_game.character_attribute_builds(character_id,profile,automatic,credits,gold_budget) VALUES($1,$2,$3,$4,$5) ON CONFLICT(character_id) DO UPDATE SET profile=EXCLUDED.profile,automatic=EXCLUDED.automatic,credits=EXCLUDED.credits,gold_budget=EXCLUDED.gold_budget',[id,profile,automatic,JSON.stringify(credits),goldBudget]);
}
async function payAttributeTraining(client:PoolClient,id:string,requestId:string,source:string,goldCost:number){
 const paid=await client.query('UPDATE mare_game.character_progression SET gold=gold-$2 WHERE character_id=$1 AND gold>=$2 RETURNING character_id',[id,goldCost]);
 if(!paid.rowCount)throw new AuthFault(409,'gold_insufficient');
 await recordBerrySpend(client,id,requestId,source,goldCost);
}
export async function distributeAttributes(client:PoolClient,id:string,requestId:string,state:CharacterState,profile:string,count:number,automatic=false){
 const build=await readAttributeBuild(client,id);
 if(!build||build.profile!==profile||!rules.profiles[profile]) {if(automatic)return;throw new AuthFault(409,'attribute_build_class_mismatch');}
 const current=await readAttributes(client,id,state);if(count>current.available||count<1)throw new AuthFault(409,'attribute_points_insufficient');
 if(automatic){
  if(!build.automatic)return current;
  // The level reward may already have credited Berry in this transaction.
  const gold=BigInt((await client.query('SELECT gold::text FROM mare_game.character_progression WHERE character_id=$1',[id])).rows[0].gold);
  const budget=gold<BigInt(build.goldBudget)?Number(gold):build.goldBudget;
  const affordable=costs.affordableAttributes(current.spent,count,budget);
  if(!affordable.count)return current;
  count=affordable.count;
  await payAttributeTraining(client,id,requestId,'attributes.automatic',affordable.cost);
 }
 const next=rules.distribute(count,profile,build.credits);
 if(automatic)await client.query('INSERT INTO mare_game.character_attribute_ledger(character_id,request_id,version_before,strength,dexterity,vitality,intelligence,spirit) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[id,requestId,state.version,...attributeKeys.map(k=>next.allocation[k])]);
 else await allocateAttributes(client,id,requestId,state,next.allocation);
 await client.query('UPDATE mare_game.character_attribute_builds SET credits=$2 WHERE character_id=$1',[id,JSON.stringify(next.credits)]);
 return readAttributes(client,id,state);
}
