import {territoryBenefits,type TerritoryBenefits} from './kingdom-war-benefits.js';
import type {PoolClient} from 'pg';
import {createRequire} from 'node:module';
import {characterStateSchema,appearanceSchema,preferencesSchema,type OriginalInventory} from '@mare/shared';
import {AuthFault} from '../auth/errors.js';
import {attributeView,hasAttributeResets} from './attributes.js';
import {talentView} from './talents.js';
import {fruitView,fruitCompendiumTiersAvailable} from './fruits.js';
import {fruitAwakeningAvailable,fruitAwakeningView} from './fruit-awakening.js';
import {hakiView} from './haki.js';
import {readProfile} from './profile.js';
import {equippedCosmetics,type CosmeticEquipment} from './cosmetics.js';
import {originalInventoryView} from '../gameplay/inventory.js';
import {deriveOriginalFighter} from '../gameplay/character.js';
import {noCrewBenefits,readCrewBenefitsForCharacters,type CrewBenefits} from './crew-benefits.js';
const runtime=createRequire(import.meta.url)('../../../../talent-runtime.cjs');
/** Current-schema, server-internal inputs. Caller must hold the existing character/
 * Party authorization locks. No cache survives this call, transaction or tick.
 * Batch size is bounded by the four-member roster, never supplied by a route. */
export async function readCombatInputs(c:PoolClient,ids:readonly string[],includeCosmetics=false){
 return loadCombatInputs(c,ids,true,includeCosmetics);
}

/** Authorized presentation snapshot: never initializes or repairs persisted data.
 * Shared arenas use bounded reads larger than the four-member simulation batch;
 * every result still belongs to the caller's existing read-only transaction. */
export async function readCombatProjectionInputs(c:PoolClient,ids:readonly string[],includeCosmetics=false){
 return loadCombatInputs(c,ids,false,includeCosmetics,32);
}

/** Read-only inputs for a single target already authorized by the Social projection. */
export async function readPublicProfileInputs(c:PoolClient,id:string){
 return (await loadCombatInputs(c,[id],false,true)).get(id);
}
/** Bounded, read-only real-player snapshots selected by an authorized server
 * matchmaking query. Reuses the arena projection limit and transaction-local
 * query plan; never lazily creates a defender's profile. */
export async function readPublicProfileInputsBatch(c:PoolClient,ids:readonly string[]){
 return readCombatProjectionInputs(c,ids,true);
}

async function loadCombatInputs(c:PoolClient,ids:readonly string[],initializeProfile:boolean,includeCosmetics:boolean,maxBatchSize=4){
 const unique=[...new Set(ids)];if(unique.length>maxBatchSize)throw new RangeError('combat_batch_too_large');
 const result=new Map<string,CombatInputs>();if(!unique.length)return result;
 // These bounded presentation reads finish faster than PostgreSQL can compile
 // their many joins when stale estimates enable JIT. Keep that cost out of the
 // current snapshot only; COMMIT/ROLLBACK restores the pool connection setting.
 if(!initializeProfile&&unique.length>4)await c.query('SET LOCAL jit=off');
 const hasResets=await hasAttributeResets(c),hasAwakening=await fruitAwakeningAvailable(c),hasCompendiumTiers=await fruitCompendiumTiersAvailable(c);
 const rows=(await c.query(`SELECT ch.id,ch.class_id,ch.faction_id,ch.state_version::float8 version,
 to_regclass('mare_game.kingdom_war_grants') IS NOT NULL territory_available,
 to_regclass('mare_game.character_professions') IS NOT NULL crew_benefits_available,
 to_regclass('mare_game.social_friend_requests') IS NOT NULL AND to_regclass('mare_game.social_mail') IS NOT NULL AND to_regclass('mare_game.social_trades') IS NOT NULL social_available,
 to_regprocedure('mare_game.market_command(uuid,jsonb,integer,integer,integer)') IS NOT NULL market_available,
 (SELECT simulation->'haki' FROM mare_game.character_battles WHERE character_id=ch.id) haki_state,
 p.level,p.experience::text,p.gold::text,coalesce(h.tier,1) hierarchy_tier,s.entries AS swords,to_jsonb(i) inventory,t.build,t.revision,coalesce(a.budget,0) legacy_budget,pr.appearance,pr.preferences,
 ${includeCosmetics?"to_jsonb(pr)->'cosmetics'->'equipped' cosmetics,":''}
 (SELECT jsonb_build_object('strength',coalesce(sum(strength),0),'dexterity',coalesce(sum(dexterity),0),
 'vitality',coalesce(sum(vitality),0),'intelligence',coalesce(sum(intelligence),0),'spirit',coalesce(sum(spirit),0))
 FROM mare_game.character_attribute_ledger WHERE character_id=ch.id${hasResets?' AND version_before>COALESCE(ar.version_before,-1)':''}) allocated,
 ${hasResets?'COALESCE(':''}(SELECT request_id FROM mare_game.character_attribute_ledger WHERE character_id=ch.id${hasResets?' AND version_before>COALESCE(ar.version_before,-1)':''} ORDER BY version_before DESC LIMIT 1)${hasResets?',ar.request_id)':''} last_request_id,
 (SELECT coalesce(sum(points),0)::int FROM mare_game.achievement_claims WHERE character_id=ch.id) bonus,
 ARRAY(SELECT fruit_id FROM mare_game.fruit_registrations WHERE character_id=ch.id ORDER BY fruit_id) registered,
 ${hasAwakening?"(SELECT coalesce(jsonb_object_agg(fruit_id,tier),'{}'::jsonb) FROM mare_game.fruit_awakenings WHERE character_id=ch.id)":"'{}'::jsonb"} awakening_tiers,
 ${hasCompendiumTiers?"(SELECT coalesce(jsonb_object_agg(fruit_id,tier),'{}'::jsonb) FROM mare_game.fruit_compendium_tiers WHERE character_id=ch.id)":"'{}'::jsonb"} registered_tiers
 FROM mare_game.characters ch JOIN mare_game.character_progression p ON p.character_id=ch.id
 LEFT JOIN mare_game.character_hierarchy h ON h.character_id=ch.id
 LEFT JOIN mare_game.sword_collections s ON s.character_id=ch.id
 LEFT JOIN mare_game.game_inventory i ON i.character_id=ch.id
 LEFT JOIN mare_game.character_talents t ON t.character_id=ch.id
 LEFT JOIN mare_game.talent_legacy_allowances a ON a.character_id=ch.id
 LEFT JOIN mare_game.character_profile pr ON pr.character_id=ch.id
 ${hasResets?'LEFT JOIN LATERAL (SELECT request_id,version_before FROM mare_game.character_attribute_resets WHERE character_id=ch.id ORDER BY version_before DESC LIMIT 1) ar ON true':''}
 WHERE ch.id=ANY($1::uuid[])`,[unique])).rows;
 const territorial=await territoryBenefits(c,unique,rows[0]?.territory_available===true);
 const benefits=await readCrewBenefitsForCharacters(c,unique,rows[0]?.crew_benefits_available===true);
 for(const row of rows){
  if(!row.preferences&&!initializeProfile)continue;
  const state=characterStateSchema.parse({characterId:row.id,version:row.version,level:row.level,experience:row.experience,gold:row.gold,...(row.swords==null?{}:{swords:row.swords})});
  const attributes=attributeView(row.allocated,row.last_request_id,state),inventory=originalInventoryView(row.inventory,row.id);
  const talents=talentView(row,state,row.bonus),fruits=fruitView(row.registered,fruitAwakeningView(row.awakening_tiers,hasAwakening),row.registered_tiers,hasCompendiumTiers);
  // Preserve lazy initialization only for historical rows without a profile.
  const fallback=row.preferences?null:(await readProfile(c,row.id))?.profile;
  const preferences=preferencesSchema.parse(row.preferences??fallback?.preferences),appearance=appearanceSchema.parse(row.appearance??fallback?.appearance);
  const territory=territorial.get(row.id)??{};
  const crewBenefits=benefits.get(row.id)??noCrewBenefits;
  const permanentPower=(withoutSlot?:keyof OriginalInventory['equipment'])=>{
   if(!inventory)return 0;
   const stock=withoutSlot?{...inventory,equipment:{...inventory.equipment,[withoutSlot]:null}}:inventory;
   const haki=row.haki_state?{state:hakiView({haki:row.haki_state}).state}:undefined;
   const fighter=deriveOriginalFighter(row.class_id,row.faction_id,state,attributes.allocated,stock,talents.build,undefined,haki,fruits,undefined,false,crewBenefits.cook,territory,row.hierarchy_tier);
   return fighter.rulesetId==='original-character-v1'?Math.min(1000000000,Math.max(0,Math.floor(fighter.stats.power))):0;
  };
  const cosmetics=row.cosmetics==null?undefined:equippedCosmetics(row.cosmetics,preferences.hideItems);
  result.set(row.id,{hakiState:row.haki_state??{unlocked:false},state,attributes,inventory,talents,fruits,preferences,appearance,cosmetics,crewAvailable:row.crew_benefits_available===true,socialAvailable:row.social_available===true,marketAvailable:row.market_available===true,crewBenefits,territory,permanentPower,fighter:(battle:any,legacyCadence=false,arena=false)=>{if(!inventory)throw new AuthFault(503,'original_inventory_required');return deriveOriginalFighter(row.class_id,row.faction_id,state,attributes.allocated,inventory,talents.build,battle?runtime.load(battle):undefined,battle?hakiView(battle):undefined,fruits,battle,legacyCadence,crewBenefits.cook,arena?{}:territory,row.hierarchy_tier);}});
 }
 if(initializeProfile&&result.size!==unique.length)throw new AuthFault(503,'character_state_unavailable');return result;
}
type CombatInputs={hakiState:unknown;attributes:ReturnType<typeof attributeView>;fruits:ReturnType<typeof fruitView>;permanentPower:(withoutSlot?:keyof OriginalInventory['equipment'])=>number;state:ReturnType<typeof characterStateSchema.parse>;inventory:ReturnType<typeof originalInventoryView>;talents:ReturnType<typeof talentView>;preferences:ReturnType<typeof preferencesSchema.parse>;appearance:ReturnType<typeof appearanceSchema.parse>;cosmetics:CosmeticEquipment|undefined;crewAvailable:boolean;socialAvailable:boolean;marketAvailable:boolean;crewBenefits:Readonly<CrewBenefits>;territory:TerritoryBenefits;fighter:(battle:any,legacyCadence?:boolean,arena?:boolean)=>ReturnType<typeof deriveOriginalFighter>};
