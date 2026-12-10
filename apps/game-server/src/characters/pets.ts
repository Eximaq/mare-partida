import {createRequire} from 'node:module';
import type {PoolClient} from 'pg';
import {petSnapshotSchema,type CharacterCommand,type CharacterState,type PetId,type PetSnapshot} from '@mare/shared';
import {AuthFault} from '../auth/errors.js';
import {deriveOriginalFighter} from '../gameplay/character.js';
import {getGameCatalog} from '../gameplay/catalog.js';
import {event,inventoryBatch,readOriginalInventory,reservedInventoryItems,writeInventory} from '../gameplay/inventory.js';
import {readBattle,storeBattle,isArchipelagoHunt} from './battle.js';
import {readWorld,storeWorld} from './world.js';
import {readCombatInputs} from './combat-inputs.js';
import {readFighter} from './fighter.js';
import {readCharacterState} from './state.js';
import {permanentCharacterPower} from './power.js';
import {readBounty} from './bounty.js';
import {readHierarchyTiers} from './hierarchy.js';
import {readAchievements} from './achievements.js';
import {readPrison} from './prison.js';
import {hakiView} from './haki.js';
import {crewLevel} from './crew-config.js';
import {assertPointResetIdle} from './point-resets.js';

const R=createRequire(import.meta.url)('../../../../pet-rules.cjs');
const knownClients=new WeakSet<PoolClient>();
type PetCommand=Extract<CharacterCommand,{action:'pet.unlock'|'pet.equip'|'pet.unequip'}>;
type Inputs=NonNullable<Awaited<ReturnType<typeof readCombatInputs>> extends Map<string,infer V>?V:never>;

export async function petsAvailable(client:PoolClient){
 if(knownClients.has(client))return true;
 const present=!!(await client.query("SELECT to_regclass('mare_game.character_pets') present")).rows[0]?.present;
 if(present)knownClients.add(client);return present;
}

/** Bounded public read: ownership of the character IDs is established by each caller.
 * This returns presentation identity only, never private unlock or purchase evidence. */
export async function readEquippedPets(client:PoolClient,ids:readonly string[]){
 const result=new Map<string,PetId|null>();if(!ids.length||!await petsAvailable(client))return result;
 const rows=(await client.query(`SELECT s.character_id,s.equipped_pet_id FROM mare_game.character_pet_state s
  JOIN mare_game.characters ch ON ch.id=s.character_id WHERE s.character_id=ANY($1::uuid[]) AND (
   (s.equipped_pet_id<>'chouchou' AND EXISTS(SELECT 1 FROM mare_game.character_pets p WHERE p.character_id=s.character_id AND p.pet_id=s.equipped_pet_id))
   OR (s.equipped_pet_id='chouchou' AND EXISTS(SELECT 1 FROM mare_game.account_pet_entitlement_sources e
    WHERE e.account_id=ch.account_id AND NOT EXISTS(SELECT 1 FROM mare_game.account_pet_entitlement_revocations r WHERE r.account_id=e.account_id AND r.source_key=e.source_key))))`,[ids])).rows;
 for(const row of rows)if(R.byId(row.equipped_pet_id))result.set(row.character_id,row.equipped_pet_id);
 return result;
}

async function ownership(client:PoolClient,id:string){
 const rows=(await client.query('SELECT pet_id,source FROM mare_game.character_pets WHERE character_id=$1',[id])).rows;
 const owned=new Map<string,PetSnapshot['entries'][number]['source']>(rows.map(row=>[row.pet_id,row.source]));
 const vip=(await client.query(`SELECT e.origin FROM mare_game.characters ch JOIN mare_game.account_pet_entitlement_sources e ON e.account_id=ch.account_id
  WHERE ch.id=$1 AND NOT EXISTS(SELECT 1 FROM mare_game.account_pet_entitlement_revocations r WHERE r.account_id=e.account_id AND r.source_key=e.source_key)
  ORDER BY e.origin='vip_purchase' DESC LIMIT 1`,[id])).rows[0];
 if(vip)owned.set('chouchou',vip.origin==='verified_history'?'admin':'vip_purchase');
 return owned;
}

export async function readPetContext(client:PoolClient,id:string,battle:any){
 const row=(await client.query(`SELECT
  EXISTS(SELECT 1 FROM mare_game.coliseu_matches WHERE challenger_id=$1 AND active_until>statement_timestamp()) coliseu,
  EXISTS(SELECT 1 FROM mare_game.god_valley_members m JOIN mare_game.god_valley_events e ON e.id=m.event_id
   WHERE m.character_id=$1 AND m.left_at IS NULL AND e.state->>'phase'='active') valley,
  EXISTS(SELECT 1 FROM mare_game.kingdom_war_editions e WHERE e.state->>'phase'<>'finished'
   AND e.state->'players'->$1::text->>'state'='fighting') war`,[id])).rows[0];
 const pvp=!!(row.coliseu||row.valley||row.war||battle?.duelInstanceId||battle?.godValleyInstanceId||battle?.combatMode==='pvp');
 let inCombat=pvp;
 if(battle){try{assertPointResetIdle(battle);}catch{inCombat=true;}}
 if(battle?.chroniclesInstanceId||battle?.crewExpeditionInstanceId)inCombat=true;
 return {mode:pvp?'pvp' as const:'pve' as const,inCombat};
}

async function objectiveProgress(client:PoolClient,id:string,state:CharacterState,inputs?:Inputs,bountyValue?:number|null){
 const current=inputs??(await readCombatInputs(client,[id])).get(id);
 const identity=(await client.query('SELECT class_id,faction_id FROM mare_game.characters WHERE id=$1',[id])).rows[0];
 const tier=(await readHierarchyTiers(client,[id])).get(id)??1;
 let attributes={};
 if(current?.inventory){
  // Exact same permanent inputs as power.ts: no runtime, active Haki, pet or previews.
  const fighter=deriveOriginalFighter(identity.class_id,identity.faction_id,state,current.attributes.allocated,current.inventory,current.talents?.build,
   undefined,undefined,current.fruits,undefined,false,0,{},tier);
  if(fighter.rulesetId==='original-character-v1')attributes=fighter.stats.attributes;
 }
 const primary=R.primaryAttribute(identity.class_id,attributes),power=await permanentCharacterPower(client,id,state);
 let bounty=bountyValue;
 if(bounty===undefined){
  const prison=await readPrison(client,id),battle=await readBattle(client,id),haki=battle?hakiView(battle):null;
  const profilePower=current?.permanentPower()??power;
  const achievements=await readAchievements(client,id,state,{power:profilePower,prison,haki,fruits:current?.fruits??null});
  bounty=await readBounty(client,state,{power:profilePower,factionId:identity.faction_id,crewAvailable:!!current?.crewAvailable,hierarchy:{tier},prison,haki,achievements});
 }
 const crew=(await client.query('SELECT g.xp FROM mare_game.crew_members m JOIN mare_game.crews g ON g.id=m.crew_id WHERE m.character_id=$1 AND g.dissolved_at IS NULL',[id])).rows[0];
 return {level:state.level,power,attribute:primary.value,attributeLabel:primary.label,bounty:Number(bounty??0),crewLevel:crew?crewLevel(Number(crew.xp)).level:0};
}

async function fragmentStock(client:PoolClient,id:string,stock:Awaited<ReturnType<typeof readOriginalInventory>>){
 const defs=getGameCatalog().items,items=stock?.inventory??[];
 const reserved=items.some(item=>defs[item.def]?.kind==='pet-fragment')?await reservedInventoryItems(client,id):new Set<string>();
 return (petId:string)=>{
  const pet=R.byId(petId),matching=items.filter(item=>defs[item.def]?.kind==='pet-fragment'&&item.petSpecies===petId&&item.materialId===pet?.fragmentId&&item.binding==='character'&&item.boundToCharacter===id);
  const eligible=matching.filter(item=>!item.locked&&!reserved.has(item.id));
  return {total:matching.reduce((n,item)=>n+inventoryBatch.quantity(item),0),usable:eligible.reduce((n,item)=>n+inventoryBatch.quantity(item),0),eligible};
 };
}

export async function readPets(client:PoolClient,id:string,state?:CharacterState,sources:{inputs?:Inputs|undefined;bounty?:number|null;battle?:any}={}):Promise<PetSnapshot|null>{
 if(!await petsAvailable(client))return null;
 const currentState=state??await readCharacterState(client,id),battle=sources.battle===undefined?await readBattle(client,id):sources.battle;
 const context=await readPetContext(client,id,battle),owned=await ownership(client,id),equippedId=(await readEquippedPets(client,[id])).get(id)??null;
 const progress=await objectiveProgress(client,id,currentState,sources.inputs,sources.bounty);
 const stock=sources.inputs?.inventory??await readOriginalInventory(client,id),fragments=await fragmentStock(client,id,stock);
 const entries=R.catalog.map((pet:any)=>{
  const unlocked=owned.has(pet.id),source=owned.get(pet.id)??null;
  if(pet.unlock.kind==='objectives'){
   const goals=R.evaluateObjectives(pet.id,progress);return {id:pet.id,unlocked,source,eligible:!unlocked&&goals.eligible,requirements:goals.requirements};
  }
  if(pet.unlock.kind==='fragments'){
   const f=fragments(pet.id);return {id:pet.id,unlocked,source,eligible:!unlocked&&f.usable>=R.fragmentCount,fragments:{total:f.total,usable:f.usable,required:R.fragmentCount}};
  }
  return {id:pet.id,unlocked,source,eligible:false};
 });
 const rewardOnly=equippedId==='chouchou'||equippedId==='den_den_mushi';
 return petSnapshotSchema.parse({equippedId,passiveActive:!!equippedId&&(context.mode==='pve'||equippedId==='onimaru')&&(!rewardOnly||isArchipelagoHunt(battle)),...context,entries});
}

async function bump(client:PoolClient,id:string){
 if(!(await client.query('UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=$1 AND state_version<9007199254740991',[id])).rowCount)
  throw new AuthFault(503,'state_version_exhausted');
}

/** Runs inside the existing authenticated command transaction and locks. */
export async function mutatePet(client:PoolClient,id:string,input:PetCommand,state:CharacterState){
 if(!await petsAvailable(client))throw new AuthFault(503,'pet_state_unavailable');
 const owned=await ownership(client,id),petId=input.action==='pet.unequip'?null:input.payload.petId;
 if(input.action==='pet.unlock'){
  if(owned.has(petId!))return;
  const pet=R.byId(petId);if(!pet)throw new AuthFault(409,'pet_unknown');
  let evidence:unknown;
  if(pet.unlock.kind==='vip_purchase')throw new AuthFault(409,'pet_vip_purchase_required');
  if(pet.unlock.kind==='objectives'){
   const progress=await objectiveProgress(client,id,state),goals=R.evaluateObjectives(petId,progress);
   if(!goals.eligible)throw new AuthFault(409,'pet_requirements_unmet');
   evidence={progress,requirements:pet.requirements};
  }else{
   const stock=await readOriginalInventory(client,id);if(!stock)throw new AuthFault(409,'original_inventory_required');
   const fragments=(await fragmentStock(client,id,stock))(petId!);
   if(fragments.usable<R.fragmentCount)throw new AuthFault(409,'pet_fragments_insufficient');
   const before=structuredClone(stock),consumed:{itemId:string;quantity:number}[]=[];let remaining=R.fragmentCount;
   for(const item of fragments.eligible){
    const count=Math.min(remaining,inventoryBatch.quantity(item)),next=inventoryBatch.consume(stock.inventory,item.id,count);
    if(!next)throw new AuthFault(409,'pet_fragments_insufficient');
    stock.inventory=next;consumed.push({itemId:item.id,quantity:count});remaining-=count;if(!remaining)break;
   }
   if(remaining)throw new AuthFault(409,'pet_fragments_insufficient');
   await writeInventory(client,id,stock);evidence={fragmentId:pet.fragmentId,quantity:R.fragmentCount,consumed};
   await event(client,id,input.requestId,state.version,'pet.unlock',before,stock,BigInt(state.gold),0n,{petId,...evidence as object});
  }
  await client.query('INSERT INTO mare_game.character_pets(character_id,pet_id,source,request_id,version_before,evidence) VALUES($1,$2,$3,$4,$5,$6::jsonb)',
   [id,petId,pet.unlock.kind,input.requestId,state.version,JSON.stringify(evidence)]);
  await bump(client,id);return;
 }
 if(petId&&!owned.has(petId))throw new AuthFault(409,'pet_not_unlocked');
 const previous=(await readEquippedPets(client,[id])).get(id)??null;
 if(previous===petId)return;
 const battle=await readBattle(client,id),context=await readPetContext(client,id,battle);
 if(context.inCombat)throw new AuthFault(409,'equipment_during_combat');
 // Old pilot combat is still fenced for historical characters without the world simulation.
 if((await client.query("SELECT 1 FROM mare_game.combat_encounters WHERE character_id=$1 AND phase='active' LIMIT 1",[id])).rowCount)
  throw new AuthFault(409,'equipment_during_combat');
 await client.query('INSERT INTO mare_game.character_pet_state(character_id,equipped_pet_id) VALUES($1,$2) ON CONFLICT(character_id) DO UPDATE SET equipped_pet_id=EXCLUDED.equipped_pet_id,updated_at=statement_timestamp()',[id,petId]);
 if(battle||previous==='gonbe'||petId==='gonbe'){
  const fighter=await readFighter(client,id,state);
  if(fighter.rulesetId==='original-character-v1'){
   if(battle){
    const preserved=R.clampResources({hp:battle.hp,energy:battle.energy},fighter.stats);
    battle.hp=preserved.hp;battle.energy=preserved.energy;await storeBattle(client,id,battle);
   }
   if(previous==='gonbe'||petId==='gonbe'){
    // Sample elapsed motion using its old speed before rebasing the remaining
    // route. Preserve the same control expiry; changing a pet never extends it.
    const world=await readWorld(client,id);
    if(world)await storeWorld(client,id,{...world,speed:fighter.stats.moveSpeed,motionUntil:world.path.length?world.motionUntil:world.serverNow});
   }
  }
 }
 await client.query('INSERT INTO mare_game.character_pet_equipment_events(character_id,request_id,version_before,previous_pet_id,equipped_pet_id) VALUES($1,$2,$3,$4,$5)',[id,input.requestId,state.version,previous,petId]);
 await bump(client,id);
}

export async function recordVipPetPurchase(client:PoolClient,id:string,requestId:string,product:'vip-7d'|'vip-30d'){
 if(!await petsAvailable(client))throw new AuthFault(503,'pet_state_unavailable');
 await client.query('SELECT mare_game.record_pet_vip_purchase($1,$2,$3)',[id,requestId,product]);
}

type HistoryEvidence={accountId:string;sourceKey:string;product:'vip-7d'|'vip-30d';evidence:string;operator:string};
type RevocationEvidence={accountId:string;sourceKey:string;reason:string;operator:string};
async function administrativeAccount(client:PoolClient,input:{accountId:string;sourceKey:string;operator:string},detail:string){
 if(!/^[0-9a-f-]{36}$/i.test(input.accountId)||!input.sourceKey?.trim()||input.sourceKey.length>200||!input.operator?.trim()||input.operator.length>120||!detail?.trim()||detail.length>2000)
  throw new AuthFault(400,'pet_vip_evidence_invalid');
 const role=(await client.query("SELECT has_schema_privilege(current_user,'mare_game','CREATE') allowed")).rows[0];
 if(!role?.allowed)throw new AuthFault(403,'pet_admin_required');
 // Same account row lock used by ordinary authenticated purchases. Caller commits
 // the evidence, entitlement and account character version changes together.
 if(!(await client.query('SELECT id FROM mare_game.accounts WHERE id=$1 FOR UPDATE',[input.accountId])).rowCount)throw new AuthFault(404,'account_not_found');
}
async function invalidateAccountPetViews(client:PoolClient,accountId:string){
 const exhausted=(await client.query('SELECT 1 FROM mare_game.characters WHERE account_id=$1 AND state_version>=9007199254740991',[accountId])).rowCount;
 if(exhausted)throw new AuthFault(503,'state_version_exhausted');
 await client.query('UPDATE mare_game.characters SET state_version=state_version+1 WHERE account_id=$1',[accountId]);
}
/** Offline administrative entry point only. No HTTP/character command invokes it.
 * A human verified receipt/reference is mandatory; active VIP and generic shop
 * commands are deliberately insufficient proof. Never pass payment credentials. */
export async function recognizeVerifiedVipPurchase(client:PoolClient,input:HistoryEvidence){
 await administrativeAccount(client,input,input.evidence);
 if(input.product!=='vip-7d'&&input.product!=='vip-30d')throw new AuthFault(400,'pet_vip_evidence_invalid');
 const previous=(await client.query('SELECT account_id,product_id,origin,evidence FROM mare_game.account_pet_entitlement_sources WHERE source_key=$1',[input.sourceKey])).rows[0];
 if(previous){
  if(previous.account_id!==input.accountId||previous.product_id!==input.product||previous.origin!=='verified_history'||previous.evidence!==input.evidence)throw new AuthFault(409,'pet_vip_evidence_conflict');
  return false;
 }
 await client.query(`INSERT INTO mare_game.account_pet_entitlement_sources(account_id,source_key,product_id,origin,evidence,created_by)
  VALUES($1,$2,$3,'verified_history',$4,$5)`,[input.accountId,input.sourceKey,input.product,input.evidence,input.operator]);
 await invalidateAccountPetViews(client,input.accountId);return true;
}
export async function revokeVerifiedVipPurchase(client:PoolClient,input:RevocationEvidence){
 await administrativeAccount(client,input,input.reason);
 if(!(await client.query('SELECT 1 FROM mare_game.account_pet_entitlement_sources WHERE account_id=$1 AND source_key=$2',[input.accountId,input.sourceKey])).rowCount)
  throw new AuthFault(404,'pet_vip_source_not_found');
 const inserted=await client.query(`INSERT INTO mare_game.account_pet_entitlement_revocations(account_id,source_key,reason,created_by)
  VALUES($1,$2,$3,$4) ON CONFLICT(account_id,source_key) DO NOTHING`,[input.accountId,input.sourceKey,input.reason,input.operator]);
 if(!inserted.rowCount)return false;
 // Any other valid purchase preserves the entitlement and equipped appearance.
 await client.query(`UPDATE mare_game.character_pet_state s SET equipped_pet_id=NULL,updated_at=statement_timestamp()
  FROM mare_game.characters ch WHERE ch.id=s.character_id AND ch.account_id=$1 AND s.equipped_pet_id='chouchou'
  AND NOT EXISTS(SELECT 1 FROM mare_game.account_pet_entitlement_sources e WHERE e.account_id=$1
   AND NOT EXISTS(SELECT 1 FROM mare_game.account_pet_entitlement_revocations r WHERE r.account_id=e.account_id AND r.source_key=e.source_key))`,[input.accountId]);
 await invalidateAccountPetViews(client,input.accountId);return true;
}
