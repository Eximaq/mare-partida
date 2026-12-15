import {createRequire} from 'node:module';
import {randomInt,randomUUID} from 'node:crypto';
import type {PoolClient} from 'pg';
import {appearanceSchema,preferencesSchema,characterCreateSchema,type CharacterCommand,type CharacterState} from '@mare/shared';
import {AuthFault} from '../auth/errors.js';
import {readWorld} from './world.js';
import {readBattle,storeBattle} from './battle.js';
import {readTalents,storedTalents} from './talents.js';
import {readFighter} from './fighter.js';
import {inventoryBatch,readOriginalInventory,writeInventory} from '../gameplay/inventory.js';
import {getGameCatalog} from '../gameplay/catalog.js';
import {readDisplayTitles} from './display-titles.js';
import {cosmeticCollection} from './cosmetics.js';
import {characterNameKey,reserveCharacterName} from './character-names.js';
import {characterRenameCost,spendKairoseki} from './kairoseki.js';
const require=createRequire(import.meta.url),A=require('../../../../character-appearance.js'),T=require('../../../../talent-system.js'),engine=require('../../../../world-battle.cjs'),forge=require('../../../../forge-system.js');
const preferences={hideItems:false,hideHeadgear:false,healThreshold:.7};
async function available(client:PoolClient){return !!(await client.query("SELECT to_regclass('mare_game.character_profile') present")).rows[0].present;}
export async function initializeProfile(client:PoolClient,id:string,appearance?:unknown){
 if(appearance!==undefined&&!A.canSaveAppearance(appearanceSchema.parse(appearance)))throw new AuthFault(400,'appearance_temporarily_unavailable');
 if(!await available(client))return;
 await client.query(`INSERT INTO mare_game.character_profile(character_id,appearance,preferences,starter_classes) SELECT id,$2,$3,ARRAY[class_id] FROM mare_game.characters WHERE id=$1 ON CONFLICT DO NOTHING`,[id,JSON.stringify(appearanceSchema.parse(appearance??A.defaults)),JSON.stringify(preferences)]);
}
async function raw(client:PoolClient,id:string){
 await initializeProfile(client,id);
 return (await client.query('SELECT appearance,preferences,class_builds,starter_classes FROM mare_game.character_profile WHERE character_id=$1',[id])).rows[0];
}
export async function readProfile(client:PoolClient,id:string){
 if(!await available(client))return null;
 await initializeProfile(client,id);
 const row=(await client.query(`SELECT p.appearance,p.preferences,to_jsonb(p)->'cosmetics' cosmetics,c.name,c.class_id,c.faction_id,c.created_at
   FROM mare_game.character_profile p JOIN mare_game.characters c ON c.id=p.character_id WHERE p.character_id=$1`,[id])).rows[0];
 const titles=(await readDisplayTitles(client,[id])).get(id);
 return {profile:{titles,rulesetId:'original-profile-v1',appearance:appearanceSchema.parse(row.appearance),preferences:preferencesSchema.parse(row.preferences),identity:{name:row.name,classId:row.class_id,factionId:row.faction_id},createdAt:row.created_at.toISOString()},cosmetics:cosmeticCollection(row.cosmetics)};
}
export async function mutateProfile(client:PoolClient,id:string,input:CharacterCommand,state:CharacterState){
 if(!['profile.appearance','profile.preferences','profile.change-class','profile.change-faction','profile.rename'].includes(input.action))throw new AuthFault(400,'invalid_request');
 if(!await available(client))throw new AuthFault(503,'profile_unavailable');
 if(state.version>=Number.MAX_SAFE_INTEGER)throw new AuthFault(503,'state_version_exhausted');
 const before=await raw(client,id),after=structuredClone(before),audit:any={before:{...before},after:{}};
 if(input.action==='profile.rename'){
  const parsed=characterCreateSchema.shape.name.safeParse(input.payload.name);
  if(!parsed.success)throw new AuthFault(400,'invalid_request');
  const name=parsed.data,identity=(await client.query('SELECT name,class_id,faction_id FROM mare_game.characters WHERE id=$1',[id])).rows[0];
  if(characterNameKey(name)===characterNameKey(identity.name))throw new AuthFault(409,'profile_identity_unchanged');
  await reserveCharacterName(client,name,id);
  await spendKairoseki(client,id,characterRenameCost);
  await client.query('UPDATE mare_game.characters SET name=$2 WHERE id=$1',[id,name]);
  audit.before.identity=identity;audit.after.identity={...identity,name};
  audit.after.kairosekiSpent=characterRenameCost;
 }
 if(input.action==='profile.preferences')after.preferences=preferencesSchema.parse({...before.preferences,...input.payload});
 if(input.action==='profile.appearance'){
  const appearance=appearanceSchema.parse(input.payload.appearance);
  if(!A.canSaveAppearance(appearance,before.appearance)||input.action==='profile.appearance'&&A.lockedGender(before.appearance.gender))
   throw new AuthFault(400,'appearance_temporarily_unavailable');
  const world=await readWorld(client,id);
  if(!world||world.mapId!=='lobby'||world.area!==null)throw new AuthFault(409,'profile_port_only');
  {
   const wallet=await client.query("SELECT w.vip_until>clock_timestamp() AS active FROM mare_game.characters c JOIN mare_game.account_kairoseki w ON w.account_id=c.account_id WHERE c.id=$1",[id]);
   if(wallet.rows[0]?.active!==true)throw new AuthFault(403,'profile_vip_required');
  }
  after.appearance=appearance;
 }
 if(input.action==='profile.change-class'||input.action==='profile.change-faction'){
  const identity=(await client.query('SELECT name,class_id,faction_id FROM mare_game.characters WHERE id=$1',[id])).rows[0];
  const classId=input.action==='profile.change-class'?input.payload.classId:identity.class_id;
  const factionId=input.action==='profile.change-faction'?input.payload.factionId:identity.faction_id;
  if(classId===identity.class_id&&factionId===identity.faction_id)throw new AuthFault(409,'profile_identity_unchanged');
  const world=await readWorld(client,id);
  if(!world||world.mapId!=='lobby'||world.area!==null)throw new AuthFault(409,'profile_port_only');
  const b=await readBattle(client,id);
  if(!b)throw new AuthFault(409,'battle_not_started');
  if(b.auto||b.pending||b.skillJob||b.fruit?.job||b.partyInstanceId||b.weeklyBossInstanceId||b.mobs.some((m:any)=>m.alive&&m.engaged))throw new AuthFault(409,'equipment_during_combat');
  const inventory=await readOriginalInventory(client,id);
  if(!inventory)throw new AuthFault(409,'original_inventory_required');
  const defs=getGameCatalog().items,next=structuredClone(inventory);
  const token=next.inventory.find(i=>i.id===input.payload.itemId);
  if(!token||token.locked||defs[token.def]?.id!==(input.action==='profile.change-class'?'change-class':'change-faction')||
      token.boundToCharacter&&token.boundToCharacter!==id)throw new AuthFault(409,'item_protected');
  next.inventory=inventoryBatch.consume(next.inventory,token.id);
  audit.before.identity=identity;audit.after.identity={...identity,class_id:classId,faction_id:factionId};
  if(identity.class_id!==classId){
   const talents=await readTalents(client,id,state);if(!talents||talents.revision>=Number.MAX_SAFE_INTEGER)throw new AuthFault(503,'talents_unavailable');
   after.class_builds[identity.class_id]=storedTalents(talents);
   const build=after.class_builds[classId]??T.empty();
   if(T.validate(classId,build,talents.earned,build)||T.validate(classId,build.pvp??T.empty(),talents.earned,build.pvp??T.empty()))throw new AuthFault(503,'talent_build_invalid');
   audit.before.activeBuild=storedTalents(talents);audit.after.activeBuild=build;
   await client.query('INSERT INTO mare_game.character_talents(character_id,build,revision) VALUES($1,$2,$3) ON CONFLICT(character_id) DO UPDATE SET build=EXCLUDED.build,revision=EXCLUDED.revision',[id,JSON.stringify(build),talents.revision+1]);
   const found=next.inventory.findIndex(i=>defs[i.def]?.slot==='weapon'&&defs[i.def]?.type===classId);
   let weapon=found<0?null:next.inventory.splice(found,1)[0]!;
   if(!after.starter_classes.includes(classId)){
    after.starter_classes.push(classId);
    if(!weapon){const def=({sword:0,brawler:2,gunner:4,rogue:12,cyborg:14,strategist:16,healer:31} as Record<string,number>)[classId]!;
     weapon=forge.generateItem({id:randomUUID(),def,level:1,plus:0,rarity:'common',locked:false,obtainedAt:Date.now(),origin:'Equipamento inicial da classe'},defs,()=>randomInt(0,0x100000000)/0x100000000);}
   }
   for(const slot of Object.keys(next.equipment) as (keyof typeof next.equipment)[]){
    const item=next.equipment[slot];if(!item)continue;
    const def=defs[item.def];
    if(slot!=='weapon'&&(!def?.requiredClass||def.requiredClass===classId))continue;
    if(next.inventory.length>=getGameCatalog().capacity)throw new AuthFault(409,'inventory_full');
    next.inventory.push(item);next.equipment[slot]=null;
   }
   next.equipment.weapon=weapon;
  }
  audit.before.inventory=inventory;audit.after.inventory=next;
  await writeInventory(client,id,next);
  await client.query('UPDATE mare_game.characters SET class_id=$2,faction_id=$3 WHERE id=$1',[id,classId,factionId]);
  // Preserve absolute cooldowns and current health/energy; editing is not a heal.
  engine.cancel(b);engine.resetHaki(b);b.talents=null;await storeBattle(client,id,b);
  const fighter=await readFighter(client,id,state);b.hp=Math.min(b.hp,fighter.maxHp);if(fighter.rulesetId==='original-character-v1')b.energy=Math.min(b.energy,fighter.stats.maxEnergy);await storeBattle(client,id,b);
 }
 audit.after={...after,...audit.after};
 await client.query('INSERT INTO mare_game.profile_events(character_id,request_id,action,version_before,before_state,after_state) VALUES($1,$2,$3,$4,$5,$6)',[id,input.requestId,input.action,state.version,JSON.stringify(audit.before),JSON.stringify(audit.after)]);
 await client.query('UPDATE mare_game.character_profile SET appearance=$2,preferences=$3,class_builds=$4,starter_classes=$5 WHERE character_id=$1',[id,JSON.stringify(after.appearance),JSON.stringify(after.preferences),JSON.stringify(after.class_builds),after.starter_classes]);
 await client.query('UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=$1',[id]);
}
