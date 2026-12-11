import { z } from "zod";
const petFragmentSpeciesSchema=z.enum(['gonbe','karoo','kung_fu_dugong','salome','komachiyo','onimaru']);
const petFragmentMaterialSchema=z.enum(['pet_fragment_gonbe','pet_fragment_karoo','pet_fragment_kung_fu_dugong','pet_fragment_salome','pet_fragment_komachiyo','pet_fragment_onimaru']);
const petFragmentDefinitions={gonbe:276,karoo:277,kung_fu_dugong:278,salome:279,komachiyo:280,onimaru:281} as const;
export const ORIGINAL_INVENTORY_CAPACITY = 250;
export const WAREHOUSE_CAPACITY = 300;
export const originalSlotSchema = z.enum([
  "head",
  "necklace",
  "coat",
  "legs",
  "boots",
  "weapon",
  "cloak",
  "gloves",
  "ring",
  "belt",
  "charm",
  "akuma_no_mi",
  "visual_completo",
]);
export const instanceIdSchema = z
  .string()
  .min(1)
  .max(80)
  .regex(/^[a-zA-Z0-9:-]+$/);
const count = z.number().int().min(0).max(1000000000);
const stat = z.number().finite().min(0).max(1000000);
export const akumaRankSchema=z.enum(['E','D','C','B','A','S']);
export const originalItemSchema = z.strictObject({
  id: instanceIdSchema,
  def: z.number().int().min(0).max(282),
  level: z.number().int().min(1).max(1000),
  plus: z.number().int().min(0).max(20),
  locked: z.boolean(),
  durability: z.number().int().min(0).max(100000).optional(),
  dismantlable: z.boolean().optional(),
  obtainedAt: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  rarity: z
    .enum(["common", "uncommon", "rare", "epic", "legendary", "supreme"])
    .optional(),
  potential: z.number().int().min(0).max(100).nullable().optional(),
  generation: z.strictObject({version:z.union([z.literal(0),z.literal(1)]),family:z.enum(['basic','native','legacy']),nativeRarity:z.string().max(16).nullable(),source:z.string().max(100),baseMultiplier:stat.optional(),extraBudget:count.optional(),minBudget:count.optional(),maxBudget:count.optional()}).optional(),
  baseAttributes: z.strictObject({strength:stat,dexterity:stat,vitality:stat,intelligence:stat,spirit:stat}).optional(),
  baseStats: z
    .strictObject({ attack: stat, defense: stat, hp: stat })
    .optional(),
  extras: z
    .array(
      z.strictObject({
        stat: z.enum([
          "strength",
          "dexterity",
          "vitality",
          "intelligence",
          "spirit",
          "hp",
          "energy",
          "crit",
          "attackSpeedPercent",
          "critDamage",
        ]),
        value: stat,
        points: count.optional(),
      }),
    )
    .max(8)
    .optional(),
  sockets: z.array(z.string().max(80).nullable()).max(5).optional(),
  socketBindings: z.array(z.uuid().nullable()).max(5).optional(),
  reforgeAttempts: count.optional(),
  forgeVersion: z.union([z.literal(4),z.literal(5)]).optional(),
  pearlId: z.string().max(80).optional(),
  materialId: z.union([z.enum(['akuma_fragment_e','akuma_fragment_d','akuma_fragment_c','akuma_fragment_b','akuma_fragment_a','akuma_fragment_s','epic_weapon_fragment','legendary_weapon_fragment']),petFragmentMaterialSchema]).optional(),
  petSpecies:petFragmentSpeciesSchema.optional(),
  qty: z.number().int().min(1).max(99999).optional(),
  quantity: z.number().int().min(1).max(9999).optional(),
  rank: akumaRankSchema.optional(),
  binding: z.enum(['character','account']).optional(),
  boundToCharacter: z.uuid().optional(),
  sources: z.array(z.string().max(80)).max(9).optional(),
  type: z.literal('akuma_no_mi').optional(),
  fruitId: z.string().regex(/^[a-z0-9_]{1,60}$/).optional(),
  origin: z.string().max(120).optional(),
}).superRefine((item,ctx)=>{
  if(item.def>=276&&item.def<=281){
    if(!item.petSpecies||petFragmentDefinitions[item.petSpecies]!==item.def||item.materialId!=='pet_fragment_'+item.petSpecies||item.binding!=='character'||!item.boundToCharacter||!item.qty||item.quantity!==undefined)
      ctx.addIssue({code:'custom',message:'Invalid character-bound pet fragment'});
  }else if(item.petSpecies!==undefined||item.materialId?.startsWith('pet_fragment_'))ctx.addIssue({code:'custom',message:'Pet fragment metadata requires a pet fragment definition'});
  if(((item.def>=262&&item.def<=275)||item.def===282)&&(item.rarity!=='legendary'||item.quantity!==undefined||!item.qty||item.qty>9999||item.binding||item.boundToCharacter))
    ctx.addIssue({code:'custom',message:'Invalid Chronicles item stack'});
});
const equipment = z.strictObject(
  Object.fromEntries(
    originalSlotSchema.options.map((s) => [s, s==="visual_completo"?originalItemSchema.nullable().default(null):originalItemSchema.nullable()]),
  ) as Record<
    z.infer<typeof originalSlotSchema>,
    ReturnType<typeof originalItemSchema.nullable>
  >,
);
export const originalInventorySchema = z.strictObject({
  catalogId: z.literal("original-game-v1"),
  inventory: z.array(originalItemSchema).max(ORIGINAL_INVENTORY_CAPACITY),
  // Historical snapshots and immutable receipts predate personal storage.
  warehouse: z.array(originalItemSchema).max(WAREHOUSE_CAPACITY).optional(),
  equipment,
  potions: count,
  manaPotions: count.optional(),
  materials: count,
  forgeVersion: z.union([z.literal(4),z.literal(5)]),
  forgeSeq: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  forgeHistory: z.array(z.record(z.string(), z.unknown())).max(12),
});
const revision = {
  expectedSeq: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
};
const item = { ...revision, itemId: instanceIdSchema };
const five = z
  .array(instanceIdSchema)
  .length(5);
const repairQuote = z.array(z.strictObject({id:instanceIdSchema,cost:z.number().int().min(1).max(1_000_000_000)}))
  .min(1).max(11).refine(rows=>new Set(rows.map(row=>row.id)).size===rows.length);
export const forgeOperationSchema = z.discriminatedUnion("type", [
  z.strictObject({...item,type:z.literal("repair"),quote:repairQuote.refine(rows=>rows.length===1)}),
  z.strictObject({...revision,type:z.literal("repairAll"),quote:repairQuote}),
  z.strictObject({...revision,type:z.enum(["formEpicWeapon","formLegendaryWeapon"])}),
  z.strictObject({ ...item, type: z.literal("upgrade"), successItemId: instanceIdSchema.optional(), protectionItemId: instanceIdSchema.optional() }),
  z.strictObject({ ...item, type: z.literal("transfer"), targetItemId: instanceIdSchema, medalItemId: instanceIdSchema }),
  z.strictObject({
    ...revision,
    type: z.literal("dismantle"),
    itemIds: z.array(instanceIdSchema).min(1).max(ORIGINAL_INVENTORY_CAPACITY).refine(ids=>new Set(ids).size===ids.length),
  }),
  z.strictObject({
    ...item,
    type: z.literal("imbue"),
    pearlItemId: instanceIdSchema,
    socket: z.number().int().min(0).max(4),
  }),
  z.strictObject({
    ...item,
    type: z.literal("remove"),
    socket: z.number().int().min(0).max(4),
  }),
  z.strictObject({ ...revision, type: z.literal("fuse"), itemIds: five }),
  z.strictObject({
    ...revision,
    type: z.literal("fuseEquipment"),
    itemIds: z.array(instanceIdSchema).length(6).refine(ids=>new Set(ids).size===ids.length),
    slot: originalSlotSchema,
  }),
  z.strictObject({ ...item, type: z.literal("reforge") }),
  z.strictObject({
    ...item,
    type: z.literal("reforgeLine"),
    line: z.number().int().min(0).max(7),
  }),
]);
export const originalActionSchema = z.enum([
  "items.initialize",
  "items.buy-transfer-medal",
  "items.equip",
  "items.unequip",
  "items.lock",
  "items.store",
  "items.withdraw",
  "items.sell",
  "items.split",
  "items.merge",
  "items.sell-batch",
  "items.lock-batch",
  "items.open-box",
  "items.use-xp-boost",
  "items.use-drop-boost",
  "potions.buy",
  "potions.use",
  "forge.execute",
]);
export type OriginalInventory = z.infer<typeof originalInventorySchema>;
export type OriginalItemInstance = z.infer<typeof originalItemSchema>;
