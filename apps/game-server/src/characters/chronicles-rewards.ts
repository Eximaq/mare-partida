import {weights,settleWeight} from './encounter-weight.js';
import {randomInt,randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import type {PoolClient} from 'pg';
import type {OriginalItemInstance} from '@mare/shared';
import {AuthFault} from '../auth/errors.js';
import {digest} from '../auth/vault.js';
import {getGameCatalog} from '../gameplay/catalog.js';
import {xpNeeded} from '../gameplay/character.js';
import {compactInventoryStacks,event,readOriginalInventory,writeInventory} from '../gameplay/inventory.js';
import {advanceLevel} from './progression.js';
import {readCharacterState} from './state.js';
import {sendOfficialMail} from './mail.js';
import {chroniclesRoster,storeChroniclesRoom} from './chronicles-store.js';
const require=createRequire(import.meta.url),R=require('../../../../chronicles-rules.cjs');
const secureRandom=()=>randomInt(0,0x100000000)/0x100000000;
const limit=9223372036854775807n;
type Drop={defIndex:number;name:string;qty:number;mailbox:boolean};
function roll(random:()=>number){const value=random();if(!Number.isFinite(value)||value<0||value>=1)throw new RangeError('Invalid Chronicles RNG');return value;}

import {bossMaterial} from './boss-material.js';
/** Caller holds the encounter and participant locks in the same transaction as combat.
 * Reward receipts (including misses) and item/mail/currency mutations commit together. */
export async function completeChroniclesEncounter(c:PoolClient,row:any,room:any,status:'won'|'lost'|'abandoned',at:Date,random=secureRandom){
 if(row.status!=='active')return;
 const members=await chroniclesRoster(c,row.id),guardian=R.byId[row.guardian_id];
 if(!guardian)throw new AuthFault(503,'chronicles_guardian_unavailable');
 const fixed=R.rewards(row.guardian_id,xpNeeded),defs=getGameCatalog().items;
 const materialDef=defs.findIndex(d=>d.kind==='guardian-material'&&d.guardianId===row.guardian_id);
 const fragmentDef=defs.findIndex(d=>d.kind==='weapon-fragment'&&d.materialId==='legendary_weapon_fragment');
 if(materialDef<0||fragmentDef<0)throw new AuthFault(503,'chronicles_catalog_unavailable');
 const points=weights(room.contributions??{});
 for(const member of members){
  if(member.result)continue;
  const contribution=room.contributions?.[member.character_id];
  const eligible=status==='won'&&!!member.consumed_at&&!member.departed_at&&member.connected&&
   R.eligibleContribution(contribution);
  const result:{eligible:boolean;xp:string;berry:string;drops:Drop[];reason?:string}={eligible,xp:'0',berry:'0',drops:[]};
  if(eligible){
   await bossMaterial(c,member.character_id,row.id);
   const id=member.character_id,requestId=randomUUID(),state=await readCharacterState(c,id);
   const before=await readOriginalInventory(c,id);if(!before)throw new AuthFault(503,'original_inventory_required');
   const after=structuredClone(before),attachments:OriginalItemInstance[]=[];
   // Each admitted party member spends one stone in the start transaction.
   const award=members.length>1?await settleWeight(c,'chronicles',row.id,id,points(id,1),random):null;
   const material=award?Math.min(3,Math.ceil(award.left/175)):Number(roll(random)<R.policy.materialDropChance);
   const fragment=award?award.rare==='weapon':roll(random)<R.policy.weaponFragmentDropChance;
   const make=(def:number,extra:Partial<OriginalItemInstance>):OriginalItemInstance=>({id:randomUUID(),def,level:1,plus:0,locked:false,
    rarity:'legendary',obtainedAt:at.getTime(),origin:'Crônicas do Século Perdido · '+guardian.name,...extra});
   for(const item of [...(material?[make(materialDef,{qty:material})]:[]),...(fragment?[make(fragmentDef,{quantity:1,materialId:'legendary_weapon_fragment'})]:[])]){
    const packed=await compactInventoryStacks(c,id,[...after.inventory,item]);
    const mailbox=packed.length>getGameCatalog().capacity;
    if(mailbox)attachments.push(item);else after.inventory=packed;
    result.drops.push({defIndex:item.def,name:defs[item.def]!.name,qty:item.qty??1,mailbox});
   }
   const xp=BigInt(fixed.xp),berry=BigInt(fixed.berry);
   if(BigInt(state.experience)+xp>limit||BigInt(state.gold)+berry>limit)throw new AuthFault(409,'progression_limit');
   result.xp=xp.toString();result.berry=berry.toString();
   if(attachments.length)await sendOfficialMail(c,id,{source:'event',sourceId:row.id,rewardId:'chronicles-victory',
    title:'Crônicas do Século Perdido · '+guardian.name,
    message:'Sua mochila estava cheia. As recompensas individuais da vitória aguardam no Correio.',makeAttachments:()=>attachments});
   await writeInventory(c,id,after);
   await c.query('UPDATE mare_game.character_progression SET experience=experience+$2,gold=gold+$3 WHERE character_id=$1',[id,xp.toString(),berry.toString()]);
   await event(c,id,requestId,state.version,'chronicles.victory',before,after,BigInt(state.gold),berry,{encounterId:row.id,guardianId:row.guardian_id,...result});
   await advanceLevel(c,id,requestId,state);
   await c.query('UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=$1',[id]);
   const afterState=await readCharacterState(c,id);
   await c.query('INSERT INTO mare_game.character_commands(character_id,request_id,request_hash,result) VALUES($1,$2,$3,$4::jsonb)',
    [id,requestId,digest('server-chronicles:'+row.id),JSON.stringify({requestId,action:'battle.reward',state:afterState})]);
   await c.query('UPDATE mare_game.chronicles_members SET rewarded_at=$3,reward_request_id=$4,result=$5::jsonb WHERE encounter_id=$1 AND character_id=$2 AND rewarded_at IS NULL',
    [row.id,id,at,requestId,JSON.stringify(result)]);
  }else{
   result.reason=status!=='won'?status:member.departed_at?'left':!member.connected?'absent':'no_participation';
   await c.query('UPDATE mare_game.chronicles_members SET result=$3::jsonb WHERE encounter_id=$1 AND character_id=$2 AND result IS NULL',[row.id,member.character_id,JSON.stringify(result)]);
  }
 }
 room.status=status;room.endedAt=at.getTime();room.durationMs=Math.max(0,at.getTime()-new Date(row.started_at).getTime());
 await storeChroniclesRoom(c,room);
 await c.query('UPDATE mare_game.chronicles_encounters SET status=$2,ended_at=$3,tick_at=$3 WHERE id=$1 AND status=\'active\'',[row.id,status,at]);
}
