import {z} from 'zod';

export const crewPolicies=['open','approval'] as const;
export const crewFacilities=['hull','infirmary','galley','command','workshop','navigation','warehouse'] as const;
export const crewProfessions=['doctor','command','cook','carpenter','navigator'] as const;
export const crewShipAppearances=['classic','corsair','naval'] as const;
export const crewAppearancePayload=z.strictObject({appearance:z.enum(crewShipAppearances)});
export const crewActions=['crew.create','crew.rename','crew.flag','crew.join','crew.apply','crew.invite','crew.respond','crew.recruitment','crew.role','crew.transfer','crew.kick','crew.leave','crew.dissolve','crew.donate','crew.upgrade','crew.appearance','crew.profession','crew.claim-coins','crew.buy-fragment','crew.buy-supply','crew.expedition'] as const;
export const crewPolicySchema=z.enum(crewPolicies);
export const crewMinimumLevelSchema=z.number().int().min(1).max(1000);
export const crewRenamePayload=z.strictObject({name:z.string().trim().min(3).max(96)});
export const crewFlagPayload=z.strictObject({flag:z.string().regex(/^[0-9a-f]{1024}$/)});
export const crewCreatePayload=z.strictObject({
  name:z.string().trim().min(3).max(96),
  tag:z.string().trim().regex(/^[a-z0-9]{2,6}$/i),
  flag:z.string().regex(/^[0-9a-f]{1024}$/),
  policy:crewPolicySchema,
  minLevel:crewMinimumLevelSchema,
});
export const crewRecruitmentPayload=z.strictObject({policy:crewPolicySchema,minLevel:crewMinimumLevelSchema});

export const crewSupplyPayload=z.strictObject({itemId:z.enum(['laugh-tale-star','kairoseki-anchor'])});
const crewExpeditionIntentSchema=z.discriminatedUnion('type',[
  z.strictObject({type:z.literal('auto'),enabled:z.boolean()}),
  z.strictObject({type:z.literal('target')}),
  z.strictObject({type:z.literal('move'),x:z.number().finite().min(0).max(4096),y:z.number().finite().min(0).max(4096)}),
  z.strictObject({type:z.literal('skill'),index:z.literal([0,1])}),
  z.strictObject({type:z.literal('fruit'),key:z.enum(['1','2','3'])}),
  z.strictObject({type:z.literal('haki')}),
  z.strictObject({type:z.literal('haki-toggle'),branch:z.enum(['armament','observation'])}),
  z.strictObject({type:z.literal('transform'),enabled:z.boolean()}),
  z.strictObject({type:z.literal('potion'),kind:z.enum(['health','mana'])}),
]);
export const crewExpeditionPayloadSchema=z.discriminatedUnion('op',[
  z.strictObject({op:z.literal('begin')}),
  z.strictObject({op:z.literal('advance'),encounterId:z.uuid(),command:crewExpeditionIntentSchema.optional()}),
  z.strictObject({op:z.literal('leave'),encounterId:z.uuid()}),
]);
const score=z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
export const crewExpeditionReceiptSchema=z.strictObject({
  available:z.boolean(),status:z.enum(['ready','active','finished']),canEnter:z.boolean(),serverNow:z.number(),
  dayKey:z.string(),resetsAt:z.string(),remainingMs:z.number().min(0),bestDamage:score,todayDamage:score,
  rules:z.strictObject({durationMs:z.literal(90000),maxCoins:z.literal(8)}),
  run:z.strictObject({id:z.uuid(),crewId:z.uuid(),startedAt:z.string(),endsAt:z.string(),
    status:z.enum(['active','completed','defeated','abandoned']),damage:score,coins:z.number().int().min(0).max(8),
    materials:z.number().int().min(0).max(10),crewXp:z.literal([0,40]),profession:z.enum(crewProfessions),
    snapshot:z.record(z.string(),z.unknown()),
  }).nullable(),
});
export type CrewExpeditionPayload=z.infer<typeof crewExpeditionPayloadSchema>;
