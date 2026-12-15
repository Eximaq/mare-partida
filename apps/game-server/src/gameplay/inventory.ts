import {tiers,chargeTiers,subtractTiers} from '../characters/potion-tiers.js';
import {territoryBenefits} from '../characters/kingdom-war-benefits.js';
import {recordActivity} from '../characters/contracts.js';
import {takeWelcomeBoost} from '../characters/referral-store.js';
import {sendOfficialMail} from '../characters/mail.js';
import {effectiveXp} from '../characters/contracts.js';
import {rewardBoosts} from '../characters/kairoseki.js';
import {crewMonsterBerry} from '../characters/crew-config.js';
import { createRequire } from "node:module";
import { randomInt, randomUUID, createHash } from "node:crypto";
import type { PoolClient } from "pg";
import {
  originalInventorySchema,
  originalActionSchema,
  WAREHOUSE_CAPACITY,
  type OriginalInventory,
  type OriginalItemInstance,
  type CharacterState,
  type CharacterCommand,
  type TalentBuild,
} from "@mare/shared";
import { getGameCatalog } from "./catalog.js";
import { AuthFault } from "../auth/errors.js";
import {readBattle,storeBattle} from '../characters/battle.js';
import {readFighter} from '../characters/fighter.js';
import {readCharacterCrewBenefits} from '../characters/crew-benefits.js';
import {readCharacterState} from '../characters/state.js';
const require = createRequire(import.meta.url),
  forge = require("../../../../forge-system.js");
const catalog = getGameCatalog(),
  defs = catalog.items;
export const inventoryBatch=require('../../../../inventory-batch.js');
const {potions,potionControls,potionRules,potionCooldownMs,potionRecovery}=require('../../../../item-catalog.js');
const prison=require('../../../../prison-system.js'),rewardItems=require('../../../../reward-items.js');
const lootAutomation=require('../../../../loot-automation.js');
const hash = (v: unknown) =>
  createHash("sha256").update(JSON.stringify(v)).digest("hex");
const random = () => randomInt(0, 0x100000000) / 0x100000000;
const maxGold = 9223372036854775807n;
export const isOriginalAction = (action: string) =>
  originalActionSchema.options.includes(action as any);
export async function awardWorldLoot(client:PoolClient,id:string,requestId:string,state:CharacterState,kills:any[],first?:{area:string;rarity:string;gold:number;level:number;classId:string},potionsUsed=0,passives:{profession?:string|undefined;eligibleKills?:number;tiers?:Parameters<typeof chargeTiers>[2];manaPotionsUsed?:number;xpGrant?:bigint;partyBerryGrant?:bigint;monsterBerryBonus?:number;build?:TalentBuild|undefined;steals?:{spawnId:string;amount:number}[];rng?:()=>number;grant?:OriginalItemInstance|undefined;partyLootOverflow?:boolean;action?:'prison.reward'|'prison.claim'|'dungeon.battle'}={}){
 const roll=passives.rng??(()=>randomInt(0,0x100000000)/0x100000000),random=()=>{const r=roll();if(!Number.isFinite(r)||r<0||r>=1)throw new RangeError('Invalid loot RNG');return r;};
 const before=await readOriginalInventory(client,id);if(!before)throw new AuthFault(409,'original_inventory_required');
 const after=structuredClone(before),identity=(await client.query('SELECT c.class_id,c.faction_id,p.preferences FROM mare_game.characters c LEFT JOIN mare_game.character_profile p ON p.character_id=c.id WHERE c.id=$1',[id])).rows[0];
 const lootSettings=lootAutomation.normalize(identity.preferences?.huntLoot);
 const automateLoot=lootAutomation.active(lootSettings);
 const saleLimit=automateLoot&&lootSettings.action==='sell'&&kills.length
  ?9007199254740991n-BigInt((await client.query("SELECT reserved::text FROM mare_game.market_currency_wallet($1,'berry')",[id])).rows[0].reserved)
  :maxGold;
 const poneglyphDrops:{spawnId:string;def:number;mailbox:boolean}[]=[];
 const automatedLoot:{spawnId:string;itemId:string;def:number;level:number;rarity:string;potential:number;action:'sell'|'dismantle';gold:number;materials:number}[]=[];
 const T=require('../../../../talent-system.js'),U=require('../../../../ultimate-system.js'),g={classId:identity.class_id,talentBuilds:{[identity.class_id]:passives.build||T.empty()}},underworld=U.selected(g)==='underworld',lootMultiplier=underworld?2:1,rareChance=Math.min(.5,(T.bonuses(g).rareChance||0)+(T.keystone(g)==='lightHands'?.2:0));
 const battle=require('../../../../world-battle.cjs'),xpBySpawn=new Map<string,bigint>();
 const boosts=kills.length?await rewardBoosts(client,id):{xp:0,drop:false,vip:false};
 const territory=kills.length?(await territoryBenefits(client,[id])).get(id):undefined;
 const dropMultiplier=(boosts.drop?2:1)*(1+(territory?.drop??0));
 let xp=passives.xpGrant??0n,gold=BigInt(first?.gold??0);
 if(xp<0n)throw new AuthFault(503,'party_xp_invalid');
 const consumed=subtractTiers(potionsUsed,passives.manaPotionsUsed??0,passives.tiers);
 await chargeTiers(client,id,passives.tiers,after);
 // Independent roll, unaffected by loot ownership, VIP or auto-sell.
 const material:{key:'seasoning'|'herb'|'timber';quantity:number}|null=tiers.materialDrop(passives.profession,passives.eligibleKills??0,()=>randomInt(100)/100);
 if(material?.quantity){
  const stock=after.services??={},key=material.key;
  stock[key]=(stock[key]??0)+material.quantity;
  await client.query('UPDATE mare_game.game_inventory SET services=services||$2::jsonb WHERE character_id=$1',[id,{[key]:stock[key]}]);
 }
 potionsUsed=consumed.life;
 if(!Number.isSafeInteger(potionsUsed)||potionsUsed<0||potionsUsed>after.potions)throw new AuthFault(503,'potion_stock_conflict');after.potions-=potionsUsed;
 const manaPotionsUsed=consumed.mana;
 if(!Number.isSafeInteger(manaPotionsUsed)||manaPotionsUsed<0||manaPotionsUsed>(after.manaPotions??0))throw new AuthFault(503,'potion_stock_conflict');
 const make=(def:number,level:number,rarity:string,origin:string)=>forge.generateItem({id:randomUUID(),def,level,rarity,plus:0,locked:false,obtainedAt:Date.now(),origin},defs,random);
 for(const steal of passives.steals??[]){
  if(T.keystone(g)!=='lightHands'||!Number.isInteger(steal.amount)||steal.amount<1||steal.amount>6)throw new AuthFault(503,'invalid_talent_reward');
  await client.query('INSERT INTO mare_game.battle_talent_steals(character_id,spawn_id,total) VALUES($1,$2,$3) ON CONFLICT(character_id,spawn_id) DO UPDATE SET total=mare_game.battle_talent_steals.total+EXCLUDED.total',[id,steal.spawnId,steal.amount]);gold+=BigInt(steal.amount);
 }
 // Reserve the whole batch's ordinary rewards before accepting optional sale proceeds.
 gold+=passives.partyBerryGrant??kills.reduce((total,k)=>total+BigInt(crewMonsterBerry(k.reward.gold,battle.catalog.factions[identity.faction_id].gold,passives.monsterBerryBonus)),0n);
 if(first){
  if(after.inventory.length>=catalog.capacity)throw new AuthFault(409,'inventory_full');
  const def=({sword:0,brawler:2,gunner:4,rogue:12,cyborg:14,strategist:16,healer:31} as Record<string,number>)[identity.class_id]!;
  after.inventory.unshift(make(def,first.level,first.rarity,'Primeira vitória · '+battle.hunt.get(first.area).name));
 }
 for(const k of kills){
  const r=k.reward,earned=effectiveXp(BigInt(Math.round(r.xp*(1+(territory?.combatXp??0)))),boosts);xp+=earned;xpBySpawn.set(k.id,earned);
  if(after.inventory.length<catalog.capacity||automateLoot||passives.partyLootOverflow){
   const plan=forge.normalLoot(defs,state.level,battle.hunt.get(k.area),random,k.monster,dropMultiplier);
   if(plan){
    const item=make(plan.def,plan.level,plan.rarity,battle.hunt.get(k.area).name);item.generation.source='map:'+k.area;
    const decision=lootAutomation.decision(item,lootSettings,{...after,characterId:id,gold:BigInt(state.gold)+gold},defs);
    const sell=decision.action==='sell'&&BigInt(state.gold)+gold+BigInt(decision.gold)<=saleLimit;
    const dismantle=decision.action==='dismantle'&&after.materials+decision.materials<=1_000_000_000;
    if(sell||dismantle){
     gold+=BigInt(decision.gold);after.materials+=decision.materials;
     automatedLoot.push({spawnId:k.id,itemId:item.id,def:item.def,level:item.level,rarity:item.rarity,potential:item.potential,
      action:sell?'sell':'dismantle',gold:decision.gold,materials:decision.materials});
    }else if(after.inventory.length<catalog.capacity)after.inventory.unshift(item);
    else if(passives.partyLootOverflow)await sendOfficialMail(client,id,{source:'event',sourceId:k.id,rewardId:'party-equipment',title:'Equipamento da Party',message:'A mochila estava cheia. O equipamento recebido pelo loot da Party está no Correio.',makeAttachments:()=>[item]});
   }
  }
  const fragmentRank=forge.rollMapFragment(k.monster,random,dropMultiplier);
  if(fragmentRank){
   const fragments=require('../../../../boss-dungeon-system.js'),origin='Caçada · '+battle.hunt.get(k.area).name;
   const fragment=fragments.addTradeableFragment(after.inventory,defs,fragmentRank,origin,randomUUID,Date.now(),await reservedInventoryItems(client,id));
   if(!fragment)await sendOfficialMail(client,id,{
    source:'event',sourceId:k.id,rewardId:'map-akuma-fragment',title:'Fragmento de Akuma no Mi · Rank '+fragmentRank,
    message:'A mochila estava cheia. O fragmento da caçada foi enviado pelo Correio.',
    makeAttachments:()=>[fragments.addTradeableFragment([],defs,fragmentRank,origin,randomUUID)],
   });
  }
  if(random()<Math.min(1,r.potionChance*lootMultiplier*dropMultiplier))after.potions=Math.min(1000000000,after.potions+r.potions);
  if(require('../../../../haki-system.js').drop({...k.monster,source:k.monster.source??'world'},random,dropMultiplier)){const def=defs.findIndex(d=>d.kind==='haki-book');if(def<0)throw new AuthFault(503,'loot_catalog_unavailable');const item=make(def,1,'epic',battle.hunt.get(k.area).name);const packed=await compactInventoryStacks(client,id,[...after.inventory,item]);if(packed.length<=catalog.capacity)after.inventory=packed;else if(passives.partyLootOverflow)await sendOfficialMail(client,id,{source:'event',sourceId:k.id,rewardId:'party-haki-book',title:'Livro de Haki da Party',message:'A mochila estava cheia. O Livro de Haki recebido pelo loot da Party está no Correio.',makeAttachments:()=>[item]});}
  const poneglyphDef=require('../../../../chronicles-rules.cjs').rollPoneglyph({area:k.area,source:k.monster.source??'world',dropMultiplier},random);
  if(poneglyphDef!==null){
   const item:OriginalItemInstance={id:randomUUID(),def:poneglyphDef,level:1,plus:0,locked:false,rarity:'legendary',obtainedAt:Date.now(),qty:1,origin:'Caçada · '+battle.hunt.get(k.area).name};
   const packed=await compactInventoryStacks(client,id,[...after.inventory,item]),mailbox=packed.length>catalog.capacity;
   if(mailbox)await sendOfficialMail(client,id,{source:'event',sourceId:k.id,rewardId:'chronicles-poneglyph',
    title:defs[poneglyphDef]!.name,message:'Sua mochila estava cheia. O Poneglyph da caçada aguarda no Correio.',makeAttachments:()=>[item]});
   else after.inventory=packed;
   poneglyphDrops.push({spawnId:k.id,def:poneglyphDef,mailbox});
  }

 }
 if(passives.grant){after.inventory=await compactInventoryStacks(client,id,[...after.inventory,passives.grant]);if(after.inventory.length>catalog.capacity)throw new AuthFault(409,'inventory_full');}
 if(BigInt(state.gold)+gold>maxGold||BigInt(state.experience)+xp>maxGold)throw new AuthFault(409,'progression_limit');
 if(manaPotionsUsed)after.manaPotions=after.manaPotions!-manaPotionsUsed;
 await writeInventory(client,id,after);
 if(manaPotionsUsed)await client.query('UPDATE mare_game.game_inventory SET mana_potions=$2 WHERE character_id=$1',[id,after.manaPotions]);
 await client.query('UPDATE mare_game.character_progression SET gold=gold+$2,experience=experience+$3 WHERE character_id=$1',[id,gold.toString(),xp.toString()]);
 await event(client,id,requestId,state.version,passives.action??(first?'battle.first':'battle.reward'),before,after,BigInt(state.gold),gold,{experience:xp.toString(),spawns:kills.map(k=>k.id),...(material?.quantity?{material}:{}),...(passives.tiers?{tiers:passives.tiers}:{}),potionsUsed,manaPotionsUsed,firstArea:first?.area??null,domainItem:passives.grant?.id??null,talentSteals:passives.steals??[],underworld,rareChance,...(poneglyphDrops.length?{poneglyphDrops}:{}),...(automatedLoot.length?{lootAutomation:automatedLoot}:{})});
 const dismantled=automatedLoot.filter(item=>item.action==='dismantle').length;
 if(dismantled)await recordActivity(client,id,'dismantle',requestId,dismantled);
 return {xp,gold,xpBySpawn};
}
export function validateInventoryItem(item:OriginalItemInstance,owner?:string){
  if(item.qty!==undefined&&!inventoryBatch.isStackable(defs[item.def])&&!['haki-fragment','sword-fragment'].includes(String(defs[item.def]?.kind)))throw new AuthFault(503,'original_inventory_unavailable');
  if(owner&&item.boundToCharacter&&item.boundToCharacter!==owner)throw new AuthFault(503,'original_inventory_unavailable');
  if(item.socketBindings&&(item.socketBindings.length!==(item.sockets?.length??0)||item.socketBindings.some((binding,index)=>binding&&(!item.sockets?.[index]||owner&&binding!==owner))))throw new AuthFault(503,'original_inventory_unavailable');
  const def=defs[item.def];
  if(inventoryBatch.isStackable(def)&&inventoryBatch.quantity(item)>inventoryBatch.stackLimitFor(def))throw new AuthFault(503,'original_inventory_unavailable');
  if(def?.kind==='sword-fragment'&&(!item.qty||item.binding||item.boundToCharacter||item.quantity!==undefined))throw new AuthFault(503,'original_inventory_unavailable');
  if((item.type==='akuma_no_mi'||item.fruitId!==undefined)&&(def?.type!=='akuma_no_mi'||item.fruitId!==def.fruitId))throw new AuthFault(503,'original_inventory_unavailable');
  if(def?.kind==='weapon-fragment'&&(item.materialId!==def.materialId||!item.quantity||(def.materialId==='epic_weapon_fragment'&&(!item.boundToCharacter||item.binding!=='character'))))throw new AuthFault(503,'original_inventory_unavailable');
  if(def?.kind==='sword-collection'&&(item.binding||item.boundToCharacter||item.materialId!==undefined||item.quantity!==undefined))throw new AuthFault(503,'original_inventory_unavailable');
  if(inventoryBatch.isStackable(def)&&def?.kind!=='akuma-fragment'&&item.quantity!==undefined)throw new AuthFault(503,'original_inventory_unavailable');
  if((item.binding==='character')!==!!item.boundToCharacter || (item.binding==='account'&&def?.id!=='kairoseki-drop-boost'))throw new AuthFault(503,'original_inventory_unavailable');
  if(def?.kind==='akuma-fragment'&&(item.materialId!==def.materialId||item.rank!==def.rank||!item.quantity||item.qty!==undefined))throw new AuthFault(503,'original_inventory_unavailable');
}
function valid(input: unknown,owner?:string): OriginalInventory {
  const parsed = originalInventorySchema.safeParse(input);
  if (!parsed.success)
    throw new AuthFault(503, "original_inventory_unavailable");
  const v = parsed.data,
    all = [
      ...v.inventory,
      ...(v.warehouse??[]),
      ...Object.values(v.equipment).filter(Boolean),
    ] as OriginalItemInstance[];
  if (new Set(all.map((i) => i.id)).size !== all.length)
    throw new AuthFault(503, "original_inventory_unavailable");
  for(const item of all)validateInventoryItem(item,owner);
  for (const [slot, item] of Object.entries(v.equipment))
    if (item && defs[item.def]?.slot !== slot)
      throw new AuthFault(503, "original_inventory_unavailable");
  return v;
}
export async function readOriginalInventory(
  client: PoolClient,
  id: string,
): Promise<OriginalInventory | undefined> {
  const row = (
    await client.query(
      "SELECT i.inventory,i.equipment,i.materials,i.potions,i.forge_seq,i.forge_history,to_jsonb(i)->'services' AS services,to_jsonb(i)->'mana_potions' AS mana_potions,to_jsonb(i)->'warehouse' AS warehouse FROM mare_game.game_inventory i WHERE character_id=$1",
      [id],
    )
  ).rows[0];
  return originalInventoryView(row,id);
}
// Shared validation for both ordinary reads and transaction-local batch reads.
export function originalInventoryView(row:any,id:string){
  return row
    ? valid({
        catalogId: catalog.catalogId,
        inventory: prison.bindPrisonItems(row.inventory,id,defs),
        ...(row.warehouse==null?{}:{warehouse:prison.bindPrisonItems(row.warehouse,id,defs)}),
        equipment: row.equipment&&Object.fromEntries(Object.entries(row.equipment).map(([slot,item])=>[slot,item?prison.bindPrisonItems([item],id,defs)[0]:null])),
        materials: row.materials,
        potions: row.potions,
        ...(row.services&&Object.keys(row.services).length?{services:row.services}:{}),
        ...(row.mana_potions==null?{}:{manaPotions:row.mana_potions}),
        forgeVersion: 5,
        forgeSeq: Number(row.forge_seq),
        forgeHistory: row.forge_history,
      },id)
    : undefined;
}
export async function readOriginalGear(client: PoolClient, id: string) {
  const inventory = await readOriginalInventory(client, id);
  if (!inventory) return undefined;
  const state = await readCharacterState(client,id);
  const gear = forge.aggregate(inventory.equipment, defs, state.level);
  // The alpha encounter still has its own versioned combat formula. Its gear
  // inputs now come from the same owned instances; no second equipment wallet.
  return {
    equipped: { weapon: null, armor: null },
    attack: gear.attack,
    hp: gear.hp,
    armor: gear.defense,
  };
}
export function equipmentWear(inventory:OriginalInventory|undefined,owner:string){
  return {
    owner,changed:false,
    begin:()=>forge.beginWear(inventory?.equipment,defs),
    confirm(action:{ids:string[];confirmed:boolean}){
      if(inventory&&action.ids.length&&forge.confirmWear(action,inventory,defs))this.changed=true;
    },
  };
}
export async function assertEquipmentTransferReady(client:PoolClient,id:string,itemIds:readonly string[]){
  const owned=await readOriginalInventory(client,id);
  if(itemIds.some(w=>owned?.services?.adjustments?.[w]))throw new AuthFault(409,'service_close_first');
  await assertNoPendingHit(client,id,itemIds);
}
async function assertNoPendingHit(client:PoolClient,id:string,itemIds:readonly string[]){
  const battle=await readBattle(client,id);
  if(!battle)return;
  const pending: Set<string>=require('../../../../world-battle.cjs').pendingWearIds(battle);
  if(itemIds.some(itemId=>pending.has(itemId)))throw new AuthFault(409,'equipment_impact_pending');
}
export async function persistEquipmentWear(client:PoolClient,id:string,inventory:OriginalInventory,battle:any,version:number,derive?:()=>any){
  await writeInventory(client,id,inventory);
  const worn=Object.values(inventory.equipment).some(item=>item&&forge.hasDurability(item,defs)&&forge.durabilityOf(item)<80*forge.hitsPerPercent);
  const fighter=worn?derive?.():null;
  battle.equipmentCondition={
    ...(fighter?.rulesetId==='original-character-v1'?{stats:fighter.stats}:{}),
    version,forgeSeq:inventory.forgeSeq,
    values:Object.fromEntries(Object.values(inventory.equipment)
      .filter(item=>item&&forge.hasDurability(item,defs)).map(item=>[item!.id,forge.durabilityOf(item)])),
  };
}
export async function reservedInventoryItems(client:PoolClient,id:string){
  const present=(await client.query("SELECT to_regclass('mare_game.social_trade_reservations') present")).rows[0].present;
  const reserved=present?(await client.query('SELECT item_id FROM mare_game.social_trade_reservations WHERE character_id=$1',[id])).rows:[];
  return new Set<string>(reserved.map(row=>row.item_id));
}
export async function compactInventoryStacks(client:PoolClient,id:string,items:OriginalItemInstance[]){
  const packed=inventoryBatch.compact(items,defs);
  return packed.length===items.length&&packed.every((item:OriginalItemInstance,index:number)=>item===items[index])?items:inventoryBatch.compact(items,defs,await reservedInventoryItems(client,id));
}
export async function writeInventory(
  client: PoolClient,
  id: string,
  i: OriginalInventory,
  options: {compact?:boolean} = {},
) {
  if(options.compact!==false){
    i.inventory=await compactInventoryStacks(client,id,i.inventory);
    if(i.warehouse)i.warehouse=await compactInventoryStacks(client,id,i.warehouse);
  }
  valid(i,id);
  try {
    await client.query(
      `UPDATE mare_game.game_inventory SET inventory=$2::jsonb,equipment=$3::jsonb,materials=$4,potions=$5,forge_seq=$6,forge_history=$7::jsonb${i.warehouse===undefined?'':',warehouse=$8::jsonb'} WHERE character_id=$1`,
      [
        id,
        JSON.stringify(i.inventory),
        JSON.stringify(i.equipment),
        i.materials,
        i.potions,
        i.forgeSeq,
        JSON.stringify(i.forgeHistory),
        ...(i.warehouse===undefined?[]:[JSON.stringify(i.warehouse)]),
      ],
    );
  } catch (error) {
    if ((error as {constraint?:string})?.constraint === "social_trade_inventory_reserved")
      throw new AuthFault(409, "trade_item_reserved");
    throw error;
  }
}
export async function event(
  client: PoolClient,
  id: string,
  requestId: string,
  version: number,
  action: string,
  before: unknown,
  after: unknown,
  gold: bigint,
  delta: bigint,
  outcome: unknown,
) {
  await client.query(
    `INSERT INTO mare_game.game_inventory_events(character_id,request_id,version_before,action,rules_hash,before_hash,after_hash,gold_before,gold_delta,outcome)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb)`,
    [
      id,
      requestId,
      version,
      action,
      catalog.rulesHash,
      hash(before),
      hash(after),
      gold.toString(),
      delta.toString(),
      JSON.stringify(outcome),
    ],
  );
}
function newGear(def: number) {
  return forge.generateItem(
    {
      id: randomUUID(),
      def,
      level: 1,
      plus: 0,
      locked: false,
      rarity: defs[def]!.rarity ?? "common",
      obtainedAt: Date.now(),
    },
    defs,
    random,
  ) as OriginalItemInstance;
}
async function initialize(
  client: PoolClient,
  id: string,
  input: CharacterCommand,
  state: CharacterState,
) {
  const entries = (
    await client.query<{ item_id: string; quantity: number }>(
      "SELECT item_id,quantity FROM mare_game.character_inventory WHERE character_id=$1 ORDER BY item_id",
      [id],
    )
  ).rows;
  const worn = (
    await client.query<{ slot: string; item_id: string }>(
      "SELECT slot,item_id FROM mare_game.character_equipment WHERE character_id=$1 ORDER BY slot",
      [id],
    )
  ).rows;
  const { class_id: cls } = (
    await client.query(
      "SELECT class_id FROM mare_game.characters WHERE id=$1",
      [id],
    )
  ).rows[0];
  const weapon = (
    {
      sword: 0,
      brawler: 2,
      gunner: 4,
      rogue: 12,
      cyborg: 14,
      strategist: 16,
      healer: 31,
    } as Record<string, number>
  )[cls];
  if (weapon === undefined)
    throw new AuthFault(503, "original_inventory_unavailable");
  const i: OriginalInventory = {
    catalogId: "original-game-v1",
    inventory: [],
    equipment: Object.fromEntries(
      catalog.slots.map((s) => [s, null]),
    ) as OriginalInventory["equipment"],
    materials: 0,
    potions: 4,
    forgeVersion: 5,
    forgeSeq: 0,
    forgeHistory: [],
  };
  const bagCount =
    entries
      .filter((e) => e.item_id !== "dock-scrap-v1")
      .reduce((n, e) => n + e.quantity, 0) - worn.length;
  if (bagCount > catalog.capacity) throw new AuthFault(409, "inventory_conversion_capacity");
  for (const row of entries) {
    if (row.item_id === "dock-scrap-v1") {
      i.materials += row.quantity;
      continue;
    }
    const def =
      row.item_id === "training-weapon-v1"
        ? weapon
        : row.item_id === "dock-vest-v1"
          ? 6
          : null;
    if (def === null) throw new AuthFault(409, "inventory_conversion_unknown");
    for (let n = 0; n < row.quantity; n++) {
      const item = newGear(def),
        slot = defs[def]!.slot as keyof OriginalInventory["equipment"];
      if (n === 0 && worn.some((e) => e.item_id === row.item_id))
        i.equipment[slot] = item;
      else i.inventory.push(item);
    }
  }
  // These starter resources never existed in the alpha. Add missing starter gear
  // once, but preserve every converted copy and every existing balance/XP.
  for (const [slot, def] of [
    ["weapon", weapon],
    ["coat", 6],
    ["boots", 8],
  ] as const) {
    if (i.equipment[slot] || i.inventory.some((item) => item.def === def))
      continue;
    if (slot === "boots") i.inventory.push(newGear(def));
    else i.equipment[slot] = newGear(def);
  }
  if (i.inventory.length > catalog.capacity)
    throw new AuthFault(409, "inventory_conversion_capacity");
  const fresh =
    state.version === 0 &&
    state.gold === "0" &&
    state.experience === "0" &&
    entries.length === 0;
  await client.query(
    `INSERT INTO mare_game.game_inventory(character_id,inventory,equipment,materials,potions,forge_seq,forge_history,alpha_snapshot,initialized_request_id)
    VALUES($1,$2::jsonb,$3::jsonb,$4,$5,0,'[]',$6::jsonb,$7)`,
    [
      id,
      JSON.stringify(i.inventory),
      JSON.stringify(i.equipment),
      i.materials,
      i.potions,
      JSON.stringify({
        items: entries,
        equipment: worn,
        version: state.version,
        gold: state.gold,
        experience: state.experience,
      }),
      input.requestId,
    ],
  );
  return { inventory: valid(i), delta: fresh ? 120n : 0n };
}
async function persistInventoryTransition(client:PoolClient,id:string,state:CharacterState,i:OriginalInventory,delta:bigint,options:{compact?:boolean}={}){
  valid(i);
  const gold = BigInt(state.gold),
    afterGold = gold + delta;
  if (afterGold < 0n) throw new AuthFault(409, "gold_insufficient");
  if (afterGold > maxGold) throw new AuthFault(409, "progression_limit");
  if (state.version >= Number.MAX_SAFE_INTEGER)
    throw new AuthFault(503, "state_version_exhausted");
  if (delta !== 0n)
    await client.query(
      "UPDATE mare_game.character_progression SET gold=$2 WHERE character_id=$1",
      [id, afterGold.toString()],
    );
  if (
    !(
      await client.query(
        "UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=$1 AND state_version=$2 RETURNING id",
        [id, state.version],
      )
    ).rowCount
  )
    throw new AuthFault(409, "state_version_conflict");
  await writeInventory(client, id, i, options);
}

// The caller holds the character lock and writes the idempotency receipt in this transaction.
export async function buyCobyVisual(client:PoolClient,id:string,state:CharacterState){
  const inventory=await readOriginalInventory(client,id);
  if(!inventory)throw new AuthFault(409,'original_inventory_required');
  if(inventory.inventory.length>=catalog.capacity)throw new AuthFault(409,'inventory_full');
  const {itemId,price}=require('../../../../visual-completo.js').cobyOffer;
  if(BigInt(state.gold)<BigInt(price))throw new AuthFault(409,'gold_insufficient');
  const def=defs.findIndex(item=>item.id===itemId&&item.kind==='visual-completo');
  if(def<0)throw new AuthFault(503,'loot_catalog_unavailable');
  const item={id:randomUUID(),def,level:1,plus:0,locked:false,obtainedAt:Date.now()};
  await persistInventoryTransition(client,id,state,{...inventory,inventory:[item,...inventory.inventory]},-BigInt(price));
}

// Caller owns account/character locks. Authorization, fencing, replay and version
// checks must precede this transition, in the same transaction and receipt.
export async function mutateOriginalInventory(
  client: PoolClient,
  id: string,
  input: CharacterCommand,
  state: CharacterState,
) {
  const before = await readOriginalInventory(client, id);
  let i = before ? structuredClone(before) : undefined,
    delta = 0n,
    outcome: unknown = {};
  const combat = (
    await client.query(
      "SELECT phase,player_hp,player_max_hp,encounter_id FROM mare_game.combat_encounters WHERE character_id=$1 ORDER BY ordinal DESC LIMIT 1",
      [id],
    )
  ).rows[0];
  const changesGear = [
    "items.initialize",
    "items.equip",
    "items.unequip",
    "forge.execute",
  ].includes(input.action);
  const battle=await readBattle(client,id);
  const repair=input.action==="forge.execute"&&(input.payload.operation.type==="repair"||input.payload.operation.type==="repairAll");
  if (changesGear && (combat?.phase === "active"||!repair&&battle&&(battle.auto||battle.pending||battle.skillJob||battle.mobs.some((m:any)=>m.alive&&m.engaged))))
    throw new AuthFault(409, "equipment_during_combat");
  if (input.action === "items.initialize") {
    if (i) throw new AuthFault(409, "inventory_already_initialized");
    const created = await initialize(client, id, input, state);
    i = created.inventory;
    delta = created.delta;
  } else {
    if (!i) throw new AuthFault(409, "original_inventory_required");
    if(input.action==='items.store'||input.action==='items.withdraw'){
      if(!i.warehouse)throw new AuthFault(503,'warehouse_unavailable');
      const depositing=input.action==='items.store';
      const source=depositing?i.inventory:i.warehouse,destination=depositing?i.warehouse:i.inventory;
      const ids='itemIds' in input.payload?input.payload.itemIds:[input.payload.itemId];
      const equipped=Object.values(i.equipment);
      const selected=ids.map(itemId=>{
        const item=source.find(item=>item.id===itemId);
        if(!item){
          if(depositing&&equipped.some(item=>item?.id===itemId))throw new AuthFault(409,'item_equipped');
          throw new AuthFault(404,'item_not_found');
        }
        return item;
      });
      const packed=await compactInventoryStacks(client,id,[...selected,...destination]);
      if(packed.length>(depositing?WAREHOUSE_CAPACITY:catalog.capacity))
        throw new AuthFault(409,depositing?'warehouse_full':'inventory_full');
      await assertNoPendingHit(client,id,ids);
      // Validate the complete selection before moving any instance or stack.
      // The existing database reservation guard protects items offered in trades.
      const chosen=new Set(ids);
      if(depositing){i.inventory=source.filter(item=>!chosen.has(item.id));i.warehouse=packed;}
      else{i.warehouse=source.filter(item=>!chosen.has(item.id));i.inventory=packed;}
      const moved=selected.map(item=>({itemId:item.id,quantity:inventoryBatch.quantity(item)}));
      outcome='itemIds' in input.payload?{items:moved}:moved[0];
    }else if(input.action==='items.split'||input.action==='items.merge'){
      const itemId=input.payload.itemId;
      const count=input.action==='items.split'?input.payload.quantity:0;
      const targetId=input.action==='items.merge'?input.payload.targetId:undefined;
      const newId=count?'split:'+randomUUID():null;
      const next:typeof i.inventory|null=inventoryBatch.restack(i.inventory,defs,itemId,count,newId,await reservedInventoryItems(client,id),catalog.capacity,targetId);
      if(!next)throw new AuthFault(409,count&&i.inventory.length>=catalog.capacity?'inventory_full':'inventory_preview_changed');
      const changed=i.inventory.filter(old=>!next.includes(old)).map(old=>old.id);
      await assertEquipmentTransferReady(client,id,changed);
      i.inventory=next;
      outcome={itemId,quantity:count,changed,...(newId?{newId}:{})};
    }else if(input.action==='items.sell-batch'){
      if(input.payload.items.length>inventoryBatch.maxSaleItems)throw new AuthFault(409,'inventory_sale_limit');
      const idsToSell=input.payload.items.map(row=>row.itemId);
      await assertEquipmentTransferReady(client,id,idsToSell);
      const rules=require('../../../../inventory-batch.js'),plan=rules.preview(i,idsToSell,defs);
      if(plan.error)throw new AuthFault(409,'item_protected');
      if(JSON.stringify(plan.items)!==JSON.stringify(input.payload.items))throw new AuthFault(409,'inventory_preview_changed');
      const ids=new Set(input.payload.items.map(row=>row.itemId));i.inventory=i.inventory.filter(item=>!ids.has(item.id));delta=BigInt(plan.total);outcome={items:plan.items,total:plan.total};
    }else if(input.action==='items.lock-batch'){
      const ids=input.payload.itemIds;if(new Set(ids).size!==ids.length)throw new AuthFault(400,'invalid_request');
      for(const itemId of ids){const item=i.inventory.find(row=>row.id===itemId);if(!item)throw new AuthFault(404,'item_not_found');item.locked=input.payload.locked;}
      outcome={items:ids,locked:input.payload.locked};
    }else if (
      input.action === "items.equip" ||
      input.action === "items.sell" ||
      input.action === "items.lock"
    ) {
      const item =
        i.inventory.find((x) => x.id === input.payload.itemId) ??
        Object.values(i.equipment).find((x) => x?.id === input.payload.itemId);
      if (!item) throw new AuthFault(404, "item_not_found");
      const def = defs[item.def]!;
      if (input.action === "items.lock") {
        item.locked = input.payload.locked;
      } else if (input.action === "items.sell") {
        await assertEquipmentTransferReady(client,id,[item.id]);
        if (!i.inventory.some((x) => x.id === item.id))
          throw new AuthFault(409, "item_equipped");
        if (require('../../../../inventory-batch.js').reason(item,defs,i.equipment))
          throw new AuthFault(409, "item_protected");
        delta = BigInt(require('../../../../inventory-batch.js').price(item))*BigInt(require('../../../../inventory-batch.js').quantity(item));
        i.inventory = i.inventory.filter((x) => x.id !== item.id);
      } else {
        if (!i.inventory.some((x) => x.id === item.id))
          throw new AuthFault(409, "item_already_equipped");
        if (!forge.isGear(item, defs)&&def.type!=='akuma_no_mi'&&def.kind!=='visual-completo')
          throw new AuthFault(409, "item_not_equippable");
        if (!forge.meetsLevelRequirement(item,defs,state.level))
          throw new AuthFault(409,"item_level_required");
        const cls = (
          await client.query(
            "SELECT class_id FROM mare_game.characters WHERE id=$1",
            [id],
          )
        ).rows[0].class_id;
        if ((def.slot === "weapon" && def.type !== cls) || (def.requiredClass && def.requiredClass !== cls))
          throw new AuthFault(409, "item_class_mismatch");
        const slot = def.slot as keyof typeof i.equipment,
          previous = i.equipment[slot];
        i.inventory = i.inventory.filter((x) => x.id !== item.id);
        i.equipment[slot] = item;
        if (previous) i.inventory.push(previous);
      }
    } else if (input.action === "items.use-xp-boost" || input.action === "items.use-drop-boost") {
      const drop=input.action==='items.use-drop-boost',kind=drop?'drop-boost':'xp-boost';
      const item=i.inventory.find(x=>x.id===input.payload.itemId);
      if(!item||defs[item.def]?.kind!==kind||item.locked||(item.boundToCharacter&&item.boundToCharacter!==id))
        throw new AuthFault(409,'item_protected');
      const quantity=input.payload.quantity??1,remaining=inventoryBatch.consume(i.inventory,item.id,quantity);
      if(!remaining)throw new AuthFault(409,'item_quantity_insufficient');
      await assertEquipmentTransferReady(client,id,[item.id]);
      const {shop,contracts}=(await client.query(`
        SELECT to_regprocedure('mare_game.spend_kairoseki(uuid,integer,integer,boolean)') IS NOT NULL shop,
               to_regclass('mare_game.contract_daily_cycles') IS NOT NULL contracts
      `)).rows[0];
      if(drop?!shop:!contracts)throw new AuthFault(503,drop?'kairoseki_unavailable':'contracts_unavailable');
      const column=drop?'drop_boost_until':'xp_boost_until';
      const percent=defs[item.def]?.boostPercent;
      if(percent!==undefined&&!shop)throw new AuthFault(503,'kairoseki_unavailable');
      const setPercent=!drop&&shop;
      const updated=await client.query(
        `UPDATE mare_game.character_progression SET ${column}=GREATEST(statement_timestamp(),${column})+interval '1 hour'*$2::int${setPercent?', xp_boost_percent=$3':''}
         WHERE character_id=$1${setPercent?` AND (${column} IS NULL OR ${column}<=statement_timestamp() OR xp_boost_percent=$3)`:''} RETURNING ${column} until`,
        setPercent?[id,quantity,percent??100]:[id,quantity],
      );
      if(!updated.rowCount)throw new AuthFault(409,drop?'drop_boost_active':'xp_boost_active');
      i.inventory=remaining;
      outcome={quantity,...(drop?{dropBoostUntil:updated.rows[0].until}:{xpBoostUntil:updated.rows[0].until})};
    } else if (input.action === "items.open-box") {
      const box=i.inventory.find(x=>x.id===input.payload.itemId);if(!box)throw new AuthFault(404,'item_not_found');
      await assertEquipmentTransferReady(client,id,[box.id]);
      const quantity=input.payload.quantity??1;
      if(quantity!==1&&defs[box.def]?.kind!=='pearl-box'&&!rewardItems.isBox(defs[box.def]))throw new AuthFault(400,'invalid_request');
      if(defs[box.def]?.kind==='pearl-box'&&i.inventory.length+quantity-Number(quantity===(box.qty??1))>catalog.capacity)throw new AuthFault(409,'inventory_full');
      const boxState={...i,characterId:id,level:state.level,gold:0};
      const result=rewardItems.isBox(defs[box.def])?rewardItems.openBox(boxState,box.id,defs,random,Date.now(),quantity)
        :defs[box.def]?.kind==='epic-equipment-box'
          ?require('../../../../boss-dungeon-system.js').openEpicBox(boxState,box.id,defs,random,Date.now())
          :prison.openBox(boxState,box.id,defs,random,Date.now(),quantity);
      if(!result.ok)throw new AuthFault(409,box.locked?'item_protected':'box_unavailable');
      i={...i,inventory:result.state.inventory};delta=BigInt(result.goldReward??0);outcome={consumed:box.id,quantity,goldReward:result.goldReward??0,created:result.items?.map((item:OriginalItemInstance)=>item.id)??[result.item.id]};
    } else if (input.action === "items.unequip") {
      const slot = input.payload.slot,
        item = i.equipment[slot];
      if (!item) throw new AuthFault(409, "equipment_empty");
      if (i.inventory.length >= catalog.capacity) throw new AuthFault(409, "inventory_full");
      i.equipment[slot] = null;
      i.inventory.unshift(item);
    } else if (input.action === "items.buy-transfer-medal") {
      if (BigInt(state.gold) > BigInt(Number.MAX_SAFE_INTEGER))throw new AuthFault(409,"original_currency_limit");
      if (BigInt(state.gold) < BigInt(forge.transferMedal.price))throw new AuthFault(409,"gold_insufficient");
      const result=forge.buyTransferMedal({...i,gold:Number(state.gold),reservedItemIds:[...await reservedInventoryItems(client,id)]},defs,{now:Date.now(),createId:randomUUID});
      if(!result.ok)throw new AuthFault(409,"inventory_full");
      const {gold,reservedItemIds,...next}=result.state;
      i=valid(next,id);delta=BigInt(gold)-BigInt(state.gold);outcome=result.result;
    } else if (input.action === "potions.buy") {
      const {kind,quantity=1}=input.payload;
      const potion=potions[kind??'health'];
      if(kind==='mana'&&i.manaPotions===undefined)throw new AuthFault(503,'merchant_stock_unavailable');
      const stock=kind==='mana'?i.manaPotions!:i.potions;
      if(stock+quantity>potionRules.maxStock)throw new AuthFault(409,'inventory_stock_full');
      delta=-BigInt(potion.price)*BigInt(quantity);
      if(kind==='mana')i.manaPotions=stock+quantity;
      else i.potions=stock+quantity;
      outcome={itemId:potion.id,quantity,unitPrice:potion.price};
    } else if (input.action === "potions.use") {
      const mana=input.payload.kind==='mana';
      const kind=mana?'mana':'health',tier=tiers.select(kind,{...i.services,potions:i.potions,manaPotions:i.manaPotions},i.services);
      if(!tier)throw new AuthFault(409,'potion_insufficient');
      const now:Date=(await client.query('SELECT clock_timestamp() now')).rows[0].now;
      const recentUse=async()=>!!(await client.query(
        "SELECT 1 FROM mare_game.game_inventory_events WHERE character_id=$1 AND action='potions.use' AND (outcome ? 'restoredEnergy')=$3 AND occurred_at>$2::timestamptz LIMIT 1",
        [id,new Date(now.getTime()-(battle?.chroniclesInstanceId?15000:potionCooldownMs(battle?.dungeon?'boss-dungeon':null))),mana],
      )).rowCount;
      if(battle){
        const fighter=await readFighter(client,id,state);
        if(mana&&fighter.rulesetId!=='original-character-v1')throw new AuthFault(409,'potion_not_needed');
        const max=mana&&fighter.rulesetId==='original-character-v1'?fighter.stats.maxEnergy:fighter.maxHp;
        if(!battle[potionControls[mana?'mana':'health'].readyAt]&&await recentUse())throw new AuthFault(409,'potion_cooldown');
        const bonus=mana?0:(await readCharacterCrewBenefits(client,id)).doctor;
        const healing=mana||fighter.rulesetId!=='original-character-v1'?0:fighter.stats.healingReceivedPercent||0;
        const {error,restored}=require('../../../../world-battle.cjs').applyBattlePotion(battle,mana?'mana':'health',max,now.getTime(),healing,bonus,tier);
        if(error)throw new AuthFault(409,error);
        await storeBattle(client,id,battle);
        outcome=mana?{restoredEnergy:restored}:{healed:restored};
      }else{
        if(mana||combat?.phase!=='active'||combat.player_hp<=0||combat.player_hp>=combat.player_max_hp)
          throw new AuthFault(409,'potion_not_needed');
        if(await recentUse())throw new AuthFault(409,'potion_cooldown');
        const {doctor}=await readCharacterCrewBenefits(client,id);
        const recovery=Math.round(tiers.recovery(potionRecovery(combat.player_max_hp),tier,true)*(1+doctor));
        const hp=Math.min(combat.player_max_hp,combat.player_hp+recovery);
        await client.query(
          "UPDATE mare_game.combat_encounters SET player_hp=$3 WHERE character_id=$1 AND encounter_id=$2",
          [id,combat.encounter_id,hp],
        );
        outcome={healed:hp-combat.player_hp};
      }
      if(tier>1){
       await chargeTiers(client,id,{[tiers.stock(kind,tier)]:1},i);
       outcome={...outcome as object,tier};
      }else if(mana)i.manaPotions=i.manaPotions!-1;
      else i.potions--;
    } else if (input.action === "forge.execute") {
      if (BigInt(state.gold) > BigInt(Number.MAX_SAFE_INTEGER))
        throw new AuthFault(409, "original_currency_limit");
      const operation=input.payload.operation;
      if(operation.type==="dismantle"||operation.type==="fuseEquipment")await assertEquipmentTransferReady(client,id,operation.itemIds);
      if(operation.type==="transfer")await assertEquipmentTransferReady(client,id,[operation.itemId,operation.targetItemId]);
      const result = forge.execute(
        {
          ...i,
          gold: Number(state.gold),
          characterId:id,level:state.level,
          ...(operation.type==='transfer'?{reservedItemIds:[...await reservedInventoryItems(client,id)]}:{}),
          classId: (
            await client.query(
              "SELECT class_id FROM mare_game.characters WHERE id=$1",
              [id],
            )
          ).rows[0].class_id,
        },
        input.payload.operation,
        defs,
        random,
        Date.now(),
      );
      if (!result.ok) throw new AuthFault(409, result.reason??"forge_operation_rejected");
      const { gold, classId, characterId, level, reservedItemIds, ...next } = result.state;
      i = valid(next,id);
      delta = BigInt(gold) - BigInt(state.gold);
      outcome = result.result;
      if(operation.type==='upgrade')await recordActivity(client,id,'upgrade',input.requestId);
      if(operation.type==='dismantle')await recordActivity(client,id,'dismantle',input.requestId,result.result.itemIds.length);
      if(operation.type==='repair'||operation.type==='repairAll')await recordActivity(client,id,'repair',input.requestId,result.result.itemIds.length);
      if(operation.type==='fuse'&&result.result.success)await recordActivity(client,id,'pearls',input.requestId);
    } else throw new AuthFault(400, "invalid_request");
  }
  if ((!before || before.inventory.length>=catalog.capacity) && i!.inventory.length<catalog.capacity &&
      await takeWelcomeBoost(client,id)) {
    const def=defs.findIndex(item=>item.id==='kairoseki-drop-boost');
    if (def<0) throw new AuthFault(503,'referrals_unavailable');
    i!.inventory.unshift({id:randomUUID(),def,level:1,plus:0,locked:false,rarity:'epic',binding:'account',origin:'Indicação de amigos',obtainedAt:Date.now()});
  }
  const gold = BigInt(state.gold);
  await persistInventoryTransition(client,id,state,i!,delta,{compact:input.action!=='items.store'&&input.action!=='items.withdraw'&&input.action!=='items.split'&&input.action!=='items.merge'});
  if(i!.manaPotions!==before?.manaPotions)
    await client.query('UPDATE mare_game.game_inventory SET mana_potions=$2 WHERE character_id=$1',[id,i!.manaPotions]);
  await event(
    client,
    id,
    input.requestId,
    state.version,
    input.action,
    before ?? null,
    i!,
    gold,
    delta,
    outcome,
  );
}

export async function awardOriginalMaterial(
  client: PoolClient,
  id: string,
  requestId: string,
  version: number,
  encounterId: string,
) {
  const before = await readOriginalInventory(client, id);
  if (!before) return false;
  if (before.materials >= 1000000000)
    throw new AuthFault(409, "inventory_stock_full");
  const after = valid({ ...before, materials: before.materials + 1 });
  await writeInventory(client, id, after);
  const gold = BigInt(
    (
      await client.query(
        "SELECT gold::text FROM mare_game.character_progression WHERE character_id=$1",
        [id],
      )
    ).rows[0].gold,
  );
  await event(
    client,
    id,
    requestId,
    version,
    "combat.claim",
    before,
    after,
    gold,
    0n,
    { materialsDelta: 1, encounterId },
  );
  return true;
}
